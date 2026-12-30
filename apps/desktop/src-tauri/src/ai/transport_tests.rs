use crate::ai::Cancellation;
use crate::ai::catalog::fetch_models;
use crate::ai::transport::{RequestTimeouts, stream_chat, stream_chat_with_timeouts};
use crate::ai::turns::ProviderTurn;
use crate::ai::types::{
    AiEvent, AnswerEnd, ChatMessage, ChatRole, GenerationSettings, ProviderId, StreamOutcome,
    StreamRequest, ToolCall, ToolDefinition,
};
use crate::error::CommandResult;
use secrecy::SecretString;
use serde_json::{Value, json};
use std::io::{Read, Write};
use std::net::{TcpListener, TcpStream};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::mpsc;
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::{Duration, Instant};
use tokio::sync::mpsc as tokio_mpsc;

const TEST_KEY: &str = "test-only-dummy-key-not-a-secret";

#[derive(Debug, Clone)]
struct CapturedRequest {
    path: String,
    body: Value,
}

fn find_header_end(bytes: &[u8]) -> Option<usize> {
    bytes.windows(4).position(|window| window == b"\r\n\r\n")
}

fn read_http_request(stream: &mut TcpStream) -> CapturedRequest {
    let _ = stream.set_read_timeout(Some(Duration::from_secs(5)));
    let mut bytes = Vec::new();
    let mut buffer = [0_u8; 4096];
    let header_end;

    loop {
        let read = stream.read(&mut buffer).expect("read request headers");
        assert!(read > 0, "client closed before sending headers");
        bytes.extend_from_slice(&buffer[..read]);

        if let Some(position) = find_header_end(&bytes) {
            header_end = position + 4;
            break;
        }
    }

    let headers = String::from_utf8_lossy(&bytes[..header_end]).into_owned();
    let path = headers
        .lines()
        .next()
        .and_then(|line| line.split_whitespace().nth(1))
        .unwrap_or_default()
        .to_string();
    let content_length = headers
        .lines()
        .find_map(|line| {
            line.to_ascii_lowercase()
                .strip_prefix("content-length:")
                .map(|value| value.trim().parse::<usize>().unwrap_or(0))
        })
        .unwrap_or(0);

    while bytes.len() < header_end + content_length {
        let read = stream.read(&mut buffer).expect("read request body");
        assert!(read > 0, "client closed before sending body");
        bytes.extend_from_slice(&buffer[..read]);
    }

    let body = serde_json::from_slice(&bytes[header_end..header_end + content_length])
        .unwrap_or(Value::Null);

    CapturedRequest { path, body }
}

fn spawn_mock_server(
    replies: Vec<Vec<u8>>,
) -> (
    String,
    Arc<Mutex<Vec<CapturedRequest>>>,
    thread::JoinHandle<()>,
) {
    let listener = TcpListener::bind("127.0.0.1:0").expect("bind test server");
    let address = listener.local_addr().expect("test server address");
    let captured = Arc::new(Mutex::new(Vec::new()));
    let captured_thread = Arc::clone(&captured);

    let handle = thread::spawn(move || {
        for reply in replies {
            let mut stream = accept_connection(&listener);
            let request = read_http_request(&mut stream);
            captured_thread.lock().expect("captured lock").push(request);
            stream.write_all(&reply).expect("write mock response");
            stream.flush().expect("flush mock response");
        }
    });

    (format!("http://{address}"), captured, handle)
}

fn tool_definitions() -> Vec<ToolDefinition> {
    vec![
        ToolDefinition {
            name: "plan".to_string(),
            description: "Record a plan.".to_string(),
            parameters: json!({
                "type": "object",
                "properties": { "steps": { "type": "array", "items": { "type": "string" } } },
                "required": ["steps"]
            }),
        },
        ToolDefinition {
            name: "read_file".to_string(),
            description: "Read a file.".to_string(),
            parameters: json!({
                "type": "object",
                "properties": { "path": { "type": "string" } },
                "required": ["path"]
            }),
        },
        ToolDefinition {
            name: "edit_file".to_string(),
            description: "Stage a file edit.".to_string(),
            parameters: json!({
                "type": "object",
                "properties": { "path": { "type": "string" }, "content": { "type": "string" } },
                "required": ["path", "content"]
            }),
        },
        ToolDefinition {
            name: "finish".to_string(),
            description: "Finish the run.".to_string(),
            parameters: json!({
                "type": "object",
                "properties": { "summary": { "type": "string" } },
                "required": ["summary"]
            }),
        },
    ]
}

fn user_message(content: &str) -> ChatMessage {
    ChatMessage {
        role: ChatRole::User,
        content: content.to_string(),
        tool_calls: Vec::new(),
        tool_call_id: None,
        tool_name: None,
        images: Vec::new(),
    }
}

fn request_for(
    provider: ProviderId,
    messages: Vec<ChatMessage>,
    tools: Option<Vec<ToolDefinition>>,
) -> StreamRequest {
    StreamRequest {
        provider,
        model: "mock-model".to_string(),
        messages,
        system_instructions: Some("Use tools; stage changes for approval.".to_string()),
        settings: Some(GenerationSettings {
            max_tokens: Some(512),
            reasoning: None,
        }),
        tools,
        provider_turns: Vec::new(),
    }
}

async fn invoke(
    _provider: ProviderId,
    base_url: &str,
    request: &StreamRequest,
) -> (StreamOutcome, Vec<AiEvent>) {
    let client = reqwest::Client::builder()
        .no_proxy()
        .build()
        .expect("http client");
    let key = SecretString::from(TEST_KEY.to_string());
    let events = Arc::new(Mutex::new(Vec::new()));
    let sink = Arc::clone(&events);

    let outcome = stream_chat(
        &client,
        request,
        base_url,
        Some(&key),
        &Cancellation::new(),
        move |event| {
            sink.lock().expect("events lock").push(event);
            Ok(())
        },
    )
    .await
    .expect("provider request");

    let collected = events.lock().expect("events lock").clone();
    (outcome, collected)
}

fn sse_reply(events: &[Value]) -> Vec<u8> {
    let mut reply = sse_reply_prefix().to_vec();
    for event in events {
        reply.extend_from_slice(format!("data: {event}\n\n").as_bytes());
    }
    reply
}

fn compatible_tool_answer(calls: &[ToolCall], finish_reason: &str) -> Value {
    let tool_calls = calls
        .iter()
        .map(|call| {
            json!({
                "id": call.id,
                "type": "function",
                "function": {
                    "name": call.name,
                    "arguments": call.arguments.to_string(),
                }
            })
        })
        .collect::<Vec<_>>();
    json!({
        "choices": [{
            "message": { "content": Value::Null, "tool_calls": tool_calls },
            "finish_reason": finish_reason
        }],
        "usage": { "prompt_tokens": 10, "completion_tokens": 5 }
    })
}

/// The stream of a turn that reasons and then calls tools, as each official API sends it.
fn tool_events(provider: ProviderId, calls: &[ToolCall]) -> Vec<Value> {
    match provider {
        ProviderId::Openrouter
        | ProviderId::Kloster
        | ProviderId::Ollama
        | ProviderId::OpenaiCompatible => {
            panic!("tool calls are not streamed here")
        }
        ProviderId::Openai => {
            let mut items = vec![json!({
                "type": "reasoning", "id": "rs_1", "summary": [], "encrypted_content": "enc",
            })];
            items.extend(calls.iter().map(|call| {
                json!({
                    "type": "function_call",
                    "id": format!("fc_{}", call.id),
                    "call_id": call.id,
                    "name": call.name,
                    "arguments": call.arguments.to_string(),
                    "status": "completed",
                })
            }));
            let mut events = items
                .into_iter()
                .enumerate()
                .map(|(index, item)| {
                    json!({ "type": "response.output_item.done", "output_index": index, "item": item })
                })
                .collect::<Vec<_>>();
            events.push(json!({
                "type": "response.completed",
                "response": { "status": "completed", "usage": { "input_tokens": 10, "output_tokens": 5 } },
            }));
            events
        }
        ProviderId::Anthropic => {
            let mut events = vec![
                json!({ "type": "message_start", "message": { "usage": { "input_tokens": 10 } } }),
                json!({ "type": "content_block_start", "index": 0, "content_block": { "type": "thinking", "thinking": "", "signature": "" } }),
                json!({ "type": "content_block_delta", "index": 0, "delta": { "type": "signature_delta", "signature": "sig" } }),
            ];
            for (index, call) in calls.iter().enumerate() {
                events.push(json!({
                    "type": "content_block_start", "index": index + 1,
                    "content_block": { "type": "tool_use", "id": call.id, "name": call.name, "input": {} },
                }));
                events.push(json!({
                    "type": "content_block_delta", "index": index + 1,
                    "delta": { "type": "input_json_delta", "partial_json": call.arguments.to_string() },
                }));
            }
            events.push(json!({ "type": "message_delta", "delta": { "stop_reason": "tool_use" }, "usage": { "output_tokens": 5 } }));
            events.push(json!({ "type": "message_stop" }));
            events
        }
        ProviderId::Google => {
            let parts = calls
                .iter()
                .enumerate()
                .map(|(index, call)| {
                    let mut part = json!({
                        "functionCall": { "name": call.name, "args": call.arguments }
                    });
                    if index == 0 {
                        part["thoughtSignature"] = json!("c2ln");
                    }
                    part
                })
                .collect::<Vec<_>>();
            vec![
                json!({ "candidates": [{ "content": { "parts": parts } }] }),
                json!({
                    "candidates": [{ "content": { "parts": [{ "text": "" }] }, "finishReason": "STOP" }],
                    "usageMetadata": { "promptTokenCount": 10, "candidatesTokenCount": 5 }
                }),
            ]
        }
    }
}

fn ollama_reply(lines: &[Value]) -> Vec<u8> {
    let body = lines
        .iter()
        .map(|line| format!("{line}\n"))
        .collect::<String>();
    format!(
        "HTTP/1.1 200 OK\r\nContent-Type: application/x-ndjson\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}",
        body.len()
    )
    .into_bytes()
}

fn reply_for_calls(provider: ProviderId, calls: &[ToolCall]) -> Vec<u8> {
    match provider {
        ProviderId::OpenaiCompatible => json_reply(&compatible_tool_answer(calls, "tool_calls")),
        ProviderId::Openrouter | ProviderId::Kloster => {
            let mut answer = compatible_tool_answer(calls, "tool_calls");
            answer["choices"][0]["message"]["reasoning_details"] =
                json!([{ "type": "reasoning.text", "text": "Plan first.", "signature": "sig" }]);
            json_reply(&answer)
        }
        ProviderId::Ollama => ollama_reply(&[
            json!({ "message": { "role": "assistant", "content": "", "thinking": "Plan first." }, "done": false }),
            json!({ "message": { "role": "assistant", "content": "", "tool_calls": calls
                .iter()
                .map(|call| json!({ "id": "call_0", "function": { "index": 0, "name": call.name, "arguments": call.arguments } }))
                .collect::<Vec<_>>() }, "done": false }),
            json!({ "message": { "role": "assistant", "content": "" }, "done": true, "done_reason": "stop",
                "prompt_eval_count": 12, "eval_count": 5 }),
        ]),
        _ => sse_reply(&tool_events(provider, calls)),
    }
}

fn provider_call(provider: ProviderId, suffix: &str, name: &str, arguments: Value) -> ToolCall {
    let id = match provider {
        ProviderId::Anthropic => format!("toolu_{suffix}"),
        ProviderId::Google => format!("gemini_{suffix}"),
        ProviderId::Openai
        | ProviderId::Openrouter
        | ProviderId::Kloster
        | ProviderId::Ollama
        | ProviderId::OpenaiCompatible => {
            format!("call_{suffix}")
        }
    };

    ToolCall {
        id,
        name: name.to_string(),
        arguments,
    }
}

fn append_exchange(
    messages: &mut Vec<ChatMessage>,
    assistant_calls: &[ToolCall],
    results: &[&str],
) {
    messages.push(ChatMessage {
        role: ChatRole::Assistant,
        content: String::new(),
        tool_calls: assistant_calls.to_vec(),
        tool_call_id: None,
        tool_name: None,
        images: Vec::new(),
    });

    for (call, result) in assistant_calls.iter().zip(results) {
        messages.push(ChatMessage {
            role: ChatRole::Tool,
            content: (*result).to_string(),
            tool_calls: Vec::new(),
            tool_call_id: Some(call.id.clone()),
            tool_name: Some(call.name.clone()),
            images: Vec::new(),
        });
    }
}

/// What the provider expects to see again on the request after a tool call.
fn assert_request_shape(provider: ProviderId, captured: &[CapturedRequest]) {
    let first = &captured[0];
    let second = &captured[1];

    match provider {
        ProviderId::OpenaiCompatible => {
            assert_eq!(first.path, "/chat/completions");
            assert_eq!(first.body["stream"], false);
            assert_eq!(first.body["tools"][0]["type"], "function");
            let messages = second.body["messages"].as_array().expect("messages");
            let call = messages
                .iter()
                .find_map(|message| message["tool_calls"][0]["id"].as_str())
                .expect("the call of the first answer");
            assert_ne!(call, "call_plan");
            assert!(
                messages
                    .iter()
                    .any(|message| message["role"] == "tool" && message["tool_call_id"] == call)
            );
        }
        ProviderId::Ollama => {
            assert_eq!(first.path, "/api/chat");
            assert_eq!(first.body["stream"], true);
            assert_eq!(first.body["options"]["num_ctx"], 16_384);
            assert_eq!(first.body["tools"][0]["function"]["name"], "plan");
            let messages = second.body["messages"].as_array().expect("messages");
            let result = messages.last().expect("tool result");
            assert_eq!(result["role"], "tool");
            assert_eq!(result["tool_name"], "plan");
            let call = &messages[messages.len() - 2]["tool_calls"][0];
            assert_eq!(call["id"], result["tool_call_id"]);
            assert!(call["function"]["arguments"].is_object());
        }
        ProviderId::Openrouter | ProviderId::Kloster => {
            assert_eq!(first.path, "/chat/completions");
            assert_eq!(first.body["stream"], false);
            let messages = second.body["messages"].as_array().expect("messages");
            let turn = messages
                .iter()
                .find(|message| message["role"] == "assistant")
                .expect("the first answer");
            assert_eq!(turn["reasoning_details"][0]["signature"], "sig");
            assert_eq!(turn["tool_calls"][0]["id"], "call_plan");
            assert!(
                messages
                    .iter()
                    .any(|message| message["role"] == "tool"
                        && message["tool_call_id"] == "call_plan")
            );
        }
        ProviderId::Openai => {
            assert_eq!(first.path, "/responses");
            assert_eq!(first.body["stream"], true);
            assert_eq!(first.body["store"], false);
            assert_eq!(first.body["tools"][0]["name"], "plan");
            let input = second.body["input"].as_array().expect("input");
            assert_eq!(input[1]["type"], "reasoning");
            assert_eq!(input[1]["encrypted_content"], "enc");
            assert_eq!(input[2]["type"], "function_call");
            assert!(input[2].get("id").is_none());
            assert_eq!(input[3]["type"], "function_call_output");
            assert_eq!(input[3]["call_id"], input[2]["call_id"]);
        }
        ProviderId::Anthropic => {
            assert_eq!(first.path, "/messages");
            assert_eq!(first.body["stream"], true);
            assert_eq!(
                first.body["tools"][0]["input_schema"]["required"][0],
                "steps"
            );
            let messages = second.body["messages"].as_array().expect("messages");
            assert_eq!(messages[1]["content"][0]["type"], "thinking");
            assert_eq!(messages[1]["content"][0]["signature"], "sig");
            assert_eq!(messages[1]["content"][1]["type"], "tool_use");
            assert_eq!(messages[2]["content"][0]["type"], "tool_result");
            assert_eq!(
                messages[2]["content"][0]["tool_use_id"],
                messages[1]["content"][1]["id"]
            );
        }
        ProviderId::Google => {
            assert_eq!(
                first.path,
                "/models/mock-model:streamGenerateContent?alt=sse"
            );
            assert_eq!(
                first.body["tools"][0]["functionDeclarations"][0]["name"],
                "plan"
            );
            let contents = second.body["contents"].as_array().expect("contents");
            assert_eq!(contents[1]["parts"][0]["thoughtSignature"], "c2ln");
            assert_eq!(contents[2]["parts"][0]["functionResponse"]["name"], "plan");
        }
    }
}

async fn run_full_flow(provider: ProviderId) {
    let calls = vec![
        provider_call(
            provider,
            "plan",
            "plan",
            json!({ "steps": ["Inspect src/main.ts", "Stage the edit"] }),
        ),
        provider_call(
            provider,
            "read",
            "read_file",
            json!({ "path": "src/main.ts" }),
        ),
        provider_call(
            provider,
            "edit",
            "edit_file",
            json!({ "path": "src/main.ts", "content": "export const value = 2;\n" }),
        ),
        provider_call(
            provider,
            "finish",
            "finish",
            json!({ "summary": "Staged src/main.ts and asked for approval." }),
        ),
    ];
    let responses = calls
        .iter()
        .map(|call| reply_for_calls(provider, std::slice::from_ref(call)))
        .collect();
    let (base_url, captured, server) = spawn_mock_server(responses);
    let tools = tool_definitions();
    let mut messages = vec![user_message("Update src/main.ts from 1 to 2.")];
    let results = [
        "Plan recorded.",
        "export const value = 1;",
        "Staged edit change-1; awaiting approval.",
    ];
    let mut final_outcome = None;
    let mut turns = Vec::new();

    for (index, expected) in calls.iter().enumerate() {
        let mut request = request_for(provider, messages.clone(), Some(tools.clone()));
        request.attach_turns(turns.clone());
        let (outcome, _) = invoke(provider, &base_url, &request).await;

        assert_eq!(
            outcome.tool_calls.len(),
            1,
            "provider {provider:?} turn {index}"
        );
        let actual = &outcome.tool_calls[0];
        assert_eq!(actual.name, expected.name);
        assert_eq!(actual.arguments, expected.arguments);
        assert!(!actual.id.is_empty());
        assert!(outcome.stop_reason.is_some());

        if index == calls.len() - 1 {
            final_outcome = Some(outcome);
            break;
        }

        append_exchange(&mut messages, &[actual.clone()], &[results[index]]);
        turns.extend(outcome.provider_turn);
    }

    server.join().expect("mock server");
    let captured = captured.lock().expect("captured lock").clone();
    assert_eq!(captured.len(), calls.len());
    assert_request_shape(provider, &captured);

    let final_outcome = final_outcome.expect("final outcome");
    assert_eq!(final_outcome.tool_calls[0].name, "finish");
    assert_eq!(
        final_outcome.tool_calls[0].arguments["summary"],
        "Staged src/main.ts and asked for approval."
    );
    assert!(
        final_outcome
            .tool_calls
            .iter()
            .all(|call| !call.id.is_empty())
    );
}

#[tokio::test]
async fn streams_openai_compatible_sse_end_to_end() {
    let listener = TcpListener::bind("127.0.0.1:0").expect("bind test server");
    let address = listener.local_addr().expect("test server address");

    let server = thread::spawn(move || {
        let (mut socket, _) = listener.accept().expect("accept request");
        let mut request_bytes = [0u8; 4096];
        let _ = socket.read(&mut request_bytes);

        let body = concat!(
            "data: {\"choices\":[{\"delta\":{\"content\":\"Hello\"}}]}\n\n",
            "data: {\"choices\":[{\"delta\":{},\"finish_reason\":\"stop\"}],\"usage\":{\"prompt_tokens\":3,\"completion_tokens\":1}}\n\n",
            "data: [DONE]\n\n"
        );
        let response = format!(
            "HTTP/1.1 200 OK\r\nContent-Type: text/event-stream\r\nConnection: close\r\n\r\n{body}"
        );

        socket
            .write_all(response.as_bytes())
            .expect("write response");
        socket.flush().expect("flush response");
    });

    let client = reqwest::Client::builder()
        .no_proxy()
        .build()
        .expect("http client");
    let request = StreamRequest {
        provider: ProviderId::OpenaiCompatible,
        model: "model-1".to_string(),
        messages: vec![user_message("hello")],
        system_instructions: None,
        settings: None,
        tools: None,
        provider_turns: Vec::new(),
    };
    let events = Arc::new(Mutex::new(Vec::new()));
    let sink = Arc::clone(&events);

    let outcome = stream_chat(
        &client,
        &request,
        &format!("http://{address}"),
        None,
        &Cancellation::new(),
        move |event| {
            sink.lock().expect("events lock").push(event);
            Ok(())
        },
    )
    .await
    .expect("stream completion");

    server.join().expect("server thread");

    assert_eq!(outcome.stop_reason.as_deref(), Some("stop"));
    assert_eq!(outcome.input_tokens, Some(3));
    assert_eq!(outcome.output_tokens, Some(1));

    let events = events.lock().expect("events lock");
    assert!(
        events
            .iter()
            .any(|event| matches!(event, AiEvent::TextDelta { text } if text == "Hello"))
    );
    assert!(events.iter().any(|event| matches!(
        event,
        AiEvent::Usage {
            input_tokens: Some(3),
            output_tokens: Some(1)
        }
    )));
}

#[tokio::test]
async fn compatible_mock_server_completes_agent_tool_flow() {
    run_full_flow(ProviderId::OpenaiCompatible).await;
}

#[tokio::test]
async fn openrouter_mock_provider_completes_agent_tool_flow() {
    run_full_flow(ProviderId::Openrouter).await;
}

#[tokio::test]
async fn ollama_mock_provider_completes_agent_tool_flow() {
    run_full_flow(ProviderId::Ollama).await;
}

#[tokio::test]
async fn ollama_streams_a_chat_and_drops_calls_of_a_cut_answer() {
    let call = json!({ "function": { "name": "read_file", "arguments": { "path": "a" } } });
    let (base_url, _, server) = spawn_mock_server(vec![ollama_reply(&[
        json!({ "message": { "content": "Hel" }, "done": false }),
        json!({ "message": { "content": "lo", "tool_calls": [call] }, "done": false }),
        json!({ "message": { "content": "" }, "done": true, "done_reason": "length",
            "prompt_eval_count": 3, "eval_count": 2 }),
    ])]);
    let request = request_for(ProviderId::Ollama, vec![user_message("Hi")], None);
    let (outcome, events) = invoke(ProviderId::Ollama, &base_url, &request).await;
    server.join().expect("mock server");

    let text = events
        .iter()
        .filter_map(|event| match event {
            AiEvent::TextDelta { text } => Some(text.as_str()),
            _ => None,
        })
        .collect::<String>();
    assert_eq!(text, "Hello");
    assert_eq!(outcome.end, AnswerEnd::CutOff);
    assert!(outcome.tool_calls.is_empty());
    assert_eq!(outcome.input_tokens, Some(3));
}

#[tokio::test]
async fn ollama_that_is_not_running_is_named() {
    let free = TcpListener::bind("127.0.0.1:0").expect("bind");
    let address = format!("http://{}", free.local_addr().expect("address"));
    drop(free);
    let client = reqwest::Client::builder()
        .no_proxy()
        .build()
        .expect("http client");
    let error = fetch_models(&client, ProviderId::Ollama, &address, None)
        .await
        .expect_err("nothing listens there");
    assert_eq!(error.code, "ollama_not_running");
}

/// The real program on this computer: `cargo test real_ollama -- --ignored --nocapture`.
#[tokio::test]
#[ignore = "needs a running Ollama with a model that can use tools"]
async fn real_ollama_reads_a_long_task_and_calls_a_tool() {
    let base_url = ProviderId::Ollama.default_base_url().expect("address");
    let client = reqwest::Client::builder()
        .no_proxy()
        .build()
        .expect("http client");
    let models = fetch_models(&client, ProviderId::Ollama, base_url, None)
        .await
        .expect("models");
    let model = std::env::var("OLLAMA_TEST_MODEL").unwrap_or_else(|_| models[0].id.clone());

    let task = format!(
        "{}\n\nCall the read_file tool now with the path src/main.ts.",
        "This line is only here to make the task long.\n".repeat(700)
    );
    let mut request = request_for(
        ProviderId::Ollama,
        vec![user_message(&task)],
        Some(tool_definitions()),
    );
    request.model = model;
    request.settings = None;
    let (outcome, _) = invoke(ProviderId::Ollama, base_url, &request).await;
    println!("{outcome:?}");

    assert!(outcome.input_tokens.expect("usage") > 4_096);
    assert_eq!(outcome.tool_calls[0].name, "read_file");
    assert_eq!(outcome.tool_calls[0].arguments["path"], "src/main.ts");
}

#[tokio::test]
async fn compatible_reasoning_goes_back_with_its_tool_call() {
    let provider = ProviderId::OpenaiCompatible;
    let call = provider_call(provider, "read", "read_file", json!({ "path": "a.ts" }));
    let mut first = compatible_tool_answer(std::slice::from_ref(&call), "tool_calls");
    first["choices"][0]["message"]["reasoning_content"] = json!("I need the file.");
    let last =
        json!({ "choices": [{ "message": { "content": "Done." }, "finish_reason": "stop" }] });
    let (base_url, captured, server) =
        spawn_mock_server(vec![json_reply(&first), json_reply(&last)]);

    let mut messages = vec![user_message("Read a.ts")];
    let request = request_for(provider, messages.clone(), Some(tool_definitions()));
    let (outcome, _) = invoke(provider, &base_url, &request).await;
    append_exchange(&mut messages, &outcome.tool_calls, &["text"]);
    let mut request = request_for(provider, messages, Some(tool_definitions()));
    request.attach_turns(outcome.provider_turn.into_iter().collect());
    invoke(provider, &base_url, &request).await;
    server.join().expect("mock server");

    let captured = captured.lock().expect("captured lock");
    let sent = captured[1].body["messages"].as_array().expect("messages");
    let call = sent
        .iter()
        .position(|message| message["role"] == "assistant")
        .expect("the message with the call");
    assert_eq!(sent[call]["reasoning_content"], "I need the file.");
    assert_eq!(
        sent[call]["tool_calls"][0]["id"],
        sent[call + 1]["tool_call_id"]
    );
}

#[tokio::test]
async fn openrouter_streams_a_chat_past_its_keep_alive_comments() {
    let mut reply = sse_reply_prefix().to_vec();
    reply.extend_from_slice(
        concat!(
            ": OPENROUTER PROCESSING\n\n",
            "data: {\"choices\":[{\"delta\":{\"content\":\"Hello\"},\"finish_reason\":null}]}\n\n",
            "data: {\"choices\":[{\"delta\":{\"content\":\"\"},\"finish_reason\":\"stop\"}]}\n\n",
            "data: {\"choices\":[],\"usage\":{\"prompt_tokens\":3,\"completion_tokens\":1}}\n\n",
            "data: [DONE]\n\n"
        )
        .as_bytes(),
    );
    let (base_url, captured, server) = spawn_mock_server(vec![reply]);
    let request = request_for(ProviderId::Openrouter, vec![user_message("Hi")], None);
    let (outcome, events) = invoke(ProviderId::Openrouter, &base_url, &request).await;
    server.join().expect("mock server");

    assert_eq!(outcome.end, AnswerEnd::Complete);
    assert_eq!(outcome.input_tokens, Some(3));
    assert!(
        events
            .iter()
            .any(|event| matches!(event, AiEvent::TextDelta { text } if text == "Hello"))
    );
    assert_eq!(
        captured.lock().expect("captured lock")[0].body["stream"],
        true
    );
}

#[tokio::test]
async fn openrouter_key_is_checked_before_its_public_list_of_models() {
    let client = reqwest::Client::builder()
        .no_proxy()
        .build()
        .expect("http client");
    let key = SecretString::from(TEST_KEY.to_string());
    let list = json!({ "data": [{ "id": "maker/writer", "name": "Maker: Writer" }] });

    let (base_url, captured, server) =
        spawn_mock_server(vec![json_reply(&json!({ "data": {} })), json_reply(&list)]);
    let models = fetch_models(&client, ProviderId::Openrouter, &base_url, Some(&key))
        .await
        .expect("models");
    server.join().expect("mock server");
    assert_eq!(models[0].display_name, "Maker: Writer");
    let paths = captured
        .lock()
        .expect("captured lock")
        .iter()
        .map(|request| request.path.clone())
        .collect::<Vec<_>>();
    assert_eq!(paths, ["/key", "/models"]);

    let (base_url, captured, server) =
        spawn_mock_server(vec![error_reply("401 Unauthorized", "No such key.")]);
    let refused = fetch_models(&client, ProviderId::Openrouter, &base_url, Some(&key))
        .await
        .expect_err("a wrong key");
    server.join().expect("mock server");
    assert_eq!(refused.code, "provider_auth_failed");
    assert_eq!(captured.lock().expect("captured lock").len(), 1);
}

#[tokio::test]
async fn openai_mock_provider_completes_agent_tool_flow() {
    run_full_flow(ProviderId::Openai).await;
}

#[tokio::test]
async fn anthropic_mock_provider_completes_agent_tool_flow() {
    run_full_flow(ProviderId::Anthropic).await;
}

#[tokio::test]
async fn gemini_mock_provider_completes_agent_tool_flow() {
    run_full_flow(ProviderId::Google).await;
}

async fn run_multiple_calls(provider: ProviderId) {
    let calls = vec![
        provider_call(provider, "plan-a", "plan", json!({ "steps": ["Read"] })),
        provider_call(provider, "read", "read_file", json!({ "path": "a.ts" })),
    ];
    let (base_url, _captured, server) = spawn_mock_server(vec![reply_for_calls(provider, &calls)]);
    let request = request_for(
        provider,
        vec![user_message("Inspect the project.")],
        Some(tool_definitions()),
    );

    let (outcome, _) = invoke(provider, &base_url, &request).await;
    server.join().expect("mock server");

    assert_eq!(outcome.tool_calls.len(), 2);
    assert_eq!(outcome.tool_calls[0].name, "plan");
    assert_eq!(outcome.tool_calls[1].name, "read_file");
    assert_eq!(outcome.tool_calls[1].arguments["path"], "a.ts");
}

#[tokio::test]
async fn openai_mock_provider_supports_multiple_tool_calls() {
    run_multiple_calls(ProviderId::Openai).await;
}

#[tokio::test]
async fn anthropic_mock_provider_supports_multiple_tool_calls() {
    run_multiple_calls(ProviderId::Anthropic).await;
}

#[tokio::test]
async fn gemini_mock_provider_supports_multiple_function_calls() {
    run_multiple_calls(ProviderId::Google).await;
}

async fn answer(provider: ProviderId, reply: Vec<u8>) -> (StreamOutcome, Vec<AiEvent>) {
    let (base_url, _captured, server) = spawn_mock_server(vec![reply]);
    let request = request_for(
        provider,
        vec![user_message("Read a.ts")],
        Some(tool_definitions()),
    );
    let result = invoke(provider, &base_url, &request).await;
    server.join().expect("mock server");
    result
}

#[tokio::test]
async fn invalid_provider_tool_arguments_are_normalized_without_panicking() {
    let (compatible, _) = answer(
        ProviderId::OpenaiCompatible,
        json_reply(&json!({
            "choices": [{
                "message": {
                    "content": null,
                    "tool_calls": [{
                        "id": "call_bad",
                        "type": "function",
                        "function": { "name": "read_file", "arguments": "{not-json" }
                    }]
                },
                "finish_reason": "tool_calls"
            }]
        })),
    )
    .await;
    assert_eq!(compatible.tool_calls[0].name, "read_file");
    assert_eq!(compatible.tool_calls[0].arguments["_raw"], "{not-json");

    let (gemini, _) = answer(
        ProviderId::Google,
        sse_reply(&[json!({
            "candidates": [{
                "content": { "parts": [{ "functionCall": { "name": "read_file", "args": "not-an-object" } }] },
                "finishReason": "STOP"
            }]
        })]),
    )
    .await;
    assert_eq!(gemini.tool_calls[0].name, "read_file");
    assert_eq!(gemini.tool_calls[0].arguments["_raw"], "not-an-object");
}

#[tokio::test]
async fn an_answer_cut_at_the_limit_runs_no_tool() {
    let calls = [provider_call(
        ProviderId::Anthropic,
        "edit",
        "edit_file",
        json!({ "path": "a.ts", "content": "half of the fi" }),
    )];
    let replace_last = |provider: ProviderId, events: Vec<Value>| {
        let mut all = tool_events(provider, &calls);
        all.truncate(all.len() - events.len());
        all.extend(events);
        sse_reply(&all)
    };
    let replies = [
        (
            ProviderId::Openai,
            replace_last(
                ProviderId::Openai,
                vec![json!({
                    "type": "response.incomplete",
                    "response": { "incomplete_details": { "reason": "max_output_tokens" } }
                })],
            ),
        ),
        (
            ProviderId::Anthropic,
            replace_last(
                ProviderId::Anthropic,
                vec![
                    json!({ "type": "message_delta", "delta": { "stop_reason": "max_tokens" } }),
                    json!({ "type": "message_stop" }),
                ],
            ),
        ),
        (
            ProviderId::Google,
            replace_last(
                ProviderId::Google,
                vec![json!({ "candidates": [{ "finishReason": "MAX_TOKENS" }] })],
            ),
        ),
        (
            ProviderId::OpenaiCompatible,
            json_reply(&compatible_tool_answer(&calls, "length")),
        ),
    ];

    for (provider, reply) in replies {
        let (outcome, _) = answer(provider, reply).await;
        assert_eq!(outcome.end, AnswerEnd::CutOff, "{provider:?}");
        assert!(outcome.tool_calls.is_empty(), "{provider:?}");
        assert!(outcome.provider_turn.is_none(), "{provider:?}");
    }
}

#[tokio::test]
async fn an_official_stream_that_stops_without_an_ending_is_an_error() {
    for provider in [
        ProviderId::Openai,
        ProviderId::Anthropic,
        ProviderId::Google,
    ] {
        let mut events = tool_events(
            provider,
            &[provider_call(provider, "read", "read_file", json!({}))],
        );
        events.truncate(1);
        let (base_url, _captured, server) = spawn_mock_server(vec![sse_reply(&events)]);
        let (result, _) = invoke_with_options(
            &base_url,
            &request_for(provider, vec![user_message("hi")], Some(tool_definitions())),
            &Cancellation::new(),
            Duration::from_secs(1),
        )
        .await;
        server.join().expect("mock server");
        assert_eq!(
            result.expect_err("unfinished stream").code,
            "provider_stream_error",
            "{provider:?}"
        );
    }
}

fn error_reply(status: &str, message: &str) -> Vec<u8> {
    let body = json!({ "error": { "message": message } }).to_string();
    format!(
        "HTTP/1.1 {status}\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}",
        body.len()
    )
    .into_bytes()
}

/// A request that sends one recorded turn back.
fn replaying_request(provider: ProviderId) -> StreamRequest {
    let call = provider_call(provider, "read", "read_file", json!({ "path": "a.ts" }));
    let mut messages = vec![user_message("Read a.ts")];
    append_exchange(&mut messages, &[call.clone()], &["file body"]);
    let mut request = request_for(provider, messages, Some(tool_definitions()));
    request.attach_turns(vec![ProviderTurn {
        provider,
        model: "mock-model".to_string(),
        call_ids: vec![call.id],
        items: vec![json!({
            "functionCall": { "name": "read_file", "args": { "path": "a.ts" } },
            "thoughtSignature": "stale-signature"
        })],
        prefix: None,
    }]);
    request
}

#[tokio::test]
async fn a_refused_signature_is_dropped_and_the_request_sent_once_more() {
    let provider = ProviderId::Google;
    let next = provider_call(provider, "next", "plan", json!({ "steps": ["x"] }));
    let (base_url, captured, server) = spawn_mock_server(vec![
        error_reply("400 Bad Request", "Thought signature is not valid."),
        reply_for_calls(provider, &[next]),
    ]);

    let (outcome, _) = invoke(provider, &base_url, &replaying_request(provider)).await;
    server.join().expect("mock server");

    assert!(outcome.replay_rejected);
    assert_eq!(outcome.tool_calls.len(), 1);
    let captured = captured.lock().expect("captured lock");
    assert!(captured[0].body.to_string().contains("stale-signature"));
    assert!(!captured[1].body.to_string().contains("stale-signature"));
}

#[tokio::test]
async fn other_refusals_are_never_sent_again() {
    let provider = ProviderId::Google;
    for (status, message, code) in [
        (
            "400 Bad Request",
            "The request is too long.",
            "provider_error",
        ),
        (
            "429 Too Many Requests",
            "Too many reasoning tokens.",
            "provider_rate_limited",
        ),
    ] {
        let (base_url, captured, server) = spawn_mock_server(vec![error_reply(status, message)]);
        let (result, _) = invoke_with_options(
            &base_url,
            &replaying_request(provider),
            &Cancellation::new(),
            Duration::from_secs(1),
        )
        .await;
        server.join().expect("mock server");
        assert_eq!(result.expect_err("refused").code, code);
        assert_eq!(captured.lock().expect("captured lock").len(), 1);
    }
}

fn bind_test_listener() -> (TcpListener, String) {
    let listener = TcpListener::bind("127.0.0.1:0").expect("bind test server");
    listener
        .set_nonblocking(true)
        .expect("set listener nonblocking");
    let address = listener.local_addr().expect("test server address");
    (listener, format!("http://{address}"))
}

fn accept_connection(listener: &TcpListener) -> TcpStream {
    let deadline = Instant::now() + Duration::from_secs(2);
    loop {
        match listener.accept() {
            Ok((stream, _)) => {
                stream
                    .set_nonblocking(false)
                    .expect("set accepted stream blocking");
                return stream;
            }
            Err(error) if error.kind() == std::io::ErrorKind::WouldBlock => {
                assert!(
                    Instant::now() < deadline,
                    "test server timed out waiting for connection"
                );
                thread::sleep(Duration::from_millis(1));
            }
            Err(error) => panic!("accept request failed: {error}"),
        }
    }
}

fn json_reply_parts(body: &Value) -> (Vec<u8>, Vec<u8>) {
    let body = body.to_string().into_bytes();
    let headers = format!(
        "HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n",
        body.len()
    )
    .into_bytes();
    (headers, body)
}

fn json_reply(body: &Value) -> Vec<u8> {
    let (mut headers, body) = json_reply_parts(body);
    headers.extend_from_slice(&body);
    headers
}

fn sse_reply_prefix() -> &'static [u8] {
    b"HTTP/1.1 200 OK\r\nContent-Type: text/event-stream\r\nConnection: close\r\n\r\n"
}

fn write_ignored(stream: &mut TcpStream, bytes: &[u8]) {
    let _ = stream.write_all(bytes);
    let _ = stream.flush();
}

fn compatible_tool_request() -> StreamRequest {
    request_for(
        ProviderId::OpenaiCompatible,
        vec![user_message("Make a plan.")],
        Some(tool_definitions()),
    )
}

fn compatible_tool_response() -> Value {
    compatible_tool_answer(
        &[provider_call(
            ProviderId::OpenaiCompatible,
            "plan",
            "plan",
            json!({ "steps": ["Inspect src/main.ts"] }),
        )],
        "tool_calls",
    )
}

fn openai_compatible_sse_request() -> StreamRequest {
    request_for(
        ProviderId::OpenaiCompatible,
        vec![user_message("hello")],
        None,
    )
}

async fn invoke_with_options(
    base_url: &str,
    request: &StreamRequest,
    cancellation: &Cancellation,
    request_timeout: Duration,
) -> (CommandResult<StreamOutcome>, Vec<AiEvent>) {
    let timeouts = RequestTimeouts {
        total: request_timeout,
        idle: request_timeout,
    };
    invoke_with_timeouts(base_url, request, cancellation, timeouts).await
}

async fn invoke_with_timeouts(
    base_url: &str,
    request: &StreamRequest,
    cancellation: &Cancellation,
    timeouts: RequestTimeouts,
) -> (CommandResult<StreamOutcome>, Vec<AiEvent>) {
    let client = reqwest::Client::builder()
        .no_proxy()
        .build()
        .expect("http client");
    let key = SecretString::from(TEST_KEY.to_string());
    let events = Arc::new(Mutex::new(Vec::new()));
    let sink = Arc::clone(&events);

    let result = stream_chat_with_timeouts(
        &client,
        request,
        base_url,
        Some(&key),
        cancellation,
        timeouts,
        move |event| {
            sink.lock().expect("events lock").push(event);
            Ok(())
        },
    )
    .await;

    let collected = events.lock().expect("events lock").clone();
    (result, collected)
}

async fn bounded<F>(future: F) -> F::Output
where
    F: std::future::Future,
{
    tokio::time::timeout(Duration::from_secs(2), future)
        .await
        .expect("test exceeded outer deadline")
}

fn assert_provider_timeout(result: CommandResult<StreamOutcome>) {
    let error = result.expect_err("expected provider_timeout");
    assert_eq!(error.code, "provider_timeout");
    assert_eq!(
        error.message,
        "The provider request timed out; its outcome may be unknown."
    );
}

#[test]
fn every_request_has_a_time_limit() {
    let streamed = RequestTimeouts::for_request(&openai_compatible_sse_request());
    let whole = RequestTimeouts::for_request(&compatible_tool_request());

    assert_eq!(streamed.total, Duration::from_secs(1_800));
    assert_eq!(streamed.idle, Duration::from_secs(300));
    assert_eq!(whole.total, Duration::from_secs(600));
}

#[tokio::test]
async fn a_silent_stream_is_given_up_long_before_the_total_limit() {
    let (listener, base_url) = bind_test_listener();
    let (release_tx, release_rx) = mpsc::channel::<()>();
    let server = thread::spawn(move || {
        let mut stream = accept_connection(&listener);
        let _ = read_http_request(&mut stream);
        write_ignored(&mut stream, sse_reply_prefix());
        let _ = release_rx.recv_timeout(Duration::from_secs(2));
    });

    let (result, _) = bounded(invoke_with_timeouts(
        &base_url,
        &openai_compatible_sse_request(),
        &Cancellation::new(),
        RequestTimeouts {
            total: Duration::from_secs(60),
            idle: Duration::from_millis(40),
        },
    ))
    .await;
    release_tx.send(()).expect("release server");
    server.join().expect("server thread");

    assert_provider_timeout(result);
}

#[tokio::test]
async fn delayed_headers_success_within_request_timeout() {
    let (listener, base_url) = bind_test_listener();
    let response = compatible_tool_response();
    let server = thread::spawn(move || {
        let mut stream = accept_connection(&listener);
        let _ = read_http_request(&mut stream);
        thread::sleep(Duration::from_millis(30));
        write_ignored(&mut stream, &json_reply(&response));
    });

    let request = compatible_tool_request();
    let cancellation = Cancellation::new();
    let (result, _) = bounded(invoke_with_options(
        &base_url,
        &request,
        &cancellation,
        Duration::from_millis(500),
    ))
    .await;

    server.join().expect("server thread");
    let outcome = result.expect("delayed headers should complete");
    assert_eq!(outcome.stop_reason.as_deref(), Some("tool_calls"));
    assert_eq!(outcome.tool_calls.len(), 1);
    assert_eq!(outcome.tool_calls[0].name, "plan");
}

#[tokio::test]
async fn delayed_non_streaming_body_success_within_request_timeout() {
    let (listener, base_url) = bind_test_listener();
    let response = compatible_tool_response();
    let (headers, body) = json_reply_parts(&response);
    let split = body.len() / 2;
    let server = thread::spawn(move || {
        let mut stream = accept_connection(&listener);
        let _ = read_http_request(&mut stream);
        write_ignored(&mut stream, &headers);
        write_ignored(&mut stream, &body[..split]);
        thread::sleep(Duration::from_millis(30));
        write_ignored(&mut stream, &body[split..]);
    });

    let request = compatible_tool_request();
    let cancellation = Cancellation::new();
    let (result, _) = bounded(invoke_with_options(
        &base_url,
        &request,
        &cancellation,
        Duration::from_millis(500),
    ))
    .await;

    server.join().expect("server thread");
    let outcome = result.expect("delayed body should complete");
    assert_eq!(outcome.tool_calls.len(), 1);
    assert_eq!(outcome.tool_calls[0].name, "plan");
}

#[tokio::test]
async fn delayed_sse_chunks_success_within_request_timeout() {
    let (listener, base_url) = bind_test_listener();
    let server = thread::spawn(move || {
        let mut stream = accept_connection(&listener);
        let _ = read_http_request(&mut stream);
        write_ignored(&mut stream, sse_reply_prefix());
        write_ignored(
            &mut stream,
            b"data: {\"choices\":[{\"delta\":{\"content\":\"Hel\"}}]}\n\n",
        );
        thread::sleep(Duration::from_millis(30));
        write_ignored(
            &mut stream,
            b"data: {\"choices\":[{\"delta\":{\"content\":\"lo\"},\"finish_reason\":\"stop\"}],\"usage\":{\"prompt_tokens\":3,\"completion_tokens\":1}}\n\ndata: [DONE]\n\n",
        );
    });

    let request = openai_compatible_sse_request();
    let cancellation = Cancellation::new();
    let (result, events) = bounded(invoke_with_options(
        &base_url,
        &request,
        &cancellation,
        Duration::from_millis(500),
    ))
    .await;

    server.join().expect("server thread");
    let outcome = result.expect("delayed SSE chunks should complete");
    assert_eq!(outcome.stop_reason.as_deref(), Some("stop"));
    assert_eq!(outcome.input_tokens, Some(3));
    assert_eq!(outcome.output_tokens, Some(1));
    let text = events
        .iter()
        .filter_map(|event| match event {
            AiEvent::TextDelta { text } => Some(text.as_str()),
            _ => None,
        })
        .collect::<String>();
    assert_eq!(text, "Hello");
}

#[tokio::test]
async fn timeout_while_waiting_for_headers_returns_provider_timeout() {
    let (listener, base_url) = bind_test_listener();
    let (release_tx, release_rx) = mpsc::channel::<()>();
    let response = compatible_tool_response();
    let server = thread::spawn(move || {
        let mut stream = accept_connection(&listener);
        // On a slow computer the client can give up before it sends anything, so nothing is read here.
        let _ = release_rx.recv_timeout(Duration::from_secs(2));
        write_ignored(&mut stream, &json_reply(&response));
    });

    let request = compatible_tool_request();
    let cancellation = Cancellation::new();
    let started = Instant::now();
    let (result, events) = bounded(invoke_with_options(
        &base_url,
        &request,
        &cancellation,
        Duration::from_millis(40),
    ))
    .await;
    let elapsed = started.elapsed();

    release_tx.send(()).expect("release server");
    server.join().expect("server thread");

    assert_provider_timeout(result);
    assert!(events.is_empty());
    assert!(
        elapsed < Duration::from_millis(500),
        "header timeout took too long: {elapsed:?}"
    );
}

#[tokio::test]
async fn timeout_while_reading_non_streaming_body_returns_provider_timeout() {
    let (listener, base_url) = bind_test_listener();
    let (release_tx, release_rx) = mpsc::channel::<()>();
    let response = compatible_tool_response();
    let (headers, body) = json_reply_parts(&response);
    let split = body.len() / 2;
    let server = thread::spawn(move || {
        let mut stream = accept_connection(&listener);
        let _ = read_http_request(&mut stream);
        write_ignored(&mut stream, &headers);
        write_ignored(&mut stream, &body[..split]);
        let _ = release_rx.recv_timeout(Duration::from_secs(2));
        write_ignored(&mut stream, &body[split..]);
    });

    let request = compatible_tool_request();
    let cancellation = Cancellation::new();
    let started = Instant::now();
    let (result, events) = bounded(invoke_with_options(
        &base_url,
        &request,
        &cancellation,
        Duration::from_millis(40),
    ))
    .await;
    let elapsed = started.elapsed();

    release_tx.send(()).expect("release server");
    server.join().expect("server thread");

    assert_provider_timeout(result);
    assert!(events.is_empty());
    assert!(
        elapsed < Duration::from_millis(500),
        "body timeout took too long: {elapsed:?}"
    );
}

#[tokio::test]
async fn timeout_during_sse_stream_returns_provider_timeout() {
    let (listener, base_url) = bind_test_listener();
    let (release_tx, release_rx) = mpsc::channel::<()>();
    let server = thread::spawn(move || {
        let mut stream = accept_connection(&listener);
        let _ = read_http_request(&mut stream);
        write_ignored(&mut stream, sse_reply_prefix());
        write_ignored(
            &mut stream,
            b"data: {\"choices\":[{\"delta\":{\"content\":\"Part\"}}]}\n\n",
        );
        let _ = release_rx.recv_timeout(Duration::from_secs(2));
        write_ignored(&mut stream, b"data: [DONE]\n\n");
    });

    let request = openai_compatible_sse_request();
    let cancellation = Cancellation::new();
    let started = Instant::now();
    let (result, _events) = bounded(invoke_with_options(
        &base_url,
        &request,
        &cancellation,
        Duration::from_millis(60),
    ))
    .await;
    let elapsed = started.elapsed();

    release_tx.send(()).expect("release server");
    server.join().expect("server thread");

    assert_provider_timeout(result);
    assert!(
        elapsed < Duration::from_millis(500),
        "SSE timeout took too long: {elapsed:?}"
    );
}

#[tokio::test]
async fn cancellation_before_dispatch_returns_cancelled_without_request() {
    let listener = TcpListener::bind("127.0.0.1:0").expect("bind test server");
    listener
        .set_nonblocking(true)
        .expect("set listener nonblocking");
    let address = listener.local_addr().expect("test server address");
    let base_url = format!("http://{address}");
    let cancellation = Cancellation::new();
    cancellation.cancel();
    let request = compatible_tool_request();
    let started = Instant::now();

    let (result, events) = bounded(invoke_with_options(
        &base_url,
        &request,
        &cancellation,
        Duration::from_millis(100),
    ))
    .await;
    let elapsed = started.elapsed();

    let outcome = result.expect("pre-dispatch cancellation is an outcome");
    assert_eq!(outcome.stop_reason.as_deref(), Some("cancelled"));
    assert!(outcome.tool_calls.is_empty());
    assert!(events.is_empty());
    assert!(elapsed < Duration::from_millis(500));
    match listener.accept() {
        Err(error) if error.kind() == std::io::ErrorKind::WouldBlock => {}
        Err(error) => panic!("unexpected accept error: {error}"),
        Ok(_) => panic!("server received a request after pre-dispatch cancellation"),
    }
}

#[tokio::test]
async fn cancellation_during_header_wait_returns_cancelled_promptly() {
    let (listener, base_url) = bind_test_listener();
    let (seen_tx, mut seen_rx) = tokio_mpsc::unbounded_channel::<()>();
    let (release_tx, release_rx) = mpsc::channel::<()>();
    let response = compatible_tool_response();
    let server = thread::spawn(move || {
        let mut stream = accept_connection(&listener);
        let _ = read_http_request(&mut stream);
        seen_tx.send(()).expect("signal request received");
        let _ = release_rx.recv_timeout(Duration::from_secs(2));
        write_ignored(&mut stream, &json_reply(&response));
    });

    let request = compatible_tool_request();
    let cancellation = Cancellation::new();
    let started = Instant::now();
    let (result, events) = bounded(async {
        let invoke =
            invoke_with_options(&base_url, &request, &cancellation, Duration::from_secs(1));
        let cancel_after_request = async {
            seen_rx.recv().await.expect("server received request");
            cancellation.cancel();
        };
        tokio::join!(invoke, cancel_after_request).0
    })
    .await;
    let elapsed = started.elapsed();

    release_tx.send(()).expect("release server");
    server.join().expect("server thread");

    let outcome = result.expect("cancellation is an outcome, not an error");
    assert_eq!(outcome.stop_reason.as_deref(), Some("cancelled"));
    assert!(outcome.tool_calls.is_empty());
    assert!(events.is_empty());
    assert!(
        elapsed < Duration::from_millis(400),
        "header cancellation took too long: {elapsed:?}"
    );
}

#[tokio::test]
async fn cancellation_during_body_read_returns_cancelled_promptly() {
    let (listener, base_url) = bind_test_listener();
    let (partial_tx, mut partial_rx) = tokio_mpsc::unbounded_channel::<()>();
    let (release_tx, release_rx) = mpsc::channel::<()>();
    let response = compatible_tool_response();
    let (headers, body) = json_reply_parts(&response);
    let split = body.len() / 2;
    let server = thread::spawn(move || {
        let mut stream = accept_connection(&listener);
        let _ = read_http_request(&mut stream);
        write_ignored(&mut stream, &headers);
        write_ignored(&mut stream, &body[..split]);
        partial_tx.send(()).expect("signal partial body sent");
        let _ = release_rx.recv_timeout(Duration::from_secs(2));
        write_ignored(&mut stream, &body[split..]);
    });

    let request = compatible_tool_request();
    let cancellation = Cancellation::new();
    let started = Instant::now();
    let (result, events) = bounded(async {
        let invoke =
            invoke_with_options(&base_url, &request, &cancellation, Duration::from_secs(1));
        let cancel_after_partial = async {
            partial_rx.recv().await.expect("partial body sent");
            tokio::time::sleep(Duration::from_millis(20)).await;
            cancellation.cancel();
        };
        tokio::join!(invoke, cancel_after_partial).0
    })
    .await;
    let elapsed = started.elapsed();

    release_tx.send(()).expect("release server");
    server.join().expect("server thread");

    let outcome = result.expect("cancellation is an outcome, not an error");
    assert_eq!(outcome.stop_reason.as_deref(), Some("cancelled"));
    assert!(outcome.tool_calls.is_empty());
    assert!(events.is_empty());
    assert!(
        elapsed < Duration::from_millis(400),
        "body cancellation took too long: {elapsed:?}"
    );
}

#[tokio::test]
async fn cancellation_during_sse_stream_returns_cancelled_promptly() {
    let (listener, base_url) = bind_test_listener();
    let (release_tx, release_rx) = mpsc::channel::<()>();
    let server = thread::spawn(move || {
        let mut stream = accept_connection(&listener);
        let _ = read_http_request(&mut stream);
        write_ignored(&mut stream, sse_reply_prefix());
        write_ignored(
            &mut stream,
            b"data: {\"choices\":[{\"delta\":{\"content\":\"Hello\"}}]}\n\n",
        );
        let _ = release_rx.recv_timeout(Duration::from_secs(2));
        write_ignored(
            &mut stream,
            b"data: {\"choices\":[{\"delta\":{\"content\":\" late\"}}]}\n\ndata: [DONE]\n\n",
        );
    });

    let client = reqwest::Client::builder()
        .no_proxy()
        .build()
        .expect("http client");
    let key = SecretString::from(TEST_KEY.to_string());
    let request = openai_compatible_sse_request();
    let cancellation = Cancellation::new();
    let events = Arc::new(Mutex::new(Vec::new()));
    let sink = Arc::clone(&events);
    let (delta_tx, mut delta_rx) = tokio_mpsc::unbounded_channel::<()>();
    let started = Instant::now();

    let (result, ()) = bounded(async {
        let invoke = stream_chat_with_timeouts(
            &client,
            &request,
            &base_url,
            Some(&key),
            &cancellation,
            RequestTimeouts {
                total: Duration::from_millis(500),
                idle: Duration::from_millis(500),
            },
            move |event| {
                let is_delta = matches!(event, AiEvent::TextDelta { .. });
                sink.lock().expect("events lock").push(event);
                if is_delta {
                    let _ = delta_tx.send(());
                }
                Ok(())
            },
        );
        let cancel_after_delta = async {
            delta_rx.recv().await.expect("first SSE delta");
            cancellation.cancel();
        };
        tokio::join!(invoke, cancel_after_delta)
    })
    .await;
    let elapsed = started.elapsed();

    release_tx.send(()).expect("release server");
    server.join().expect("server thread");

    let outcome = result.expect("cancellation is an outcome, not an error");
    assert_eq!(outcome.stop_reason.as_deref(), Some("cancelled"));
    assert!(elapsed < Duration::from_millis(400));
    let events = events.lock().expect("events lock").clone();
    assert!(
        events
            .iter()
            .any(|event| matches!(event, AiEvent::TextDelta { text } if text == "Hello"))
    );
    assert!(
        !events
            .iter()
            .any(|event| matches!(event, AiEvent::TextDelta { text } if text == " late"))
    );
}

#[tokio::test]
async fn response_and_cancellation_race_is_always_valid_with_single_request() {
    let listener = TcpListener::bind("127.0.0.1:0").expect("bind test server");
    listener
        .set_nonblocking(true)
        .expect("set listener nonblocking");
    let address = listener.local_addr().expect("test server address");
    let base_url = format!("http://{address}");
    let response = compatible_tool_response();
    let captured = Arc::new(Mutex::new(Vec::new()));
    let server_captured = Arc::clone(&captured);
    let stop = Arc::new(AtomicBool::new(false));
    let server_stop = Arc::clone(&stop);
    let (received_tx, mut received_rx) = tokio_mpsc::unbounded_channel::<usize>();

    let server = thread::spawn(move || {
        let mut handled = 0_usize;
        while !server_stop.load(Ordering::SeqCst) {
            match listener.accept() {
                Ok((mut stream, _)) => {
                    let _ = stream.set_nonblocking(false);
                    let request = read_http_request(&mut stream);
                    server_captured.lock().expect("captured lock").push(request);
                    handled += 1;
                    let _ = received_tx.send(handled);
                    let delay_ms = match handled % 4 {
                        0 => 0,
                        1 => 0,
                        2 => 5,
                        _ => 2,
                    };
                    if delay_ms > 0 {
                        thread::sleep(Duration::from_millis(delay_ms));
                    }
                    write_ignored(&mut stream, &json_reply(&response));
                }
                Err(error) if error.kind() == std::io::ErrorKind::WouldBlock => {
                    thread::sleep(Duration::from_millis(1));
                }
                Err(error) => panic!("accept failed: {error}"),
            }
        }
    });

    let request = compatible_tool_request();
    let iterations = 12_usize;
    for iteration in 0..iterations {
        let cancellation = Cancellation::new();
        let cancel_delay_ms = match iteration % 4 {
            0 => 0,
            1 => 3,
            2 => 0,
            _ => 5,
        };
        let (result, events) = bounded(async {
            let invoke = invoke_with_options(
                &base_url,
                &request,
                &cancellation,
                Duration::from_millis(500),
            );
            let cancel_after_request = async {
                let seen = received_rx.recv().await.expect("server received request");
                assert_eq!(seen, iteration + 1);
                if cancel_delay_ms > 0 {
                    tokio::time::sleep(Duration::from_millis(cancel_delay_ms)).await;
                }
                cancellation.cancel();
            };
            tokio::join!(invoke, cancel_after_request).0
        })
        .await;

        let outcome = result.expect("race must never produce an error");
        match outcome.stop_reason.as_deref() {
            Some("cancelled") => {
                assert!(outcome.tool_calls.is_empty());
                assert!(events.is_empty());
            }
            Some("tool_calls") => {
                assert_eq!(outcome.tool_calls.len(), 1);
                assert_eq!(outcome.tool_calls[0].name, "plan");
                assert_eq!(
                    outcome.tool_calls[0].arguments,
                    json!({ "steps": ["Inspect src/main.ts"] })
                );
            }
            other => panic!("unexpected race outcome stop_reason: {other:?}"),
        }
    }

    tokio::time::sleep(Duration::from_millis(20)).await;
    stop.store(true, Ordering::SeqCst);
    server.join().expect("server thread");
    let captured = captured.lock().expect("captured lock").clone();
    assert_eq!(captured.len(), iterations);
}

#[tokio::test]
async fn transport_disconnect_before_headers_maps_to_provider_unreachable() {
    let (listener, base_url) = bind_test_listener();
    let server = thread::spawn(move || {
        let mut stream = accept_connection(&listener);
        let _ = read_http_request(&mut stream);
    });

    let request = compatible_tool_request();
    let cancellation = Cancellation::new();
    let (result, events) = bounded(invoke_with_options(
        &base_url,
        &request,
        &cancellation,
        Duration::from_secs(1),
    ))
    .await;
    server.join().expect("server thread");

    let error = result.expect_err("disconnect before headers should fail");
    assert_eq!(error.code, "provider_unreachable");
    assert_eq!(
        error.message,
        "Could not reach OpenAI-compatible. Check the network connection and endpoint."
    );
    assert!(events.is_empty());
}

#[tokio::test]
async fn non_streaming_body_disconnect_maps_to_provider_unreachable() {
    let (listener, base_url) = bind_test_listener();
    let response = compatible_tool_response();
    let (headers, body) = json_reply_parts(&response);
    let split = body.len() / 2;
    let server = thread::spawn(move || {
        let mut stream = accept_connection(&listener);
        let _ = read_http_request(&mut stream);
        write_ignored(&mut stream, &headers);
        write_ignored(&mut stream, &body[..split]);
    });

    let request = compatible_tool_request();
    let cancellation = Cancellation::new();
    let (result, events) = bounded(invoke_with_options(
        &base_url,
        &request,
        &cancellation,
        Duration::from_secs(1),
    ))
    .await;
    server.join().expect("server thread");

    let error = result.expect_err("truncated body should fail");
    assert_eq!(error.code, "provider_unreachable");
    assert_eq!(
        error.message,
        "Could not reach OpenAI-compatible. Check the network connection and endpoint."
    );
    assert!(events.is_empty());
}

#[tokio::test]
async fn sse_transport_disconnect_mid_body_maps_to_provider_stream_error() {
    let (listener, base_url) = bind_test_listener();
    let server = thread::spawn(move || {
        let mut stream = accept_connection(&listener);
        let _ = read_http_request(&mut stream);
        write_ignored(
            &mut stream,
            b"HTTP/1.1 200 OK\r\nContent-Type: text/event-stream\r\nContent-Length: 1000\r\nConnection: close\r\n\r\n",
        );
        write_ignored(
            &mut stream,
            b"data: {\"choices\":[{\"delta\":{\"content\":\"Partial\"}}]}\n\n",
        );
    });

    let request = openai_compatible_sse_request();
    let cancellation = Cancellation::new();
    let (result, _events) = bounded(invoke_with_options(
        &base_url,
        &request,
        &cancellation,
        Duration::from_secs(1),
    ))
    .await;
    server.join().expect("server thread");

    let error = result.expect_err("truncated SSE body should fail");
    assert_eq!(error.code, "provider_stream_error");
    assert_eq!(
        error.message,
        "The provider stream was interrupted before completion."
    );
}

/// Answers each connection with one raw response and returns the raw request text.
fn spawn_raw_server(responses: Vec<Vec<u8>>) -> (String, mpsc::Receiver<String>) {
    let listener = TcpListener::bind("127.0.0.1:0").expect("bind raw server");
    let address = listener.local_addr().expect("raw server address");
    let (sender, receiver) = mpsc::channel();

    thread::spawn(move || {
        for response in responses {
            let (mut stream, _) = listener.accept().expect("accept raw connection");
            let mut request = Vec::new();
            let mut buffer = [0_u8; 4096];
            while find_header_end(&request).is_none() {
                let read = stream.read(&mut buffer).expect("read raw request");
                if read == 0 {
                    break;
                }
                request.extend_from_slice(&buffer[..read]);
            }
            let _ = sender.send(String::from_utf8_lossy(&request).into_owned());
            // The client may stop reading once a limit is reached.
            let _ = stream.write_all(&response);
        }
    });

    (format!("http://{address}"), receiver)
}

fn ok_response(body: &[u8]) -> Vec<u8> {
    let mut response = format!(
        "HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n",
        body.len()
    )
    .into_bytes();
    response.extend_from_slice(body);
    response
}

#[tokio::test]
async fn redirects_never_carry_a_key_or_prompt_to_another_address() {
    let http = crate::ai::AiRuntime::new().expect("runtime").http;
    let key = SecretString::from(TEST_KEY.to_string());

    for provider in [
        ProviderId::OpenaiCompatible,
        ProviderId::Anthropic,
        ProviderId::Google,
    ] {
        let (other, other_requests) = spawn_raw_server(vec![ok_response(b"{\"data\":[]}"); 2]);
        let redirect = format!(
            "HTTP/1.1 307 Temporary Redirect\r\nLocation: {}/v1\r\nContent-Length: 0\r\nConnection: close\r\n\r\n",
            other.replace("127.0.0.1", "localhost")
        )
        .into_bytes();
        let (base_url, _requests) = spawn_raw_server(vec![redirect.clone(), redirect]);

        let models = crate::ai::catalog::fetch_models(&http, provider, &base_url, Some(&key))
            .await
            .expect_err("model list redirect");
        assert_eq!(models.code, "provider_redirect_blocked");

        let chat = stream_chat(
            &http,
            &request_for(provider, vec![user_message("private prompt")], None),
            &base_url,
            Some(&key),
            &Cancellation::new(),
            |_| Ok(()),
        )
        .await
        .expect_err("chat redirect");
        assert_eq!(chat.code, "provider_redirect_blocked");
        assert!(
            other_requests.try_recv().is_err(),
            "{provider:?} followed a redirect"
        );
    }
}

#[tokio::test]
async fn gemini_key_travels_in_a_header_and_not_in_the_address() {
    let http = crate::ai::AiRuntime::new().expect("runtime").http;
    let key = SecretString::from(TEST_KEY.to_string());
    let (base_url, requests) = spawn_raw_server(vec![
        ok_response(b"{\"models\":[]}"),
        ok_response(b"{\"candidates\":[]}"),
    ]);

    crate::ai::catalog::fetch_models(&http, ProviderId::Google, &base_url, Some(&key))
        .await
        .expect("model list");
    let _ = stream_chat(
        &http,
        &request_for(
            ProviderId::Google,
            vec![user_message("hi")],
            Some(tool_definitions()),
        ),
        &base_url,
        Some(&key),
        &Cancellation::new(),
        |_| Ok(()),
    )
    .await;

    for _ in 0..2 {
        let request = requests
            .recv_timeout(Duration::from_secs(5))
            .expect("captured request");
        let (request_line, headers) = request.split_once("\r\n").expect("request line");
        assert!(!request_line.contains(TEST_KEY), "{request_line}");
        assert!(headers.contains(&format!("x-goog-api-key: {TEST_KEY}")));
    }
}

#[tokio::test]
async fn oversized_provider_responses_are_refused() {
    let http = crate::ai::AiRuntime::new().expect("runtime").http;
    let oversized = ok_response(&vec![b' '; 16 * 1024 * 1024 + 1]);
    let (base_url, _requests) = spawn_raw_server(vec![oversized.clone(), oversized]);

    let models =
        crate::ai::catalog::fetch_models(&http, ProviderId::OpenaiCompatible, &base_url, None)
            .await
            .expect_err("model list");
    assert_eq!(models.code, "provider_response_too_large");

    let chat = stream_chat(
        &http,
        &request_for(
            ProviderId::OpenaiCompatible,
            vec![user_message("hi")],
            Some(tool_definitions()),
        ),
        &base_url,
        None,
        &Cancellation::new(),
        |_| Ok(()),
    )
    .await
    .expect_err("chat body");
    assert_eq!(chat.code, "provider_response_too_large");
}

#[tokio::test]
async fn kloster_uses_its_token_and_reads_prices() {
    let client = reqwest::Client::builder()
        .no_proxy()
        .build()
        .expect("http client");
    let key = SecretString::from(TEST_KEY.to_string());
    let account = json!({
        "email": "ali@example.com", "plan": "free", "plan_until": null,
        "credits": { "free": 230_000, "paid": 0 }
    });
    let list = json!({ "data": [{
        "id": "maker/writer", "name": "Maker: Writer",
        "kloster": { "task_cost": 9_000, "free": true }
    }] });
    let (base_url, captured, server) =
        spawn_mock_server(vec![json_reply(&account), json_reply(&list)]);
    let models = fetch_models(&client, ProviderId::Kloster, &base_url, Some(&key))
        .await
        .expect("models");
    server.join().expect("mock server");
    assert_eq!(models[0].task_cost, Some(9_000));
    assert_eq!(models[0].free_credits, Some(true));
    assert_eq!(captured.lock().expect("captured lock")[0].path, "/account");
}

#[tokio::test]
async fn kloster_refusal_keeps_its_reason() {
    let body = json!({ "error": { "code": 402, "name": "credits_used_up", "message": "x" } });
    let body = body.to_string();
    let reply = format!(
        "HTTP/1.1 402 Payment Required\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}",
        body.len()
    );
    let (base_url, _, server) = spawn_mock_server(vec![reply.into_bytes()]);
    let request = request_for(ProviderId::Kloster, vec![user_message("Hi")], None);
    let (result, _) = invoke_with_options(
        &base_url,
        &request,
        &Cancellation::new(),
        Duration::from_secs(5),
    )
    .await;
    server.join().expect("mock server");
    assert_eq!(result.expect_err("refusal").code, "kloster_credits_used_up");
}

#[tokio::test]
async fn kloster_mock_provider_completes_agent_tool_flow() {
    run_full_flow(ProviderId::Kloster).await;
}

/// The real server from `apps/server` with its stand-in for Google and GitHub, which agrees at once.
/// The client plays the browser: it keeps the cookie and follows every address.
#[tokio::test]
#[ignore = "needs the running server; see apps/server/README.md"]
async fn kloster_server_signs_in_through_the_browser() {
    let base_url = format!(
        "{}/v1",
        std::env::var("KLOSTER_TEST_SERVER").expect("address")
    );
    let client = reqwest::Client::new();
    let super::kloster::Ways { ways, .. } = super::kloster::ways(&client, &base_url)
        .await
        .expect("ways");
    assert_eq!(ways.len(), 2);

    for way in ways {
        let key = super::kloster::sign_in_in_browser(
            &client,
            &base_url,
            (way, "ru"),
            &Cancellation::new(),
            Duration::from_secs(20),
            |page| {
                let page = page.clone();
                tokio::spawn(async move { walk(page).await });
                Ok(())
            },
        )
        .await
        .expect("sign in");
        let account = super::kloster::account(&client, &base_url, &key)
            .await
            .expect("account");
        assert_eq!(account.email, "google-or-github@example.com");
    }
}

async fn walk(mut page: url::Url) {
    let browser = reqwest::Client::builder()
        .redirect(reqwest::redirect::Policy::none())
        .build()
        .expect("browser");
    let mut cookie = String::new();
    loop {
        let answer = browser
            .get(page.clone())
            .header("Cookie", &cookie)
            .send()
            .await
            .expect("page");
        if let Some(set) = answer.headers().get("set-cookie") {
            cookie = set
                .to_str()
                .expect("cookie")
                .split(';')
                .next()
                .expect("pair")
                .to_string();
        }
        let Some(next) = answer.headers().get("location") else {
            return;
        };
        page = page.join(next.to_str().expect("address")).expect("url");
    }
}

/// The real server from `apps/server` with its fake OpenRouter:
/// `KLOSTER_TEST_SERVER` is its address and `KLOSTER_TEST_CODE` a code sent to `rust@example.com`.
#[tokio::test]
#[ignore = "needs the running server; see apps/server/README.md"]
async fn kloster_server_signs_in_answers_and_charges() {
    let base_url = format!(
        "{}/v1",
        std::env::var("KLOSTER_TEST_SERVER").expect("address")
    );
    let code = std::env::var("KLOSTER_TEST_CODE").expect("code");
    let client = reqwest::Client::new();
    let email = "rust@example.com";
    let wrong = super::kloster::sign_in(&client, &base_url, email, "nope").await;
    assert_eq!(wrong.expect_err("wrong code").code, "kloster_code_wrong");
    let key = super::kloster::sign_in(&client, &base_url, email, &code)
        .await
        .expect("sign in");
    let before = super::kloster::account(&client, &base_url, &key)
        .await
        .expect("account");
    assert_eq!(before.credits.free, 230_000);
    let models = fetch_models(&client, ProviderId::Kloster, &base_url, Some(&key))
        .await
        .expect("models");
    let cheap = models
        .iter()
        .find(|model| model.free_credits == Some(true))
        .expect("a cheap model");
    let dear = models
        .iter()
        .find(|model| model.free_credits == Some(false))
        .expect("a dear model");

    let ask = async |model: &str| {
        let mut request = request_for(ProviderId::Kloster, vec![user_message("Hi")], None);
        request.model = model.to_string();
        stream_chat(
            &client,
            &request,
            &base_url,
            Some(&key),
            &Cancellation::new(),
            |_| Ok(()),
        )
        .await
    };
    let outcome = ask(&cheap.id).await.expect("answer");
    assert_eq!(outcome.output_tokens, Some(20));
    let after = super::kloster::account(&client, &base_url, &key)
        .await
        .expect("account");
    assert!(after.credits.free < before.credits.free);
    assert_eq!(
        ask(&dear.id).await.expect_err("needs a plan").code,
        "kloster_plan_needed"
    );

    super::kloster::delete_account(&client, &base_url, &key)
        .await
        .expect("delete the account");
    let gone = super::kloster::account(&client, &base_url, &key).await;
    assert_eq!(gone.expect_err("deleted").code, "kloster_signed_out");
    let ended = super::kloster::sign_out(&client, &base_url, &key).await;
    ended.expect("signing out twice is harmless");
}

use crate::ai::Cancellation;
use crate::ai::transport::stream_chat;
use crate::ai::types::{
    AiEvent, ChatMessage, ChatRole, GenerationSettings, ProviderId, StreamOutcome, StreamRequest,
    ToolCall, ToolDefinition,
};
use secrecy::SecretString;
use serde_json::{Value, json};
use std::io::{Read, Write};
use std::net::{TcpListener, TcpStream};
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::Duration;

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
    responses: Vec<Value>,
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
        for response in responses {
            let (mut stream, _) = listener.accept().expect("accept request");
            let request = read_http_request(&mut stream);
            captured_thread.lock().expect("captured lock").push(request);

            let body = response.to_string();
            let reply = format!(
                "HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{}",
                body.len(),
                body
            );
            stream
                .write_all(reply.as_bytes())
                .expect("write mock response");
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
            temperature: Some(0.2),
        }),
        tools,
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

fn response_for_calls(provider: ProviderId, calls: &[ToolCall]) -> Value {
    match provider {
        ProviderId::Openai | ProviderId::OpenaiCompatible => {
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
                    "finish_reason": "tool_calls"
                }],
                "usage": { "prompt_tokens": 10, "completion_tokens": 5 }
            })
        }
        ProviderId::Anthropic => {
            let content = calls
                .iter()
                .map(|call| {
                    json!({
                        "type": "tool_use",
                        "id": call.id,
                        "name": call.name,
                        "input": call.arguments,
                    })
                })
                .collect::<Vec<_>>();
            json!({
                "content": content,
                "stop_reason": "tool_use",
                "usage": { "input_tokens": 10, "output_tokens": 5 }
            })
        }
        ProviderId::Google => {
            let parts = calls
                .iter()
                .map(|call| {
                    json!({
                        "functionCall": {
                            "name": call.name,
                            "args": call.arguments,
                        }
                    })
                })
                .collect::<Vec<_>>();
            json!({
                "candidates": [{
                    "content": { "parts": parts },
                    "finishReason": "STOP"
                }],
                "usageMetadata": { "promptTokenCount": 10, "candidatesTokenCount": 5 }
            })
        }
    }
}

fn provider_call(provider: ProviderId, suffix: &str, name: &str, arguments: Value) -> ToolCall {
    let id = match provider {
        ProviderId::Anthropic => format!("toolu_{suffix}"),
        ProviderId::Google => format!("gemini_{suffix}"),
        ProviderId::Openai | ProviderId::OpenaiCompatible => format!("call_{suffix}"),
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
    });

    for (call, result) in assistant_calls.iter().zip(results) {
        messages.push(ChatMessage {
            role: ChatRole::Tool,
            content: (*result).to_string(),
            tool_calls: Vec::new(),
            tool_call_id: Some(call.id.clone()),
            tool_name: Some(call.name.clone()),
        });
    }
}

fn assert_request_shape(provider: ProviderId, captured: &[CapturedRequest]) {
    assert!(!captured.is_empty());
    let first = &captured[0];

    match provider {
        ProviderId::Openai | ProviderId::OpenaiCompatible => {
            assert!(first.path.contains("/chat/completions"));
            assert_eq!(first.body["stream"], false);
            assert_eq!(first.body["tools"][0]["type"], "function");
            assert!(
                captured[1..].iter().any(|request| {
                    request.body["messages"].as_array().is_some_and(|messages| {
                        messages.iter().any(|message| {
                            message["role"] == "tool"
                                && message["tool_call_id"]
                                    .as_str()
                                    .is_some_and(|id| !id.is_empty())
                        })
                    })
                }),
                "OpenAI history must contain tool result messages"
            );
        }
        ProviderId::Anthropic => {
            assert!(first.path.contains("/messages"));
            assert_eq!(first.body["stream"], false);
            assert_eq!(
                first.body["tools"][0]["input_schema"]["required"][0],
                "steps"
            );
            assert!(
                captured[1..].iter().any(|request| {
                    request.body["messages"].as_array().is_some_and(|messages| {
                        messages.iter().any(|message| {
                            message["content"].as_array().is_some_and(|blocks| {
                                blocks.iter().any(|block| {
                                    block["type"] == "tool_result"
                                        && block["tool_use_id"]
                                            .as_str()
                                            .is_some_and(|id| !id.is_empty())
                                })
                            })
                        })
                    })
                }),
                "Anthropic history must contain tool_result blocks"
            );
        }
        ProviderId::Google => {
            assert!(first.path.contains(":generateContent"));
            assert!(!first.path.contains(":streamGenerateContent"));
            assert!(first.path.contains("alt=sse") == false);
            assert_eq!(
                first.body["tools"][0]["functionDeclarations"][0]["name"],
                "plan"
            );
            assert!(
                captured[1..].iter().any(|request| {
                    request.body["contents"].as_array().is_some_and(|contents| {
                        contents.iter().any(|content| {
                            content["parts"].as_array().is_some_and(|parts| {
                                parts.iter().any(|part| {
                                    part["functionResponse"]["name"]
                                        .as_str()
                                        .is_some_and(|name| !name.is_empty())
                                })
                            })
                        })
                    })
                }),
                "Gemini history must contain functionResponse parts"
            );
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
        .map(|call| response_for_calls(provider, std::slice::from_ref(call)))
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

    for (index, expected) in calls.iter().enumerate() {
        let request = request_for(provider, messages.clone(), Some(tools.clone()));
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
    let (base_url, _captured, server) =
        spawn_mock_server(vec![response_for_calls(provider, &calls)]);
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

#[tokio::test]
async fn invalid_provider_tool_arguments_are_normalized_without_panicking() {
    let (base_url, _captured, server) = spawn_mock_server(vec![
        json!({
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
        }),
        json!({
            "candidates": [{
                "content": { "parts": [{ "functionCall": { "name": "read_file", "args": "not-an-object" } }] },
                "finishReason": "STOP"
            }]
        }),
    ]);

    let (openai, _) = invoke(
        ProviderId::Openai,
        &base_url,
        &request_for(
            ProviderId::Openai,
            vec![user_message("Read a.ts")],
            Some(tool_definitions()),
        ),
    )
    .await;
    assert_eq!(openai.tool_calls[0].name, "read_file");
    assert_eq!(openai.tool_calls[0].arguments["_raw"], "{not-json");

    let (gemini, _) = invoke(
        ProviderId::Google,
        &base_url,
        &request_for(
            ProviderId::Google,
            vec![user_message("Read a.ts")],
            Some(tool_definitions()),
        ),
    )
    .await;
    assert_eq!(gemini.tool_calls[0].name, "read_file");
    assert_eq!(gemini.tool_calls[0].arguments["_raw"], "not-an-object");

    server.join().expect("mock server");
}

#[tokio::test]
async fn incomplete_anthropic_tool_use_blocks_are_ignored() {
    let (base_url, _captured, server) = spawn_mock_server(vec![json!({
        "content": [
            { "type": "tool_use", "id": "toolu_bad", "name": "", "input": {} },
            { "type": "tool_use", "id": "", "name": "plan", "input": { "steps": ["x"] } },
            { "type": "text", "text": "No usable tool." }
        ],
        "stop_reason": "tool_use"
    })]);

    let (outcome, events) = invoke(
        ProviderId::Anthropic,
        &base_url,
        &request_for(
            ProviderId::Anthropic,
            vec![user_message("Read a.ts")],
            Some(tool_definitions()),
        ),
    )
    .await;
    server.join().expect("mock server");

    assert!(outcome.tool_calls.is_empty());
    assert!(
        events
            .iter()
            .any(|event| matches!(event, AiEvent::TextDelta { text } if text == "No usable tool."))
    );
}

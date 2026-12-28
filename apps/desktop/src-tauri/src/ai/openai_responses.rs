use super::errors::stream_error;
use super::parsers::{ParsedChunk, parse_json};
use super::types::{ChatRole, ProviderId, StreamRequest};
use crate::error::CommandResult;
use secrecy::SecretString;
use serde_json::{Map, Value, json};

/// Request body for `POST /responses`. OpenAI's reasoning models take function tools only there.
/// `store` is off, so the conversation is not kept at OpenAI and every request carries its own
/// history.
pub(crate) fn responses_payload(request: &StreamRequest) -> Value {
    let mut input = Vec::new();

    for message in &request.messages {
        match message.role {
            ChatRole::User if !message.images.is_empty() => {
                let mut parts = vec![json!({ "type": "input_text", "text": message.content })];
                parts.extend(
                    message.images.iter().map(
                        |image| json!({ "type": "input_image", "image_url": image.data_url() }),
                    ),
                );
                input.push(json!({ "role": "user", "content": parts }));
            }
            ChatRole::User => input.push(json!({ "role": "user", "content": message.content })),
            ChatRole::Tool => input.push(json!({
                "type": "function_call_output",
                "call_id": message.tool_call_id.as_deref().unwrap_or_default(),
                "output": message.content,
            })),
            ChatRole::Assistant => {
                if let Some(turn) = request.turn_for(message) {
                    input.extend(turn.items.iter().cloned());
                    continue;
                }
                if !message.content.is_empty() {
                    input.push(json!({ "role": "assistant", "content": message.content }));
                }
                input.extend(message.tool_calls.iter().map(|call| {
                    json!({
                        "type": "function_call",
                        "call_id": call.id,
                        "name": call.name,
                        "arguments": call.arguments.to_string(),
                    })
                }));
            }
        }
    }

    let mut payload = Map::new();
    payload.insert("model".to_string(), json!(request.model.trim()));
    payload.insert("input".to_string(), Value::Array(input));
    payload.insert("store".to_string(), json!(false));
    payload.insert("stream".to_string(), json!(true));

    if let Some(system) = request.system_instructions.as_deref().map(str::trim) {
        if !system.is_empty() {
            payload.insert("instructions".to_string(), json!(system));
        }
    }

    if let Some(tools) = request.tools.as_ref().filter(|tools| !tools.is_empty()) {
        let tools = tools
            .iter()
            .map(|tool| {
                json!({
                    "type": "function",
                    "name": tool.name,
                    "description": tool.description,
                    "parameters": tool.parameters,
                    "strict": false,
                })
            })
            .collect();
        payload.insert("tools".to_string(), Value::Array(tools));
    }

    if let Some(max_tokens) = request
        .settings
        .as_ref()
        .and_then(|settings| settings.max_tokens)
    {
        payload.insert("max_output_tokens".to_string(), json!(max_tokens));
    }

    Value::Object(payload)
}

pub(crate) fn parse_response_event(
    provider: ProviderId,
    data: &str,
    key: Option<&SecretString>,
) -> CommandResult<ParsedChunk> {
    let value = parse_json(provider, data, key)?;
    let mut parsed = ParsedChunk::default();

    match value
        .get("type")
        .and_then(Value::as_str)
        .unwrap_or_default()
    {
        "response.output_text.delta" | "response.refusal.delta" => {
            if let Some(text) = value
                .get("delta")
                .and_then(Value::as_str)
                .filter(|text| !text.is_empty())
            {
                parsed.texts.push(text.to_string());
            }
        }
        kind @ ("response.completed" | "response.incomplete") => {
            parsed.input_tokens = value
                .pointer("/response/usage/input_tokens")
                .and_then(Value::as_u64);
            parsed.output_tokens = value
                .pointer("/response/usage/output_tokens")
                .and_then(Value::as_u64);
            parsed.stop_reason = Some(
                value
                    .pointer("/response/incomplete_details/reason")
                    .and_then(Value::as_str)
                    .unwrap_or(if kind == "response.completed" {
                        "completed"
                    } else {
                        "max_output_tokens"
                    })
                    .to_string(),
            );
            parsed.done = true;
        }
        "response.failed" | "error" => return Err(stream_error(provider, data, key)),
        _ => {}
    }

    Ok(parsed)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::ai::turns::ProviderTurn;
    use crate::ai::types::{ChatMessage, GenerationSettings, ToolCall, ToolDefinition};

    fn message(role: ChatRole, content: &str) -> ChatMessage {
        ChatMessage {
            role,
            content: content.to_string(),
            tool_calls: Vec::new(),
            tool_call_id: None,
            tool_name: None,
            images: Vec::new(),
        }
    }

    fn tool_request() -> StreamRequest {
        let mut assistant = message(ChatRole::Assistant, "Reading.");
        assistant.tool_calls = vec![ToolCall {
            id: "call_1".to_string(),
            name: "read_file".to_string(),
            arguments: json!({ "path": "a.ts" }),
        }];
        let mut result = message(ChatRole::Tool, "file body");
        result.tool_call_id = Some("call_1".to_string());
        result.tool_name = Some("read_file".to_string());

        StreamRequest {
            provider: ProviderId::Openai,
            model: " gpt-test ".to_string(),
            messages: vec![message(ChatRole::User, "read a.ts"), assistant, result],
            system_instructions: Some("Be concise.".to_string()),
            settings: Some(GenerationSettings {
                max_tokens: Some(2_048),
                reasoning: None,
            }),
            tools: Some(vec![ToolDefinition {
                name: "read_file".to_string(),
                description: "Read a project file.".to_string(),
                parameters: json!({ "type": "object", "properties": {} }),
            }]),
            provider_turns: Vec::new(),
        }
    }

    #[test]
    fn maps_the_conversation_and_tools_to_response_items() {
        let payload = responses_payload(&tool_request());

        assert_eq!(payload["model"], "gpt-test");
        assert_eq!(payload["instructions"], "Be concise.");
        assert_eq!(payload["store"], false);
        assert_eq!(payload["stream"], true);
        assert_eq!(payload["max_output_tokens"], 2_048);
        assert_eq!(payload["tools"][0]["name"], "read_file");
        assert_eq!(payload["tools"][0]["strict"], false);
        assert_eq!(
            payload["input"],
            json!([
                { "role": "user", "content": "read a.ts" },
                { "role": "assistant", "content": "Reading." },
                { "type": "function_call", "call_id": "call_1", "name": "read_file", "arguments": "{\"path\":\"a.ts\"}" },
                { "type": "function_call_output", "call_id": "call_1", "output": "file body" },
            ])
        );
    }

    #[test]
    fn sends_the_recorded_reasoning_back_before_its_call() {
        let mut request = tool_request();
        let reasoning =
            json!({ "type": "reasoning", "id": "rs_1", "summary": [], "encrypted_content": "enc" });
        let call = json!({ "type": "function_call", "call_id": "call_1", "name": "read_file", "arguments": "{ \"path\": \"a.ts\" }" });
        request.attach_turns(vec![ProviderTurn {
            provider: ProviderId::Openai,
            model: "gpt-test".to_string(),
            call_ids: vec!["call_1".to_string()],
            items: vec![reasoning.clone(), call.clone()],
            prefix: None,
        }]);

        let payload = responses_payload(&request);
        assert_eq!(payload["input"][1], reasoning);
        assert_eq!(payload["input"][2], call);
        assert_eq!(payload["input"][3]["type"], "function_call_output");
    }

    #[test]
    fn leaves_out_what_was_not_asked_for() {
        let mut request = tool_request();
        request.tools = None;
        request.settings = None;
        request.system_instructions = None;
        let payload = responses_payload(&request);
        for field in ["tools", "max_output_tokens", "instructions", "temperature"] {
            assert!(payload.get(field).is_none(), "{field}");
        }
    }

    #[test]
    fn reads_text_usage_and_how_the_response_ended() {
        let provider = ProviderId::Openai;
        let text = parse_response_event(
            provider,
            r#"{"type":"response.output_text.delta","delta":"Hi"}"#,
            None,
        )
        .expect("text");
        assert_eq!(text.texts, vec!["Hi"]);
        assert!(!text.done);

        let done = parse_response_event(
            provider,
            r#"{"type":"response.completed","response":{"usage":{"input_tokens":4,"output_tokens":2}}}"#,
            None,
        )
        .expect("completed");
        assert!(done.done);
        assert_eq!(done.stop_reason.as_deref(), Some("completed"));
        assert_eq!((done.input_tokens, done.output_tokens), (Some(4), Some(2)));

        let cut = parse_response_event(
            provider,
            r#"{"type":"response.incomplete","response":{"incomplete_details":{"reason":"max_output_tokens"}}}"#,
            None,
        )
        .expect("incomplete");
        assert_eq!(cut.stop_reason.as_deref(), Some("max_output_tokens"));

        let ignored = parse_response_event(
            provider,
            r#"{"type":"response.reasoning_summary_text.delta","delta":"thinking"}"#,
            None,
        )
        .expect("ignored");
        assert!(ignored.texts.is_empty());
    }

    #[test]
    fn reports_a_failed_response_without_the_key() {
        let key = SecretString::from("secret-key".to_string());
        for data in [
            r#"{"type":"response.failed","response":{"error":{"code":"server_error","message":"broke at secret-key"}}}"#,
            r#"{"type":"error","code":"server_error","message":"broke at secret-key"}"#,
        ] {
            let error =
                parse_response_event(ProviderId::Openai, data, Some(&key)).expect_err("failure");
            assert_eq!(error.code, "provider_stream_error");
            assert!(error.message.contains("broke at"), "{}", error.message);
            assert!(!error.message.contains("secret-key"));
        }
    }
}

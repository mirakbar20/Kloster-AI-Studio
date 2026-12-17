use super::errors::stream_error;
use super::types::{ProviderId, ToolCall};
use crate::error::{CommandError, CommandResult};
use secrecy::SecretString;
use serde_json::Value;

#[derive(Debug, Default, PartialEq, Eq)]
pub(crate) struct ParsedChunk {
    pub texts: Vec<String>,
    pub input_tokens: Option<u64>,
    pub output_tokens: Option<u64>,
    pub stop_reason: Option<String>,
    pub tool_calls: Vec<ToolCall>,
    pub done: bool,
}

fn tool_arguments(value: Option<&Value>) -> Value {
    match value {
        Some(Value::Object(map)) => Value::Object(map.clone()),
        Some(Value::String(raw)) => serde_json::from_str::<Value>(raw)
            .ok()
            .filter(Value::is_object)
            .unwrap_or_else(|| serde_json::json!({ "_raw": raw })),
        _ => serde_json::json!({}),
    }
}

fn parse_json(
    provider: ProviderId,
    data: &str,
    key: Option<&SecretString>,
) -> CommandResult<Value> {
    serde_json::from_str(data).map_err(|_| stream_error(provider, data, key))
}

pub(crate) fn parse_openai_chunk(
    provider: ProviderId,
    data: &str,
    key: Option<&SecretString>,
) -> CommandResult<ParsedChunk> {
    let value = parse_json(provider, data, key)?;

    if value.get("error").is_some() {
        return Err(stream_error(provider, data, key));
    }

    let mut parsed = ParsedChunk::default();

    if let Some(choices) = value.get("choices").and_then(Value::as_array) {
        for choice in choices {
            if let Some(text) = choice
                .pointer("/delta/content")
                .and_then(Value::as_str)
                .filter(|text| !text.is_empty())
            {
                parsed.texts.push(text.to_string());
            }

            if let Some(reason) = choice
                .get("finish_reason")
                .and_then(Value::as_str)
                .filter(|reason| !reason.is_empty())
            {
                parsed.stop_reason = Some(reason.to_string());
            }
        }
    }

    if let Some(usage) = value.get("usage").filter(|usage| usage.is_object()) {
        parsed.input_tokens = usage.get("prompt_tokens").and_then(Value::as_u64);
        parsed.output_tokens = usage.get("completion_tokens").and_then(Value::as_u64);
    }

    Ok(parsed)
}

pub(crate) fn parse_anthropic_event(
    provider: ProviderId,
    data: &str,
    key: Option<&SecretString>,
) -> CommandResult<ParsedChunk> {
    let value = parse_json(provider, data, key)?;
    let event_type = value.get("type").and_then(Value::as_str).unwrap_or("");
    let mut parsed = ParsedChunk::default();

    match event_type {
        "message_start" => {
            parsed.input_tokens = value
                .pointer("/message/usage/input_tokens")
                .and_then(Value::as_u64);
        }
        "content_block_delta" => {
            if let Some(text) = value
                .pointer("/delta/text")
                .and_then(Value::as_str)
                .filter(|text| !text.is_empty())
            {
                parsed.texts.push(text.to_string());
            }
        }
        "message_delta" => {
            parsed.output_tokens = value
                .pointer("/usage/output_tokens")
                .and_then(Value::as_u64);

            if let Some(reason) = value
                .pointer("/delta/stop_reason")
                .and_then(Value::as_str)
                .filter(|reason| !reason.is_empty())
            {
                parsed.stop_reason = Some(reason.to_string());
            }
        }
        "message_stop" => {
            parsed.done = true;
        }
        "error" => {
            return Err(stream_error(provider, data, key));
        }
        _ => {}
    }

    Ok(parsed)
}

pub(crate) fn parse_gemini_chunk(
    provider: ProviderId,
    data: &str,
    key: Option<&SecretString>,
) -> CommandResult<ParsedChunk> {
    let value = parse_json(provider, data, key)?;

    if let Some(reason) = value
        .pointer("/promptFeedback/blockReason")
        .and_then(Value::as_str)
        .filter(|reason| !reason.is_empty())
    {
        return Err(CommandError::new(
            "provider_blocked",
            format!("Gemini blocked the request: {reason}"),
        ));
    }

    let mut parsed = ParsedChunk::default();

    if let Some(candidates) = value.get("candidates").and_then(Value::as_array) {
        for candidate in candidates {
            if let Some(parts) = candidate
                .pointer("/content/parts")
                .and_then(Value::as_array)
            {
                for part in parts {
                    if let Some(text) = part
                        .get("text")
                        .and_then(Value::as_str)
                        .filter(|text| !text.is_empty())
                    {
                        parsed.texts.push(text.to_string());
                    }
                }
            }

            if let Some(reason) = candidate
                .get("finishReason")
                .and_then(Value::as_str)
                .filter(|reason| !reason.is_empty())
            {
                parsed.stop_reason = Some(reason.to_string());
            }
        }
    }

    if let Some(usage) = value.get("usageMetadata").filter(|usage| usage.is_object()) {
        parsed.input_tokens = usage.get("promptTokenCount").and_then(Value::as_u64);
        parsed.output_tokens = usage.get("candidatesTokenCount").and_then(Value::as_u64);
    }

    Ok(parsed)
}

pub(crate) fn parse_non_streaming_openai(
    provider: ProviderId,
    data: &str,
    key: Option<&SecretString>,
) -> CommandResult<ParsedChunk> {
    let value = parse_json(provider, data, key)?;

    if value.get("error").is_some() {
        return Err(stream_error(provider, data, key));
    }

    let choice = value
        .get("choices")
        .and_then(Value::as_array)
        .and_then(|choices| choices.first())
        .ok_or_else(|| stream_error(provider, data, key))?;

    let mut parsed = ParsedChunk::default();

    if let Some(text) = choice
        .pointer("/message/content")
        .and_then(Value::as_str)
        .filter(|text| !text.is_empty())
    {
        parsed.texts.push(text.to_string());
    }

    if let Some(tool_calls) = choice
        .pointer("/message/tool_calls")
        .and_then(Value::as_array)
    {
        for call in tool_calls {
            let id = call
                .get("id")
                .and_then(Value::as_str)
                .unwrap_or("")
                .to_string();
            let name = call
                .pointer("/function/name")
                .and_then(Value::as_str)
                .unwrap_or("")
                .to_string();

            if name.is_empty() {
                continue;
            }

            parsed.tool_calls.push(ToolCall {
                id: if id.is_empty() {
                    format!("call_{}", parsed.tool_calls.len() + 1)
                } else {
                    id
                },
                name,
                arguments: tool_arguments(call.pointer("/function/arguments")),
            });
        }
    }

    if let Some(reason) = choice
        .get("finish_reason")
        .and_then(Value::as_str)
        .filter(|reason| !reason.is_empty())
    {
        parsed.stop_reason = Some(reason.to_string());
    }

    if let Some(usage) = value.get("usage").filter(|usage| usage.is_object()) {
        parsed.input_tokens = usage.get("prompt_tokens").and_then(Value::as_u64);
        parsed.output_tokens = usage.get("completion_tokens").and_then(Value::as_u64);
    }

    Ok(parsed)
}

pub(crate) fn parse_non_streaming_anthropic(
    provider: ProviderId,
    data: &str,
    key: Option<&SecretString>,
) -> CommandResult<ParsedChunk> {
    let value = parse_json(provider, data, key)?;

    if value.get("type").and_then(Value::as_str) == Some("error") || value.get("error").is_some() {
        return Err(stream_error(provider, data, key));
    }

    let mut parsed = ParsedChunk::default();

    if let Some(blocks) = value.get("content").and_then(Value::as_array) {
        for block in blocks {
            match block.get("type").and_then(Value::as_str) {
                Some("text") => {
                    if let Some(text) = block
                        .get("text")
                        .and_then(Value::as_str)
                        .filter(|text| !text.is_empty())
                    {
                        parsed.texts.push(text.to_string());
                    }
                }
                Some("tool_use") => {
                    let name = block
                        .get("name")
                        .and_then(Value::as_str)
                        .unwrap_or("")
                        .to_string();
                    let id = block
                        .get("id")
                        .and_then(Value::as_str)
                        .unwrap_or("")
                        .to_string();

                    if !name.is_empty() && !id.is_empty() {
                        parsed.tool_calls.push(ToolCall {
                            id,
                            name,
                            arguments: tool_arguments(block.get("input")),
                        });
                    }
                }
                _ => {}
            }
        }
    }

    parsed.stop_reason = value
        .get("stop_reason")
        .and_then(Value::as_str)
        .map(str::to_string);
    parsed.input_tokens = value.pointer("/usage/input_tokens").and_then(Value::as_u64);
    parsed.output_tokens = value
        .pointer("/usage/output_tokens")
        .and_then(Value::as_u64);

    Ok(parsed)
}

pub(crate) fn parse_non_streaming_gemini(
    provider: ProviderId,
    data: &str,
    key: Option<&SecretString>,
) -> CommandResult<ParsedChunk> {
    let value = parse_json(provider, data, key)?;

    if let Some(reason) = value
        .pointer("/promptFeedback/blockReason")
        .and_then(Value::as_str)
        .filter(|reason| !reason.is_empty())
    {
        return Err(CommandError::new(
            "provider_blocked",
            format!("Gemini blocked the request: {reason}"),
        ));
    }

    let mut parsed = ParsedChunk::default();

    if let Some(candidates) = value.get("candidates").and_then(Value::as_array) {
        for candidate in candidates {
            if let Some(parts) = candidate
                .pointer("/content/parts")
                .and_then(Value::as_array)
            {
                for part in parts {
                    if let Some(text) = part
                        .get("text")
                        .and_then(Value::as_str)
                        .filter(|text| !text.is_empty())
                    {
                        parsed.texts.push(text.to_string());
                    }

                    if let Some(name) = part
                        .pointer("/functionCall/name")
                        .and_then(Value::as_str)
                        .filter(|name| !name.is_empty())
                    {
                        parsed.tool_calls.push(ToolCall {
                            id: format!("gemini_{}", uuid::Uuid::new_v4()),
                            name: name.to_string(),
                            arguments: tool_arguments(part.pointer("/functionCall/args")),
                        });
                    }
                }
            }

            if let Some(reason) = candidate
                .get("finishReason")
                .and_then(Value::as_str)
                .filter(|reason| !reason.is_empty())
            {
                parsed.stop_reason = Some(reason.to_string());
            }
        }
    }

    if let Some(usage) = value.get("usageMetadata").filter(|usage| usage.is_object()) {
        parsed.input_tokens = usage.get("promptTokenCount").and_then(Value::as_u64);
        parsed.output_tokens = usage.get("candidatesTokenCount").and_then(Value::as_u64);
    }

    Ok(parsed)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn secret(value: &str) -> SecretString {
        SecretString::from(value.to_string())
    }

    #[test]
    fn parses_openai_text_finish_and_usage() {
        let text = parse_openai_chunk(
            ProviderId::Openai,
            r#"{"choices":[{"delta":{"content":"Hello"},"finish_reason":null}]}"#,
            None,
        )
        .expect("text chunk");
        assert_eq!(text.texts, vec!["Hello"]);
        assert_eq!(text.stop_reason, None);

        let finish = parse_openai_chunk(
            ProviderId::Openai,
            r#"{"choices":[{"delta":{},"finish_reason":"stop"}],"usage":{"prompt_tokens":5,"completion_tokens":2}}"#,
            None,
        )
        .expect("finish chunk");
        assert_eq!(finish.stop_reason.as_deref(), Some("stop"));
        assert_eq!(finish.input_tokens, Some(5));
        assert_eq!(finish.output_tokens, Some(2));
    }

    #[test]
    fn parses_anthropic_events() {
        let start = parse_anthropic_event(
            ProviderId::Anthropic,
            r#"{"type":"message_start","message":{"usage":{"input_tokens":11}}}"#,
            None,
        )
        .expect("start");
        assert_eq!(start.input_tokens, Some(11));

        let delta = parse_anthropic_event(
            ProviderId::Anthropic,
            r#"{"type":"content_block_delta","delta":{"type":"text_delta","text":"Hi"}}"#,
            None,
        )
        .expect("delta");
        assert_eq!(delta.texts, vec!["Hi"]);

        let stop = parse_anthropic_event(
            ProviderId::Anthropic,
            r#"{"type":"message_delta","delta":{"stop_reason":"end_turn"},"usage":{"output_tokens":7}}"#,
            None,
        )
        .expect("stop");
        assert_eq!(stop.stop_reason.as_deref(), Some("end_turn"));
        assert_eq!(stop.output_tokens, Some(7));

        let done = parse_anthropic_event(ProviderId::Anthropic, r#"{"type":"message_stop"}"#, None)
            .expect("done");
        assert!(done.done);
    }

    #[test]
    fn parses_gemini_chunks() {
        let chunk = parse_gemini_chunk(
            ProviderId::Google,
            r#"{"candidates":[{"content":{"parts":[{"text":"Hello"},{"text":" world"}]},"finishReason":"STOP"}],"usageMetadata":{"promptTokenCount":4,"candidatesTokenCount":2}}"#,
            None,
        )
        .expect("gemini");

        assert_eq!(chunk.texts, vec!["Hello", " world"]);
        assert_eq!(chunk.stop_reason.as_deref(), Some("STOP"));
        assert_eq!(chunk.input_tokens, Some(4));
        assert_eq!(chunk.output_tokens, Some(2));
    }

    #[test]
    fn parses_non_streaming_openai_responses() {
        let chunk = parse_non_streaming_openai(
            ProviderId::OpenaiCompatible,
            r#"{"choices":[{"message":{"content":"fallback text"},"finish_reason":"stop"}],"usage":{"prompt_tokens":1,"completion_tokens":2}}"#,
            None,
        )
        .expect("non streaming");

        assert_eq!(chunk.texts, vec!["fallback text"]);
        assert_eq!(chunk.stop_reason.as_deref(), Some("stop"));
        assert_eq!(chunk.input_tokens, Some(1));
    }

    #[test]
    fn parses_non_streaming_tool_calls_for_each_provider() {
        let openai = parse_non_streaming_openai(
            ProviderId::OpenaiCompatible,
            r#"{"choices":[{"message":{"content":null,"tool_calls":[{"id":"call-1","type":"function","function":{"name":"read_file","arguments":"{\"path\":\"a.ts\"}"}}]},"finish_reason":"tool_calls"}]}"#,
            None,
        )
        .expect("openai tools");
        assert_eq!(openai.tool_calls.len(), 1);
        assert_eq!(openai.tool_calls[0].name, "read_file");
        assert_eq!(openai.tool_calls[0].arguments["path"], "a.ts");

        let anthropic = parse_non_streaming_anthropic(
            ProviderId::Anthropic,
            r#"{"content":[{"type":"text","text":"Reading."},{"type":"tool_use","id":"toolu_1","name":"read_file","input":{"path":"a.ts"}}],"stop_reason":"tool_use","usage":{"input_tokens":5,"output_tokens":3}}"#,
            None,
        )
        .expect("anthropic tools");
        assert_eq!(anthropic.texts, vec!["Reading."]);
        assert_eq!(anthropic.tool_calls[0].id, "toolu_1");
        assert_eq!(anthropic.tool_calls[0].arguments["path"], "a.ts");
        assert_eq!(anthropic.stop_reason.as_deref(), Some("tool_use"));

        let gemini = parse_non_streaming_gemini(
            ProviderId::Google,
            r#"{"candidates":[{"content":{"parts":[{"functionCall":{"name":"read_file","args":{"path":"a.ts"}}}]},"finishReason":"STOP"}],"usageMetadata":{"promptTokenCount":4,"candidatesTokenCount":1}}"#,
            None,
        )
        .expect("gemini tools");
        assert_eq!(gemini.tool_calls.len(), 1);
        assert_eq!(gemini.tool_calls[0].name, "read_file");
        assert_eq!(gemini.tool_calls[0].arguments["path"], "a.ts");
        assert!(gemini.tool_calls[0].id.starts_with("gemini_"));
    }

    #[test]
    fn stream_errors_are_redacted() {
        let key = secret("secret-key");
        let error = parse_openai_chunk(
            ProviderId::Openai,
            r#"{"error":{"message":"bad secret-key value"}}"#,
            Some(&key),
        )
        .expect_err("provider error");

        assert_eq!(error.code, "provider_stream_error");
        assert!(!error.message.contains("secret-key"));
    }
}

//! Ollama in its own API. Through its OpenAI-like address the size of the context cannot be set, so
//! a model starts with 4096 tokens there and refuses the first real task.

use super::catalog::finalize;
use super::errors::stream_error;
use super::parsers::{ParsedChunk, parse_json, tool_arguments};
use super::types::{ChatRole, ModelInfo, ProviderId, StreamRequest, ToolCall};
use crate::error::{CommandError, CommandResult};
use serde_json::{Map, Value, json};

const MAX_LINE_BYTES: usize = 4 * 1024 * 1024;

/// A changed size makes Ollama load the model again, so the size only grows in large steps.
const CONTEXT_STEPS: [usize; 4] = [16_384, 32_768, 65_536, 131_072];
/// Room for the answer and the thinking before it.
const ANSWER_ROOM_TOKENS: usize = 6_000;
/// Code and English take about four characters per token, Cyrillic text about two or three.
const CHARS_PER_TOKEN: usize = 3;

fn context_size(prompt_chars: usize) -> usize {
    let needed = prompt_chars / CHARS_PER_TOKEN + ANSWER_ROOM_TOKENS;

    CONTEXT_STEPS
        .into_iter()
        .find(|size| *size >= needed)
        .unwrap_or(CONTEXT_STEPS[CONTEXT_STEPS.len() - 1])
}

pub(crate) fn chat_payload(request: &StreamRequest) -> Value {
    let mut messages = Vec::new();

    if let Some(system) = request
        .system_instructions
        .as_deref()
        .map(str::trim)
        .filter(|system| !system.is_empty())
    {
        messages.push(json!({ "role": "system", "content": system }));
    }

    for message in &request.messages {
        messages.push(match message.role {
            ChatRole::User => json!({ "role": "user", "content": message.content }),
            ChatRole::Assistant if message.tool_calls.is_empty() => {
                json!({ "role": "assistant", "content": message.content })
            }
            ChatRole::Assistant => json!({
                "role": "assistant",
                "content": message.content,
                "tool_calls": message
                    .tool_calls
                    .iter()
                    .map(|call| json!({
                        "id": call.id,
                        "function": { "name": call.name, "arguments": call.arguments },
                    }))
                    .collect::<Vec<_>>(),
            }),
            ChatRole::Tool => json!({
                "role": "tool",
                "content": message.content,
                "tool_name": message.tool_name,
                "tool_call_id": message.tool_call_id,
            }),
        });
    }

    let tools = request
        .tools
        .iter()
        .flatten()
        .map(|tool| {
            json!({
                "type": "function",
                "function": {
                    "name": tool.name,
                    "description": tool.description,
                    "parameters": tool.parameters,
                }
            })
        })
        .collect::<Vec<_>>();

    let prompt_chars = messages
        .iter()
        .chain(&tools)
        .map(|part| part.to_string().chars().count())
        .sum();
    let system = messages.len() - request.messages.len();
    for (index, message) in request.messages.iter().enumerate() {
        if !message.images.is_empty() {
            let images = message.images.iter().map(|image| json!(image.data));
            messages[system + index]["images"] = images.collect();
        }
    }

    let mut options = Map::new();
    options.insert("num_ctx".to_string(), json!(context_size(prompt_chars)));
    if let Some(limit) = request
        .settings
        .as_ref()
        .and_then(|settings| settings.max_tokens)
    {
        options.insert("num_predict".to_string(), json!(limit));
    }

    let mut payload = Map::new();
    payload.insert("model".to_string(), json!(request.model.trim()));
    payload.insert("messages".to_string(), Value::Array(messages));
    payload.insert("stream".to_string(), json!(true));
    payload.insert("options".to_string(), Value::Object(options));
    if !tools.is_empty() {
        payload.insert("tools".to_string(), Value::Array(tools));
    }

    Value::Object(payload)
}

/// One line of the answer.
pub(crate) fn parse_chunk(data: &str) -> CommandResult<ParsedChunk> {
    let provider = ProviderId::Ollama;
    let value = parse_json(provider, data, None)?;

    if value.get("error").is_some_and(|error| !error.is_null()) {
        return Err(stream_error(provider, data, None));
    }

    let mut parsed = ParsedChunk::default();

    if let Some(text) = value
        .pointer("/message/content")
        .and_then(Value::as_str)
        .filter(|text| !text.is_empty())
    {
        parsed.texts.push(text.to_string());
    }

    for call in value
        .pointer("/message/tool_calls")
        .and_then(Value::as_array)
        .into_iter()
        .flatten()
    {
        let Some(name) = call
            .pointer("/function/name")
            .and_then(Value::as_str)
            .filter(|name| !name.is_empty())
        else {
            continue;
        };

        parsed.tool_calls.push(ToolCall {
            id: uuid::Uuid::new_v4().simple().to_string(),
            name: name.to_string(),
            arguments: tool_arguments(call.pointer("/function/arguments")),
        });
    }

    if value.get("done").and_then(Value::as_bool) == Some(true) {
        parsed.done = true;
        parsed.input_tokens = value.get("prompt_eval_count").and_then(Value::as_u64);
        parsed.output_tokens = value.get("eval_count").and_then(Value::as_u64);
        parsed.stop_reason = Some(
            value
                .get("done_reason")
                .and_then(Value::as_str)
                .filter(|reason| !reason.is_empty())
                .unwrap_or("stop")
                .to_string(),
        );
    }

    Ok(parsed)
}

/// The models that can hold a conversation on this computer.
pub(crate) fn parse_models(value: &Value) -> CommandResult<Vec<ModelInfo>> {
    let list = value
        .get("models")
        .and_then(Value::as_array)
        .ok_or_else(|| {
            CommandError::new(
                "provider_error",
                "The provider returned an unexpected model list.",
            )
        })?;

    let models = list
        .iter()
        .filter_map(|model| {
            let id = model.get("model").or_else(|| model.get("name"))?;
            let id = id.as_str()?.trim();
            let writes_text = model
                .get("capabilities")
                .and_then(Value::as_array)
                .is_none_or(|all| all.iter().any(|one| one.as_str() == Some("completion")));

            // Ollama also lists models that run on its servers. The interface promises that
            // nothing is sent to the internet, so those are left out.
            let elsewhere = ["remote_host", "remote_model"].iter().any(|field| {
                model
                    .get(field)
                    .and_then(Value::as_str)
                    .is_some_and(|value| !value.is_empty())
            }) || id.ends_with(":cloud")
                || id.ends_with("-cloud");

            if id.is_empty() || !writes_text || elsewhere {
                return None;
            }

            Some(ModelInfo {
                id: id.to_string(),
                display_name: id.to_string(),
                context_window: model
                    .pointer("/details/context_length")
                    .and_then(Value::as_u64),
                max_output_tokens: None,
                supports_streaming: Some(true),
                chat_capable: Some(true),
                task_cost: None,
                free_credits: None,
                reasoning: None,
                images: model
                    .get("capabilities")
                    .and_then(Value::as_array)
                    .map(|all| all.iter().any(|one| one.as_str() == Some("vision"))),
            })
        })
        .collect::<Vec<_>>();

    if models.is_empty() {
        return Err(CommandError::new(
            "ollama_no_models",
            "Ollama is running, but it has no model on this computer that can chat.",
        ));
    }

    Ok(finalize(models))
}

/// Splits the answer into lines, each of which is one JSON object.
#[derive(Debug, Default)]
pub(crate) struct LineDecoder {
    buffer: Vec<u8>,
}

impl LineDecoder {
    pub fn push(&mut self, bytes: &[u8]) -> CommandResult<Vec<String>> {
        self.buffer.extend_from_slice(bytes);
        let mut lines = Vec::new();

        while let Some(position) = self.buffer.iter().position(|byte| *byte == b'\n') {
            let line = self.buffer.drain(..=position).collect::<Vec<_>>();
            let line = String::from_utf8_lossy(&line).trim().to_string();
            if !line.is_empty() {
                lines.push(line);
            }
        }

        if self.buffer.len() > MAX_LINE_BYTES {
            return Err(CommandError::new(
                "provider_stream_error",
                "The provider stream exceeded the buffer limit.",
            ));
        }

        Ok(lines)
    }

    pub fn finish(&mut self) -> Option<String> {
        let rest = String::from_utf8_lossy(&std::mem::take(&mut self.buffer))
            .trim()
            .to_string();
        (!rest.is_empty()).then_some(rest)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_context_grows_with_the_task() {
        assert_eq!(context_size(100), 16_384);
        assert_eq!(context_size(60_000), 32_768);
        assert_eq!(context_size(120_000), 65_536);
        assert_eq!(context_size(5_000_000), 131_072);
    }

    #[test]
    fn lists_only_chat_models_of_this_computer() {
        let list = json!({ "models": [
            { "model": "writer:4b", "details": { "context_length": 262144 },
              "capabilities": ["completion", "tools"] },
            { "model": "old:7b" },
            { "model": "search:1b", "capabilities": ["embedding"] },
            { "model": "huge:cloud", "capabilities": ["completion"] },
            { "model": "far:1t", "remote_host": "https://ollama.com:443" }
        ]});
        let models = parse_models(&list).expect("models");
        let ids = models
            .iter()
            .map(|model| model.id.as_str())
            .collect::<Vec<_>>();
        assert_eq!(ids, ["old:7b", "writer:4b"]);
        assert_eq!(models[1].context_window, Some(262_144));
        assert_eq!((models[0].images, models[1].images), (None, Some(false)));

        let nothing = parse_models(&json!({ "models": [] })).expect_err("no models");
        assert_eq!(nothing.code, "ollama_no_models");
    }

    #[test]
    fn joins_lines_that_arrive_in_pieces() {
        let mut decoder = LineDecoder::default();
        assert!(decoder.push(b"{\"a\":").expect("half").is_empty());
        assert_eq!(
            decoder.push(b"1}\n\n{\"b\":2}\n{").expect("lines"),
            ["{\"a\":1}", "{\"b\":2}"]
        );
        assert_eq!(decoder.finish().as_deref(), Some("{"));
        assert_eq!(decoder.finish(), None);
    }
}

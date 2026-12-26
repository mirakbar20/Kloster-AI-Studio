use super::parsers::tool_arguments;
use super::types::{ProviderId, ToolCall};
use serde_json::{Value, json};
use std::collections::BTreeMap;

/// The assistant turn put back together from stream events.
#[derive(Debug, Default)]
pub(crate) struct AssembledTurn {
    pub tool_calls: Vec<ToolCall>,
    /// The same turn in the form the provider accepts back. Empty when there is nothing to return.
    pub items: Vec<Value>,
}

#[derive(Debug)]
pub(crate) struct AnthropicBlock {
    value: Value,
    input: String,
}

#[derive(Debug)]
pub(crate) enum TurnAssembler {
    OpenAi(BTreeMap<u64, Value>),
    Anthropic(BTreeMap<u64, AnthropicBlock>),
    Gemini(Vec<Value>),
}

impl TurnAssembler {
    pub fn new(provider: ProviderId) -> Option<Self> {
        match provider {
            ProviderId::Openai => Some(Self::OpenAi(BTreeMap::new())),
            ProviderId::Anthropic => Some(Self::Anthropic(BTreeMap::new())),
            ProviderId::Google => Some(Self::Gemini(Vec::new())),
            ProviderId::Openrouter
            | ProviderId::Kloster
            | ProviderId::Ollama
            | ProviderId::OpenaiCompatible => None,
        }
    }

    pub fn push(&mut self, event: &Value) {
        match self {
            Self::OpenAi(items) => push_openai_item(items, event),
            Self::Anthropic(blocks) => push_anthropic_event(blocks, event),
            Self::Gemini(parts) => push_gemini_parts(parts, event),
        }
    }

    pub fn finish(self) -> AssembledTurn {
        match self {
            Self::OpenAi(items) => finish_openai(items.into_values()),
            Self::Anthropic(blocks) => finish_anthropic(blocks.into_values()),
            Self::Gemini(parts) => finish_gemini(parts),
        }
    }
}

fn text_at<'a>(value: &'a Value, pointer: &str) -> &'a str {
    value
        .pointer(pointer)
        .and_then(Value::as_str)
        .unwrap_or_default()
}

fn append_text(block: &mut Value, field: &str, text: &str) {
    let joined = format!("{}{text}", block[field].as_str().unwrap_or_default());
    block[field] = Value::String(joined);
}

fn push_openai_item(items: &mut BTreeMap<u64, Value>, event: &Value) {
    if text_at(event, "/type") != "response.output_item.done" {
        return;
    }

    if let Some(item) = event.get("item") {
        let next = items.last_key_value().map_or(0, |(index, _)| index + 1);
        let index = event
            .get("output_index")
            .and_then(Value::as_u64)
            .unwrap_or(next);
        items.insert(index, item.clone());
    }
}

/// Responses are not stored at OpenAI, so an item is sent back in full and without an id that the
/// server would try to look up. Reasoning is useful only with its encrypted content.
fn finish_openai(items: impl Iterator<Item = Value>) -> AssembledTurn {
    let mut turn = AssembledTurn::default();

    for item in items {
        match text_at(&item, "/type") {
            "reasoning" if !text_at(&item, "/encrypted_content").is_empty() => {
                let mut reasoning = item;
                if let Some(fields) = reasoning.as_object_mut() {
                    fields.remove("status");
                }
                turn.items.push(reasoning);
            }
            "message" => {
                let text = item
                    .get("content")
                    .and_then(Value::as_array)
                    .into_iter()
                    .flatten()
                    .map(|part| match text_at(part, "/type") {
                        "refusal" => text_at(part, "/refusal"),
                        _ => text_at(part, "/text"),
                    })
                    .collect::<String>();
                if text.is_empty() {
                    continue;
                }
                let mut message = json!({ "role": "assistant", "content": text });
                if let Some(phase) = item.get("phase").filter(|phase| phase.is_string()) {
                    message["phase"] = phase.clone();
                }
                turn.items.push(message);
            }
            "function_call" => {
                let (call_id, name) = (text_at(&item, "/call_id"), text_at(&item, "/name"));
                if call_id.is_empty() || name.is_empty() {
                    continue;
                }
                turn.items.push(json!({
                    "type": "function_call",
                    "call_id": call_id,
                    "name": name,
                    "arguments": text_at(&item, "/arguments"),
                }));
                turn.tool_calls.push(ToolCall {
                    id: call_id.to_string(),
                    name: name.to_string(),
                    arguments: tool_arguments(item.get("arguments")),
                });
            }
            _ => {}
        }
    }

    turn
}

fn push_anthropic_event(blocks: &mut BTreeMap<u64, AnthropicBlock>, event: &Value) {
    let index = event.get("index").and_then(Value::as_u64).unwrap_or(0);

    match text_at(event, "/type") {
        "content_block_start" => {
            if let Some(block) = event.get("content_block") {
                blocks.insert(
                    index,
                    AnthropicBlock {
                        value: block.clone(),
                        input: String::new(),
                    },
                );
            }
        }
        "content_block_delta" => {
            let Some(block) = blocks.get_mut(&index) else {
                return;
            };
            match text_at(event, "/delta/type") {
                "text_delta" => {
                    append_text(&mut block.value, "text", text_at(event, "/delta/text"));
                }
                "thinking_delta" => append_text(
                    &mut block.value,
                    "thinking",
                    text_at(event, "/delta/thinking"),
                ),
                "signature_delta" => append_text(
                    &mut block.value,
                    "signature",
                    text_at(event, "/delta/signature"),
                ),
                "input_json_delta" => block.input.push_str(text_at(event, "/delta/partial_json")),
                _ => {}
            }
        }
        _ => {}
    }
}

fn finish_anthropic(blocks: impl Iterator<Item = AnthropicBlock>) -> AssembledTurn {
    let mut turn = AssembledTurn::default();

    for mut block in blocks {
        match text_at(&block.value, "/type") {
            "tool_use" => {
                let (id, name) = (text_at(&block.value, "/id"), text_at(&block.value, "/name"));
                if id.is_empty() || name.is_empty() {
                    continue;
                }
                let (id, name) = (id.to_string(), name.to_string());
                let arguments = if block.input.trim().is_empty() {
                    tool_arguments(block.value.get("input"))
                } else {
                    tool_arguments(Some(&Value::String(block.input)))
                };
                block.value["input"] = arguments.clone();
                turn.tool_calls.push(ToolCall {
                    id,
                    name,
                    arguments,
                });
                turn.items.push(block.value);
            }
            // Anthropic refuses a text block that has nothing in it.
            "text" if text_at(&block.value, "/text").trim().is_empty() => {}
            _ => turn.items.push(block.value),
        }
    }

    turn
}

fn is_plain_text(part: &Value) -> bool {
    part.as_object()
        .is_some_and(|fields| fields.len() == 1 && fields.contains_key("text"))
}

fn push_gemini_parts(parts: &mut Vec<Value>, event: &Value) {
    let incoming = event
        .pointer("/candidates/0/content/parts")
        .and_then(Value::as_array)
        .into_iter()
        .flatten();

    for part in incoming {
        if is_plain_text(part) {
            let text = text_at(part, "/text");
            if text.is_empty() {
                continue;
            }
            // A signature belongs to its own part, so only unsigned text is joined.
            if let Some(last) = parts.last_mut().filter(|last| is_plain_text(last)) {
                append_text(last, "text", text);
                continue;
            }
        }
        parts.push(part.clone());
    }
}

fn finish_gemini(parts: Vec<Value>) -> AssembledTurn {
    let tool_calls = parts
        .iter()
        .filter(|part| !text_at(part, "/functionCall/name").is_empty())
        .map(|part| ToolCall {
            id: format!("gemini_{}", uuid::Uuid::new_v4()),
            name: text_at(part, "/functionCall/name").to_string(),
            arguments: tool_arguments(part.pointer("/functionCall/args")),
        })
        .collect();

    AssembledTurn {
        tool_calls,
        items: parts,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn assemble(provider: ProviderId, events: &[Value]) -> AssembledTurn {
        let mut assembler = TurnAssembler::new(provider).expect("assembler");
        for event in events {
            assembler.push(event);
        }
        assembler.finish()
    }

    #[test]
    fn anthropic_blocks_come_back_unchanged() {
        let turn = assemble(
            ProviderId::Anthropic,
            &[
                json!({"type":"content_block_start","index":0,"content_block":{"type":"thinking","thinking":"","signature":""}}),
                json!({"type":"content_block_delta","index":0,"delta":{"type":"signature_delta","signature":"sig-1"}}),
                json!({"type":"content_block_start","index":1,"content_block":{"type":"text","text":""}}),
                json!({"type":"content_block_delta","index":1,"delta":{"type":"text_delta","text":"Read"}}),
                json!({"type":"content_block_delta","index":1,"delta":{"type":"text_delta","text":"ing."}}),
                json!({"type":"content_block_start","index":2,"content_block":{"type":"tool_use","id":"toolu_1","name":"read_file","input":{}}}),
                json!({"type":"content_block_delta","index":2,"delta":{"type":"input_json_delta","partial_json":"{\"path\":"}}),
                json!({"type":"content_block_delta","index":2,"delta":{"type":"input_json_delta","partial_json":"\"a.ts\"}"}}),
                json!({"type":"content_block_stop","index":2}),
            ],
        );

        assert_eq!(turn.tool_calls.len(), 1);
        assert_eq!(turn.tool_calls[0].id, "toolu_1");
        assert_eq!(turn.tool_calls[0].arguments, json!({ "path": "a.ts" }));
        assert_eq!(
            turn.items,
            vec![
                json!({"type":"thinking","thinking":"","signature":"sig-1"}),
                json!({"type":"text","text":"Reading."}),
                json!({"type":"tool_use","id":"toolu_1","name":"read_file","input":{"path":"a.ts"}}),
            ]
        );
    }

    #[test]
    fn anthropic_tool_blocks_without_an_id_or_a_name_are_ignored() {
        let turn = assemble(
            ProviderId::Anthropic,
            &[
                json!({"type":"content_block_start","index":0,"content_block":{"type":"tool_use","id":"","name":"read_file","input":{}}}),
                json!({"type":"content_block_start","index":1,"content_block":{"type":"tool_use","id":"toolu_1","input":{}}}),
                json!({"type":"content_block_start","index":2,"content_block":{"type":"tool_use","id":"toolu_2","name":"project_info","input":{}}}),
                json!({"type":"content_block_delta","index":7,"delta":{"type":"text_delta","text":"lost"}}),
            ],
        );

        assert_eq!(turn.tool_calls.len(), 1);
        assert_eq!(turn.tool_calls[0].name, "project_info");
        assert_eq!(turn.items.len(), 1);
    }

    #[test]
    fn gemini_keeps_each_signature_on_its_own_part() {
        let turn = assemble(
            ProviderId::Google,
            &[
                json!({"candidates":[{"content":{"parts":[{"text":"Look"}]}}]}),
                json!({"candidates":[{"content":{"parts":[{"text":"ing."}]}}]}),
                json!({"candidates":[{"content":{"parts":[
                    {"functionCall":{"name":"read_file","args":{"path":"a.ts"},"id":"fc-1"},"thoughtSignature":"c2ln"},
                    {"functionCall":{"name":"read_file","args":{"path":"b.ts"}}}
                ]}}]}),
                json!({"candidates":[{"content":{"parts":[{"text":""}]},"finishReason":"STOP"}]}),
            ],
        );

        assert_eq!(turn.tool_calls.len(), 2);
        assert!(turn.tool_calls[0].id.starts_with("gemini_"));
        assert_ne!(turn.tool_calls[0].id, turn.tool_calls[1].id);
        assert_eq!(turn.items.len(), 3);
        assert_eq!(turn.items[0], json!({ "text": "Looking." }));
        assert_eq!(turn.items[1]["thoughtSignature"], "c2ln");
        assert!(turn.items[2].get("thoughtSignature").is_none());
    }

    #[test]
    fn openai_items_are_made_ready_to_send_back() {
        let done = |index: u64, item: Value| json!({"type":"response.output_item.done","output_index":index,"item":item});
        let turn = assemble(
            ProviderId::Openai,
            &[
                done(
                    2,
                    json!({"type":"function_call","id":"fc_1","call_id":"call_1","name":"read_file","arguments":"{\"path\":\"a.ts\"}","status":"completed"}),
                ),
                done(
                    0,
                    json!({"type":"reasoning","id":"rs_1","summary":[],"encrypted_content":"enc","status":"completed"}),
                ),
                done(
                    1,
                    json!({"type":"message","id":"msg_1","role":"assistant","phase":"commentary","content":[{"type":"output_text","text":"Reading.","annotations":[]}]}),
                ),
                done(3, json!({"type":"reasoning","id":"rs_2","summary":[]})),
            ],
        );

        assert_eq!(turn.tool_calls[0].id, "call_1");
        assert_eq!(turn.tool_calls[0].arguments, json!({ "path": "a.ts" }));
        assert_eq!(
            turn.items,
            vec![
                json!({"type":"reasoning","id":"rs_1","summary":[],"encrypted_content":"enc"}),
                json!({"role":"assistant","content":"Reading.","phase":"commentary"}),
                json!({"type":"function_call","call_id":"call_1","name":"read_file","arguments":"{\"path\":\"a.ts\"}"}),
            ]
        );
    }

    #[test]
    fn unreadable_arguments_are_kept_for_the_tool_check_to_refuse() {
        let turn = assemble(
            ProviderId::Openai,
            &[json!({"type":"response.output_item.done","item":{
                "type":"function_call","call_id":"call_1","name":"read_file","arguments":"{broken"
            }})],
        );
        assert_eq!(turn.tool_calls[0].arguments, json!({ "_raw": "{broken" }));
    }
}

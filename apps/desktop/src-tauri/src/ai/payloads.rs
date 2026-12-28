use super::answer_limit::DEFAULT_ANSWER_TOKENS;
use super::types::{ChatRole, ProviderId, StreamRequest, ToolCall};
use serde_json::{Map, Value, json};
use sha2::{Digest, Sha256};
use std::collections::HashMap;

fn chat_role(role: &ChatRole) -> &'static str {
    match role {
        ChatRole::User => "user",
        ChatRole::Assistant => "assistant",
        ChatRole::Tool => "tool",
    }
}

fn openai_tool_calls(tool_calls: &[ToolCall]) -> Value {
    Value::Array(
        tool_calls
            .iter()
            .map(|call| {
                json!({
                    "id": call.id,
                    "type": "function",
                    "function": {
                        "name": call.name,
                        "arguments": serde_json::to_string(&call.arguments).unwrap_or_else(|_| "{}".to_string()),
                    }
                })
            })
            .collect(),
    )
}

/// Request body for the Chat Completions shape that custom OpenAI-compatible servers implement.
/// Tool calls are not streamed there because servers disagree on how to do it.
pub(crate) fn chat_completions_payload(request: &StreamRequest) -> Value {
    let mut messages = Vec::new();

    if let Some(system) = request.system_instructions.as_deref().map(str::trim) {
        if !system.is_empty() {
            messages.push(json!({ "role": "system", "content": system }));
        }
    }

    // A recorded message goes back with the call ids of the service, so its results need them too.
    let mut original_ids: HashMap<&str, &Value> = HashMap::new();

    for message in &request.messages {
        match message.role {
            ChatRole::Tool => {
                let id = message.tool_call_id.as_deref().unwrap_or_default();
                messages.push(json!({
                    "role": "tool",
                    "tool_call_id": original_ids.get(id).map_or_else(|| json!(id), |id| (*id).clone()),
                    "content": message.content,
                }));
            }
            ChatRole::Assistant if !message.tool_calls.is_empty() => {
                if let Some((turn, recorded)) = request
                    .turn_for(message)
                    .and_then(|turn| Some((turn, turn.items.first()?)))
                {
                    let calls = recorded.get("tool_calls").and_then(Value::as_array);
                    for (id, call) in turn.call_ids.iter().zip(calls.into_iter().flatten()) {
                        original_ids.insert(id, &call["id"]);
                    }
                    messages.push(recorded.clone());
                    continue;
                }

                messages.push(json!({
                    "role": "assistant",
                    "content": if message.content.is_empty() { Value::Null } else { json!(message.content) },
                    "tool_calls": openai_tool_calls(&message.tool_calls),
                }));
            }
            ChatRole::User if !message.images.is_empty() => {
                let mut parts = vec![json!({ "type": "text", "text": message.content })];
                parts.extend(message.images.iter().map(|image| {
                    json!({ "type": "image_url", "image_url": { "url": image.data_url() } })
                }));
                messages.push(json!({ "role": "user", "content": parts }));
            }
            _ => {
                messages.push(json!({
                    "role": chat_role(&message.role),
                    "content": message.content,
                }));
            }
        }
    }

    let mut payload = Map::new();
    payload.insert("model".to_string(), json!(request.model.trim()));
    payload.insert("messages".to_string(), Value::Array(messages));
    payload.insert("stream".to_string(), json!(!request.has_tools()));

    if let Some(tools) = &request.tools {
        if !tools.is_empty() {
            payload.insert(
                "tools".to_string(),
                Value::Array(
                    tools
                        .iter()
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
                        .collect(),
                ),
            );
        }
    }

    if let Some(max_tokens) = max_tokens(request) {
        payload.insert("max_tokens".to_string(), json!(max_tokens));
    }

    // Other servers of this shape have other names for it, or refuse it.
    if matches!(
        request.provider,
        ProviderId::Openrouter | ProviderId::Kloster
    ) && let Some(level) = request
        .settings
        .as_ref()
        .and_then(|settings| settings.reasoning)
    {
        payload.insert("reasoning".to_string(), json!({ "effort": level }));
    }

    Value::Object(payload)
}

fn max_tokens(request: &StreamRequest) -> Option<u32> {
    request
        .settings
        .as_ref()
        .and_then(|settings| settings.max_tokens)
}

fn push_anthropic_tool_result(messages: &mut Vec<Value>, call_id: &str, content: &str) {
    let block = json!({
        "type": "tool_result",
        "tool_use_id": call_id,
        "content": content,
    });

    if let Some(last) = messages.last_mut() {
        if last.get("role").and_then(Value::as_str) == Some("user") {
            if let Some(blocks) = last.get_mut("content").and_then(Value::as_array_mut) {
                blocks.push(block);
                return;
            }
        }
    }

    messages.push(json!({ "role": "user", "content": [block] }));
}

fn is_thinking(block: &Value) -> bool {
    matches!(
        block.get("type").and_then(Value::as_str),
        Some("thinking" | "redacted_thinking")
    )
}

/// Digest of the system prompt, the tools and the messages before a point in the conversation,
/// without their thinking blocks. A thinking block stays valid only while all of that is unchanged.
struct PrefixDigest {
    hasher: Sha256,
    seen: usize,
}

impl PrefixDigest {
    fn new(system: &str, tools: Option<&Value>) -> Self {
        let mut hasher = Sha256::new();
        hasher.update(json!([system, tools]).to_string());
        Self { hasher, seen: 0 }
    }

    fn after(&mut self, messages: &[Value]) -> String {
        for message in &messages[self.seen..] {
            self.hasher.update(b"\n");
            self.hasher.update(message.to_string());
        }
        self.seen = messages.len();
        hex::encode(self.hasher.clone().finalize())
    }
}

/// An assistant message whose thinking blocks may go back to the provider.
struct Thinking<'a> {
    message_index: usize,
    /// `None` when the turn was not recorded or the conversation before it has changed.
    blocks: Option<&'a [Value]>,
}

fn anthropic_assistant_blocks(content: &str, tool_calls: &[ToolCall]) -> Vec<Value> {
    let mut blocks = Vec::new();

    if !content.is_empty() {
        blocks.push(json!({ "type": "text", "text": content }));
    }

    blocks.extend(tool_calls.iter().map(|call| {
        json!({
            "type": "tool_use",
            "id": call.id,
            "name": call.name,
            "input": call.arguments,
        })
    }));

    blocks
}

/// Request body for `POST /messages`, with the digest to store next to the turn it produces.
pub(crate) fn anthropic_payload(request: &StreamRequest) -> (Value, String) {
    let system = request
        .system_instructions
        .as_deref()
        .unwrap_or_default()
        .trim();
    let tools = request
        .tools
        .as_ref()
        .filter(|tools| !tools.is_empty())
        .map(|tools| {
            Value::Array(
                tools
                    .iter()
                    .map(|tool| {
                        json!({
                            "name": tool.name,
                            "description": tool.description,
                            "input_schema": tool.parameters,
                        })
                    })
                    .collect(),
            )
        });
    let mut digest = PrefixDigest::new(system, tools.as_ref());
    let mut messages = Vec::new();
    let mut thinking = Vec::new();

    for message in &request.messages {
        match message.role {
            ChatRole::User if !message.images.is_empty() => {
                let mut blocks = message
                    .images
                    .iter()
                    .map(|image| {
                        json!({
                            "type": "image",
                            "source": {
                                "type": "base64",
                                "media_type": image.media_type,
                                "data": image.data,
                            }
                        })
                    })
                    .collect::<Vec<_>>();
                blocks.push(json!({ "type": "text", "text": message.content }));
                messages.push(json!({ "role": "user", "content": blocks }));
            }
            ChatRole::User => {
                messages.push(json!({
                    "role": "user",
                    "content": message.content,
                }));
            }
            ChatRole::Assistant => {
                let turn = request.turn_for(message);
                let content = match turn {
                    Some(turn) => Value::Array(
                        turn.items
                            .iter()
                            .filter(|block| !is_thinking(block))
                            .cloned()
                            .collect(),
                    ),
                    None if message.tool_calls.is_empty() => json!(message.content),
                    None => Value::Array(anthropic_assistant_blocks(
                        &message.content,
                        &message.tool_calls,
                    )),
                };
                let before = digest.after(&messages);
                thinking.push(Thinking {
                    message_index: messages.len(),
                    blocks: turn
                        .filter(|turn| {
                            turn.prefix.as_deref() == Some(before.as_str())
                                || !turn.items.iter().any(is_thinking)
                        })
                        .map(|turn| turn.items.as_slice()),
                });
                messages.push(json!({ "role": "assistant", "content": content }));
            }
            ChatRole::Tool => {
                push_anthropic_tool_result(
                    &mut messages,
                    message.tool_call_id.as_deref().unwrap_or_default(),
                    &message.content,
                );
            }
        }
    }

    let prefix = digest.after(&messages);

    // Thinking may be left out from the oldest turn onwards but not from the middle, so it goes
    // back for the newest turns up to the first one that cannot have it.
    for turn in thinking.iter().rev() {
        let Some(blocks) = turn.blocks else {
            break;
        };
        messages[turn.message_index]["content"] = Value::Array(blocks.to_vec());
    }

    let mut payload = Map::new();
    payload.insert("model".to_string(), json!(request.model.trim()));
    payload.insert("messages".to_string(), Value::Array(messages));
    payload.insert("stream".to_string(), json!(true));
    payload.insert(
        "max_tokens".to_string(),
        json!(max_tokens(request).unwrap_or(DEFAULT_ANSWER_TOKENS)),
    );

    if let Some(tools) = tools {
        payload.insert("tools".to_string(), tools);
    }

    if !system.is_empty() {
        payload.insert("system".to_string(), json!(system));
    }

    (Value::Object(payload), prefix)
}

/// Gemini refuses a function call in the history without its signature. This documented value
/// stands in for one that was never recorded.
const GEMINI_MISSING_SIGNATURE: &str = "skip_thought_signature_validator";

fn push_gemini_tool_response(
    contents: &mut Vec<Value>,
    call_id: Option<&Value>,
    name: &str,
    content: &str,
) {
    let mut part = json!({
        "functionResponse": {
            "name": name,
            "response": { "content": content },
        }
    });
    if let Some(call_id) = call_id {
        part["functionResponse"]["id"] = call_id.clone();
    }

    if let Some(last) = contents.last_mut() {
        if last.get("role").and_then(Value::as_str) == Some("user") {
            if let Some(parts) = last.get_mut("parts").and_then(Value::as_array_mut) {
                parts.push(part);
                return;
            }
        }
    }

    contents.push(json!({ "role": "user", "parts": [part] }));
}

fn gemini_assistant_parts(content: &str, tool_calls: &[ToolCall]) -> Vec<Value> {
    let mut parts = Vec::new();

    if !content.is_empty() {
        parts.push(json!({ "text": content }));
    }

    for (index, call) in tool_calls.iter().enumerate() {
        let mut part = json!({
            "functionCall": {
                "name": call.name,
                "args": call.arguments,
            }
        });
        if index == 0 {
            part["thoughtSignature"] = json!(GEMINI_MISSING_SIGNATURE);
        }
        parts.push(part);
    }

    parts
}

pub(crate) fn gemini_payload(request: &StreamRequest) -> Value {
    let mut contents = Vec::new();
    let mut provider_call_ids: HashMap<&str, &Value> = HashMap::new();

    for message in &request.messages {
        match message.role {
            ChatRole::Tool => {
                let call_id = message
                    .tool_call_id
                    .as_deref()
                    .and_then(|id| provider_call_ids.get(id).copied());
                push_gemini_tool_response(
                    &mut contents,
                    call_id,
                    message.tool_name.as_deref().unwrap_or("tool"),
                    &message.content,
                );
            }
            ChatRole::User => {
                let mut parts = message
                    .images
                    .iter()
                    .map(|image| {
                        json!({
                            "inlineData": { "mimeType": image.media_type, "data": image.data }
                        })
                    })
                    .collect::<Vec<_>>();
                parts.push(json!({ "text": message.content }));
                contents.push(json!({ "role": "user", "parts": parts }));
            }
            ChatRole::Assistant => {
                let parts = match request.turn_for(message) {
                    Some(turn) => {
                        let calls = turn
                            .items
                            .iter()
                            .filter_map(|part| part.get("functionCall"));
                        for (id, call) in turn.call_ids.iter().zip(calls) {
                            if let Some(provider_id) = call.get("id") {
                                provider_call_ids.insert(id, provider_id);
                            }
                        }
                        turn.items.clone()
                    }
                    None => gemini_assistant_parts(&message.content, &message.tool_calls),
                };

                contents.push(json!({ "role": "model", "parts": parts }));
            }
        }
    }

    let mut payload = Map::new();
    payload.insert("contents".to_string(), Value::Array(contents));

    if let Some(tools) = &request.tools {
        if !tools.is_empty() {
            payload.insert(
                "tools".to_string(),
                json!([{
                    "functionDeclarations": tools.iter().map(|tool| {
                        json!({
                            "name": tool.name,
                            "description": tool.description,
                            "parametersJsonSchema": tool.parameters,
                        })
                    }).collect::<Vec<_>>(),
                }]),
            );
        }
    }

    if let Some(system) = request.system_instructions.as_deref().map(str::trim) {
        if !system.is_empty() {
            payload.insert(
                "systemInstruction".to_string(),
                json!({ "parts": [{ "text": system }] }),
            );
        }
    }

    if let Some(max_tokens) = max_tokens(request) {
        payload.insert(
            "generationConfig".to_string(),
            json!({ "maxOutputTokens": max_tokens }),
        );
    }

    Value::Object(payload)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::ai::turns::ProviderTurn;
    use crate::ai::types::{ChatMessage, GenerationSettings, ReasoningLevel, ToolDefinition};

    fn request(provider: ProviderId) -> StreamRequest {
        StreamRequest {
            provider,
            model: "model-1".to_string(),
            messages: vec![
                ChatMessage {
                    role: ChatRole::User,
                    content: "hello".to_string(),
                    tool_calls: Vec::new(),
                    tool_call_id: None,
                    tool_name: None,
                    images: Vec::new(),
                },
                ChatMessage {
                    role: ChatRole::Assistant,
                    content: "hi".to_string(),
                    tool_calls: Vec::new(),
                    tool_call_id: None,
                    tool_name: None,
                    images: Vec::new(),
                },
            ],
            system_instructions: Some("Be concise.".to_string()),
            settings: Some(GenerationSettings {
                max_tokens: Some(64),
                reasoning: None,
            }),
            tools: None,
            provider_turns: Vec::new(),
        }
    }

    #[test]
    fn pictures_go_out_in_the_form_of_each_service() {
        let image = crate::images::tests::png();
        let with_image = |provider| {
            let mut value = request(provider);
            value.messages = vec![ChatMessage {
                role: ChatRole::User,
                content: "What is this?".to_string(),
                tool_calls: Vec::new(),
                tool_call_id: None,
                tool_name: None,
                images: vec![image.clone()],
            }];
            value
        };
        let url = image.data_url();
        assert!(url.starts_with("data:image/png;base64,"));

        let chat = chat_completions_payload(&with_image(ProviderId::Openrouter));
        assert_eq!(
            chat["messages"].as_array().and_then(|all| all.last()),
            Some(&json!({ "role": "user", "content": [
                { "type": "text", "text": "What is this?" },
                { "type": "image_url", "image_url": { "url": url } },
            ]}))
        );
        let responses =
            crate::ai::openai_responses::responses_payload(&with_image(ProviderId::Openai));
        assert_eq!(
            responses["input"][0]["content"],
            json!([
                { "type": "input_text", "text": "What is this?" },
                { "type": "input_image", "image_url": url },
            ])
        );
        let (anthropic, _) = anthropic_payload(&with_image(ProviderId::Anthropic));
        assert_eq!(
            anthropic["messages"][0]["content"],
            json!([
                { "type": "image", "source": {
                    "type": "base64", "media_type": "image/png", "data": image.data } },
                { "type": "text", "text": "What is this?" },
            ])
        );
        let gemini = gemini_payload(&with_image(ProviderId::Google));
        assert_eq!(
            gemini["contents"][0]["parts"],
            json!([
                { "inlineData": { "mimeType": "image/png", "data": image.data } },
                { "text": "What is this?" },
            ])
        );
        let ollama = crate::ai::ollama::chat_payload(&with_image(ProviderId::Ollama));
        assert_eq!(
            ollama["messages"].as_array().and_then(|all| all.last()),
            Some(&json!({
                "role": "user", "content": "What is this?", "images": [image.data] }))
        );
        assert_eq!(ollama["options"]["num_ctx"], 16_384);
    }

    #[test]
    fn compatible_payload_uses_the_chat_completions_shape() {
        let payload = chat_completions_payload(&request(ProviderId::OpenaiCompatible));
        assert_eq!(payload["stream"], true);
        assert_eq!(payload["max_tokens"], 64);
        assert_eq!(payload["messages"][0]["role"], "system");
        assert_eq!(payload["messages"][1]["role"], "user");
    }

    #[test]
    fn the_level_of_reasoning_goes_only_to_services_that_name_their_levels() {
        let sent = |provider, reasoning| {
            let mut request = request(provider);
            request.settings = Some(GenerationSettings {
                max_tokens: None,
                reasoning,
            });
            chat_completions_payload(&request).get("reasoning").cloned()
        };
        let high = Some(ReasoningLevel::High);
        for provider in [ProviderId::Openrouter, ProviderId::Kloster] {
            assert_eq!(sent(provider, high), Some(json!({ "effort": "high" })));
            assert_eq!(sent(provider, None), None);
        }
        assert_eq!(sent(ProviderId::OpenaiCompatible, high), None);
    }

    #[test]
    fn no_provider_is_sent_a_temperature() {
        for payload in [
            chat_completions_payload(&request(ProviderId::OpenaiCompatible)),
            anthropic_payload(&request(ProviderId::Anthropic)).0,
            gemini_payload(&request(ProviderId::Google)),
        ] {
            assert!(!payload.to_string().contains("temperature"));
        }
    }

    #[test]
    fn anthropic_payload_uses_system_and_always_sets_a_limit() {
        let mut request = request(ProviderId::Anthropic);
        request.settings = None;
        let (payload, _) = anthropic_payload(&request);
        assert_eq!(payload["system"], "Be concise.");
        assert_eq!(payload["max_tokens"], DEFAULT_ANSWER_TOKENS);
        assert_eq!(payload["stream"], true);
    }

    fn tool_request(provider: ProviderId) -> StreamRequest {
        let mut value = request(provider);
        value.tools = Some(vec![ToolDefinition {
            name: "read_file".to_string(),
            description: "Read a project file.".to_string(),
            parameters: json!({
                "type": "object",
                "properties": { "path": { "type": "string" } },
                "required": ["path"]
            }),
        }]);
        value.messages = vec![
            ChatMessage {
                role: ChatRole::User,
                content: "read a.ts".to_string(),
                tool_calls: Vec::new(),
                tool_call_id: None,
                tool_name: None,
                images: Vec::new(),
            },
            ChatMessage {
                role: ChatRole::Assistant,
                content: String::new(),
                tool_calls: vec![ToolCall {
                    id: "call-1".to_string(),
                    name: "read_file".to_string(),
                    arguments: json!({ "path": "a.ts" }),
                }],
                tool_call_id: None,
                tool_name: None,
                images: Vec::new(),
            },
            ChatMessage {
                role: ChatRole::Tool,
                content: "file body".to_string(),
                tool_calls: Vec::new(),
                tool_call_id: Some("call-1".to_string()),
                tool_name: Some("read_file".to_string()),
                images: Vec::new(),
            },
        ];
        value
    }

    #[test]
    fn compatible_payload_maps_native_tools_and_results() {
        let payload = chat_completions_payload(&tool_request(ProviderId::OpenaiCompatible));
        assert_eq!(payload["stream"], false);
        assert_eq!(payload["tools"][0]["type"], "function");
        assert_eq!(payload["tools"][0]["function"]["name"], "read_file");
        assert_eq!(payload["messages"][2]["tool_calls"][0]["id"], "call-1");
        assert_eq!(
            payload["messages"][2]["tool_calls"][0]["function"]["name"],
            "read_file"
        );
        assert_eq!(payload["messages"][3]["role"], "tool");
        assert_eq!(payload["messages"][3]["tool_call_id"], "call-1");
    }

    #[test]
    fn anthropic_payload_maps_tool_use_and_results() {
        let (payload, _) = anthropic_payload(&tool_request(ProviderId::Anthropic));
        assert_eq!(payload["stream"], true);
        assert_eq!(payload["tools"][0]["name"], "read_file");
        assert_eq!(payload["tools"][0]["input_schema"]["required"][0], "path");
        assert_eq!(payload["messages"][1]["content"][0]["type"], "tool_use");
        assert_eq!(payload["messages"][2]["content"][0]["type"], "tool_result");
        assert_eq!(
            payload["messages"][2]["content"][0]["tool_use_id"],
            "call-1"
        );
    }

    #[test]
    fn gemini_payload_maps_function_calls_and_responses() {
        let payload = gemini_payload(&tool_request(ProviderId::Google));
        assert_eq!(
            payload["tools"][0]["functionDeclarations"][0]["name"],
            "read_file"
        );
        assert_eq!(payload["contents"][1]["role"], "model");
        assert_eq!(
            payload["contents"][1]["parts"][0]["functionCall"]["name"],
            "read_file"
        );
        assert_eq!(
            payload["contents"][2]["parts"][0]["functionResponse"]["name"],
            "read_file"
        );
    }

    #[test]
    fn gemini_payload_maps_assistant_role_to_model() {
        let payload = gemini_payload(&request(ProviderId::Google));
        assert_eq!(payload["contents"][0]["role"], "user");
        assert_eq!(payload["contents"][1]["role"], "model");
        assert_eq!(
            payload["systemInstruction"]["parts"][0]["text"],
            "Be concise."
        );
        assert_eq!(payload["generationConfig"]["maxOutputTokens"], 64);
    }

    fn recorded(
        request: &StreamRequest,
        id: &str,
        items: Vec<Value>,
        prefix: &str,
    ) -> ProviderTurn {
        ProviderTurn {
            provider: request.provider,
            model: request.model.clone(),
            call_ids: vec![id.to_string()],
            items,
            prefix: Some(prefix.to_string()),
        }
    }

    fn thinking(signature: &str) -> Value {
        json!({ "type": "thinking", "thinking": "", "signature": signature })
    }

    fn tool_use(id: &str) -> Value {
        json!({ "type": "tool_use", "id": id, "name": "read_file", "input": { "path": "a.ts" } })
    }

    /// Two recorded turns, built the way the app builds them: one request after another.
    fn two_recorded_turns() -> (StreamRequest, Vec<ProviderTurn>) {
        let mut full = tool_request(ProviderId::Anthropic);
        let mut second = full.messages[1].clone();
        second.tool_calls[0].id = "call-2".to_string();
        let mut second_result = full.messages[2].clone();
        second_result.tool_call_id = Some("call-2".to_string());
        full.messages.extend([second, second_result]);

        let mut first_request = full.clone();
        first_request.messages.truncate(1);
        let first = recorded(
            &full,
            "call-1",
            vec![thinking("sig-1"), tool_use("call-1")],
            &anthropic_payload(&first_request).1,
        );

        let mut second_request = full.clone();
        second_request.messages.truncate(3);
        second_request.attach_turns(vec![first.clone()]);
        let second = recorded(
            &full,
            "call-2",
            vec![thinking("sig-2"), tool_use("call-2")],
            &anthropic_payload(&second_request).1,
        );

        (full, vec![first, second])
    }

    #[test]
    fn anthropic_thinking_goes_back_while_the_conversation_is_unchanged() {
        let (mut request, turns) = two_recorded_turns();
        request.attach_turns(turns);

        let (payload, _) = anthropic_payload(&request);
        assert_eq!(payload["messages"][1]["content"][0], thinking("sig-1"));
        assert_eq!(payload["messages"][1]["content"][1], tool_use("call-1"));
        assert_eq!(payload["messages"][3]["content"][0], thinking("sig-2"));
    }

    #[test]
    fn anthropic_thinking_is_left_out_after_the_conversation_changed() {
        let (request, turns) = two_recorded_turns();

        let mut changed_result = request.clone();
        changed_result.messages[2].content = "shortened".to_string();
        changed_result.attach_turns(turns.clone());
        let (payload, _) = anthropic_payload(&changed_result);
        for index in [1, 3] {
            let content = payload["messages"][index]["content"].as_array().unwrap();
            assert_eq!(content.len(), 1, "message {index}");
            assert_eq!(content[0]["type"], "tool_use");
        }

        let mut first_forgotten = request.clone();
        first_forgotten.attach_turns(turns[1..].to_vec());
        let (payload, _) = anthropic_payload(&first_forgotten);
        assert_eq!(payload["messages"][1]["content"][0]["type"], "tool_use");
        assert_eq!(payload["messages"][3]["content"][0], thinking("sig-2"));
    }

    #[test]
    fn gemini_gets_its_own_signature_and_call_id_back() {
        let mut request = tool_request(ProviderId::Google);
        let part = json!({
            "functionCall": { "name": "read_file", "args": { "path": "a.ts" }, "id": "fc-1" },
            "thoughtSignature": "c2ln",
        });
        let turn = recorded(&request, "call-1", vec![part.clone()], "");
        request.attach_turns(vec![turn]);

        let payload = gemini_payload(&request);
        assert_eq!(payload["contents"][1]["parts"], json!([part]));
        assert_eq!(
            payload["contents"][2]["parts"][0]["functionResponse"]["id"],
            "fc-1"
        );
    }

    #[test]
    fn gemini_calls_without_a_recorded_signature_use_the_documented_stand_in() {
        let mut request = tool_request(ProviderId::Google);
        let second = ToolCall {
            id: "call-2".to_string(),
            ..request.messages[1].tool_calls[0].clone()
        };
        request.messages[1].tool_calls.push(second);

        let payload = gemini_payload(&request);
        let parts = &payload["contents"][1]["parts"];
        assert_eq!(parts[0]["thoughtSignature"], GEMINI_MISSING_SIGNATURE);
        assert!(parts[1].get("thoughtSignature").is_none());
        assert!(
            payload["contents"][2]["parts"][0]["functionResponse"]
                .get("id")
                .is_none()
        );
    }

    #[test]
    fn gemini_tools_are_described_with_a_full_json_schema() {
        let payload = gemini_payload(&tool_request(ProviderId::Google));
        let declaration = &payload["tools"][0]["functionDeclarations"][0];
        assert_eq!(declaration["parametersJsonSchema"]["required"][0], "path");
        assert!(declaration.get("parameters").is_none());
    }
}

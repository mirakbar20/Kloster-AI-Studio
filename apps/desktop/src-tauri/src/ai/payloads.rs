use super::types::{ChatRole, ProviderId, StreamRequest, ToolCall};
use serde_json::{Map, Value, json};

fn has_tools(request: &StreamRequest) -> bool {
    request
        .tools
        .as_ref()
        .is_some_and(|tools| !tools.is_empty())
}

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

pub(crate) fn openai_payload(request: &StreamRequest) -> Value {
    let mut messages = Vec::new();

    if let Some(system) = request.system_instructions.as_deref().map(str::trim) {
        if !system.is_empty() {
            messages.push(json!({ "role": "system", "content": system }));
        }
    }

    for message in &request.messages {
        match message.role {
            ChatRole::Tool => {
                messages.push(json!({
                    "role": "tool",
                    "tool_call_id": message.tool_call_id.clone().unwrap_or_default(),
                    "content": message.content,
                }));
            }
            ChatRole::Assistant if !message.tool_calls.is_empty() => {
                messages.push(json!({
                    "role": "assistant",
                    "content": if message.content.is_empty() { Value::Null } else { json!(message.content) },
                    "tool_calls": openai_tool_calls(&message.tool_calls),
                }));
            }
            _ => {
                messages.push(json!({
                    "role": chat_role(&message.role),
                    "content": message.content,
                }));
            }
        }
    }

    let streaming = !has_tools(request);
    let mut payload = Map::new();
    payload.insert("model".to_string(), json!(request.model.trim()));
    payload.insert("messages".to_string(), Value::Array(messages));
    payload.insert("stream".to_string(), json!(streaming));

    if streaming && request.provider == ProviderId::Openai {
        payload.insert(
            "stream_options".to_string(),
            json!({ "include_usage": true }),
        );
    }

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

    if let Some(settings) = &request.settings {
        if let Some(max_tokens) = settings.max_tokens {
            let field = if request.provider == ProviderId::Openai {
                "max_completion_tokens"
            } else {
                "max_tokens"
            };
            payload.insert(field.to_string(), json!(max_tokens));
        }

        if let Some(temperature) = settings.temperature {
            payload.insert("temperature".to_string(), json!(temperature));
        }
    }

    Value::Object(payload)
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

pub(crate) fn anthropic_payload(request: &StreamRequest) -> Value {
    let mut messages = Vec::new();

    for message in &request.messages {
        match message.role {
            ChatRole::User => {
                messages.push(json!({
                    "role": "user",
                    "content": message.content,
                }));
            }
            ChatRole::Assistant => {
                if message.tool_calls.is_empty() {
                    messages.push(json!({
                        "role": "assistant",
                        "content": message.content,
                    }));
                } else {
                    let mut blocks = Vec::new();

                    if !message.content.is_empty() {
                        blocks.push(json!({ "type": "text", "text": message.content }));
                    }

                    for call in &message.tool_calls {
                        blocks.push(json!({
                            "type": "tool_use",
                            "id": call.id,
                            "name": call.name,
                            "input": call.arguments,
                        }));
                    }

                    messages.push(json!({ "role": "assistant", "content": blocks }));
                }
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

    let mut payload = Map::new();
    payload.insert("model".to_string(), json!(request.model.trim()));
    payload.insert("messages".to_string(), Value::Array(messages));
    payload.insert("stream".to_string(), json!(!has_tools(request)));

    if let Some(tools) = &request.tools {
        if !tools.is_empty() {
            payload.insert(
                "tools".to_string(),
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
                ),
            );
        }
    }
    payload.insert(
        "max_tokens".to_string(),
        json!(
            request
                .settings
                .as_ref()
                .and_then(|settings| settings.max_tokens)
                .unwrap_or(1024)
        ),
    );

    if let Some(system) = request.system_instructions.as_deref().map(str::trim) {
        if !system.is_empty() {
            payload.insert("system".to_string(), json!(system));
        }
    }

    if let Some(temperature) = request
        .settings
        .as_ref()
        .and_then(|settings| settings.temperature)
    {
        payload.insert("temperature".to_string(), json!(temperature));
    }

    Value::Object(payload)
}

fn push_gemini_tool_response(contents: &mut Vec<Value>, name: &str, content: &str) {
    let part = json!({
        "functionResponse": {
            "name": name,
            "response": { "content": content },
        }
    });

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

pub(crate) fn gemini_payload(request: &StreamRequest) -> Value {
    let mut contents = Vec::new();

    for message in &request.messages {
        match message.role {
            ChatRole::Tool => {
                push_gemini_tool_response(
                    &mut contents,
                    message.tool_name.as_deref().unwrap_or("tool"),
                    &message.content,
                );
            }
            ChatRole::User => {
                contents.push(json!({
                    "role": "user",
                    "parts": [{ "text": message.content }],
                }));
            }
            ChatRole::Assistant => {
                let mut parts = Vec::new();

                if !message.content.is_empty() {
                    parts.push(json!({ "text": message.content }));
                }

                for call in &message.tool_calls {
                    parts.push(json!({
                        "functionCall": {
                            "name": call.name,
                            "args": call.arguments,
                        }
                    }));
                }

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
                            "parameters": tool.parameters,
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

    if let Some(settings) = &request.settings {
        let mut generation = Map::new();

        if let Some(max_tokens) = settings.max_tokens {
            generation.insert("maxOutputTokens".to_string(), json!(max_tokens));
        }

        if let Some(temperature) = settings.temperature {
            generation.insert("temperature".to_string(), json!(temperature));
        }

        if !generation.is_empty() {
            payload.insert("generationConfig".to_string(), Value::Object(generation));
        }
    }

    Value::Object(payload)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::ai::types::{ChatMessage, GenerationSettings, ToolDefinition};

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
                },
                ChatMessage {
                    role: ChatRole::Assistant,
                    content: "hi".to_string(),
                    tool_calls: Vec::new(),
                    tool_call_id: None,
                    tool_name: None,
                },
            ],
            system_instructions: Some("Be concise.".to_string()),
            settings: Some(GenerationSettings {
                max_tokens: Some(64),
                temperature: Some(0.4),
            }),
            tools: None,
        }
    }

    #[test]
    fn openai_payload_includes_stream_usage_and_messages() {
        let payload = openai_payload(&request(ProviderId::Openai));
        assert_eq!(payload["stream"], true);
        assert_eq!(payload["stream_options"]["include_usage"], true);
        assert_eq!(payload["max_completion_tokens"], 64);
        assert_eq!(payload["messages"][0]["role"], "system");
        assert_eq!(payload["messages"][1]["role"], "user");
    }

    #[test]
    fn compatible_payload_uses_chat_completions_limits() {
        let payload = openai_payload(&request(ProviderId::OpenaiCompatible));
        assert!(payload.get("stream_options").is_none());
        assert_eq!(payload["max_tokens"], 64);
    }

    #[test]
    fn anthropic_payload_uses_system_and_default_max_tokens() {
        let mut request = request(ProviderId::Anthropic);
        request.settings = None;
        let payload = anthropic_payload(&request);
        assert_eq!(payload["system"], "Be concise.");
        assert_eq!(payload["max_tokens"], 1024);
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
            },
            ChatMessage {
                role: ChatRole::Tool,
                content: "file body".to_string(),
                tool_calls: Vec::new(),
                tool_call_id: Some("call-1".to_string()),
                tool_name: Some("read_file".to_string()),
            },
        ];
        value
    }

    #[test]
    fn openai_payload_maps_native_tools_and_results() {
        let payload = openai_payload(&tool_request(ProviderId::OpenaiCompatible));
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
        let payload = anthropic_payload(&tool_request(ProviderId::Anthropic));
        assert_eq!(payload["stream"], false);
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
}

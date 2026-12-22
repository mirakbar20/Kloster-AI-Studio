use crate::ai::types::{ChatMessage, ChatRole, StreamRequest, ToolCall, ToolDefinition};
use crate::error::{CommandError, CommandResult};
use serde::{Deserialize, Serialize};
use serde_json::{Map, Value};
use sha2::{Digest, Sha256};

pub const MAX_SYSTEM_CHARS: usize = 32_000;
pub const MAX_TOOLS_CHARS: usize = 32_000;
pub const MAX_MESSAGES_CHARS: usize = 200_000;
pub const MAX_SINGLE_MESSAGE_CHARS: usize = 100_000;
pub const MAX_ENVELOPE_CHARS: usize = 264_000;
pub const MIN_DURABLE_CHARS: usize = 8_000;
pub const MAX_DURABLE_CHARS: usize = 200_000;
#[allow(dead_code)]
pub const DEFAULT_DURABLE_CHARS: usize = 60_000;

const MAX_SAFE_INTEGER: u64 = 9_007_199_254_740_991;

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ContextEnvelopeReport {
    pub unit: String,
    pub total_chars: usize,
    pub system_chars: usize,
    pub tools_chars: usize,
    pub messages_chars: usize,
    pub tool_call_args_chars: usize,
    pub message_count: usize,
    pub limit_chars: usize,
    pub within_budget: bool,
}

fn unsupported_number() -> CommandError {
    CommandError::new(
        "unsupported_canonical_number",
        "Canonical JSON supports only finite safe integers.",
    )
}

pub fn canonical_json(value: &Value) -> CommandResult<String> {
    let mut output = String::new();
    write_canonical_value(value, &mut output)?;
    Ok(output)
}

fn write_canonical_value(value: &Value, output: &mut String) -> CommandResult<()> {
    match value {
        Value::Null => output.push_str("null"),
        Value::Bool(true) => output.push_str("true"),
        Value::Bool(false) => output.push_str("false"),
        Value::Number(number) => write_canonical_number(number, output)?,
        Value::String(text) => write_canonical_string(text, output),
        Value::Array(items) => {
            output.push('[');
            for (index, item) in items.iter().enumerate() {
                if index > 0 {
                    output.push(',');
                }
                write_canonical_value(item, output)?;
            }
            output.push(']');
        }
        Value::Object(object) => {
            let mut entries: Vec<(&String, &Value)> = object.iter().collect();
            entries.sort_by(|left, right| left.0.cmp(right.0));
            output.push('{');
            for (index, (key, item)) in entries.into_iter().enumerate() {
                if index > 0 {
                    output.push(',');
                }
                write_canonical_string(key, output);
                output.push(':');
                write_canonical_value(item, output)?;
            }
            output.push('}');
        }
    }

    Ok(())
}

fn write_canonical_number(number: &serde_json::Number, output: &mut String) -> CommandResult<()> {
    if let Some(value) = number.as_i64() {
        if value.unsigned_abs() > MAX_SAFE_INTEGER {
            return Err(unsupported_number());
        }
        output.push_str(&value.to_string());
        return Ok(());
    }

    if let Some(value) = number.as_u64() {
        if value > MAX_SAFE_INTEGER {
            return Err(unsupported_number());
        }
        output.push_str(&value.to_string());
        return Ok(());
    }

    if let Some(value) = number.as_f64() {
        if !value.is_finite() || value.fract() != 0.0 || value.abs() > MAX_SAFE_INTEGER as f64 {
            return Err(unsupported_number());
        }
        let integer = value as i64;
        output.push_str(&integer.to_string());
        return Ok(());
    }

    Err(unsupported_number())
}

fn write_canonical_string(text: &str, output: &mut String) {
    output.push('"');
    for character in text.chars() {
        match character {
            '"' => output.push_str("\\\""),
            '\\' => output.push_str("\\\\"),
            '\u{0008}' => output.push_str("\\b"),
            '\u{000C}' => output.push_str("\\f"),
            '\n' => output.push_str("\\n"),
            '\r' => output.push_str("\\r"),
            '\t' => output.push_str("\\t"),
            control if (control as u32) < 0x20 => {
                output.push_str(&format!("\\u{:04x}", control as u32));
            }
            other => output.push(other),
        }
    }
    output.push('"');
}

fn char_count(text: &str) -> usize {
    text.chars().count()
}

fn canonical_tools_array(tools: Option<&[ToolDefinition]>) -> Value {
    let items = tools
        .unwrap_or(&[])
        .iter()
        .map(|tool| {
            let mut object = Map::new();
            object.insert("name".to_string(), Value::String(tool.name.clone()));
            object.insert(
                "description".to_string(),
                Value::String(tool.description.clone()),
            );
            object.insert("parameters".to_string(), tool.parameters.clone());
            Value::Object(object)
        })
        .collect();

    Value::Array(items)
}

fn canonical_tool_call(call: &ToolCall) -> Value {
    let mut object = Map::new();
    object.insert("id".to_string(), Value::String(call.id.clone()));
    object.insert("name".to_string(), Value::String(call.name.clone()));
    object.insert("arguments".to_string(), call.arguments.clone());
    Value::Object(object)
}

fn canonical_message(message: &ChatMessage) -> Value {
    let mut object = Map::new();
    let role = match message.role {
        ChatRole::User => "user",
        ChatRole::Assistant => "assistant",
        ChatRole::Tool => "tool",
    };
    object.insert("role".to_string(), Value::String(role.to_string()));
    object.insert(
        "content".to_string(),
        Value::String(message.content.clone()),
    );

    if !message.tool_calls.is_empty() {
        let calls = message.tool_calls.iter().map(canonical_tool_call).collect();
        object.insert("toolCalls".to_string(), Value::Array(calls));
    }

    if let Some(tool_call_id) = &message.tool_call_id {
        object.insert(
            "toolCallId".to_string(),
            Value::String(tool_call_id.clone()),
        );
    }

    if let Some(tool_name) = &message.tool_name {
        object.insert("toolName".to_string(), Value::String(tool_name.clone()));
    }

    Value::Object(object)
}

fn trimmed_system(request: &StreamRequest) -> String {
    request
        .system_instructions
        .as_deref()
        .unwrap_or("")
        .trim()
        .to_string()
}

fn measure_parts(
    request: &StreamRequest,
    limit_chars: Option<usize>,
) -> CommandResult<(ContextEnvelopeReport, Value)> {
    let system = trimmed_system(request);
    let system_chars = char_count(&system);

    let tools_value = canonical_tools_array(request.tools.as_deref());
    let tools_chars = char_count(&canonical_json(&tools_value)?);

    let mut message_values = Vec::with_capacity(request.messages.len());
    let mut messages_chars = 0usize;
    let mut tool_call_args_chars = 0usize;

    for message in &request.messages {
        let message_value = canonical_message(message);
        messages_chars =
            messages_chars.saturating_add(char_count(&canonical_json(&message_value)?));
        for call in &message.tool_calls {
            tool_call_args_chars =
                tool_call_args_chars.saturating_add(char_count(&canonical_json(&call.arguments)?));
        }
        message_values.push(message_value);
    }

    let total_chars = system_chars
        .saturating_add(tools_chars)
        .saturating_add(messages_chars);
    let limit = limit_chars.unwrap_or(MAX_ENVELOPE_CHARS);
    let report = ContextEnvelopeReport {
        unit: "char".to_string(),
        total_chars,
        system_chars,
        tools_chars,
        messages_chars,
        tool_call_args_chars,
        message_count: request.messages.len(),
        limit_chars: limit,
        within_budget: total_chars <= limit,
    };

    let mut payload = Map::new();
    payload.insert("system".to_string(), Value::String(system));
    payload.insert("tools".to_string(), tools_value);
    payload.insert("messages".to_string(), Value::Array(message_values));

    Ok((report, Value::Object(payload)))
}

pub fn canonical_envelope_payload(request: &StreamRequest) -> CommandResult<String> {
    let (_, payload) = measure_parts(request, None)?;
    canonical_json(&payload)
}

pub fn envelope_hash(request: &StreamRequest) -> CommandResult<String> {
    let payload = canonical_envelope_payload(request)?;
    Ok(hex::encode(Sha256::digest(payload.as_bytes())))
}

pub fn measure_request_envelope(
    request: &StreamRequest,
    limit_chars: Option<usize>,
) -> CommandResult<ContextEnvelopeReport> {
    let (report, _) = measure_parts(request, limit_chars)?;
    Ok(report)
}

fn budget_error(report: &ContextEnvelopeReport, reason: &str) -> CommandError {
    let detail =
        serde_json::to_string(report).unwrap_or_else(|_| "{\"unit\":\"char\"}".to_string());
    CommandError::new("context_budget_exceeded", format!("{reason} {detail}"))
}

pub fn validate_request_envelope(
    request: &StreamRequest,
    report: &ContextEnvelopeReport,
) -> CommandResult<()> {
    if report.system_chars > MAX_SYSTEM_CHARS {
        return Err(budget_error(
            report,
            "System instructions exceed the 32000-character context limit.",
        ));
    }

    if report.tools_chars > MAX_TOOLS_CHARS {
        return Err(budget_error(
            report,
            "Tool definitions exceed the 32000-character context limit.",
        ));
    }

    if request
        .messages
        .iter()
        .any(|message| char_count(&message.content) > MAX_SINGLE_MESSAGE_CHARS)
    {
        return Err(budget_error(
            report,
            "A single message exceeds the 100000-character context limit.",
        ));
    }

    if report.messages_chars > MAX_MESSAGES_CHARS {
        return Err(budget_error(
            report,
            "The messages section exceeds the 200000-character context limit.",
        ));
    }

    if report.total_chars > MAX_ENVELOPE_CHARS {
        return Err(budget_error(
            report,
            "The request envelope exceeds the 264000-character context limit.",
        ));
    }

    if !report.within_budget {
        return Err(budget_error(
            report,
            "The request exceeds the configured context budget.",
        ));
    }

    Ok(())
}

pub fn validate_request_budget(
    request: &StreamRequest,
    limit_chars: Option<usize>,
) -> CommandResult<ContextEnvelopeReport> {
    let report = measure_request_envelope(request, limit_chars)?;
    validate_request_envelope(request, &report)?;
    Ok(report)
}

pub(crate) fn validate_request_basics(request: &StreamRequest) -> CommandResult<()> {
    let model = request.model.trim();

    if model.is_empty() {
        return Err(CommandError::new(
            "invalid_request",
            "Select a model before streaming.",
        ));
    }

    if model.chars().count() > 200 || model.chars().any(char::is_control) {
        return Err(CommandError::new(
            "invalid_request",
            "The selected model id is not valid.",
        ));
    }

    if request.messages.is_empty() || request.messages.len() > 64 {
        return Err(CommandError::new(
            "invalid_request",
            "A request needs between 1 and 64 messages.",
        ));
    }

    let total_content_chars: usize = request
        .messages
        .iter()
        .map(|message| char_count(&message.content))
        .sum();

    if total_content_chars == 0 {
        return Err(CommandError::new(
            "invalid_request",
            "The message content is empty.",
        ));
    }

    if let Some(settings) = &request.settings {
        if let Some(max_tokens) = settings.max_tokens {
            if !(1..=32_768).contains(&max_tokens) {
                return Err(CommandError::new(
                    "invalid_request",
                    "maxTokens must be between 1 and 32768.",
                ));
            }
        }

        if let Some(temperature) = settings.temperature {
            if !(0.0..=2.0).contains(&temperature) {
                return Err(CommandError::new(
                    "invalid_request",
                    "temperature must be between 0 and 2.",
                ));
            }
        }
    }

    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn message(
        role: ChatRole,
        content: &str,
        tool_calls: Vec<ToolCall>,
        tool_call_id: Option<&str>,
        tool_name: Option<&str>,
    ) -> ChatMessage {
        ChatMessage {
            role,
            content: content.to_string(),
            tool_calls,
            tool_call_id: tool_call_id.map(str::to_string),
            tool_name: tool_name.map(str::to_string),
        }
    }

    fn golden_request() -> StreamRequest {
        StreamRequest {
            provider: crate::ai::types::ProviderId::Openai,
            model: "model-1".to_string(),
            system_instructions: Some(" \n  You are helpful. 😀\t ".to_string()),
            settings: None,
            tools: Some(vec![
                ToolDefinition {
                    name: "read_file".to_string(),
                    description: "Read \"quoted\" / café 😀\nline".to_string(),
                    parameters: json!({
                        "type": "object",
                        "properties": { "path": { "type": "string" } },
                        "required": ["path"]
                    }),
                },
                ToolDefinition {
                    name: "write_file".to_string(),
                    description: "Write file".to_string(),
                    parameters: json!({
                        "type": "object",
                        "properties": {
                            "path": { "type": "string" },
                            "content": { "type": "string" }
                        },
                        "required": ["path", "content"]
                    }),
                },
            ]),
            messages: vec![
                message(
                    ChatRole::User,
                    "Hello \"world\"\n\t\u{0001}😀 / café",
                    Vec::new(),
                    None,
                    None,
                ),
                message(
                    ChatRole::Assistant,
                    "Calling tools",
                    vec![
                        ToolCall {
                            id: "call_1".to_string(),
                            name: "read_file".to_string(),
                            arguments: json!({
                                "path": "src/main.ts",
                                "options": { "encoding": "utf-8", "lines": 120 }
                            }),
                        },
                        ToolCall {
                            id: "call_2".to_string(),
                            name: "write_file".to_string(),
                            arguments: json!({
                                "path": "out.txt",
                                "content": "line1\nline2",
                                "nested": [1, true, null, "é"]
                            }),
                        },
                    ],
                    None,
                    None,
                ),
                message(
                    ChatRole::Tool,
                    "ok 😀",
                    Vec::new(),
                    Some("call_1"),
                    Some("read_file"),
                ),
            ],
        }
    }

    fn simple_request(content: &str) -> StreamRequest {
        StreamRequest {
            provider: crate::ai::types::ProviderId::Openai,
            model: "model-1".to_string(),
            messages: vec![message(ChatRole::User, content, Vec::new(), None, None)],
            system_instructions: None,
            settings: None,
            tools: None,
        }
    }

    fn tool_request(description_len: usize) -> StreamRequest {
        let mut request = simple_request("hi");
        request.tools = Some(vec![ToolDefinition {
            name: "t".to_string(),
            description: "x".repeat(description_len),
            parameters: json!({ "type": "object", "properties": {} }),
        }]);
        request
    }

    #[test]
    fn canonical_json_sorts_keys_compacts_and_preserves_array_order() {
        let value = json!({
            "b": 1,
            "a": { "z": 2, "y": 3 },
            "c": [3, 1, 2],
            "d": null,
            "e": true,
            "f": false
        });

        assert_eq!(
            canonical_json(&value).expect("canonical json"),
            "{\"a\":{\"y\":3,\"z\":2},\"b\":1,\"c\":[3,1,2],\"d\":null,\"e\":true,\"f\":false}"
        );
    }

    #[test]
    fn canonical_json_escapes_like_typescript() {
        let text = "\"\\\u{0008}\u{000C}\n\r\t\u{0000}\u{0001}\u{001f}\u{007f}/é😀";
        let value = Value::Array(vec![Value::String(text.to_string())]);

        assert_eq!(
            canonical_json(&value).expect("canonical json"),
            "[\"\\\"\\\\\\b\\f\\n\\r\\t\\u0000\\u0001\\u001f\u{007f}/é😀\"]"
        );

        let object = json!({ "é": "😀", "a": "/", "\"": "\\" });
        assert_eq!(
            canonical_json(&object).expect("canonical object"),
            "{\"\\\"\":\"\\\\\",\"a\":\"/\",\"é\":\"😀\"}"
        );
    }

    #[test]
    fn canonical_json_restricts_numbers_to_safe_integers() {
        assert_eq!(
            canonical_json(&json!([
                null,
                true,
                false,
                0,
                -1,
                9_007_199_254_740_991_u64
            ]))
            .expect("safe numbers"),
            "[null,true,false,0,-1,9007199254740991]"
        );
        assert_eq!(canonical_json(&json!(1.0)).expect("integral float"), "1");
        assert_eq!(
            canonical_json(&Value::Number(
                serde_json::Number::from_f64(1000.0).expect("finite")
            ))
            .expect("integral float from number"),
            "1000"
        );

        for invalid in [
            json!(1.5),
            json!(-1.25),
            Value::Number(serde_json::Number::from(9_007_199_254_740_992_u64)),
        ] {
            let error = canonical_json(&invalid).expect_err("unsafe number");
            assert_eq!(error.code, "unsupported_canonical_number");
        }

        let negative_unsafe = Value::Number(serde_json::Number::from(-9_007_199_254_740_992_i64));
        assert_eq!(
            canonical_json(&negative_unsafe)
                .expect_err("negative unsafe number")
                .code,
            "unsupported_canonical_number"
        );
    }

    #[test]
    fn measures_golden_envelope_for_unicode_tools_and_long_arguments() {
        let request = golden_request();
        let report = measure_request_envelope(&request, None).expect("measurement");

        assert_eq!(report.unit, "char");
        assert_eq!(report.system_chars, 18);
        assert_eq!(report.tools_chars, 338);
        assert_eq!(report.messages_chars, 430);
        assert_eq!(report.tool_call_args_chars, 135);
        assert_eq!(report.message_count, 3);
        assert_eq!(report.total_chars, 786);
        assert_eq!(report.limit_chars, 264_000);
        assert!(report.within_budget);

        assert_eq!(
            envelope_hash(&request).expect("envelope hash"),
            "6022fc1a309e90e3d39fbe67134a21cb944348d96eec86e072081a605d2a86d1"
        );

        validate_request_envelope(&request, &report).expect("golden envelope is within budget");
        request.validate().expect("golden request validates");
    }

    #[test]
    fn serializes_report_with_frozen_camel_case_fields() {
        let report = measure_request_envelope(&golden_request(), None).expect("measurement");
        let value = serde_json::to_value(&report).expect("report json");

        assert_eq!(value["unit"], "char");
        assert_eq!(value["totalChars"], 786);
        assert_eq!(value["systemChars"], 18);
        assert_eq!(value["toolsChars"], 338);
        assert_eq!(value["messagesChars"], 430);
        assert_eq!(value["toolCallArgsChars"], 135);
        assert_eq!(value["messageCount"], 3);
        assert_eq!(value["limitChars"], 264_000);
        assert_eq!(value["withinBudget"], true);
        assert!(value.get("total_chars").is_none());
    }

    #[test]
    fn measures_long_tool_arguments_exactly() {
        let mut request = simple_request("run");
        request.messages.push(message(
            ChatRole::Assistant,
            "long",
            vec![ToolCall {
                id: "call_long".to_string(),
                name: "read_file".to_string(),
                arguments: json!({ "blob": "x".repeat(1024) }),
            }],
            None,
            None,
        ));

        let report = measure_request_envelope(&request, None).expect("measurement");
        assert_eq!(report.tool_call_args_chars, 1035);
        assert_eq!(report.messages_chars, 1168);
        assert_eq!(report.message_count, 2);
    }

    #[test]
    fn enforces_system_and_single_message_boundaries() {
        let mut request = simple_request("hi");
        request.system_instructions = Some("s".repeat(MAX_SYSTEM_CHARS));
        let report = validate_request_budget(&request, None).expect("system at limit");
        assert_eq!(report.system_chars, 32_000);

        request.system_instructions = Some("s".repeat(MAX_SYSTEM_CHARS + 1));
        let error = request.validate().expect_err("system over limit");
        assert_eq!(error.code, "context_budget_exceeded");
        assert!(error.message.contains("\"systemChars\":32001"));

        let content = "a".repeat(MAX_SINGLE_MESSAGE_CHARS);
        let report = validate_request_budget(&simple_request(&content), None)
            .expect("single message at limit");
        assert_eq!(report.messages_chars, 100_028);

        let over = "a".repeat(MAX_SINGLE_MESSAGE_CHARS + 1);
        let error = simple_request(&over)
            .validate()
            .expect_err("single over limit");
        assert_eq!(error.code, "context_budget_exceeded");
        assert!(error.message.contains("\"messagesChars\":100029"));
    }

    #[test]
    fn enforces_tools_messages_section_and_total_envelope_boundaries() {
        let supported = tool_request(31_922);
        let report = validate_request_budget(&supported, None).expect("tools at limit");
        assert_eq!(report.tools_chars, 32_000);

        let unsupported = tool_request(31_923);
        let error = unsupported.validate().expect_err("tools over limit");
        assert_eq!(error.code, "context_budget_exceeded");
        assert!(error.message.contains("\"toolsChars\":32001"));

        let mut two_messages = simple_request(&"a".repeat(100_000));
        two_messages.messages.push(message(
            ChatRole::User,
            &"b".repeat(100_000),
            Vec::new(),
            None,
            None,
        ));
        let report = measure_request_envelope(&two_messages, None).expect("measurement");
        assert_eq!(report.message_count, 2);
        assert_eq!(report.messages_chars, 200_056);
        assert!(report.total_chars < MAX_ENVELOPE_CHARS);
        let error = two_messages
            .validate()
            .expect_err("messages section over limit");
        assert_eq!(error.code, "context_budget_exceeded");
        assert!(error.message.contains("messages section"));
        assert!(error.message.contains("\"messagesChars\":200056"));

        let mut fabricated =
            measure_request_envelope(&simple_request("hi"), None).expect("measurement");
        fabricated.total_chars = MAX_ENVELOPE_CHARS + 1;
        fabricated.within_budget = true;
        let error = validate_request_envelope(&simple_request("hi"), &fabricated)
            .expect_err("total envelope over limit");
        assert_eq!(error.code, "context_budget_exceeded");
        assert!(error.message.contains("264000-character"));

        let durable =
            measure_request_envelope(&golden_request(), Some(60_000)).expect("measurement");
        assert_eq!(durable.limit_chars, 60_000);
        assert!(durable.within_budget);

        let mut oversized = golden_request();
        oversized.messages[0].content = "a".repeat(60_000);
        let report = measure_request_envelope(&oversized, Some(60_000)).expect("measurement");
        assert!(!report.within_budget);
        let error =
            validate_request_budget(&oversized, Some(60_000)).expect_err("durable limit exceeded");
        assert_eq!(error.code, "context_budget_exceeded");
        assert!(error.message.contains("\"limitChars\":60000"));
        assert!(error.message.contains("\"withinBudget\":false"));
    }

    #[test]
    fn handles_one_mebibyte_tool_argument_boundary() {
        let arguments = "a".repeat(1024 * 1024);
        let mut request = simple_request("call");
        request.messages.push(message(
            ChatRole::Assistant,
            "call",
            vec![ToolCall {
                id: "call_1".to_string(),
                name: "t".to_string(),
                arguments: Value::String(arguments),
            }],
            None,
            None,
        ));

        let report = measure_request_envelope(&request, None).expect("measurement");
        assert_eq!(report.tool_call_args_chars, 1_048_578);
        assert_eq!(report.messages_chars, 1_048_701);
        assert_eq!(report.total_chars, 1_048_703);
        assert_eq!(report.limit_chars, 264_000);
        assert!(!report.within_budget);

        let error = request.validate().expect_err("oversized tool args");
        assert_eq!(error.code, "context_budget_exceeded");
        assert!(error.message.contains("\"toolCallArgsChars\":1048578"));
        assert!(error.message.contains("\"withinBudget\":false"));
    }

    #[test]
    fn trims_system_instructions_and_preserves_hash_determinism() {
        let mut request = simple_request("hi");
        request.system_instructions = Some("  system  ".to_string());
        let report = measure_request_envelope(&request, None).expect("measurement");
        assert_eq!(report.system_chars, 6);
        let hash = envelope_hash(&request).expect("hash");
        assert_eq!(hash.len(), 64);
        assert!(hash.chars().all(|character| character.is_ascii_hexdigit()));

        request.system_instructions = Some("\n\tsystem\n".to_string());
        assert_eq!(envelope_hash(&request).expect("trimmed hash"), hash);

        request.system_instructions = Some("other".to_string());
        assert_ne!(envelope_hash(&request).expect("changed hash"), hash);

        request.system_instructions = None;
        assert_eq!(
            measure_request_envelope(&request, None)
                .expect("no system")
                .system_chars,
            0
        );
    }

    #[test]
    fn stream_request_validation_preserves_basic_errors_and_enforces_envelope() {
        assert!(simple_request("hello").validate().is_ok());

        let mut empty = simple_request("hello");
        empty.messages.clear();
        assert_eq!(empty.validate().expect_err("empty").code, "invalid_request");

        let mut blank = simple_request("hello");
        blank.messages[0].content.clear();
        assert_eq!(blank.validate().expect_err("blank").code, "invalid_request");

        let mut bad_model = simple_request("hello");
        bad_model.model = " ".to_string();
        assert_eq!(
            bad_model.validate().expect_err("bad model").code,
            "invalid_request"
        );

        let mut huge_system = simple_request("hello");
        huge_system.system_instructions = Some("s".repeat(MAX_SYSTEM_CHARS + 1));
        assert_eq!(
            huge_system.validate().expect_err("huge system").code,
            "context_budget_exceeded"
        );
    }
}

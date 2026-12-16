use crate::error::{CommandError, CommandResult};
use serde::{Deserialize, Serialize};
use serde_json::Value;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum ProviderId {
    Openai,
    Anthropic,
    Google,
    OpenaiCompatible,
}

impl ProviderId {
    pub const ALL: [ProviderId; 4] = [
        ProviderId::Openai,
        ProviderId::Anthropic,
        ProviderId::Google,
        ProviderId::OpenaiCompatible,
    ];

    pub fn as_str(self) -> &'static str {
        match self {
            ProviderId::Openai => "openai",
            ProviderId::Anthropic => "anthropic",
            ProviderId::Google => "google",
            ProviderId::OpenaiCompatible => "openai-compatible",
        }
    }

    pub fn display_name(self) -> &'static str {
        match self {
            ProviderId::Openai => "OpenAI",
            ProviderId::Anthropic => "Anthropic",
            ProviderId::Google => "Google Gemini",
            ProviderId::OpenaiCompatible => "OpenAI-compatible",
        }
    }

    pub fn description(self) -> &'static str {
        match self {
            ProviderId::Openai => "Official OpenAI API · text streaming",
            ProviderId::Anthropic => "Official Anthropic Messages API · text streaming",
            ProviderId::Google => "Official Gemini API · text streaming",
            ProviderId::OpenaiCompatible => "Your endpoint · OpenAI Chat Completions shape",
        }
    }

    pub fn default_base_url(self) -> Option<&'static str> {
        match self {
            ProviderId::Openai => Some("https://api.openai.com/v1"),
            ProviderId::Anthropic => Some("https://api.anthropic.com/v1"),
            ProviderId::Google => Some("https://generativelanguage.googleapis.com/v1beta"),
            ProviderId::OpenaiCompatible => None,
        }
    }

    pub fn requires_key(self) -> bool {
        !matches!(self, ProviderId::OpenaiCompatible)
    }

    pub fn capabilities(self) -> ProviderCapabilities {
        match self {
            ProviderId::Openai | ProviderId::Anthropic | ProviderId::Google => {
                ProviderCapabilities {
                    streaming: true,
                    tools: true,
                    images: false,
                    usage: true,
                }
            }
            ProviderId::OpenaiCompatible => ProviderCapabilities {
                streaming: true,
                tools: true,
                images: false,
                usage: false,
            },
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ProviderCapabilities {
    pub streaming: bool,
    pub tools: bool,
    pub images: bool,
    pub usage: bool,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ProviderInfo {
    pub id: ProviderId,
    pub display_name: String,
    pub description: String,
    pub capabilities: ProviderCapabilities,
    pub configured: bool,
    pub base_url: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ModelInfo {
    pub id: String,
    pub display_name: String,
    pub context_window: Option<u64>,
    pub max_output_tokens: Option<u64>,
    pub supports_streaming: Option<bool>,
    pub chat_capable: Option<bool>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ModelCatalog {
    pub provider: ProviderId,
    pub models: Vec<ModelInfo>,
    pub fetched_at: Option<i64>,
    pub cached: bool,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ProviderTestResult {
    pub provider: ProviderId,
    pub ok: bool,
    pub model_count: usize,
    pub message: String,
}

#[derive(Debug, Clone, PartialEq, Deserialize, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum ChatRole {
    User,
    Assistant,
    Tool,
}

#[derive(Debug, Clone, PartialEq, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ToolDefinition {
    pub name: String,
    pub description: String,
    #[serde(default = "empty_object")]
    pub parameters: Value,
}

fn empty_object() -> Value {
    serde_json::json!({ "type": "object", "properties": {} })
}

#[derive(Debug, Clone, PartialEq, Eq, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ToolCall {
    pub id: String,
    pub name: String,
    pub arguments: Value,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ChatMessage {
    pub role: ChatRole,
    pub content: String,
    #[serde(default)]
    pub tool_calls: Vec<ToolCall>,
    #[serde(default)]
    pub tool_call_id: Option<String>,
    #[serde(default)]
    pub tool_name: Option<String>,
}

#[derive(Debug, Clone, Default, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GenerationSettings {
    pub max_tokens: Option<u32>,
    pub temperature: Option<f32>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StreamRequest {
    pub provider: ProviderId,
    pub model: String,
    pub messages: Vec<ChatMessage>,
    pub system_instructions: Option<String>,
    pub settings: Option<GenerationSettings>,
    #[serde(default)]
    pub tools: Option<Vec<ToolDefinition>>,
}

impl StreamRequest {
    pub fn validate(&self) -> CommandResult<()> {
        let model = self.model.trim();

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

        if self.messages.is_empty() || self.messages.len() > 64 {
            return Err(CommandError::new(
                "invalid_request",
                "A request needs between 1 and 64 messages.",
            ));
        }

        let mut total_chars = 0usize;

        for message in &self.messages {
            total_chars += message.content.chars().count();

            if message.content.chars().count() > 100_000 {
                return Err(CommandError::new(
                    "invalid_request",
                    "A single message is too large to send.",
                ));
            }
        }

        if total_chars == 0 || total_chars > 200_000 {
            return Err(CommandError::new(
                "invalid_request",
                "The message content is empty or exceeds the request limit.",
            ));
        }

        if let Some(system) = &self.system_instructions {
            if system.chars().count() > 32_000 {
                return Err(CommandError::new(
                    "invalid_request",
                    "System instructions exceed the request limit.",
                ));
            }
        }

        if let Some(settings) = &self.settings {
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
}

#[derive(Debug, Clone, Serialize)]
#[serde(
    tag = "type",
    rename_all = "snake_case",
    rename_all_fields = "camelCase"
)]
pub enum AiEvent {
    TextDelta {
        text: String,
    },
    Usage {
        input_tokens: Option<u64>,
        output_tokens: Option<u64>,
    },
    Completed {
        stop_reason: Option<String>,
        #[serde(default)]
        tool_calls: Vec<ToolCall>,
    },
    Error {
        code: String,
        message: String,
    },
}

#[derive(Debug, Clone, Default)]
pub struct StreamOutcome {
    pub stop_reason: Option<String>,
    pub input_tokens: Option<u64>,
    pub output_tokens: Option<u64>,
    pub tool_calls: Vec<ToolCall>,
}

#[cfg(test)]
mod tests {
    use super::*;

    fn request() -> StreamRequest {
        StreamRequest {
            provider: ProviderId::Openai,
            model: "model-1".to_string(),
            messages: vec![ChatMessage {
                role: ChatRole::User,
                content: "hello".to_string(),
                tool_calls: Vec::new(),
                tool_call_id: None,
                tool_name: None,
            }],
            system_instructions: None,
            settings: None,
            tools: None,
        }
    }

    #[test]
    fn validates_stream_requests() {
        let mut valid = request();
        assert!(valid.validate().is_ok());

        valid.model = " ".to_string();
        assert_eq!(valid.validate().unwrap_err().code, "invalid_request");

        let mut empty = request();
        empty.messages.clear();
        assert_eq!(empty.validate().unwrap_err().code, "invalid_request");

        let mut too_many = request();
        too_many.messages = vec![
            ChatMessage {
                role: ChatRole::User,
                content: "x".to_string(),
                tool_calls: Vec::new(),
                tool_call_id: None,
                tool_name: None,
            };
            65
        ];
        assert_eq!(too_many.validate().unwrap_err().code, "invalid_request");

        let mut settings = request();
        settings.settings = Some(GenerationSettings {
            max_tokens: Some(0),
            temperature: Some(0.5),
        });
        assert_eq!(settings.validate().unwrap_err().code, "invalid_request");

        let mut temperature = request();
        temperature.settings = Some(GenerationSettings {
            max_tokens: Some(64),
            temperature: Some(3.0),
        });
        assert_eq!(temperature.validate().unwrap_err().code, "invalid_request");
    }

    #[test]
    fn serializes_events_in_the_shared_shape() {
        let event = AiEvent::TextDelta {
            text: "hi".to_string(),
        };
        let value = serde_json::to_value(event).expect("serialize event");
        assert_eq!(value["type"], "text_delta");
        assert_eq!(value["text"], "hi");

        let usage = serde_json::to_value(AiEvent::Usage {
            input_tokens: Some(2),
            output_tokens: Some(3),
        })
        .expect("serialize usage");
        assert_eq!(usage["type"], "usage");
        assert_eq!(usage["inputTokens"], 2);
        assert_eq!(usage["outputTokens"], 3);
    }

    #[test]
    fn exposes_conservative_provider_capabilities() {
        for provider in ProviderId::ALL {
            let capabilities = provider.capabilities();
            assert!(capabilities.streaming);
            assert!(capabilities.tools);
            assert!(!capabilities.images);
        }

        assert!(ProviderId::Openai.requires_key());
        assert!(!ProviderId::OpenaiCompatible.requires_key());
    }
}

use super::turns::ProviderTurn;
use crate::error::CommandResult;
use serde::{Deserialize, Serialize};
use serde_json::Value;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum ProviderId {
    Openai,
    Anthropic,
    Google,
    Openrouter,
    /// A program that runs models on this computer.
    Ollama,
    /// Our own server with models for people without a key.
    Kloster,
    OpenaiCompatible,
}

impl ProviderId {
    pub const ALL: [ProviderId; 7] = [
        ProviderId::Kloster,
        ProviderId::Openai,
        ProviderId::Anthropic,
        ProviderId::Google,
        ProviderId::Openrouter,
        ProviderId::Ollama,
        ProviderId::OpenaiCompatible,
    ];

    pub fn as_str(self) -> &'static str {
        match self {
            ProviderId::Openai => "openai",
            ProviderId::Anthropic => "anthropic",
            ProviderId::Google => "google",
            ProviderId::Openrouter => "openrouter",
            ProviderId::Ollama => "ollama",
            ProviderId::Kloster => "kloster",
            ProviderId::OpenaiCompatible => "openai-compatible",
        }
    }

    pub fn display_name(self) -> &'static str {
        match self {
            ProviderId::Openai => "OpenAI",
            ProviderId::Anthropic => "Anthropic",
            ProviderId::Google => "Google Gemini",
            ProviderId::Openrouter => "OpenRouter",
            ProviderId::Ollama => "Ollama",
            ProviderId::Kloster => "Kloster",
            ProviderId::OpenaiCompatible => "OpenAI-compatible",
        }
    }

    pub fn description(self) -> &'static str {
        match self {
            ProviderId::Openai => "Official OpenAI API · text streaming",
            ProviderId::Anthropic => "Official Anthropic Messages API · text streaming",
            ProviderId::Google => "Official Gemini API · text streaming",
            ProviderId::Openrouter => "Models of many companies through one key",
            ProviderId::Ollama => "Models that run on this computer",
            ProviderId::Kloster => "Models of many companies without a key",
            ProviderId::OpenaiCompatible => "Your endpoint · OpenAI Chat Completions shape",
        }
    }

    pub fn default_base_url(self) -> Option<&'static str> {
        match self {
            ProviderId::Openai => Some("https://api.openai.com/v1"),
            ProviderId::Anthropic => Some("https://api.anthropic.com/v1"),
            ProviderId::Google => Some("https://generativelanguage.googleapis.com/v1beta"),
            ProviderId::Openrouter => Some("https://openrouter.ai/api/v1"),
            ProviderId::Ollama => Some("http://127.0.0.1:11434"),
            ProviderId::Kloster => super::kloster::base_url(),
            ProviderId::OpenaiCompatible => None,
        }
    }

    pub fn requires_key(self) -> bool {
        !matches!(self, ProviderId::Ollama | ProviderId::OpenaiCompatible)
    }

    pub fn capabilities(self) -> ProviderCapabilities {
        match self {
            ProviderId::Openai
            | ProviderId::Anthropic
            | ProviderId::Google
            | ProviderId::Openrouter
            | ProviderId::Ollama => ProviderCapabilities {
                streaming: true,
                tools: true,
                images: true,
                usage: true,
            },
            // The server takes only text.
            ProviderId::Kloster => ProviderCapabilities {
                streaming: true,
                tools: true,
                images: false,
                usage: true,
            },
            ProviderId::OpenaiCompatible => ProviderCapabilities {
                streaming: true,
                tools: true,
                images: true,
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
    /// Kloster in a build that has only its account, without models.
    pub account_only: bool,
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
    /// What a usual task costs in micro-dollars, when the service says so.
    #[serde(default)]
    pub task_cost: Option<u64>,
    /// Whether the free credits of Kloster work for this model.
    #[serde(default)]
    pub free_credits: Option<bool>,
    #[serde(default)]
    pub reasoning: Option<ModelReasoning>,
    /// Whether the model sees pictures, when the service says so.
    #[serde(default)]
    pub images: Option<bool>,
}

/// How long a model thinks before it answers. The names are those of OpenRouter.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum ReasoningLevel {
    None,
    Minimal,
    Low,
    Medium,
    High,
    Xhigh,
    Max,
}

/// The levels that the service names for a model, from the least to the most.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct ModelReasoning {
    pub levels: Vec<LevelCost>,
    /// What the model uses when nothing is chosen.
    pub standard: Option<ReasoningLevel>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LevelCost {
    pub level: ReasoningLevel,
    /// What a usual task costs at this level in micro-dollars, when the service says so.
    pub task_cost: Option<u64>,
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
    /// Only a message of the person has pictures.
    #[serde(default)]
    pub images: Vec<crate::images::Image>,
}

#[derive(Debug, Clone, Default, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GenerationSettings {
    pub max_tokens: Option<u32>,
    #[serde(default)]
    pub reasoning: Option<ReasoningLevel>,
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
    /// Filled in by the native host from its own records, never by the caller.
    #[serde(skip)]
    pub provider_turns: Vec<ProviderTurn>,
}

impl StreamRequest {
    pub(crate) fn has_tools(&self) -> bool {
        self.tools.as_ref().is_some_and(|tools| !tools.is_empty())
    }

    pub fn validate(&self) -> CommandResult<()> {
        crate::context_budget::validate_request_basics(self)?;
        crate::context_budget::validate_request_budget(self, None)?;
        if self
            .messages
            .iter()
            .any(|message| message.role != ChatRole::User && !message.images.is_empty())
        {
            return Err(crate::error::CommandError::new(
                "invalid_request",
                "Only a message of the user can have pictures.",
            ));
        }
        crate::images::validate_all(self.messages.iter().flat_map(|message| &message.images))
    }
}

/// How an answer ended, whatever name the provider has for it.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum AnswerEnd {
    #[default]
    Complete,
    Cancelled,
    /// The answer stopped at a length limit, so its text or last tool call is unfinished.
    CutOff,
    /// The model or the provider's safety system declined to answer.
    Refused,
    /// The model wrote a tool call that the provider could not read.
    Invalid,
}

impl AnswerEnd {
    pub fn from_stop_reason(reason: Option<&str>) -> Self {
        match reason.unwrap_or_default() {
            "cancelled" => Self::Cancelled,
            "length"
            | "max_tokens"
            | "MAX_TOKENS"
            | "max_output_tokens"
            | "model_context_window_exceeded" => Self::CutOff,
            "refusal" | "content_filter" | "SAFETY" | "RECITATION" | "LANGUAGE" | "BLOCKLIST"
            | "PROHIBITED_CONTENT" | "SPII" => Self::Refused,
            "schema_enforcement_failed"
            | "MALFORMED_FUNCTION_CALL"
            | "MALFORMED_RESPONSE"
            | "UNEXPECTED_TOOL_CALL"
            | "TOO_MANY_TOOL_CALLS"
            | "MISSING_THOUGHT_SIGNATURE" => Self::Invalid,
            _ => Self::Complete,
        }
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
        end: AnswerEnd,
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
    pub end: AnswerEnd,
    pub tool_calls: Vec<ToolCall>,
    pub provider_turn: Option<ProviderTurn>,
    /// The provider refused the recorded turns, so the answer was made without them.
    pub replay_rejected: bool,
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
                images: Vec::new(),
            }],
            system_instructions: None,
            settings: None,
            tools: None,
            provider_turns: Vec::new(),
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
                images: Vec::new(),
            };
            crate::context_budget::MAX_MESSAGES + 1
        ];
        assert_eq!(too_many.validate().unwrap_err().code, "invalid_request");

        let mut settings = request();
        settings.settings = Some(GenerationSettings {
            max_tokens: Some(0),
            reasoning: None,
        });
        assert_eq!(settings.validate().unwrap_err().code, "invalid_request");
    }

    #[test]
    fn settings_saved_by_older_versions_still_load() {
        let settings: GenerationSettings =
            serde_json::from_value(serde_json::json!({ "maxTokens": 2048, "temperature": 0.2 }))
                .expect("older settings");
        assert_eq!(settings.max_tokens, Some(2_048));
    }

    #[test]
    fn a_caller_cannot_supply_provider_turns() {
        let value: StreamRequest = serde_json::from_value(serde_json::json!({
            "provider": "google",
            "model": "model-1",
            "messages": [{ "role": "user", "content": "hello" }],
            "providerTurns": [{
                "provider": "google", "model": "model-1", "callIds": ["a"], "items": []
            }]
        }))
        .expect("request");
        assert!(value.provider_turns.is_empty());
    }

    #[test]
    fn recognizes_how_each_provider_reports_an_unfinished_answer() {
        for reason in ["length", "max_tokens", "MAX_TOKENS", "max_output_tokens"] {
            assert_eq!(
                AnswerEnd::from_stop_reason(Some(reason)),
                AnswerEnd::CutOff,
                "{reason}"
            );
        }
        for reason in ["refusal", "content_filter", "SAFETY"] {
            assert_eq!(
                AnswerEnd::from_stop_reason(Some(reason)),
                AnswerEnd::Refused,
                "{reason}"
            );
        }
        assert_eq!(
            AnswerEnd::from_stop_reason(Some("MALFORMED_FUNCTION_CALL")),
            AnswerEnd::Invalid
        );
        for reason in [
            None,
            Some("stop"),
            Some("end_turn"),
            Some("tool_use"),
            Some("STOP"),
        ] {
            assert_eq!(AnswerEnd::from_stop_reason(reason), AnswerEnd::Complete);
        }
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

        let completed = serde_json::to_value(AiEvent::Completed {
            stop_reason: Some("max_tokens".to_string()),
            end: AnswerEnd::CutOff,
            tool_calls: Vec::new(),
        })
        .expect("serialize completion");
        assert_eq!(completed["end"], "cut_off");
        assert_eq!(completed["stopReason"], "max_tokens");
    }

    #[test]
    fn exposes_conservative_provider_capabilities() {
        for provider in ProviderId::ALL {
            let capabilities = provider.capabilities();
            assert!(capabilities.streaming);
            assert!(capabilities.tools);
            assert_eq!(capabilities.images, provider != ProviderId::Kloster);
        }

        assert!(ProviderId::Openai.requires_key());
        assert!(!ProviderId::OpenaiCompatible.requires_key());
    }
}

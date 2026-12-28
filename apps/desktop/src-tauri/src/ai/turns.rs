use super::types::{ChatMessage, ProviderId, StreamRequest};
use reqwest::StatusCode;
use serde::{Deserialize, Serialize};
use serde_json::Value;

/// A stored turn larger than this is not kept; the run continues without it.
pub(crate) const MAX_TURN_CHARS: usize = 1_000_000;
/// Limit on the stored turns sent back in one request, newest first.
const MAX_REPLAY_CHARS: usize = 2_000_000;

/// An assistant turn with tool calls exactly as the provider returned it.
///
/// Reasoning models sign their tool calls or encrypt the reasoning behind them and expect both back
/// unchanged on the next request. The content is opaque to the app: it stays in the native host and
/// goes only to the provider and model that produced it.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProviderTurn {
    pub provider: ProviderId,
    pub model: String,
    /// The app's own tool call ids, in the order of the calls inside `items`.
    pub call_ids: Vec<String>,
    pub items: Vec<Value>,
    /// Digest of everything the provider received before this turn, for providers that check it.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub prefix: Option<String>,
}

impl ProviderTurn {
    fn answers(&self, message: &ChatMessage) -> bool {
        self.call_ids.len() == message.tool_calls.len()
            && self
                .call_ids
                .iter()
                .zip(&message.tool_calls)
                .all(|(id, call)| *id == call.id)
    }
}

impl StreamRequest {
    pub(crate) fn turn_for(&self, message: &ChatMessage) -> Option<&ProviderTurn> {
        if message.tool_calls.is_empty() {
            return None;
        }

        self.provider_turns
            .iter()
            .find(|turn| turn.answers(message))
    }

    /// Keeps the turns this request can send back: same provider and model, still in the history,
    /// and within the size limit counted from the newest one.
    pub(crate) fn attach_turns(&mut self, turns: Vec<ProviderTurn>) {
        let model = self.model.trim();
        let mut kept = Vec::new();
        let mut size = 0usize;

        for message in self.messages.iter().rev() {
            if message.tool_calls.is_empty() {
                continue;
            }

            let Some(turn) = turns.iter().find(|turn| {
                turn.provider == self.provider && turn.model == model && turn.answers(message)
            }) else {
                continue;
            };

            size = size.saturating_add(turn.items.iter().map(|item| item.to_string().len()).sum());
            if size > MAX_REPLAY_CHARS {
                break;
            }
            kept.push(turn.clone());
        }

        self.provider_turns = kept;
    }
}

/// The provider refused the request because of the reasoning or signatures sent back with it.
/// Nothing ran, so the same request can go out once more without them.
pub(crate) fn rejects_replayed_turns(status: StatusCode, message: &str) -> bool {
    let message = message.to_ascii_lowercase();

    status == StatusCode::BAD_REQUEST
        && ["thinking", "thought", "signature", "reasoning", "encrypted"]
            .iter()
            .any(|word| message.contains(word))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::ai::types::{ChatRole, ToolCall};
    use serde_json::json;

    fn assistant(ids: &[&str]) -> ChatMessage {
        ChatMessage {
            role: ChatRole::Assistant,
            content: String::new(),
            tool_calls: ids
                .iter()
                .map(|id| ToolCall {
                    id: (*id).to_string(),
                    name: "read_file".to_string(),
                    arguments: json!({}),
                })
                .collect(),
            tool_call_id: None,
            tool_name: None,
            images: Vec::new(),
        }
    }

    fn turn(model: &str, ids: &[&str], size: usize) -> ProviderTurn {
        ProviderTurn {
            provider: ProviderId::Google,
            model: model.to_string(),
            call_ids: ids.iter().map(|id| (*id).to_string()).collect(),
            items: vec![json!("x".repeat(size))],
            prefix: None,
        }
    }

    fn request(messages: Vec<ChatMessage>) -> StreamRequest {
        StreamRequest {
            provider: ProviderId::Google,
            model: "model-1".to_string(),
            messages,
            system_instructions: None,
            settings: None,
            tools: None,
            provider_turns: Vec::new(),
        }
    }

    #[test]
    fn a_turn_is_attached_only_to_the_same_calls_of_the_same_model() {
        let mut value = request(vec![assistant(&["a", "b"]), assistant(&["c"])]);
        value.attach_turns(vec![
            turn("model-1", &["a", "b"], 1),
            turn("model-2", &["c"], 1),
            turn("model-1", &["gone"], 1),
        ]);

        assert_eq!(value.provider_turns.len(), 1);
        assert!(value.turn_for(&value.messages[0]).is_some());
        assert!(value.turn_for(&value.messages[1]).is_none());
    }

    #[test]
    fn the_newest_turns_win_when_the_limit_is_reached() {
        let mut value = request(vec![assistant(&["old"]), assistant(&["new"])]);
        value.attach_turns(vec![
            turn("model-1", &["old"], MAX_REPLAY_CHARS / 2),
            turn("model-1", &["new"], MAX_REPLAY_CHARS / 2),
        ]);

        assert!(value.turn_for(&value.messages[0]).is_none());
        assert!(value.turn_for(&value.messages[1]).is_some());
    }

    #[test]
    fn only_a_rejection_of_the_replayed_content_allows_a_second_attempt() {
        let bad = StatusCode::BAD_REQUEST;
        assert!(rejects_replayed_turns(
            bad,
            "messages.5.content.0: Invalid `signature` in `thinking` block."
        ));
        assert!(rejects_replayed_turns(
            bad,
            "The encrypted content for item rs_1 could not be verified."
        ));
        assert!(!rejects_replayed_turns(bad, "max_tokens is too large"));
        assert!(!rejects_replayed_turns(
            StatusCode::TOO_MANY_REQUESTS,
            "reasoning tokens per minute"
        ));
    }
}

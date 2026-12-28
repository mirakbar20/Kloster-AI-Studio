use super::config::models_cache_key;
use super::errors::{http_error, network_error};
use super::transport::{read_error_text, read_limited_text};
use super::types::{LevelCost, ModelInfo, ModelReasoning, ProviderId, ReasoningLevel};
use super::{kloster, ollama};
use crate::db::{Database, get_setting, now_millis, set_setting};
use crate::error::{CommandError, CommandResult};
use secrecy::{ExposeSecret, SecretString};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::collections::BTreeMap;
use std::time::Duration;
use url::Url;

const MAX_MODELS: usize = 1_000;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct CachedModels {
    fetched_at: i64,
    models: Vec<ModelInfo>,
}

pub async fn fetch_models(
    http: &reqwest::Client,
    provider: ProviderId,
    base_url: &str,
    key: Option<&SecretString>,
) -> CommandResult<Vec<ModelInfo>> {
    if provider.requires_key() && key.is_none() {
        return Err(CommandError::new(
            "provider_not_configured",
            format!("Connect {} with an API key first.", provider.display_name()),
        ));
    }

    if provider == ProviderId::Openrouter {
        check_openrouter_key(http, base_url, key).await?;
    }

    // The list of Kloster is open to everyone too.
    if provider == ProviderId::Kloster
        && let Some(key) = key
    {
        kloster::account(http, base_url, key).await?;
    }

    let request = match provider {
        ProviderId::Openai
        | ProviderId::Openrouter
        | ProviderId::Kloster
        | ProviderId::OpenaiCompatible => {
            let mut request = http.get(format!("{base_url}/models"));

            if let Some(key) = key {
                request = request.bearer_auth(key.expose_secret());
            }

            request
        }
        ProviderId::Anthropic => {
            let mut url = Url::parse(&format!("{base_url}/models")).map_err(|_| {
                CommandError::new("invalid_base_url", "The Anthropic endpoint is invalid.")
            })?;
            url.query_pairs_mut().append_pair("limit", "100");

            http.get(url)
                .header(
                    "x-api-key",
                    key.expect("anthropic requires a key").expose_secret(),
                )
                .header("anthropic-version", "2023-06-01")
        }
        ProviderId::Google => {
            let key = key.expect("google requires a key");
            let mut url = Url::parse(&format!("{base_url}/models")).map_err(|_| {
                CommandError::new("invalid_base_url", "The Gemini endpoint is invalid.")
            })?;
            url.query_pairs_mut().append_pair("pageSize", "1000");

            http.get(url).header("x-goog-api-key", key.expose_secret())
        }
        ProviderId::Ollama => http
            .get(format!("{base_url}/api/tags"))
            .timeout(Duration::from_secs(10)),
    };

    let response = request.send().await.map_err(|_| {
        if provider == ProviderId::Ollama {
            CommandError::new(
                "ollama_not_running",
                "Ollama is not running on this computer.",
            )
        } else {
            network_error(provider)
        }
    })?;
    let status = response.status();

    if !status.is_success() {
        let body = read_error_text(response).await;
        return Err(http_error(provider, status, &body, key));
    }

    let body = read_limited_text(response, provider).await?;
    let value: Value = serde_json::from_str(&body).map_err(|_| {
        CommandError::new(
            "provider_error",
            format!(
                "{} returned an unexpected model list.",
                provider.display_name()
            ),
        )
    })?;

    match provider {
        ProviderId::Openai | ProviderId::OpenaiCompatible => parse_openai_models(&value),
        ProviderId::Anthropic => parse_anthropic_models(&value),
        ProviderId::Google => parse_google_models(&value),
        ProviderId::Openrouter | ProviderId::Kloster => parse_openrouter_models(&value),
        ProviderId::Ollama => ollama::parse_models(&value),
    }
}

/// OpenRouter shows its list of models to everyone, so the list alone does not prove the key.
async fn check_openrouter_key(
    http: &reqwest::Client,
    base_url: &str,
    key: Option<&SecretString>,
) -> CommandResult<()> {
    let provider = ProviderId::Openrouter;
    let mut request = http.get(format!("{base_url}/key"));

    if let Some(key) = key {
        request = request.bearer_auth(key.expose_secret());
    }

    let response = request.send().await.map_err(|_| network_error(provider))?;
    let status = response.status();

    if status.is_success() {
        return Ok(());
    }

    let body = read_error_text(response).await;
    Err(http_error(provider, status, &body, key))
}

fn parse_openrouter_models(value: &Value) -> CommandResult<Vec<ModelInfo>> {
    let data = value.get("data").and_then(Value::as_array).ok_or_else(|| {
        CommandError::new(
            "provider_error",
            "The provider returned an unexpected model list.",
        )
    })?;

    let models = data
        .iter()
        .filter_map(|model| {
            let id = model.get("id").and_then(Value::as_str)?.trim();
            let writes_text = model
                .pointer("/architecture/output_modalities")
                .and_then(Value::as_array)
                .is_none_or(|kinds| kinds.iter().any(|kind| kind.as_str() == Some("text")));

            // The batch variants answer within a day, not in a conversation.
            if id.is_empty() || !writes_text || id.ends_with(":batch") {
                return None;
            }

            let display_name = model
                .get("name")
                .and_then(Value::as_str)
                .map(str::trim)
                .filter(|name| !name.is_empty())
                .unwrap_or(id);

            Some(ModelInfo {
                id: id.to_string(),
                display_name: display_name.to_string(),
                context_window: model.get("context_length").and_then(Value::as_u64),
                max_output_tokens: model
                    .pointer("/top_provider/max_completion_tokens")
                    .and_then(Value::as_u64),
                supports_streaming: Some(true),
                chat_capable: Some(true),
                task_cost: model.pointer("/kloster/task_cost").and_then(Value::as_u64),
                free_credits: model.pointer("/kloster/free").and_then(Value::as_bool),
                reasoning: parse_reasoning(model),
                images: takes_images(model),
            })
        })
        .collect();

    Ok(finalize(models))
}

fn takes_images(model: &Value) -> Option<bool> {
    // The server of Kloster passes on the list of OpenRouter, but itself takes only text.
    if model.get("kloster").is_some() {
        return Some(false);
    }

    let kinds = model
        .pointer("/architecture/input_modalities")
        .and_then(Value::as_array)?;
    Some(kinds.iter().any(|kind| kind.as_str() == Some("image")))
}

fn parse_reasoning(model: &Value) -> Option<ModelReasoning> {
    let level = |value: &Value| ReasoningLevel::deserialize(value).ok();
    let reasoning = model.get("reasoning")?;
    let mut levels = reasoning
        .get("supported_efforts")?
        .as_array()?
        .iter()
        .filter_map(|name| {
            Some(LevelCost {
                level: level(name)?,
                task_cost: model
                    .pointer("/kloster/level_costs")
                    .and_then(|costs| costs.get(name.as_str()?))
                    .and_then(Value::as_u64),
            })
        })
        .collect::<Vec<_>>();
    let standard = if reasoning.get("default_enabled").and_then(Value::as_bool) == Some(false) {
        Some(ReasoningLevel::None)
    } else {
        reasoning.get("default_effort").and_then(level)
    };

    // The way back to the usual level stays, even when the service leaves it out of its list.
    if let Some(level) = standard
        && !levels.iter().any(|entry| entry.level == level)
    {
        levels.push(LevelCost {
            level,
            task_cost: None,
        });
    }
    levels.sort_by_key(|entry| entry.level);
    levels.dedup_by_key(|entry| entry.level);

    // With one level there is nothing to choose.
    (levels.len() > 1).then_some(ModelReasoning { levels, standard })
}

fn parse_openai_models(value: &Value) -> CommandResult<Vec<ModelInfo>> {
    let data = value.get("data").and_then(Value::as_array).ok_or_else(|| {
        CommandError::new(
            "provider_error",
            "The provider returned an unexpected model list.",
        )
    })?;

    let models = data
        .iter()
        .filter_map(|model| {
            let id = model.get("id").and_then(Value::as_str)?.trim();

            if id.is_empty() {
                return None;
            }

            Some(ModelInfo {
                id: id.to_string(),
                display_name: id.to_string(),
                context_window: None,
                max_output_tokens: None,
                supports_streaming: None,
                chat_capable: None,
                task_cost: None,
                free_credits: None,
                reasoning: None,
                images: None,
            })
        })
        .collect();

    Ok(finalize(models))
}

fn parse_anthropic_models(value: &Value) -> CommandResult<Vec<ModelInfo>> {
    let data = value.get("data").and_then(Value::as_array).ok_or_else(|| {
        CommandError::new(
            "provider_error",
            "The provider returned an unexpected model list.",
        )
    })?;

    let models = data
        .iter()
        .filter_map(|model| {
            let id = model.get("id").and_then(Value::as_str)?.trim();

            if id.is_empty() {
                return None;
            }

            let display_name = model
                .get("display_name")
                .and_then(Value::as_str)
                .map(str::trim)
                .filter(|name| !name.is_empty())
                .unwrap_or(id);

            Some(ModelInfo {
                id: id.to_string(),
                display_name: display_name.to_string(),
                context_window: model.get("max_input_tokens").and_then(Value::as_u64),
                max_output_tokens: model.get("max_tokens").and_then(Value::as_u64),
                supports_streaming: None,
                chat_capable: None,
                task_cost: None,
                free_credits: None,
                reasoning: None,
                images: None,
            })
        })
        .collect();

    Ok(finalize(models))
}

fn parse_google_models(value: &Value) -> CommandResult<Vec<ModelInfo>> {
    let data = value
        .get("models")
        .and_then(Value::as_array)
        .ok_or_else(|| {
            CommandError::new(
                "provider_error",
                "The provider returned an unexpected model list.",
            )
        })?;

    let models = data
        .iter()
        .filter_map(|model| {
            let name = model.get("name").and_then(Value::as_str)?.trim();
            let id = name.strip_prefix("models/").unwrap_or(name);

            if id.is_empty() {
                return None;
            }

            let methods = model
                .get("supportedGenerationMethods")
                .and_then(Value::as_array)
                .map(|methods| methods.iter().filter_map(Value::as_str).collect::<Vec<_>>());

            if let Some(methods) = &methods {
                if !methods.contains(&"generateContent") {
                    return None;
                }
            }

            let display_name = model
                .get("displayName")
                .and_then(Value::as_str)
                .map(str::trim)
                .filter(|name| !name.is_empty())
                .unwrap_or(id);

            Some(ModelInfo {
                id: id.to_string(),
                display_name: display_name.to_string(),
                context_window: model.get("inputTokenLimit").and_then(Value::as_u64),
                max_output_tokens: model.get("outputTokenLimit").and_then(Value::as_u64),
                supports_streaming: methods
                    .as_ref()
                    .map(|methods| methods.contains(&"streamGenerateContent")),
                chat_capable: methods.as_ref().map(|_| true),
                task_cost: None,
                free_credits: None,
                reasoning: None,
                images: None,
            })
        })
        .collect();

    Ok(finalize(models))
}

pub(super) fn finalize(models: Vec<ModelInfo>) -> Vec<ModelInfo> {
    let mut unique: BTreeMap<String, ModelInfo> = BTreeMap::new();

    for model in models {
        unique.entry(model.id.to_lowercase()).or_insert(model);
    }

    let mut models = unique.into_values().collect::<Vec<_>>();
    models.sort_by(|left, right| {
        left.display_name
            .to_lowercase()
            .cmp(&right.display_name.to_lowercase())
            .then_with(|| left.id.cmp(&right.id))
    });
    models.truncate(MAX_MODELS);
    models
}

pub fn load_cached_models(
    database: &Database,
    provider: ProviderId,
) -> CommandResult<Option<(i64, Vec<ModelInfo>)>> {
    let Some(raw) = database
        .with_connection(|connection| get_setting(connection, &models_cache_key(provider)))?
    else {
        return Ok(None);
    };

    let Ok(cached) = serde_json::from_str::<CachedModels>(&raw) else {
        return Ok(None);
    };

    Ok(Some((cached.fetched_at, cached.models)))
}

pub fn store_cached_models(
    database: &Database,
    provider: ProviderId,
    models: &[ModelInfo],
) -> CommandResult<i64> {
    let fetched_at = now_millis();
    let payload = serde_json::to_string(&CachedModels {
        fetched_at,
        models: models.to_vec(),
    })
    .map_err(|_| CommandError::new("internal_error", "Could not cache the provider models."))?;

    database.with_connection(|connection| {
        set_setting(connection, &models_cache_key(provider), &payload)
    })?;

    Ok(fetched_at)
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn parses_openai_models() {
        let value: Value =
            serde_json::from_str(r#"{"data":[{"id":"gpt-b"},{"id":"gpt-a"},{"id":"gpt-a"}]}"#)
                .expect("fixture");
        let models = parse_openai_models(&value).expect("parse");
        assert_eq!(models.len(), 2);
        assert_eq!(models[0].id, "gpt-a");
        assert_eq!(models[0].chat_capable, None);
    }

    #[test]
    fn parses_openrouter_models_that_write_text() {
        let value: Value = serde_json::from_str(
            r#"{"data":[
                {"id":"maker/writer:free","name":"Maker: Writer (free)","context_length":1000,"architecture":{"input_modalities":["text","image"],"output_modalities":["text"]},"top_provider":{"max_completion_tokens":100}},
                {"id":"maker/unlimited","top_provider":{"max_completion_tokens":null}},
                {"id":"maker/writer:batch","name":"Maker: Writer (batch)"},
                {"id":"maker/painter","name":"Maker: Painter","architecture":{"output_modalities":["image"]}}
            ]}"#,
        )
        .expect("fixture");
        let models = parse_openrouter_models(&value).expect("parse");
        assert_eq!(models.len(), 2);
        assert_eq!(models[1].id, "maker/writer:free");
        assert_eq!(models[1].display_name, "Maker: Writer (free)");
        assert_eq!(models[1].context_window, Some(1000));
        assert_eq!(models[1].images, Some(true));
        assert_eq!(models[0].images, None);
        assert_eq!(takes_images(&json!({ "kloster": {} })), Some(false));
        assert_eq!(models[1].max_output_tokens, Some(100));
        assert_eq!(models[0].display_name, "maker/unlimited");
        assert_eq!(models[0].max_output_tokens, None);
        assert_eq!(models[0].reasoning, None);
    }

    #[test]
    fn levels_of_reasoning_come_from_the_service() {
        let reasoning = |reasoning: Value| {
            parse_reasoning(&json!({
                "reasoning": reasoning,
                "kloster": { "level_costs": { "low": 10, "high": 30 } },
            }))
        };
        let found = reasoning(json!({
            "supported_efforts": ["high", "medium", "low", "unknown"],
            "default_effort": "medium",
        }))
        .expect("levels");
        assert_eq!(found.standard, Some(ReasoningLevel::Medium));
        assert_eq!(
            serde_json::to_value(&found.levels).expect("json"),
            json!([
                { "level": "low", "taskCost": 10 },
                { "level": "medium", "taskCost": null },
                { "level": "high", "taskCost": 30 },
            ])
        );

        let off = json!({
            "supported_efforts": ["high", "none"],
            "default_effort": "high",
            "default_enabled": false,
        });
        assert_eq!(
            reasoning(off).expect("levels").standard,
            Some(ReasoningLevel::None)
        );
        let unlisted = json!({
            "supported_efforts": ["high", "low"],
            "default_effort": "medium",
        });
        let levels = reasoning(unlisted).expect("levels").levels;
        assert_eq!(levels.len(), 3);
        assert_eq!(levels[1].level, ReasoningLevel::Medium);
        assert_eq!(reasoning(json!({ "mandatory": true })), None);
        assert_eq!(reasoning(json!({ "supported_efforts": ["high"] })), None);
    }

    #[test]
    fn parses_anthropic_models() {
        let value: Value = serde_json::from_str(
            r#"{"data":[{"id":"claude-sonnet","display_name":"Claude Sonnet","max_input_tokens":1000000,"max_tokens":128000}]}"#,
        )
        .expect("fixture");
        let models = parse_anthropic_models(&value).expect("parse");
        assert_eq!(models.len(), 1);
        assert_eq!(models[0].display_name, "Claude Sonnet");
        assert_eq!(models[0].context_window, Some(1_000_000));
        assert_eq!(models[0].max_output_tokens, Some(128_000));
    }

    #[test]
    fn parses_google_models_and_filters_embeddings() {
        let value: Value = serde_json::from_str(
            r#"{"models":[
                {"name":"models/gemini-flash","displayName":"Gemini Flash","inputTokenLimit":1000,"outputTokenLimit":100,"supportedGenerationMethods":["generateContent","streamGenerateContent"]},
                {"name":"models/text-embedding","displayName":"Embedding","supportedGenerationMethods":["embedContent"]}
            ]}"#,
        )
        .expect("fixture");
        let models = parse_google_models(&value).expect("parse");
        assert_eq!(models.len(), 1);
        assert_eq!(models[0].id, "gemini-flash");
        assert_eq!(models[0].context_window, Some(1000));
        assert_eq!(models[0].max_output_tokens, Some(100));
        assert_eq!(models[0].supports_streaming, Some(true));
        assert_eq!(models[0].chat_capable, Some(true));
    }

    #[test]
    fn model_cache_round_trips() {
        let database = Database::open_in_memory().expect("database");
        let models = vec![ModelInfo {
            id: "model-1".to_string(),
            display_name: "Model One".to_string(),
            context_window: Some(100),
            max_output_tokens: Some(10),
            supports_streaming: Some(true),
            chat_capable: Some(true),
            task_cost: None,
            free_credits: None,
            reasoning: None,
            images: None,
        }];

        let fetched_at =
            store_cached_models(&database, ProviderId::Openai, &models).expect("cache");
        let cached = load_cached_models(&database, ProviderId::Openai)
            .expect("load")
            .expect("cache present");

        assert_eq!(cached.0, fetched_at);
        assert_eq!(cached.1, models);
        assert!(
            load_cached_models(&database, ProviderId::Anthropic)
                .expect("miss")
                .is_none()
        );
    }
}

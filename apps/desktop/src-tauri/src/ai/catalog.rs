use super::config::models_cache_key;
use super::errors::{http_error, network_error};
use super::transport::{read_error_text, read_limited_text};
use super::types::{ModelInfo, ProviderId};
use crate::db::{Database, get_setting, now_millis, set_setting};
use crate::error::{CommandError, CommandResult};
use secrecy::{ExposeSecret, SecretString};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::collections::BTreeMap;
use url::Url;

const MAX_MODELS: usize = 500;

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

    let request = match provider {
        ProviderId::Openai | ProviderId::OpenaiCompatible => {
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
    };

    let response = request.send().await.map_err(|_| network_error(provider))?;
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
    }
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
            })
        })
        .collect();

    Ok(finalize(models))
}

fn finalize(models: Vec<ModelInfo>) -> Vec<ModelInfo> {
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

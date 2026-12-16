use super::catalog::{fetch_models, load_cached_models, store_cached_models};
use super::config::{clear_provider_cache, resolve_base_url, save_base_url, stored_base_url};
use super::types::{
    AiEvent, ModelCatalog, ProviderId, ProviderInfo, ProviderTestResult, StreamRequest,
};
use super::{transport, vault};
use crate::AppState;
use crate::error::{CommandError, CommandResult};
use secrecy::SecretString;
use tauri::ipc::Channel;

fn prepare_provider(
    state: &AppState,
    provider: ProviderId,
) -> CommandResult<(String, Option<SecretString>)> {
    let base_url = resolve_base_url(&state.db, provider)?;
    let key = vault::get_provider_key(provider)?;

    if provider.requires_key() && key.is_none() {
        return Err(CommandError::new(
            "provider_not_configured",
            format!("Connect {} with an API key first.", provider.display_name()),
        ));
    }

    Ok((base_url, key))
}

fn validate_request_id(request_id: &str) -> CommandResult<()> {
    if request_id.is_empty()
        || request_id.len() > 128
        || !request_id
            .chars()
            .all(|character| character.is_ascii_alphanumeric() || matches!(character, '-' | '_'))
    {
        return Err(CommandError::new(
            "invalid_request",
            "The stream request id is invalid.",
        ));
    }

    Ok(())
}

#[tauri::command]
pub fn list_ai_providers(state: tauri::State<'_, AppState>) -> CommandResult<Vec<ProviderInfo>> {
    let mut providers = Vec::new();

    for provider in ProviderId::ALL {
        let key = vault::get_provider_key(provider)?;
        let base_url = stored_base_url(&state.db, provider)?;
        let configured = match provider {
            ProviderId::OpenaiCompatible => base_url
                .as_deref()
                .is_some_and(|value| !value.trim().is_empty()),
            _ => key.is_some(),
        };

        providers.push(ProviderInfo {
            id: provider,
            display_name: provider.display_name().to_string(),
            description: provider.description().to_string(),
            capabilities: provider.capabilities(),
            configured,
            base_url,
        });
    }

    Ok(providers)
}

#[tauri::command]
pub fn save_provider_key(
    state: tauri::State<'_, AppState>,
    provider: ProviderId,
    api_key: String,
) -> CommandResult<()> {
    if provider == ProviderId::OpenaiCompatible && api_key.trim().is_empty() {
        vault::delete_provider_key(provider)?;
    } else {
        vault::set_provider_key(provider, &api_key)?;
    }

    clear_provider_cache(&state.db, provider)
}

#[tauri::command]
pub fn save_provider_base_url(
    state: tauri::State<'_, AppState>,
    provider: ProviderId,
    base_url: Option<String>,
) -> CommandResult<Option<String>> {
    let saved = save_base_url(&state.db, provider, base_url.as_deref())?;
    clear_provider_cache(&state.db, provider)?;

    Ok(saved)
}

#[tauri::command]
pub fn remove_provider_credentials(
    state: tauri::State<'_, AppState>,
    provider: ProviderId,
) -> CommandResult<()> {
    vault::delete_provider_key(provider)?;

    if provider == ProviderId::OpenaiCompatible {
        save_base_url(&state.db, provider, None)?;
    }

    clear_provider_cache(&state.db, provider)
}

#[tauri::command]
pub async fn test_provider(
    state: tauri::State<'_, AppState>,
    provider: ProviderId,
) -> CommandResult<ProviderTestResult> {
    let (base_url, key) = prepare_provider(state.inner(), provider)?;
    let http = state.ai.http.clone();
    let models = fetch_models(&http, provider, &base_url, key.as_ref()).await?;
    store_cached_models(&state.db, provider, &models)?;

    Ok(ProviderTestResult {
        provider,
        ok: true,
        model_count: models.len(),
        message: format!(
            "Connection verified. {} model{} available.",
            models.len(),
            if models.len() == 1 { "" } else { "s" }
        ),
    })
}

#[tauri::command]
pub async fn list_provider_models(
    state: tauri::State<'_, AppState>,
    provider: ProviderId,
    refresh: Option<bool>,
) -> CommandResult<ModelCatalog> {
    if !refresh.unwrap_or(false) {
        if let Some((fetched_at, models)) = load_cached_models(&state.db, provider)? {
            return Ok(ModelCatalog {
                provider,
                models,
                fetched_at: Some(fetched_at),
                cached: true,
            });
        }
    }

    let (base_url, key) = prepare_provider(state.inner(), provider)?;
    let http = state.ai.http.clone();
    let models = fetch_models(&http, provider, &base_url, key.as_ref()).await?;
    let fetched_at = store_cached_models(&state.db, provider, &models)?;

    Ok(ModelCatalog {
        provider,
        models,
        fetched_at: Some(fetched_at),
        cached: false,
    })
}

#[tauri::command]
pub fn stream_completion(
    state: tauri::State<'_, AppState>,
    request_id: String,
    request: StreamRequest,
    on_event: Channel<AiEvent>,
) -> CommandResult<()> {
    validate_request_id(&request_id)?;
    request.validate()?;
    let (base_url, key) = prepare_provider(state.inner(), request.provider)?;
    let cancellation = state.ai.begin_stream(&request_id)?;
    let http = state.ai.http.clone();
    let ai = state.ai.clone();
    let id = request_id.clone();
    let channel = on_event.clone();

    tauri::async_runtime::spawn(async move {
        let emit = |event: AiEvent| {
            channel.send(event).map_err(|_| {
                CommandError::new(
                    "stream_closed",
                    "The stream listener is no longer available.",
                )
            })
        };

        let result = transport::stream_chat(
            &http,
            &request,
            &base_url,
            key.as_ref(),
            &cancellation,
            emit,
        )
        .await;

        match result {
            Ok(outcome) => {
                let _ = on_event.send(AiEvent::Completed {
                    stop_reason: outcome.stop_reason,
                    tool_calls: outcome.tool_calls,
                });
            }
            Err(error) => {
                let _ = on_event.send(AiEvent::Error {
                    code: error.code,
                    message: error.message,
                });
            }
        }

        ai.finish_stream(&id);
    });

    Ok(())
}

#[tauri::command]
pub fn cancel_stream(state: tauri::State<'_, AppState>, request_id: String) -> CommandResult<bool> {
    Ok(state.ai.cancel_stream(&request_id))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn validates_stream_request_ids() {
        assert!(validate_request_id("abc-123_DEF").is_ok());
        assert_eq!(
            validate_request_id("").expect_err("empty").code,
            "invalid_request"
        );
        assert_eq!(
            validate_request_id("bad id").expect_err("space").code,
            "invalid_request"
        );
    }
}

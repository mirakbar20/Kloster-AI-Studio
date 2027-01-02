use super::answer_limit::answer_limit;
use super::browser_sign_in::SIGN_IN_TIME;
use super::catalog::{fetch_models, load_cached_models, store_cached_models};
use super::config::{
    SavedBaseUrl, change_base_url, clear_provider_cache, ensure_key_transport, ollama_connected,
    resolve_base_url, save_base_url, set_ollama_connected, stored_base_url,
};
use super::openrouter_sign_in::{open_in_browser, sign_in};
use super::turn_store::{TurnRecord, load_turns};
use super::types::{
    AiEvent, GenerationSettings, ModelCatalog, ProviderId, ProviderInfo, ProviderTestResult,
    StreamRequest,
};
use super::{Cancellation, kloster, transport, vault};
use crate::AppState;
use crate::db::Database;
use crate::durable_agent::LeaseToken;
use crate::error::{CommandError, CommandResult};
use rusqlite::OptionalExtension;
use secrecy::{ExposeSecret, SecretString};
use std::sync::Arc;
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

    ensure_key_transport(&base_url, key.is_some())?;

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
        if provider == ProviderId::Kloster && kloster::base_url().is_none() {
            continue;
        }

        let key = vault::get_provider_key(provider)?;
        let base_url = stored_base_url(&state.db, provider)?;
        let configured = match provider {
            ProviderId::OpenaiCompatible => base_url
                .as_deref()
                .is_some_and(|value| !value.trim().is_empty()),
            ProviderId::Ollama => ollama_connected(&state.db)?,
            _ => key.is_some(),
        };

        providers.push(ProviderInfo {
            id: provider,
            display_name: provider.display_name().to_string(),
            description: provider.description().to_string(),
            capabilities: provider.capabilities(),
            configured,
            base_url,
            account_only: provider == ProviderId::Kloster && !kloster::has_models(),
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

/// Gets a key by signing in in the browser and saves it. `cancel_stream` with the same id ends it.
#[tauri::command]
pub async fn sign_in_to_openrouter(
    state: tauri::State<'_, AppState>,
    request_id: String,
) -> CommandResult<()> {
    validate_request_id(&request_id)?;
    let provider = ProviderId::Openrouter;
    let base_url = resolve_base_url(&state.db, provider)?;
    let cancellation = state.ai.begin_stream(&request_id)?;
    let result = sign_in(
        &state.ai.http,
        &base_url,
        &cancellation,
        SIGN_IN_TIME,
        open_in_browser,
    )
    .await;
    state.ai.finish_stream(&request_id);

    vault::set_provider_key(provider, result?.expose_secret())?;
    clear_provider_cache(&state.db, provider)
}

#[tauri::command]
pub async fn send_kloster_code(
    state: tauri::State<'_, AppState>,
    email: String,
    language: String,
) -> CommandResult<()> {
    let base_url = kloster::required_base_url()?;
    kloster::send_code(&state.ai.http, base_url, &email, &language).await
}

/// Changes the code from the email into a token and saves the token.
#[tauri::command]
pub async fn sign_in_to_kloster(
    state: tauri::State<'_, AppState>,
    email: String,
    code: String,
) -> CommandResult<()> {
    let provider = ProviderId::Kloster;
    let base_url = kloster::required_base_url()?;
    let token = kloster::sign_in(&state.ai.http, base_url, &email, &code).await?;

    vault::set_provider_key(provider, token.expose_secret())?;
    clear_provider_cache(&state.db, provider)
}

/// Whether the server is set up for Google, GitHub, and codes from an email.
#[tauri::command]
pub async fn list_kloster_ways(state: tauri::State<'_, AppState>) -> CommandResult<kloster::Ways> {
    kloster::ways(&state.ai.http, kloster::required_base_url()?).await
}

/// Signs in with Google or GitHub in the browser and saves the token. `cancel_stream` with the same
/// id ends it.
#[tauri::command]
pub async fn sign_in_to_kloster_in_browser(
    state: tauri::State<'_, AppState>,
    request_id: String,
    way: kloster::Way,
    language: String,
) -> CommandResult<()> {
    validate_request_id(&request_id)?;
    let provider = ProviderId::Kloster;
    let base_url = kloster::required_base_url()?;
    let cancellation = state.ai.begin_stream(&request_id)?;
    let result = kloster::sign_in_in_browser(
        &state.ai.http,
        base_url,
        (way, &language),
        &cancellation,
        SIGN_IN_TIME,
        kloster::open_sign_in_page,
    )
    .await;
    state.ai.finish_stream(&request_id);

    vault::set_provider_key(provider, result?.expose_secret())?;
    clear_provider_cache(&state.db, provider)
}

#[tauri::command]
pub async fn get_kloster_account(
    state: tauri::State<'_, AppState>,
) -> CommandResult<kloster::Account> {
    let (base_url, key) = prepare_provider(state.inner(), ProviderId::Kloster)?;
    let key = key.expect("Kloster requires a key");
    kloster::account(&state.ai.http, &base_url, &key).await
}

#[tauri::command]
pub async fn get_kloster_profile(
    state: tauri::State<'_, AppState>,
) -> CommandResult<kloster::Profile> {
    let (base_url, key) = prepare_provider(state.inner(), ProviderId::Kloster)?;
    let key = key.expect("Kloster requires a key");
    kloster::profile(&state.ai.http, &base_url, &key).await
}

/// The token is removed here only after the server has deleted the account.
#[tauri::command]
pub async fn delete_kloster_account(state: tauri::State<'_, AppState>) -> CommandResult<()> {
    let provider = ProviderId::Kloster;
    let (base_url, key) = prepare_provider(state.inner(), provider)?;
    let key = key.expect("Kloster requires a key");
    kloster::delete_account(&state.ai.http, &base_url, &key).await?;

    vault::delete_provider_key(provider)?;
    clear_provider_cache(&state.db, provider)
}

#[tauri::command]
pub async fn get_kloster_offers(
    state: tauri::State<'_, AppState>,
) -> CommandResult<kloster::Offers> {
    kloster::offers(&state.ai.http, kloster::required_base_url()?).await
}

/// Opens the page to pay on in the browser of the person. The app never sees a card.
#[tauri::command]
pub async fn buy_from_kloster(
    state: tauri::State<'_, AppState>,
    item: String,
) -> CommandResult<()> {
    let (base_url, key) = prepare_provider(state.inner(), ProviderId::Kloster)?;
    let key = key.expect("Kloster requires a key");
    let page = kloster::checkout(&state.ai.http, &base_url, &key, &item).await?;
    kloster::open_payment_page(&page)
}

#[tauri::command]
pub async fn open_kloster_portal(state: tauri::State<'_, AppState>) -> CommandResult<()> {
    let (base_url, key) = prepare_provider(state.inner(), ProviderId::Kloster)?;
    let key = key.expect("Kloster requires a key");
    let page = kloster::portal(&state.ai.http, &base_url, &key).await?;
    kloster::open_payment_page(&page)
}

#[tauri::command]
pub fn save_provider_base_url(
    state: tauri::State<'_, AppState>,
    provider: ProviderId,
    base_url: Option<String>,
) -> CommandResult<SavedBaseUrl> {
    let saved = change_base_url(
        &state.db,
        provider,
        base_url.as_deref(),
        || Ok(vault::get_provider_key(provider)?.is_some()),
        || vault::delete_provider_key(provider),
    )?;
    clear_provider_cache(&state.db, provider)?;

    Ok(saved)
}

#[tauri::command]
pub fn remove_provider_credentials(
    state: tauri::State<'_, AppState>,
    provider: ProviderId,
) -> CommandResult<()> {
    let token = match provider {
        ProviderId::Kloster => vault::get_provider_key(provider)?,
        _ => None,
    };
    vault::delete_provider_key(provider)?;

    // Ends the session there too. Without a connection it ends by itself later.
    if let (Some(token), Some(base_url)) = (token, kloster::base_url()) {
        let http = state.ai.http.clone();
        tauri::async_runtime::spawn(async move {
            let _ = kloster::sign_out(&http, base_url, &token).await;
        });
    }

    if provider == ProviderId::OpenaiCompatible {
        save_base_url(&state.db, provider, None)?;
    }

    if provider == ProviderId::Ollama {
        set_ollama_connected(&state.db, false)?;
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

    if provider == ProviderId::Ollama {
        set_ollama_connected(&state.db, true)?;
    }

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

/// The list of Kloster also holds prices, which are shown before a task, so it is not kept for long.
fn is_recent(fetched_at: i64) -> bool {
    (0..60 * 60 * 1_000).contains(&(crate::db::now_millis() - fetched_at))
}

#[tauri::command]
pub async fn list_provider_models(
    state: tauri::State<'_, AppState>,
    provider: ProviderId,
    refresh: Option<bool>,
) -> CommandResult<ModelCatalog> {
    // Ollama is asked every time: it answers at once, and people add models there at any moment.
    if provider != ProviderId::Ollama && !refresh.unwrap_or(false) {
        if let Some((fetched_at, models)) =
            load_cached_models(&state.db, provider)?.filter(|(fetched_at, models)| match provider {
                ProviderId::Kloster => is_recent(*fetched_at),
                // A list saved by an older version of the app has no levels of reasoning yet.
                ProviderId::Openrouter => models.iter().any(|model| model.reasoning.is_some()),
                _ => true,
            })
        {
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

/// Replaces the answer limit the caller asked for with one the model accepts.
fn fit_answer_limit(database: &Database, request: &mut StreamRequest) -> CommandResult<()> {
    let model = request.model.trim();
    let maximum = load_cached_models(database, request.provider)?
        .and_then(|(_, models)| models.into_iter().find(|entry| entry.id == model))
        .and_then(|entry| entry.max_output_tokens);
    let requested = request
        .settings
        .as_ref()
        .and_then(|settings| settings.max_tokens);

    request.settings = Some(GenerationSettings {
        max_tokens: answer_limit(request.provider, requested, maximum),
        reasoning: request
            .settings
            .as_ref()
            .and_then(|settings| settings.reasoning),
    });

    Ok(())
}

#[allow(clippy::too_many_arguments)]
fn spawn_stream(
    http: reqwest::Client,
    ai: Arc<super::AiRuntime>,
    request_id: String,
    request: StreamRequest,
    base_url: String,
    key: Option<SecretString>,
    cancellation: Arc<Cancellation>,
    turn_record: Option<TurnRecord>,
    on_event: Channel<AiEvent>,
) {
    tauri::async_runtime::spawn(async move {
        let emit = |event: AiEvent| {
            on_event.send(event).map_err(|_| {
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
                if let Some(record) = turn_record {
                    // The task goes on without a turn that could not be stored.
                    if outcome.replay_rejected {
                        let _ = record.forget_all();
                    }
                    if let Some(turn) = &outcome.provider_turn {
                        let _ = record.save(turn);
                    }
                }
                let _ = on_event.send(AiEvent::Completed {
                    stop_reason: outcome.stop_reason,
                    end: outcome.end,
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

        ai.finish_stream(&request_id);
    });
}

#[tauri::command]
pub fn stream_completion(
    state: tauri::State<'_, AppState>,
    request_id: String,
    mut request: StreamRequest,
    on_event: Channel<AiEvent>,
) -> CommandResult<()> {
    validate_request_id(&request_id)?;
    request.validate()?;
    let (base_url, key) = prepare_provider(state.inner(), request.provider)?;
    fit_answer_limit(&state.db, &mut request)?;
    let cancellation = state.ai.begin_stream(&request_id)?;
    spawn_stream(
        state.ai.http.clone(),
        state.ai.clone(),
        request_id,
        request,
        base_url,
        key,
        cancellation,
        None,
        on_event,
    );

    Ok(())
}

pub(crate) fn validate_and_authorize_durable_dispatch(
    database: &crate::db::Database,
    token: &LeaseToken,
    run_id: &str,
    attempt_id: &str,
    record: &crate::durable_agent::RunRecord,
    request: &StreamRequest,
) -> CommandResult<()> {
    let already_dispatched: Option<String> = database.with_connection(|connection| {
        Ok(connection
            .query_row(
                "SELECT id FROM agent_state_events WHERE id = ?1",
                rusqlite::params![format!("dispatch:{attempt_id}")],
                |row| row.get(0),
            )
            .optional()?)
    })?;
    if already_dispatched.is_some() {
        return Err(CommandError::new(
            "attempt_already_dispatched",
            "This model attempt has already been dispatched.",
        ));
    }

    let fail_dispatch_request = |persisted_code: &str, message: &str| -> CommandResult<()> {
        crate::durable_agent::fail_model_request_in_db(
            database,
            token,
            attempt_id,
            Some(persisted_code.to_string()),
            message.to_string(),
        )
        .map(|_| ())
    };

    if let Err(error) = crate::context_budget::validate_request_basics(request) {
        fail_dispatch_request("invalid_model_request", &error.message)?;
        return Err(error);
    }

    let max_context_chars = crate::durable_agent::durable_run_max_context_chars(record)?;
    let report = match crate::context_budget::measure_request_envelope(
        request,
        Some(max_context_chars as usize),
    ) {
        Ok(report) => report,
        Err(error) => {
            fail_dispatch_request("invalid_model_request", &error.message)?;
            return Err(error);
        }
    };

    if let Err(error) = crate::context_budget::validate_request_envelope(request, &report) {
        let persisted_code = if error.code == "context_budget_exceeded" {
            "context_budget_exceeded"
        } else {
            "invalid_model_request"
        };
        fail_dispatch_request(persisted_code, &error.message)?;
        return Err(error);
    }

    let envelope_hash = match crate::context_budget::envelope_hash(request) {
        Ok(hash) => hash,
        Err(error) => {
            fail_dispatch_request("invalid_model_request", &error.message)?;
            return Err(error);
        }
    };
    let report_json = serde_json::to_string(&report)?;

    crate::durable_agent::authorize_durable_dispatch_in_db(
        database,
        token,
        run_id,
        attempt_id,
        &report_json,
        &envelope_hash,
        request.provider.as_str(),
        request.model.trim(),
    )?;

    Ok(())
}

pub(crate) fn authorize_and_spawn_durable_completion<F>(
    database: &crate::db::Database,
    token: &LeaseToken,
    run_id: &str,
    attempt_id: &str,
    record: &crate::durable_agent::RunRecord,
    request: &StreamRequest,
    spawn: F,
) -> CommandResult<()>
where
    F: FnOnce() -> CommandResult<()>,
{
    validate_and_authorize_durable_dispatch(database, token, run_id, attempt_id, record, request)?;
    spawn()
}

#[tauri::command]
pub fn stream_durable_completion(
    state: tauri::State<'_, AppState>,
    request_id: String,
    run_id: String,
    attempt_id: String,
    token: LeaseToken,
    request: StreamRequest,
    on_event: Channel<AiEvent>,
) -> CommandResult<()> {
    validate_request_id(&request_id)?;

    let record = crate::durable_agent::precheck_durable_dispatch(
        &state.db,
        &token,
        &run_id,
        &attempt_id,
        request.provider.as_str(),
        request.model.trim(),
    )?;

    let (base_url, key) = prepare_provider(state.inner(), request.provider)?;

    // The caller's request is what gets checked and recorded. What the provider needs on top of it
    // is known only here.
    let mut spawn_request = request.clone();
    fit_answer_limit(&state.db, &mut spawn_request)?;
    spawn_request.attach_turns(load_turns(&state.db, &run_id)?);
    if request.provider.capabilities().images
        && let Some(first) = spawn_request
            .messages
            .iter_mut()
            .find(|message| message.role == super::types::ChatRole::User)
    {
        first.images = crate::images::for_run(&state.db, &run_id)?;
    }
    let turn_record = TurnRecord {
        database: (*state.db).clone(),
        run_id: run_id.clone(),
        attempt_id: attempt_id.clone(),
    };
    authorize_and_spawn_durable_completion(
        &state.db,
        &token,
        &run_id,
        &attempt_id,
        &record,
        &request,
        || {
            let cancellation = state.ai.begin_stream(&request_id)?;
            spawn_stream(
                state.ai.http.clone(),
                state.ai.clone(),
                request_id,
                spawn_request,
                base_url,
                key,
                cancellation,
                Some(turn_record),
                on_event,
            );
            Ok(())
        },
    )?;

    Ok(())
}

#[tauri::command]
pub fn cancel_stream(state: tauri::State<'_, AppState>, request_id: String) -> CommandResult<bool> {
    Ok(state.ai.cancel_stream(&request_id))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::ai::types::{ChatMessage, ChatRole, ReasoningLevel, ToolCall};
    use crate::chats::create_chat_shell;
    use crate::db::{Database, now_millis};
    use crate::durable_agent::{
        CreateDurableAgentRunInput, DurableLoopLimits, acquire_lease, allocate_model_request_in_db,
        authorize_durable_dispatch_in_db, create_durable_run, precheck_durable_dispatch,
    };
    use crate::path_guard::canonicalize_grant_root;
    use crate::projects::create_project;
    use rusqlite::params;
    use serde_json::json;
    use std::fs;
    use tempfile::tempdir;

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

    #[test]
    fn the_answer_limit_follows_the_cached_model_catalog() {
        let database = Database::open_in_memory().expect("database");
        let mut request = request_with_content("hello");
        request.settings = Some(GenerationSettings {
            max_tokens: Some(32_000),
            reasoning: Some(ReasoningLevel::High),
        });

        fit_answer_limit(&database, &mut request).expect("unknown model");
        assert_eq!(
            request.settings.as_ref().and_then(|value| value.max_tokens),
            None
        );

        store_cached_models(
            &database,
            request.provider,
            &[crate::ai::types::ModelInfo {
                id: "test-model".to_string(),
                display_name: "Test".to_string(),
                context_window: None,
                max_output_tokens: Some(8_000),
                supports_streaming: None,
                chat_capable: None,
                task_cost: None,
                free_credits: None,
                reasoning: None,
                images: None,
            }],
        )
        .expect("cache");
        fit_answer_limit(&database, &mut request).expect("known model");
        assert_eq!(
            request.settings.as_ref().and_then(|value| value.reasoning),
            Some(ReasoningLevel::High)
        );
        assert_eq!(
            request.settings.and_then(|value| value.max_tokens),
            Some(8_000)
        );
    }

    struct DispatchFixture {
        _directory: tempfile::TempDir,
        _root: String,
        _project_id: String,
        chat_id: String,
    }

    fn make_dispatch_fixture(database: &Database) -> DispatchFixture {
        let directory = tempdir().expect("temp project");
        fs::write(
            directory.path().join("package.json"),
            "{\"name\":\"dispatch-test\"}",
        )
        .expect("manifest");
        let root = canonicalize_grant_root(directory.path().to_str().expect("project root str"))
            .expect("canonical root")
            .to_string_lossy()
            .into_owned();
        let (project_id, chat_id) = database
            .with_connection(|connection| {
                let project = create_project(connection, "Dispatch Demo", &root)?;
                let chat = create_chat_shell(connection, &project.id, None)?;
                Ok((project.id, chat.id))
            })
            .expect("project and chat");
        DispatchFixture {
            _directory: directory,
            _root: root,
            _project_id: project_id,
            chat_id,
        }
    }

    fn start_dispatch_attempt(database: &Database, chat_id: &str) -> (LeaseToken, String, String) {
        let limits = DurableLoopLimits {
            max_steps: 6,
            max_context_chars: 60_000,
            max_tool_calls: 8,
            tool_timeout_ms: 30_000,
            max_duplicate_tool_calls: 1,
            require_plan: false,
        };
        let run = create_durable_run(
            database,
            CreateDurableAgentRunInput {
                chat_id: chat_id.to_string(),
                goal: "Inspect the project and finish".to_string(),
                mode: "agent".to_string(),
                provider: "openai-compatible".to_string(),
                model_id: "test-model".to_string(),
                model_settings: json!({"maxTokens": 1024}),
                loop_limits: serde_json::to_value(limits).expect("limits json"),
                context_snapshot: Some("project snapshot".to_string()),
                initial_workspace_fingerprint: None,
            },
        )
        .expect("durable run");
        let lease = acquire_lease(database, &run.id, Some(0)).expect("lease");
        let allocation = allocate_model_request_in_db(database, &lease, None).expect("allocation");
        (allocation.lease_token, run.id, allocation.attempt.id)
    }

    fn request_with_content(content: &str) -> StreamRequest {
        StreamRequest {
            provider: ProviderId::OpenaiCompatible,
            model: "test-model".to_string(),
            messages: vec![ChatMessage {
                role: ChatRole::User,
                content: content.to_string(),
                tool_calls: Vec::new(),
                tool_call_id: None,
                tool_name: None,
                images: Vec::new(),
            }],
            system_instructions: Some("system marker".to_string()),
            settings: None,
            tools: None,
            provider_turns: Vec::new(),
        }
    }

    fn run_failure_state(
        database: &Database,
        run_id: &str,
        attempt_id: &str,
    ) -> (
        String,
        Option<String>,
        Option<String>,
        String,
        Option<String>,
    ) {
        database
            .with_connection(|connection| {
                let run: (String, Option<String>, Option<String>) = connection.query_row(
                    "SELECT status, error_code, lease_owner FROM agent_runs WHERE id = ?1",
                    params![run_id],
                    |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?)),
                )?;
                let attempt: (String, Option<String>) = connection.query_row(
                    "SELECT status, error_code FROM agent_model_requests WHERE id = ?1",
                    params![attempt_id],
                    |row| Ok((row.get(0)?, row.get(1)?)),
                )?;
                Ok((run.0, run.1, run.2, attempt.0, attempt.1))
            })
            .expect("failure state")
    }

    fn dispatch_event_count(database: &Database, attempt_id: &str) -> i64 {
        database
            .with_connection(|connection| {
                Ok(connection.query_row(
                    "SELECT COUNT(*) FROM agent_state_events WHERE id = ?1",
                    params![format!("dispatch:{attempt_id}")],
                    |row| row.get(0),
                )?)
            })
            .expect("dispatch event count")
    }

    #[test]
    fn authorize_durable_dispatch_persists_context_budget_failure_without_event() {
        let database = Database::open_in_memory().expect("database");
        let fixture = make_dispatch_fixture(&database);
        let (token, run_id, attempt_id) = start_dispatch_attempt(&database, &fixture.chat_id);
        let record = precheck_durable_dispatch(
            &database,
            &token,
            &run_id,
            &attempt_id,
            "openai-compatible",
            "test-model",
        )
        .expect("precheck");
        let request = request_with_content(&"x".repeat(70_000));

        let error = validate_and_authorize_durable_dispatch(
            &database,
            &token,
            &run_id,
            &attempt_id,
            &record,
            &request,
        )
        .expect_err("budget exceeded");
        assert_eq!(error.code, "context_budget_exceeded");
        assert!(error.message.contains("\"limitChars\":60000"));
        assert!(error.message.contains("\"withinBudget\":false"));

        let (run_status, run_error_code, lease_owner, attempt_status, attempt_error_code) =
            run_failure_state(&database, &run_id, &attempt_id);
        assert_eq!(run_status, "failed");
        assert_eq!(run_error_code.as_deref(), Some("context_budget_exceeded"));
        assert!(lease_owner.is_none());
        assert_eq!(attempt_status, "failed");
        assert_eq!(
            attempt_error_code.as_deref(),
            Some("context_budget_exceeded")
        );
        assert_eq!(dispatch_event_count(&database, &attempt_id), 0);
    }

    #[test]
    fn durable_spawn_hook_is_not_invoked_on_budget_rejection_or_duplicate_dispatch() {
        let database = Database::open_in_memory().expect("database");
        let fixture = make_dispatch_fixture(&database);
        let (token, run_id, attempt_id) = start_dispatch_attempt(&database, &fixture.chat_id);
        let record = precheck_durable_dispatch(
            &database,
            &token,
            &run_id,
            &attempt_id,
            "openai-compatible",
            "test-model",
        )
        .expect("precheck");
        let oversized = request_with_content(&"x".repeat(70_000));
        let mut spawn_calls = 0_u32;
        let error = authorize_and_spawn_durable_completion(
            &database,
            &token,
            &run_id,
            &attempt_id,
            &record,
            &oversized,
            || {
                spawn_calls += 1;
                Ok(())
            },
        )
        .expect_err("budget rejected before spawn");
        assert_eq!(error.code, "context_budget_exceeded");
        assert_eq!(spawn_calls, 0);

        let (second_token, second_run, second_attempt) =
            start_dispatch_attempt(&database, &fixture.chat_id);
        let second_record = precheck_durable_dispatch(
            &database,
            &second_token,
            &second_run,
            &second_attempt,
            "openai-compatible",
            "test-model",
        )
        .expect("second precheck");
        let valid = request_with_content("small request");
        authorize_and_spawn_durable_completion(
            &database,
            &second_token,
            &second_run,
            &second_attempt,
            &second_record,
            &valid,
            || {
                spawn_calls += 1;
                Ok(())
            },
        )
        .expect("first dispatch authorized");
        assert_eq!(spawn_calls, 1);
        let duplicate_error = authorize_and_spawn_durable_completion(
            &database,
            &second_token,
            &second_run,
            &second_attempt,
            &second_record,
            &valid,
            || {
                spawn_calls += 1;
                Ok(())
            },
        )
        .expect_err("duplicate dispatch rejected");
        assert_eq!(duplicate_error.code, "attempt_already_dispatched");
        assert_eq!(spawn_calls, 1);
    }

    #[test]
    fn authorize_durable_dispatch_persists_invalid_request_failure_without_event() {
        let database = Database::open_in_memory().expect("database");
        let fixture = make_dispatch_fixture(&database);
        let (token, run_id, attempt_id) = start_dispatch_attempt(&database, &fixture.chat_id);
        let record = precheck_durable_dispatch(
            &database,
            &token,
            &run_id,
            &attempt_id,
            "openai-compatible",
            "test-model",
        )
        .expect("precheck");
        let mut request = request_with_content("hello");
        request.messages.clear();

        let error = validate_and_authorize_durable_dispatch(
            &database,
            &token,
            &run_id,
            &attempt_id,
            &record,
            &request,
        )
        .expect_err("invalid request");
        assert_eq!(error.code, "invalid_request");

        let (run_status, run_error_code, lease_owner, attempt_status, attempt_error_code) =
            run_failure_state(&database, &run_id, &attempt_id);
        assert_eq!(run_status, "failed");
        assert_eq!(run_error_code.as_deref(), Some("invalid_model_request"));
        assert!(lease_owner.is_none());
        assert_eq!(attempt_status, "failed");
        assert_eq!(attempt_error_code.as_deref(), Some("invalid_model_request"));
        assert_eq!(dispatch_event_count(&database, &attempt_id), 0);
    }

    #[test]
    fn authorize_durable_dispatch_persists_canonical_number_failure_without_event() {
        let database = Database::open_in_memory().expect("database");
        let fixture = make_dispatch_fixture(&database);
        let (token, run_id, attempt_id) = start_dispatch_attempt(&database, &fixture.chat_id);
        let record = precheck_durable_dispatch(
            &database,
            &token,
            &run_id,
            &attempt_id,
            "openai-compatible",
            "test-model",
        )
        .expect("precheck");
        let mut request = request_with_content("hello");
        request.messages[0].tool_calls.push(ToolCall {
            id: "call_1".to_string(),
            name: "tool".to_string(),
            arguments: json!({ "ratio": 1.5 }),
        });

        let error = validate_and_authorize_durable_dispatch(
            &database,
            &token,
            &run_id,
            &attempt_id,
            &record,
            &request,
        )
        .expect_err("unsupported number");
        assert_eq!(error.code, "unsupported_canonical_number");

        let (run_status, run_error_code, lease_owner, attempt_status, attempt_error_code) =
            run_failure_state(&database, &run_id, &attempt_id);
        assert_eq!(run_status, "failed");
        assert_eq!(run_error_code.as_deref(), Some("invalid_model_request"));
        assert!(lease_owner.is_none());
        assert_eq!(attempt_status, "failed");
        assert_eq!(attempt_error_code.as_deref(), Some("invalid_model_request"));
        assert_eq!(dispatch_event_count(&database, &attempt_id), 0);
    }

    #[test]
    fn authorize_durable_dispatch_is_one_time_and_keeps_run_version() {
        let database = Database::open_in_memory().expect("database");
        let fixture = make_dispatch_fixture(&database);
        let (token, run_id, attempt_id) = start_dispatch_attempt(&database, &fixture.chat_id);
        let record = precheck_durable_dispatch(
            &database,
            &token,
            &run_id,
            &attempt_id,
            "openai-compatible",
            "test-model",
        )
        .expect("precheck");
        let request = request_with_content("hello");

        validate_and_authorize_durable_dispatch(
            &database,
            &token,
            &run_id,
            &attempt_id,
            &record,
            &request,
        )
        .expect("authorized");
        assert_eq!(dispatch_event_count(&database, &attempt_id), 1);

        let state = database
            .with_connection(|connection| {
                let run: (String, i64, Option<String>) = connection.query_row(
                    "SELECT status, run_version, lease_owner FROM agent_runs WHERE id = ?1",
                    params![run_id],
                    |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?)),
                )?;
                let event: (String, i64, String, String) = connection.query_row(
                    "SELECT id, run_version, event_kind, payload_json FROM agent_state_events WHERE id = ?1",
                    params![format!("dispatch:{attempt_id}")],
                    |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?, row.get(3)?)),
                )?;
                let attempt_started_at: Option<i64> = connection.query_row(
                    "SELECT started_at FROM agent_model_requests WHERE id = ?1",
                    params![attempt_id],
                    |row| row.get(0),
                )?;
                Ok((run, event, attempt_started_at))
            })
            .expect("dispatch state");
        assert_eq!(state.0.0, "executing_model");
        assert_eq!(state.0.1, token.run_version);
        assert_eq!(state.0.2.as_deref(), Some(token.lease_owner.as_str()));
        assert_eq!(state.1.0, format!("dispatch:{attempt_id}"));
        assert_eq!(state.1.1, token.run_version);
        assert_eq!(state.1.2, "context_request_prepared");
        assert!(state.2.is_some_and(|value| value <= now_millis()));

        let payload: serde_json::Value = serde_json::from_str(&state.1.3).expect("event payload");
        assert_eq!(payload["attemptId"], json!(attempt_id));
        assert_eq!(payload["runId"], json!(run_id));
        let report = crate::context_budget::measure_request_envelope(&request, Some(60_000))
            .expect("report");
        let envelope_hash = crate::context_budget::envelope_hash(&request).expect("hash");
        assert_eq!(payload["envelopeHash"], json!(envelope_hash));
        assert_eq!(
            payload["report"],
            serde_json::to_value(&report).expect("report json")
        );
        assert_eq!(
            payload["contextSnapshotHash"],
            json!(crate::context_snapshot::snapshot_hash(Some(
                "project snapshot"
            )))
        );
        assert_eq!(
            payload["manifest"]["promptVersion"],
            json!(crate::durable_agent::durable_prompt_version())
        );
        assert_eq!(
            payload["manifest"]["toolDefsHash"],
            json!(crate::durable_agent::durable_tool_defs_hash())
        );
        assert_eq!(payload["leaseOwner"], json!(token.lease_owner));
        assert_eq!(payload["leaseEpoch"], json!(token.lease_epoch));
        assert_eq!(payload["runVersion"], json!(token.run_version));
        let payload_text = serde_json::to_string(&payload).expect("payload text");
        assert!(!payload_text.contains("hello"));
        assert!(!payload_text.contains("system marker"));
        assert!(!payload_text.contains("test-model"));

        let duplicate = validate_and_authorize_durable_dispatch(
            &database,
            &token,
            &run_id,
            &attempt_id,
            &record,
            &request,
        )
        .expect_err("duplicate dispatch");
        assert_eq!(duplicate.code, "attempt_already_dispatched");
        assert_eq!(
            duplicate.message,
            "This model attempt has already been dispatched."
        );
        assert_eq!(dispatch_event_count(&database, &attempt_id), 1);
        assert_eq!(
            database
                .with_connection(|connection| {
                    Ok(connection.query_row(
                        "SELECT run_version FROM agent_runs WHERE id = ?1",
                        params![run_id],
                        |row| row.get::<_, i64>(0),
                    )?)
                })
                .expect("run version"),
            token.run_version
        );
    }

    #[test]
    fn dispatch_authorization_rejects_stale_expired_and_wrong_attempt_tokens() {
        let database = Database::open_in_memory().expect("database");
        let fixture = make_dispatch_fixture(&database);
        let (token, run_id, attempt_id) = start_dispatch_attempt(&database, &fixture.chat_id);
        let request = request_with_content("hello");
        let report = crate::context_budget::measure_request_envelope(&request, Some(60_000))
            .expect("report");
        let report_json = serde_json::to_string(&report).expect("report json");
        let envelope_hash = crate::context_budget::envelope_hash(&request).expect("hash");

        let wrong_owner = LeaseToken {
            lease_owner: "other-owner".to_string(),
            ..token.clone()
        };
        let wrong_epoch = LeaseToken {
            lease_epoch: token.lease_epoch + 1,
            ..token.clone()
        };
        let wrong_version = LeaseToken {
            run_version: token.run_version + 1,
            ..token.clone()
        };
        for (candidate, code) in [
            (&wrong_owner, "lease_lost"),
            (&wrong_epoch, "lease_lost"),
            (&wrong_version, "stale_run_version"),
        ] {
            assert_eq!(
                precheck_durable_dispatch(
                    &database,
                    candidate,
                    &run_id,
                    &attempt_id,
                    "openai-compatible",
                    "test-model",
                )
                .expect_err("precheck stale token")
                .code,
                code
            );
            assert_eq!(
                authorize_durable_dispatch_in_db(
                    &database,
                    candidate,
                    &run_id,
                    &attempt_id,
                    &report_json,
                    &envelope_hash,
                    "openai-compatible",
                    "test-model",
                )
                .expect_err("authorize stale token")
                .code,
                code
            );
        }

        let wrong_run = LeaseToken {
            run_id: "other-run".to_string(),
            ..token.clone()
        };
        assert_eq!(
            precheck_durable_dispatch(
                &database,
                &wrong_run,
                &run_id,
                &attempt_id,
                "openai-compatible",
                "test-model",
            )
            .expect_err("wrong run id")
            .code,
            "lease_lost"
        );

        assert_eq!(
            precheck_durable_dispatch(
                &database,
                &token,
                &run_id,
                "missing-attempt",
                "openai-compatible",
                "test-model",
            )
            .expect_err("missing attempt")
            .code,
            "model_attempt_not_found"
        );
        assert_eq!(
            precheck_durable_dispatch(
                &database,
                &token,
                &run_id,
                &attempt_id,
                "openai",
                "test-model",
            )
            .expect_err("provider mismatch")
            .code,
            "request_binding_mismatch"
        );
        assert_eq!(
            precheck_durable_dispatch(
                &database,
                &token,
                &run_id,
                &attempt_id,
                "openai-compatible",
                "other-model",
            )
            .expect_err("model mismatch")
            .code,
            "request_binding_mismatch"
        );

        let other_fixture = make_dispatch_fixture(&database);
        let (_other_token, _other_run, other_attempt) =
            start_dispatch_attempt(&database, &other_fixture.chat_id);
        assert_eq!(
            precheck_durable_dispatch(
                &database,
                &token,
                &run_id,
                &other_attempt,
                "openai-compatible",
                "test-model",
            )
            .expect_err("attempt from other run")
            .code,
            "model_attempt_not_in_flight"
        );

        database
            .with_connection(|connection| {
                connection.execute(
                    "UPDATE agent_runs SET lease_expires_at = ?1 WHERE id = ?2",
                    params![now_millis() - 1, run_id],
                )?;
                Ok(())
            })
            .expect("expire lease");
        assert_eq!(
            precheck_durable_dispatch(
                &database,
                &token,
                &run_id,
                &attempt_id,
                "openai-compatible",
                "test-model",
            )
            .expect_err("expired lease")
            .code,
            "lease_expired"
        );
        assert_eq!(dispatch_event_count(&database, &attempt_id), 0);
    }

    #[test]
    fn dispatch_authorization_rejects_cancelled_terminal_and_manifest_mismatch() {
        let database = Database::open_in_memory().expect("database");
        let fixture = make_dispatch_fixture(&database);
        let (token, run_id, attempt_id) = start_dispatch_attempt(&database, &fixture.chat_id);
        let request = request_with_content("hello");
        let report = crate::context_budget::measure_request_envelope(&request, Some(60_000))
            .expect("report");
        let report_json = serde_json::to_string(&report).expect("report json");
        let envelope_hash = crate::context_budget::envelope_hash(&request).expect("hash");

        database
            .with_connection(|connection| {
                connection.execute(
                    "UPDATE agent_runs SET cancel_requested_at = ?1 WHERE id = ?2",
                    params![now_millis(), run_id],
                )?;
                Ok(())
            })
            .expect("cancel fixture");
        assert_eq!(
            precheck_durable_dispatch(
                &database,
                &token,
                &run_id,
                &attempt_id,
                "openai-compatible",
                "test-model",
            )
            .expect_err("cancelled run")
            .code,
            "run_cancelled"
        );
        assert_eq!(
            authorize_durable_dispatch_in_db(
                &database,
                &token,
                &run_id,
                &attempt_id,
                &report_json,
                &envelope_hash,
                "openai-compatible",
                "test-model",
            )
            .expect_err("authorize cancelled run")
            .code,
            "run_cancelled"
        );

        database
            .with_connection(|connection| {
                connection.execute(
                    "UPDATE agent_runs SET cancel_requested_at = NULL, status = 'completed' WHERE id = ?1",
                    params![run_id],
                )?;
                Ok(())
            })
            .expect("terminal fixture");
        assert_eq!(
            precheck_durable_dispatch(
                &database,
                &token,
                &run_id,
                &attempt_id,
                "openai-compatible",
                "test-model",
            )
            .expect_err("terminal run")
            .code,
            "invalid_durable_state"
        );
        assert_eq!(
            authorize_durable_dispatch_in_db(
                &database,
                &token,
                &run_id,
                &attempt_id,
                &report_json,
                &envelope_hash,
                "openai-compatible",
                "test-model",
            )
            .expect_err("authorize terminal run")
            .code,
            "invalid_durable_state"
        );

        let manifest_fixture = make_dispatch_fixture(&database);
        let (manifest_token, manifest_run, manifest_attempt) =
            start_dispatch_attempt(&database, &manifest_fixture.chat_id);
        let original_version = manifest_token.run_version;
        database
            .with_connection(|connection| {
                connection.execute(
                    "UPDATE agent_runs SET prompt_version = 'stale-prompt' WHERE id = ?1",
                    params![manifest_run],
                )?;
                Ok(())
            })
            .expect("stale manifest fixture");
        assert_eq!(
            precheck_durable_dispatch(
                &database,
                &manifest_token,
                &manifest_run,
                &manifest_attempt,
                "openai-compatible",
                "test-model",
            )
            .expect_err("manifest precheck")
            .code,
            "run_incompatible"
        );
        assert_eq!(
            authorize_durable_dispatch_in_db(
                &database,
                &manifest_token,
                &manifest_run,
                &manifest_attempt,
                &report_json,
                &envelope_hash,
                "openai-compatible",
                "test-model",
            )
            .expect_err("manifest authorize")
            .code,
            "run_incompatible"
        );
        let preserved = database
            .with_connection(|connection| {
                let row: (String, i64, Option<String>) = connection.query_row(
                    "SELECT status, run_version, context_snapshot FROM agent_runs WHERE id = ?1",
                    params![manifest_run],
                    |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?)),
                )?;
                Ok(row)
            })
            .expect("preserved run");
        assert_eq!(preserved.0, "executing_model");
        assert_eq!(preserved.1, original_version);
        assert_eq!(preserved.2.as_deref(), Some("project snapshot"));
        assert_eq!(dispatch_event_count(&database, &manifest_attempt), 0);
    }

    #[test]
    fn manifest_compatibility_blocks_allocate_and_resume_without_mutation() {
        let database = Database::open_in_memory().expect("database");
        let fixture = make_dispatch_fixture(&database);
        let limits = DurableLoopLimits {
            max_steps: 6,
            max_context_chars: 60_000,
            max_tool_calls: 8,
            tool_timeout_ms: 30_000,
            max_duplicate_tool_calls: 1,
            require_plan: false,
        };
        let run = create_durable_run(
            &database,
            CreateDurableAgentRunInput {
                chat_id: fixture.chat_id.clone(),
                goal: "Inspect the project and finish".to_string(),
                mode: "agent".to_string(),
                provider: "openai-compatible".to_string(),
                model_id: "test-model".to_string(),
                model_settings: json!({"maxTokens": 1024}),
                loop_limits: serde_json::to_value(limits).expect("limits json"),
                context_snapshot: Some("legacy snapshot".to_string()),
                initial_workspace_fingerprint: None,
            },
        )
        .expect("run");
        let lease = acquire_lease(&database, &run.id, Some(0)).expect("lease");
        database
            .with_connection(|connection| {
                connection.execute(
                    "UPDATE agent_runs SET prompt_version = 'stale-prompt' WHERE id = ?1",
                    params![run.id],
                )?;
                Ok(())
            })
            .expect("stale prompt");
        let error =
            allocate_model_request_in_db(&database, &lease, None).expect_err("allocation blocked");
        assert_eq!(error.code, "run_incompatible");
        let state = database
            .with_connection(|connection| {
                let row: (String, i64, Option<String>, Option<String>) = connection.query_row(
                    "SELECT status, run_version, prompt_version, context_snapshot FROM agent_runs WHERE id = ?1",
                    params![run.id],
                    |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?, row.get(3)?)),
                )?;
                let attempts: i64 = connection.query_row(
                    "SELECT COUNT(*) FROM agent_model_requests WHERE run_id = ?1",
                    params![run.id],
                    |row| row.get(0),
                )?;
                Ok((row, attempts))
            })
            .expect("preserved allocation state");
        assert_eq!(state.0.0, "created");
        assert_eq!(state.0.1, lease.run_version);
        assert_eq!(state.0.2.as_deref(), Some("stale-prompt"));
        assert_eq!(state.0.3.as_deref(), Some("legacy snapshot"));
        assert_eq!(state.1, 0);

        let resume_fixture = make_dispatch_fixture(&database);
        let (resume_token, resume_run, resume_attempt) =
            start_dispatch_attempt(&database, &resume_fixture.chat_id);
        let interrupted = crate::durable_agent::suspend_model_request_in_db(
            &database,
            &resume_token,
            &resume_attempt,
            Some("model_request_failed".to_string()),
            "interrupted".to_string(),
        )
        .expect("suspended");
        database
            .with_connection(|connection| {
                connection.execute(
                    "UPDATE agent_runs SET tool_defs_hash = 'stale-tools' WHERE id = ?1",
                    params![resume_run],
                )?;
                Ok(())
            })
            .expect("stale tools");
        let error = crate::durable_agent::resume_durable_run(
            &database,
            &resume_run,
            interrupted.run_version,
            None,
        )
        .expect_err("resume blocked");
        assert_eq!(error.code, "run_incompatible");
        let state = database
            .with_connection(|connection| {
                let row: (String, i64, Option<String>, Option<String>) = connection.query_row(
                    "SELECT status, run_version, tool_defs_hash, context_snapshot FROM agent_runs WHERE id = ?1",
                    params![resume_run],
                    |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?, row.get(3)?)),
                )?;
                let events: i64 = connection.query_row(
                    "SELECT COUNT(*) FROM agent_state_events
                     WHERE run_id = ?1 AND event_kind = 'run_resumed'",
                    params![resume_run],
                    |row| row.get(0),
                )?;
                Ok((row, events))
            })
            .expect("preserved resume state");
        assert_eq!(state.0.0, "interrupted");
        assert_eq!(state.0.1, interrupted.run_version);
        assert_eq!(state.0.2.as_deref(), Some("stale-tools"));
        assert_eq!(state.0.3.as_deref(), Some("project snapshot"));
        assert_eq!(state.1, 0);
    }
}

mod agent;
mod ai;
mod chat_export;
mod chats;
mod command_policy;
mod command_queue;
mod context_budget;
mod context_snapshot;
mod database_encryption;
mod database_key;
mod db;
mod durable_agent;
mod durable_commands;
mod durable_operations;
mod durable_projection;
mod durable_read_tools;
mod error;
mod files;
mod git;
mod images;
mod interface_language;
mod links;
mod mcp_client;
mod mcp_servers;
mod messages;
mod native_dialog;
mod output_redaction;
mod path_guard;
mod problems;
mod process;
mod projects;
mod recovery;
mod single_instance;
mod skills;
mod staged_changes;
mod startup;
mod updates;
mod verification;
mod web_page;

#[cfg(test)]
mod agent_eval;

use std::path::Path;
use std::sync::Arc;
use std::time::Duration;

pub use db::Database;

use ai::AiRuntime;
use database_key::KeyStore;
use error::CommandResult;
use tauri::Manager;

const DATABASE_FILE: &str = "kloster.db";

/// How long closing the app waits for commands that are still being carried out.
const CLOSING_PATIENCE: Duration = Duration::from_secs(10);

pub struct AppState {
    pub db: Arc<Database>,
    pub ai: Arc<AiRuntime>,
    pub processes: Arc<process::CommandRuntime>,
    pub durable_commands: Arc<durable_commands::DurableCommandRuntime>,
}

impl AppState {
    fn mcp(&self) -> Arc<mcp_client::McpRuntime> {
        Arc::clone(&self.durable_commands.mcp)
    }
}

fn open_state(folder: &Path, keys: &dyn KeyStore) -> CommandResult<AppState> {
    let database = Arc::new(Database::open_protected(&folder.join(DATABASE_FILE), keys)?);
    database.with_connection(agent::interrupt_stale_runs)?;
    durable_agent::recover_durable_runs_at_start(&database)?;
    database.with_connection(process::interrupt_stale_commands)?;
    let staged_retention_cutoff = db::now_millis() - staged_changes::RESOLVED_RETENTION_MS;
    database.with_connection(|connection| {
        staged_changes::prune_resolved(connection, staged_retention_cutoff)
    })?;

    Ok(AppState {
        db: database,
        ai: Arc::new(AiRuntime::new()?),
        processes: Arc::new(process::CommandRuntime::new()),
        durable_commands: Arc::new(durable_commands::DurableCommandRuntime::new()),
    })
}

fn handle_command(invoke: tauri::ipc::Invoke) -> bool {
    let handler: fn(tauri::ipc::Invoke) -> bool = tauri::generate_handler![
        interface_language::set_interface_language,
        links::open_link,
        projects::add_project,
        projects::list_projects,
        projects::mark_project_opened,
        projects::remove_project,
        projects::rename_project,
        chat_export::export_chat,
        files::list_directory,
        files::read_file_preview,
        files::read_project_attachment,
        files::read_project_image,
        files::read_project_rules,
        files::search_project_files,
        files::get_project_info,
        git::get_git_status,
        git::get_git_diff,
        chats::create_chat,
        chats::delete_chat,
        chats::list_chats,
        chats::rename_chat,
        mcp_servers::list_mcp_servers,
        mcp_servers::save_mcp_server,
        mcp_servers::check_mcp_server,
        mcp_servers::set_mcp_server_enabled,
        mcp_servers::remove_mcp_server,
        skills::list_skills,
        skills::get_skill_instructions,
        skills::save_skill,
        skills::import_skills,
        skills::set_skill_enabled,
        skills::remove_skill,
        messages::append_message,
        messages::delete_message,
        messages::list_messages,
        messages::search_messages,
        ai::commands::cancel_stream,
        ai::commands::buy_from_kloster,
        ai::commands::delete_kloster_account,
        ai::commands::get_kloster_account,
        ai::commands::get_kloster_profile,
        ai::commands::get_kloster_offers,
        ai::commands::open_kloster_portal,
        ai::commands::list_ai_providers,
        ai::commands::send_kloster_code,
        ai::commands::sign_in_to_kloster,
        ai::commands::list_kloster_ways,
        ai::commands::sign_in_to_kloster_in_browser,
        ai::commands::list_provider_models,
        ai::commands::remove_provider_credentials,
        ai::commands::save_provider_base_url,
        ai::commands::save_provider_key,
        ai::commands::sign_in_to_openrouter,
        ai::commands::stream_completion,
        ai::commands::stream_durable_completion,
        ai::commands::test_provider,
        context_snapshot::build_project_context_snapshot,
        context_snapshot::refresh_durable_run_context,
        agent::append_agent_step,
        agent::create_agent_run,
        agent::list_agent_runs,
        agent::list_agent_steps,
        agent::update_agent_run,
        durable_agent::create_durable_agent_run,
        durable_agent::get_durable_agent_run,
        durable_agent::acquire_agent_lease,
        durable_agent::renew_agent_lease,
        durable_agent::release_agent_lease,
        durable_agent::allocate_model_request,
        durable_agent::commit_model_response,
        durable_agent::consume_durable_tool_call,
        durable_agent::fail_model_request,
        durable_agent::suspend_agent_model_request,
        durable_agent::cancel_agent_run,
        durable_agent::recover_agent_run,
        durable_agent::list_durable_agent_runs,
        durable_agent::get_durable_run_messages,
        durable_agent::resume_agent_run,
        durable_projection::get_durable_run_timeline,
        durable_projection::list_durable_attention,
        durable_commands::list_durable_commands,
        durable_commands::list_pending_durable_commands,
        durable_commands::get_durable_command,
        durable_commands::approve_durable_command,
        durable_commands::reject_durable_command,
        durable_commands::cancel_durable_command,
        durable_commands::execute_durable_command,
        durable_commands::acknowledge_durable_command_unknown,
        durable_commands::verify_durable_command_unknown,
        durable_operations::list_durable_operations,
        durable_operations::list_pending_durable_operations,
        durable_operations::get_durable_operation,
        durable_operations::approve_durable_operation,
        durable_operations::reject_durable_operation,
        durable_operations::cancel_durable_operation,
        durable_operations::execute_durable_operation,
        durable_operations::undo_durable_operation,
        durable_operations::reconcile_unknown_file_operation,
        staged_changes::stage_file_change,
        staged_changes::list_staged_changes,
        staged_changes::get_staged_change,
        staged_changes::apply_staged_change,
        staged_changes::reject_staged_change,
        process::propose_terminal_command,
        process::approve_terminal_command,
        process::cancel_terminal_command,
        process::reject_terminal_command,
        process::list_terminal_commands,
        process::get_terminal_command,
        recovery::get_history_protection,
        recovery::save_recovery_file,
        problems::record_problem,
        problems::get_problem_report,
        problems::clear_problems,
        updates::get_update_info,
        updates::check_for_update,
        updates::install_update,
    ];
    handler(invoke)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    match single_instance::acquire_application_lock() {
        Ok(single_instance::InstanceLockOutcome::Acquired(lock)) => {
            single_instance::hold_application_lock(lock)
        }
        Ok(single_instance::InstanceLockOutcome::AlreadyRunning) => {
            single_instance::report_already_running();
            return;
        }
        Err(error) => {
            single_instance::report_lock_error(&error);
            std::process::exit(1);
        }
    }

    let commands = Arc::new(
        command_queue::CommandQueue::start().expect("error while starting the command thread"),
    );
    let commands_of_the_window = Arc::clone(&commands);
    let context = tauri::generate_context!();
    let mut builder = tauri::Builder::default().plugin(tauri_plugin_dialog::init());
    if updates::has_update_key(context.config()) {
        builder = builder.plugin(tauri_plugin_updater::Builder::new().build());
    }

    builder
        .manage(updates::UpdateState::default())
        .setup(|app| {
            let folder = app.path().app_data_dir()?;
            problems::watch_for_crashes(folder.clone());
            interface_language::use_saved_language(&folder);
            startup::start(app, &folder);

            Ok(())
        })
        .invoke_handler(move |invoke| {
            commands_of_the_window.handle(invoke, handle_command);
            true
        })
        .build(context)
        .expect("error while running Kloster AI Studio")
        .run(move |app, event| {
            if matches!(event, tauri::RunEvent::Exit) {
                commands.finish(CLOSING_PATIENCE);
                if let Some(state) = app.try_state::<AppState>() {
                    state.mcp().close_all();
                }
            }
        });
}

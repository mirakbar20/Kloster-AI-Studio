mod agent;
mod ai;
mod chats;
mod db;
mod error;
mod files;
mod git;
mod messages;
mod path_guard;
mod process;
mod projects;
mod staged_changes;

use std::sync::Arc;

pub use db::Database;

use ai::AiRuntime;
use tauri::Manager;

pub struct AppState {
    pub db: Arc<Database>,
    pub ai: Arc<AiRuntime>,
    pub processes: Arc<process::CommandRuntime>,
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .setup(|app| {
            let data_dir = app.path().app_data_dir()?;
            let database = Arc::new(Database::open(&data_dir.join("kloster.db"))?);
            database.with_connection(agent::interrupt_stale_runs)?;
            database.with_connection(process::interrupt_stale_commands)?;
            let staged_retention_cutoff = db::now_millis() - staged_changes::RESOLVED_RETENTION_MS;
            database.with_connection(|connection| {
                staged_changes::prune_resolved(connection, staged_retention_cutoff)
            })?;
            let ai = Arc::new(AiRuntime::new()?);
            let processes = Arc::new(process::CommandRuntime::new());
            app.manage(AppState {
                db: database,
                ai,
                processes,
            });

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            projects::add_project,
            projects::list_projects,
            projects::mark_project_opened,
            projects::remove_project,
            projects::rename_project,
            files::list_directory,
            files::read_file_preview,
            files::read_project_attachment,
            files::search_project_files,
            files::get_project_info,
            git::get_git_status,
            git::get_git_diff,
            chats::create_chat,
            chats::delete_chat,
            chats::list_chats,
            chats::rename_chat,
            messages::append_message,
            messages::delete_message,
            messages::list_messages,
            messages::search_messages,
            ai::commands::cancel_stream,
            ai::commands::list_ai_providers,
            ai::commands::list_provider_models,
            ai::commands::remove_provider_credentials,
            ai::commands::save_provider_base_url,
            ai::commands::save_provider_key,
            ai::commands::stream_completion,
            ai::commands::test_provider,
            agent::append_agent_step,
            agent::create_agent_run,
            agent::list_agent_runs,
            agent::list_agent_steps,
            agent::update_agent_run,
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
        ])
        .run(tauri::generate_context!())
        .expect("error while running Kloster AI Studio");
}

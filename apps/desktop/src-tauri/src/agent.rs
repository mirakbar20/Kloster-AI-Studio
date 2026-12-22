use crate::AppState;
use crate::db::{begin_immediate_transaction, now_millis};
use crate::durable_agent::ensure_legacy_agent_run_allowed;
use crate::error::{CommandError, CommandResult};
use rusqlite::{Connection, OptionalExtension, params};
use serde::Serialize;
use uuid::Uuid;

const MAX_GOAL_CHARS: usize = 12_000;
const MAX_SUMMARY_CHARS: usize = 8_000;
const MAX_STEP_TITLE_CHARS: usize = 200;
const MAX_STEP_DETAIL_CHARS: usize = 16_000;

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AgentRun {
    pub id: String,
    pub chat_id: String,
    pub goal: String,
    pub mode: String,
    pub provider: Option<String>,
    pub model_id: Option<String>,
    pub status: String,
    pub summary: Option<String>,
    pub error: Option<String>,
    pub step_count: i64,
    pub created_at: i64,
    pub updated_at: i64,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AgentStep {
    pub id: String,
    pub run_id: String,
    pub step_index: i64,
    pub kind: String,
    pub title: String,
    pub detail: Option<String>,
    pub status: String,
    pub created_at: i64,
}

fn row_to_run(row: &rusqlite::Row<'_>) -> rusqlite::Result<AgentRun> {
    Ok(AgentRun {
        id: row.get(0)?,
        chat_id: row.get(1)?,
        goal: row.get(2)?,
        mode: row.get(3)?,
        provider: row.get(4)?,
        model_id: row.get(5)?,
        status: row.get(6)?,
        summary: row.get(7)?,
        error: row.get(8)?,
        step_count: row.get(9)?,
        created_at: row.get(10)?,
        updated_at: row.get(11)?,
    })
}

fn row_to_step(row: &rusqlite::Row<'_>) -> rusqlite::Result<AgentStep> {
    Ok(AgentStep {
        id: row.get(0)?,
        run_id: row.get(1)?,
        step_index: row.get(2)?,
        kind: row.get(3)?,
        title: row.get(4)?,
        detail: row.get(5)?,
        status: row.get(6)?,
        created_at: row.get(7)?,
    })
}

fn validate_run_fields(
    goal: &str,
    mode: &str,
    provider: Option<&str>,
    model_id: Option<&str>,
) -> CommandResult<()> {
    let goal = goal.trim();

    if goal.is_empty() || goal.chars().count() > MAX_GOAL_CHARS {
        return Err(CommandError::new(
            "invalid_agent_run",
            "Agent goals must be between 1 and 12000 characters.",
        ));
    }

    if !matches!(mode, "ask" | "edit" | "agent") {
        return Err(CommandError::new(
            "invalid_agent_run",
            "Agent mode is not supported.",
        ));
    }

    if provider.is_some_and(|value| value.chars().count() > 100)
        || model_id.is_some_and(|value| value.chars().count() > 200)
    {
        return Err(CommandError::new(
            "invalid_agent_run",
            "Agent run metadata exceeds the limit.",
        ));
    }

    Ok(())
}

fn validate_step(kind: &str, title: &str, detail: Option<&str>, status: &str) -> CommandResult<()> {
    if !matches!(kind, "plan" | "tool" | "finish" | "error") {
        return Err(CommandError::new(
            "invalid_agent_step",
            "Agent step kind is not supported.",
        ));
    }

    if !matches!(status, "info" | "ok" | "error") {
        return Err(CommandError::new(
            "invalid_agent_step",
            "Agent step status is not supported.",
        ));
    }

    if title.trim().is_empty() || title.chars().count() > MAX_STEP_TITLE_CHARS {
        return Err(CommandError::new(
            "invalid_agent_step",
            "Agent step titles must be between 1 and 200 characters.",
        ));
    }

    if detail.is_some_and(|value| value.chars().count() > MAX_STEP_DETAIL_CHARS) {
        return Err(CommandError::new(
            "invalid_agent_step",
            "Agent step detail exceeds the limit.",
        ));
    }

    Ok(())
}

pub fn interrupt_stale_runs(connection: &Connection) -> CommandResult<()> {
    connection.execute(
        "UPDATE agent_runs
         SET status = 'error', error = 'Interrupted by app restart', updated_at = ?1
         WHERE status = 'running' AND workflow_kind = 'legacy'",
        params![now_millis()],
    )?;

    Ok(())
}

pub fn create_run(
    connection: &Connection,
    chat_id: &str,
    goal: &str,
    mode: &str,
    provider: Option<&str>,
    model_id: Option<&str>,
) -> CommandResult<AgentRun> {
    validate_run_fields(goal, mode, provider, model_id)?;
    let transaction = begin_immediate_transaction(connection)?;

    let exists: Option<i64> = transaction
        .query_row(
            "SELECT 1 FROM chats c JOIN projects p ON p.id = c.project_id
             WHERE c.id = ?1 AND c.archived_at IS NULL AND p.archived_at IS NULL",
            params![chat_id],
            |row| row.get(0),
        )
        .optional()?;

    if exists.is_none() {
        return Err(CommandError::new(
            "chat_not_found",
            "The chat no longer exists.",
        ));
    }

    let id = Uuid::new_v4().to_string();
    let now = now_millis();

    transaction.execute(
        "INSERT INTO agent_runs (
            id, chat_id, goal, mode, provider, model_id, status, summary, error,
            step_count, created_at, updated_at, workflow_kind
         ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, 'running', NULL, NULL, 0, ?7, ?7, 'legacy')",
        params![id, chat_id, goal.trim(), mode, provider, model_id, now],
    )?;

    let run = find_run(&transaction, &id)?;
    transaction.commit()?;

    Ok(run)
}

pub fn find_run(connection: &Connection, id: &str) -> CommandResult<AgentRun> {
    connection
        .query_row(
            "SELECT r.id, r.chat_id, r.goal, r.mode, r.provider, r.model_id, r.status, r.summary,
                    r.error, r.step_count, r.created_at, r.updated_at
             FROM agent_runs r
             JOIN chats c ON c.id = r.chat_id
             JOIN projects p ON p.id = c.project_id
             WHERE r.id = ?1 AND c.archived_at IS NULL AND p.archived_at IS NULL",
            params![id],
            row_to_run,
        )
        .optional()?
        .ok_or_else(|| CommandError::new("agent_run_not_found", "The agent run no longer exists."))
}

pub fn list_runs(connection: &Connection, chat_id: &str) -> CommandResult<Vec<AgentRun>> {
    let mut statement = connection.prepare(
        "SELECT id, chat_id, goal, mode, provider, model_id, status, summary, error,
                step_count, created_at, updated_at
         FROM agent_runs
         WHERE chat_id = ?1 AND workflow_kind = 'legacy'
           AND EXISTS (
               SELECT 1 FROM chats c JOIN projects p ON p.id = c.project_id
               WHERE c.id = agent_runs.chat_id
                 AND c.archived_at IS NULL AND p.archived_at IS NULL
           )
         ORDER BY created_at DESC
         LIMIT 50",
    )?;
    let runs = statement
        .query_map(params![chat_id], row_to_run)?
        .collect::<Result<Vec<_>, _>>()?;

    Ok(runs)
}

pub fn insert_step(
    connection: &Connection,
    run_id: &str,
    kind: &str,
    title: &str,
    detail: Option<&str>,
    status: &str,
) -> CommandResult<AgentStep> {
    validate_step(kind, title, detail, status)?;
    let transaction = begin_immediate_transaction(connection)?;
    ensure_legacy_agent_run_allowed(&transaction, run_id)?;

    let run = find_run(&transaction, run_id)?;

    if run.status != "running" {
        return Err(CommandError::new(
            "agent_run_finished",
            "The agent run is no longer running.",
        ));
    }

    let next_index: i64 = transaction.query_row(
        "SELECT COALESCE(MAX(step_index), 0) + 1 FROM agent_steps WHERE run_id = ?1",
        params![run_id],
        |row| row.get(0),
    )?;
    let id = Uuid::new_v4().to_string();
    let now = now_millis();

    transaction.execute(
        "INSERT INTO agent_steps (id, run_id, step_index, kind, title, detail, status, created_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
        params![
            id,
            run_id,
            next_index,
            kind,
            title.trim(),
            detail,
            status,
            now
        ],
    )?;
    transaction.execute(
        "UPDATE agent_runs SET step_count = ?1, updated_at = ?2 WHERE id = ?3",
        params![next_index, now, run_id],
    )?;
    let step = find_step(&transaction, &id)?;
    transaction.commit()?;

    Ok(step)
}

fn find_step(connection: &Connection, id: &str) -> CommandResult<AgentStep> {
    connection
        .query_row(
            "SELECT id, run_id, step_index, kind, title, detail, status, created_at
             FROM agent_steps WHERE id = ?1",
            params![id],
            row_to_step,
        )
        .optional()?
        .ok_or_else(|| {
            CommandError::new("agent_step_not_found", "The agent step no longer exists.")
        })
}

pub fn list_steps(connection: &Connection, run_id: &str) -> CommandResult<Vec<AgentStep>> {
    let mut statement = connection.prepare(
        "SELECT s.id, s.run_id, s.step_index, s.kind, s.title, s.detail, s.status, s.created_at
         FROM agent_steps s
         JOIN agent_runs r ON r.id = s.run_id
         JOIN chats c ON c.id = r.chat_id
         JOIN projects p ON p.id = c.project_id
         WHERE s.run_id = ?1 AND c.archived_at IS NULL AND p.archived_at IS NULL
         ORDER BY s.step_index ASC",
    )?;
    let steps = statement
        .query_map(params![run_id], row_to_step)?
        .collect::<Result<Vec<_>, _>>()?;

    Ok(steps)
}

pub fn update_run(
    connection: &Connection,
    id: &str,
    status: &str,
    summary: Option<&str>,
    error: Option<&str>,
) -> CommandResult<AgentRun> {
    let transaction = begin_immediate_transaction(connection)?;
    ensure_legacy_agent_run_allowed(&transaction, id)?;
    find_run(&transaction, id)?;
    if !matches!(status, "running" | "completed" | "cancelled" | "error") {
        return Err(CommandError::new(
            "invalid_agent_run",
            "Agent run status is not supported.",
        ));
    }

    if summary.is_some_and(|value| value.chars().count() > MAX_SUMMARY_CHARS)
        || error.is_some_and(|value| value.chars().count() > MAX_SUMMARY_CHARS)
    {
        return Err(CommandError::new(
            "invalid_agent_run",
            "Agent run summary or error exceeds the limit.",
        ));
    }

    let updated = transaction.execute(
        "UPDATE agent_runs
         SET status = ?1, summary = ?2, error = ?3, updated_at = ?4
         WHERE id = ?5 AND workflow_kind = 'legacy'",
        params![status, summary, error, now_millis(), id],
    )?;

    if updated == 0 {
        return Err(CommandError::new(
            "agent_run_not_found",
            "The agent run no longer exists.",
        ));
    }

    let run = find_run(&transaction, id)?;
    transaction.commit()?;

    Ok(run)
}

#[tauri::command]
pub fn create_agent_run(
    state: tauri::State<'_, AppState>,
    chat_id: String,
    goal: String,
    mode: String,
    provider: Option<String>,
    model_id: Option<String>,
) -> CommandResult<AgentRun> {
    state.db.with_connection(|connection| {
        create_run(
            connection,
            &chat_id,
            &goal,
            &mode,
            provider.as_deref(),
            model_id.as_deref(),
        )
    })
}

#[tauri::command]
pub fn append_agent_step(
    state: tauri::State<'_, AppState>,
    run_id: String,
    kind: String,
    title: String,
    detail: Option<String>,
    status: String,
) -> CommandResult<AgentStep> {
    state.db.with_connection(|connection| {
        insert_step(
            connection,
            &run_id,
            &kind,
            &title,
            detail.as_deref(),
            &status,
        )
    })
}

#[tauri::command]
pub fn update_agent_run(
    state: tauri::State<'_, AppState>,
    id: String,
    status: String,
    summary: Option<String>,
    error: Option<String>,
) -> CommandResult<AgentRun> {
    state.db.with_connection(|connection| {
        update_run(
            connection,
            &id,
            &status,
            summary.as_deref(),
            error.as_deref(),
        )
    })
}

#[tauri::command]
pub fn list_agent_runs(
    state: tauri::State<'_, AppState>,
    chat_id: String,
) -> CommandResult<Vec<AgentRun>> {
    state
        .db
        .with_connection(|connection| list_runs(connection, &chat_id))
}

#[tauri::command]
pub fn list_agent_steps(
    state: tauri::State<'_, AppState>,
    run_id: String,
) -> CommandResult<Vec<AgentStep>> {
    state
        .db
        .with_connection(|connection| list_steps(connection, &run_id))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::chats::{create_chat_shell, remove_chat};
    use crate::db::Database;
    use crate::projects::create_project;
    use std::path::Path;

    fn create_chat(connection: &Connection) -> String {
        let project_id = create_project(
            connection,
            "Agent demo",
            Path::new("/tmp/agent-demo").to_string_lossy().as_ref(),
        )
        .expect("project")
        .id;

        create_chat_shell(connection, &project_id, None)
            .expect("chat")
            .id
    }

    #[test]
    fn creates_runs_steps_and_finishes() {
        let database = Database::open_in_memory().expect("database");

        database
            .with_connection(|connection| {
                let chat_id = create_chat(connection);
                let run = create_run(
                    connection,
                    &chat_id,
                    "Inspect the auth flow",
                    "agent",
                    Some("openai"),
                    Some("model-1"),
                )?;

                assert_eq!(run.status, "running");
                assert_eq!(run.step_count, 0);

                let plan = insert_step(
                    connection,
                    &run.id,
                    "plan",
                    "Plan created",
                    Some("Read the auth module"),
                    "ok",
                )?;
                assert_eq!(plan.step_index, 1);

                let tool = insert_step(
                    connection,
                    &run.id,
                    "tool",
                    "read_file",
                    Some("src/auth.ts"),
                    "ok",
                )?;
                assert_eq!(tool.step_index, 2);

                let runs = list_runs(connection, &chat_id)?;
                assert_eq!(runs[0].step_count, 2);

                let finished = update_run(
                    connection,
                    &run.id,
                    "completed",
                    Some("Auth flow explained."),
                    None,
                )?;
                assert_eq!(finished.status, "completed");
                assert_eq!(finished.summary.as_deref(), Some("Auth flow explained."));

                let step_after = insert_step(connection, &run.id, "tool", "late step", None, "ok")
                    .expect_err("finished run");
                assert_eq!(step_after.code, "agent_run_finished");

                Ok(())
            })
            .expect("agent repository");
    }

    #[test]
    fn interrupts_stale_running_runs() {
        let database = Database::open_in_memory().expect("database");

        database
            .with_connection(|connection| {
                let chat_id = create_chat(connection);
                let run = create_run(connection, &chat_id, "Goal", "agent", None, None)?;
                assert_eq!(run.status, "running");

                interrupt_stale_runs(connection)?;
                let interrupted = find_run(connection, &run.id)?;
                assert_eq!(interrupted.status, "error");
                assert!(
                    interrupted
                        .error
                        .as_deref()
                        .is_some_and(|error| error.contains("restart"))
                );

                Ok(())
            })
            .expect("agent repository");
    }

    #[test]
    fn lists_steps_in_order_and_cascades() {
        let database = Database::open_in_memory().expect("database");

        database
            .with_connection(|connection| {
                let chat_id = create_chat(connection);
                let run = create_run(connection, &chat_id, "Goal", "agent", None, None)?;

                insert_step(connection, &run.id, "plan", "Plan", None, "ok")?;
                insert_step(connection, &run.id, "tool", "Tool", None, "ok")?;

                let steps = list_steps(connection, &run.id)?;
                assert_eq!(steps.len(), 2);
                assert_eq!(steps[0].step_index, 1);
                assert_eq!(steps[1].step_index, 2);

                remove_chat(connection, &chat_id)?;
                assert!(list_runs(connection, &chat_id)?.is_empty());
                assert!(list_steps(connection, &run.id)?.is_empty());
                assert_eq!(
                    find_run(connection, &run.id)
                        .expect_err("archived run")
                        .code,
                    "agent_run_not_found"
                );
                assert_eq!(
                    update_run(connection, &run.id, "running", None, None)
                        .expect_err("archived run update")
                        .code,
                    "agent_run_not_found"
                );
                let archived_steps: i64 = connection.query_row(
                    "SELECT COUNT(*) FROM agent_steps WHERE run_id = ?1",
                    params![run.id],
                    |row| row.get(0),
                )?;
                assert_eq!(archived_steps, 2);
                let archived_at: Option<i64> = connection.query_row(
                    "SELECT archived_at FROM chats WHERE id = ?1",
                    params![chat_id],
                    |row| row.get(0),
                )?;
                assert!(archived_at.is_some());

                Ok(())
            })
            .expect("agent repository");
    }

    #[test]
    fn validates_agent_runs_and_steps() {
        let database = Database::open_in_memory().expect("database");

        database
            .with_connection(|connection| {
                let chat_id = create_chat(connection);

                let empty = create_run(connection, &chat_id, " ", "agent", None, None)
                    .expect_err("empty goal");
                assert_eq!(empty.code, "invalid_agent_run");

                let bad_mode = create_run(connection, &chat_id, "goal", "turbo", None, None)
                    .expect_err("mode");
                assert_eq!(bad_mode.code, "invalid_agent_run");

                let missing = create_run(connection, "missing", "goal", "agent", None, None)
                    .expect_err("chat");
                assert_eq!(missing.code, "chat_not_found");

                let run = create_run(connection, &chat_id, "goal", "agent", None, None)?;
                let bad_step = insert_step(connection, &run.id, "dance", "Title", None, "ok")
                    .expect_err("kind");
                assert_eq!(bad_step.code, "invalid_agent_step");

                Ok(())
            })
            .expect("agent repository");
    }
}

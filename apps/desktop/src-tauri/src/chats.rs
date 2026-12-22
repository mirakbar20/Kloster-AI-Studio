use crate::AppState;
use crate::db::{begin_immediate_transaction, now_millis};
use crate::durable_agent::freeze_runs_for_archived_chat;
use crate::error::{CommandError, CommandResult};
use rusqlite::{Connection, OptionalExtension, params};
use serde::Serialize;
use uuid::Uuid;

const TITLE_LIMIT: usize = 120;
pub(crate) const DEFAULT_TITLE: &str = "New chat";

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ChatShell {
    pub id: String,
    pub project_id: String,
    pub title: String,
    pub created_at: i64,
    pub updated_at: i64,
}

fn row_to_chat(row: &rusqlite::Row<'_>) -> rusqlite::Result<ChatShell> {
    Ok(ChatShell {
        id: row.get(0)?,
        project_id: row.get(1)?,
        title: row.get(2)?,
        created_at: row.get(3)?,
        updated_at: row.get(4)?,
    })
}

fn validate_title(raw: Option<&str>) -> CommandResult<String> {
    let trimmed = raw.unwrap_or(DEFAULT_TITLE).trim();

    if trimmed.is_empty() {
        return Ok(DEFAULT_TITLE.to_string());
    }

    if trimmed.chars().count() > TITLE_LIMIT {
        return Err(CommandError::new(
            "invalid_chat_title",
            format!("Chat titles must be {TITLE_LIMIT} characters or fewer."),
        ));
    }

    Ok(trimmed.to_string())
}

fn project_exists(connection: &Connection, project_id: &str) -> CommandResult<()> {
    let exists: Option<i64> = connection
        .query_row(
            "SELECT 1 FROM projects WHERE id = ?1 AND archived_at IS NULL",
            params![project_id],
            |row| row.get(0),
        )
        .optional()?;

    if exists.is_none() {
        return Err(CommandError::new(
            "project_not_found",
            "Open a project before starting a chat.",
        ));
    }

    Ok(())
}

pub fn list_chats_for_project(
    connection: &Connection,
    project_id: &str,
) -> CommandResult<Vec<ChatShell>> {
    let mut statement = connection.prepare(
        "SELECT c.id, c.project_id, c.title, c.created_at, c.updated_at
         FROM chats c
         JOIN projects p ON p.id = c.project_id
         WHERE c.project_id = ?1 AND c.archived_at IS NULL AND p.archived_at IS NULL
         ORDER BY c.updated_at DESC, c.created_at DESC, c.title COLLATE NOCASE",
    )?;
    let chats = statement
        .query_map(params![project_id], row_to_chat)?
        .collect::<Result<Vec<_>, _>>()?;

    Ok(chats)
}

pub fn create_chat_shell(
    connection: &Connection,
    project_id: &str,
    title: Option<&str>,
) -> CommandResult<ChatShell> {
    project_exists(connection, project_id)?;

    let title = validate_title(title)?;
    let id = Uuid::new_v4().to_string();
    let now = now_millis();

    connection.execute(
        "INSERT INTO chats (id, project_id, title, created_at, updated_at)
         VALUES (?1, ?2, ?3, ?4, ?4)",
        params![id, project_id, title, now],
    )?;

    find_chat(connection, &id)
}

pub fn find_chat(connection: &Connection, id: &str) -> CommandResult<ChatShell> {
    connection
        .query_row(
            "SELECT c.id, c.project_id, c.title, c.created_at, c.updated_at
             FROM chats c JOIN projects p ON p.id = c.project_id
             WHERE c.id = ?1 AND c.archived_at IS NULL AND p.archived_at IS NULL",
            params![id],
            row_to_chat,
        )
        .optional()?
        .ok_or_else(|| CommandError::new("chat_not_found", "The chat no longer exists."))
}

pub fn update_chat_title(
    connection: &Connection,
    id: &str,
    title: &str,
) -> CommandResult<ChatShell> {
    if title.trim().is_empty() {
        return Err(CommandError::new(
            "invalid_chat_title",
            "Chat titles cannot be empty.",
        ));
    }

    let title = validate_title(Some(title))?;
    let updated = connection.execute(
        "UPDATE chats SET title = ?1, updated_at = ?2
         WHERE id = ?3 AND archived_at IS NULL",
        params![title, now_millis(), id],
    )?;

    if updated == 0 {
        return Err(CommandError::new(
            "chat_not_found",
            "The chat no longer exists.",
        ));
    }

    find_chat(connection, id)
}

pub fn remove_chat(connection: &Connection, id: &str) -> CommandResult<()> {
    let transaction = begin_immediate_transaction(connection)?;
    let archived_at: Option<Option<i64>> = transaction
        .query_row(
            "SELECT archived_at FROM chats WHERE id = ?1",
            params![id],
            |row| row.get(0),
        )
        .optional()?;
    let Some(archived_at) = archived_at else {
        return Err(CommandError::new(
            "chat_not_found",
            "The chat no longer exists.",
        ));
    };
    if archived_at.is_some() {
        transaction.commit()?;
        return Ok(());
    }

    let has_runs: Option<i64> = transaction
        .query_row(
            "SELECT 1 FROM agent_runs WHERE chat_id = ?1 LIMIT 1",
            params![id],
            |row| row.get(0),
        )
        .optional()?;

    if has_runs.is_none() {
        let removed = transaction.execute(
            "DELETE FROM chats WHERE id = ?1 AND archived_at IS NULL",
            params![id],
        )?;
        if removed == 0 {
            return Err(CommandError::new(
                "chat_not_found",
                "The chat no longer exists.",
            ));
        }
        transaction.commit()?;
        return Ok(());
    }

    let now = now_millis();
    transaction.execute(
        "UPDATE chats SET archived_at = ?1, updated_at = ?1
         WHERE id = ?2 AND archived_at IS NULL",
        params![now, id],
    )?;
    freeze_runs_for_archived_chat(&transaction, id, "chat_archived", now)?;
    transaction.execute(
        "UPDATE agent_runs
         SET cancel_requested_at = COALESCE(cancel_requested_at, ?1), updated_at = ?1
         WHERE chat_id = ?2 AND workflow_kind = 'legacy' AND status = 'running'",
        params![now, id],
    )?;
    transaction.commit()?;

    Ok(())
}

#[tauri::command]
pub fn list_chats(
    state: tauri::State<'_, AppState>,
    project_id: String,
) -> CommandResult<Vec<ChatShell>> {
    state
        .db
        .with_connection(|connection| list_chats_for_project(connection, &project_id))
}

#[tauri::command]
pub fn create_chat(
    state: tauri::State<'_, AppState>,
    project_id: String,
    title: Option<String>,
) -> CommandResult<ChatShell> {
    state
        .db
        .with_connection(|connection| create_chat_shell(connection, &project_id, title.as_deref()))
}

#[tauri::command]
pub fn rename_chat(
    state: tauri::State<'_, AppState>,
    id: String,
    title: String,
) -> CommandResult<ChatShell> {
    state
        .db
        .with_connection(|connection| update_chat_title(connection, &id, &title))
}

#[tauri::command]
pub fn delete_chat(state: tauri::State<'_, AppState>, id: String) -> CommandResult<()> {
    state
        .db
        .with_connection(|connection| remove_chat(connection, &id))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::Database;
    use crate::projects::create_project;
    use std::path::Path;

    fn create_project_row(connection: &Connection) -> String {
        create_project(
            connection,
            "Demo",
            Path::new("/tmp/demo").to_string_lossy().as_ref(),
        )
        .expect("project")
        .id
    }

    #[test]
    fn creates_lists_and_deletes_chat_shells() {
        let database = Database::open_in_memory().expect("database");

        database
            .with_connection(|connection| {
                let project_id = create_project_row(connection);
                let chat = create_chat_shell(connection, &project_id, None)?;
                assert_eq!(chat.title, DEFAULT_TITLE);
                assert_eq!(chat.project_id, project_id);

                let chats = list_chats_for_project(connection, &project_id)?;
                assert_eq!(chats.len(), 1);
                assert_eq!(chats[0].id, chat.id);

                remove_chat(connection, &chat.id)?;
                assert!(list_chats_for_project(connection, &project_id)?.is_empty());

                Ok(())
            })
            .expect("chat repository");
    }

    #[test]
    fn renames_chat_shells() {
        let database = Database::open_in_memory().expect("database");

        database
            .with_connection(|connection| {
                let project_id = create_project_row(connection);
                let chat = create_chat_shell(connection, &project_id, None)?;
                let renamed = update_chat_title(connection, &chat.id, "  Renamed chat  ")?;

                assert_eq!(renamed.title, "Renamed chat");

                let empty = update_chat_title(connection, &chat.id, "   ").expect_err("empty");
                assert_eq!(empty.code, "invalid_chat_title");

                Ok(())
            })
            .expect("chat repository");
    }

    #[test]
    fn trims_titles_and_rejects_unknown_projects() {
        let database = Database::open_in_memory().expect("database");

        database
            .with_connection(|connection| {
                let project_id = create_project_row(connection);
                let chat = create_chat_shell(connection, &project_id, Some("  Fix login  "))?;
                assert_eq!(chat.title, "Fix login");

                let blank = create_chat_shell(connection, &project_id, Some("   "))?;
                assert_eq!(blank.title, DEFAULT_TITLE);

                let missing =
                    create_chat_shell(connection, "missing-project", None).expect_err("missing");
                assert_eq!(missing.code, "project_not_found");

                let too_long = "x".repeat(TITLE_LIMIT + 1);
                let invalid =
                    create_chat_shell(connection, &project_id, Some(&too_long)).expect_err("long");
                assert_eq!(invalid.code, "invalid_chat_title");

                Ok(())
            })
            .expect("chat repository");
    }

    #[test]
    fn deleting_a_chat_cascades_to_messages() {
        let database = Database::open_in_memory().expect("database");

        database
            .with_connection(|connection| {
                let project_id = create_project_row(connection);
                let chat = create_chat_shell(connection, &project_id, None)?;

                connection.execute(
                    "INSERT INTO messages (id, chat_id, role, content, created_at)
                     VALUES ('message-1', ?1, 'user', 'hello', 1)",
                    params![chat.id],
                )?;

                remove_chat(connection, &chat.id)?;

                let messages: i64 =
                    connection.query_row("SELECT COUNT(*) FROM messages", [], |row| row.get(0))?;
                assert_eq!(messages, 0);

                Ok(())
            })
            .expect("chat repository");
    }
}

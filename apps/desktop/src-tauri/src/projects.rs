use crate::AppState;
use crate::db::{begin_immediate_transaction, now_millis};
use crate::durable_agent::freeze_runs_for_archived_chat;
use crate::error::{CommandError, CommandResult};
use crate::native_dialog::pick_project_folder;
use crate::path_guard::canonicalize_grant_root;
use rusqlite::{Connection, ErrorCode, OptionalExtension, params};
use serde::Serialize;
use std::path::Path;
use uuid::Uuid;

const NAME_LIMIT: usize = 120;

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Project {
    pub id: String,
    pub name: String,
    pub root_path: String,
    pub created_at: i64,
    pub updated_at: i64,
    pub last_opened_at: Option<i64>,
}

fn row_to_project(row: &rusqlite::Row<'_>) -> rusqlite::Result<Project> {
    Ok(Project {
        id: row.get(0)?,
        name: row.get(1)?,
        root_path: row.get(2)?,
        created_at: row.get(3)?,
        updated_at: row.get(4)?,
        last_opened_at: row.get(5)?,
    })
}

fn validate_name(raw: &str) -> CommandResult<String> {
    let trimmed = raw.trim();

    if trimmed.is_empty() {
        return Err(CommandError::new(
            "invalid_project_name",
            "Project names cannot be empty.",
        ));
    }

    if trimmed.chars().count() > NAME_LIMIT {
        return Err(CommandError::new(
            "invalid_project_name",
            format!("Project names must be {NAME_LIMIT} characters or fewer."),
        ));
    }

    Ok(trimmed.to_string())
}

pub fn default_project_name(root: &Path) -> String {
    root.file_name()
        .map(|name| name.to_string_lossy().trim().to_string())
        .filter(|name| !name.is_empty())
        .unwrap_or_else(|| root.to_string_lossy().into_owned())
}

pub fn all_projects(connection: &Connection) -> CommandResult<Vec<Project>> {
    let mut statement = connection.prepare(
        "SELECT id, name, root_path, created_at, updated_at, last_opened_at
         FROM projects
         WHERE archived_at IS NULL
         ORDER BY last_opened_at IS NULL, last_opened_at DESC, created_at DESC, name COLLATE NOCASE",
    )?;
    let projects = statement
        .query_map([], row_to_project)?
        .collect::<Result<Vec<_>, _>>()?;

    Ok(projects)
}

pub fn find_project(connection: &Connection, id: &str) -> CommandResult<Project> {
    connection
        .query_row(
            "SELECT id, name, root_path, created_at, updated_at, last_opened_at
             FROM projects WHERE id = ?1 AND archived_at IS NULL",
            params![id],
            row_to_project,
        )
        .optional()?
        .ok_or_else(|| CommandError::new("project_not_found", "The project no longer exists."))
}

pub fn create_project(
    connection: &Connection,
    name: &str,
    root_path: &str,
) -> CommandResult<Project> {
    let name = validate_name(name)?;
    let id = Uuid::new_v4().to_string();
    let now = now_millis();

    match connection.execute(
        "INSERT INTO projects (id, name, root_path, created_at, updated_at, last_opened_at)
         VALUES (?1, ?2, ?3, ?4, ?4, NULL)",
        params![id, name, root_path, now],
    ) {
        Ok(_) => {}
        Err(error) => {
            if let rusqlite::Error::SqliteFailure(code, _) = &error {
                if code.code == ErrorCode::ConstraintViolation {
                    return Err(CommandError::new(
                        "project_exists",
                        "This folder is already registered as a project.",
                    ));
                }
            }

            return Err(error.into());
        }
    }

    find_project(connection, &id)
}

pub fn update_project_name(
    connection: &Connection,
    id: &str,
    name: &str,
) -> CommandResult<Project> {
    let name = validate_name(name)?;
    let updated = connection.execute(
        "UPDATE projects SET name = ?1, updated_at = ?2
         WHERE id = ?3 AND archived_at IS NULL",
        params![name, now_millis(), id],
    )?;

    if updated == 0 {
        return Err(CommandError::new(
            "project_not_found",
            "The project no longer exists.",
        ));
    }

    find_project(connection, id)
}

pub fn delete_project(connection: &Connection, id: &str) -> CommandResult<()> {
    let transaction = begin_immediate_transaction(connection)?;

    let archived_at: Option<Option<i64>> = transaction
        .query_row(
            "SELECT archived_at FROM projects WHERE id = ?1",
            params![id],
            |row| row.get(0),
        )
        .optional()?;
    let Some(archived_at) = archived_at else {
        return Err(CommandError::new(
            "project_not_found",
            "The project no longer exists.",
        ));
    };
    if archived_at.is_some() {
        transaction.commit()?;
        return Ok(());
    }

    let chat_with_runs: Option<String> = transaction
        .query_row(
            "SELECT c.id FROM chats c
             WHERE c.project_id = ?1
               AND EXISTS (SELECT 1 FROM agent_runs r WHERE r.chat_id = c.id)
             LIMIT 1",
            params![id],
            |row| row.get(0),
        )
        .optional()?;

    if chat_with_runs.is_some() {
        let now = now_millis();
        transaction.execute(
            "UPDATE projects SET archived_at = ?1, updated_at = ?1
             WHERE id = ?2 AND archived_at IS NULL",
            params![now, id],
        )?;
        transaction.execute(
            "UPDATE chats SET archived_at = COALESCE(archived_at, ?1), updated_at = ?1
             WHERE project_id = ?2",
            params![now, id],
        )?;

        let chat_ids: Vec<String> = {
            let mut statement =
                transaction.prepare("SELECT id FROM chats WHERE project_id = ?1 ORDER BY id")?;
            let rows = statement.query_map(params![id], |row| row.get::<_, String>(0))?;
            rows.collect::<Result<Vec<_>, _>>()?
        };
        for chat_id in chat_ids {
            freeze_runs_for_archived_chat(&transaction, &chat_id, "project_archived", now)?;
        }
        transaction.execute(
            "UPDATE agent_runs
             SET cancel_requested_at = COALESCE(cancel_requested_at, ?1), updated_at = ?1
             WHERE workflow_kind = 'legacy' AND status = 'running'
               AND chat_id IN (SELECT id FROM chats WHERE project_id = ?2)",
            params![now, id],
        )?;
        transaction.commit()?;
        return Ok(());
    }

    let removed = transaction.execute(
        "DELETE FROM projects WHERE id = ?1 AND archived_at IS NULL",
        params![id],
    )?;
    if removed == 0 {
        return Err(CommandError::new(
            "project_not_found",
            "The project no longer exists.",
        ));
    }
    transaction.commit()?;

    Ok(())
}

pub fn touch_project(connection: &Connection, id: &str) -> CommandResult<Project> {
    let updated = connection.execute(
        "UPDATE projects SET last_opened_at = ?1
         WHERE id = ?2 AND archived_at IS NULL",
        params![now_millis(), id],
    )?;

    if updated == 0 {
        return Err(CommandError::new(
            "project_not_found",
            "The project no longer exists.",
        ));
    }

    find_project(connection, id)
}

pub fn project_root(connection: &Connection, id: &str) -> CommandResult<std::path::PathBuf> {
    let project = find_project(connection, id)?;

    Ok(std::path::PathBuf::from(project.root_path))
}

#[tauri::command]
pub fn list_projects(state: tauri::State<'_, AppState>) -> CommandResult<Vec<Project>> {
    state.db.with_connection(all_projects)
}

/// Grants the folder the user picks in the system dialog. The web view cannot name a path, so it
/// cannot widen its own file access. Returns `None` when the dialog is cancelled.
#[tauri::command]
pub async fn add_project(
    window: tauri::WebviewWindow,
    state: tauri::State<'_, AppState>,
) -> CommandResult<Option<Project>> {
    let Some(folder) = pick_project_folder(&window).await? else {
        return Ok(None);
    };
    let root = canonicalize_grant_root(folder.to_str().ok_or_else(|| {
        CommandError::invalid_path("The folder path contains unsupported characters.")
    })?)?;
    let name = default_project_name(&root);
    let root_path = root.to_string_lossy().into_owned();

    state
        .db
        .with_connection(|connection| create_project(connection, &name, &root_path))
        .map(Some)
}

#[tauri::command]
pub fn rename_project(
    state: tauri::State<'_, AppState>,
    id: String,
    name: String,
) -> CommandResult<Project> {
    state
        .db
        .with_connection(|connection| update_project_name(connection, &id, &name))
}

#[tauri::command]
pub fn remove_project(state: tauri::State<'_, AppState>, id: String) -> CommandResult<()> {
    state
        .db
        .with_connection(|connection| delete_project(connection, &id))
}

#[tauri::command]
pub fn mark_project_opened(
    state: tauri::State<'_, AppState>,
    id: String,
) -> CommandResult<Project> {
    state
        .db
        .with_connection(|connection| touch_project(connection, &id))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::Database;
    use std::fs;
    use tempfile::tempdir;

    fn grant_root(directory: &tempfile::TempDir) -> String {
        canonicalize_grant_root(directory.path().to_str().expect("temp path"))
            .expect("canonical root")
            .to_string_lossy()
            .into_owned()
    }

    #[test]
    fn creates_and_lists_projects() {
        let database = Database::open_in_memory().expect("database");
        let directory = tempdir().expect("temp");
        let root = grant_root(&directory);

        database
            .with_connection(|connection| {
                let project = create_project(connection, "Demo", &root)?;
                assert_eq!(project.name, "Demo");
                assert_eq!(project.root_path, root);
                assert_eq!(project.last_opened_at, None);

                let projects = all_projects(connection)?;
                assert_eq!(projects.len(), 1);
                assert_eq!(projects[0].id, project.id);

                Ok(())
            })
            .expect("project repository");
    }

    #[test]
    fn rejects_duplicate_roots() {
        let database = Database::open_in_memory().expect("database");
        let directory = tempdir().expect("temp");
        let root = grant_root(&directory);

        database
            .with_connection(|connection| {
                create_project(connection, "First", &root)?;
                let error = create_project(connection, "Second", &root).expect_err("duplicate");
                assert_eq!(error.code, "project_exists");

                Ok(())
            })
            .expect("project repository");
    }

    #[test]
    fn renames_and_touches_projects() {
        let database = Database::open_in_memory().expect("database");
        let directory = tempdir().expect("temp");
        let root = grant_root(&directory);

        database
            .with_connection(|connection| {
                let project = create_project(connection, "Original", &root)?;
                let renamed = update_project_name(connection, &project.id, "  Renamed  ")?;
                assert_eq!(renamed.name, "Renamed");

                let touched = touch_project(connection, &project.id)?;
                assert!(touched.last_opened_at.is_some());

                let empty = update_project_name(connection, &project.id, "   ").expect_err("empty");
                assert_eq!(empty.code, "invalid_project_name");

                Ok(())
            })
            .expect("project repository");
    }

    #[test]
    fn removes_registry_rows_without_touching_files() {
        let database = Database::open_in_memory().expect("database");
        let directory = tempdir().expect("temp");
        let file = directory.path().join("keep-me.txt");
        fs::write(&file, "still here").expect("write file");
        let root = grant_root(&directory);

        database
            .with_connection(|connection| {
                let project = create_project(connection, "Demo", &root)?;
                delete_project(connection, &project.id)?;

                assert!(all_projects(connection)?.is_empty());
                assert_eq!(
                    find_project(connection, &project.id).unwrap_err().code,
                    "project_not_found"
                );

                Ok(())
            })
            .expect("project repository");

        assert!(file.exists(), "removing a project must not delete files");
    }

    #[test]
    fn orders_projects_by_last_opened() {
        let database = Database::open_in_memory().expect("database");
        let first_dir = tempdir().expect("first");
        let second_dir = tempdir().expect("second");

        database
            .with_connection(|connection| {
                let first = create_project(connection, "First", &grant_root(&first_dir))?;
                let second = create_project(connection, "Second", &grant_root(&second_dir))?;

                connection.execute(
                    "UPDATE projects SET last_opened_at = 10 WHERE id = ?1",
                    params![first.id],
                )?;
                connection.execute(
                    "UPDATE projects SET last_opened_at = 20 WHERE id = ?1",
                    params![second.id],
                )?;

                let projects = all_projects(connection)?;
                assert_eq!(projects[0].id, second.id);
                assert_eq!(projects[1].id, first.id);

                Ok(())
            })
            .expect("project repository");
    }

    #[test]
    fn persists_projects_and_chats_across_database_reopen() {
        let database_dir = tempdir().expect("database dir");
        let project_dir = tempdir().expect("project dir");
        let database_path = database_dir.path().join("kloster.db");
        let root = grant_root(&project_dir);
        let project_id;
        let chat_id;

        {
            let database = Database::open(&database_path).expect("database");
            let created = database
                .with_connection(|connection| {
                    let project = create_project(connection, "Persisted", &root)?;
                    let chat = crate::chats::create_chat_shell(
                        connection,
                        &project.id,
                        Some("Restored chat"),
                    )?;
                    touch_project(connection, &project.id)?;
                    Ok((project.id, chat.id))
                })
                .expect("persist project");
            project_id = created.0;
            chat_id = created.1;
        }

        let reopened = Database::open(&database_path).expect("reopen database");
        reopened
            .with_connection(|connection| {
                let project = find_project(connection, &project_id)?;
                assert_eq!(project.name, "Persisted");
                assert_eq!(project.root_path, root);
                assert!(project.last_opened_at.is_some());

                let chats = crate::chats::list_chats_for_project(connection, &project_id)?;
                assert_eq!(chats.len(), 1);
                assert_eq!(chats[0].id, chat_id);
                assert_eq!(chats[0].title, "Restored chat");

                Ok(())
            })
            .expect("restart persistence");
    }

    #[test]
    fn deleting_a_project_cascades_to_chat_shells() {
        let database = Database::open_in_memory().expect("database");
        let directory = tempdir().expect("temp");
        let root = grant_root(&directory);

        database
            .with_connection(|connection| {
                let project = create_project(connection, "Demo", &root)?;
                crate::chats::create_chat_shell(connection, &project.id, Some("Shell"))?;
                delete_project(connection, &project.id)?;

                let chats: i64 =
                    connection.query_row("SELECT COUNT(*) FROM chats", [], |row| row.get(0))?;
                assert_eq!(chats, 0);

                Ok(())
            })
            .expect("project repository");
    }
}

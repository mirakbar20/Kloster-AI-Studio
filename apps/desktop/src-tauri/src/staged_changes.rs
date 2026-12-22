use crate::AppState;
use crate::db::{begin_immediate_transaction, now_millis};
use crate::durable_agent::{
    LEGACY_DURABLE_GUARD_CODE, ensure_legacy_agent_run_allowed, ensure_legacy_staged_change_allowed,
};
use crate::durable_operations::resolve_durable_path;
use crate::error::{CommandError, CommandResult};
use crate::files::is_sensitive_relative_path;
use crate::path_guard::canonicalize_grant_root;
use rusqlite::{Connection, OptionalExtension, params};
use serde::Serialize;
use sha2::{Digest, Sha256};
use std::path::{Path, PathBuf};
use uuid::Uuid;

pub(crate) const MAX_CONTENT_BYTES: usize = 1024 * 1024;
pub const RESOLVED_RETENTION_MS: i64 = 30 * 24 * 60 * 60 * 1000;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct StagedChangeSummary {
    pub id: String,
    pub project_id: String,
    pub chat_id: Option<String>,
    pub agent_run_id: Option<String>,
    pub relative_path: String,
    pub change_kind: String,
    pub status: String,
    pub error: Option<String>,
    pub created_at: i64,
    pub updated_at: i64,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct StagedChangeDetail {
    pub summary: StagedChangeSummary,
    pub base_content: Option<String>,
    pub proposed_content: String,
}

struct StoredChange {
    summary: StagedChangeSummary,
    base_hash: Option<String>,
    base_content: Option<String>,
    proposed_content: String,
}

fn row_to_stored(row: &rusqlite::Row<'_>) -> rusqlite::Result<StoredChange> {
    Ok(StoredChange {
        summary: StagedChangeSummary {
            id: row.get(0)?,
            project_id: row.get(1)?,
            chat_id: row.get(2)?,
            agent_run_id: row.get(3)?,
            relative_path: row.get(4)?,
            change_kind: row.get(5)?,
            status: row.get(9)?,
            error: row.get(10)?,
            created_at: row.get(11)?,
            updated_at: row.get(12)?,
        },
        base_hash: row.get(6)?,
        base_content: row.get(7)?,
        proposed_content: row.get(8)?,
    })
}

fn find_change(connection: &Connection, id: &str) -> CommandResult<StoredChange> {
    connection
        .query_row(
            "SELECT s.id, s.project_id, s.chat_id, s.agent_run_id, s.relative_path, s.change_kind,
                    s.base_hash, s.base_content, s.proposed_content, s.status, s.error,
                    s.created_at, s.updated_at
             FROM staged_changes s
             JOIN projects p ON p.id = s.project_id
             LEFT JOIN chats c ON c.id = s.chat_id
             WHERE s.id = ?1
               AND p.archived_at IS NULL
               AND (s.chat_id IS NULL OR (c.id IS NOT NULL AND c.archived_at IS NULL))",
            params![id],
            row_to_stored,
        )
        .optional()?
        .ok_or_else(|| {
            CommandError::new(
                "staged_change_not_found",
                "The proposed change no longer exists.",
            )
        })
}

fn detail(change: StoredChange) -> StagedChangeDetail {
    StagedChangeDetail {
        summary: change.summary,
        base_content: change.base_content,
        proposed_content: change.proposed_content,
    }
}

pub(crate) fn validate_content(content: &str) -> CommandResult<()> {
    if content.len() > MAX_CONTENT_BYTES {
        return Err(CommandError::new(
            "file_too_large",
            "Proposed file content exceeds the 1 MiB limit.",
        ));
    }

    if content.as_bytes().contains(&0) {
        return Err(CommandError::new(
            "binary_file",
            "Binary content cannot be staged.",
        ));
    }

    Ok(())
}

pub(crate) fn hash_content(content: &str) -> String {
    hex::encode(Sha256::digest(content.as_bytes()))
}

pub(crate) fn read_text_file(path: &Path) -> CommandResult<String> {
    let metadata = std::fs::metadata(path)?;

    if !metadata.is_file() {
        return Err(CommandError::new(
            "path_not_file",
            "The path is not a file.",
        ));
    }

    if metadata.len() > MAX_CONTENT_BYTES as u64 {
        return Err(CommandError::new(
            "file_too_large",
            "The file exceeds the 1 MiB edit limit.",
        ));
    }

    let bytes = std::fs::read(path)?;

    if bytes.iter().take(8192).any(|byte| *byte == 0) {
        return Err(CommandError::new(
            "binary_file",
            "Binary files cannot be edited as text.",
        ));
    }

    String::from_utf8(bytes)
        .map_err(|_| CommandError::new("invalid_utf8", "The file is not valid UTF-8 text."))
}

fn existing_file_target(root: &Path, relative_path: &str) -> CommandResult<PathBuf> {
    resolve_durable_path(root, relative_path, false)
}

fn new_file_target(root: &Path, relative_path: &str) -> CommandResult<PathBuf> {
    let target = resolve_durable_path(root, relative_path, true)?;

    if target.exists() {
        return Err(CommandError::new(
            "file_exists",
            "The file already exists; stage an edit instead.",
        ));
    }

    Ok(target)
}

pub(crate) fn write_atomic(
    target: &Path,
    content: &str,
    preserve_from: Option<&Path>,
) -> CommandResult<()> {
    let parent = target
        .parent()
        .ok_or_else(|| CommandError::invalid_path("The target path has no parent folder."))?;
    let temporary = parent.join(format!(".kloster-tmp-{}", Uuid::new_v4()));
    std::fs::write(&temporary, content.as_bytes())?;

    if let Some(source) = preserve_from {
        if let Ok(metadata) = std::fs::metadata(source) {
            let _ = std::fs::set_permissions(&temporary, metadata.permissions());
        }
    }

    // `rename` replaces an existing file on every supported platform. On failure the original stays
    // untouched and only the temporary copy is removed.
    std::fs::rename(&temporary, target).map_err(|error| {
        let _ = std::fs::remove_file(&temporary);
        error.into()
    })
}

fn validate_association(
    connection: &Connection,
    project_id: &str,
    chat_id: Option<&str>,
    agent_run_id: Option<&str>,
) -> CommandResult<()> {
    if let Some(chat_id) = chat_id {
        let owner: Option<String> = connection
            .query_row(
                "SELECT c.project_id FROM chats c JOIN projects p ON p.id = c.project_id
                 WHERE c.id = ?1 AND c.archived_at IS NULL AND p.archived_at IS NULL",
                params![chat_id],
                |row| row.get(0),
            )
            .optional()?;

        if owner.as_deref() != Some(project_id) {
            return Err(CommandError::new(
                "chat_not_found",
                "The chat does not belong to this project.",
            ));
        }
    }

    if let Some(run_id) = agent_run_id {
        let owner: Option<(String, String)> = connection
            .query_row(
                "SELECT c.project_id, r.workflow_kind
                 FROM agent_runs r JOIN chats c ON c.id = r.chat_id
                 JOIN projects p ON p.id = c.project_id
                 WHERE r.id = ?1 AND c.archived_at IS NULL AND p.archived_at IS NULL",
                params![run_id],
                |row| Ok((row.get(0)?, row.get(1)?)),
            )
            .optional()?;

        if owner.as_ref().map(|(project, _)| project.as_str()) != Some(project_id) {
            return Err(CommandError::new(
                "agent_run_not_found",
                "The agent run does not belong to this project.",
            ));
        }

        if owner.is_some_and(|(_, kind)| kind == "durable") {
            return Err(CommandError::new(
                LEGACY_DURABLE_GUARD_CODE,
                "Legacy staging IPC cannot stage changes for a durable agent run.",
            ));
        }
        ensure_legacy_agent_run_allowed(connection, run_id)?;
    }

    Ok(())
}

pub fn stage_change(
    connection: &Connection,
    project_id: &str,
    chat_id: Option<&str>,
    agent_run_id: Option<&str>,
    relative_path: &str,
    change_kind: &str,
    content: &str,
) -> CommandResult<StagedChangeDetail> {
    if !matches!(change_kind, "create" | "modify" | "delete") {
        return Err(CommandError::new(
            "invalid_change_kind",
            "Only create, modify, and delete changes are supported.",
        ));
    }

    if change_kind != "delete" {
        validate_content(content)?;
    }
    validate_association(connection, project_id, chat_id, agent_run_id)?;

    let root = crate::projects::project_root(connection, project_id)?;
    let canonical_root = canonicalize_grant_root(root.to_str().unwrap_or_default())?;
    let relative_path = relative_path.trim();

    if relative_path.is_empty() {
        return Err(CommandError::invalid_path("A file path is required."));
    }

    if is_sensitive_relative_path(relative_path) {
        return Err(CommandError::new(
            "sensitive_file",
            "Sensitive files cannot be staged for agent edits.",
        ));
    }

    let (base_content, base_hash, proposed_content) = match change_kind {
        "modify" => {
            let target = existing_file_target(&canonical_root, relative_path)?;
            let base = read_text_file(&target)?;
            let hash = hash_content(&base);
            (Some(base), Some(hash), content.to_string())
        }
        "delete" => {
            let target = existing_file_target(&canonical_root, relative_path)?;
            let base = read_text_file(&target)?;
            let hash = hash_content(&base);
            (Some(base), Some(hash), String::new())
        }
        _ => {
            let _target = new_file_target(&canonical_root, relative_path)?;
            (None, None, content.to_string())
        }
    };

    let id = Uuid::new_v4().to_string();
    let now = now_millis();

    match connection.execute(
        "INSERT INTO staged_changes (
            id, project_id, chat_id, agent_run_id, relative_path, change_kind,
            base_hash, base_content, proposed_content, status, error, created_at, updated_at
         ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, 'pending', NULL, ?10, ?10)",
        params![
            id,
            project_id,
            chat_id,
            agent_run_id,
            relative_path,
            change_kind,
            base_hash,
            base_content,
            proposed_content,
            now
        ],
    ) {
        Ok(_) => {}
        Err(error) => {
            if let rusqlite::Error::SqliteFailure(code, _) = &error {
                if code.code == rusqlite::ErrorCode::ConstraintViolation {
                    return Err(CommandError::new(
                        "change_already_pending",
                        "A pending change for this file already exists.",
                    ));
                }
            }

            return Err(error.into());
        }
    }

    Ok(detail(find_change(connection, &id)?))
}

pub fn list_pending(
    connection: &Connection,
    project_id: &str,
) -> CommandResult<Vec<StagedChangeSummary>> {
    crate::projects::find_project(connection, project_id)?;
    let mut statement = connection.prepare(
        "SELECT s.id, s.project_id, s.chat_id, s.agent_run_id, s.relative_path, s.change_kind,
                s.base_hash, s.base_content, s.proposed_content, s.status, s.error,
                s.created_at, s.updated_at
         FROM staged_changes s
         JOIN projects p ON p.id = s.project_id
         LEFT JOIN chats c ON c.id = s.chat_id
         WHERE s.project_id = ?1 AND s.status = 'pending'
           AND p.archived_at IS NULL
           AND (s.chat_id IS NULL OR (c.id IS NOT NULL AND c.archived_at IS NULL))
         ORDER BY s.created_at DESC",
    )?;
    let changes = statement
        .query_map(params![project_id], row_to_stored)?
        .map(|row| row.map(|stored| stored.summary))
        .collect::<Result<Vec<_>, _>>()?;

    Ok(changes)
}

pub fn get_change(connection: &Connection, id: &str) -> CommandResult<StagedChangeDetail> {
    Ok(detail(find_change(connection, id)?))
}

fn ensure_current_base(
    connection: &Connection,
    id: &str,
    change: &StoredChange,
    target: &Path,
) -> CommandResult<()> {
    let current = read_text_file(target)?;
    let current_hash = hash_content(&current);

    if change.base_hash.as_deref() != Some(current_hash.as_str()) {
        connection.execute(
            "UPDATE staged_changes
             SET status = 'conflict', error = ?1, updated_at = ?2
             WHERE id = ?3",
            params![
                "The file changed after the change was staged. Re-read the file and stage a new change.",
                now_millis(),
                id
            ],
        )?;

        return Err(CommandError::new(
            "file_conflict",
            "The file changed after this change was staged. Nothing was changed.",
        ));
    }

    Ok(())
}

pub fn apply_change(connection: &Connection, id: &str) -> CommandResult<StagedChangeSummary> {
    let transaction = begin_immediate_transaction(connection)?;
    let outcome = (|| -> CommandResult<StagedChangeSummary> {
        let change = find_change(&transaction, id)?;
        ensure_legacy_staged_change_allowed(&transaction, id)?;

        if change.summary.status != "pending" {
            return Err(CommandError::new(
                "change_not_pending",
                "This change is no longer pending.",
            ));
        }

        let root = crate::projects::project_root(&transaction, &change.summary.project_id)?;
        let canonical_root = canonicalize_grant_root(root.to_str().unwrap_or_default())?;

        match change.summary.change_kind.as_str() {
            "create" => {
                let target = new_file_target(&canonical_root, &change.summary.relative_path)?;
                write_atomic(&target, &change.proposed_content, None)?;
            }
            "delete" => {
                let target = existing_file_target(&canonical_root, &change.summary.relative_path)?;
                ensure_current_base(&transaction, id, &change, &target)?;
                std::fs::remove_file(&target)?;
            }
            _ => {
                let target = existing_file_target(&canonical_root, &change.summary.relative_path)?;
                ensure_current_base(&transaction, id, &change, &target)?;
                write_atomic(&target, &change.proposed_content, Some(&target))?;
            }
        }

        transaction.execute(
            "UPDATE staged_changes
             SET status = 'accepted', error = NULL, updated_at = ?1
             WHERE id = ?2",
            params![now_millis(), id],
        )?;
        Ok(find_change(&transaction, id)?.summary)
    })();

    match outcome {
        Ok(summary) => {
            transaction.commit()?;
            Ok(summary)
        }
        Err(error) if error.code == "file_conflict" => {
            transaction.commit()?;
            Err(error)
        }
        Err(error) => Err(error),
    }
}

pub fn reject_change(connection: &Connection, id: &str) -> CommandResult<StagedChangeSummary> {
    let transaction = begin_immediate_transaction(connection)?;
    find_change(&transaction, id)?;
    ensure_legacy_staged_change_allowed(&transaction, id)?;
    let updated = transaction.execute(
        "UPDATE staged_changes
         SET status = 'rejected', error = NULL, updated_at = ?1
         WHERE id = ?2 AND status = 'pending'",
        params![now_millis(), id],
    )?;

    if updated == 0 {
        return Err(CommandError::new(
            "change_not_pending",
            "This change is no longer pending.",
        ));
    }

    let summary = find_change(&transaction, id)?.summary;
    transaction.commit()?;

    Ok(summary)
}

pub fn prune_resolved(connection: &Connection, older_than: i64) -> CommandResult<usize> {
    let removed = connection.execute(
        "DELETE FROM staged_changes
         WHERE status IN ('accepted', 'rejected', 'conflict')
           AND updated_at < ?1
           AND (
               agent_run_id IS NULL
               OR NOT EXISTS (
                   SELECT 1 FROM agent_runs r
                   WHERE r.id = staged_changes.agent_run_id
                     AND r.workflow_kind = 'durable'
               )
           )
           AND NOT EXISTS (
               SELECT 1 FROM agent_pending_operations op
               WHERE op.staged_change_id = staged_changes.id
           )",
        params![older_than],
    )?;

    Ok(removed)
}

#[tauri::command]
pub fn stage_file_change(
    state: tauri::State<'_, AppState>,
    project_id: String,
    chat_id: Option<String>,
    agent_run_id: Option<String>,
    relative_path: String,
    change_kind: String,
    content: String,
) -> CommandResult<StagedChangeDetail> {
    state.db.with_connection(|connection| {
        stage_change(
            connection,
            &project_id,
            chat_id.as_deref(),
            agent_run_id.as_deref(),
            &relative_path,
            &change_kind,
            &content,
        )
    })
}

#[tauri::command]
pub fn list_staged_changes(
    state: tauri::State<'_, AppState>,
    project_id: String,
) -> CommandResult<Vec<StagedChangeSummary>> {
    state
        .db
        .with_connection(|connection| list_pending(connection, &project_id))
}

#[tauri::command]
pub fn get_staged_change(
    state: tauri::State<'_, AppState>,
    id: String,
) -> CommandResult<StagedChangeDetail> {
    state
        .db
        .with_connection(|connection| get_change(connection, &id))
}

#[tauri::command]
pub fn apply_staged_change(
    state: tauri::State<'_, AppState>,
    id: String,
) -> CommandResult<StagedChangeSummary> {
    state
        .db
        .with_connection(|connection| apply_change(connection, &id))
}

#[tauri::command]
pub fn reject_staged_change(
    state: tauri::State<'_, AppState>,
    id: String,
) -> CommandResult<StagedChangeSummary> {
    state
        .db
        .with_connection(|connection| reject_change(connection, &id))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::Database;
    use crate::projects::create_project;
    use std::fs;
    use tempfile::tempdir;

    fn project(database: &Database) -> (String, tempfile::TempDir) {
        let directory = tempdir().expect("temp dir");
        let root = canonicalize_grant_root(directory.path().to_str().expect("root path"))
            .expect("canonical root");
        let project_id = database
            .with_connection(|connection| {
                create_project(connection, "Staged demo", root.to_string_lossy().as_ref())
            })
            .expect("project")
            .id;

        (project_id, directory)
    }

    #[test]
    fn rejects_traversal_and_sensitive_staging_paths() {
        let database = Database::open_in_memory().expect("database");
        let (project_id, _directory) = project(&database);

        database
            .with_connection(|connection| {
                let traversal = stage_change(
                    connection,
                    &project_id,
                    None,
                    None,
                    "../outside.txt",
                    "create",
                    "nope\n",
                )
                .expect_err("traversal");
                assert_eq!(traversal.code, "path_outside_project");

                let sensitive = stage_change(
                    connection,
                    &project_id,
                    None,
                    None,
                    ".env",
                    "create",
                    "SECRET=1\n",
                )
                .expect_err("sensitive");
                assert_eq!(sensitive.code, "sensitive_file");

                Ok(())
            })
            .expect("staged changes");
    }

    #[cfg(unix)]
    #[test]
    fn refuses_links_that_lead_to_protected_files() {
        use std::os::unix::fs::symlink;

        let database = Database::open_in_memory().expect("database");
        let (project_id, directory) = project(&database);
        let root = directory.path();
        fs::write(root.join(".env"), "SECRET=fixture\n").expect("env");
        fs::create_dir_all(root.join(".git/hooks")).expect("hooks");
        fs::create_dir(root.join("scripts")).expect("scripts");
        symlink(".env", root.join("notes.txt")).expect("file link");
        symlink(".git/hooks", root.join("tools")).expect("folder link");

        database
            .with_connection(|connection| {
                for (path, kind) in [
                    ("notes.txt", "modify"),
                    ("notes.txt", "delete"),
                    ("tools/pre-commit", "create"),
                ] {
                    let error = stage_change(connection, &project_id, None, None, path, kind, "x")
                        .expect_err("link must be refused");
                    assert_eq!(error.code, "symlink_not_allowed", "{path} {kind}");
                }

                // A folder swapped for a link after staging is caught when the change is applied.
                let staged = stage_change(
                    connection,
                    &project_id,
                    None,
                    None,
                    "scripts/pre-commit",
                    "create",
                    "x",
                )?;
                fs::remove_dir(root.join("scripts")).expect("remove folder");
                symlink(".git/hooks", root.join("scripts")).expect("swap link");
                let error = apply_change(connection, &staged.summary.id).expect_err("swapped link");
                assert_eq!(error.code, "symlink_not_allowed");

                Ok(())
            })
            .expect("staged changes");

        assert!(!root.join(".git/hooks/pre-commit").exists());
        assert_eq!(
            fs::read_to_string(root.join(".env")).expect("env"),
            "SECRET=fixture\n"
        );
    }

    #[test]
    fn stages_and_applies_a_modification() {
        let database = Database::open_in_memory().expect("database");
        let (project_id, directory) = project(&database);
        let file = directory.path().join("main.ts");
        fs::write(&file, "const a = 1;\n").expect("write fixture");

        database
            .with_connection(|connection| {
                let detail = stage_change(
                    connection,
                    &project_id,
                    None,
                    None,
                    "main.ts",
                    "modify",
                    "const a = 2;\n",
                )?;

                assert_eq!(detail.summary.change_kind, "modify");
                assert_eq!(detail.base_content.as_deref(), Some("const a = 1;\n"));
                assert_eq!(list_pending(connection, &project_id)?.len(), 1);

                let applied = apply_change(connection, &detail.summary.id)?;
                assert_eq!(applied.status, "accepted");
                assert!(list_pending(connection, &project_id)?.is_empty());

                Ok(())
            })
            .expect("staged changes");

        assert_eq!(
            fs::read_to_string(file).expect("read applied"),
            "const a = 2;\n"
        );
    }

    #[test]
    fn creates_rejects_and_detects_conflicts() {
        let database = Database::open_in_memory().expect("database");
        let (project_id, directory) = project(&database);

        database
            .with_connection(|connection| {
                let created = stage_change(
                    connection,
                    &project_id,
                    None,
                    None,
                    "new.txt",
                    "create",
                    "hello\n",
                )?;
                assert_eq!(created.base_content, None);
                let applied = apply_change(connection, &created.summary.id)?;
                assert_eq!(applied.status, "accepted");

                let rejected = stage_change(
                    connection,
                    &project_id,
                    None,
                    None,
                    "reject.txt",
                    "create",
                    "nope\n",
                )?;
                reject_change(connection, &rejected.summary.id)?;
                assert!(!directory.path().join("reject.txt").exists());

                fs::write(directory.path().join("conflict.txt"), "base\n").expect("fixture");
                let conflicting = stage_change(
                    connection,
                    &project_id,
                    None,
                    None,
                    "conflict.txt",
                    "modify",
                    "proposed\n",
                )?;
                fs::write(directory.path().join("conflict.txt"), "user edit\n")
                    .expect("external edit");

                let error =
                    apply_change(connection, &conflicting.summary.id).expect_err("conflict");
                assert_eq!(error.code, "file_conflict");

                Ok(())
            })
            .expect("staged changes");

        assert_eq!(
            fs::read_to_string(directory.path().join("conflict.txt")).expect("read"),
            "user edit\n"
        );
    }

    #[test]
    fn stages_applies_and_conflict_checks_deletions() {
        let database = Database::open_in_memory().expect("database");
        let (project_id, directory) = project(&database);
        let file = directory.path().join("remove-me.txt");
        fs::write(&file, "delete me\n").expect("fixture");

        database
            .with_connection(|connection| {
                let rejected = stage_change(
                    connection,
                    &project_id,
                    None,
                    None,
                    "remove-me.txt",
                    "delete",
                    "ignored content",
                )?;
                assert_eq!(rejected.summary.change_kind, "delete");
                assert_eq!(rejected.base_content.as_deref(), Some("delete me\n"));
                reject_change(connection, &rejected.summary.id)?;
                assert!(file.exists());

                let deleting = stage_change(
                    connection,
                    &project_id,
                    None,
                    None,
                    "remove-me.txt",
                    "delete",
                    "",
                )?;
                apply_change(connection, &deleting.summary.id)?;
                assert!(!file.exists());

                fs::write(&file, "user edit\n").expect("fixture");
                let conflicting = stage_change(
                    connection,
                    &project_id,
                    None,
                    None,
                    "remove-me.txt",
                    "delete",
                    "",
                )?;
                fs::write(&file, "external edit\n").expect("external edit");
                let error =
                    apply_change(connection, &conflicting.summary.id).expect_err("conflict");
                assert_eq!(error.code, "file_conflict");
                assert!(file.exists());

                Ok(())
            })
            .expect("staged deletions");
    }

    #[test]
    fn prunes_only_expired_resolved_changes() {
        let database = Database::open_in_memory().expect("database");
        let (project_id, _directory) = project(&database);

        database
            .with_connection(|connection| {
                let accepted = stage_change(
                    connection,
                    &project_id,
                    None,
                    None,
                    "accepted.txt",
                    "create",
                    "a\n",
                )?;
                apply_change(connection, &accepted.summary.id)?;

                let rejected = stage_change(
                    connection,
                    &project_id,
                    None,
                    None,
                    "rejected.txt",
                    "create",
                    "b\n",
                )?;
                reject_change(connection, &rejected.summary.id)?;

                stage_change(
                    connection,
                    &project_id,
                    None,
                    None,
                    "pending.txt",
                    "create",
                    "c\n",
                )?;

                connection.execute(
                    "UPDATE staged_changes SET updated_at = 1 WHERE status != 'pending'",
                    [],
                )?;

                assert_eq!(prune_resolved(connection, now_millis())?, 2);
                assert_eq!(list_pending(connection, &project_id)?.len(), 1);
                assert!(find_change(connection, &accepted.summary.id).is_err());
                assert!(find_change(connection, &rejected.summary.id).is_err());

                Ok(())
            })
            .expect("prune resolved changes");
    }

    #[test]
    fn rejects_duplicates_and_binary_edits() {
        let database = Database::open_in_memory().expect("database");
        let (project_id, directory) = project(&database);
        fs::write(directory.path().join("binary.bin"), [0_u8, 1, 2]).expect("binary");

        database
            .with_connection(|connection| {
                stage_change(
                    connection,
                    &project_id,
                    None,
                    None,
                    "one.txt",
                    "create",
                    "one\n",
                )?;
                let duplicate = stage_change(
                    connection,
                    &project_id,
                    None,
                    None,
                    "one.txt",
                    "create",
                    "two\n",
                )
                .expect_err("duplicate pending");
                assert_eq!(duplicate.code, "change_already_pending");

                let binary = stage_change(
                    connection,
                    &project_id,
                    None,
                    None,
                    "binary.bin",
                    "modify",
                    "text\n",
                )
                .expect_err("binary");
                assert_eq!(binary.code, "binary_file");

                Ok(())
            })
            .expect("staged changes");
    }
}

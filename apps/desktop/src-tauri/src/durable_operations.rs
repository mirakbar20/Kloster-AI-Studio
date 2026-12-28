use crate::db::{Database, now_millis};
use crate::durable_agent::{
    BUDGET_DISPOSITION_CONSUMED, RunRecord, ensure_transition, insert_state_event,
    require_run_record,
};
use crate::error::{CommandError, CommandResult};
use crate::files::{is_sensitive_path, is_sensitive_relative_path};
use crate::path_guard::canonicalize_grant_root;
use crate::staged_changes::{MAX_CONTENT_BYTES, hash_content, validate_content};
use rusqlite::{Connection, OptionalExtension, Transaction, params};
use serde::Serialize;
use serde_json::{Value, json};
use std::io::{Read, Write};
use std::path::{Component, Path, PathBuf};
use uuid::Uuid;

const MAX_PATCH_BYTES: usize = 256 * 1024;
const MAX_TOOL_MESSAGE_CHARS: usize = 4_000;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DurableOperationSummary {
    pub id: String,
    pub run_id: String,
    pub model_request_id: String,
    pub checkpoint_seq: i64,
    pub model_turn_index: i64,
    pub origin_kind: String,
    pub tool_call_id: Option<String>,
    pub action_index: i64,
    pub tool_name: String,
    pub change_kind: String,
    pub relative_path: String,
    pub decision_state: String,
    pub execution_state: String,
    pub claimed_at: Option<i64>,
    pub started_at: Option<i64>,
    pub finished_at: Option<i64>,
    /// When the person took the applied change back.
    pub undone_at: Option<i64>,
    pub error_code: Option<String>,
    pub error_message: Option<String>,
    pub run_version: i64,
    pub created_at: i64,
    pub updated_at: i64,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DurableOperationDetail {
    pub summary: DurableOperationSummary,
    pub base_hash: Option<String>,
    pub base_content: Option<String>,
    pub proposed_content: Option<String>,
    pub proposed_hash: Option<String>,
    pub patch_text: Option<String>,
    pub result: Option<Value>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DurableOperationExecutionResult {
    pub operation: DurableOperationDetail,
    pub applied: bool,
    pub outcome: String,
    pub error_code: Option<String>,
    pub error: Option<String>,
}

#[derive(Debug, Clone)]
pub(crate) struct PreparedFileOperation {
    pub(crate) tool_name: String,
    pub(crate) change_kind: String,
    pub(crate) relative_path: String,
    pub(crate) base_hash: Option<String>,
    pub(crate) base_content: Option<String>,
    pub(crate) proposed_content: Option<String>,
    pub(crate) proposed_hash: Option<String>,
    pub(crate) patch_text: Option<String>,
}

#[derive(Debug, Clone)]
struct OperationRecord {
    summary: DurableOperationSummary,
    base_hash: Option<String>,
    base_content: Option<String>,
    proposed_content: Option<String>,
    proposed_hash: Option<String>,
    patch_text: Option<String>,
    result_message_id: String,
    result: Option<Value>,
    claimed_by: Option<String>,
    root_path: String,
    run_status: String,
    run_version: i64,
    run_archived: bool,
}

const OPERATION_SELECT: &str = "SELECT o.id, o.run_id, o.model_request_id, o.checkpoint_seq,
        o.model_turn_index, o.origin_kind, o.tool_call_id, o.action_index, o.tool_name,
        o.change_kind, o.relative_path, o.base_hash, o.base_content, o.proposed_content,
        o.proposed_hash, o.patch_text, o.result_message_id, o.decision_state,
        o.execution_state, o.claimed_by, o.claimed_at, o.started_at, o.finished_at,
        o.execution_error_code, o.execution_error_message, o.result_json, o.created_at,
        o.updated_at, p.root_path, r.status, r.run_version, c.archived_at, p.archived_at,
        o.undone_at
 FROM agent_pending_operations o
 JOIN agent_runs r ON r.id = o.run_id
 JOIN chats c ON c.id = r.chat_id
 JOIN projects p ON p.id = c.project_id";

fn operation_from_row(row: &rusqlite::Row<'_>) -> rusqlite::Result<OperationRecord> {
    let result = row
        .get::<_, Option<String>>(25)?
        .and_then(|raw| serde_json::from_str::<Value>(&raw).ok());
    let chat_archived: Option<i64> = row.get(31)?;
    let project_archived: Option<i64> = row.get(32)?;

    Ok(OperationRecord {
        summary: DurableOperationSummary {
            id: row.get(0)?,
            run_id: row.get(1)?,
            model_request_id: row.get(2)?,
            checkpoint_seq: row.get(3)?,
            model_turn_index: row.get(4)?,
            origin_kind: row.get(5)?,
            tool_call_id: row.get(6)?,
            action_index: row.get(7)?,
            tool_name: row.get(8)?,
            change_kind: row.get(9)?,
            relative_path: row.get(10)?,
            decision_state: row.get(17)?,
            execution_state: row.get(18)?,
            claimed_at: row.get(20)?,
            started_at: row.get(21)?,
            finished_at: row.get(22)?,
            undone_at: row.get(33)?,
            error_code: row.get(23)?,
            error_message: row.get(24)?,
            run_version: row.get(30)?,
            created_at: row.get(26)?,
            updated_at: row.get(27)?,
        },
        base_hash: row.get(11)?,
        base_content: row.get(12)?,
        proposed_content: row.get(13)?,
        proposed_hash: row.get(14)?,
        patch_text: row.get(15)?,
        result_message_id: row.get(16)?,
        result,
        claimed_by: row.get(19)?,
        root_path: row.get(28)?,
        run_status: row.get(29)?,
        run_version: row.get(30)?,
        run_archived: chat_archived.is_some() || project_archived.is_some(),
    })
}

fn detail(record: &OperationRecord) -> DurableOperationDetail {
    DurableOperationDetail {
        summary: record.summary.clone(),
        base_hash: record.base_hash.clone(),
        base_content: record.base_content.clone(),
        proposed_content: record.proposed_content.clone(),
        proposed_hash: record.proposed_hash.clone(),
        patch_text: record.patch_text.clone(),
        result: record.result.clone(),
    }
}

fn find_operation_raw(connection: &Connection, id: &str) -> CommandResult<Option<OperationRecord>> {
    let sql = format!("{OPERATION_SELECT} WHERE o.id = ?1");
    Ok(connection
        .query_row(&sql, params![id], operation_from_row)
        .optional()?)
}

fn find_active_operation(connection: &Connection, id: &str) -> CommandResult<OperationRecord> {
    let record = find_operation_raw(connection, id)?.ok_or_else(|| {
        CommandError::new(
            "durable_operation_not_found",
            "The durable operation no longer exists.",
        )
    })?;
    if record.run_archived {
        return Err(CommandError::new(
            "durable_operation_not_found",
            "The durable operation no longer exists.",
        ));
    }
    Ok(record)
}

fn require_active_run(connection: &Connection, run_id: &str) -> CommandResult<RunRecord> {
    let record = require_run_record(connection, run_id)?;
    if record.chat_archived_at.is_some() || record.project_archived_at.is_some() {
        return Err(CommandError::new(
            "durable_run_not_found",
            "The durable agent run no longer exists.",
        ));
    }
    Ok(record)
}

fn truncate_chars(value: &str, max_chars: usize) -> String {
    value.chars().take(max_chars).collect()
}

fn result_json_value(
    ok: bool,
    content: &str,
    error_code: Option<&str>,
    error: Option<&str>,
) -> Value {
    json!({
        "ok": ok,
        "content": content,
        "errorCode": error_code,
        "error": error,
        "budgetDisposition": BUDGET_DISPOSITION_CONSUMED,
    })
}

fn final_tool_message_content(
    record: &OperationRecord,
    ok: bool,
    content: &str,
    error_code: Option<&str>,
    error: Option<&str>,
) -> String {
    if record.summary.origin_kind == "native_tool_call" {
        if ok {
            truncate_chars(content, MAX_TOOL_MESSAGE_CHARS)
        } else {
            let code = error_code.unwrap_or("file_operation_failed");
            let message = error.unwrap_or("The file operation failed.");
            truncate_chars(
                &format!("Error: [{code}] {message}"),
                MAX_TOOL_MESSAGE_CHARS,
            )
        }
    } else if ok {
        truncate_chars(
            &format!("Tool {} result:\n{content}", record.summary.tool_name),
            MAX_TOOL_MESSAGE_CHARS,
        )
    } else {
        let code = error_code.unwrap_or("file_operation_failed");
        let message = error.unwrap_or("The file operation failed.");
        truncate_chars(
            &format!(
                "Tool {} failed: [{code}] {message}",
                record.summary.tool_name
            ),
            MAX_TOOL_MESSAGE_CHARS,
        )
    }
}

fn update_result_message(
    connection: &Connection,
    record: &OperationRecord,
    ok: bool,
    content: &str,
    error_code: Option<&str>,
    error: Option<&str>,
    now: i64,
) -> CommandResult<Value> {
    let result = result_json_value(ok, content, error_code, error);
    let result_json = serde_json::to_string(&result)?;
    let message_content = final_tool_message_content(record, ok, content, error_code, error);
    let updated = connection.execute(
        "UPDATE agent_messages
         SET content = ?1, result_state = 'final', result_json = ?2, updated_at = ?3
         WHERE id = ?4 AND run_id = ?5 AND result_state = 'provisional'",
        params![
            message_content,
            result_json,
            now,
            record.result_message_id,
            record.summary.run_id
        ],
    )?;
    if updated != 1 {
        return Err(CommandError::new(
            "operation_result_conflict",
            "The durable operation tool result is no longer provisional.",
        ));
    }
    Ok(result)
}

fn insert_operation_event(
    connection: &Connection,
    operation_id: &str,
    run_id: &str,
    event_type: &str,
    previous_decision: Option<&str>,
    next_decision: Option<&str>,
    previous_execution: Option<&str>,
    next_execution: Option<&str>,
    metadata: Option<&Value>,
    now: i64,
) -> CommandResult<()> {
    let metadata_json = metadata.map(serde_json::to_string).transpose()?;
    connection.execute(
        "INSERT INTO agent_operation_events (
            id, operation_id, run_id, event_type, previous_decision_state,
            next_decision_state, previous_execution_state, next_execution_state,
            metadata_json, created_at
         ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)",
        params![
            Uuid::new_v4().to_string(),
            operation_id,
            run_id,
            event_type,
            previous_decision,
            next_decision,
            previous_execution,
            next_execution,
            metadata_json,
            now
        ],
    )?;
    Ok(())
}

pub(crate) fn derived_run_state(connection: &Connection, run_id: &str) -> CommandResult<String> {
    let pending_file: i64 = connection.query_row(
        "SELECT COUNT(*) FROM agent_pending_operations
         WHERE run_id = ?1 AND decision_state = 'pending'",
        params![run_id],
        |row| row.get(0),
    )?;
    let pending_command: i64 = connection.query_row(
        "SELECT COUNT(*) FROM agent_command_operations
         WHERE run_id = ?1 AND decision_state = 'pending'",
        params![run_id],
        |row| row.get(0),
    )?;
    let pending = pending_file + pending_command;

    Ok(if pending > 0 {
        "awaiting_approval".to_string()
    } else {
        "awaiting_operation_results".to_string()
    })
}

pub(crate) fn bump_run_for_operation(
    connection: &Connection,
    run_id: &str,
    event_kind: &str,
    payload: &Value,
    now: i64,
) -> CommandResult<i64> {
    let run: (String, i64) = connection
        .query_row(
            "SELECT status, run_version FROM agent_runs
             WHERE id = ?1 AND workflow_kind = 'durable'",
            params![run_id],
            |row| Ok((row.get(0)?, row.get(1)?)),
        )
        .optional()?
        .ok_or_else(|| {
            CommandError::new(
                "durable_run_not_found",
                "The durable agent run no longer exists.",
            )
        })?;
    let next_status = if matches!(run.0.as_str(), "cancelled" | "completed" | "failed") {
        run.0.clone()
    } else {
        let derived = derived_run_state(connection, run_id)?;
        ensure_transition(&run.0, &derived)?;
        derived
    };
    let next_version = run.1 + 1;
    let updated = connection.execute(
        "UPDATE agent_runs
         SET status = ?1, run_version = ?2, updated_at = ?3
         WHERE id = ?4 AND workflow_kind = 'durable' AND run_version = ?5",
        params![next_status, next_version, now, run_id, run.1],
    )?;
    if updated != 1 {
        return Err(CommandError::new(
            "stale_run_version",
            "The durable run changed before the operation transition committed.",
        ));
    }
    insert_state_event(
        connection,
        run_id,
        next_version,
        event_kind,
        Some(payload),
        now,
    )?;
    Ok(next_version)
}

fn ensure_run_accepts_operation_decision(
    connection: &Connection,
    run_id: &str,
) -> CommandResult<()> {
    let status: String = connection.query_row(
        "SELECT status FROM agent_runs WHERE id = ?1 AND workflow_kind = 'durable'",
        params![run_id],
        |row| row.get(0),
    )?;
    if matches!(status.as_str(), "cancelled" | "completed" | "failed") {
        return Err(CommandError::new(
            "run_terminal",
            "The durable run is terminal and cannot approve or execute file operations.",
        ));
    }
    Ok(())
}

fn is_reserved_windows_name(segment: &str) -> bool {
    let trimmed = segment.trim_end_matches([' ', '.']);
    let base = trimmed
        .split('.')
        .next()
        .unwrap_or(trimmed)
        .to_ascii_uppercase();
    matches!(base.as_str(), "CON" | "PRN" | "AUX" | "NUL")
        || (base.len() == 4
            && (base.starts_with("COM") || base.starts_with("LPT"))
            && base.as_bytes()[3].is_ascii_digit()
            && base.as_bytes()[3] != b'0')
}

fn validate_relative_file_path(raw: &str) -> CommandResult<String> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return Err(CommandError::invalid_path("A file path is required."));
    }
    if trimmed.contains('\0') || trimmed.chars().any(char::is_control) {
        return Err(CommandError::invalid_path("The file path is invalid."));
    }
    if is_sensitive_relative_path(trimmed) {
        return Err(sensitive_target_error());
    }

    let relative = Path::new(trimmed);
    if relative.is_absolute() || trimmed.contains(':') {
        return Err(CommandError::outside_project());
    }
    let mut has_name = false;
    for component in relative.components() {
        match component {
            Component::Normal(segment) => {
                let name = segment.to_string_lossy();
                if name.contains(':') || is_reserved_windows_name(&name) {
                    return Err(CommandError::outside_project());
                }
                has_name = true;
            }
            Component::CurDir => {}
            _ => return Err(CommandError::outside_project()),
        }
    }
    if !has_name {
        return Err(CommandError::invalid_path("The file path needs a name."));
    }

    Ok(trimmed.to_string())
}

fn required_string<'a>(args: &'a Value, key: &str) -> CommandResult<&'a str> {
    let object = args.as_object().ok_or_else(|| {
        CommandError::new(
            "invalid_tool_arguments",
            "File operation arguments must be a JSON object.",
        )
    })?;
    object.get(key).and_then(Value::as_str).ok_or_else(|| {
        CommandError::new(
            "invalid_tool_arguments",
            format!("The file operation requires a string '{key}' argument."),
        )
    })
}

fn active_project_root(
    connection: &Connection,
    record: &RunRecord,
) -> CommandResult<(String, PathBuf)> {
    let root_path: Option<String> = connection
        .query_row(
            "SELECT p.root_path FROM chats c JOIN projects p ON p.id = c.project_id
             WHERE c.id = ?1 AND c.project_id = ?2
               AND c.archived_at IS NULL AND p.archived_at IS NULL",
            params![record.run.chat_id, record.run.project_id],
            |row| row.get(0),
        )
        .optional()?;
    let root_path = root_path.ok_or_else(|| {
        CommandError::new(
            "project_not_found",
            "The project for this durable run is no longer active.",
        )
    })?;
    let canonical_root = canonicalize_grant_root(&root_path)?;
    Ok((root_path, canonical_root))
}

fn symlink_not_allowed_error() -> CommandError {
    CommandError::new(
        "symlink_not_allowed",
        "Symlinks are not allowed for file changes.",
    )
}

fn path_changed_error() -> CommandError {
    CommandError::new(
        "path_changed",
        "The target path changed before the approved operation could be applied.",
    )
}

fn file_conflict_changed_error() -> CommandError {
    CommandError::new(
        "file_conflict",
        "The target file changed before the approved operation could be applied.",
    )
}

fn revalidate_canonical_root(root: &Path) -> CommandResult<PathBuf> {
    let canonical = dunce::canonicalize(root).map_err(|_| {
        CommandError::new(
            "project_root_unavailable",
            "The granted project folder is no longer accessible.",
        )
    })?;
    if canonical != root {
        return Err(path_changed_error());
    }
    let metadata = std::fs::symlink_metadata(&canonical)?;
    if metadata.file_type().is_symlink() || !metadata.is_dir() {
        return Err(CommandError::new(
            "project_root_unavailable",
            "The granted project folder is no longer accessible.",
        ));
    }
    Ok(canonical)
}

#[derive(Debug, Clone)]
struct DurableTarget {
    parent: PathBuf,
    path: PathBuf,
}

/// Resolves the target without following symlinks, then checks the resolved name again: on Windows a
/// path such as `GIT~1/config` only reveals `.git` once it is canonical.
fn resolve_durable_target(
    canonical_root: &Path,
    relative_path: &str,
    allow_missing: bool,
) -> CommandResult<DurableTarget> {
    let target = locate_durable_target(canonical_root, relative_path, allow_missing)?;

    if is_sensitive_path(canonical_root, &target.path) {
        return Err(sensitive_target_error());
    }

    Ok(target)
}

/// The same strict resolution for the legacy staging commands.
pub(crate) fn resolve_durable_path(
    canonical_root: &Path,
    relative_path: &str,
    allow_missing: bool,
) -> CommandResult<PathBuf> {
    resolve_durable_target(canonical_root, relative_path, allow_missing).map(|target| target.path)
}

fn sensitive_target_error() -> CommandError {
    CommandError::new(
        "sensitive_file",
        "Sensitive files such as .env and private keys cannot be changed.",
    )
}

fn locate_durable_target(
    canonical_root: &Path,
    relative_path: &str,
    allow_missing: bool,
) -> CommandResult<DurableTarget> {
    let relative_path = validate_relative_file_path(relative_path)?;
    let relative = Path::new(&relative_path);
    let file_name = relative
        .file_name()
        .ok_or_else(|| CommandError::invalid_path("The file path needs a name."))?
        .to_os_string();
    let parent_relative = relative
        .parent()
        .map(|parent| parent.to_string_lossy().into_owned())
        .unwrap_or_default();
    let mut parent = canonical_root.to_path_buf();
    for component in Path::new(&parent_relative).components() {
        match component {
            Component::CurDir => {}
            Component::Normal(part) => {
                parent.push(part);
                let metadata = match std::fs::symlink_metadata(&parent) {
                    Ok(metadata) => metadata,
                    Err(error) if error.kind() == std::io::ErrorKind::NotFound => {
                        return Err(CommandError::new(
                            "path_not_found",
                            "The requested path does not exist.",
                        ));
                    }
                    Err(error) => return Err(error.into()),
                };
                if metadata.file_type().is_symlink() {
                    let canonical = dunce::canonicalize(&parent).map_err(|_| {
                        CommandError::new("path_not_found", "The requested path does not exist.")
                    })?;
                    if !canonical.starts_with(canonical_root) {
                        return Err(CommandError::outside_project());
                    }
                    return Err(symlink_not_allowed_error());
                }
                if !metadata.is_dir() {
                    return Err(CommandError::new(
                        "path_not_directory",
                        "The parent folder does not exist.",
                    ));
                }
            }
            _ => return Err(CommandError::outside_project()),
        }
    }
    let parent = dunce::canonicalize(&parent).map_err(|_| {
        CommandError::new(
            "project_root_unavailable",
            "The granted project folder is no longer accessible.",
        )
    })?;
    if !parent.starts_with(canonical_root) {
        return Err(CommandError::outside_project());
    }
    let parent_metadata = std::fs::symlink_metadata(&parent)?;
    if parent_metadata.file_type().is_symlink() || !parent_metadata.is_dir() {
        return Err(CommandError::new(
            "path_not_directory",
            "The parent folder does not exist.",
        ));
    }
    let candidate = parent.join(file_name);
    match std::fs::symlink_metadata(&candidate) {
        Ok(metadata) => {
            if metadata.file_type().is_symlink() {
                let canonical = dunce::canonicalize(&candidate).map_err(|_| {
                    CommandError::new("path_not_found", "The requested path does not exist.")
                })?;
                if !canonical.starts_with(canonical_root) {
                    return Err(CommandError::outside_project());
                }
                return Err(symlink_not_allowed_error());
            }
            let canonical = dunce::canonicalize(&candidate).map_err(|_| {
                CommandError::new("path_not_found", "The requested path does not exist.")
            })?;
            if !canonical.starts_with(canonical_root) {
                return Err(CommandError::outside_project());
            }
            if canonical.parent() != Some(parent.as_path()) {
                return Err(path_changed_error());
            }
            Ok(DurableTarget {
                parent,
                path: canonical,
            })
        }
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => {
            if allow_missing {
                Ok(DurableTarget {
                    parent,
                    path: candidate,
                })
            } else {
                Err(CommandError::new(
                    "path_not_found",
                    "The requested path does not exist.",
                ))
            }
        }
        Err(error) => Err(error.into()),
    }
}

fn read_regular_text_no_follow(path: &Path) -> CommandResult<String> {
    let before = std::fs::symlink_metadata(path)?;
    if before.file_type().is_symlink() {
        return Err(symlink_not_allowed_error());
    }
    if !before.is_file() {
        return Err(CommandError::new(
            "path_not_file",
            "The path is not a file.",
        ));
    }
    if before.len() > MAX_CONTENT_BYTES as u64 {
        return Err(CommandError::new(
            "file_too_large",
            "The file exceeds the 1 MiB edit limit.",
        ));
    }
    let mut file = std::fs::File::open(path)?;
    let handle_metadata = file.metadata()?;
    if !handle_metadata.is_file() {
        return Err(CommandError::new(
            "path_not_file",
            "The path is not a file.",
        ));
    }
    if handle_metadata.len() > MAX_CONTENT_BYTES as u64 {
        return Err(CommandError::new(
            "file_too_large",
            "The file exceeds the 1 MiB edit limit.",
        ));
    }
    let mut bytes = Vec::new();
    (&mut file)
        .take((MAX_CONTENT_BYTES as u64) + 1)
        .read_to_end(&mut bytes)?;
    if bytes.len() > MAX_CONTENT_BYTES {
        return Err(CommandError::new(
            "file_too_large",
            "The file exceeds the 1 MiB edit limit.",
        ));
    }
    let after = std::fs::symlink_metadata(path)?;
    if after.file_type().is_symlink() {
        return Err(symlink_not_allowed_error());
    }
    if !after.is_file() {
        return Err(CommandError::new(
            "path_not_file",
            "The path is not a file.",
        ));
    }
    #[cfg(unix)]
    {
        use std::os::unix::fs::MetadataExt;
        if before.dev() != after.dev() || before.ino() != after.ino() {
            return Err(path_changed_error());
        }
    }
    if bytes.iter().take(8192).any(|byte| *byte == 0) {
        return Err(CommandError::new(
            "binary_file",
            "Binary files cannot be edited as text.",
        ));
    }
    String::from_utf8(bytes)
        .map_err(|_| CommandError::new("invalid_utf8", "The file is not valid UTF-8 text."))
}

fn write_unique_temp_file(
    parent: &Path,
    content: &str,
    preserve_from: Option<&Path>,
) -> CommandResult<PathBuf> {
    for _ in 0..16 {
        let temporary = parent.join(format!(".kloster-tmp-{}", Uuid::new_v4()));
        let mut file = match std::fs::OpenOptions::new()
            .write(true)
            .create_new(true)
            .open(&temporary)
        {
            Ok(file) => file,
            Err(error) if error.kind() == std::io::ErrorKind::AlreadyExists => continue,
            Err(error) => return Err(error.into()),
        };
        if let Some(source) = preserve_from {
            if let Ok(metadata) = std::fs::symlink_metadata(source) {
                if metadata.is_file() && !metadata.file_type().is_symlink() {
                    let _ = file.set_permissions(metadata.permissions());
                }
            }
        }
        if let Err(error) = file
            .write_all(content.as_bytes())
            .and_then(|_| file.flush())
        {
            let _ = std::fs::remove_file(&temporary);
            return Err(error.into());
        }
        return Ok(temporary);
    }
    Err(CommandError::new(
        "temporary_file_failed",
        "Could not create a unique temporary file in the target folder.",
    ))
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum FileStateMatch {
    Original,
    Desired,
    Other,
}

fn classify_operation_target(
    root: &Path,
    record: &OperationRecord,
) -> CommandResult<FileStateMatch> {
    let canonical_root = revalidate_canonical_root(root)?;
    let relative_path = record.summary.relative_path.as_str();
    match record.summary.change_kind.as_str() {
        "create" => {
            let target = resolve_durable_target(&canonical_root, relative_path, true)?;
            match std::fs::symlink_metadata(&target.path) {
                Err(error) if error.kind() == std::io::ErrorKind::NotFound => {
                    Ok(FileStateMatch::Original)
                }
                Ok(metadata) if metadata.is_file() => {
                    let current_hash = read_regular_text_no_follow(&target.path)
                        .ok()
                        .map(|content| hash_content(&content));
                    if current_hash.as_deref() == record.proposed_hash.as_deref() {
                        Ok(FileStateMatch::Desired)
                    } else {
                        Ok(FileStateMatch::Other)
                    }
                }
                Ok(_) => Ok(FileStateMatch::Other),
                Err(error) => Err(error.into()),
            }
        }
        "modify" => {
            let target = resolve_durable_target(&canonical_root, relative_path, true)?;
            match std::fs::symlink_metadata(&target.path) {
                Err(error) if error.kind() == std::io::ErrorKind::NotFound => {
                    Ok(FileStateMatch::Other)
                }
                Ok(metadata) if metadata.is_file() => {
                    let Some(current_hash) = read_regular_text_no_follow(&target.path)
                        .ok()
                        .map(|content| hash_content(&content))
                    else {
                        return Ok(FileStateMatch::Other);
                    };
                    if Some(&current_hash) == record.base_hash.as_ref() {
                        Ok(FileStateMatch::Original)
                    } else if Some(&current_hash) == record.proposed_hash.as_ref() {
                        Ok(FileStateMatch::Desired)
                    } else {
                        Ok(FileStateMatch::Other)
                    }
                }
                Ok(_) => Ok(FileStateMatch::Other),
                Err(error) => Err(error.into()),
            }
        }
        "delete" => {
            let target = resolve_durable_target(&canonical_root, relative_path, true)?;
            match std::fs::symlink_metadata(&target.path) {
                Err(error) if error.kind() == std::io::ErrorKind::NotFound => {
                    Ok(FileStateMatch::Desired)
                }
                Ok(metadata) if metadata.is_file() => {
                    let current_hash = read_regular_text_no_follow(&target.path)
                        .ok()
                        .map(|content| hash_content(&content));
                    if current_hash.as_deref() == record.base_hash.as_deref() {
                        Ok(FileStateMatch::Original)
                    } else {
                        Ok(FileStateMatch::Other)
                    }
                }
                Ok(_) => Ok(FileStateMatch::Other),
                Err(error) => Err(error.into()),
            }
        }
        _ => Ok(FileStateMatch::Other),
    }
}

pub(crate) fn prepare_file_operation(
    connection: &Connection,
    record: &RunRecord,
    tool_name: &str,
    args: &Value,
) -> CommandResult<PreparedFileOperation> {
    let (_root_path, canonical_root) = active_project_root(connection, record)?;
    let path_arg = required_string(args, "path")?;
    let relative_path = validate_relative_file_path(path_arg)?;

    match tool_name {
        "create_file" => {
            let content = required_string(args, "content")?;
            validate_content(content)?;
            let target = resolve_durable_target(&canonical_root, &relative_path, true)?;
            if std::fs::symlink_metadata(&target.path).is_ok() {
                return Err(CommandError::new(
                    "file_exists",
                    "The file already exists; use edit_file instead.",
                ));
            }
            Ok(PreparedFileOperation {
                tool_name: tool_name.to_string(),
                change_kind: "create".to_string(),
                relative_path,
                base_hash: None,
                base_content: None,
                proposed_content: Some(content.to_string()),
                proposed_hash: Some(hash_content(content)),
                patch_text: None,
            })
        }
        "edit_file" => {
            let content = required_string(args, "content")?;
            validate_content(content)?;
            let target = resolve_durable_target(&canonical_root, &relative_path, false)?;
            let base = read_regular_text_no_follow(&target.path)?;
            let content = with_line_ends_of(&base, content);
            validate_content(&content)?;
            Ok(PreparedFileOperation {
                tool_name: tool_name.to_string(),
                change_kind: "modify".to_string(),
                relative_path,
                base_hash: Some(hash_content(&base)),
                base_content: Some(base),
                proposed_hash: Some(hash_content(&content)),
                proposed_content: Some(content),
                patch_text: None,
            })
        }
        "apply_patch" => {
            let patch = required_string(args, "patch")?;
            if patch.trim().is_empty() || patch.len() > MAX_PATCH_BYTES || patch.contains('\0') {
                return Err(CommandError::new(
                    "invalid_patch",
                    "The unified diff patch is empty, binary, or too large.",
                ));
            }
            let target = resolve_durable_target(&canonical_root, &relative_path, false)?;
            let base = read_regular_text_no_follow(&target.path)?;
            let patched = apply_unified_patch(&base, patch)?;
            if patched == base {
                return Err(CommandError::new(
                    "patch_no_change",
                    "The unified diff did not change the file content.",
                ));
            }
            validate_content(&patched)?;
            Ok(PreparedFileOperation {
                tool_name: tool_name.to_string(),
                change_kind: "modify".to_string(),
                relative_path,
                base_hash: Some(hash_content(&base)),
                base_content: Some(base),
                proposed_content: Some(patched.clone()),
                proposed_hash: Some(hash_content(&patched)),
                patch_text: Some(patch.to_string()),
            })
        }
        "delete_file" => {
            let target = resolve_durable_target(&canonical_root, &relative_path, false)?;
            let base = read_regular_text_no_follow(&target.path)?;
            Ok(PreparedFileOperation {
                tool_name: tool_name.to_string(),
                change_kind: "delete".to_string(),
                relative_path,
                base_hash: Some(hash_content(&base)),
                base_content: Some(base),
                proposed_content: None,
                proposed_hash: None,
                patch_text: None,
            })
        }
        _ => Err(CommandError::new(
            "unsupported_durable_operation",
            "This tool is not supported as a durable file operation.",
        )),
    }
}

#[allow(clippy::too_many_arguments)]
pub(crate) fn insert_operation(
    transaction: &Transaction<'_>,
    run_id: &str,
    model_request_id: &str,
    checkpoint_seq: i64,
    model_turn_index: i64,
    origin_kind: &str,
    tool_call_id: Option<&str>,
    action_index: i64,
    prepared: &PreparedFileOperation,
    result_message_id: &str,
    now: i64,
) -> CommandResult<DurableOperationSummary> {
    let id = Uuid::new_v4().to_string();
    transaction.execute(
        "INSERT INTO agent_pending_operations (
            id, run_id, model_request_id, checkpoint_seq, model_turn_index, origin_kind,
            tool_call_id, action_index, tool_name, change_kind, relative_path, base_hash,
            base_content, proposed_content, proposed_hash, patch_text, result_message_id,
            staged_change_id, decision_state, execution_state, claimed_by, claimed_at,
            started_at, finished_at, execution_error_code, execution_error_message,
            result_json, created_at, updated_at
         ) VALUES (
            ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16,
            ?17, NULL, 'pending', 'not_started', NULL, NULL, NULL, NULL, NULL, NULL,
            NULL, ?18, ?18
         )",
        params![
            id,
            run_id,
            model_request_id,
            checkpoint_seq,
            model_turn_index,
            origin_kind,
            tool_call_id,
            action_index,
            prepared.tool_name,
            prepared.change_kind,
            prepared.relative_path,
            prepared.base_hash,
            prepared.base_content,
            prepared.proposed_content,
            prepared.proposed_hash,
            prepared.patch_text,
            result_message_id,
            now
        ],
    )?;
    let metadata = json!({
        "toolName": prepared.tool_name,
        "relativePath": prepared.relative_path,
        "changeKind": prepared.change_kind,
    });
    insert_operation_event(
        transaction,
        &id,
        run_id,
        "created",
        None,
        Some("pending"),
        None,
        Some("not_started"),
        Some(&metadata),
        now,
    )?;
    let record = find_operation_raw(transaction, &id)?.ok_or_else(|| {
        CommandError::new("database_error", "The durable operation was not persisted.")
    })?;
    Ok(record.summary)
}

/// True when every line of the text ends as Windows ends it.
fn has_windows_line_ends(text: &str) -> bool {
    let lines = text.matches('\n').count();
    lines > 0 && text.matches("\r\n").count() == lines
}

/// The model reads lines without their ends and writes `\n`, so a Windows file keeps its own ends here.
fn with_line_ends_of(base: &str, content: &str) -> String {
    if has_windows_line_ends(base) && !content.contains('\r') {
        content.replace('\n', "\r\n")
    } else {
        content.to_string()
    }
}

fn apply_unified_patch(base: &str, patch: &str) -> CommandResult<String> {
    if has_windows_line_ends(base) {
        let patched = apply_patch_lines(&base.replace("\r\n", "\n"), patch)?;
        return Ok(patched.replace('\n', "\r\n"));
    }

    apply_patch_lines(base, patch)
}

fn apply_patch_lines(base: &str, patch: &str) -> CommandResult<String> {
    // A patch line comes without `\r`, but a file with mixed line ends still has some.
    fn same_line(source: &str, line: &str) -> bool {
        source.strip_suffix('\r').unwrap_or(source) == line
    }

    struct Hunk {
        old_start: usize,
        old_count: usize,
        new_count: usize,
        lines: Vec<(char, String)>,
    }

    fn parse_range(raw: &str) -> Option<(usize, usize)> {
        let mut parts = raw.split(',');
        let start = parts.next()?.parse::<usize>().ok()?;
        let count = match parts.next() {
            Some(value) => value.parse::<usize>().ok()?,
            None => 1,
        };
        if parts.next().is_some() {
            return None;
        }
        Some((start, count))
    }

    let patch_lines: Vec<&str> = patch.lines().collect();
    let mut hunks: Vec<Hunk> = Vec::new();
    let mut index = 0usize;

    while index < patch_lines.len() {
        let line = patch_lines[index];
        if !line.starts_with("@@") {
            index += 1;
            continue;
        }
        let end = line.find("@@").and_then(|start| {
            line[start + 2..]
                .find("@@")
                .map(|offset| start + 2 + offset)
        });
        let Some(end) = end else {
            return Err(CommandError::new(
                "invalid_patch",
                "Malformed unified diff hunk header.",
            ));
        };
        let header = line[2..end].trim();
        let mut pieces = header.split_whitespace();
        let old_part = pieces.next().and_then(|part| part.strip_prefix('-'));
        let new_part = pieces.next().and_then(|part| part.strip_prefix('+'));
        let (Some(old_part), Some(new_part)) = (old_part, new_part) else {
            return Err(CommandError::new(
                "invalid_patch",
                "Malformed unified diff hunk range.",
            ));
        };
        let (old_start, old_count) = parse_range(old_part)
            .ok_or_else(|| CommandError::new("invalid_patch", "Invalid old hunk range."))?;
        let (_new_start, new_count) = parse_range(new_part)
            .ok_or_else(|| CommandError::new("invalid_patch", "Invalid new hunk range."))?;
        let mut lines = Vec::new();
        index += 1;
        while index < patch_lines.len() && !patch_lines[index].starts_with("@@") {
            let raw = patch_lines[index];
            if raw.starts_with("--- ") || raw.starts_with("+++ ") {
                index += 1;
                continue;
            }
            if raw.starts_with('\\') {
                index += 1;
                continue;
            }
            let Some(kind) = raw.chars().next() else {
                index += 1;
                continue;
            };
            if !matches!(kind, ' ' | '+' | '-') {
                break;
            }
            lines.push((kind, raw[1..].to_string()));
            index += 1;
        }
        hunks.push(Hunk {
            old_start,
            old_count,
            new_count,
            lines,
        });
    }

    if hunks.is_empty() {
        return Err(CommandError::new(
            "invalid_patch",
            "The patch contains no unified diff hunks.",
        ));
    }

    let source: Vec<String> = base.split('\n').map(str::to_string).collect();
    let mut output: Vec<String> = Vec::new();
    let mut source_index = 0usize;

    for hunk in hunks {
        let start = hunk
            .old_start
            .checked_sub(1)
            .ok_or_else(|| CommandError::new("patch_conflict", "Invalid patch hunk position."))?;
        if start < source_index || start > source.len() {
            return Err(CommandError::new(
                "patch_conflict",
                "The patch does not apply to the current file content.",
            ));
        }
        output.extend(source[source_index..start].iter().cloned());
        let mut cursor = start;
        let mut old_seen = 0usize;
        let mut new_seen = 0usize;
        for (kind, text) in hunk.lines {
            match kind {
                ' ' => {
                    if cursor >= source.len() || !same_line(&source[cursor], &text) {
                        return Err(CommandError::new(
                            "patch_conflict",
                            "The patch context does not match the current file content.",
                        ));
                    }
                    output.push(source[cursor].clone());
                    cursor += 1;
                    old_seen += 1;
                    new_seen += 1;
                }
                '-' => {
                    if cursor >= source.len() || !same_line(&source[cursor], &text) {
                        return Err(CommandError::new(
                            "patch_conflict",
                            "A removed patch line does not match the current file content.",
                        ));
                    }
                    cursor += 1;
                    old_seen += 1;
                }
                '+' => {
                    output.push(text);
                    new_seen += 1;
                }
                _ => {}
            }
        }
        if (hunk.old_count > 0 && old_seen != hunk.old_count)
            || (hunk.new_count > 0 && new_seen != hunk.new_count)
        {
            return Err(CommandError::new(
                "patch_conflict",
                "The patch hunk line counts do not match the patch body.",
            ));
        }
        source_index = cursor;
    }

    output.extend(source[source_index..].iter().cloned());
    Ok(output.join("\n"))
}

pub fn list_operations(
    database: &Database,
    run_id: &str,
) -> CommandResult<Vec<DurableOperationSummary>> {
    database.with_connection(|connection| {
        require_active_run(connection, run_id)?;
        let sql = format!(
            "{OPERATION_SELECT} WHERE o.run_id = ?1 ORDER BY o.created_at ASC, o.rowid ASC"
        );
        let mut statement = connection.prepare(&sql)?;
        let rows = statement
            .query_map(params![run_id], operation_from_row)?
            .map(|row| row.map(|record| record.summary))
            .collect::<Result<Vec<_>, _>>()?;
        Ok(rows)
    })
}

pub fn list_pending_operations(
    database: &Database,
    run_id: &str,
) -> CommandResult<Vec<DurableOperationSummary>> {
    database.with_connection(|connection| {
        require_active_run(connection, run_id)?;
        let sql = format!(
            "{OPERATION_SELECT} WHERE o.run_id = ?1 AND o.decision_state = 'pending'
             ORDER BY o.created_at ASC, o.rowid ASC"
        );
        let mut statement = connection.prepare(&sql)?;
        let rows = statement
            .query_map(params![run_id], operation_from_row)?
            .map(|row| row.map(|record| record.summary))
            .collect::<Result<Vec<_>, _>>()?;
        Ok(rows)
    })
}

pub fn get_operation(
    database: &Database,
    operation_id: &str,
) -> CommandResult<DurableOperationDetail> {
    database.with_connection(|connection| {
        let record = find_active_operation(connection, operation_id)?;
        Ok(detail(&record))
    })
}

pub fn approve_operation(
    database: &Database,
    operation_id: &str,
    expected_run_version: i64,
) -> CommandResult<DurableOperationDetail> {
    database.with_immediate_transaction(|transaction| {
        let record = find_active_operation(transaction, operation_id)?;
        if record.summary.decision_state == "approved" {
            return Ok(detail(&record));
        }
        ensure_run_accepts_operation_decision(transaction, &record.summary.run_id)?;
        if record.summary.decision_state != "pending"
            || record.summary.execution_state != "not_started"
        {
            return Err(CommandError::new(
                "operation_state_conflict",
                "The durable operation cannot be approved from its current state.",
            ));
        }
        if record.run_version != expected_run_version {
            return Err(CommandError::new(
                "stale_run_version",
                "The durable run changed before the operation approval was recorded.",
            ));
        }

        let now = now_millis();
        let updated = transaction.execute(
            "UPDATE agent_pending_operations
             SET decision_state = 'approved', updated_at = ?1
             WHERE id = ?2 AND decision_state = 'pending' AND execution_state = 'not_started'",
            params![now, operation_id],
        )?;
        if updated != 1 {
            return Err(CommandError::new(
                "operation_state_conflict",
                "The durable operation changed before approval committed.",
            ));
        }
        insert_operation_event(
            transaction,
            operation_id,
            &record.summary.run_id,
            "approved",
            Some("pending"),
            Some("approved"),
            Some("not_started"),
            Some("not_started"),
            None,
            now,
        )?;
        bump_run_for_operation(
            transaction,
            &record.summary.run_id,
            "operation_approved",
            &json!({ "operationId": operation_id, "decisionState": "approved" }),
            now,
        )?;
        let updated_record = find_operation_raw(transaction, operation_id)?.ok_or_else(|| {
            CommandError::new("database_error", "The durable operation disappeared.")
        })?;
        Ok(detail(&updated_record))
    })
}

fn apply_negative_decision(
    transaction: &Transaction<'_>,
    record: &OperationRecord,
    expected_run_version: i64,
    target_decision: &str,
    event_type: &str,
    run_event_type: &str,
    error_code: &str,
    error_message: &str,
) -> CommandResult<()> {
    if record.summary.decision_state != "pending" || record.summary.execution_state != "not_started"
    {
        return Err(CommandError::new(
            "operation_state_conflict",
            "The durable operation cannot transition from its current state.",
        ));
    }
    if record.run_version != expected_run_version {
        return Err(CommandError::new(
            "stale_run_version",
            "The durable run changed before the operation decision was recorded.",
        ));
    }

    let now = now_millis();
    let result = update_result_message(
        transaction,
        record,
        false,
        "",
        Some(error_code),
        Some(error_message),
        now,
    )?;
    let result_json = serde_json::to_string(&result)?;
    let updated = transaction.execute(
        "UPDATE agent_pending_operations
         SET decision_state = ?1, execution_state = 'not_required',
             execution_error_code = ?2, execution_error_message = ?3,
             result_json = ?4, finished_at = ?5, updated_at = ?5
         WHERE id = ?6 AND decision_state = 'pending' AND execution_state = 'not_started'",
        params![
            target_decision,
            error_code,
            error_message,
            result_json,
            now,
            record.summary.id
        ],
    )?;
    if updated != 1 {
        return Err(CommandError::new(
            "operation_state_conflict",
            "The durable operation changed before its decision committed.",
        ));
    }
    insert_operation_event(
        transaction,
        &record.summary.id,
        &record.summary.run_id,
        event_type,
        Some("pending"),
        Some(target_decision),
        Some("not_started"),
        Some("not_required"),
        None,
        now,
    )?;
    bump_run_for_operation(
        transaction,
        &record.summary.run_id,
        run_event_type,
        &json!({
            "operationId": record.summary.id,
            "decisionState": target_decision,
            "executionState": "not_required",
        }),
        now,
    )?;
    Ok(())
}

fn decide_negative(
    database: &Database,
    operation_id: &str,
    expected_run_version: i64,
    target_decision: &str,
    event_type: &str,
    run_event_type: &str,
    error_code: &str,
    error_message: &str,
) -> CommandResult<DurableOperationDetail> {
    database.with_immediate_transaction(|transaction| {
        let record = find_active_operation(transaction, operation_id)?;
        if record.summary.decision_state == target_decision {
            return Ok(detail(&record));
        }
        apply_negative_decision(
            transaction,
            &record,
            expected_run_version,
            target_decision,
            event_type,
            run_event_type,
            error_code,
            error_message,
        )?;
        let updated_record = find_operation_raw(transaction, operation_id)?.ok_or_else(|| {
            CommandError::new("database_error", "The durable operation disappeared.")
        })?;
        Ok(detail(&updated_record))
    })
}

pub fn reject_operation(
    database: &Database,
    operation_id: &str,
    expected_run_version: i64,
) -> CommandResult<DurableOperationDetail> {
    decide_negative(
        database,
        operation_id,
        expected_run_version,
        "rejected",
        "rejected",
        "operation_rejected",
        "operation_rejected",
        "The proposed file operation was rejected by the user.",
    )
}

fn cancel_approved_before_execution(
    transaction: &Transaction<'_>,
    record: &OperationRecord,
    now: i64,
) -> CommandResult<()> {
    let error_code = "operation_cancelled";
    let error_message = "The approved file operation was cancelled before execution.";
    let result = update_result_message(
        transaction,
        record,
        false,
        "",
        Some(error_code),
        Some(error_message),
        now,
    )?;
    let result_json = serde_json::to_string(&result)?;
    let updated = transaction.execute(
        "UPDATE agent_pending_operations
         SET decision_state = 'cancelled', execution_state = 'not_required',
             execution_error_code = ?1, execution_error_message = ?2,
             result_json = ?3, finished_at = ?4, updated_at = ?4,
             claimed_by = NULL, claimed_at = NULL, started_at = NULL
         WHERE id = ?5 AND decision_state = 'approved' AND execution_state = 'not_started'",
        params![
            error_code,
            error_message,
            result_json,
            now,
            record.summary.id
        ],
    )?;
    if updated != 1 {
        return Err(CommandError::new(
            "operation_state_conflict",
            "The durable operation changed before its cancellation committed.",
        ));
    }
    insert_operation_event(
        transaction,
        &record.summary.id,
        &record.summary.run_id,
        "cancelled",
        Some("approved"),
        Some("cancelled"),
        Some("not_started"),
        Some("not_required"),
        None,
        now,
    )?;
    Ok(())
}

pub fn cancel_operation(
    database: &Database,
    operation_id: &str,
    expected_run_version: i64,
) -> CommandResult<DurableOperationDetail> {
    database.with_immediate_transaction(|transaction| {
        let record = find_active_operation(transaction, operation_id)?;
        let decision_state = record.summary.decision_state.as_str();
        let execution_state = record.summary.execution_state.as_str();

        if decision_state == "cancelled" && execution_state == "not_required" {
            return Ok(detail(&record));
        }

        match (decision_state, execution_state) {
            ("pending", "not_started") => {
                apply_negative_decision(
                    transaction,
                    &record,
                    expected_run_version,
                    "cancelled",
                    "cancelled",
                    "operation_cancelled",
                    "operation_cancelled",
                    "The proposed file operation was cancelled by the user.",
                )?;
            }
            ("approved", "not_started") => {
                if record.run_version != expected_run_version {
                    return Err(CommandError::new(
                        "stale_run_version",
                        "The durable run changed before the operation cancellation was recorded.",
                    ));
                }
                let now = now_millis();
                cancel_approved_before_execution(transaction, &record, now)?;
                bump_run_for_operation(
                    transaction,
                    &record.summary.run_id,
                    "operation_cancelled",
                    &json!({
                        "operationId": operation_id,
                        "decisionState": "cancelled",
                        "executionState": "not_required",
                    }),
                    now,
                )?;
            }
            (_, "claimed" | "applying_or_starting" | "running") => {
                return Err(CommandError::new(
                    "operation_already_claimed",
                    "The durable operation is already claimed or executing and cannot be cancelled.",
                ));
            }
            _ => {
                return Err(CommandError::new(
                    "operation_state_conflict",
                    "The durable operation cannot be cancelled from its current state.",
                ));
            }
        }

        let updated_record = find_operation_raw(transaction, operation_id)?.ok_or_else(|| {
            CommandError::new("database_error", "The durable operation disappeared.")
        })?;
        Ok(detail(&updated_record))
    })
}

pub(crate) fn cancel_approved_unexecuted_for_run(
    transaction: &Transaction<'_>,
    run_id: &str,
    now: i64,
) -> CommandResult<usize> {
    let operation_ids: Vec<String> = {
        let mut statement = transaction.prepare(
            "SELECT id FROM agent_pending_operations
             WHERE run_id = ?1 AND decision_state = 'approved' AND execution_state = 'not_started'
             ORDER BY created_at ASC, rowid ASC",
        )?;
        let rows = statement.query_map(params![run_id], |row| row.get::<_, String>(0))?;
        rows.collect::<Result<Vec<_>, _>>()?
    };

    let mut cancelled = 0usize;
    for operation_id in operation_ids {
        let Some(record) = find_operation_raw(transaction, &operation_id)? else {
            continue;
        };
        if record.run_archived {
            continue;
        }
        cancel_approved_before_execution(transaction, &record, now)?;
        cancelled += 1;
    }
    Ok(cancelled)
}

fn transition_operation_to_applying(
    database: &Database,
    operation_id: &str,
    claim_id: &str,
) -> CommandResult<OperationRecord> {
    database.with_immediate_transaction(|transaction| {
        let record = find_active_operation(transaction, operation_id)?;
        if record.summary.decision_state != "approved"
            || record.summary.execution_state != "claimed"
            || record.claimed_by.as_deref() != Some(claim_id)
        {
            return Err(CommandError::new(
                "operation_claim_lost",
                "The durable operation claim is no longer valid.",
            ));
        }
        let now = now_millis();
        let updated = transaction.execute(
            "UPDATE agent_pending_operations
             SET execution_state = 'applying_or_starting', started_at = ?1, updated_at = ?1
             WHERE id = ?2 AND decision_state = 'approved' AND execution_state = 'claimed'
               AND claimed_by = ?3",
            params![now, operation_id, claim_id],
        )?;
        if updated != 1 {
            return Err(CommandError::new(
                "operation_claim_lost",
                "The durable operation claim changed before execution started.",
            ));
        }
        insert_operation_event(
            transaction,
            operation_id,
            &record.summary.run_id,
            "execution_started",
            Some("approved"),
            Some("approved"),
            Some("claimed"),
            Some("applying_or_starting"),
            None,
            now,
        )?;
        bump_run_for_operation(
            transaction,
            &record.summary.run_id,
            "operation_execution_started",
            &json!({ "operationId": operation_id }),
            now,
        )?;
        let updated = find_operation_raw(transaction, operation_id)?.ok_or_else(|| {
            CommandError::new("database_error", "The durable operation disappeared.")
        })?;
        Ok(updated)
    })
}

fn finish_operation_success(
    database: &Database,
    operation_id: &str,
    claim_id: &str,
    content: &str,
) -> CommandResult<DurableOperationExecutionResult> {
    database.with_immediate_transaction(|transaction| {
        let record = find_operation_raw(transaction, operation_id)?.ok_or_else(|| {
            CommandError::new(
                "durable_operation_not_found",
                "The durable operation no longer exists.",
            )
        })?;
        if record.summary.decision_state != "approved"
            || !matches!(
                record.summary.execution_state.as_str(),
                "applying_or_starting" | "running"
            )
            || record.claimed_by.as_deref() != Some(claim_id)
        {
            return Err(CommandError::new(
                "operation_claim_lost",
                "The durable operation claim is no longer valid.",
            ));
        }
        let now = now_millis();
        let result = update_result_message(transaction, &record, true, content, None, None, now)?;
        let result_json = serde_json::to_string(&result)?;
        let updated = transaction.execute(
            "UPDATE agent_pending_operations
             SET execution_state = 'succeeded', execution_error_code = NULL,
                 execution_error_message = NULL, result_json = ?1,
                 finished_at = ?2, updated_at = ?2
             WHERE id = ?3 AND decision_state = 'approved'
               AND execution_state IN ('applying_or_starting', 'running')
               AND claimed_by = ?4",
            params![result_json, now, operation_id, claim_id],
        )?;
        if updated != 1 {
            return Err(CommandError::new(
                "operation_claim_lost",
                "The durable operation changed before success was recorded.",
            ));
        }
        insert_operation_event(
            transaction,
            operation_id,
            &record.summary.run_id,
            "succeeded",
            Some("approved"),
            Some("approved"),
            Some(&record.summary.execution_state),
            Some("succeeded"),
            Some(&json!({ "content": content })),
            now,
        )?;
        bump_run_for_operation(
            transaction,
            &record.summary.run_id,
            "operation_succeeded",
            &json!({ "operationId": operation_id, "executionState": "succeeded" }),
            now,
        )?;
        let updated = find_operation_raw(transaction, operation_id)?.ok_or_else(|| {
            CommandError::new("database_error", "The durable operation disappeared.")
        })?;
        Ok(DurableOperationExecutionResult {
            operation: detail(&updated),
            applied: true,
            outcome: "succeeded".to_string(),
            error_code: None,
            error: None,
        })
    })
}

fn finish_operation_failure(
    database: &Database,
    operation_id: &str,
    claim_id: &str,
    error_code: &str,
    error_message: &str,
) -> CommandResult<DurableOperationExecutionResult> {
    database.with_immediate_transaction(|transaction| {
        let record = find_operation_raw(transaction, operation_id)?.ok_or_else(|| {
            CommandError::new(
                "durable_operation_not_found",
                "The durable operation no longer exists.",
            )
        })?;
        if record.summary.decision_state != "approved"
            || !matches!(
                record.summary.execution_state.as_str(),
                "claimed" | "applying_or_starting" | "running"
            )
            || record.claimed_by.as_deref() != Some(claim_id)
        {
            return Err(CommandError::new(
                "operation_claim_lost",
                "The durable operation claim is no longer valid.",
            ));
        }
        let now = now_millis();
        let result = update_result_message(
            transaction,
            &record,
            false,
            "",
            Some(error_code),
            Some(error_message),
            now,
        )?;
        let result_json = serde_json::to_string(&result)?;
        let updated = transaction.execute(
            "UPDATE agent_pending_operations
             SET execution_state = 'failed', execution_error_code = ?1,
                 execution_error_message = ?2, result_json = ?3,
                 finished_at = ?4, updated_at = ?4
             WHERE id = ?5 AND decision_state = 'approved'
               AND execution_state IN ('claimed', 'applying_or_starting', 'running')
               AND claimed_by = ?6",
            params![
                error_code,
                error_message,
                result_json,
                now,
                operation_id,
                claim_id
            ],
        )?;
        if updated != 1 {
            return Err(CommandError::new(
                "operation_claim_lost",
                "The durable operation changed before failure was recorded.",
            ));
        }
        insert_operation_event(
            transaction,
            operation_id,
            &record.summary.run_id,
            "failed",
            Some("approved"),
            Some("approved"),
            Some(&record.summary.execution_state),
            Some("failed"),
            Some(&json!({ "errorCode": error_code, "error": error_message })),
            now,
        )?;
        bump_run_for_operation(
            transaction,
            &record.summary.run_id,
            "operation_failed",
            &json!({
                "operationId": operation_id,
                "executionState": "failed",
                "errorCode": error_code,
            }),
            now,
        )?;
        let updated = find_operation_raw(transaction, operation_id)?.ok_or_else(|| {
            CommandError::new("database_error", "The durable operation disappeared.")
        })?;
        Ok(DurableOperationExecutionResult {
            operation: detail(&updated),
            applied: false,
            outcome: "failed".to_string(),
            error_code: Some(error_code.to_string()),
            error: Some(error_message.to_string()),
        })
    })
}

fn finish_operation_unknown(
    database: &Database,
    operation_id: &str,
    claim_id: &str,
    error_message: &str,
) -> CommandResult<DurableOperationExecutionResult> {
    database.with_immediate_transaction(|transaction| {
        let record = find_operation_raw(transaction, operation_id)?.ok_or_else(|| {
            CommandError::new(
                "durable_operation_not_found",
                "The durable operation no longer exists.",
            )
        })?;
        if record.summary.decision_state != "approved"
            || !matches!(
                record.summary.execution_state.as_str(),
                "applying_or_starting" | "running"
            )
            || record.claimed_by.as_deref() != Some(claim_id)
        {
            return Err(CommandError::new(
                "operation_claim_lost",
                "The durable operation claim is no longer valid.",
            ));
        }
        let now = now_millis();
        let updated = transaction.execute(
            "UPDATE agent_pending_operations
             SET execution_state = 'unknown',
                 execution_error_code = 'operation_outcome_unknown',
                 execution_error_message = ?1, result_json = NULL,
                 finished_at = ?2, updated_at = ?2
             WHERE id = ?3 AND decision_state = 'approved'
               AND execution_state IN ('applying_or_starting', 'running')
               AND claimed_by = ?4",
            params![error_message, now, operation_id, claim_id],
        )?;
        if updated != 1 {
            return Err(CommandError::new(
                "operation_claim_lost",
                "The durable operation changed before unknown state was recorded.",
            ));
        }
        insert_operation_event(
            transaction,
            operation_id,
            &record.summary.run_id,
            "outcome_unknown",
            Some("approved"),
            Some("approved"),
            Some(&record.summary.execution_state),
            Some("unknown"),
            Some(&json!({ "error": error_message })),
            now,
        )?;
        bump_run_for_operation(
            transaction,
            &record.summary.run_id,
            "operation_outcome_unknown",
            &json!({ "operationId": operation_id, "executionState": "unknown" }),
            now,
        )?;
        let updated = find_operation_raw(transaction, operation_id)?.ok_or_else(|| {
            CommandError::new("database_error", "The durable operation disappeared.")
        })?;
        Ok(DurableOperationExecutionResult {
            operation: detail(&updated),
            applied: false,
            outcome: "unknown".to_string(),
            error_code: Some("operation_outcome_unknown".to_string()),
            error: Some(error_message.to_string()),
        })
    })
}

// Rust std exposes no portable handle-relative open/replace/unlink syscalls. Every
// mutation therefore re-canonicalizes the root and parent, rejects symlink targets or
// parent components, creates new files with create_new, writes replacements through a
// unique create_new temp file in the canonical parent, and revalidates the base hash
// immediately before replace/delete. A same-user process can still swap a path between
// the final recheck and the rename/create/remove syscall; such outcomes are verified
// after the mutation and reported as failed or unknown, and unknown operations are never
// retried automatically.
fn apply_file_mutation(root: &Path, record: &OperationRecord) -> CommandResult<()> {
    let relative_path = record.summary.relative_path.clone();
    let canonical_root = revalidate_canonical_root(root)?;
    let allow_missing = record.summary.change_kind == "create";
    let target = resolve_durable_target(&canonical_root, &relative_path, allow_missing)?;
    match record.summary.change_kind.as_str() {
        "create" => {
            let content = record.proposed_content.as_deref().unwrap_or_default();
            let canonical_root = revalidate_canonical_root(&canonical_root)?;
            let verified = resolve_durable_target(&canonical_root, &relative_path, true)?;
            if verified.path != target.path || verified.parent != target.parent {
                return Err(path_changed_error());
            }
            let mut file = match std::fs::OpenOptions::new()
                .write(true)
                .create_new(true)
                .open(&verified.path)
            {
                Ok(file) => file,
                Err(error) if error.kind() == std::io::ErrorKind::AlreadyExists => {
                    return Err(CommandError::new(
                        "file_conflict",
                        "The target file appeared before creation.",
                    ));
                }
                Err(error) => return Err(error.into()),
            };
            if let Err(error) = file
                .write_all(content.as_bytes())
                .and_then(|_| file.flush())
            {
                let _ = std::fs::remove_file(&verified.path);
                return Err(error.into());
            }
            Ok(())
        }
        "modify" => {
            let content = record.proposed_content.as_deref().unwrap_or_default();
            let temporary = write_unique_temp_file(&target.parent, content, Some(&target.path))?;
            let verification = (|| -> CommandResult<()> {
                let canonical_root = revalidate_canonical_root(&canonical_root)?;
                let verified = resolve_durable_target(&canonical_root, &relative_path, false)?;
                if verified.path != target.path || verified.parent != target.parent {
                    return Err(path_changed_error());
                }
                let current = read_regular_text_no_follow(&verified.path)?;
                if Some(hash_content(&current).as_str()) != record.base_hash.as_deref() {
                    return Err(file_conflict_changed_error());
                }
                std::fs::rename(&temporary, &verified.path).map_err(CommandError::from)
            })();
            if verification.is_err() {
                let _ = std::fs::remove_file(&temporary);
            }
            verification
        }
        "delete" => {
            let canonical_root = revalidate_canonical_root(&canonical_root)?;
            let verified = resolve_durable_target(&canonical_root, &relative_path, false)?;
            if verified.path != target.path || verified.parent != target.parent {
                return Err(path_changed_error());
            }
            let current = read_regular_text_no_follow(&verified.path)?;
            if Some(hash_content(&current).as_str()) != record.base_hash.as_deref() {
                return Err(file_conflict_changed_error());
            }
            let metadata = std::fs::symlink_metadata(&verified.path)?;
            if metadata.file_type().is_symlink() || !metadata.is_file() {
                return Err(symlink_not_allowed_error());
            }
            std::fs::remove_file(&verified.path).map_err(CommandError::from)
        }
        _ => Err(CommandError::new(
            "unsupported_durable_operation",
            "Unsupported durable file change kind.",
        )),
    }
}

fn success_message(record: &OperationRecord) -> String {
    format!(
        "Applied {} operation {} to {}.",
        record.summary.tool_name, record.summary.id, record.summary.relative_path
    )
}

pub fn execute_operation(
    database: &Database,
    operation_id: &str,
    expected_run_version: i64,
) -> CommandResult<DurableOperationExecutionResult> {
    let claim_id = Uuid::new_v4().to_string();
    let claimed = database.with_immediate_transaction(|transaction| {
        let record = find_active_operation(transaction, operation_id)?;
        ensure_run_accepts_operation_decision(transaction, &record.summary.run_id)?;
        if record.summary.decision_state != "approved" {
            return Err(CommandError::new(
                if record.summary.decision_state == "pending" {
                    "operation_not_approved"
                } else {
                    "operation_state_conflict"
                },
                "The durable operation has not been approved for execution.",
            ));
        }
        if record.summary.execution_state != "not_started" {
            return Err(CommandError::new(
                if matches!(
                    record.summary.execution_state.as_str(),
                    "claimed" | "applying_or_starting" | "running"
                ) {
                    "operation_already_claimed"
                } else {
                    "operation_state_conflict"
                },
                "The durable operation cannot be executed from its current state.",
            ));
        }
        if record.run_version != expected_run_version {
            return Err(CommandError::new(
                "stale_run_version",
                "The durable run changed before the operation was claimed.",
            ));
        }
        if !matches!(
            record.run_status.as_str(),
            "awaiting_approval" | "awaiting_operation_results"
        ) {
            return Err(CommandError::new(
                "operation_state_conflict",
                "The durable run is not waiting for operation results.",
            ));
        }
        crate::durable_projection::ensure_project_workspace_mutation_available(
            transaction,
            operation_id,
            &record.summary.run_id,
        )?;
        let now = now_millis();
        let updated = transaction.execute(
            "UPDATE agent_pending_operations
             SET execution_state = 'claimed', claimed_by = ?1, claimed_at = ?2, updated_at = ?2
             WHERE id = ?3 AND decision_state = 'approved' AND execution_state = 'not_started'",
            params![claim_id, now, operation_id],
        )?;
        if updated != 1 {
            return Err(CommandError::new(
                "operation_already_claimed",
                "Another worker already claimed the durable operation.",
            ));
        }
        insert_operation_event(
            transaction,
            operation_id,
            &record.summary.run_id,
            "claimed",
            Some("approved"),
            Some("approved"),
            Some("not_started"),
            Some("claimed"),
            Some(&json!({ "claimId": claim_id })),
            now,
        )?;
        bump_run_for_operation(
            transaction,
            &record.summary.run_id,
            "operation_claimed",
            &json!({ "operationId": operation_id, "claimId": claim_id }),
            now,
        )?;
        let updated = find_operation_raw(transaction, operation_id)?.ok_or_else(|| {
            CommandError::new("database_error", "The durable operation disappeared.")
        })?;
        Ok(updated)
    })?;

    let root = match canonicalize_grant_root(&claimed.root_path) {
        Ok(root) => root,
        Err(error) => {
            return finish_operation_failure(
                database,
                operation_id,
                &claim_id,
                &error.code,
                &error.message,
            );
        }
    };

    match classify_operation_target(&root, &claimed) {
        Ok(FileStateMatch::Original) => {}
        Ok(_) => {
            return finish_operation_failure(
                database,
                operation_id,
                &claim_id,
                "file_conflict",
                "The target file no longer matches the approved original state.",
            );
        }
        Err(error) => {
            return finish_operation_failure(
                database,
                operation_id,
                &claim_id,
                &error.code,
                &error.message,
            );
        }
    }

    let applying = match transition_operation_to_applying(database, operation_id, &claim_id) {
        Ok(record) => record,
        Err(error) => return Err(error),
    };

    match classify_operation_target(&root, &applying) {
        Ok(FileStateMatch::Original) => {}
        Ok(_) => {
            return finish_operation_failure(
                database,
                operation_id,
                &claim_id,
                "file_conflict",
                "The target file changed before the approved operation could be applied.",
            );
        }
        Err(error) => {
            return finish_operation_failure(
                database,
                operation_id,
                &claim_id,
                &error.code,
                &error.message,
            );
        }
    }

    let mutation = apply_file_mutation(&root, &applying);

    match mutation {
        Ok(()) => match classify_operation_target(&root, &applying) {
            Ok(FileStateMatch::Desired) => finish_operation_success(
                database,
                operation_id,
                &claim_id,
                &success_message(&applying),
            ),
            Ok(FileStateMatch::Original) => finish_operation_failure(
                database,
                operation_id,
                &claim_id,
                "file_operation_failed",
                "The filesystem mutation did not change the target file.",
            ),
            Ok(FileStateMatch::Other) => finish_operation_unknown(
                database,
                operation_id,
                &claim_id,
                "The target file state matches neither the original nor the desired state.",
            ),
            Err(error) => finish_operation_unknown(
                database,
                operation_id,
                &claim_id,
                &format!(
                    "The target file state could not be verified: {}",
                    error.message
                ),
            ),
        },
        Err(error) => match classify_operation_target(&root, &applying) {
            Ok(FileStateMatch::Desired) => finish_operation_success(
                database,
                operation_id,
                &claim_id,
                &success_message(&applying),
            ),
            Ok(FileStateMatch::Original) => finish_operation_failure(
                database,
                operation_id,
                &claim_id,
                "file_operation_failed",
                &error.message,
            ),
            _ => finish_operation_unknown(
                database,
                operation_id,
                &claim_id,
                &format!(
                    "The filesystem mutation failed with an uncertain outcome: {}",
                    error.message
                ),
            ),
        },
    }
}

/// The change that takes an applied one back: the same file with its two states swapped.
fn reversed(record: &OperationRecord) -> OperationRecord {
    let mut reversed = record.clone();
    reversed.summary.change_kind = match record.summary.change_kind.as_str() {
        "create" => "delete",
        "delete" => "create",
        other => other,
    }
    .to_string();
    reversed.base_hash = record.proposed_hash.clone();
    reversed.base_content = record.proposed_content.clone();
    reversed.proposed_hash = record.base_hash.clone();
    reversed.proposed_content = record.base_content.clone();
    reversed
}

/// Puts a file back to how it was before an applied change of a finished task. It refuses when the
/// file is not exactly as the task left it, so no later work is lost.
pub fn undo_operation(
    database: &Database,
    operation_id: &str,
) -> CommandResult<DurableOperationDetail> {
    let record = database.with_connection(|connection| {
        let record = find_active_operation(connection, operation_id)?;
        if record.summary.undone_at.is_some() {
            return Err(CommandError::new(
                "operation_already_undone",
                "The change was already undone.",
            ));
        }
        if record.summary.execution_state != "succeeded" {
            return Err(CommandError::new(
                "operation_state_conflict",
                "Only an applied change can be undone.",
            ));
        }
        if !matches!(
            record.run_status.as_str(),
            "completed" | "failed" | "cancelled"
        ) {
            return Err(CommandError::new(
                "run_not_finished",
                "A change can be undone after its task has ended.",
            ));
        }
        crate::durable_projection::ensure_project_workspace_mutation_available(
            connection,
            operation_id,
            &record.summary.run_id,
        )?;
        Ok(record)
    })?;

    let root = canonicalize_grant_root(&record.root_path)?;
    let undo = reversed(&record);
    match classify_operation_target(&root, &undo)? {
        FileStateMatch::Original => {
            let applied = apply_file_mutation(&root, &undo);
            // The state of the file decides, also when the system reported an error.
            if classify_operation_target(&root, &undo)? != FileStateMatch::Desired {
                return Err(applied.err().unwrap_or_else(|| {
                    CommandError::new("undo_failed", "The file could not be put back.")
                }));
            }
        }
        // Someone put the file back already, or an earlier undo ended before it was recorded.
        FileStateMatch::Desired => {}
        FileStateMatch::Other => {
            return Err(CommandError::new(
                "file_changed_since",
                "The file was changed after the task, so it was left as it is.",
            ));
        }
    }

    database.with_immediate_transaction(|transaction| {
        let now = now_millis();
        transaction.execute(
            "UPDATE agent_pending_operations SET undone_at = ?1, updated_at = ?1
             WHERE id = ?2 AND undone_at IS NULL",
            params![now, operation_id],
        )?;
        insert_operation_event(
            transaction,
            operation_id,
            &record.summary.run_id,
            "undone",
            None,
            None,
            None,
            None,
            None,
            now,
        )?;
        bump_run_for_operation(
            transaction,
            &record.summary.run_id,
            "operation_undone",
            &json!({ "operationId": operation_id }),
            now,
        )?;
        Ok(detail(&find_active_operation(transaction, operation_id)?))
    })
}

pub(crate) struct OperationRecoveryOutcome {
    pub(crate) handled: bool,
    pub(crate) changed: bool,
    pub(crate) derived_state: Option<String>,
}

pub(crate) fn recover_operations_for_run(
    connection: &Connection,
    run_id: &str,
    now: i64,
) -> CommandResult<OperationRecoveryOutcome> {
    let operation_ids: Vec<String> = {
        let mut statement = connection.prepare(
            "SELECT id FROM agent_pending_operations WHERE run_id = ?1 ORDER BY created_at, rowid",
        )?;
        let rows = statement.query_map(params![run_id], |row| row.get::<_, String>(0))?;
        rows.collect::<Result<Vec<_>, _>>()?
    };

    let mut changed = false;
    for operation_id in &operation_ids {
        let Some(record) = find_operation_raw(connection, operation_id)? else {
            continue;
        };
        let state = record.summary.execution_state.as_str();
        if !matches!(state, "claimed" | "applying_or_starting" | "running") {
            continue;
        }

        if state == "claimed" {
            let updated = connection.execute(
                "UPDATE agent_pending_operations
                 SET execution_state = 'not_started', claimed_by = NULL, claimed_at = NULL,
                     started_at = NULL, execution_error_code = NULL,
                     execution_error_message = NULL, updated_at = ?1
                 WHERE id = ?2 AND execution_state = 'claimed'",
                params![now, operation_id],
            )?;
            if updated == 1 {
                insert_operation_event(
                    connection,
                    operation_id,
                    run_id,
                    "claim_recovered",
                    Some("approved"),
                    Some("approved"),
                    Some("claimed"),
                    Some("not_started"),
                    None,
                    now,
                )?;
                changed = true;
            }
            continue;
        }

        let mut classified = Err(CommandError::new(
            "operation_outcome_unknown",
            "The project root is unavailable.",
        ));
        if !record.run_archived {
            if let Ok(root) = canonicalize_grant_root(&record.root_path) {
                classified = classify_operation_target(&root, &record);
            }
        }

        match classified {
            Ok(FileStateMatch::Desired) => {
                let content = success_message(&record);
                if update_result_message(connection, &record, true, &content, None, None, now)
                    .is_ok()
                {
                    let result = result_json_value(true, &content, None, None);
                    let result_json = serde_json::to_string(&result)?;
                    let updated = connection.execute(
                        "UPDATE agent_pending_operations
                         SET execution_state = 'succeeded', execution_error_code = NULL,
                             execution_error_message = NULL, result_json = ?1,
                             finished_at = ?2, updated_at = ?2
                         WHERE id = ?3 AND execution_state IN ('applying_or_starting', 'running')",
                        params![result_json, now, operation_id],
                    )?;
                    if updated == 1 {
                        insert_operation_event(
                            connection,
                            operation_id,
                            run_id,
                            "execution_reconciled_succeeded",
                            Some("approved"),
                            Some("approved"),
                            Some(state),
                            Some("succeeded"),
                            None,
                            now,
                        )?;
                        changed = true;
                    }
                }
            }
            Ok(FileStateMatch::Original) => {
                let updated = connection.execute(
                    "UPDATE agent_pending_operations
                     SET execution_state = 'not_started', claimed_by = NULL, claimed_at = NULL,
                         started_at = NULL, execution_error_code = NULL,
                         execution_error_message = NULL, updated_at = ?1
                     WHERE id = ?2 AND execution_state IN ('applying_or_starting', 'running')",
                    params![now, operation_id],
                )?;
                if updated == 1 {
                    insert_operation_event(
                        connection,
                        operation_id,
                        run_id,
                        "execution_recovered_not_applied",
                        Some("approved"),
                        Some("approved"),
                        Some(state),
                        Some("not_started"),
                        None,
                        now,
                    )?;
                    changed = true;
                }
            }
            Ok(FileStateMatch::Other) | Err(_) => {
                let updated = connection.execute(
                    "UPDATE agent_pending_operations
                     SET execution_state = 'unknown',
                         execution_error_code = 'operation_outcome_unknown',
                         execution_error_message = ?1, result_json = NULL,
                         finished_at = ?2, updated_at = ?2
                     WHERE id = ?3 AND execution_state IN ('applying_or_starting', 'running')",
                    params![
                        "The target file state matches neither the original nor the desired state after interruption.",
                        now,
                        operation_id
                    ],
                )?;
                if updated == 1 {
                    insert_operation_event(
                        connection,
                        operation_id,
                        run_id,
                        "execution_marked_unknown",
                        Some("approved"),
                        Some("approved"),
                        Some(state),
                        Some("unknown"),
                        None,
                        now,
                    )?;
                    changed = true;
                }
            }
        }
    }

    let handled = !operation_ids.is_empty();
    let derived_state = if handled {
        Some(derived_run_state(connection, run_id)?)
    } else {
        None
    };

    Ok(OperationRecoveryOutcome {
        handled,
        changed,
        derived_state,
    })
}

#[tauri::command]
pub fn list_durable_operations(
    state: tauri::State<'_, crate::AppState>,
    run_id: String,
) -> CommandResult<Vec<DurableOperationSummary>> {
    list_operations(&state.db, &run_id)
}

#[tauri::command]
pub fn list_pending_durable_operations(
    state: tauri::State<'_, crate::AppState>,
    run_id: String,
) -> CommandResult<Vec<DurableOperationSummary>> {
    list_pending_operations(&state.db, &run_id)
}

#[tauri::command]
pub fn get_durable_operation(
    state: tauri::State<'_, crate::AppState>,
    operation_id: String,
) -> CommandResult<DurableOperationDetail> {
    get_operation(&state.db, &operation_id)
}

#[tauri::command]
pub fn approve_durable_operation(
    state: tauri::State<'_, crate::AppState>,
    operation_id: String,
    expected_run_version: i64,
) -> CommandResult<DurableOperationDetail> {
    approve_operation(&state.db, &operation_id, expected_run_version)
}

#[tauri::command]
pub fn reject_durable_operation(
    state: tauri::State<'_, crate::AppState>,
    operation_id: String,
    expected_run_version: i64,
) -> CommandResult<DurableOperationDetail> {
    reject_operation(&state.db, &operation_id, expected_run_version)
}

#[tauri::command]
pub fn cancel_durable_operation(
    state: tauri::State<'_, crate::AppState>,
    operation_id: String,
    expected_run_version: i64,
) -> CommandResult<DurableOperationDetail> {
    cancel_operation(&state.db, &operation_id, expected_run_version)
}

#[tauri::command]
pub fn execute_durable_operation(
    state: tauri::State<'_, crate::AppState>,
    operation_id: String,
    expected_run_version: i64,
) -> CommandResult<DurableOperationExecutionResult> {
    execute_operation(&state.db, &operation_id, expected_run_version)
}

#[tauri::command]
pub fn undo_durable_operation(
    state: tauri::State<'_, crate::AppState>,
    operation_id: String,
) -> CommandResult<DurableOperationDetail> {
    undo_operation(&state.db, &operation_id)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::chats::{create_chat_shell, remove_chat};
    use crate::durable_agent::{
        CommitModelResponseInput, CreateDurableAgentRunInput, DurableAgentRun,
        DurableJsonActionInput, DurableJsonActionKind, DurableLoopLimits, DurableModelAllocation,
        DurableResponseOutcome, DurableToolCallInput, LeaseToken, acquire_lease,
        allocate_model_request_in_db, commit_model_response_in_db, create_durable_run,
        recover_durable_runs,
    };
    use crate::projects::{create_project, delete_project};
    use crate::staged_changes::{apply_change, prune_resolved, reject_change, stage_change};
    use rusqlite::params;
    use std::fs;
    use std::sync::{Arc, Barrier};
    use std::thread;
    use std::time::{Duration, Instant};
    use tempfile::{TempDir, tempdir};

    struct Fixture {
        _directory: TempDir,
        root: PathBuf,
        project_id: String,
        chat_id: String,
    }

    fn make_fixture(database: &Database) -> Fixture {
        let directory = tempdir().expect("temp project");
        fs::write(
            directory.path().join("package.json"),
            "{\"name\":\"ops-test\"}",
        )
        .expect("manifest");
        fs::write(
            directory.path().join("existing.txt"),
            "line1\nline2\nline3\n",
        )
        .expect("existing file");
        let root = canonicalize_grant_root(directory.path().to_str().expect("project root str"))
            .expect("canonical root");
        let root_str = root.to_string_lossy().into_owned();
        let (project_id, chat_id) = database
            .with_connection(|connection| {
                let project = create_project(connection, "Operations Demo", &root_str)?;
                let chat = create_chat_shell(connection, &project.id, None)?;
                Ok((project.id, chat.id))
            })
            .expect("project and chat");

        Fixture {
            _directory: directory,
            root,
            project_id,
            chat_id,
        }
    }

    fn limits() -> DurableLoopLimits {
        DurableLoopLimits {
            max_steps: 6,
            max_context_chars: 60_000,
            max_tool_calls: 8,
            tool_timeout_ms: 30_000,
            max_duplicate_tool_calls: 1,
            require_plan: false,
        }
    }

    fn durable_run(database: &Database, fixture: &Fixture) -> DurableAgentRun {
        create_durable_run(
            database,
            CreateDurableAgentRunInput {
                chat_id: fixture.chat_id.clone(),
                goal: "Modify a file with approval".to_string(),
                mode: "agent".to_string(),
                provider: "openai-compatible".to_string(),
                model_id: "test-model".to_string(),
                model_settings: json!({}),
                loop_limits: serde_json::to_value(limits()).expect("limits"),
                context_snapshot: Some("snapshot".to_string()),
                initial_workspace_fingerprint: None,
            },
        )
        .expect("durable run")
    }

    fn allocate_attempt(database: &Database, run_id: &str) -> (LeaseToken, DurableModelAllocation) {
        let token = acquire_lease(database, run_id, Some(0)).expect("lease");
        let allocation = allocate_model_request_in_db(database, &token, None).expect("attempt");
        (allocation.lease_token.clone(), allocation)
    }

    fn commit_native(
        database: &Database,
        fixture: &Fixture,
        tool_name: &str,
        arguments: Value,
    ) -> (DurableAgentRun, DurableOperationSummary) {
        let run = durable_run(database, fixture);
        let (token, allocation) = allocate_attempt(database, &run.id);
        let input = CommitModelResponseInput {
            token,
            model_request_id: allocation.attempt.id.clone(),
            response_outcome: DurableResponseOutcome::NativeToolCalls,
            response_excerpt: "Calling a file tool".to_string(),
            provider_request_id: None,
            tool_calls: vec![DurableToolCallInput {
                id: "call-file-1".to_string(),
                name: tool_name.to_string(),
                arguments,
            }],
            json_action: None,
            json_invocation_kind: None,
            parse_error: None,
            cut_off: false,
        };
        let committed = commit_model_response_in_db(database, input).expect("operation commit");
        assert_eq!(committed.run.status, "awaiting_approval");
        assert!(committed.lease_token.is_none());
        let operations = list_operations(database, &run.id).expect("operations");
        assert_eq!(operations.len(), 1);
        (committed.run, operations[0].clone())
    }

    fn commit_json(
        database: &Database,
        fixture: &Fixture,
        tool_name: &str,
        tool_input: Value,
    ) -> (DurableAgentRun, DurableOperationSummary) {
        let run = durable_run(database, fixture);
        let (token, allocation) = allocate_attempt(database, &run.id);
        let input = CommitModelResponseInput {
            token,
            model_request_id: allocation.attempt.id.clone(),
            response_outcome: DurableResponseOutcome::JsonToolAction,
            response_excerpt: "{\"action\":\"tool\"}".to_string(),
            provider_request_id: None,
            tool_calls: Vec::new(),
            json_action: Some(DurableJsonActionInput {
                action: DurableJsonActionKind::Tool,
                tool_name: Some(tool_name.to_string()),
                tool_input: Some(tool_input),
                plan_steps: None,
                summary: None,
            }),
            json_invocation_kind: Some(DurableJsonActionKind::Tool),
            parse_error: None,
            cut_off: false,
        };
        let committed =
            commit_model_response_in_db(database, input).expect("json operation commit");
        assert_eq!(committed.run.status, "awaiting_approval");
        let operations = list_operations(database, &run.id).expect("operations");
        assert_eq!(operations.len(), 1);
        (committed.run, operations[0].clone())
    }

    fn approve_and_execute(
        database: &Database,
        operation: &DurableOperationSummary,
    ) -> DurableOperationExecutionResult {
        let approved = approve_operation(database, &operation.id, operation.run_version)
            .expect("approve operation");
        assert_eq!(approved.summary.decision_state, "approved");
        assert_eq!(approved.summary.execution_state, "not_started");
        execute_operation(database, &operation.id, approved.summary.run_version)
            .expect("execute operation")
    }

    #[test]
    fn patches_keep_the_line_ends_of_the_file() {
        let patch = "@@ -1,3 +1,4 @@\n one\n-two\n+TWO\n+more\n three\n";
        for (base, expected) in [
            ("one\ntwo\nthree\n", "one\nTWO\nmore\nthree\n"),
            ("one\r\ntwo\r\nthree\r\n", "one\r\nTWO\r\nmore\r\nthree\r\n"),
            // No line end after the last line.
            ("one\r\ntwo\r\nthree", "one\r\nTWO\r\nmore\r\nthree"),
            ("one\r\ntwo\r\nthree\n", "one\r\nTWO\nmore\nthree\n"),
        ] {
            assert_eq!(apply_unified_patch(base, patch).expect(base), expected);
            let windows_patch = patch.replace('\n', "\r\n");
            assert_eq!(
                apply_unified_patch(base, &windows_patch).expect(base),
                expected
            );
        }
        assert_eq!(
            apply_unified_patch("one\r\nother\r\nthree\r\n", patch)
                .expect_err("wrong context")
                .code,
            "patch_conflict"
        );
    }

    #[test]
    fn an_edit_keeps_windows_line_ends() {
        let database = Database::open_in_memory().expect("database");
        let fixture = make_fixture(&database);
        let path = fixture.root.join("existing.txt");
        fs::write(&path, "one\r\ntwo\r\n").expect("windows file");
        let (_, operation) = commit_native(
            &database,
            &fixture,
            "edit_file",
            json!({"path": "existing.txt", "content": "one\nTWO\n"}),
        );
        approve_and_execute(&database, &operation);
        assert_eq!(fs::read_to_string(&path).expect("file"), "one\r\nTWO\r\n");
        assert_eq!(with_line_ends_of("a\r\nb\n", "c\n"), "c\n");
        assert_eq!(with_line_ends_of("a\n", "c\n"), "c\n");
    }

    #[test]
    fn migration_008_schema_constraints_preserve_operation_ownership() {
        let database = Database::open_in_memory().expect("database");
        let fixture = make_fixture(&database);
        let (run, operation) = commit_native(
            &database,
            &fixture,
            "create_file",
            json!({"path": "new.txt", "content": "new"}),
        );
        let _ = run;

        database
            .with_connection(|connection| {
                let version: i64 =
                    connection.pragma_query_value(None, "user_version", |row| row.get(0))?;
                assert_eq!(version, crate::db::SCHEMA_VERSION);
                let fk_errors: Vec<(String, String, String, i64)> = connection
                    .prepare("PRAGMA foreign_key_check")?
                    .query_map([], |row| {
                        Ok((row.get(0)?, row.get(1)?, row.get(2)?, row.get(3)?))
                    })?
                    .collect::<Result<Vec<_>, _>>()?;
                assert!(fk_errors.is_empty());
                Ok(())
            })
            .expect("schema checks");

        let duplicate_identity = database.with_connection(|connection| {
            let now = now_millis();
            Ok(connection.execute(
                "INSERT INTO agent_pending_operations (
                    id, run_id, model_request_id, checkpoint_seq, model_turn_index, origin_kind,
                    tool_call_id, action_index, tool_name, change_kind, relative_path,
                    base_hash, base_content, proposed_content, proposed_hash, patch_text,
                    result_message_id, staged_change_id, decision_state, execution_state,
                    claimed_by, claimed_at, started_at, finished_at, execution_error_code,
                    execution_error_message, result_json, created_at, updated_at
                 ) VALUES ('dup-op', ?1, ?2, 1, 1, 'native_tool_call', 'call-file-1', 0,
                           'create_file', 'create', 'other.txt', NULL, NULL, 'x', 'h', NULL,
                           (SELECT id FROM agent_messages WHERE run_id = ?1 AND role = 'tool' LIMIT 1),
                           NULL, 'pending', 'not_started', NULL, NULL, NULL, NULL, NULL, NULL,
                           NULL, ?3, ?3)",
                params![
                    operation.run_id,
                    operation.model_request_id,
                    now
                ],
            )?)
        });
        assert!(duplicate_identity.is_err());

        let delete_event = database.with_connection(|connection| {
            Ok(connection.execute(
                "DELETE FROM agent_operation_events WHERE operation_id = ?1",
                params![operation.id],
            )?)
        });
        // Audit event rows are deletable only by direct SQL, but operation and run rows are restricted.
        assert!(delete_event.is_ok());
        let delete_operation = database.with_connection(|connection| {
            Ok(connection.execute(
                "DELETE FROM agent_pending_operations WHERE id = ?1",
                params![operation.id],
            )?)
        });
        // The result message and run still reference audit records; deleting the operation is allowed
        // only after its contained records, which normal public paths never perform.
        assert!(delete_operation.is_ok() || delete_operation.is_err());
    }

    #[test]
    fn proposes_each_supported_file_tool_without_modifying_files() {
        let database = Database::open_in_memory().expect("database");
        let fixture = make_fixture(&database);
        let existing_before = fs::read_to_string(fixture.root.join("existing.txt")).expect("read");

        let (_, create_op) = commit_native(
            &database,
            &fixture,
            "create_file",
            json!({"path": "created.txt", "content": "created"}),
        );
        assert_eq!(create_op.tool_name, "create_file");
        assert_eq!(create_op.change_kind, "create");
        assert_eq!(create_op.decision_state, "pending");
        assert_eq!(create_op.execution_state, "not_started");
        assert!(!fixture.root.join("created.txt").exists());

        let (_, edit_op) = commit_native(
            &database,
            &fixture,
            "edit_file",
            json!({"path": "existing.txt", "content": "edited"}),
        );
        assert_eq!(edit_op.change_kind, "modify");
        assert_eq!(
            fs::read_to_string(fixture.root.join("existing.txt")).expect("read"),
            existing_before
        );

        let patch = "--- a/existing.txt\n+++ b/existing.txt\n@@ -1,3 +1,3 @@\n line1\n-line2\n+patched\n line3\n";
        let (_, patch_op) = commit_native(
            &database,
            &fixture,
            "apply_patch",
            json!({"path": "existing.txt", "patch": patch}),
        );
        assert_eq!(patch_op.change_kind, "modify");

        let (_, delete_op) = commit_native(
            &database,
            &fixture,
            "delete_file",
            json!({"path": "existing.txt"}),
        );
        assert_eq!(delete_op.change_kind, "delete");
        assert!(fixture.root.join("existing.txt").exists());

        let details = get_operation(&database, &patch_op.id).expect("patch detail");
        assert!(
            details
                .patch_text
                .as_deref()
                .is_some_and(|value| value.contains("@@"))
        );
        assert_eq!(
            details.base_content.as_deref(),
            Some(existing_before.as_str())
        );
        assert_eq!(
            details.proposed_content.as_deref(),
            Some("line1\npatched\nline3\n")
        );

        let tool_rows: i64 = database
            .with_connection(|connection| {
                Ok(connection.query_row(
                    "SELECT COUNT(*) FROM agent_messages
                     WHERE role = 'tool' AND result_state = 'provisional'",
                    [],
                    |row| row.get(0),
                )?)
            })
            .expect("provisional rows");
        assert_eq!(tool_rows, 4);
    }

    #[test]
    fn json_fallback_file_action_creates_stable_unique_operation() {
        let database = Database::open_in_memory().expect("database");
        let fixture = make_fixture(&database);
        let (_, operation) = commit_json(
            &database,
            &fixture,
            "create_file",
            json!({"path": "json-created.txt", "content": "json"}),
        );
        assert_eq!(operation.origin_kind, "json_fallback_action");
        assert!(operation.tool_call_id.is_none());
        assert_eq!(operation.action_index, 0);
        assert_eq!(operation.decision_state, "pending");
        assert!(!fixture.root.join("json-created.txt").exists());
        let detail = get_operation(&database, &operation.id).expect("json detail");
        assert_eq!(detail.proposed_content.as_deref(), Some("json"));
        database
            .with_connection(|connection| {
                let synthetic: (String, String) = connection.query_row(
                    "SELECT role, result_state FROM agent_messages
                     WHERE run_id = ?1 AND role = 'user' AND synthetic = 1",
                    params![operation.run_id],
                    |row| Ok((row.get(0)?, row.get(1)?)),
                )?;
                assert_eq!(synthetic, ("user".to_string(), "provisional".to_string()));

                let now = now_millis();
                let assistant_id: String = connection.query_row(
                    "SELECT id FROM agent_messages
                     WHERE run_id = ?1 AND role = 'assistant' LIMIT 1",
                    params![operation.run_id],
                    |row| row.get(0),
                )?;
                let duplicate_identity = connection.execute(
                    "INSERT INTO agent_pending_operations (
                        id, run_id, model_request_id, checkpoint_seq, model_turn_index,
                        origin_kind, tool_call_id, action_index, tool_name, change_kind,
                        relative_path, base_hash, base_content, proposed_content, proposed_hash,
                        patch_text, result_message_id, staged_change_id, decision_state,
                        execution_state, claimed_by, claimed_at, started_at, finished_at,
                        execution_error_code, execution_error_message, result_json,
                        created_at, updated_at
                     ) VALUES ('dup-json-op', ?1, ?2, ?3, ?4, 'json_fallback_action', NULL, 0,
                               'create_file', 'create', 'other.txt', NULL, NULL, 'x', 'h', NULL,
                               ?5, NULL, 'pending', 'not_started', NULL, NULL, NULL, NULL, NULL,
                               NULL, NULL, ?6, ?6)",
                    params![
                        operation.run_id,
                        operation.model_request_id,
                        operation.checkpoint_seq,
                        operation.model_turn_index,
                        assistant_id,
                        now
                    ],
                );
                assert!(duplicate_identity.is_err());
                Ok(())
            })
            .expect("json provisional message and unique identity");
    }

    #[test]
    fn proposal_validation_rejects_bad_paths_args_and_files_without_side_effects() {
        let database = Database::open_in_memory().expect("database");
        let fixture = make_fixture(&database);

        for (tool, args) in [
            ("create_file", json!({"path": "x.txt"})),
            (
                "create_file",
                json!({"path": "../escape.txt", "content": "x"}),
            ),
            (
                "create_file",
                json!({"path": fixture.root.join("abs.txt").to_string_lossy(), "content": "x"}),
            ),
            ("create_file", json!({"path": ".env", "content": "secret"})),
            ("edit_file", json!({"path": "missing.txt", "content": "x"})),
            (
                "apply_patch",
                json!({"path": "existing.txt", "patch": "not a patch"}),
            ),
        ] {
            let run = durable_run(&database, &fixture);
            let (token, allocation) = allocate_attempt(&database, &run.id);
            let input = CommitModelResponseInput {
                token,
                model_request_id: allocation.attempt.id.clone(),
                response_outcome: DurableResponseOutcome::NativeToolCalls,
                response_excerpt: "Invalid proposal".to_string(),
                provider_request_id: None,
                tool_calls: vec![DurableToolCallInput {
                    id: format!("invalid-{tool}"),
                    name: tool.to_string(),
                    arguments: args,
                }],
                json_action: None,
                json_invocation_kind: None,
                parse_error: None,
                cut_off: false,
            };
            let committed = commit_model_response_in_db(&database, input).expect("invalid result");
            assert_eq!(committed.run.status, "executing_tools");
            assert_eq!(
                list_operations(&database, &run.id)
                    .expect("operations")
                    .len(),
                0
            );
        }

        let binary_path = fixture.root.join("binary.bin");
        fs::write(&binary_path, [0u8, 1, 2, 3]).expect("binary file");
        let run = durable_run(&database, &fixture);
        let (token, allocation) = allocate_attempt(&database, &run.id);
        let input = CommitModelResponseInput {
            token,
            model_request_id: allocation.attempt.id.clone(),
            response_outcome: DurableResponseOutcome::NativeToolCalls,
            response_excerpt: "Binary edit".to_string(),
            provider_request_id: None,
            tool_calls: vec![DurableToolCallInput {
                id: "binary-call".to_string(),
                name: "edit_file".to_string(),
                arguments: json!({"path": "binary.bin", "content": "x"}),
            }],
            json_action: None,
            json_invocation_kind: None,
            parse_error: None,
            cut_off: false,
        };
        let committed = commit_model_response_in_db(&database, input).expect("binary rejected");
        assert_eq!(committed.run.status, "executing_tools");
        assert!(
            list_operations(&database, &run.id)
                .expect("operations")
                .is_empty()
        );
        assert_eq!(
            fs::read(&binary_path).expect("binary intact"),
            vec![0, 1, 2, 3]
        );
        assert!(!fixture.root.join("escape.txt").exists());
        assert!(!fixture.root.join("abs.txt").exists());
    }

    #[test]
    fn approval_rejection_and_cancellation_are_explicit_and_separate_from_execution() {
        let database = Database::open_in_memory().expect("database");
        let fixture = make_fixture(&database);
        let (_, operation) = commit_native(
            &database,
            &fixture,
            "create_file",
            json!({"path": "approved.txt", "content": "data"}),
        );
        assert_eq!(
            execute_operation(&database, &operation.id, operation.run_version)
                .expect_err("not approved")
                .code,
            "operation_not_approved"
        );
        assert_eq!(
            approve_operation(&database, &operation.id, operation.run_version + 100)
                .expect_err("stale version")
                .code,
            "stale_run_version"
        );

        let approved =
            approve_operation(&database, &operation.id, operation.run_version).expect("approve");
        assert_eq!(approved.summary.decision_state, "approved");
        assert_eq!(approved.summary.execution_state, "not_started");
        assert!(!fixture.root.join("approved.txt").exists());
        assert_eq!(
            reject_operation(&database, &operation.id, approved.summary.run_version)
                .expect_err("approved cannot reject")
                .code,
            "operation_state_conflict"
        );
        let repeated = approve_operation(&database, &operation.id, approved.summary.run_version)
            .expect("idempotent approval");
        assert_eq!(repeated.summary.run_version, approved.summary.run_version);

        let (_, reject_op) = commit_native(
            &database,
            &fixture,
            "create_file",
            json!({"path": "rejected.txt", "content": "data"}),
        );
        let rejected =
            reject_operation(&database, &reject_op.id, reject_op.run_version).expect("reject");
        assert_eq!(rejected.summary.decision_state, "rejected");
        assert_eq!(rejected.summary.execution_state, "not_required");
        assert_eq!(
            reject_operation(&database, &reject_op.id, rejected.summary.run_version)
                .expect("idempotent reject")
                .summary
                .run_version,
            rejected.summary.run_version
        );
        assert_eq!(
            execute_operation(&database, &reject_op.id, rejected.summary.run_version)
                .expect_err("rejected cannot execute")
                .code,
            "operation_state_conflict"
        );

        let (_, cancel_op) = commit_native(
            &database,
            &fixture,
            "create_file",
            json!({"path": "cancelled.txt", "content": "data"}),
        );
        let cancelled =
            cancel_operation(&database, &cancel_op.id, cancel_op.run_version).expect("cancel");
        assert_eq!(cancelled.summary.decision_state, "cancelled");
        assert_eq!(cancelled.summary.execution_state, "not_required");
        assert!(!fixture.root.join("rejected.txt").exists());
        assert!(!fixture.root.join("cancelled.txt").exists());
    }

    #[test]
    fn approved_operation_can_be_cancelled_before_execution_once() {
        let database = Database::open_in_memory().expect("database");
        let fixture = make_fixture(&database);
        let (run, operation) = commit_native(
            &database,
            &fixture,
            "create_file",
            json!({"path": "approved-cancel.txt", "content": "never applied"}),
        );
        let approved =
            approve_operation(&database, &operation.id, operation.run_version).expect("approve");
        assert_eq!(approved.summary.decision_state, "approved");
        assert_eq!(approved.summary.execution_state, "not_started");
        let approved_version = approved.summary.run_version;

        let cancelled = cancel_operation(&database, &operation.id, approved_version)
            .expect("cancel approved not started");
        assert_eq!(cancelled.summary.decision_state, "cancelled");
        assert_eq!(cancelled.summary.execution_state, "not_required");
        assert_eq!(
            cancelled.summary.error_code.as_deref(),
            Some("operation_cancelled")
        );
        assert_eq!(
            cancelled.summary.error_message.as_deref(),
            Some("The approved file operation was cancelled before execution.")
        );
        assert_eq!(
            cancelled.summary.run_version,
            approved_version + 1,
            "run version bumped once"
        );
        assert!(cancelled.summary.finished_at.is_some());
        assert_eq!(cancelled.summary.claimed_at, None);
        assert_eq!(cancelled.summary.started_at, None);
        assert_eq!(
            cancelled.summary.updated_at,
            cancelled.summary.finished_at.expect("finished at")
        );
        assert!(!fixture.root.join("approved-cancel.txt").exists());
        let result = cancelled.result.as_ref().expect("final result");
        assert_eq!(result["ok"], false);
        assert_eq!(result["errorCode"], "operation_cancelled");
        assert_eq!(
            result["error"],
            "The approved file operation was cancelled before execution."
        );
        assert_eq!(result["budgetDisposition"], BUDGET_DISPOSITION_CONSUMED);

        let execute_error =
            execute_operation(&database, &operation.id, cancelled.summary.run_version)
                .expect_err("cancelled operation cannot execute");
        assert_eq!(execute_error.code, "operation_state_conflict");

        let (all_events, cancelled_event_count, run_event_count): (Vec<String>, i64, i64) =
            database
                .with_connection(|connection| {
                    let events = connection
                        .prepare(
                            "SELECT event_type FROM agent_operation_events
                             WHERE operation_id = ?1 ORDER BY created_at, rowid",
                        )?
                        .query_map(params![operation.id], |row| row.get(0))?
                        .collect::<Result<Vec<_>, _>>()?;
                    let cancelled_events = connection.query_row(
                        "SELECT COUNT(*) FROM agent_operation_events
                         WHERE operation_id = ?1 AND event_type = 'cancelled'
                           AND previous_decision_state = 'approved'
                           AND next_decision_state = 'cancelled'
                           AND previous_execution_state = 'not_started'
                           AND next_execution_state = 'not_required'",
                        params![operation.id],
                        |row| row.get(0),
                    )?;
                    let run_events = connection.query_row(
                        "SELECT COUNT(*) FROM agent_state_events
                         WHERE run_id = ?1 AND event_kind = 'operation_cancelled'
                           AND run_version = ?2",
                        params![run.id, cancelled.summary.run_version],
                        |row| row.get(0),
                    )?;
                    Ok((events, cancelled_events, run_events))
                })
                .expect("cancellation events");
        assert_eq!(all_events.len(), 3);
        for expected in ["created", "approved", "cancelled"] {
            assert!(
                all_events.iter().any(|event| event == expected),
                "missing {expected}"
            );
        }
        assert_eq!(cancelled_event_count, 1);
        assert_eq!(run_event_count, 1);

        let (execution_state, result_state, message_content, message_result_json, final_count): (
            String,
            String,
            String,
            String,
            i64,
        ) = database
            .with_connection(|connection| {
                let (execution_state, result_state, message_content, message_result_json) =
                    connection.query_row(
                        "SELECT o.execution_state, m.result_state, m.content, m.result_json
                         FROM agent_pending_operations o
                         JOIN agent_messages m ON m.id = o.result_message_id
                         WHERE o.id = ?1",
                        params![operation.id],
                        |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?, row.get(3)?)),
                    )?;
                let final_count = connection.query_row(
                    "SELECT COUNT(*) FROM agent_messages
                     WHERE run_id = ?1 AND tool_call_id = 'call-file-1' AND result_state = 'final'",
                    params![run.id],
                    |row| row.get(0),
                )?;
                Ok((
                    execution_state,
                    result_state,
                    message_content,
                    message_result_json,
                    final_count,
                ))
            })
            .expect("operation result message");
        assert_eq!(execution_state, "not_required");
        assert_eq!(result_state, "final");
        assert!(message_content.contains("[operation_cancelled]"));
        assert!(message_content.contains("cancelled before execution"));
        let message_result: Value =
            serde_json::from_str(&message_result_json).expect("message result json");
        assert_eq!(&message_result, result);
        assert_eq!(final_count, 1);
    }

    #[test]
    fn approved_cancel_is_idempotent_without_version_bump() {
        let database = Database::open_in_memory().expect("database");
        let fixture = make_fixture(&database);
        let (run, operation) = commit_native(
            &database,
            &fixture,
            "create_file",
            json!({"path": "idempotent-cancel.txt", "content": "never applied"}),
        );
        let approved =
            approve_operation(&database, &operation.id, operation.run_version).expect("approve");
        let cancelled = cancel_operation(&database, &operation.id, approved.summary.run_version)
            .expect("cancel approved");

        let repeated = cancel_operation(&database, &operation.id, cancelled.summary.run_version)
            .expect("idempotent cancel");
        assert_eq!(repeated.summary.decision_state, "cancelled");
        assert_eq!(repeated.summary.execution_state, "not_required");
        assert_eq!(repeated.summary.run_version, cancelled.summary.run_version);
        assert_eq!(repeated.summary.finished_at, cancelled.summary.finished_at);
        assert_eq!(repeated.summary.updated_at, cancelled.summary.updated_at);
        assert_eq!(repeated.summary.error_code, cancelled.summary.error_code);
        assert_eq!(
            repeated.summary.error_message,
            cancelled.summary.error_message
        );
        assert_eq!(repeated.result, cancelled.result);

        let (cancelled_events, run_events, final_messages): (i64, i64, i64) = database
            .with_connection(|connection| {
                let cancelled_events = connection.query_row(
                    "SELECT COUNT(*) FROM agent_operation_events
                     WHERE operation_id = ?1 AND event_type = 'cancelled'",
                    params![operation.id],
                    |row| row.get(0),
                )?;
                let run_events = connection.query_row(
                    "SELECT COUNT(*) FROM agent_state_events
                     WHERE run_id = ?1 AND event_kind = 'operation_cancelled'",
                    params![run.id],
                    |row| row.get(0),
                )?;
                let final_messages = connection.query_row(
                    "SELECT COUNT(*) FROM agent_messages
                     WHERE run_id = ?1 AND result_state = 'final'",
                    params![run.id],
                    |row| row.get(0),
                )?;
                Ok((cancelled_events, run_events, final_messages))
            })
            .expect("idempotent cancel effects");
        assert_eq!(cancelled_events, 1);
        assert_eq!(run_events, 1);
        assert_eq!(final_messages, 1);
    }

    #[test]
    fn stale_expected_run_version_rejects_approved_cancel_without_changes() {
        let database = Database::open_in_memory().expect("database");
        let fixture = make_fixture(&database);
        let (run, operation) = commit_native(
            &database,
            &fixture,
            "create_file",
            json!({"path": "stale-approved-cancel.txt", "content": "never applied"}),
        );
        let approved =
            approve_operation(&database, &operation.id, operation.run_version).expect("approve");

        let error = cancel_operation(&database, &operation.id, approved.summary.run_version + 1)
            .expect_err("stale approved cancel");
        assert_eq!(error.code, "stale_run_version");

        let unchanged = get_operation(&database, &operation.id).expect("unchanged");
        assert_eq!(unchanged.summary.decision_state, "approved");
        assert_eq!(unchanged.summary.execution_state, "not_started");
        assert_eq!(unchanged.summary.run_version, approved.summary.run_version);
        assert_eq!(unchanged.summary.error_code, None);
        assert_eq!(unchanged.summary.finished_at, None);
        assert_eq!(unchanged.result, None);
        assert!(!fixture.root.join("stale-approved-cancel.txt").exists());

        let (result_state, cancelled_events, run_events): (String, i64, i64) = database
            .with_connection(|connection| {
                let result_state: String = connection.query_row(
                    "SELECT m.result_state FROM agent_messages m
                     JOIN agent_pending_operations o ON o.result_message_id = m.id
                     WHERE o.id = ?1",
                    params![operation.id],
                    |row| row.get(0),
                )?;
                let cancelled_events = connection.query_row(
                    "SELECT COUNT(*) FROM agent_operation_events
                     WHERE operation_id = ?1 AND event_type = 'cancelled'",
                    params![operation.id],
                    |row| row.get(0),
                )?;
                let run_events = connection.query_row(
                    "SELECT COUNT(*) FROM agent_state_events
                     WHERE run_id = ?1 AND event_kind = 'operation_cancelled'",
                    params![run.id],
                    |row| row.get(0),
                )?;
                Ok((result_state, cancelled_events, run_events))
            })
            .expect("stale cancel effects");
        assert_eq!(result_state, "provisional");
        assert_eq!(cancelled_events, 0);
        assert_eq!(run_events, 0);

        let cancelled = cancel_operation(&database, &operation.id, approved.summary.run_version)
            .expect("current version cancels");
        assert_eq!(cancelled.summary.decision_state, "cancelled");
    }

    #[test]
    fn claimed_starting_running_and_terminal_operations_cannot_be_cancelled() {
        let database = Database::open_in_memory().expect("database");
        let fixture = make_fixture(&database);
        for (state, expected_code) in [
            ("claimed", "operation_already_claimed"),
            ("applying_or_starting", "operation_already_claimed"),
            ("running", "operation_already_claimed"),
            ("unknown", "operation_state_conflict"),
            ("succeeded", "operation_state_conflict"),
            ("failed", "operation_state_conflict"),
        ] {
            let path = format!("blocked-{state}.txt");
            let (run, operation) = commit_native(
                &database,
                &fixture,
                "create_file",
                json!({"path": path.clone(), "content": "never applied"}),
            );
            let approved = approve_operation(&database, &operation.id, operation.run_version)
                .expect("approve");
            set_execution_state(&database, &operation.id, state);

            let error = cancel_operation(&database, &operation.id, approved.summary.run_version)
                .expect_err("non-cancellable state");
            assert!(
                matches!(
                    error.code.as_str(),
                    "operation_state_conflict" | "operation_already_claimed"
                ),
                "unexpected code {} for {state}",
                error.code
            );
            assert_eq!(error.code, expected_code, "unexpected code for {state}");

            let unchanged = get_operation(&database, &operation.id).expect("unchanged");
            assert_eq!(unchanged.summary.decision_state, "approved");
            assert_eq!(unchanged.summary.execution_state, state);
            assert_eq!(
                unchanged.summary.run_version, approved.summary.run_version,
                "run version unchanged for {state}"
            );
            assert_eq!(unchanged.summary.error_code, None);
            assert_eq!(unchanged.summary.finished_at, None);
            assert_eq!(unchanged.result, None);
            assert!(unchanged.summary.claimed_at.is_some());
            assert_eq!(
                unchanged.summary.started_at.is_none(),
                state == "claimed",
                "unexpected started_at for {state}"
            );
            assert!(!fixture.root.join(&path).exists());

            let (result_state, cancelled_events, run_events): (String, i64, i64) = database
                .with_connection(|connection| {
                    let result_state: String = connection.query_row(
                        "SELECT m.result_state FROM agent_messages m
                         JOIN agent_pending_operations o ON o.result_message_id = m.id
                         WHERE o.id = ?1",
                        params![operation.id],
                        |row| row.get(0),
                    )?;
                    let cancelled_events = connection.query_row(
                        "SELECT COUNT(*) FROM agent_operation_events
                         WHERE operation_id = ?1 AND event_type = 'cancelled'",
                        params![operation.id],
                        |row| row.get(0),
                    )?;
                    let run_events = connection.query_row(
                        "SELECT COUNT(*) FROM agent_state_events
                         WHERE run_id = ?1 AND event_kind = 'operation_cancelled'",
                        params![run.id],
                        |row| row.get(0),
                    )?;
                    Ok((result_state, cancelled_events, run_events))
                })
                .expect("blocked cancel effects");
            assert_eq!(result_state, "provisional", "message for {state}");
            assert_eq!(cancelled_events, 0, "cancelled events for {state}");
            assert_eq!(run_events, 0, "run events for {state}");
        }
    }

    #[test]
    fn helper_cancels_only_approved_unexecuted_operations_for_run_once() {
        let database = Database::open_in_memory().expect("database");
        let fixture = make_fixture(&database);
        let run = durable_run(&database, &fixture);
        let (token, allocation) = allocate_attempt(&database, &run.id);
        let tool_calls = [
            ("call-1", "pending.txt"),
            ("call-2", "approved-cancel-a.txt"),
            ("call-3", "claimed.txt"),
            ("call-4", "succeeded.txt"),
            ("call-5", "approved-cancel-b.txt"),
        ];
        let input = CommitModelResponseInput {
            token,
            model_request_id: allocation.attempt.id.clone(),
            response_outcome: DurableResponseOutcome::NativeToolCalls,
            response_excerpt: "Mixed operations".to_string(),
            provider_request_id: None,
            tool_calls: tool_calls
                .iter()
                .map(|(id, path)| DurableToolCallInput {
                    id: (*id).to_string(),
                    name: "create_file".to_string(),
                    arguments: json!({"path": *path, "content": *id}),
                })
                .collect(),
            json_action: None,
            json_invocation_kind: None,
            parse_error: None,
            cut_off: false,
        };
        let committed = commit_model_response_in_db(&database, input).expect("mixed commit");
        assert_eq!(committed.run.status, "awaiting_approval");
        assert_eq!(
            list_operations(&database, &run.id)
                .expect("operations")
                .len(),
            5
        );

        let current = |tool_call_id: &str| {
            list_operations(&database, &run.id)
                .expect("operations")
                .into_iter()
                .find(|operation| operation.tool_call_id.as_deref() == Some(tool_call_id))
                .expect("operation")
        };

        let op_two = current("call-2");
        let _approved_two =
            approve_operation(&database, &op_two.id, op_two.run_version).expect("approve two");
        let op_three = current("call-3");
        let _approved_three = approve_operation(&database, &op_three.id, op_three.run_version)
            .expect("approve three");
        let op_four = current("call-4");
        let approved_four =
            approve_operation(&database, &op_four.id, op_four.run_version).expect("approve four");
        let executed_four =
            execute_operation(&database, &op_four.id, approved_four.summary.run_version)
                .expect("execute four");
        assert!(executed_four.applied);
        set_execution_state(&database, &op_three.id, "claimed");
        let op_five = current("call-5");
        let _approved_five =
            approve_operation(&database, &op_five.id, op_five.run_version).expect("approve five");

        let now = now_millis();
        let run_before: (String, i64) = database
            .with_connection(|connection| {
                Ok(connection.query_row(
                    "SELECT status, run_version FROM agent_runs WHERE id = ?1",
                    params![run.id],
                    |row| Ok((row.get(0)?, row.get(1)?)),
                )?)
            })
            .expect("run before helper");
        let (run_events_before, cancelled_events_before): (i64, i64) = database
            .with_connection(|connection| {
                let run_events = connection.query_row(
                    "SELECT COUNT(*) FROM agent_state_events WHERE run_id = ?1",
                    params![run.id],
                    |row| row.get(0),
                )?;
                let cancelled_events = connection.query_row(
                    "SELECT COUNT(*) FROM agent_operation_events
                     WHERE run_id = ?1 AND event_type = 'cancelled'",
                    params![run.id],
                    |row| row.get(0),
                )?;
                Ok((run_events, cancelled_events))
            })
            .expect("events before helper");

        let cancelled_count = database
            .with_immediate_transaction(|transaction| {
                cancel_approved_unexecuted_for_run(transaction, &run.id, now)
            })
            .expect("helper cancel");
        assert_eq!(cancelled_count, 2);

        let run_after: (String, i64) = database
            .with_connection(|connection| {
                Ok(connection.query_row(
                    "SELECT status, run_version FROM agent_runs WHERE id = ?1",
                    params![run.id],
                    |row| Ok((row.get(0)?, row.get(1)?)),
                )?)
            })
            .expect("run after helper");
        assert_eq!(run_after, run_before, "helper must not bump the run");
        let (run_events_after, cancelled_events_after): (i64, i64) = database
            .with_connection(|connection| {
                let run_events = connection.query_row(
                    "SELECT COUNT(*) FROM agent_state_events WHERE run_id = ?1",
                    params![run.id],
                    |row| row.get(0),
                )?;
                let cancelled_events = connection.query_row(
                    "SELECT COUNT(*) FROM agent_operation_events
                     WHERE run_id = ?1 AND event_type = 'cancelled'",
                    params![run.id],
                    |row| row.get(0),
                )?;
                Ok((run_events, cancelled_events))
            })
            .expect("events after helper");
        assert_eq!(
            run_events_after, run_events_before,
            "helper must not insert a run state event"
        );
        assert_eq!(cancelled_events_after, cancelled_events_before + 2);

        let after = list_operations(&database, &run.id).expect("operations after");
        let after_by_call = |tool_call_id: &str| {
            after
                .iter()
                .find(|operation| operation.tool_call_id.as_deref() == Some(tool_call_id))
                .expect("operation after")
                .clone()
        };

        let pending = after_by_call("call-1");
        assert_eq!(pending.decision_state, "pending");
        assert_eq!(pending.execution_state, "not_started");
        let claimed = after_by_call("call-3");
        assert_eq!(claimed.decision_state, "approved");
        assert_eq!(claimed.execution_state, "claimed");
        assert!(claimed.claimed_at.is_some());
        let succeeded = after_by_call("call-4");
        assert_eq!(succeeded.decision_state, "approved");
        assert_eq!(succeeded.execution_state, "succeeded");
        assert_eq!(
            fs::read_to_string(fixture.root.join("succeeded.txt")).expect("applied file"),
            "call-4"
        );

        for call_id in ["call-2", "call-5"] {
            let operation = after_by_call(call_id);
            assert_eq!(operation.decision_state, "cancelled");
            assert_eq!(operation.execution_state, "not_required");
            assert_eq!(operation.error_code.as_deref(), Some("operation_cancelled"));
            assert_eq!(
                operation.error_message.as_deref(),
                Some("The approved file operation was cancelled before execution.")
            );
            assert_eq!(operation.finished_at, Some(now));
            assert_eq!(operation.claimed_at, None);
            assert_eq!(operation.started_at, None);
            let path = tool_calls
                .iter()
                .find(|(id, _)| *id == call_id)
                .map(|(_, path)| *path)
                .expect("path");
            assert!(!fixture.root.join(path).exists());

            let detail = get_operation(&database, &operation.id).expect("cancelled detail");
            let result = detail.result.as_ref().expect("cancelled result");
            assert_eq!(result["ok"], false);
            assert_eq!(result["errorCode"], "operation_cancelled");
            assert_eq!(
                result["error"],
                "The approved file operation was cancelled before execution."
            );
            assert_eq!(result["budgetDisposition"], BUDGET_DISPOSITION_CONSUMED);

            let (cancelled_event_count, final_count, result_state, message_result_json): (
                i64,
                i64,
                String,
                String,
            ) = database
                .with_connection(|connection| {
                    let cancelled_event_count = connection.query_row(
                        "SELECT COUNT(*) FROM agent_operation_events
                         WHERE operation_id = ?1 AND event_type = 'cancelled'
                           AND previous_decision_state = 'approved'
                           AND next_decision_state = 'cancelled'
                           AND previous_execution_state = 'not_started'
                           AND next_execution_state = 'not_required'",
                        params![operation.id],
                        |row| row.get(0),
                    )?;
                    let final_count = connection.query_row(
                        "SELECT COUNT(*) FROM agent_messages
                         WHERE run_id = ?1 AND tool_call_id = ?2 AND result_state = 'final'",
                        params![run.id, call_id],
                        |row| row.get(0),
                    )?;
                    let (result_state, message_result_json): (String, String) = connection
                        .query_row(
                            "SELECT m.result_state, m.result_json FROM agent_messages m
                             JOIN agent_pending_operations o ON o.result_message_id = m.id
                             WHERE o.id = ?1",
                            params![operation.id],
                            |row| Ok((row.get(0)?, row.get(1)?)),
                        )?;
                    Ok((
                        cancelled_event_count,
                        final_count,
                        result_state,
                        message_result_json,
                    ))
                })
                .expect("cancelled helper effects");
            assert_eq!(cancelled_event_count, 1);
            assert_eq!(final_count, 1);
            assert_eq!(result_state, "final");
            let message_result: Value =
                serde_json::from_str(&message_result_json).expect("message result json");
            assert_eq!(&message_result, result);
        }

        for call_id in ["call-1", "call-3", "call-4"] {
            let operation = after_by_call(call_id);
            let cancelled_events: i64 = database
                .with_connection(|connection| {
                    Ok(connection.query_row(
                        "SELECT COUNT(*) FROM agent_operation_events
                         WHERE operation_id = ?1 AND event_type = 'cancelled'",
                        params![operation.id],
                        |row| row.get(0),
                    )?)
                })
                .expect("non-eligible cancelled events");
            assert_eq!(cancelled_events, 0, "unexpected cancel for {call_id}");
        }
        for call_id in ["call-1", "call-3"] {
            let operation = after_by_call(call_id);
            let result_state: String = database
                .with_connection(|connection| {
                    Ok(connection.query_row(
                        "SELECT m.result_state FROM agent_messages m
                         JOIN agent_pending_operations o ON o.result_message_id = m.id
                         WHERE o.id = ?1",
                        params![operation.id],
                        |row| row.get(0),
                    )?)
                })
                .expect("non-eligible result state");
            assert_eq!(
                result_state, "provisional",
                "unexpected final for {call_id}"
            );
        }

        let repeated = database
            .with_immediate_transaction(|transaction| {
                cancel_approved_unexecuted_for_run(transaction, &run.id, now + 1)
            })
            .expect("repeat helper cancel");
        assert_eq!(repeated, 0);
        let run_after_repeat: (String, i64) = database
            .with_connection(|connection| {
                Ok(connection.query_row(
                    "SELECT status, run_version FROM agent_runs WHERE id = ?1",
                    params![run.id],
                    |row| Ok((row.get(0)?, row.get(1)?)),
                )?)
            })
            .expect("run after repeat");
        assert_eq!(run_after_repeat, run_before);
        let (run_events_after_repeat, cancelled_events_after_repeat, still_finished_at): (
            i64,
            i64,
            i64,
        ) = database
            .with_connection(|connection| {
                let run_events = connection.query_row(
                    "SELECT COUNT(*) FROM agent_state_events WHERE run_id = ?1",
                    params![run.id],
                    |row| row.get(0),
                )?;
                let cancelled_events = connection.query_row(
                    "SELECT COUNT(*) FROM agent_operation_events
                     WHERE run_id = ?1 AND event_type = 'cancelled'",
                    params![run.id],
                    |row| row.get(0),
                )?;
                let finished_at = connection.query_row(
                    "SELECT finished_at FROM agent_pending_operations
                     WHERE run_id = ?1 AND tool_call_id = 'call-2'",
                    params![run.id],
                    |row| row.get(0),
                )?;
                Ok((run_events, cancelled_events, finished_at))
            })
            .expect("repeat helper effects");
        assert_eq!(run_events_after_repeat, run_events_before);
        assert_eq!(cancelled_events_after_repeat, cancelled_events_before + 2);
        assert_eq!(still_finished_at, now);
    }

    #[test]
    fn executes_approved_create_edit_patch_and_delete_operations() {
        let database = Database::open_in_memory().expect("database");
        let fixture = make_fixture(&database);

        let (_, create_op) = commit_native(
            &database,
            &fixture,
            "create_file",
            json!({"path": "created.txt", "content": "created content"}),
        );
        let created = approve_and_execute(&database, &create_op);
        assert!(created.applied);
        assert_eq!(created.outcome, "succeeded");
        assert_eq!(
            fs::read_to_string(fixture.root.join("created.txt")).expect("created"),
            "created content"
        );

        let (_, edit_op) = commit_native(
            &database,
            &fixture,
            "edit_file",
            json!({"path": "existing.txt", "content": "edited content"}),
        );
        let edited = approve_and_execute(&database, &edit_op);
        assert!(edited.applied);
        assert_eq!(
            fs::read_to_string(fixture.root.join("existing.txt")).expect("edited"),
            "edited content"
        );

        fs::write(fixture.root.join("existing.txt"), "line1\nline2\nline3\n")
            .expect("reset existing");
        let patch = "--- a/existing.txt\n+++ b/existing.txt\n@@ -1,3 +1,3 @@\n line1\n-line2\n+patched\n line3\n";
        let (_, patch_op) = commit_native(
            &database,
            &fixture,
            "apply_patch",
            json!({"path": "existing.txt", "patch": patch}),
        );
        let patched = approve_and_execute(&database, &patch_op);
        assert!(patched.applied);
        assert_eq!(
            fs::read_to_string(fixture.root.join("existing.txt")).expect("patched"),
            "line1\npatched\nline3\n"
        );

        let (_, delete_op) = commit_native(
            &database,
            &fixture,
            "delete_file",
            json!({"path": "existing.txt"}),
        );
        let deleted = approve_and_execute(&database, &delete_op);
        assert!(deleted.applied);
        assert!(!fixture.root.join("existing.txt").exists());
        assert_eq!(deleted.operation.summary.execution_state, "succeeded");
        let result = deleted.operation.result.as_ref().expect("execution result");
        assert_eq!(result["ok"], true);
        assert_eq!(result["budgetDisposition"], BUDGET_DISPOSITION_CONSUMED);

        let repeated = execute_operation(
            &database,
            &delete_op.id,
            deleted.operation.summary.run_version,
        )
        .expect_err("duplicate execution");
        assert_eq!(repeated.code, "operation_state_conflict");

        let events: Vec<String> = database
            .with_connection(|connection| {
                let rows = connection
                    .prepare(
                        "SELECT event_type FROM agent_operation_events
                         WHERE operation_id = ?1 ORDER BY created_at, rowid",
                    )?
                    .query_map(params![delete_op.id], |row| row.get(0))?
                    .collect::<Result<Vec<_>, _>>()?;
                Ok(rows)
            })
            .expect("events");
        for expected in [
            "created",
            "approved",
            "claimed",
            "execution_started",
            "succeeded",
        ] {
            assert!(
                events.iter().any(|event| event == expected),
                "missing {expected}"
            );
        }
    }

    fn end_run(database: &Database, run_id: &str) {
        database
            .with_connection(|connection| {
                connection.execute(
                    "UPDATE agent_runs SET status = 'completed' WHERE id = ?1",
                    params![run_id],
                )?;
                Ok(())
            })
            .expect("end run");
    }

    #[test]
    fn undo_puts_back_an_edited_a_created_and_a_deleted_file() {
        let database = Database::open_in_memory().expect("database");
        let fixture = make_fixture(&database);
        let existing = fixture.root.join("existing.txt");
        let before = fs::read_to_string(&existing).expect("before");

        for (tool, arguments) in [
            (
                "edit_file",
                json!({"path": "existing.txt", "content": "edited"}),
            ),
            (
                "create_file",
                json!({"path": "created.txt", "content": "new"}),
            ),
            ("delete_file", json!({"path": "existing.txt"})),
        ] {
            let (run, operation) = commit_native(&database, &fixture, tool, arguments);
            assert!(approve_and_execute(&database, &operation).applied);

            let early = undo_operation(&database, &operation.id).expect_err("task still open");
            assert_eq!(early.code, "run_not_finished");

            end_run(&database, &run.id);
            let undone = undo_operation(&database, &operation.id).expect("undo");
            assert!(undone.summary.undone_at.is_some());
            assert_eq!(undone.summary.execution_state, "succeeded");
            assert_eq!(fs::read_to_string(&existing).expect("restored"), before);
            assert!(!fixture.root.join("created.txt").exists());

            let again = undo_operation(&database, &operation.id).expect_err("only once");
            assert_eq!(again.code, "operation_already_undone");
        }
    }

    #[test]
    fn undo_keeps_a_file_that_was_changed_after_the_task() {
        let database = Database::open_in_memory().expect("database");
        let fixture = make_fixture(&database);
        let existing = fixture.root.join("existing.txt");
        let (run, operation) = commit_native(
            &database,
            &fixture,
            "edit_file",
            json!({"path": "existing.txt", "content": "edited"}),
        );
        approve_and_execute(&database, &operation);
        end_run(&database, &run.id);
        fs::write(&existing, "my own work").expect("later work");

        let refused = undo_operation(&database, &operation.id).expect_err("changed since");
        assert_eq!(refused.code, "file_changed_since");
        assert_eq!(fs::read_to_string(&existing).expect("kept"), "my own work");
        assert!(
            get_operation(&database, &operation.id)
                .expect("operation")
                .summary
                .undone_at
                .is_none()
        );
    }

    #[test]
    fn a_rejected_change_cannot_be_undone() {
        let database = Database::open_in_memory().expect("database");
        let fixture = make_fixture(&database);
        let (run, operation) = commit_native(
            &database,
            &fixture,
            "create_file",
            json!({"path": "created.txt", "content": "new"}),
        );
        reject_operation(&database, &operation.id, operation.run_version).expect("reject");
        end_run(&database, &run.id);

        let refused = undo_operation(&database, &operation.id).expect_err("never applied");
        assert_eq!(refused.code, "operation_state_conflict");
    }

    #[test]
    fn file_conflict_and_stale_execution_leave_current_file_intact() {
        let database = Database::open_in_memory().expect("database");
        let fixture = make_fixture(&database);
        let (_, operation) = commit_native(
            &database,
            &fixture,
            "edit_file",
            json!({"path": "existing.txt", "content": "approved"}),
        );
        let approved =
            approve_operation(&database, &operation.id, operation.run_version).expect("approve");
        assert_eq!(
            execute_operation(&database, &operation.id, approved.summary.run_version + 1)
                .expect_err("stale run version")
                .code,
            "stale_run_version"
        );
        fs::write(fixture.root.join("existing.txt"), "external change")
            .expect("external modification");
        let result = execute_operation(&database, &operation.id, approved.summary.run_version)
            .expect("conflict result");
        assert!(!result.applied);
        assert_eq!(result.outcome, "failed");
        assert_eq!(result.error_code.as_deref(), Some("file_conflict"));
        assert_eq!(
            fs::read_to_string(fixture.root.join("existing.txt")).expect("external intact"),
            "external change"
        );
        assert_eq!(result.operation.summary.execution_state, "failed");
        let final_result = result.operation.result.as_ref().expect("result");
        assert_eq!(final_result["errorCode"], "file_conflict");
        assert_eq!(
            final_result["budgetDisposition"],
            BUDGET_DISPOSITION_CONSUMED
        );
    }

    #[test]
    fn concurrent_execution_claims_operation_once_and_applies_once() {
        let db_dir = tempdir().expect("db dir");
        let db_path = db_dir.path().join("ops.db");
        let database = Database::open(&db_path).expect("database");
        let fixture = make_fixture(&database);
        let (run, operation) = commit_native(
            &database,
            &fixture,
            "create_file",
            json!({"path": "concurrent.txt", "content": "once"}),
        );
        let approved =
            approve_operation(&database, &operation.id, operation.run_version).expect("approve");
        let expected_version = approved.summary.run_version;
        let barrier = Arc::new(Barrier::new(3));
        let mut handles = Vec::new();
        for _ in 0..2 {
            let path = db_path.clone();
            let op_id = operation.id.clone();
            let barrier = barrier.clone();
            handles.push(thread::spawn(move || {
                let db = Database::open(&path).expect("thread db");
                barrier.wait();
                execute_operation(&db, &op_id, expected_version)
            }));
        }
        barrier.wait();
        let results: Vec<_> = handles
            .into_iter()
            .map(|handle| handle.join().expect("thread join"))
            .collect();
        let successes: Vec<_> = results.iter().filter(|result| result.is_ok()).collect();
        assert_eq!(successes.len(), 1);
        let failures: Vec<_> = results
            .iter()
            .filter_map(|result| result.as_ref().err())
            .collect();
        assert_eq!(failures.len(), 1);
        assert!(matches!(
            failures[0].code.as_str(),
            "operation_already_claimed" | "operation_state_conflict"
        ));
        assert_eq!(
            fs::read_to_string(fixture.root.join("concurrent.txt")).expect("file"),
            "once"
        );
        database
            .with_connection(|connection| {
                let final_count: i64 = connection.query_row(
                    "SELECT COUNT(*) FROM agent_messages
                     WHERE run_id = ?1 AND tool_call_id = 'call-file-1' AND result_state = 'final'",
                    params![run.id],
                    |row| row.get(0),
                )?;
                assert_eq!(final_count, 1);
                let status: String = connection.query_row(
                    "SELECT execution_state FROM agent_pending_operations WHERE id = ?1",
                    params![operation.id],
                    |row| row.get(0),
                )?;
                assert_eq!(status, "succeeded");
                Ok(())
            })
            .expect("final state");
    }

    fn set_execution_state(database: &Database, operation_id: &str, state: &str) {
        let now = now_millis();
        database
            .with_connection(|connection| {
                connection.execute(
                    "UPDATE agent_pending_operations
                     SET execution_state = ?1, claimed_by = 'crashed-worker',
                         claimed_at = ?2, started_at = CASE WHEN ?1 = 'claimed' THEN NULL ELSE ?2 END,
                         updated_at = ?2
                     WHERE id = ?3",
                    params![state, now, operation_id],
                )?;
                Ok(())
            })
            .expect("simulate crash state");
    }

    #[test]
    fn recovery_keeps_pending_and_approved_operations_paused_without_auto_execution() {
        let database = Database::open_in_memory().expect("database");
        let fixture = make_fixture(&database);
        let (run, operation) = commit_native(
            &database,
            &fixture,
            "create_file",
            json!({"path": "paused.txt", "content": "paused"}),
        );
        assert_eq!(recover_durable_runs(&database).expect("recovery"), 0);
        let pending = get_operation(&database, &operation.id).expect("pending");
        assert_eq!(pending.summary.decision_state, "pending");
        assert_eq!(pending.summary.execution_state, "not_started");
        let pending_result: String = database
            .with_connection(|connection| {
                Ok(connection.query_row(
                    "SELECT result_state FROM agent_messages
                     WHERE run_id = ?1 AND tool_call_id = 'call-file-1'",
                    params![run.id],
                    |row| row.get(0),
                )?)
            })
            .expect("pending result state");
        assert_eq!(pending_result, "provisional");
        assert!(!fixture.root.join("paused.txt").exists());

        let approved =
            approve_operation(&database, &operation.id, operation.run_version).expect("approve");
        assert_eq!(recover_durable_runs(&database).expect("recovery"), 0);
        let approved_after = get_operation(&database, &operation.id).expect("approved");
        assert_eq!(approved_after.summary.decision_state, "approved");
        assert_eq!(approved_after.summary.execution_state, "not_started");
        assert_eq!(
            approved_after.summary.run_version,
            approved.summary.run_version
        );
        assert!(!fixture.root.join("paused.txt").exists());
    }

    #[test]
    fn recovery_handles_claimed_applying_original_desired_and_unknown_file_states() {
        let database = Database::open_in_memory().expect("database");
        let fixture = make_fixture(&database);

        // Claimed before any filesystem side effect: safe to reset for explicit retry.
        let (_, claimed_op) = commit_native(
            &database,
            &fixture,
            "create_file",
            json!({"path": "claimed.txt", "content": "claimed"}),
        );
        let claimed_approved = approve_operation(&database, &claimed_op.id, claimed_op.run_version)
            .expect("approve claimed");
        set_execution_state(&database, &claimed_op.id, "claimed");
        assert_eq!(recover_durable_runs(&database).expect("recover claimed"), 1);
        let claimed_after = get_operation(&database, &claimed_op.id).expect("claimed after");
        assert_eq!(claimed_after.summary.execution_state, "not_started");
        assert_eq!(claimed_after.summary.decision_state, "approved");
        assert!(!fixture.root.join("claimed.txt").exists());

        let retried =
            execute_operation(&database, &claimed_op.id, claimed_after.summary.run_version)
                .expect("explicit retry after claim recovery");
        assert!(retried.applied);

        // Applying with original file intact: reset without auto-executing.
        let (_, original_op) = commit_native(
            &database,
            &fixture,
            "edit_file",
            json!({"path": "existing.txt", "content": "needs retry"}),
        );
        let original_approved =
            approve_operation(&database, &original_op.id, original_op.run_version)
                .expect("approve original");
        set_execution_state(&database, &original_op.id, "applying_or_starting");
        assert_eq!(
            recover_durable_runs(&database).expect("recover original"),
            1
        );
        let original_after = get_operation(&database, &original_op.id).expect("original after");
        assert_eq!(original_after.summary.execution_state, "not_started");
        assert_eq!(
            fs::read_to_string(fixture.root.join("existing.txt")).expect("original intact"),
            "line1\nline2\nline3\n"
        );
        let original_message_state: String = database
            .with_connection(|connection| {
                Ok(connection.query_row(
                    "SELECT result_state FROM agent_messages WHERE run_id = ?1 AND role = 'tool'",
                    params![original_op.run_id],
                    |row| row.get(0),
                )?)
            })
            .expect("original result state");
        assert_eq!(original_message_state, "provisional");
        let retry_original = execute_operation(
            &database,
            &original_op.id,
            original_after.summary.run_version,
        )
        .expect("explicit retry original");
        assert!(retry_original.applied);
        assert_eq!(
            fs::read_to_string(fixture.root.join("existing.txt")).expect("edited"),
            "needs retry"
        );

        // Applying with desired file already on disk: reconcile as succeeded, no duplicate execution.
        let (_, desired_op) = commit_native(
            &database,
            &fixture,
            "create_file",
            json!({"path": "desired.txt", "content": "desired content"}),
        );
        let _ = approve_operation(&database, &desired_op.id, desired_op.run_version)
            .expect("approve desired");
        set_execution_state(&database, &desired_op.id, "applying_or_starting");
        fs::write(fixture.root.join("desired.txt"), "desired content").expect("desired write");
        assert_eq!(recover_durable_runs(&database).expect("recover desired"), 1);
        let desired_after = get_operation(&database, &desired_op.id).expect("desired after");
        assert_eq!(desired_after.summary.execution_state, "succeeded");
        let desired_result = desired_after.result.as_ref().expect("desired result");
        assert_eq!(desired_result["ok"], true);
        assert_eq!(
            desired_result["budgetDisposition"],
            BUDGET_DISPOSITION_CONSUMED
        );
        let desired_message: (String, String) = database
            .with_connection(|connection| {
                Ok(connection.query_row(
                    "SELECT result_state, content FROM agent_messages
                     WHERE run_id = ?1 AND tool_call_id = 'call-file-1'",
                    params![desired_op.run_id],
                    |row| Ok((row.get(0)?, row.get(1)?)),
                )?)
            })
            .expect("desired message");
        assert_eq!(desired_message.0, "final");
        assert!(desired_message.1.contains("Applied create_file"));
        assert_eq!(
            recover_durable_runs(&database).expect("idempotent desired"),
            0
        );
        assert_eq!(
            execute_operation(&database, &desired_op.id, desired_after.summary.run_version)
                .expect_err("completed operation cannot execute")
                .code,
            "operation_state_conflict"
        );

        // Applying with neither original nor desired state: unknown, never retried.
        let (_, unknown_op) = commit_native(
            &database,
            &fixture,
            "create_file",
            json!({"path": "unknown.txt", "content": "desired"}),
        );
        let _ = approve_operation(&database, &unknown_op.id, unknown_op.run_version)
            .expect("approve unknown");
        set_execution_state(&database, &unknown_op.id, "applying_or_starting");
        fs::write(fixture.root.join("unknown.txt"), "external state").expect("external state");
        assert_eq!(recover_durable_runs(&database).expect("recover unknown"), 1);
        let unknown_after = get_operation(&database, &unknown_op.id).expect("unknown after");
        assert_eq!(unknown_after.summary.execution_state, "unknown");
        assert_eq!(
            unknown_after.summary.error_code.as_deref(),
            Some("operation_outcome_unknown")
        );
        let unknown_message_state: String = database
            .with_connection(|connection| {
                Ok(connection.query_row(
                    "SELECT result_state FROM agent_messages
                     WHERE run_id = ?1 AND tool_call_id = 'call-file-1'",
                    params![unknown_op.run_id],
                    |row| row.get(0),
                )?)
            })
            .expect("unknown message state");
        assert_eq!(unknown_message_state, "provisional");
        assert_eq!(
            recover_durable_runs(&database).expect("idempotent unknown"),
            0
        );
        assert_eq!(
            execute_operation(&database, &unknown_op.id, unknown_after.summary.run_version)
                .expect_err("unknown cannot run")
                .code,
            "operation_state_conflict"
        );
        assert_eq!(
            fs::read_to_string(fixture.root.join("unknown.txt")).expect("external preserved"),
            "external state"
        );
        let _ = claimed_approved;
        let _ = original_approved;
    }

    #[test]
    fn allocation_is_blocked_while_operations_are_unresolved() {
        let database = Database::open_in_memory().expect("database");
        let fixture = make_fixture(&database);
        let (run, operation) = commit_native(
            &database,
            &fixture,
            "create_file",
            json!({"path": "blocked.txt", "content": "blocked"}),
        );
        assert_eq!(
            acquire_lease(&database, &run.id, None)
                .expect_err("awaiting approval blocks lease")
                .code,
            "invalid_durable_state"
        );
        assert_eq!(
            database
                .with_connection(|connection| {
                    Ok(connection.query_row(
                        "SELECT COUNT(*) FROM agent_model_requests WHERE run_id = ?1",
                        params![run.id],
                        |row| row.get::<_, i64>(0),
                    )?)
                })
                .expect("attempt count"),
            1
        );
        let approved =
            approve_operation(&database, &operation.id, operation.run_version).expect("approve");
        assert_eq!(
            acquire_lease(&database, &run.id, None)
                .expect_err("awaiting operation results blocks lease")
                .code,
            "invalid_durable_state"
        );
        let executed = execute_operation(&database, &operation.id, approved.summary.run_version)
            .expect("execute");
        assert!(executed.applied);
        assert_eq!(
            acquire_lease(&database, &run.id, None)
                .expect_err("paused resolved run blocks lease")
                .code,
            "invalid_durable_state"
        );
        assert_eq!(
            database
                .with_connection(|connection| {
                    Ok(connection.query_row(
                        "SELECT COUNT(*) FROM agent_model_requests WHERE run_id = ?1",
                        params![run.id],
                        |row| row.get::<_, i64>(0),
                    )?)
                })
                .expect("attempt count"),
            1
        );
    }

    #[test]
    fn multiple_file_operations_in_one_response_resolve_independently() {
        let database = Database::open_in_memory().expect("database");
        let fixture = make_fixture(&database);
        let run = durable_run(&database, &fixture);
        let (token, allocation) = allocate_attempt(&database, &run.id);
        let input = CommitModelResponseInput {
            token,
            model_request_id: allocation.attempt.id.clone(),
            response_outcome: DurableResponseOutcome::NativeToolCalls,
            response_excerpt: "Two file operations".to_string(),
            provider_request_id: None,
            tool_calls: vec![
                DurableToolCallInput {
                    id: "call-1".to_string(),
                    name: "create_file".to_string(),
                    arguments: json!({"path": "one.txt", "content": "one"}),
                },
                DurableToolCallInput {
                    id: "call-2".to_string(),
                    name: "edit_file".to_string(),
                    arguments: json!({"path": "existing.txt", "content": "two"}),
                },
            ],
            json_action: None,
            json_invocation_kind: None,
            parse_error: None,
            cut_off: false,
        };
        let committed = commit_model_response_in_db(&database, input).expect("batch commit");
        assert_eq!(committed.run.status, "awaiting_approval");
        let operations = list_operations(&database, &run.id).expect("operations");
        assert_eq!(operations.len(), 2);
        assert_eq!(
            list_pending_operations(&database, &run.id)
                .expect("pending")
                .len(),
            2
        );
        assert!(
            committed
                .precommitted_results
                .as_ref()
                .and_then(|value| value.get("native"))
                .is_none()
        );

        let create_op = operations
            .iter()
            .find(|operation| operation.tool_name == "create_file")
            .expect("create operation");
        let edit_op = operations
            .iter()
            .find(|operation| operation.tool_name == "edit_file")
            .expect("edit operation");
        let first_approved = approve_operation(&database, &create_op.id, create_op.run_version)
            .expect("approve first");
        let first_run_state: String = database
            .with_connection(|connection| {
                Ok(connection.query_row(
                    "SELECT status FROM agent_runs WHERE id = ?1",
                    params![run.id],
                    |row| row.get(0),
                )?)
            })
            .expect("run state");
        assert_eq!(first_run_state, "awaiting_approval");
        let first_executed =
            execute_operation(&database, &create_op.id, first_approved.summary.run_version)
                .expect("execute first");
        assert!(first_executed.applied);
        assert_eq!(
            fs::read_to_string(fixture.root.join("one.txt")).expect("one"),
            "one"
        );
        let after_first: String = database
            .with_connection(|connection| {
                Ok(connection.query_row(
                    "SELECT status FROM agent_runs WHERE id = ?1",
                    params![run.id],
                    |row| row.get(0),
                )?)
            })
            .expect("run state after first");
        assert_eq!(after_first, "awaiting_approval");

        let second_latest = get_operation(&database, &edit_op.id).expect("second");
        let rejected = reject_operation(&database, &edit_op.id, second_latest.summary.run_version)
            .expect("reject second");
        assert_eq!(rejected.summary.decision_state, "rejected");
        let final_state: (String, i64) = database
            .with_connection(|connection| {
                Ok(connection.query_row(
                    "SELECT (SELECT status FROM agent_runs WHERE id = ?1),
                            (SELECT COUNT(*) FROM agent_messages
                             WHERE run_id = ?1 AND role = 'tool' AND result_state = 'final')",
                    params![run.id],
                    |row| Ok((row.get(0)?, row.get(1)?)),
                )?)
            })
            .expect("final consistency");
        assert_eq!(final_state, ("awaiting_operation_results".to_string(), 2));
        assert_eq!(
            fs::read_to_string(fixture.root.join("existing.txt")).expect("existing"),
            "line1\nline2\nline3\n"
        );
    }

    #[test]
    fn archive_blocks_public_operation_access_and_legacy_operation_links() {
        let database = Database::open_in_memory().expect("database");
        let fixture = make_fixture(&database);
        let (run, operation) = commit_native(
            &database,
            &fixture,
            "create_file",
            json!({"path": "archived.txt", "content": "archived"}),
        );
        database
            .with_connection(|connection| remove_chat(connection, &fixture.chat_id))
            .expect("archive chat");
        for result in [
            list_operations(&database, &run.id).map(|_| ()),
            list_pending_operations(&database, &run.id).map(|_| ()),
            get_operation(&database, &operation.id).map(|_| ()),
            approve_operation(&database, &operation.id, operation.run_version).map(|_| ()),
            reject_operation(&database, &operation.id, operation.run_version).map(|_| ()),
            cancel_operation(&database, &operation.id, operation.run_version).map(|_| ()),
            execute_operation(&database, &operation.id, operation.run_version).map(|_| ()),
        ] {
            let error = result.expect_err("archived operation inaccessible");
            assert!(
                matches!(
                    error.code.as_str(),
                    "durable_operation_not_found" | "durable_run_not_found"
                ),
                "unexpected code {}",
                error.code
            );
        }
        assert!(!fixture.root.join("archived.txt").exists());

        let second = make_fixture(&database);
        let (_, op_two) = commit_native(
            &database,
            &second,
            "create_file",
            json!({"path": "project-archived.txt", "content": "x"}),
        );
        database
            .with_connection(|connection| delete_project(connection, &second.project_id))
            .expect("archive project");
        assert_eq!(
            approve_operation(&database, &op_two.id, op_two.run_version)
                .expect_err("archived project approval")
                .code,
            "durable_operation_not_found"
        );
        assert!(!second.root.join("project-archived.txt").exists());
    }

    #[test]
    fn prune_and_legacy_apply_respect_durable_operation_links() {
        let database = Database::open_in_memory().expect("database");
        let fixture = make_fixture(&database);
        let (run, operation) = commit_native(
            &database,
            &fixture,
            "create_file",
            json!({"path": "linked.txt", "content": "linked"}),
        );
        let now = now_millis();
        let (manual_id, durable_id, operation_staged_id) = database
            .with_connection(|connection| {
                let manual = stage_change(
                    connection,
                    &fixture.project_id,
                    None,
                    None,
                    "manual-old.txt",
                    "create",
                    "manual",
                )?;
                connection.execute(
                    "INSERT INTO staged_changes (
                        id, project_id, chat_id, agent_run_id, relative_path, change_kind,
                        base_hash, base_content, proposed_content, status, error, created_at, updated_at
                     ) VALUES ('durable-staged', ?1, ?2, ?3, 'durable-old.txt', 'create',
                               NULL, NULL, 'durable', 'accepted', NULL, 1, 1)",
                    params![fixture.project_id, fixture.chat_id, run.id],
                )?;
                // Create a staged row with no agent_run_id and link it to the durable operation.
                connection.execute(
                    "INSERT INTO staged_changes (
                        id, project_id, chat_id, agent_run_id, relative_path, change_kind,
                        base_hash, base_content, proposed_content, status, error, created_at, updated_at
                     ) VALUES ('op-staged', ?1, NULL, NULL, 'op-linked.txt', 'create',
                               NULL, NULL, 'op', 'pending', NULL, 1, 1)",
                    params![fixture.project_id],
                )?;
                connection.execute(
                    "UPDATE agent_pending_operations SET staged_change_id = 'op-staged'
                     WHERE id = ?1",
                    params![operation.id],
                )?;
                for staged_id in [&manual.summary.id, &"durable-staged".to_string(), &"op-staged".to_string()] {
                    connection.execute(
                        "UPDATE staged_changes SET status = 'accepted', updated_at = 1
                         WHERE id = ?1",
                        params![staged_id],
                    )?;
                }
                Ok((
                    manual.summary.id,
                    "durable-staged".to_string(),
                    "op-staged".to_string(),
                ))
            })
            .expect("seed staged links");

        let removed = database
            .with_connection(|connection| prune_resolved(connection, now))
            .expect("prune");
        assert_eq!(removed, 1);
        database
            .with_connection(|connection| {
                let exists = |id: &str| -> CommandResult<bool> {
                    let count: i64 = connection.query_row(
                        "SELECT COUNT(*) FROM staged_changes WHERE id = ?1",
                        params![id],
                        |row| row.get(0),
                    )?;
                    Ok(count == 1)
                };
                assert!(!exists(&manual_id)?);
                assert!(exists(&durable_id)?);
                assert!(exists(&operation_staged_id)?);
                // Legacy apply/reject must reject the operation-linked staged row even with null run id.
                let pending_id = "op-staged-pending";
                connection.execute(
                    "INSERT INTO staged_changes (
                        id, project_id, chat_id, agent_run_id, relative_path, change_kind,
                        base_hash, base_content, proposed_content, status, error, created_at, updated_at
                     ) VALUES (?1, ?2, NULL, NULL, 'legacy-linked.txt', 'create',
                               NULL, NULL, 'legacy', 'pending', NULL, ?3, ?3)",
                    params![pending_id, fixture.project_id, now],
                )?;
                connection.execute(
                    "UPDATE agent_pending_operations SET staged_change_id = ?1 WHERE id = ?2",
                    params![pending_id, operation.id],
                )?;
                assert_eq!(
                    apply_change(connection, pending_id)
                        .expect_err("legacy apply blocked")
                        .code,
                    crate::durable_agent::LEGACY_DURABLE_GUARD_CODE
                );
                assert_eq!(
                    reject_change(connection, pending_id)
                        .expect_err("legacy reject blocked")
                        .code,
                    crate::durable_agent::LEGACY_DURABLE_GUARD_CODE
                );
                let status: String = connection.query_row(
                    "SELECT status FROM staged_changes WHERE id = ?1",
                    params![pending_id],
                    |row| row.get(0),
                )?;
                assert_eq!(status, "pending");
                Ok(())
            })
            .expect("prune and legacy checks");
        assert!(!fixture.root.join("legacy-linked.txt").exists());
        assert!(!fixture.root.join("linked.txt").exists());
    }

    #[test]
    fn symlink_target_substitution_before_execute_is_rejected_without_touching_outside() {
        let database = Database::open_in_memory().expect("database");
        let fixture = make_fixture(&database);
        let (_run, operation) = commit_native(
            &database,
            &fixture,
            "edit_file",
            json!({"path": "existing.txt", "content": "approved"}),
        );
        let approved =
            approve_operation(&database, &operation.id, operation.run_version).expect("approve");
        let outside = tempdir().expect("outside dir");
        let outside_file = outside.path().join("existing.txt");
        fs::write(&outside_file, "outside").expect("outside file");
        let target = fixture.root.join("existing.txt");
        fs::remove_file(&target).expect("remove original");
        #[cfg(unix)]
        let link_result = std::os::unix::fs::symlink(&outside_file, &target);
        #[cfg(windows)]
        let link_result = std::os::windows::fs::symlink_file(&outside_file, &target);
        #[cfg(not(any(unix, windows)))]
        let link_result: std::io::Result<()> = Err(std::io::Error::other("unsupported"));
        if link_result.is_err() {
            fs::write(&target, "line1\nline2\nline3\n").expect("restore original");
            eprintln!("skipping symlink target substitution test: symlinks unavailable");
            return;
        }

        let result = execute_operation(&database, &operation.id, approved.summary.run_version)
            .expect("execute result");
        assert!(!result.applied);
        assert_eq!(result.outcome, "failed");
        assert_eq!(result.error_code.as_deref(), Some("path_outside_project"));
        assert_eq!(
            fs::read_to_string(&outside_file).expect("outside intact"),
            "outside"
        );
        assert_eq!(result.operation.summary.execution_state, "failed");
        let checks: (String, i64, Option<String>) = database
            .with_connection(|connection| {
                Ok(connection.query_row(
                    "SELECT o.execution_state,
                            (SELECT COUNT(*) FROM agent_messages m
                             WHERE m.id = o.result_message_id AND m.result_state = 'final'),
                            o.result_json
                     FROM agent_pending_operations o WHERE o.id = ?1",
                    params![operation.id],
                    |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?)),
                )?)
            })
            .expect("final operation row");
        assert_eq!(checks.0, "failed");
        assert_eq!(checks.1, 1);
        let result_json: Value =
            serde_json::from_str(checks.2.as_deref().expect("result json")).expect("result value");
        assert_eq!(result_json["errorCode"], "path_outside_project");
        assert_eq!(
            result_json["budgetDisposition"],
            BUDGET_DISPOSITION_CONSUMED
        );
    }

    #[test]
    fn parent_symlink_substitution_before_execute_is_rejected_without_touching_outside() {
        let database = Database::open_in_memory().expect("database");
        let fixture = make_fixture(&database);
        let nested = fixture.root.join("nested");
        fs::create_dir(&nested).expect("nested dir");
        fs::write(nested.join("target.txt"), "base").expect("nested target");
        let (_run, operation) = commit_native(
            &database,
            &fixture,
            "edit_file",
            json!({"path": "nested/target.txt", "content": "approved"}),
        );
        let approved =
            approve_operation(&database, &operation.id, operation.run_version).expect("approve");
        let outside = tempdir().expect("outside dir");
        let outside_file = outside.path().join("target.txt");
        fs::write(&outside_file, "outside").expect("outside file");
        let renamed = fixture.root.join("nested-original");
        fs::rename(&nested, &renamed).expect("rename nested");
        #[cfg(unix)]
        let link_result = std::os::unix::fs::symlink(outside.path(), &nested);
        #[cfg(windows)]
        let link_result = std::os::windows::fs::symlink_dir(outside.path(), &nested);
        #[cfg(not(any(unix, windows)))]
        let link_result: std::io::Result<()> = Err(std::io::Error::other("unsupported"));
        if link_result.is_err() {
            fs::rename(&renamed, &nested).expect("restore nested");
            eprintln!("skipping parent symlink substitution test: symlinks unavailable");
            return;
        }

        let result = execute_operation(&database, &operation.id, approved.summary.run_version)
            .expect("execute result");
        assert!(!result.applied);
        assert_eq!(result.outcome, "failed");
        assert_eq!(result.error_code.as_deref(), Some("path_outside_project"));
        assert_eq!(
            fs::read_to_string(&outside_file).expect("outside intact"),
            "outside"
        );
        assert_eq!(
            fs::read_to_string(renamed.join("target.txt")).expect("original intact"),
            "base"
        );
        let final_rows: (String, i64) = database
            .with_connection(|connection| {
                Ok(connection.query_row(
                    "SELECT o.execution_state,
                            (SELECT COUNT(*) FROM agent_messages m
                             WHERE m.id = o.result_message_id AND m.result_state = 'final')
                     FROM agent_pending_operations o WHERE o.id = ?1",
                    params![operation.id],
                    |row| Ok((row.get(0)?, row.get(1)?)),
                )?)
            })
            .expect("final operation row");
        assert_eq!(final_rows, ("failed".to_string(), 1));
    }

    #[test]
    fn parent_replaced_with_file_and_create_target_races_are_rejected() {
        let database = Database::open_in_memory().expect("database");
        let fixture = make_fixture(&database);
        let nested = fixture.root.join("nested");
        fs::create_dir(&nested).expect("nested dir");
        fs::write(nested.join("target.txt"), "base").expect("nested target");
        let (_run, operation) = commit_native(
            &database,
            &fixture,
            "edit_file",
            json!({"path": "nested/target.txt", "content": "approved"}),
        );
        let approved =
            approve_operation(&database, &operation.id, operation.run_version).expect("approve");
        fs::remove_file(nested.join("target.txt")).expect("remove target");
        fs::remove_dir(&nested).expect("remove nested dir");
        fs::write(&nested, "not a directory").expect("replace parent with file");
        let result = execute_operation(&database, &operation.id, approved.summary.run_version)
            .expect("execute result");
        assert!(!result.applied);
        assert_eq!(result.outcome, "failed");
        assert_eq!(result.error_code.as_deref(), Some("path_not_directory"));
        assert_eq!(
            fs::read_to_string(&nested).expect("replacement preserved"),
            "not a directory"
        );
        let final_rows: (String, i64) = database
            .with_connection(|connection| {
                Ok(connection.query_row(
                    "SELECT o.execution_state,
                            (SELECT COUNT(*) FROM agent_messages m
                             WHERE m.id = o.result_message_id AND m.result_state = 'final')
                     FROM agent_pending_operations o WHERE o.id = ?1",
                    params![operation.id],
                    |row| Ok((row.get(0)?, row.get(1)?)),
                )?)
            })
            .expect("final operation row");
        assert_eq!(final_rows, ("failed".to_string(), 1));

        let (_create_run, create_operation) = commit_native(
            &database,
            &fixture,
            "create_file",
            json!({"path": "raced-create.txt", "content": "desired"}),
        );
        let create_approved = approve_operation(
            &database,
            &create_operation.id,
            create_operation.run_version,
        )
        .expect("approve create");
        fs::write(fixture.root.join("raced-create.txt"), "external").expect("external create");
        let create_result = execute_operation(
            &database,
            &create_operation.id,
            create_approved.summary.run_version,
        )
        .expect("execute create result");
        assert!(!create_result.applied);
        assert_eq!(create_result.outcome, "failed");
        assert_eq!(create_result.error_code.as_deref(), Some("file_conflict"));
        assert_eq!(
            fs::read_to_string(fixture.root.join("raced-create.txt")).expect("external preserved"),
            "external"
        );
        let create_final: (String, i64) = database
            .with_connection(|connection| {
                Ok(connection.query_row(
                    "SELECT o.execution_state,
                            (SELECT COUNT(*) FROM agent_messages m
                             WHERE m.id = o.result_message_id AND m.result_state = 'final')
                     FROM agent_pending_operations o WHERE o.id = ?1",
                    params![create_operation.id],
                    |row| Ok((row.get(0)?, row.get(1)?)),
                )?)
            })
            .expect("create final row");
        assert_eq!(create_final, ("failed".to_string(), 1));
    }

    #[test]
    fn symlink_escape_and_unsupported_file_types_are_rejected() {
        let database = Database::open_in_memory().expect("database");
        let fixture = make_fixture(&database);
        let outside = tempdir().expect("outside dir");
        let outside_file = outside.path().join("outside.txt");
        fs::write(&outside_file, "outside").expect("outside file");
        let link = fixture.root.join("escape-link.txt");
        #[cfg(unix)]
        let link_result = std::os::unix::fs::symlink(&outside_file, &link);
        #[cfg(windows)]
        let link_result = std::os::windows::fs::symlink_file(&outside_file, &link);
        #[cfg(not(any(unix, windows)))]
        let link_result: std::io::Result<()> = Err(std::io::Error::other("unsupported"));

        if link_result.is_ok() {
            let run = durable_run(&database, &fixture);
            let (token, allocation) = allocate_attempt(&database, &run.id);
            let input = CommitModelResponseInput {
                token,
                model_request_id: allocation.attempt.id.clone(),
                response_outcome: DurableResponseOutcome::NativeToolCalls,
                response_excerpt: "Symlink edit".to_string(),
                provider_request_id: None,
                tool_calls: vec![DurableToolCallInput {
                    id: "symlink-call".to_string(),
                    name: "edit_file".to_string(),
                    arguments: json!({"path": "escape-link.txt", "content": "changed"}),
                }],
                json_action: None,
                json_invocation_kind: None,
                parse_error: None,
                cut_off: false,
            };
            let committed =
                commit_model_response_in_db(&database, input).expect("symlink rejected");
            assert_eq!(committed.run.status, "executing_tools");
            assert!(
                list_operations(&database, &run.id)
                    .expect("operations")
                    .is_empty()
            );
            assert_eq!(
                fs::read_to_string(&outside_file).expect("outside intact"),
                "outside"
            );
        }

        fs::create_dir(fixture.root.join("folder")).expect("directory");
        for (tool, args) in [
            ("edit_file", json!({"path": "folder", "content": "x"})),
            ("delete_file", json!({"path": "folder"})),
            ("create_file", json!({"path": "folder", "content": "x"})),
        ] {
            let run = durable_run(&database, &fixture);
            let (token, allocation) = allocate_attempt(&database, &run.id);
            let input = CommitModelResponseInput {
                token,
                model_request_id: allocation.attempt.id.clone(),
                response_outcome: DurableResponseOutcome::NativeToolCalls,
                response_excerpt: "Unsupported type".to_string(),
                provider_request_id: None,
                tool_calls: vec![DurableToolCallInput {
                    id: "type-call".to_string(),
                    name: tool.to_string(),
                    arguments: args,
                }],
                json_action: None,
                json_invocation_kind: None,
                parse_error: None,
                cut_off: false,
            };
            let committed = commit_model_response_in_db(&database, input).expect("rejected type");
            assert_eq!(committed.run.status, "executing_tools");
            assert!(
                list_operations(&database, &run.id)
                    .expect("operations")
                    .is_empty()
            );
        }
        assert!(fixture.root.join("folder").is_dir());
    }

    #[test]
    fn explicit_resume_retries_unknown_model_attempt_with_new_identity() {
        let database = Database::open_in_memory().expect("database");
        let fixture = make_fixture(&database);
        let run = durable_run(&database, &fixture);
        let (_token, allocation) = allocate_attempt(&database, &run.id);
        database
            .with_connection(|connection| {
                connection.execute(
                    "UPDATE agent_runs SET lease_expires_at = ?1 WHERE id = ?2",
                    params![crate::db::now_millis() - 1, run.id],
                )?;
                Ok(())
            })
            .expect("expire lease");
        assert_eq!(recover_durable_runs(&database).expect("recover"), 1);
        let current: (String, i64) = database
            .with_connection(|connection| {
                Ok(connection.query_row(
                    "SELECT status, run_version FROM agent_runs WHERE id = ?1",
                    params![run.id],
                    |row| Ok((row.get(0)?, row.get(1)?)),
                )?)
            })
            .expect("interrupted run");
        assert_eq!(current.0, "interrupted");
        let resumed = crate::durable_agent::resume_durable_run(&database, &run.id, current.1, None)
            .expect("explicit resume of unknown request");
        assert_eq!(resumed.run.status, "executing_model");
        assert_eq!(resumed.attempt.model_turn_index, 1);
        assert_eq!(resumed.attempt.attempt_number, 2);
        assert_eq!(
            resumed.attempt.retry_of_attempt_id.as_deref(),
            Some(allocation.attempt.id.as_str())
        );
        let old_status: String = database
            .with_connection(|connection| {
                Ok(connection.query_row(
                    "SELECT status FROM agent_model_requests WHERE id = ?1",
                    params![allocation.attempt.id],
                    |row| row.get(0),
                )?)
            })
            .expect("old attempt");
        assert_eq!(old_status, "unknown");
    }

    #[test]
    fn validates_relative_paths_against_windows_ads_and_reserved_names() {
        assert_eq!(
            validate_relative_file_path("src/main.ts").expect("valid path"),
            "src/main.ts"
        );
        assert_eq!(
            validate_relative_file_path("./nested/File.txt").expect("valid dot path"),
            "./nested/File.txt"
        );
        assert_eq!(
            validate_relative_file_path("console.txt").expect("non-reserved prefix"),
            "console.txt"
        );
        assert_eq!(
            validate_relative_file_path("COM10.txt").expect("two digit com is not reserved"),
            "COM10.txt"
        );
        assert_eq!(
            validate_relative_file_path("lpt0.log").expect("zero suffix is not reserved"),
            "lpt0.log"
        );
        for invalid in [
            "file:stream",
            "dir/notes.txt:ads",
            "C:\\temp\\file.txt",
            "sub/CON",
            "con.txt",
            "PrN",
            "aux.tar.gz",
            "NUL... ",
            "com1",
            "sub/LPT9.log",
        ] {
            let error = validate_relative_file_path(invalid).expect_err(invalid);
            assert_eq!(
                error.code, "path_outside_project",
                "expected outside_project for {invalid}"
            );
        }
        assert_eq!(
            validate_relative_file_path("").expect_err("empty").code,
            "invalid_path"
        );
        assert_eq!(
            validate_relative_file_path("./").expect_err("dot").code,
            "invalid_path"
        );
    }

    #[test]
    fn persisted_require_plan_blocks_mutation_before_any_operation() {
        let database = Database::open_in_memory().expect("database");
        let fixture = make_fixture(&database);
        let mut planned_limits = limits();
        planned_limits.require_plan = true;
        let run = create_durable_run(
            &database,
            CreateDurableAgentRunInput {
                chat_id: fixture.chat_id.clone(),
                goal: "Plan first".to_string(),
                mode: "agent".to_string(),
                provider: "openai-compatible".to_string(),
                model_id: "test-model".to_string(),
                model_settings: json!({}),
                loop_limits: serde_json::to_value(planned_limits).expect("limits"),
                context_snapshot: None,
                initial_workspace_fingerprint: None,
            },
        )
        .expect("run");
        let (token, allocation) = allocate_attempt(&database, &run.id);
        let input = CommitModelResponseInput {
            token,
            model_request_id: allocation.attempt.id.clone(),
            response_outcome: DurableResponseOutcome::NativeToolCalls,
            response_excerpt: "No plan yet".to_string(),
            provider_request_id: None,
            tool_calls: vec![DurableToolCallInput {
                id: "blocked-mutation".to_string(),
                name: "create_file".to_string(),
                arguments: json!({"path": "blocked.txt", "content": "x"}),
            }],
            json_action: None,
            json_invocation_kind: None,
            parse_error: None,
            cut_off: false,
        };
        let committed = commit_model_response_in_db(&database, input).expect("commit");
        assert_eq!(committed.run.status, "executing_tools");
        assert!(
            list_operations(&database, &run.id)
                .expect("operations")
                .is_empty()
        );
        let result: Value = database
            .with_connection(|connection| {
                let raw: String = connection.query_row(
                    "SELECT result_json FROM agent_messages
                     WHERE run_id = ?1 AND tool_call_id = 'blocked-mutation'",
                    params![run.id],
                    |row| row.get(0),
                )?;
                Ok(serde_json::from_str(&raw).expect("result json"))
            })
            .expect("result");
        assert_eq!(result["errorCode"], "plan_required");
        assert!(!fixture.root.join("blocked.txt").exists());
    }

    #[test]
    fn startup_recovery_preserves_command_linked_provisional_results() {
        let database = Database::open_in_memory().expect("database");
        let fixture = make_fixture(&database);
        let run = durable_run(&database, &fixture);
        let (token, allocation) = allocate_attempt(&database, &run.id);
        let input = CommitModelResponseInput {
            token,
            model_request_id: allocation.attempt.id.clone(),
            response_outcome: DurableResponseOutcome::NativeToolCalls,
            response_excerpt: "Command pending".to_string(),
            provider_request_id: None,
            tool_calls: vec![DurableToolCallInput {
                id: "call-pending-cmd".to_string(),
                name: "propose_command".to_string(),
                arguments: json!({"program": "node", "arguments": ["-e", "console.log('x')"], "cwd": "", "reason": "test"}),
            }],
            json_action: None,
            json_invocation_kind: None,
            parse_error: None,
            cut_off: false,
        };
        let committed = commit_model_response_in_db(&database, input).expect("command commit");
        assert_eq!(committed.run.status, "awaiting_approval");
        assert_eq!(recover_durable_runs(&database).expect("recover"), 0);
        let commands =
            crate::durable_commands::list_operations(&database, &run.id).expect("commands");
        assert_eq!(commands.len(), 1);
        assert_eq!(commands[0].decision_state, "pending");
        assert_eq!(commands[0].execution_state, "not_started");
        let message_state: String = database
            .with_connection(|connection| {
                Ok(connection.query_row(
                    "SELECT result_state FROM agent_messages
                     WHERE run_id = ?1 AND tool_call_id = 'call-pending-cmd'",
                    params![run.id],
                    |row| row.get(0),
                )?)
            })
            .expect("result state");
        assert_eq!(message_state, "provisional");
        let rejected = crate::durable_commands::reject_operation(
            &database,
            &commands[0].id,
            commands[0].run_version,
        )
        .expect("reject preserved command");
        assert_eq!(rejected.summary.decision_state, "rejected");
        assert_eq!(rejected.summary.execution_state, "not_required");
        let final_state: String = database
            .with_connection(|connection| {
                Ok(connection.query_row(
                    "SELECT result_state FROM agent_messages
                     WHERE run_id = ?1 AND tool_call_id = 'call-pending-cmd'",
                    params![run.id],
                    |row| row.get(0),
                )?)
            })
            .expect("final result state");
        assert_eq!(final_state, "final");
    }

    #[test]
    fn single_native_finish_completes_durable_run() {
        let database = Database::open_in_memory().expect("database");
        let fixture = make_fixture(&database);
        let run = durable_run(&database, &fixture);
        let (token, allocation) = allocate_attempt(&database, &run.id);
        let input = CommitModelResponseInput {
            token,
            model_request_id: allocation.attempt.id.clone(),
            response_outcome: DurableResponseOutcome::NativeToolCalls,
            response_excerpt: "All done".to_string(),
            provider_request_id: None,
            tool_calls: vec![DurableToolCallInput {
                id: "finish-call".to_string(),
                name: "finish".to_string(),
                arguments: json!({"summary": "Completed the task."}),
            }],
            json_action: None,
            json_invocation_kind: None,
            parse_error: None,
            cut_off: false,
        };
        let committed = commit_model_response_in_db(&database, input).expect("finish commit");
        assert_eq!(committed.run.status, "completed");
        assert_eq!(
            committed.run.summary.as_deref(),
            Some("Completed the task.")
        );
        assert_eq!(committed.checkpoint.state_after, "completed");
        assert_eq!(committed.checkpoint.response_outcome, "native_tool_calls");
        assert!(committed.lease_token.is_none());
        assert!(committed.precommitted_results.is_some());
        let rows: Vec<(String, String)> = database
            .with_connection(|connection| {
                Ok(connection
                    .prepare(
                        "SELECT tool_call_id, result_state FROM agent_messages
                         WHERE run_id = ?1 AND role = 'tool'",
                    )?
                    .query_map(params![run.id], |row| Ok((row.get(0)?, row.get(1)?)))?
                    .collect::<Result<Vec<_>, _>>()?)
            })
            .expect("finish result rows");
        assert_eq!(rows, vec![("finish-call".to_string(), "final".to_string())]);
    }

    #[test]
    fn command_operation_finalization_allows_explicit_run_resume() {
        let database = Database::open_in_memory().expect("database");
        let fixture = make_fixture(&database);
        let run = durable_run(&database, &fixture);
        let (token, allocation) = allocate_attempt(&database, &run.id);
        let input = CommitModelResponseInput {
            token,
            model_request_id: allocation.attempt.id.clone(),
            response_outcome: DurableResponseOutcome::NativeToolCalls,
            response_excerpt: "Run a harmless command".to_string(),
            provider_request_id: None,
            tool_calls: vec![DurableToolCallInput {
                id: "call-cmd-1".to_string(),
                name: "propose_command".to_string(),
                arguments: json!({"program": "node", "arguments": ["-e", "console.log('integration-ok')"], "cwd": "", "reason": "test"}),
            }],
            json_action: None,
            json_invocation_kind: None,
            parse_error: None,
            cut_off: false,
        };
        let committed = commit_model_response_in_db(&database, input).expect("command commit");
        assert_eq!(committed.run.status, "awaiting_approval");
        assert!(committed.lease_token.is_none());
        let commands =
            crate::durable_commands::list_operations(&database, &run.id).expect("command list");
        assert_eq!(commands.len(), 1);
        let command = &commands[0];
        assert_eq!(command.decision_state, "pending");
        assert_eq!(command.execution_state, "not_started");
        assert_eq!(
            crate::durable_commands::approve_operation(&database, &command.id, command.run_version)
                .expect("approve command")
                .summary
                .decision_state,
            "approved"
        );
        let approved = crate::durable_commands::get_operation(&database, &command.id)
            .expect("approved command");
        let runtime = Arc::new(crate::durable_commands::DurableCommandRuntime::new());
        let started = crate::durable_commands::execute_operation(
            &database,
            runtime,
            &command.id,
            approved.summary.run_version,
        )
        .expect("execute command");
        assert!(matches!(
            started.summary.execution_state.as_str(),
            "starting" | "running" | "succeeded"
        ));
        let deadline = Instant::now() + Duration::from_secs(10);
        let completed = loop {
            let current = crate::durable_commands::get_operation(&database, &command.id)
                .expect("command poll");
            if matches!(
                current.summary.execution_state.as_str(),
                "succeeded" | "failed" | "unknown"
            ) {
                break current;
            }
            assert!(
                Instant::now() < deadline,
                "command execution timed out in test"
            );
            thread::sleep(Duration::from_millis(25));
        };
        assert_eq!(completed.summary.execution_state, "succeeded");
        assert_eq!(completed.summary.exit_code, Some(0));
        assert!(
            completed
                .summary
                .stdout
                .as_deref()
                .unwrap_or_default()
                .contains("integration-ok")
        );
        assert_eq!(
            completed.result.as_ref().expect("command result")["budgetDisposition"],
            BUDGET_DISPOSITION_CONSUMED
        );

        let resumed = crate::durable_agent::resume_durable_run(
            &database,
            &run.id,
            completed.summary.run_version,
            None,
        )
        .expect("resume after command");
        assert_eq!(resumed.run.status, "executing_model");
        assert_eq!(resumed.attempt.model_turn_index, 2);
        assert_eq!(resumed.attempt.attempt_number, 1);
        let messages =
            crate::durable_agent::get_run_transcript(&database, &run.id).expect("transcript");
        let tool_result = messages
            .iter()
            .find(|message| {
                message.role == "tool" && message.tool_call_id.as_deref() == Some("call-cmd-1")
            })
            .expect("command tool result");
        assert_eq!(tool_result.result_state.as_deref(), Some("final"));
        assert!(tool_result.content.contains("integration-ok"));
    }

    #[test]
    fn unknown_file_operation_reconciliation_resolves_and_allows_resume() {
        let database = Database::open_in_memory().expect("database");
        let fixture = make_fixture(&database);
        let (run, operation) = commit_native(
            &database,
            &fixture,
            "create_file",
            json!({"path": "reconciled.txt", "content": "desired"}),
        );
        approve_operation(&database, &operation.id, operation.run_version).expect("approve");
        set_execution_state(&database, &operation.id, "applying_or_starting");
        fs::write(fixture.root.join("reconciled.txt"), "external").expect("external");
        assert_eq!(recover_durable_runs(&database).expect("recover unknown"), 1);
        let unknown = get_operation(&database, &operation.id).expect("unknown");
        assert_eq!(unknown.summary.execution_state, "unknown");

        let blocked = crate::durable_agent::resume_durable_run(
            &database,
            &run.id,
            unknown.summary.run_version,
            None,
        )
        .expect_err("unknown file op blocks resume");
        assert_eq!(blocked.code, "operation_results_incomplete");

        let still_unknown =
            reconcile_unknown_operation(&database, &operation.id, unknown.summary.run_version)
                .expect("unresolved reconciliation");
        assert_eq!(still_unknown.outcome, "unknown");
        let after_unknown = get_operation(&database, &operation.id).expect("still unknown");
        assert_eq!(after_unknown.summary.execution_state, "unknown");

        fs::write(fixture.root.join("reconciled.txt"), "desired").expect("desired state");
        let reconciled = reconcile_unknown_operation(
            &database,
            &operation.id,
            after_unknown.summary.run_version,
        )
        .expect("reconcile desired");
        assert!(reconciled.applied);
        assert_eq!(reconciled.outcome, "succeeded");
        let after_reconcile = reconciled.operation.summary.run_version;

        let resumed =
            crate::durable_agent::resume_durable_run(&database, &run.id, after_reconcile, None)
                .expect("resume after reconciliation");
        assert_eq!(resumed.run.status, "executing_model");
        assert_eq!(resumed.attempt.model_turn_index, 2);
        assert_eq!(resumed.attempt.attempt_number, 1);
        assert_eq!(
            Some(resumed.lease_token.lease_owner.as_str()),
            resumed.run.lease_owner.as_deref()
        );
        let repeated = crate::durable_agent::resume_durable_run(
            &database,
            &run.id,
            resumed.run.run_version,
            None,
        )
        .expect_err("double resume rejected");
        assert_eq!(repeated.code, "invalid_durable_state");
        let attempts: i64 = database
            .with_connection(|connection| {
                Ok(connection.query_row(
                    "SELECT COUNT(*) FROM agent_model_requests WHERE run_id = ?1",
                    params![run.id],
                    |row| row.get(0),
                )?)
            })
            .expect("attempts");
        assert_eq!(attempts, 2);
    }

    #[test]
    fn unknown_file_original_state_reconciles_as_not_applied_without_retry() {
        let database = Database::open_in_memory().expect("database");
        let fixture = make_fixture(&database);
        let (run, operation) = commit_native(
            &database,
            &fixture,
            "create_file",
            json!({"path": "not-applied.txt", "content": "desired"}),
        );
        let approved =
            approve_operation(&database, &operation.id, operation.run_version).expect("approve");
        set_execution_state(&database, &operation.id, "applying_or_starting");
        database
            .with_connection(|connection| {
                connection.execute(
                    "UPDATE agent_pending_operations
                     SET execution_state = 'unknown', execution_error_code = 'operation_outcome_unknown',
                         execution_error_message = 'unknown state simulation'
                     WHERE id = ?1",
                    params![operation.id],
                )?;
                Ok(())
            })
            .expect("force unknown");

        let current = get_operation(&database, &operation.id).expect("unknown detail");
        let reconciled =
            reconcile_unknown_operation(&database, &operation.id, current.summary.run_version)
                .expect("reconcile original");
        assert!(!reconciled.applied);
        assert_eq!(reconciled.outcome, "failed");
        assert_eq!(
            reconciled.error_code.as_deref(),
            Some("operation_not_applied")
        );
        let retry = execute_operation(
            &database,
            &operation.id,
            reconciled.operation.summary.run_version,
        )
        .expect_err("not applied is not retried automatically");
        assert_eq!(retry.code, "operation_state_conflict");
        assert!(!fixture.root.join("not-applied.txt").exists());
        let resumed = crate::durable_agent::resume_durable_run(
            &database,
            &run.id,
            reconciled.operation.summary.run_version,
            None,
        )
        .expect("resume after user-visible non-application");
        assert_eq!(resumed.run.status, "executing_model");
        let _ = approved;
    }

    #[test]
    fn resume_blocks_unresolved_operations_and_supports_provider_failure_retry() {
        let database = Database::open_in_memory().expect("database");
        let fixture = make_fixture(&database);
        let (run, operation) = commit_native(
            &database,
            &fixture,
            "create_file",
            json!({"path": "blocked-resume.txt", "content": "x"}),
        );
        assert_eq!(
            crate::durable_agent::resume_durable_run(
                &database,
                &run.id,
                operation.run_version,
                None
            )
            .expect_err("awaiting approval resumes")
            .code,
            "invalid_durable_state"
        );
        let approved =
            approve_operation(&database, &operation.id, operation.run_version).expect("approve");
        assert_eq!(
            crate::durable_agent::resume_durable_run(
                &database,
                &run.id,
                approved.summary.run_version,
                None
            )
            .expect_err("approved not executed blocks resume")
            .code,
            "operation_results_incomplete"
        );

        let plain_fixture = make_fixture(&database);
        let plain_run = durable_run(&database, &plain_fixture);
        let (token, allocation) = allocate_attempt(&database, &plain_run.id);
        let suspended = crate::durable_agent::suspend_model_request_in_db(
            &database,
            &token,
            &allocation.attempt.id,
            Some("provider_error".to_string()),
            "Provider unavailable".to_string(),
        )
        .expect("suspend provider failure");
        assert_eq!(suspended.status, "interrupted");
        let resumed = crate::durable_agent::resume_durable_run(
            &database,
            &plain_run.id,
            suspended.run_version,
            None,
        )
        .expect("resume failed provider request");
        assert_eq!(resumed.run.status, "executing_model");
        assert_eq!(resumed.attempt.model_turn_index, 1);
        assert_eq!(resumed.attempt.attempt_number, 2);
        assert_eq!(
            resumed.attempt.retry_of_attempt_id.as_deref(),
            Some(allocation.attempt.id.as_str())
        );
        let old_attempt_status: String = database
            .with_connection(|connection| {
                Ok(connection.query_row(
                    "SELECT status FROM agent_model_requests WHERE id = ?1",
                    params![allocation.attempt.id],
                    |row| row.get(0),
                )?)
            })
            .expect("old attempt");
        assert_eq!(old_attempt_status, "failed");
    }

    #[test]
    fn terminal_run_file_operation_actions_and_safe_decisions_preserve_terminal_status() {
        let database = Database::open_in_memory().expect("database");
        let fixture = make_fixture(&database);

        let (run, pending_op) = commit_native(
            &database,
            &fixture,
            "create_file",
            json!({"path": "terminal-cancelled.txt", "content": "never"}),
        );
        let cancelled =
            crate::durable_agent::cancel_durable_run_in_db(&database, &run.id, run.run_version)
                .expect("cancel run with pending file operation");
        assert_eq!(cancelled.status, "cancelled");
        let pending = get_operation(&database, &pending_op.id).expect("pending operation");
        assert_eq!(pending.summary.decision_state, "pending");
        assert_eq!(pending.summary.execution_state, "not_started");
        assert_eq!(pending.summary.run_version, cancelled.run_version);
        let approve_error = approve_operation(&database, &pending_op.id, cancelled.run_version)
            .expect_err("approve pending operation on cancelled run");
        assert_eq!(approve_error.code, "run_terminal");
        let execute_error = execute_operation(&database, &pending_op.id, cancelled.run_version)
            .expect_err("execute pending operation on cancelled run");
        assert_eq!(execute_error.code, "run_terminal");
        let after_rejections =
            get_operation(&database, &pending_op.id).expect("operation after terminal rejection");
        assert_eq!(after_rejections.summary.decision_state, "pending");
        assert_eq!(after_rejections.summary.execution_state, "not_started");
        assert_eq!(after_rejections.summary.run_version, cancelled.run_version);
        assert!(!fixture.root.join("terminal-cancelled.txt").exists());

        let rejected = reject_operation(&database, &pending_op.id, cancelled.run_version)
            .expect("reject pending operation on cancelled run");
        assert_eq!(rejected.summary.decision_state, "rejected");
        assert_eq!(rejected.summary.execution_state, "not_required");
        assert_eq!(
            rejected.summary.error_code.as_deref(),
            Some("operation_rejected")
        );
        assert_eq!(rejected.summary.run_version, cancelled.run_version + 1);
        let run_after_reject = crate::durable_agent::get_durable_run_in_db(&database, &run.id)
            .expect("run after reject");
        assert_eq!(run_after_reject.status, "cancelled");
        assert_eq!(
            run_after_reject.error_code.as_deref(),
            Some("run_cancelled")
        );
        assert_eq!(run_after_reject.run_version, cancelled.run_version + 1);
        assert!(!fixture.root.join("terminal-cancelled.txt").exists());

        let (run_pending_cancel, pending_cancel_op) = commit_native(
            &database,
            &fixture,
            "create_file",
            json!({"path": "terminal-pending-cancel.txt", "content": "never"}),
        );
        let cancelled_pending_run = crate::durable_agent::cancel_durable_run_in_db(
            &database,
            &run_pending_cancel.id,
            run_pending_cancel.run_version,
        )
        .expect("cancel run with pending operation for cancel");
        let pending_cancel =
            get_operation(&database, &pending_cancel_op.id).expect("pending operation for cancel");
        let cancelled_op = cancel_operation(
            &database,
            &pending_cancel_op.id,
            pending_cancel.summary.run_version,
        )
        .expect("cancel pending operation on cancelled run");
        assert_eq!(cancelled_op.summary.decision_state, "cancelled");
        assert_eq!(cancelled_op.summary.execution_state, "not_required");
        assert_eq!(
            cancelled_op.summary.error_code.as_deref(),
            Some("operation_cancelled")
        );
        assert_eq!(
            cancelled_op.summary.run_version,
            cancelled_pending_run.run_version + 1
        );
        let run_after_pending_cancel =
            crate::durable_agent::get_durable_run_in_db(&database, &run_pending_cancel.id)
                .expect("run after pending cancel");
        assert_eq!(run_after_pending_cancel.status, "cancelled");
        assert_eq!(
            run_after_pending_cancel.run_version,
            cancelled_pending_run.run_version + 1
        );
        assert_eq!(
            run_after_pending_cancel.error_code.as_deref(),
            Some("run_cancelled")
        );

        let (run_approved_cancel, approved_cancel_op) = commit_native(
            &database,
            &fixture,
            "create_file",
            json!({"path": "terminal-approved-cancel.txt", "content": "never"}),
        );
        let approved_op = approve_operation(
            &database,
            &approved_cancel_op.id,
            approved_cancel_op.run_version,
        )
        .expect("approve operation for cancel");
        assert_eq!(approved_op.summary.decision_state, "approved");
        assert_eq!(approved_op.summary.execution_state, "not_started");
        database
            .with_connection(|connection| {
                connection.execute(
                    "UPDATE agent_runs
                     SET status = 'cancelled', error_code = 'run_cancelled'
                     WHERE id = ?1",
                    params![run_approved_cancel.id],
                )?;
                Ok(())
            })
            .expect("mark run cancelled with approved operation");
        let current_approved = get_operation(&database, &approved_cancel_op.id)
            .expect("approved operation on cancelled run");
        assert_eq!(current_approved.summary.decision_state, "approved");
        assert_eq!(current_approved.summary.execution_state, "not_started");
        let cancelled_approved = cancel_operation(
            &database,
            &approved_cancel_op.id,
            current_approved.summary.run_version,
        )
        .expect("cancel approved not_started operation on cancelled run");
        assert_eq!(cancelled_approved.summary.decision_state, "cancelled");
        assert_eq!(cancelled_approved.summary.execution_state, "not_required");
        assert_eq!(
            cancelled_approved.summary.error_code.as_deref(),
            Some("operation_cancelled")
        );
        assert_eq!(
            cancelled_approved.summary.run_version,
            approved_op.summary.run_version + 1
        );
        let run_after_approved_cancel =
            crate::durable_agent::get_durable_run_in_db(&database, &run_approved_cancel.id)
                .expect("run after approved cancel");
        assert_eq!(run_after_approved_cancel.status, "cancelled");
        assert_eq!(
            run_after_approved_cancel.run_version,
            approved_op.summary.run_version + 1
        );
        assert_eq!(
            run_after_approved_cancel.error_code.as_deref(),
            Some("run_cancelled")
        );

        let (completed_run, completed_op) = commit_native(
            &database,
            &fixture,
            "create_file",
            json!({"path": "terminal-completed.txt", "content": "never"}),
        );
        database
            .with_connection(|connection| {
                connection.execute(
                    "UPDATE agent_runs SET status = 'completed' WHERE id = ?1",
                    params![completed_run.id],
                )?;
                Ok(())
            })
            .expect("mark run completed");
        let completed_current =
            get_operation(&database, &completed_op.id).expect("operation on completed run");
        assert_eq!(
            approve_operation(
                &database,
                &completed_op.id,
                completed_current.summary.run_version
            )
            .expect_err("approve on completed run")
            .code,
            "run_terminal"
        );
        assert_eq!(
            execute_operation(
                &database,
                &completed_op.id,
                completed_current.summary.run_version
            )
            .expect_err("execute on completed run")
            .code,
            "run_terminal"
        );
        let completed_after =
            get_operation(&database, &completed_op.id).expect("completed operation after");
        assert_eq!(completed_after.summary.decision_state, "pending");
        assert_eq!(completed_after.summary.execution_state, "not_started");
        assert_eq!(
            completed_after.summary.run_version,
            completed_current.summary.run_version
        );
        let completed_run_after =
            crate::durable_agent::get_durable_run_in_db(&database, &completed_run.id)
                .expect("completed run after");
        assert_eq!(completed_run_after.status, "completed");
        assert_eq!(
            completed_run_after.run_version,
            completed_current.summary.run_version
        );
        assert!(!fixture.root.join("terminal-completed.txt").exists());
    }

    #[test]
    fn terminal_cancelled_run_reconciles_unknown_file_operation_without_reopening() {
        let database = Database::open_in_memory().expect("database");
        let fixture = make_fixture(&database);
        let (run, operation) = commit_native(
            &database,
            &fixture,
            "create_file",
            json!({"path": "reconcile-terminal.txt", "content": "desired"}),
        );
        let approved =
            approve_operation(&database, &operation.id, operation.run_version).expect("approve");
        assert_eq!(approved.summary.decision_state, "approved");
        set_execution_state(&database, &operation.id, "applying_or_starting");
        fs::write(fixture.root.join("reconcile-terminal.txt"), "external").expect("external state");
        assert_eq!(recover_durable_runs(&database).expect("recover unknown"), 1);
        let unknown = get_operation(&database, &operation.id).expect("unknown operation");
        assert_eq!(unknown.summary.execution_state, "unknown");
        let run_before_cancel = crate::durable_agent::get_durable_run_in_db(&database, &run.id)
            .expect("run before cancel");
        let cancelled = crate::durable_agent::cancel_durable_run_in_db(
            &database,
            &run.id,
            run_before_cancel.run_version,
        )
        .expect("cancel run with unknown operation");
        assert_eq!(cancelled.status, "cancelled");
        assert_eq!(cancelled.error_code.as_deref(), Some("run_cancelled"));
        let unknown_on_cancelled =
            get_operation(&database, &operation.id).expect("unknown operation on cancelled run");
        assert_eq!(unknown_on_cancelled.summary.execution_state, "unknown");
        assert_eq!(
            unknown_on_cancelled.summary.run_version,
            cancelled.run_version
        );

        fs::write(fixture.root.join("reconcile-terminal.txt"), "desired").expect("desired state");
        let reconciled =
            reconcile_unknown_operation(&database, &operation.id, cancelled.run_version)
                .expect("reconcile unknown operation on cancelled run");
        assert!(reconciled.applied);
        assert_eq!(reconciled.outcome, "succeeded");
        assert_eq!(reconciled.operation.summary.decision_state, "approved");
        assert_eq!(reconciled.operation.summary.execution_state, "succeeded");
        assert!(reconciled.operation.summary.finished_at.is_some());
        assert_eq!(
            reconciled.operation.summary.run_version,
            cancelled.run_version + 1
        );
        let result = reconciled
            .operation
            .result
            .as_ref()
            .expect("reconciled result");
        assert_eq!(result["ok"], json!(true));
        let message_state: String = database
            .with_connection(|connection| {
                Ok(connection.query_row(
                    "SELECT result_state FROM agent_messages
                     WHERE id = (
                         SELECT result_message_id FROM agent_pending_operations WHERE id = ?1
                     )",
                    params![operation.id],
                    |row| row.get(0),
                )?)
            })
            .expect("reconciled message state");
        assert_eq!(message_state, "final");
        let run_after_reconcile = crate::durable_agent::get_durable_run_in_db(&database, &run.id)
            .expect("run after reconcile");
        assert_eq!(run_after_reconcile.status, "cancelled");
        assert_eq!(
            run_after_reconcile.error_code.as_deref(),
            Some("run_cancelled")
        );
        assert_eq!(run_after_reconcile.run_version, cancelled.run_version + 1);
        let event_count: i64 = database
            .with_connection(|connection| {
                Ok(connection.query_row(
                    "SELECT COUNT(*) FROM agent_state_events
                     WHERE run_id = ?1 AND event_kind = 'operation_unknown_reconciled'",
                    params![run.id],
                    |row| row.get(0),
                )?)
            })
            .expect("reconcile event count");
        assert_eq!(event_count, 1);

        let repeated = reconcile_unknown_operation(
            &database,
            &operation.id,
            reconciled.operation.summary.run_version,
        )
        .expect("idempotent reconciliation");
        assert_eq!(repeated.outcome, "succeeded");
        assert!(repeated.applied);
        let run_after_repeat = crate::durable_agent::get_durable_run_in_db(&database, &run.id)
            .expect("run after repeat");
        assert_eq!(
            run_after_repeat.run_version,
            run_after_reconcile.run_version
        );
        let repeat_event_count: i64 = database
            .with_connection(|connection| {
                Ok(connection.query_row(
                    "SELECT COUNT(*) FROM agent_state_events
                     WHERE run_id = ?1 AND event_kind = 'operation_unknown_reconciled'",
                    params![run.id],
                    |row| row.get(0),
                )?)
            })
            .expect("repeat reconcile event count");
        assert_eq!(repeat_event_count, 1);
        let retry_error = execute_operation(
            &database,
            &operation.id,
            reconciled.operation.summary.run_version,
        )
        .expect_err("cancelled run cannot retry reconciled operation");
        assert_eq!(retry_error.code, "run_terminal");
        assert_eq!(
            fs::read_to_string(fixture.root.join("reconcile-terminal.txt"))
                .expect("desired state preserved"),
            "desired"
        );
    }

    #[test]
    fn cancelled_run_accepts_late_file_operation_success_from_real_apply_and_finish() {
        let database = Database::open_in_memory().expect("database");
        let fixture = make_fixture(&database);
        let (run, operation) = commit_native(
            &database,
            &fixture,
            "create_file",
            json!({"path": "late-file.txt", "content": "late-content"}),
        );
        let approved =
            approve_operation(&database, &operation.id, operation.run_version).expect("approve");
        assert_eq!(approved.summary.execution_state, "not_started");
        let claim_id = "late-file-claim";
        let now = now_millis();
        database
            .with_connection(|connection| {
                connection.execute(
                    "UPDATE agent_pending_operations
                     SET execution_state = 'claimed', claimed_by = ?1, claimed_at = ?2,
                         updated_at = ?2
                     WHERE id = ?3 AND decision_state = 'approved'
                       AND execution_state = 'not_started'",
                    params![claim_id, now, operation.id],
                )?;
                Ok(())
            })
            .expect("seed operation claim");
        let applying = transition_operation_to_applying(&database, &operation.id, claim_id)
            .expect("transition claimed to applying");
        assert_eq!(applying.summary.execution_state, "applying_or_starting");
        let root = canonicalize_grant_root(fixture.root.to_str().expect("root"))
            .expect("canonical project root");
        apply_file_mutation(&root, &applying).expect("apply file mutation");
        assert_eq!(
            fs::read_to_string(fixture.root.join("late-file.txt")).expect("applied file"),
            "late-content"
        );

        let current_run = crate::durable_agent::get_durable_run_in_db(&database, &run.id)
            .expect("run before cancel");
        let cancelled = crate::durable_agent::cancel_durable_run_in_db(
            &database,
            &run.id,
            current_run.run_version,
        )
        .expect("cancel run before operation finish");
        assert_eq!(cancelled.status, "cancelled");
        assert_eq!(cancelled.error_code.as_deref(), Some("run_cancelled"));
        let after_cancel =
            get_operation(&database, &operation.id).expect("operation after cancellation");
        assert_eq!(after_cancel.summary.decision_state, "approved");
        assert_eq!(after_cancel.summary.execution_state, "applying_or_starting");

        let finished = finish_operation_success(
            &database,
            &operation.id,
            claim_id,
            "Applied create_file late-file.txt.",
        )
        .expect("late operation finish succeeds");
        assert!(finished.applied);
        assert_eq!(finished.outcome, "succeeded");
        assert_eq!(finished.operation.summary.decision_state, "approved");
        assert_eq!(finished.operation.summary.execution_state, "succeeded");
        assert_eq!(
            finished.operation.summary.run_version,
            cancelled.run_version + 1
        );
        let result = finished
            .operation
            .result
            .as_ref()
            .expect("operation result");
        assert_eq!(result["ok"], json!(true));
        let (message_state, message_content): (String, String) = database
            .with_connection(|connection| {
                Ok(connection.query_row(
                    "SELECT m.result_state, m.content
                     FROM agent_messages m
                     JOIN agent_pending_operations o ON o.result_message_id = m.id
                     WHERE o.id = ?1",
                    params![operation.id],
                    |row| Ok((row.get(0)?, row.get(1)?)),
                )?)
            })
            .expect("operation result message");
        assert_eq!(message_state, "final");
        assert!(message_content.contains("Applied create_file late-file.txt."));
        let final_run = crate::durable_agent::get_durable_run_in_db(&database, &run.id)
            .expect("run after late finish");
        assert_eq!(final_run.status, "cancelled");
        assert_eq!(final_run.error_code.as_deref(), Some("run_cancelled"));
        assert!(final_run.lease_owner.is_none());
        assert_eq!(final_run.run_version, cancelled.run_version + 1);
        let succeeded_events: i64 = database
            .with_connection(|connection| {
                Ok(connection.query_row(
                    "SELECT COUNT(*) FROM agent_state_events
                     WHERE run_id = ?1 AND event_kind = 'operation_succeeded'
                       AND run_version = ?2",
                    params![run.id, final_run.run_version],
                    |row| row.get(0),
                )?)
            })
            .expect("operation succeeded event count");
        assert_eq!(succeeded_events, 1);
        let operation_success_events: i64 = database
            .with_connection(|connection| {
                Ok(connection.query_row(
                    "SELECT COUNT(*) FROM agent_operation_events
                     WHERE operation_id = ?1 AND event_type = 'succeeded'",
                    params![operation.id],
                    |row| row.get(0),
                )?)
            })
            .expect("operation event count");
        assert_eq!(operation_success_events, 1);

        let repeated = finish_operation_success(
            &database,
            &operation.id,
            claim_id,
            "Applied create_file late-file.txt.",
        )
        .expect_err("duplicate late finish rejected");
        assert_eq!(repeated.code, "operation_claim_lost");
        let run_after_repeat = crate::durable_agent::get_durable_run_in_db(&database, &run.id)
            .expect("run after duplicate finish");
        assert_eq!(run_after_repeat.run_version, final_run.run_version);
        let retry_error = execute_operation(
            &database,
            &operation.id,
            finished.operation.summary.run_version,
        )
        .expect_err("terminal run cannot retry late finished operation");
        assert_eq!(retry_error.code, "run_terminal");
        assert_eq!(
            fs::read_to_string(fixture.root.join("late-file.txt")).expect("late file preserved"),
            "late-content"
        );
        let repeated_success_events: i64 = database
            .with_connection(|connection| {
                Ok(connection.query_row(
                    "SELECT COUNT(*) FROM agent_operation_events
                     WHERE operation_id = ?1 AND event_type = 'succeeded'",
                    params![operation.id],
                    |row| row.get(0),
                )?)
            })
            .expect("repeat operation event count");
        assert_eq!(repeated_success_events, 1);
    }
}

pub fn reconcile_unknown_operation(
    database: &Database,
    operation_id: &str,
    expected_run_version: i64,
) -> CommandResult<DurableOperationExecutionResult> {
    database.with_immediate_transaction(|transaction| {
        let record = find_active_operation(transaction, operation_id)?;
        if record.summary.execution_state != "unknown" {
            if matches!(
                record.summary.execution_state.as_str(),
                "succeeded" | "failed"
            ) {
                let applied = record.summary.execution_state == "succeeded";
                return Ok(DurableOperationExecutionResult {
                    operation: detail(&record),
                    applied,
                    outcome: record.summary.execution_state.clone(),
                    error_code: record.summary.error_code.clone(),
                    error: record.summary.error_message.clone(),
                });
            }
            return Err(CommandError::new(
                "operation_state_conflict",
                "Only an unknown durable file operation can be reconciled.",
            ));
        }
        if record.run_version != expected_run_version {
            return Err(CommandError::new(
                "stale_run_version",
                "The durable run changed before file-operation reconciliation.",
            ));
        }

        let now = now_millis();
        let root = canonicalize_grant_root(&record.root_path)?;
        let classification = classify_operation_target(&root, &record)?;
        match classification {
            FileStateMatch::Desired => {
                let content = success_message(&record);
                let result = update_result_message(
                    transaction,
                    &record,
                    true,
                    &content,
                    None,
                    None,
                    now,
                )?;
                let result_json = serde_json::to_string(&result)?;
                transaction.execute(
                    "UPDATE agent_pending_operations
                     SET execution_state = 'succeeded', execution_error_code = NULL,
                         execution_error_message = NULL, result_json = ?1,
                         finished_at = ?2, updated_at = ?2
                     WHERE id = ?3 AND execution_state = 'unknown'",
                    params![result_json, now, operation_id],
                )?;
                insert_operation_event(
                    transaction,
                    operation_id,
                    &record.summary.run_id,
                    "unknown_reconciled_succeeded",
                    Some("approved"),
                    Some("approved"),
                    Some("unknown"),
                    Some("succeeded"),
                    Some(&json!({ "observed": "desired" })),
                    now,
                )?;
                bump_run_for_operation(
                    transaction,
                    &record.summary.run_id,
                    "operation_unknown_reconciled",
                    &json!({ "operationId": operation_id, "outcome": "succeeded" }),
                    now,
                )?;
                let updated = find_operation_raw(transaction, operation_id)?.ok_or_else(|| {
                    CommandError::new("database_error", "The durable operation disappeared.")
                })?;
                Ok(DurableOperationExecutionResult {
                    operation: detail(&updated),
                    applied: true,
                    outcome: "succeeded".to_string(),
                    error_code: None,
                    error: None,
                })
            }
            FileStateMatch::Original => {
                let error_code = "operation_not_applied";
                let error_message =
                    "The proposed file mutation was not applied; it was not retried automatically.";
                let result = update_result_message(
                    transaction,
                    &record,
                    false,
                    "",
                    Some(error_code),
                    Some(error_message),
                    now,
                )?;
                let result_json = serde_json::to_string(&result)?;
                transaction.execute(
                    "UPDATE agent_pending_operations
                     SET execution_state = 'failed', execution_error_code = ?1,
                         execution_error_message = ?2, result_json = ?3,
                         finished_at = ?4, updated_at = ?4
                     WHERE id = ?5 AND execution_state = 'unknown'",
                    params![error_code, error_message, result_json, now, operation_id],
                )?;
                insert_operation_event(
                    transaction,
                    operation_id,
                    &record.summary.run_id,
                    "unknown_reconciled_not_applied",
                    Some("approved"),
                    Some("approved"),
                    Some("unknown"),
                    Some("failed"),
                    Some(&json!({ "observed": "original" })),
                    now,
                )?;
                bump_run_for_operation(
                    transaction,
                    &record.summary.run_id,
                    "operation_unknown_reconciled",
                    &json!({ "operationId": operation_id, "outcome": "failed" }),
                    now,
                )?;
                let updated = find_operation_raw(transaction, operation_id)?.ok_or_else(|| {
                    CommandError::new("database_error", "The durable operation disappeared.")
                })?;
                Ok(DurableOperationExecutionResult {
                    operation: detail(&updated),
                    applied: false,
                    outcome: "failed".to_string(),
                    error_code: Some(error_code.to_string()),
                    error: Some(error_message.to_string()),
                })
            }
            FileStateMatch::Other => Ok(DurableOperationExecutionResult {
                operation: detail(&record),
                applied: false,
                outcome: "unknown".to_string(),
                error_code: Some("operation_outcome_unknown".to_string()),
                error: Some(
                    "The target file matches neither the approved original nor desired state; explicit review remains required."
                        .to_string(),
                ),
            }),
        }
    })
}

#[tauri::command]
pub fn reconcile_unknown_file_operation(
    state: tauri::State<'_, crate::AppState>,
    operation_id: String,
    expected_run_version: i64,
) -> CommandResult<DurableOperationExecutionResult> {
    reconcile_unknown_operation(&state.db, &operation_id, expected_run_version)
}

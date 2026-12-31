use crate::database_encryption::{self as encryption, FileKind};
use crate::database_key::{DatabaseKey, KeyStore, key_for_new_database};
use crate::error::{CommandError, CommandResult};
use rusqlite::{Connection, OptionalExtension, Transaction, TransactionBehavior};
use std::path::Path;
use std::sync::{Arc, Mutex};
use std::time::{Duration, SystemTime, UNIX_EPOCH};

const MIGRATIONS: &[&str] = &[
    MIGRATION_001,
    MIGRATION_002,
    MIGRATION_003,
    MIGRATION_004,
    MIGRATION_005,
    MIGRATION_006,
    MIGRATION_007,
    MIGRATION_008,
    MIGRATION_009,
    MIGRATION_010,
    MIGRATION_011,
    MIGRATION_012,
    MIGRATION_013,
];

#[cfg(test)]
pub const SCHEMA_VERSION: i64 = MIGRATIONS.len() as i64;

pub(crate) const COPY_FILE_NAME: &str = "kloster-before-update.db";
const COPY_RETENTION: Duration = Duration::from_secs(30 * 24 * 60 * 60);

const MIGRATION_001: &str = r#"
CREATE TABLE projects (
    id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL,
    root_path TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    last_opened_at INTEGER
);

CREATE UNIQUE INDEX idx_projects_root_path ON projects (root_path);
CREATE INDEX idx_projects_last_opened ON projects (last_opened_at DESC);

CREATE TABLE app_settings (
    key TEXT PRIMARY KEY NOT NULL,
    value TEXT NOT NULL,
    updated_at INTEGER NOT NULL
);

CREATE TABLE chats (
    id TEXT PRIMARY KEY NOT NULL,
    project_id TEXT NOT NULL REFERENCES projects (id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
);

CREATE INDEX idx_chats_project_updated ON chats (project_id, updated_at DESC);

CREATE TABLE messages (
    id TEXT PRIMARY KEY NOT NULL,
    chat_id TEXT NOT NULL REFERENCES chats (id) ON DELETE CASCADE,
    role TEXT NOT NULL,
    content TEXT NOT NULL,
    created_at INTEGER NOT NULL
);

CREATE INDEX idx_messages_chat_created ON messages (chat_id, created_at);
"#;

const MIGRATION_002: &str = r#"
ALTER TABLE messages ADD COLUMN provider TEXT;
ALTER TABLE messages ADD COLUMN model_id TEXT;
ALTER TABLE messages ADD COLUMN status TEXT NOT NULL DEFAULT 'complete';
ALTER TABLE messages ADD COLUMN error TEXT;
ALTER TABLE messages ADD COLUMN attachments TEXT;
ALTER TABLE messages ADD COLUMN updated_at INTEGER NOT NULL DEFAULT 0;

UPDATE messages SET updated_at = created_at WHERE updated_at = 0;
"#;

const MIGRATION_003: &str = r#"
CREATE TABLE agent_runs (
    id TEXT PRIMARY KEY NOT NULL,
    chat_id TEXT NOT NULL REFERENCES chats (id) ON DELETE CASCADE,
    goal TEXT NOT NULL,
    mode TEXT NOT NULL,
    provider TEXT,
    model_id TEXT,
    status TEXT NOT NULL,
    summary TEXT,
    error TEXT,
    step_count INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
);

CREATE INDEX idx_agent_runs_chat_created ON agent_runs (chat_id, created_at DESC);

CREATE TABLE agent_steps (
    id TEXT PRIMARY KEY NOT NULL,
    run_id TEXT NOT NULL REFERENCES agent_runs (id) ON DELETE CASCADE,
    step_index INTEGER NOT NULL,
    kind TEXT NOT NULL,
    title TEXT NOT NULL,
    detail TEXT,
    status TEXT NOT NULL,
    created_at INTEGER NOT NULL
);

CREATE UNIQUE INDEX idx_agent_steps_run_index ON agent_steps (run_id, step_index);
"#;

const MIGRATION_004: &str = r#"
CREATE TABLE staged_changes (
    id TEXT PRIMARY KEY NOT NULL,
    project_id TEXT NOT NULL REFERENCES projects (id) ON DELETE CASCADE,
    chat_id TEXT REFERENCES chats (id) ON DELETE SET NULL,
    agent_run_id TEXT REFERENCES agent_runs (id) ON DELETE SET NULL,
    relative_path TEXT NOT NULL,
    change_kind TEXT NOT NULL,
    base_hash TEXT,
    base_content TEXT,
    proposed_content TEXT NOT NULL,
    status TEXT NOT NULL,
    error TEXT,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
);

CREATE INDEX idx_staged_changes_project_status
    ON staged_changes (project_id, status, created_at DESC);

CREATE UNIQUE INDEX idx_staged_changes_pending_path
    ON staged_changes (project_id, relative_path)
    WHERE status = 'pending';
"#;

const MIGRATION_005: &str = r#"
CREATE TABLE command_runs (
    id TEXT PRIMARY KEY NOT NULL,
    project_id TEXT NOT NULL REFERENCES projects (id) ON DELETE CASCADE,
    chat_id TEXT REFERENCES chats (id) ON DELETE SET NULL,
    agent_run_id TEXT REFERENCES agent_runs (id) ON DELETE SET NULL,
    program TEXT NOT NULL,
    arguments TEXT NOT NULL,
    cwd_relative TEXT NOT NULL,
    reason TEXT,
    risk_level TEXT NOT NULL,
    status TEXT NOT NULL,
    exit_code INTEGER,
    stdout TEXT,
    stderr TEXT,
    error TEXT,
    output_truncated INTEGER NOT NULL DEFAULT 0,
    timeout_seconds INTEGER NOT NULL,
    created_at INTEGER NOT NULL,
    started_at INTEGER,
    finished_at INTEGER
);

CREATE INDEX idx_command_runs_project_created
    ON command_runs (project_id, created_at DESC);
CREATE INDEX idx_command_runs_status ON command_runs (status);
"#;

const MIGRATION_006: &str = r#"
CREATE VIRTUAL TABLE messages_fts USING fts5(
    content,
    chat_id UNINDEXED,
    message_id UNINDEXED,
    tokenize = 'unicode61 remove_diacritics 2'
);

INSERT INTO messages_fts (rowid, content, chat_id, message_id)
SELECT rowid, content, chat_id, id FROM messages;

CREATE TRIGGER messages_fts_ai AFTER INSERT ON messages BEGIN
    INSERT INTO messages_fts (rowid, content, chat_id, message_id)
    VALUES (new.rowid, new.content, new.chat_id, new.id);
END;

CREATE TRIGGER messages_fts_ad AFTER DELETE ON messages BEGIN
    DELETE FROM messages_fts WHERE rowid = old.rowid;
END;
"#;

const MIGRATION_007: &str = r#"
ALTER TABLE projects ADD COLUMN archived_at INTEGER;
ALTER TABLE chats ADD COLUMN archived_at INTEGER;

DROP INDEX idx_projects_root_path;
CREATE UNIQUE INDEX idx_projects_root_path_active
    ON projects (root_path) WHERE archived_at IS NULL;

ALTER TABLE agent_runs ADD COLUMN workflow_kind TEXT NOT NULL DEFAULT 'legacy';
ALTER TABLE agent_runs ADD COLUMN lease_owner TEXT;
ALTER TABLE agent_runs ADD COLUMN lease_epoch INTEGER NOT NULL DEFAULT 0;
ALTER TABLE agent_runs ADD COLUMN lease_expires_at INTEGER;
ALTER TABLE agent_runs ADD COLUMN run_version INTEGER NOT NULL DEFAULT 0;
ALTER TABLE agent_runs ADD COLUMN checkpoint_seq INTEGER NOT NULL DEFAULT 0;
ALTER TABLE agent_runs ADD COLUMN cancel_requested_at INTEGER;
ALTER TABLE agent_runs ADD COLUMN model_settings_json TEXT;
ALTER TABLE agent_runs ADD COLUMN loop_limits_json TEXT;
ALTER TABLE agent_runs ADD COLUMN prompt_version TEXT;
ALTER TABLE agent_runs ADD COLUMN tool_defs_hash TEXT;
ALTER TABLE agent_runs ADD COLUMN context_snapshot TEXT;
ALTER TABLE agent_runs ADD COLUMN workspace_fingerprint TEXT;
ALTER TABLE agent_runs ADD COLUMN reported_workspace_fingerprint TEXT;
ALTER TABLE agent_runs ADD COLUMN error_code TEXT;
ALTER TABLE agent_runs ADD COLUMN plan_json TEXT;
ALTER TABLE agent_runs ADD COLUMN steps_used INTEGER NOT NULL DEFAULT 0;
ALTER TABLE agent_runs ADD COLUMN non_final_failures INTEGER NOT NULL DEFAULT 0;
ALTER TABLE agent_runs ADD COLUMN parse_failures INTEGER NOT NULL DEFAULT 0;
ALTER TABLE agent_runs ADD COLUMN plan_recovery_failures INTEGER NOT NULL DEFAULT 0;
ALTER TABLE agent_runs ADD COLUMN plan_recorded INTEGER NOT NULL DEFAULT 0;
ALTER TABLE agent_runs ADD COLUMN tool_calls_used INTEGER NOT NULL DEFAULT 0;

CREATE INDEX idx_agent_runs_chat_workflow
    ON agent_runs (chat_id, workflow_kind, created_at DESC);

CREATE TRIGGER trg_chats_no_delete_with_runs
BEFORE DELETE ON chats
WHEN EXISTS (SELECT 1 FROM agent_runs WHERE chat_id = OLD.id)
BEGIN
    SELECT RAISE(ABORT, 'chat_has_retained_runs');
END;

CREATE TABLE agent_model_requests (
    id TEXT PRIMARY KEY NOT NULL,
    run_id TEXT NOT NULL REFERENCES agent_runs (id) ON DELETE RESTRICT,
    model_turn_index INTEGER NOT NULL CHECK (model_turn_index >= 1),
    attempt_number INTEGER NOT NULL CHECK (attempt_number >= 1),
    retry_of_attempt_id TEXT,
    status TEXT NOT NULL CHECK (
        status IN ('in_flight', 'succeeded', 'failed', 'unknown', 'cancelled')
    ),
    client_request_id TEXT NOT NULL UNIQUE,
    provider_request_id TEXT,
    request_hash TEXT NOT NULL,
    response_json TEXT,
    error_code TEXT,
    error_message TEXT,
    created_at INTEGER NOT NULL,
    started_at INTEGER,
    finished_at INTEGER,
    UNIQUE (run_id, model_turn_index, attempt_number),
    UNIQUE (run_id, id),
    FOREIGN KEY (run_id, retry_of_attempt_id)
        REFERENCES agent_model_requests (run_id, id) ON DELETE RESTRICT
);

CREATE UNIQUE INDEX idx_agent_model_requests_one_inflight
    ON agent_model_requests (run_id) WHERE status = 'in_flight';
CREATE UNIQUE INDEX idx_agent_model_requests_one_retry
    ON agent_model_requests (retry_of_attempt_id)
    WHERE retry_of_attempt_id IS NOT NULL;
CREATE INDEX idx_agent_model_requests_run_turn
    ON agent_model_requests (run_id, model_turn_index, attempt_number);

CREATE TABLE agent_messages (
    id TEXT PRIMARY KEY NOT NULL,
    run_id TEXT NOT NULL REFERENCES agent_runs (id) ON DELETE RESTRICT,
    model_turn_index INTEGER NOT NULL,
    sequence INTEGER NOT NULL CHECK (sequence >= 1),
    role TEXT NOT NULL CHECK (role IN ('assistant', 'tool', 'user')),
    content TEXT NOT NULL DEFAULT '',
    synthetic INTEGER NOT NULL DEFAULT 0 CHECK (synthetic IN (0, 1)),
    tool_calls_json TEXT,
    tool_call_id TEXT,
    tool_name TEXT,
    result_state TEXT CHECK (result_state IN ('provisional', 'final')),
    result_json TEXT,
    model_request_id TEXT,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    UNIQUE (run_id, sequence),
    UNIQUE (run_id, id),
    FOREIGN KEY (run_id, model_request_id)
        REFERENCES agent_model_requests (run_id, id) ON DELETE RESTRICT
);

CREATE UNIQUE INDEX idx_agent_messages_one_tool_result
    ON agent_messages (run_id, tool_call_id)
    WHERE tool_call_id IS NOT NULL;

CREATE TABLE agent_checkpoints (
    run_id TEXT NOT NULL REFERENCES agent_runs (id) ON DELETE RESTRICT,
    seq INTEGER NOT NULL CHECK (seq >= 1),
    checkpoint_kind TEXT NOT NULL CHECK (checkpoint_kind = 'model_response'),
    model_turn_index INTEGER NOT NULL,
    model_request_id TEXT NOT NULL UNIQUE,
    assistant_message_id TEXT UNIQUE,
    response_outcome TEXT NOT NULL CHECK (response_outcome IN (
        'native_tool_calls',
        'json_tool_action',
        'json_plan_action',
        'json_finish_action',
        'native_non_final_continuation',
        'native_non_final_failure',
        'json_parse_continuation',
        'json_parse_failure',
        'tool_budget_exhausted'
    )),
    state_after TEXT NOT NULL CHECK (state_after IN (
        'executing_tools', 'executing_model', 'completed', 'failed'
    )),
    tool_call_count INTEGER NOT NULL DEFAULT 0,
    response_excerpt TEXT NOT NULL DEFAULT '',
    error_code TEXT,
    precommitted_results_json TEXT,
    created_at INTEGER NOT NULL,
    PRIMARY KEY (run_id, seq),
    FOREIGN KEY (run_id, model_request_id)
        REFERENCES agent_model_requests (run_id, id) ON DELETE RESTRICT,
    FOREIGN KEY (run_id, assistant_message_id)
        REFERENCES agent_messages (run_id, id) ON DELETE RESTRICT
);

CREATE TABLE agent_state_events (
    id TEXT PRIMARY KEY NOT NULL,
    run_id TEXT NOT NULL REFERENCES agent_runs (id) ON DELETE RESTRICT,
    run_version INTEGER NOT NULL,
    event_kind TEXT NOT NULL,
    payload_json TEXT,
    created_at INTEGER NOT NULL
);

CREATE INDEX idx_agent_state_events_run_created
    ON agent_state_events (run_id, created_at, id);
"#;

const MIGRATION_008: &str = r#"
CREATE UNIQUE INDEX idx_agent_messages_run_tool_call_fk
    ON agent_messages (run_id, tool_call_id);
CREATE UNIQUE INDEX idx_agent_checkpoints_run_request_seq
    ON agent_checkpoints (run_id, model_request_id, seq);

CREATE TABLE agent_pending_operations (
    id TEXT PRIMARY KEY NOT NULL,
    run_id TEXT NOT NULL REFERENCES agent_runs (id) ON DELETE RESTRICT,
    model_request_id TEXT NOT NULL,
    checkpoint_seq INTEGER NOT NULL CHECK (checkpoint_seq >= 1),
    model_turn_index INTEGER NOT NULL CHECK (model_turn_index >= 1),
    origin_kind TEXT NOT NULL CHECK (
        origin_kind IN ('native_tool_call', 'json_fallback_action')
    ),
    tool_call_id TEXT,
    action_index INTEGER NOT NULL DEFAULT 0 CHECK (action_index >= 0),
    tool_name TEXT NOT NULL CHECK (
        tool_name IN ('create_file', 'edit_file', 'apply_patch', 'delete_file')
    ),
    change_kind TEXT NOT NULL CHECK (change_kind IN ('create', 'modify', 'delete')),
    relative_path TEXT NOT NULL,
    base_hash TEXT,
    base_content TEXT,
    proposed_content TEXT,
    proposed_hash TEXT,
    patch_text TEXT,
    result_message_id TEXT NOT NULL,
    staged_change_id TEXT REFERENCES staged_changes (id) ON DELETE RESTRICT,
    decision_state TEXT NOT NULL DEFAULT 'pending' CHECK (
        decision_state IN ('pending', 'approved', 'rejected', 'cancelled')
    ),
    execution_state TEXT NOT NULL DEFAULT 'not_started' CHECK (
        execution_state IN (
            'not_started', 'claimed', 'applying_or_starting', 'running',
            'succeeded', 'failed', 'unknown', 'not_required'
        )
    ),
    claimed_by TEXT,
    claimed_at INTEGER,
    started_at INTEGER,
    finished_at INTEGER,
    execution_error_code TEXT,
    execution_error_message TEXT,
    result_json TEXT,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    UNIQUE (run_id, id),
    UNIQUE (result_message_id),
    CHECK (
        (origin_kind = 'native_tool_call' AND tool_call_id IS NOT NULL)
        OR (origin_kind = 'json_fallback_action' AND tool_call_id IS NULL)
    ),
    CHECK (
        (decision_state IN ('rejected', 'cancelled') AND execution_state = 'not_required')
        OR (decision_state IN ('pending', 'approved') AND execution_state <> 'not_required')
    ),
    FOREIGN KEY (run_id, model_request_id, checkpoint_seq)
        REFERENCES agent_checkpoints (run_id, model_request_id, seq) ON DELETE RESTRICT,
    FOREIGN KEY (run_id, tool_call_id)
        REFERENCES agent_messages (run_id, tool_call_id) ON DELETE RESTRICT,
    FOREIGN KEY (run_id, result_message_id)
        REFERENCES agent_messages (run_id, id) ON DELETE RESTRICT
);

CREATE UNIQUE INDEX idx_agent_operations_native_identity
    ON agent_pending_operations (run_id, model_request_id, tool_call_id)
    WHERE origin_kind = 'native_tool_call';
CREATE UNIQUE INDEX idx_agent_operations_json_identity
    ON agent_pending_operations (run_id, model_request_id, action_index)
    WHERE origin_kind = 'json_fallback_action';
CREATE INDEX idx_agent_operations_run_state
    ON agent_pending_operations (run_id, decision_state, execution_state, created_at);
CREATE INDEX idx_agent_operations_result_message
    ON agent_pending_operations (result_message_id);
CREATE INDEX idx_agent_operations_staged_change
    ON agent_pending_operations (staged_change_id)
    WHERE staged_change_id IS NOT NULL;

CREATE TABLE agent_operation_events (
    id TEXT PRIMARY KEY NOT NULL,
    operation_id TEXT NOT NULL,
    run_id TEXT NOT NULL REFERENCES agent_runs (id) ON DELETE RESTRICT,
    event_type TEXT NOT NULL,
    previous_decision_state TEXT,
    next_decision_state TEXT,
    previous_execution_state TEXT,
    next_execution_state TEXT,
    metadata_json TEXT,
    created_at INTEGER NOT NULL,
    FOREIGN KEY (run_id, operation_id)
        REFERENCES agent_pending_operations (run_id, id) ON DELETE RESTRICT
);

CREATE INDEX idx_agent_operation_events_operation
    ON agent_operation_events (operation_id, created_at, id);
CREATE INDEX idx_agent_operation_events_run
    ON agent_operation_events (run_id, created_at, id);
"#;

const MIGRATION_009: &str = r#"
CREATE TABLE agent_command_operations (
    id TEXT PRIMARY KEY NOT NULL,
    run_id TEXT NOT NULL REFERENCES agent_runs (id) ON DELETE RESTRICT,
    model_request_id TEXT NOT NULL,
    checkpoint_seq INTEGER NOT NULL CHECK (checkpoint_seq >= 1),
    model_turn_index INTEGER NOT NULL CHECK (model_turn_index >= 1),
    origin_kind TEXT NOT NULL CHECK (
        origin_kind IN ('native_tool_call', 'json_fallback_action')
    ),
    tool_call_id TEXT,
    action_index INTEGER NOT NULL DEFAULT 0 CHECK (action_index >= 0),
    result_message_id TEXT NOT NULL,
    program TEXT NOT NULL,
    arguments_json TEXT NOT NULL,
    cwd_relative TEXT NOT NULL DEFAULT '',
    reason TEXT,
    risk_level TEXT NOT NULL,
    timeout_seconds INTEGER NOT NULL CHECK (timeout_seconds >= 1),
    pre_execution_fingerprint TEXT NOT NULL,
    decision_state TEXT NOT NULL DEFAULT 'pending' CHECK (
        decision_state IN ('pending', 'approved', 'rejected', 'cancelled')
    ),
    execution_state TEXT NOT NULL DEFAULT 'not_started' CHECK (
        execution_state IN (
            'not_started', 'claimed', 'starting', 'running',
            'succeeded', 'failed', 'cancelled', 'timed_out', 'unknown', 'not_required'
        )
    ),
    execution_attempt_id TEXT,
    claim_id TEXT,
    claimed_by TEXT,
    claimed_at INTEGER,
    started_at INTEGER,
    finished_at INTEGER,
    process_id INTEGER,
    process_identity TEXT,
    exit_code INTEGER,
    cancel_requested_at INTEGER,
    termination_confirmed INTEGER NOT NULL DEFAULT 0 CHECK (
        termination_confirmed IN (0, 1)
    ),
    stdout TEXT,
    stderr TEXT,
    output_truncated INTEGER NOT NULL DEFAULT 0 CHECK (output_truncated IN (0, 1)),
    unknown_reason TEXT,
    acknowledged_at INTEGER,
    verification_state TEXT NOT NULL DEFAULT 'not_required' CHECK (
        verification_state IN ('not_required', 'required', 'verified')
    ),
    verification_outcome TEXT CHECK (
        verification_outcome IS NULL
        OR verification_outcome IN ('completed', 'not_applied', 'partial', 'unresolved')
    ),
    verification_fingerprint TEXT,
    verification_note TEXT,
    verified_at INTEGER,
    execution_error_code TEXT,
    execution_error_message TEXT,
    result_json TEXT,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    UNIQUE (run_id, id),
    UNIQUE (result_message_id),
    UNIQUE (execution_attempt_id),
    CHECK (
        (origin_kind = 'native_tool_call' AND tool_call_id IS NOT NULL)
        OR (origin_kind = 'json_fallback_action' AND tool_call_id IS NULL)
    ),
    CHECK (
        (decision_state IN ('rejected', 'cancelled') AND execution_state = 'not_required')
        OR (decision_state IN ('pending', 'approved') AND execution_state <> 'not_required')
    ),
    FOREIGN KEY (run_id, model_request_id, checkpoint_seq)
        REFERENCES agent_checkpoints (run_id, model_request_id, seq) ON DELETE RESTRICT,
    FOREIGN KEY (run_id, tool_call_id)
        REFERENCES agent_messages (run_id, tool_call_id) ON DELETE RESTRICT,
    FOREIGN KEY (run_id, result_message_id)
        REFERENCES agent_messages (run_id, id) ON DELETE RESTRICT
);

CREATE UNIQUE INDEX idx_agent_command_operations_native_identity
    ON agent_command_operations (run_id, model_request_id, tool_call_id)
    WHERE origin_kind = 'native_tool_call';
CREATE UNIQUE INDEX idx_agent_command_operations_json_identity
    ON agent_command_operations (run_id, model_request_id, action_index)
    WHERE origin_kind = 'json_fallback_action';
CREATE INDEX idx_agent_command_operations_run_state
    ON agent_command_operations (run_id, decision_state, execution_state, created_at);
CREATE INDEX idx_agent_command_operations_result_message
    ON agent_command_operations (result_message_id);
CREATE INDEX idx_agent_command_operations_execution_attempt
    ON agent_command_operations (execution_attempt_id);

CREATE TABLE agent_command_events (
    id TEXT PRIMARY KEY NOT NULL,
    operation_id TEXT NOT NULL,
    run_id TEXT NOT NULL REFERENCES agent_runs (id) ON DELETE RESTRICT,
    event_type TEXT NOT NULL,
    previous_decision_state TEXT,
    next_decision_state TEXT,
    previous_execution_state TEXT,
    next_execution_state TEXT,
    metadata_json TEXT,
    created_at INTEGER NOT NULL,
    FOREIGN KEY (run_id, operation_id)
        REFERENCES agent_command_operations (run_id, id) ON DELETE RESTRICT
);

CREATE INDEX idx_agent_command_events_operation
    ON agent_command_events (operation_id, created_at, id);
CREATE INDEX idx_agent_command_events_run
    ON agent_command_events (run_id, created_at, id);
"#;

const MIGRATION_010: &str = r#"
ALTER TABLE agent_model_requests ADD COLUMN provider_turn_json TEXT;

CREATE TRIGGER trg_agent_runs_forget_provider_turns
AFTER UPDATE OF status ON agent_runs
WHEN NEW.status IN ('completed', 'failed', 'cancelled') AND NEW.status IS NOT OLD.status
BEGIN
    UPDATE agent_model_requests SET provider_turn_json = NULL
    WHERE run_id = NEW.id AND provider_turn_json IS NOT NULL;
END;
"#;

const MIGRATION_011: &str = r#"
ALTER TABLE messages ADD COLUMN error_code TEXT;
"#;

/// MCP servers and skills that the person added. Secret values are never stored here, only their
/// names. A command with an `mcp_server_id` is a tool call to that server.
const MIGRATION_012: &str = r#"
CREATE TABLE mcp_servers (
    id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL COLLATE NOCASE UNIQUE,
    command TEXT NOT NULL,
    arguments_json TEXT NOT NULL,
    url TEXT NOT NULL,
    secret_names_json TEXT NOT NULL,
    enabled INTEGER NOT NULL DEFAULT 1 CHECK (enabled IN (0, 1)),
    tools_json TEXT NOT NULL DEFAULT '[]',
    checked_at INTEGER,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    CHECK ((command = '') <> (url = ''))
);

CREATE TABLE skills (
    id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL COLLATE NOCASE UNIQUE,
    description TEXT NOT NULL,
    instructions TEXT NOT NULL,
    enabled INTEGER NOT NULL DEFAULT 1 CHECK (enabled IN (0, 1)),
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
);

CREATE TABLE skill_files (
    skill_id TEXT NOT NULL REFERENCES skills(id) ON DELETE CASCADE,
    path TEXT NOT NULL,
    content TEXT NOT NULL,
    PRIMARY KEY (skill_id, path)
);

ALTER TABLE agent_command_operations ADD COLUMN mcp_server_id TEXT;
"#;

const MIGRATION_013: &str = r#"
ALTER TABLE agent_pending_operations ADD COLUMN undone_at INTEGER;
"#;

/// Whether what is on the disk can be read without the key.
#[derive(Clone, Copy, Debug, PartialEq, Eq, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) enum Protection {
    Encrypted,
    /// The password store of the system cannot be used, so no key can be kept.
    NoPasswordStore,
    /// Turning the plain database into an encrypted one did not work. The next start tries again.
    NotConverted,
}

#[derive(Clone)]
pub struct Database {
    connection: Arc<Mutex<Connection>>,
    key: Option<DatabaseKey>,
    protection: Protection,
}

impl Database {
    pub(crate) fn open_protected(path: &Path, keys: &dyn KeyStore) -> CommandResult<Self> {
        if let Some(parent) = path.parent() {
            std::fs::create_dir_all(parent)?;
        }
        restrict_to_current_user(path)?;

        let (key, protection) = prepare_key(path, keys)?;
        if let Some(key) = &key {
            protect_copies(path, key)?;
        }

        let connection = Connection::open(path)?;
        if let Some(key) = &key {
            encryption::set_key(&connection, key)?;
        }
        configure(&connection)?;
        keep_copy_before_update(&connection, &path.with_file_name(COPY_FILE_NAME))?;

        let database = Self {
            connection: Arc::new(Mutex::new(connection)),
            key,
            protection,
        };
        database.apply_migrations()?;

        Ok(database)
    }

    pub(crate) fn key(&self) -> Option<&DatabaseKey> {
        self.key.as_ref()
    }

    pub(crate) fn protection(&self) -> Protection {
        self.protection
    }

    /// Tests open real files with one fixed key and never touch the password store.
    #[cfg(test)]
    pub fn open(path: &Path) -> CommandResult<Self> {
        Self::open_protected(path, &tests::test_keys())
    }

    #[cfg(test)]
    pub fn open_in_memory() -> CommandResult<Self> {
        let connection = Connection::open_in_memory()?;
        configure(&connection)?;

        let database = Self {
            connection: Arc::new(Mutex::new(connection)),
            key: None,
            protection: Protection::NotConverted,
        };
        database.apply_migrations()?;

        Ok(database)
    }

    fn apply_migrations(&self) -> CommandResult<()> {
        let mut connection = self.connection.lock().map_err(|_| {
            CommandError::new("database_locked", "The local database is unavailable.")
        })?;
        let current_version: i64 =
            connection.pragma_query_value(None, "user_version", |row| row.get(0))?;

        for (index, migration) in MIGRATIONS.iter().enumerate() {
            let version = index as i64 + 1;

            if version <= current_version {
                continue;
            }

            let transaction = connection.transaction()?;
            transaction.execute_batch(migration)?;
            transaction.pragma_update(None, "user_version", version)?;
            transaction.commit()?;
        }

        Ok(())
    }

    pub fn with_connection<T>(
        &self,
        operation: impl FnOnce(&Connection) -> CommandResult<T>,
    ) -> CommandResult<T> {
        let connection = self.connection.lock().map_err(|_| {
            CommandError::new("database_locked", "The local database is unavailable.")
        })?;

        operation(&connection)
    }

    pub fn with_immediate_transaction<T>(
        &self,
        operation: impl FnOnce(&Transaction<'_>) -> CommandResult<T>,
    ) -> CommandResult<T> {
        let mut connection = self.connection.lock().map_err(|_| {
            CommandError::new("database_locked", "The local database is unavailable.")
        })?;
        let transaction = connection.transaction_with_behavior(TransactionBehavior::Immediate)?;
        let result = operation(&transaction)?;
        transaction.commit()?;

        Ok(result)
    }
}

pub fn begin_immediate_transaction(connection: &Connection) -> CommandResult<Transaction<'_>> {
    Transaction::new_unchecked(connection, TransactionBehavior::Immediate).map_err(Into::into)
}

/// The key to open the database with. A plain database is encrypted on the way. A database that
/// is already encrypted is never opened without its own key, and no new key is made for it.
fn prepare_key(
    path: &Path,
    keys: &dyn KeyStore,
) -> CommandResult<(Option<DatabaseKey>, Protection)> {
    let kind = encryption::file_kind(path)?;
    if kind == FileKind::Unreadable {
        let key = keys.load()?.ok_or_else(|| {
            CommandError::new(
                "database_key_missing",
                "The key of the encrypted database is not in the password store.",
            )
        })?;
        if !encryption::opens_with(path, &key)? {
            return Err(CommandError::new(
                "database_key_wrong",
                "The key does not open the database, or the file is damaged.",
            ));
        }
        return Ok((Some(key), Protection::Encrypted));
    }

    let Ok(key) = key_for_new_database(keys) else {
        return Ok((None, Protection::NoPasswordStore));
    };
    if kind == FileKind::Plain {
        let newest = MIGRATIONS.len() as i64;
        if let Err(error) =
            encryption::encrypt_in_place(path, &key, newest, restrict_to_current_user)
        {
            crate::problems::note_failed_start(&CommandError::new(
                "database_encrypt_failed",
                error.code,
            ));
            return Ok((None, Protection::NotConverted));
        }
    }

    Ok((Some(key), Protection::Encrypted))
}

/// No plain copy of an encrypted database stays behind.
fn protect_copies(path: &Path, key: &DatabaseKey) -> CommandResult<()> {
    encryption::remove_draft(path)?;
    let copy = path.with_file_name(COPY_FILE_NAME);
    encryption::remove_draft(&copy)?;
    // A half-written copy from before an update. It is never the only one.
    match std::fs::remove_file(copy.with_extension("new")) {
        Err(error) if error.kind() != std::io::ErrorKind::NotFound => return Err(error.into()),
        _ => {}
    }
    if encryption::file_kind(&copy)? == FileKind::Plain {
        let newest = MIGRATIONS.len() as i64;
        // A copy that cannot be converted is kept for now: the person may still need it.
        if let Err(error) =
            encryption::encrypt_in_place(&copy, key, newest, restrict_to_current_user)
        {
            crate::problems::note_failed_start(&CommandError::new(
                "database_copy_not_encrypted",
                error.code,
            ));
        }
    }

    Ok(())
}

/// The database holds chats, file snapshots, and command output. On Unix the folder and the file are
/// limited to the current user before SQLite opens them; SQLite gives its journal the same mode. On
/// Windows the per-user application data folder already has a private access list.
#[cfg(unix)]
fn restrict_to_current_user(path: &Path) -> CommandResult<()> {
    use std::fs::{OpenOptions, Permissions, set_permissions};
    use std::os::unix::fs::{OpenOptionsExt, PermissionsExt};

    if let Some(parent) = path.parent() {
        set_permissions(parent, Permissions::from_mode(0o700))?;
    }
    OpenOptions::new()
        .create(true)
        .append(true)
        .mode(0o600)
        .open(path)?;
    set_permissions(path, Permissions::from_mode(0o600))?;

    Ok(())
}

#[cfg(not(unix))]
fn restrict_to_current_user(_path: &Path) -> CommandResult<()> {
    Ok(())
}

/// A new version changes the tables. The copy from before that change stays for 30 days, in case the
/// change itself has a mistake. A database from a newer version is left alone.
fn keep_copy_before_update(connection: &Connection, copy: &Path) -> CommandResult<()> {
    let version: i64 = connection.pragma_query_value(None, "user_version", |row| row.get(0))?;
    let newest = MIGRATIONS.len() as i64;

    if version > newest {
        return Err(CommandError::new(
            "database_newer",
            "A newer version of Kloster made this database.",
        ));
    }
    if version == 0 || version == newest {
        let expired = std::fs::metadata(copy)
            .and_then(|metadata| metadata.modified())
            .is_ok_and(|modified| modified.elapsed().is_ok_and(|age| age > COPY_RETENTION));
        if expired {
            let _ = std::fs::remove_file(copy);
        }
        return Ok(());
    }

    let draft = copy.with_extension("new");
    let failed = |error: CommandError| {
        CommandError::new(
            "database_copy_failed",
            format!(
                "Could not copy the database before the update: {}",
                error.message
            ),
        )
    };
    if draft.exists() {
        std::fs::remove_file(&draft).map_err(|error| failed(error.into()))?;
    }
    restrict_to_current_user(&draft)?;
    connection
        .execute("VACUUM INTO ?1", [draft.to_string_lossy()])
        .map_err(|error| failed(error.into()))?;
    std::fs::rename(&draft, copy).map_err(|error| failed(error.into()))
}

fn configure(connection: &Connection) -> CommandResult<()> {
    connection.busy_timeout(std::time::Duration::from_secs(5))?;
    connection.execute_batch("PRAGMA foreign_keys = ON;")?;

    Ok(())
}

pub fn now_millis() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|duration| duration.as_millis() as i64)
        .unwrap_or(0)
}

pub fn get_setting(connection: &Connection, key: &str) -> CommandResult<Option<String>> {
    let value = connection
        .query_row(
            "SELECT value FROM app_settings WHERE key = ?1",
            rusqlite::params![key],
            |row| row.get(0),
        )
        .optional()?;

    Ok(value)
}

pub fn set_setting(connection: &Connection, key: &str, value: &str) -> CommandResult<()> {
    connection.execute(
        "INSERT INTO app_settings (key, value, updated_at) VALUES (?1, ?2, ?3)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at",
        rusqlite::params![key, value, now_millis()],
    )?;

    Ok(())
}

pub fn delete_setting(connection: &Connection, key: &str) -> CommandResult<()> {
    connection.execute(
        "DELETE FROM app_settings WHERE key = ?1",
        rusqlite::params![key],
    )?;

    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::database_key::testing::MemoryKeyStore;

    fn test_key() -> DatabaseKey {
        DatabaseKey::from_hex(&"5a".repeat(32)).expect("test key")
    }

    pub(super) fn test_keys() -> MemoryKeyStore {
        MemoryKeyStore::holding(test_key())
    }

    fn open_copy(path: &Path) -> Connection {
        assert_eq!(
            encryption::file_kind(path).expect("kind"),
            FileKind::Unreadable
        );
        let connection = Connection::open(path).expect("open copy");
        encryption::set_key(&connection, &test_key()).expect("key");
        connection
    }

    fn plain_header(path: &Path) -> bool {
        encryption::file_kind(path).expect("kind") == FileKind::Plain
    }

    fn table_names(connection: &Connection) -> Vec<String> {
        let mut statement = connection
            .prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name")
            .expect("prepare table query");
        let rows = statement
            .query_map([], |row| row.get::<_, String>(0))
            .expect("query tables");

        rows.collect::<Result<Vec<_>, _>>().expect("collect tables")
    }

    #[test]
    fn migrations_create_phase_two_tables() {
        let database = Database::open_in_memory().expect("open database");

        database
            .with_connection(|connection| {
                let tables = table_names(connection);
                for expected in [
                    "agent_command_events",
                    "agent_command_operations",
                    "agent_operation_events",
                    "agent_pending_operations",
                    "agent_checkpoints",
                    "agent_messages",
                    "agent_model_requests",
                    "agent_runs",
                    "agent_state_events",
                    "agent_steps",
                    "app_settings",
                    "chats",
                    "messages",
                    "messages_fts",
                    "projects",
                ] {
                    assert!(
                        tables.iter().any(|table| table == expected),
                        "expected table {expected}, got {tables:?}"
                    );
                }

                let version: i64 =
                    connection.pragma_query_value(None, "user_version", |row| row.get(0))?;
                assert_eq!(version, SCHEMA_VERSION);

                let columns = connection
                    .prepare("PRAGMA table_info(messages)")?
                    .query_map([], |row| row.get::<_, String>(1))?
                    .collect::<Result<Vec<_>, _>>()?;
                for expected in [
                    "attachments",
                    "error",
                    "model_id",
                    "provider",
                    "status",
                    "updated_at",
                ] {
                    assert!(
                        columns.iter().any(|column| column == expected),
                        "expected messages.{expected}, got {columns:?}"
                    );
                }

                Ok(())
            })
            .expect("inspect database");
    }

    #[test]
    fn migrations_create_indexes() {
        let database = Database::open_in_memory().expect("open database");

        database
            .with_connection(|connection| {
                let mut statement =
                    connection.prepare("SELECT name FROM sqlite_master WHERE type = 'index'")?;
                let indexes = statement
                    .query_map([], |row| row.get::<_, String>(0))?
                    .collect::<Result<Vec<_>, _>>()?;

                for expected in [
                    "idx_agent_command_events_operation",
                    "idx_agent_command_events_run",
                    "idx_agent_command_operations_execution_attempt",
                    "idx_agent_command_operations_json_identity",
                    "idx_agent_command_operations_native_identity",
                    "idx_agent_command_operations_result_message",
                    "idx_agent_command_operations_run_state",
                    "idx_agent_messages_one_tool_result",
                    "idx_agent_operations_json_identity",
                    "idx_agent_operations_native_identity",
                    "idx_agent_model_requests_one_inflight",
                    "idx_agent_model_requests_one_retry",
                    "idx_agent_runs_chat_created",
                    "idx_agent_steps_run_index",
                    "idx_command_runs_project_created",
                    "idx_command_runs_status",
                    "idx_staged_changes_pending_path",
                    "idx_staged_changes_project_status",
                    "idx_chats_project_updated",
                    "idx_messages_chat_created",
                    "idx_projects_last_opened",
                    "idx_projects_root_path_active",
                ] {
                    assert!(
                        indexes.iter().any(|index| index == expected),
                        "expected index {expected}, got {indexes:?}"
                    );
                }

                Ok(())
            })
            .expect("inspect database");
    }

    #[test]
    fn upgrades_a_version_one_database() {
        let directory = tempfile::tempdir().expect("temp dir");
        let path = directory.path().join("kloster.db");
        let connection = Connection::open(&path).expect("open fixture");
        connection.execute_batch(MIGRATION_001).expect("apply v1");
        connection
            .pragma_update(None, "user_version", 1)
            .expect("set v1");
        drop(connection);

        let database = Database::open(&path).expect("upgrade database");
        database
            .with_connection(|connection| {
                let version: i64 =
                    connection.pragma_query_value(None, "user_version", |row| row.get(0))?;
                assert_eq!(version, SCHEMA_VERSION);

                let columns = connection
                    .prepare("PRAGMA table_info(messages)")?
                    .query_map([], |row| row.get::<_, String>(1))?
                    .collect::<Result<Vec<_>, _>>()?;
                assert!(columns.iter().any(|column| column == "attachments"));
                assert!(columns.iter().any(|column| column == "model_id"));

                Ok(())
            })
            .expect("inspect upgraded database");
    }

    #[test]
    fn upgrades_a_version_seven_database_to_operations_schema() {
        let directory = tempfile::tempdir().expect("temp dir");
        let path = directory.path().join("kloster-v7.db");
        let connection = Connection::open(&path).expect("open fixture");
        configure(&connection).expect("configure fixture");
        for (index, migration) in MIGRATIONS.iter().take(7).enumerate() {
            connection
                .execute_batch(migration)
                .expect("apply v7 migration");
            connection
                .pragma_update(None, "user_version", (index + 1) as i64)
                .expect("set version");
        }
        connection
            .execute_batch(
                "INSERT INTO projects (id, name, root_path, created_at, updated_at, last_opened_at)
                 VALUES ('project-v7', 'Demo', '/tmp/demo-v7', 1, 1, 1);
                 INSERT INTO chats (id, project_id, title, created_at, updated_at)
                 VALUES ('chat-v7', 'project-v7', 'Legacy chat', 1, 1);
                 INSERT INTO messages (id, chat_id, role, content, status, attachments, created_at, updated_at)
                 VALUES ('message-v7', 'chat-v7', 'user', 'hello', 'complete', '[]', 1, 1);
                 INSERT INTO agent_runs (id, chat_id, goal, mode, provider, model_id, status, summary, error, step_count, created_at, updated_at)
                 VALUES ('run-v7', 'chat-v7', 'Legacy goal', 'agent', 'openai', 'model', 'completed', 'done', NULL, 0, 1, 1);
                 INSERT INTO staged_changes (id, project_id, chat_id, agent_run_id, relative_path, change_kind, base_hash, base_content, proposed_content, status, error, created_at, updated_at)
                 VALUES ('staged-v7', 'project-v7', 'chat-v7', 'run-v7', 'a.txt', 'create', NULL, NULL, 'new', 'pending', NULL, 1, 1);",
            )
            .expect("seed version seven data");
        drop(connection);

        let database = Database::open(&path).expect("upgrade v7 database");
        database
            .with_connection(|connection| {
                let version: i64 =
                    connection.pragma_query_value(None, "user_version", |row| row.get(0))?;
                assert_eq!(version, SCHEMA_VERSION);
                assert_eq!(version, 13);
                let fk_errors: Vec<(String, String, String, i64)> = connection
                    .prepare("PRAGMA foreign_key_check")?
                    .query_map([], |row| {
                        Ok((row.get(0)?, row.get(1)?, row.get(2)?, row.get(3)?))
                    })?
                    .collect::<Result<Vec<_>, _>>()?;
                assert!(fk_errors.is_empty());
                let preserved: (i64, i64, i64, i64) = connection.query_row(
                    "SELECT
                        (SELECT COUNT(*) FROM messages WHERE id = 'message-v7'),
                        (SELECT COUNT(*) FROM agent_runs WHERE id = 'run-v7'),
                        (SELECT COUNT(*) FROM staged_changes WHERE id = 'staged-v7'),
                        (SELECT COUNT(*) FROM agent_pending_operations)",
                    [],
                    |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?, row.get(3)?)),
                )?;
                assert_eq!(preserved, (1, 1, 1, 0));
                let error_code: Option<String> = connection.query_row(
                    "SELECT error_code FROM messages WHERE id = 'message-v7'",
                    [],
                    |row| row.get(0),
                )?;
                assert_eq!(error_code, None);
                Ok(())
            })
            .expect("inspect upgraded v7 database");
    }

    #[test]
    fn upgrades_a_version_eight_database_to_command_operations_schema() {
        let directory = tempfile::tempdir().expect("temp dir");
        let path = directory.path().join("kloster-v8.db");
        let connection = Connection::open(&path).expect("open fixture");
        configure(&connection).expect("configure fixture");
        for (index, migration) in MIGRATIONS.iter().take(8).enumerate() {
            connection
                .execute_batch(migration)
                .expect("apply v8 migration");
            connection
                .pragma_update(None, "user_version", (index + 1) as i64)
                .expect("set version");
        }
        connection
            .execute_batch(
                "INSERT INTO projects (id, name, root_path, created_at, updated_at, last_opened_at)
                 VALUES ('project-v8', 'Demo', '/tmp/demo-v8', 1, 1, 1);
                 INSERT INTO chats (id, project_id, title, created_at, updated_at)
                 VALUES ('chat-v8', 'project-v8', 'Durable chat', 1, 1);
                 INSERT INTO messages (id, chat_id, role, content, status, attachments, created_at, updated_at)
                 VALUES ('message-v8', 'chat-v8', 'user', 'hello', 'complete', '[]', 1, 1);
                 INSERT INTO agent_runs (id, chat_id, goal, mode, provider, model_id, status, summary, error, step_count, created_at, updated_at, workflow_kind, run_version, checkpoint_seq)
                 VALUES ('run-v8', 'chat-v8', 'Durable goal', 'agent', 'openai', 'model', 'completed', 'done', NULL, 1, 1, 1, 'durable', 3, 1);
                 INSERT INTO agent_model_requests (id, run_id, model_turn_index, attempt_number, status, client_request_id, request_hash, created_at, finished_at)
                 VALUES ('request-v8', 'run-v8', 1, 1, 'succeeded', 'client-v8', 'hash-v8', 1, 1);
                 INSERT INTO agent_messages (id, run_id, model_turn_index, sequence, role, content, synthetic, result_state, model_request_id, created_at, updated_at)
                 VALUES ('assistant-v8', 'run-v8', 1, 1, 'assistant', 'finished', 0, NULL, 'request-v8', 1, 1);
                 INSERT INTO agent_checkpoints (run_id, seq, checkpoint_kind, model_turn_index, model_request_id, assistant_message_id, response_outcome, state_after, created_at)
                 VALUES ('run-v8', 1, 'model_response', 1, 'request-v8', 'assistant-v8', 'json_finish_action', 'completed', 1);",
            )
            .expect("seed version eight data");
        drop(connection);

        let database = Database::open(&path).expect("upgrade v8 database");
        database
            .with_connection(|connection| {
                let version: i64 =
                    connection.pragma_query_value(None, "user_version", |row| row.get(0))?;
                assert_eq!(version, SCHEMA_VERSION);
                assert_eq!(version, 13);

                let foreign_key_errors: Vec<(String, String, String, i64)> = connection
                    .prepare("PRAGMA foreign_key_check")?
                    .query_map([], |row| {
                        Ok((row.get(0)?, row.get(1)?, row.get(2)?, row.get(3)?))
                    })?
                    .collect::<Result<Vec<_>, _>>()?;
                assert!(foreign_key_errors.is_empty());

                let preserved: (i64, i64, i64, i64, i64, i64, i64) = connection.query_row(
                    "SELECT
                        (SELECT COUNT(*) FROM messages WHERE id = 'message-v8'),
                        (SELECT COUNT(*) FROM agent_runs WHERE id = 'run-v8' AND workflow_kind = 'durable' AND run_version = 3),
                        (SELECT COUNT(*) FROM agent_model_requests WHERE id = 'request-v8'),
                        (SELECT COUNT(*) FROM agent_messages WHERE id = 'assistant-v8'),
                        (SELECT COUNT(*) FROM agent_checkpoints WHERE run_id = 'run-v8' AND seq = 1),
                        (SELECT COUNT(*) FROM agent_command_operations),
                        (SELECT COUNT(*) FROM agent_command_events)",
                    [],
                    |row| {
                        Ok((
                            row.get(0)?,
                            row.get(1)?,
                            row.get(2)?,
                            row.get(3)?,
                            row.get(4)?,
                            row.get(5)?,
                            row.get(6)?,
                        ))
                    },
                )?;
                assert_eq!(preserved, (1, 1, 1, 1, 1, 0, 0));

                let command_columns = connection
                    .prepare("PRAGMA table_info(agent_command_operations)")?
                    .query_map([], |row| row.get::<_, String>(1))?
                    .collect::<Result<Vec<_>, _>>()?;
                for expected in [
                    "execution_state",
                    "decision_state",
                    "execution_attempt_id",
                    "pre_execution_fingerprint",
                    "verification_state",
                ] {
                    assert!(
                        command_columns.iter().any(|column| column == expected),
                        "expected agent_command_operations.{expected}, got {command_columns:?}"
                    );
                }
                Ok(())
            })
            .expect("inspect upgraded v8 database");
    }

    #[test]
    fn upgrades_a_version_six_database_with_existing_data() {
        let directory = tempfile::tempdir().expect("temp dir");
        let path = directory.path().join("kloster.db");
        let connection = Connection::open(&path).expect("open fixture");
        configure(&connection).expect("configure fixture");
        for (index, migration) in MIGRATIONS.iter().take(6).enumerate() {
            connection
                .execute_batch(migration)
                .expect("apply legacy migration");
            connection
                .pragma_update(None, "user_version", (index + 1) as i64)
                .expect("set version");
        }
        connection
            .execute_batch(
                "INSERT INTO projects (id, name, root_path, created_at, updated_at, last_opened_at)
                 VALUES ('project-v6', 'Demo', '/tmp/demo-v6', 1, 1, 1);
                 INSERT INTO chats (id, project_id, title, created_at, updated_at)
                 VALUES ('chat-v6', 'project-v6', 'Legacy chat', 1, 1);
                 INSERT INTO messages (id, chat_id, role, content, status, attachments, created_at, updated_at)
                 VALUES ('message-v6', 'chat-v6', 'user', 'hello', 'complete', '[]', 1, 1);
                 INSERT INTO agent_runs (id, chat_id, goal, mode, provider, model_id, status, summary, error, step_count, created_at, updated_at)
                 VALUES ('run-v6', 'chat-v6', 'Legacy goal', 'agent', 'openai', 'model', 'completed', 'done', NULL, 1, 1, 1);
                 INSERT INTO agent_steps (id, run_id, step_index, kind, title, detail, status, created_at)
                 VALUES ('step-v6', 'run-v6', 1, 'plan', 'Plan', NULL, 'ok', 1);
                 INSERT INTO staged_changes (id, project_id, chat_id, agent_run_id, relative_path, change_kind, base_hash, base_content, proposed_content, status, error, created_at, updated_at)
                 VALUES ('staged-v6', 'project-v6', 'chat-v6', 'run-v6', 'a.txt', 'create', NULL, NULL, 'new', 'pending', NULL, 1, 1);
                 INSERT INTO command_runs (id, project_id, chat_id, agent_run_id, program, arguments, cwd_relative, reason, risk_level, status, exit_code, stdout, stderr, error, output_truncated, timeout_seconds, created_at, started_at, finished_at)
                 VALUES ('command-v6', 'project-v6', 'chat-v6', 'run-v6', 'cmd', '[]', '', 'test', 'medium', 'completed', 0, '', '', NULL, 0, 30, 1, 1, 1);",
            )
            .expect("seed version six data");
        drop(connection);

        let database = Database::open(&path).expect("upgrade database");
        database
            .with_connection(|connection| {
                let version: i64 =
                    connection.pragma_query_value(None, "user_version", |row| row.get(0))?;
                assert_eq!(version, SCHEMA_VERSION);
                assert_eq!(version, 13);

                let foreign_key_errors: Vec<(String, String, String, i64)> = connection
                    .prepare("PRAGMA foreign_key_check")?
                    .query_map([], |row| {
                        Ok((row.get(0)?, row.get(1)?, row.get(2)?, row.get(3)?))
                    })?
                    .collect::<Result<Vec<_>, _>>()?;
                assert!(foreign_key_errors.is_empty());

                let run: (String, i64, Option<i64>, i64, i64, String) = connection.query_row(
                    "SELECT workflow_kind, run_version, lease_expires_at, checkpoint_seq,
                            steps_used, status
                     FROM agent_runs WHERE id = 'run-v6'",
                    [],
                    |row| {
                        Ok((
                            row.get(0)?,
                            row.get(1)?,
                            row.get(2)?,
                            row.get(3)?,
                            row.get(4)?,
                            row.get(5)?,
                        ))
                    },
                )?;
                assert_eq!(
                    run,
                    (
                        "legacy".to_string(),
                        0,
                        None,
                        0,
                        0,
                        "completed".to_string()
                    )
                );

                let counts: (i64, i64, i64, i64, i64, i64, i64) = connection.query_row(
                    "SELECT
                        (SELECT COUNT(*) FROM projects WHERE id = 'project-v6' AND archived_at IS NULL),
                        (SELECT COUNT(*) FROM chats WHERE id = 'chat-v6' AND archived_at IS NULL),
                        (SELECT COUNT(*) FROM messages WHERE id = 'message-v6'),
                        (SELECT COUNT(*) FROM agent_steps WHERE id = 'step-v6'),
                        (SELECT COUNT(*) FROM staged_changes WHERE id = 'staged-v6'),
                        (SELECT COUNT(*) FROM command_runs WHERE id = 'command-v6'),
                        (SELECT COUNT(*) FROM agent_state_events)",
                    [],
                    |row| {
                        Ok((
                            row.get(0)?,
                            row.get(1)?,
                            row.get(2)?,
                            row.get(3)?,
                            row.get(4)?,
                            row.get(5)?,
                            row.get(6)?,
                        ))
                    },
                )?;
                assert_eq!(counts, (1, 1, 1, 1, 1, 1, 0));

                let trigger: i64 = connection.query_row(
                    "SELECT COUNT(*) FROM sqlite_master
                     WHERE type = 'trigger' AND name = 'trg_chats_no_delete_with_runs'",
                    [],
                    |row| row.get(0),
                )?;
                assert_eq!(trigger, 1);
                Ok(())
            })
            .expect("inspect migrated database");
    }

    #[cfg(unix)]
    #[test]
    fn database_files_are_private_to_the_current_user() {
        use std::os::unix::fs::PermissionsExt;

        let directory = tempfile::tempdir().expect("temp dir");
        let folder = directory.path().join("app-data");
        let path = folder.join("kloster.db");
        let mode = |path: &Path| {
            std::fs::metadata(path)
                .expect("metadata")
                .permissions()
                .mode()
                & 0o777
        };

        drop(Database::open(&path).expect("open database"));
        assert_eq!((mode(&folder), mode(&path)), (0o700, 0o600));

        // An installation from an earlier version is tightened on the next start.
        std::fs::set_permissions(&folder, std::fs::Permissions::from_mode(0o755)).expect("folder");
        std::fs::set_permissions(&path, std::fs::Permissions::from_mode(0o644)).expect("file");
        drop(Database::open(&path).expect("reopen database"));
        assert_eq!((mode(&folder), mode(&path)), (0o700, 0o600));
    }

    #[test]
    fn migrations_are_idempotent_across_reopen() {
        let directory = tempfile::tempdir().expect("temp dir");
        let path = directory.path().join("kloster.db");

        let first = Database::open(&path).expect("open database");
        drop(first);

        let second = Database::open(&path).expect("reopen database");
        second
            .with_connection(|connection| {
                let version: i64 =
                    connection.pragma_query_value(None, "user_version", |row| row.get(0))?;
                assert_eq!(version, SCHEMA_VERSION);

                let projects: i64 =
                    connection.query_row("SELECT COUNT(*) FROM projects", [], |row| row.get(0))?;
                assert_eq!(projects, 0);

                Ok(())
            })
            .expect("inspect database");
    }

    fn database_at_version(path: &Path, version: usize) -> Connection {
        let connection = Connection::open(path).expect("open");
        for migration in &MIGRATIONS[..version] {
            connection.execute_batch(migration).expect("migrate");
        }
        connection
            .pragma_update(None, "user_version", version as i64)
            .expect("version");
        connection
    }

    #[test]
    fn an_update_keeps_a_copy_of_the_old_database_for_a_month() {
        let directory = tempfile::tempdir().expect("temp dir");
        let path = directory.path().join("kloster.db");
        let copy = directory.path().join(COPY_FILE_NAME);
        let old = SCHEMA_VERSION as usize - 1;
        let connection = database_at_version(&path, old);
        set_setting(&connection, "note", "from before").expect("setting");
        drop(connection);

        drop(Database::open(&path).expect("update"));
        let kept = open_copy(&copy);
        let version: i64 = kept
            .pragma_query_value(None, "user_version", |row| row.get(0))
            .expect("version");
        assert_eq!(version, old as i64);
        assert_eq!(
            get_setting(&kept, "note").expect("setting").as_deref(),
            Some("from before")
        );
        drop(kept);

        drop(Database::open(&path).expect("the next start"));
        assert!(copy.exists());

        let long_ago = SystemTime::now() - COPY_RETENTION - Duration::from_secs(60);
        std::fs::File::options()
            .write(true)
            .open(&copy)
            .and_then(|file| file.set_modified(long_ago))
            .expect("age");
        drop(Database::open(&path).expect("a month later"));
        assert!(!copy.exists());
    }

    #[cfg(unix)]
    #[test]
    fn the_copy_is_private_to_the_current_user() {
        use std::os::unix::fs::PermissionsExt;

        let directory = tempfile::tempdir().expect("temp dir");
        let path = directory.path().join("kloster.db");
        drop(database_at_version(&path, 1));
        drop(Database::open(&path).expect("update"));
        let mode = std::fs::metadata(directory.path().join(COPY_FILE_NAME))
            .expect("metadata")
            .permissions()
            .mode();
        assert_eq!(mode & 0o777, 0o600);
    }

    #[test]
    fn a_database_from_a_newer_version_is_left_alone() {
        let directory = tempfile::tempdir().expect("temp dir");
        let path = directory.path().join("kloster.db");
        drop(Database::open(&path).expect("open"));
        open_copy(&path)
            .pragma_update(None, "user_version", SCHEMA_VERSION + 1)
            .expect("newer");
        let before = std::fs::read(&path).expect("read");

        let error = Database::open(&path).err().expect("refused");
        assert_eq!(error.code, "database_newer");
        assert_eq!(std::fs::read(&path).expect("read"), before);
    }

    #[test]
    fn a_damaged_database_is_reported_and_not_replaced() {
        let directory = tempfile::tempdir().expect("temp dir");
        let path = directory.path().join("kloster.db");
        std::fs::write(&path, "not a database".repeat(400)).expect("write");

        assert_eq!(
            Database::open(&path).err().expect("refused").code,
            "database_key_wrong"
        );
        assert!(
            std::fs::read_to_string(&path)
                .expect("read")
                .starts_with("not a database")
        );
    }

    #[test]
    fn a_plain_database_and_its_old_copy_are_encrypted() {
        let directory = tempfile::tempdir().expect("temp dir");
        let path = directory.path().join("kloster.db");
        let copy = directory.path().join(COPY_FILE_NAME);
        for file in [&path, &copy] {
            let connection = database_at_version(file, MIGRATIONS.len());
            set_setting(&connection, "note", "kept").expect("setting");
        }
        std::fs::write(copy.with_extension("new"), "half a copy").expect("draft");
        let keys = MemoryKeyStore::default();

        let database = Database::open_protected(&path, &keys).expect("open");

        assert_eq!(database.protection(), Protection::Encrypted);
        let note = database
            .with_connection(|connection| get_setting(connection, "note"))
            .expect("read");
        assert_eq!(note.as_deref(), Some("kept"));
        assert!(!plain_header(&path));
        assert!(!plain_header(&copy));
        let mut names = std::fs::read_dir(directory.path())
            .expect("list")
            .map(|entry| entry.expect("entry").file_name())
            .collect::<Vec<_>>();
        names.sort();
        assert_eq!(names, [COPY_FILE_NAME, "kloster.db"]);
        let key = keys.load().expect("store").expect("key");
        assert!(encryption::opens_with(&copy, &key).expect("open"));
    }

    #[test]
    fn messages_stay_searchable_after_the_conversion() {
        let directory = tempfile::tempdir().expect("temp dir");
        let path = directory.path().join("kloster.db");
        let connection = database_at_version(&path, MIGRATIONS.len());
        connection
            .execute_batch(
                "INSERT INTO projects (id, name, root_path, created_at, updated_at)
                     VALUES ('p', 'P', '/p', 1, 1);
                 INSERT INTO chats (id, project_id, title, created_at, updated_at)
                     VALUES ('c', 'p', 'Chat', 1, 1);
                 INSERT INTO messages (id, chat_id, role, content, created_at)
                     VALUES ('m1', 'c', 'user', 'alpha', 1), ('m2', 'c', 'user', 'beta', 2),
                            ('m3', 'c', 'user', 'gamma', 3);
                 DELETE FROM messages WHERE id = 'm2';",
            )
            .expect("fill");
        drop(connection);

        let database = Database::open(&path).expect("convert");

        database
            .with_connection(|connection| {
                let found = |word: &str| {
                    connection.query_row(
                        "SELECT m.id FROM messages_fts f JOIN messages m ON m.rowid = f.rowid
                         WHERE messages_fts MATCH ?1",
                        [word],
                        |row| row.get::<_, String>(0),
                    )
                };
                assert_eq!(found("gamma")?, "m3");
                // The triggers came along.
                connection.execute(
                    "INSERT INTO messages (id, chat_id, role, content, created_at)
                     VALUES ('m4', 'c', 'user', 'delta', 4)",
                    [],
                )?;
                assert_eq!(found("delta")?, "m4");
                Ok(())
            })
            .expect("search");
    }

    #[test]
    fn without_a_password_store_the_database_stays_plain_and_says_so() {
        let directory = tempfile::tempdir().expect("temp dir");
        let path = directory.path().join("kloster.db");

        let database = Database::open_protected(&path, &MemoryKeyStore::broken()).expect("open");

        assert_eq!(database.protection(), Protection::NoPasswordStore);
        assert!(database.key().is_none());
        drop(database);
        assert!(plain_header(&path));
    }

    #[test]
    fn an_encrypted_database_without_its_key_is_refused_and_left_alone() {
        let directory = tempfile::tempdir().expect("temp dir");
        let path = directory.path().join("kloster.db");
        drop(Database::open(&path).expect("create"));
        let before = std::fs::read(&path).expect("read");
        let empty = MemoryKeyStore::default();
        let other = MemoryKeyStore::holding(DatabaseKey::generate().expect("key"));
        let broken = MemoryKeyStore::broken();

        for (keys, code) in [
            (&empty, "database_key_missing"),
            (&other, "database_key_wrong"),
            (&broken, "database_key_unavailable"),
        ] {
            let error = Database::open_protected(&path, keys)
                .err()
                .expect("refused");
            assert_eq!(error.code, code);
        }

        assert!(empty.load().expect("store").is_none(), "no new key");
        assert_eq!(std::fs::read(&path).expect("read"), before);
    }

    #[test]
    fn foreign_keys_are_enabled() {
        let database = Database::open_in_memory().expect("open database");

        database
            .with_connection(|connection| {
                let enabled: i64 =
                    connection.pragma_query_value(None, "foreign_keys", |row| row.get(0))?;
                assert_eq!(enabled, 1);

                Ok(())
            })
            .expect("inspect database");
    }

    #[test]
    fn settings_round_trip_and_delete() {
        let database = Database::open_in_memory().expect("open database");

        database
            .with_connection(|connection| {
                assert_eq!(get_setting(connection, "demo")?, None);

                set_setting(connection, "demo", "first")?;
                assert_eq!(get_setting(connection, "demo")?.as_deref(), Some("first"));

                set_setting(connection, "demo", "second")?;
                assert_eq!(get_setting(connection, "demo")?.as_deref(), Some("second"));

                delete_setting(connection, "demo")?;
                assert_eq!(get_setting(connection, "demo")?, None);

                Ok(())
            })
            .expect("settings repository");
    }
}

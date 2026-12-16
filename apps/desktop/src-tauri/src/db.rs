use crate::error::{CommandError, CommandResult};
use rusqlite::{Connection, OptionalExtension};
use std::path::Path;
use std::sync::Mutex;
use std::time::{SystemTime, UNIX_EPOCH};

const MIGRATIONS: &[&str] = &[
    MIGRATION_001,
    MIGRATION_002,
    MIGRATION_003,
    MIGRATION_004,
    MIGRATION_005,
    MIGRATION_006,
];

#[cfg(test)]
pub const SCHEMA_VERSION: i64 = MIGRATIONS.len() as i64;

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

pub struct Database {
    connection: Mutex<Connection>,
}

impl Database {
    pub fn open(path: &Path) -> CommandResult<Self> {
        if let Some(parent) = path.parent() {
            std::fs::create_dir_all(parent)?;
        }

        let connection = Connection::open(path)?;
        configure(&connection)?;

        let database = Self {
            connection: Mutex::new(connection),
        };
        database.apply_migrations()?;

        Ok(database)
    }

    #[cfg(test)]
    pub fn open_in_memory() -> CommandResult<Self> {
        let connection = Connection::open_in_memory()?;
        configure(&connection)?;

        let database = Self {
            connection: Mutex::new(connection),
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
                    "agent_runs",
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
                    "idx_agent_runs_chat_created",
                    "idx_agent_steps_run_index",
                    "idx_command_runs_project_created",
                    "idx_command_runs_status",
                    "idx_staged_changes_pending_path",
                    "idx_staged_changes_project_status",
                    "idx_chats_project_updated",
                    "idx_messages_chat_created",
                    "idx_projects_last_opened",
                    "idx_projects_root_path",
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

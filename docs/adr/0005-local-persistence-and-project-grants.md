# ADR-0005: Local persistence and project grants in the Rust host

Status: Accepted — Phase 2.

## Context

Phase 2 introduces the first durable local state: a project registry, non-secret app settings,
chat shells, and the messages table reserved for Phase 4. It also introduces the first real
filesystem access: read-only folder listings and file previews inside user-granted roots.

The renderer is treated as untrusted. It must not receive SQL access, arbitrary filesystem APIs, or
the ability to widen a grant. Provider secrets do not exist yet and must never be stored in this
database (ADR for BYOK storage lands with Phase 3).

## Decision

### Rust owns SQLite; the renderer uses typed commands

- `rusqlite` with the bundled SQLite build runs inside the Tauri host.
- The database lives in the Tauri app-data directory as `kloster.db`
  (Windows: `%APPDATA%\ai.kloster.studio\kloster.db`).
- Migrations are versioned with `PRAGMA user_version` and applied transactionally at startup.
- The renderer never sends SQL. Services call typed commands (`list_projects`, `add_project`,
  `list_directory`, `read_file_preview`, chat-shell commands) through `invoke`.
- All returned payloads use camelCase serde names; commands fail with a serializable
  `{ code, message }` error object.
- Foreign keys are enabled per connection. Deleting a project cascades only to its chats and
  messages in the database; it never touches the filesystem.

### Folder grants are canonical and validated on every access

- The folder picker is the Tauri dialog plugin, restricted in the capability file to
  `dialog:allow-open`. The renderer receives a path string from the dialog and nothing more.
- `add_project` requires an absolute path, resolves it with `dunce::canonicalize` (Windows-safe,
  resolves symlinks), verifies it is a directory, and stores the canonical path. Root paths are
  unique in the registry.
- Every file command receives a project id and a relative path. Rust reloads the granted root from
  SQLite, rejects absolute paths and `..`/root/parent components, canonicalizes the candidate, and
  requires it to stay within the canonical root. Symlinks that escape the root are rejected.
- Listing is one directory level at a time, sorted, limited to 1000 entries, and skips noisy build
  and dependency directories. Previews are read-only, capped at 256 KiB by default (1 MiB hard
  cap), detect NUL bytes as binary, and report truncation.
- Removing a project deletes registry rows only. The UI states this before confirmation.

### Chat shells now, messages later

- Phase 2 persists chat shells (title, project, timestamps) so conversations survive restarts. The
  active project and chat selection live in Zustand `localStorage` as UI preferences (ADR-0002).
- The `messages` table and indexes exist in the migration but no message command ships until
  streaming chat (Phase 4). No message content is simulated.

### Backup and recovery

Since ADR-0035 the database is encrypted; the check below needs SQLCipher and the key.

SQLite uses the default rollback journal, not WAL, so the database remains a single file that can
be copied while the app is closed. Recommended recovery: close Kloster AI Studio, copy
`kloster.db` to a safe location (or restore it into the app-data directory), then reopen the app.
Verify a copy with `PRAGMA integrity_check` using any SQLite client. Automatic in-app backup and
restore are not implemented yet; that remains a documented limitation.

## Consequences

- The renderer stays free of database and filesystem capabilities; only the open dialog is exposed.
- Migrations and the project registry are testable in Rust without a running window.
- Folder grants remain workspace-local and read-only in Phase 2. File writes, terminal commands,
  and agent tools still require the approval and diff work planned for Phases 5–7.
- The single-file database is easy to back up but has no automatic rotation or encryption at rest;
  it contains no secrets today, and future secret storage must use the OS credential vault.

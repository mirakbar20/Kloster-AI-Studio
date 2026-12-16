# ADR-0009: Staged file changes with explicit approval and hash-based conflict detection

Status: Accepted — Phase 6 (extended with safe deletion and accept-all).

## Context

Phase 5 gave the agent read-only tools and persisted run history. Phase 6 must allow the agent and
the user's Edit mode to prepare file changes without letting a model write to disk. Every mutation
needs a reviewable diff and explicit human approval, and a file changed after staging must not be
silently overwritten.

## Decision

### Staging, not direct writes

- Agent tools `create_file`, `edit_file`, and `delete_file` only **stage** a proposal in SQLite and
  return a change id. They never call an apply function; deletion is represented as a staged change
  and cannot remove a file directly.
- `stage_file_change` validates the project grant, path, change kind, text size (1 MiB), encoding, and
  pending-change uniqueness. For an edit or delete it reads and stores the current text and a SHA-256
  base hash; for a create it requires a non-existent target inside an existing project directory.
- Sensitive file patterns (`.env*`, key/certificate extensions, SSH private keys) are rejected from
  staging so agent workflows do not read secrets into proposed diffs or the database.
- Staged changes carry project, chat, agent-run, path, kind, base hash/content, proposed content,
  status (`pending/accepted/rejected/conflict`), and timestamps. A partial unique index allows only
  one pending change per project/path.

### Approval and application

- The Changes panel lists pending changes and renders a line diff with added/removed counts. The user
  explicitly accepts or rejects each change, or uses Accept all. Accepting is the only path that
  writes or deletes files; Accept all applies pending changes sequentially and stops on the first
  conflict.
- `apply_staged_change` re-reads the file, compares its current hash to the staged base hash, and
  aborts with `file_conflict` before writing or deleting if the file changed. It updates the change
  to `conflict`; the original file remains untouched.
- Writes use a temporary file in the same directory followed by rename, and preserve existing file
  permissions when replacing. Content is validated before staging and again bounded before writing.
  Approved deletion removes only the resolved regular file after the same hash check.
- Rejection records status without touching disk. Accepted/rejected/conflict rows remain for audit.
- The renderer only sees typed summaries/details through commands; it never receives filesystem
  capabilities directly.

### Scope boundaries

- Phase 6 implements full-file create, edit, and safe delete staging plus unified `apply_patch`
  proposals. `apply_patch` applies the diff against the current text in the tool layer and stages
  the resulting full proposal; direct hunk storage is not used.
- Resolved changes are retained for 30 days for audit and pruned at startup; pending changes are
  never pruned.
- Staged changes are snapshots. If the user edits the file externally, acceptance fails instead of
  overwriting it; the user re-reads and stages again.
- Edit and Agent modes both use the agent loop; Edit is limited to four steps and stages changes for
  review. Ask mode remains conversational and does not use mutation tools.

## Consequences

- Models can propose changes but cannot apply them. Approval is explicit and auditable, and conflict
  detection is fail-closed.
- The Changes panel is the trust boundary between a proposal and the filesystem; file contents and
  diffs are stored locally only.
- Large files (>1 MiB), binary files, and sensitive files are not editable through this path.
- Full-file edits can be less precise than unified patches and may use more model context; staged
  diffs make the result reviewable. Safe deletion, accept-all, and unified patch proposals use the
  same review pipeline.
- Live provider QA with real keys is still required; tests cover staging/apply/conflict paths without
  network calls.

## Alternatives considered

- **Let the agent write directly with a permission prompt before each write:** no reviewable content
  at decision time and no conflict check; rejected.
- **Apply patches without base hashes:** silently overwrites external edits; rejected.
- **Keep changes only in memory:** loses proposals on restart and weakens auditability; SQLite
  staging is durable and local.

# ADR-0007: Persisted chat messages and renderer-owned stream orchestration

Status: Accepted — Phase 4.

## Context

Phase 3 delivered a Rust provider gateway with normalized streaming events and BYOK credentials.
Phase 4 must turn that gateway into a usable chat: persisted history, streamed assistant text,
cancel/retry, model switching, chat rename, and project file attachments.

Messages contain user content and model output, which are untrusted. Attachments are project file
contents, which must only be read after explicit selection inside an existing project grant. Provider
keys must remain in the OS vault and out of the renderer, messages, attachments, logs, and SQLite.

## Decision

### Messages persist in SQLite through typed Rust commands

- Migration 2 extends `messages` with `provider`, `model_id`, `status`, `error`, `attachments`, and
  `updated_at`; the existing chat index remains.
- User messages are persisted before a provider request. Assistant messages are persisted once at a
  terminal state: `complete`, `cancelled`, or `error`. Partial text and a redacted error message are
  preserved on cancellation/failure; no token-by-token database writes occur.
- Message roles, statuses, content size, attachment count/size, and metadata are validated in Rust.
- The first user message auto-titles a chat that is still called “New chat”; every message bumps the
  chat’s `updated_at`. Rename and delete use typed commands; deleting a chat cascades its messages
  and requires an in-UI confirmation.

### The renderer orchestrates streams; Rust still owns provider access

- ChatView builds the provider request from persisted messages, appends the new user message, then
  starts the Rust gateway via `Channel<AiEvent>`.
- The renderer accumulates text deltas only for display and for the final persistence call. It never
  handles credentials or provider wire formats.
- `completed`/`error`/cancellation produce exactly one assistant persistence call. Failed partial
  responses remain visible with a Retry action that reuses history up to the preceding user message.
- Changing chat while a stream is active cancels the old stream; its terminal event still persists
  into its original chat. Deleting a chat while it is streaming is blocked.
- Ask mode is the Phase 4 streaming path. Edit and Agent remain gated until the agent engine.

### Project file attachments are explicit, validated snapshots

- Attachments are selected through the native file dialog and passed to a Rust command that
  canonicalizes the path, requires it to stay inside the granted project root, rejects binaries, and
  reads at most 32 KiB of text per file (max 4 files, 128 KiB combined).
- The selected text is stored as a snapshot in the message’s `attachments` JSON and shown as a chip
  beside the prompt. The provider request appends it inside `<attached_file>` tags, and a system
  instruction marks project files as untrusted data.
- External files outside a granted project are rejected. Supporting arbitrary OS attachments would
  require a separate explicit grant model and is deferred.
- Attachments are snapshots: later file changes do not mutate stored history; users can reattach a
  current file when needed.

## Consequences

- Chat history survives restarts and remains local; no message content is sent anywhere until the
  user sends a prompt to a configured provider.
- The provider key stays in Rust/vault; the renderer only sees text/events and non-secret metadata.
- File attachments are safe-by-default and tied to project grants. Large file contexts and token
  budgeting remain Phase 5 work.
- Search is implemented as a project-scoped SQLite FTS5 index over message bodies (unicode61 prefix
  tokens, bm25 ranking, LIKE fallback); chat titles use substring filtering. Migration 6 backfills
  existing messages and maintains the index with insert/delete triggers.
- The Home composer remains an entry point that directs users to Conversations; streaming starts in
  the chat surface where history and attachments live. (Since December 2026 a task sent from Home
  opens a new chat and is sent there; streaming still belongs to the chat surface.)

## Alternatives considered

- **Persist every streaming token:** excessive SQLite writes and complexity; a terminal-state write
  with partial text is sufficient for local history.
- **Persist only successful completions:** loses partial output on cancellation/error and leaves no
  retry context; rejected.
- **Store attachment paths only:** retry would read changed files and the history would be unstable;
  content snapshots are explicit and reproducible.
- **Attachments outside project grants:** requires a separate, auditable OS-file grant mechanism;
  postponed rather than weakening the project boundary.

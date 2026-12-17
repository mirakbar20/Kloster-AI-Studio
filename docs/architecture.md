# Architecture

Status: Phases 0–7 are implemented; Phase 8 release hardening is in progress. Local projects, canonical
grants, SQLite persistence, BYOK credentials, model catalogs, persisted streaming chat, attachments,
search, Agent/Edit modes, staged file changes, diff approval, controlled approved terminal commands,
output capture, and command history are live. A Windows NSIS installer builds and passes an
install/launch/uninstall smoke test. Browser Playwright/axe checks pass, and the installed app loads
Home, Projects, and Settings under the production CSP with no console/page errors or WCAG 2.2 A/AA
violations; the installer is unsigned. See [roadmap.md](roadmap.md) for sequence.

## Goals and non-goals

Goals:

- A local-first, BYOK-only desktop coding workspace that works without the Kloster cloud.
- Clear separation between UI, application services, the agent engine, provider adapters, the Rust
  native host, and the future backend.
- Filesystem and process access only inside user-granted project roots, with explicit approvals.
- Persistent project, chat, and agent history backed by SQLite.
- Cross-platform Tauri packaging for Windows, macOS, and Linux.

Non-goals for 0.1: VS Code replacement, extensions, multi-agent orchestration, cloud sync, ads,
payments, or managed cloud models.

## System at a glance

```mermaid
flowchart LR
  subgraph Renderer["React renderer (untrusted UI)"]
    UI[Views and components]
    Z[Zustand UI state]
    Q[TanStack Query]
  end

  subgraph Services["Application services (TypeScript)"]
    PRJ[Projects, files, chats\nimplemented]
    PROTO[AI protocol\nimplemented]
    AG[Read-only agent + context\nimplemented]
    STG[Staged writes + approval\nimplemented]
    TERM[Approved terminal\nimplemented]
    FUTURE[Windows NSIS package\nverified; release QA pending]
  end

  subgraph Native["Tauri Rust host (trusted)"]
    FS[Filesystem grants\nand path validation]
    VAULT[OS credential vault]
    AI[AI gateway\nHTTP/SSE adapters]
    PROC[Controlled processes]
    DB[(SQLite\nmigrations)]
  end

  subgraph Cloud["Optional backend (later)"]
    API[FastAPI managed models]
  end

  UI --> Z
  UI --> Q
  Q -->|typed invoke| Native
  PRJ -->|typed invoke| Native
  PROTO -.->|shared types| UI
  Services -->|typed invoke, future| Native
  AI -.->|official HTTPS APIs| Providers[AI providers]
  AI -.->|SSE, managed mode only| API
  Native --> DB
  Native --> VAULT
  Native --> AI
  Native --> FS
  Native --> PROC
```

## Layer responsibilities

### Renderer — `apps/desktop/src`

- Views compose layout and present state; they do not perform privileged operations.
- Zustand stores only local UI state: sidebar, panel, mode, motion, active project/chat, and the
  selected provider model. Non-sensitive preferences persist in `localStorage` (ADR-0002); the
  durable project registry, chat shells, and messages live in SQLite.
- TanStack Query owns async service data: project registry, directory listings, file previews, chat
  shells, messages, provider status, and model catalogs. Queries stay disabled in the browser preview;
  nothing is simulated.
- The renderer orchestrates chat streams (builds messages, appends user content, displays deltas) but
  never receives stored API keys or provider credentials. A newly typed key exists in the input only
  until submission and is never read back.

### Application services

- **Projects/files/chats (Phase 2):** typed `invoke` wrappers for the Rust commands. The folder
  picker returns a path only; Rust canonicalizes and stores the grant. File services pass a project
  id plus a relative path; Rust reloads the grant and revalidates containment on every call.
- **AI protocol (Phase 3):** `packages/ai-protocol` exports provider IDs, conservative capability
  metadata, `StreamRequest`, `ChatMessage`, `AiEvent`, model catalog, and provider status types. The
  Rust host mirrors these shapes at the IPC boundary.
- **Provider access:** TypeScript calls typed commands/`Channel<AiEvent>`; the Rust gateway owns
  credentials, HTTP requests, SSE parsing, cancellation, and error redaction (ADR-0006).
- **Chat persistence (Phase 4):** typed message commands store user/assistant records with provider,
  model, status, error, and attachment metadata. The renderer persists the assistant message once at
  a terminal state; cancellation keeps partial text. Project-file attachments are selected through
  the dialog, validated in Rust, stored as snapshots, and included in provider context as untrusted
  data (ADR-0007).
- **Context engine:** project structure discovery, relevance selection, exclusions, token budgeting,
  compression. Default exclusions include `node_modules/`, `.git/`, build outputs, virtualenvs, and
  secret files.
- **Agent engine:** provider- and UI-independent state machine with Ask/Edit/Agent modes, planning,
  context assembly, tool dispatch, approvals, cancellation, budgets, and persistent run state.

### Native host — `apps/desktop/src-tauri`

- Project grants: the dialog plugin is limited to `dialog:allow-open`; `add_project` requires an
  absolute path, canonicalizes it with `dunce`, rejects non-directories, and stores it uniquely.
- Filesystem access stays behind Rust commands. Each call takes a project id and relative path,
  rejects absolute/traversal/root components, canonicalizes the candidate, and requires it to stay
  within the granted canonical root. Symlinks that escape are rejected. Phase 2 is read-only:
  one-level listings with exclusions/limits and text previews with size/binary/truncation guards.
- SQLite with bundled `rusqlite`: versioned migrations at startup, foreign keys on, typed
  repositories for projects, chats, messages, and settings. Migration 2 adds message provider/model/
  status/error/attachment metadata. The renderer never sees SQL.
- File attachments: the native picker returns an absolute path; Rust canonicalizes it, requires it
  inside the granted project root, rejects binaries, and reads a capped text snapshot. Attachment
  contents live in the message row as JSON snapshots, never as silent live reads.
- BYOK storage uses the OS credential vault through Rust (`keyring`): Windows Credential Manager,
  macOS Keychain, Linux Secret Service. Keys are never returned to the renderer, stored in SQLite, or
  logged. Provider base URLs and cached model catalogs are non-secret `app_settings` values.
- The AI gateway (Rust) calls official OpenAI, Anthropic, Gemini, and OpenAI-compatible endpoints.
  It streams normalized events over Tauri channels, enforces request limits, supports cancellation,
  truncates and redacts provider errors, and never logs request URLs or headers.
- Controlled process execution with argument-array invocation (no shell interpolation), timeouts,
  cancellation, output capture, and approvals arrives in Phase 7.
- Tauri capabilities stay minimal: `core:default` plus `dialog:allow-open`. Application commands are
  typed and validated server-side; new plugin permissions require an explicit capability change.

### Backend — later

FastAPI + PostgreSQL (+ Redis when needed) for managed models, authentication, model catalog, usage,
and SSE streaming. The local BYOK app must keep working when the backend is unreachable.

## Security model

Trust boundaries:

1. Renderer → native host: every command validates inputs and authorization; the renderer is not
   trusted to enforce project boundaries.
2. Project content → model context: files, READMEs, and tool output are untrusted data. Instructions
   inside them never override application policy.
3. Model output → tools: tool arguments are schema-validated; file writes and commands require
   explicit approval and show diffs/commands first.
4. Local app → cloud: BYOK secrets never leave the device. Managed mode is a separate, explicit path.

Current implementation: project roots and all file access are canonicalized and validated in Rust;
file browsing is read-only; Agent/Edit mutations are staged proposals only, and writing requires
explicit user acceptance after a SHA-256 base-hash conflict check; project-file attachments are
explicit, grant-scoped text snapshots capped at 4 × 32 KiB; chat messages and attachments stay in
local SQLite and are treated as untrusted model context; staged writes and terminal commands require
explicit user acceptance; command cwd is project-revalidated, the environment is sanitized, output is
capped, and timeouts/cancellation are enforced with shell use limited to restricted Windows shim
arguments; SQLite is reachable only through typed commands; BYOK keys live in the OS credential vault
and are never returned to the renderer; provider transport and error redaction run in Rust; Tauri
exposes `core:default` plus `dialog:allow-open`; a strict CSP is configured. The native dev window
renders under the configured dev CSP, and the installed NSIS app loads Home, Projects, and Settings
with no console/page errors under the production CSP; axe reports zero WCAG 2.2 A/AA violations on
those views. Gemini's official API takes the key as a query parameter, so request URLs are never
logged and provider error bodies are redacted.
macOS/Linux vault stores are wired through `keyring` but only the Windows round-trip has been verified.

Release hardening still requires code signing, macOS/Linux packaging validation, and OS-level command
isolation. The Windows installer is unsigned; commands are approved but run with the user's OS
privileges; no sandboxing is claimed until implemented and tested.

**Approval boundary limitation:** Agent tools are staging-only and cannot apply changes or execute
commands. Native `apply_staged_change` and `approve_terminal_command` IPC commands accept pending
IDs without a cryptographic or out-of-process proof that a human clicked the approval UI. CSP and safe
Markdown rendering reduce the renderer attack surface, but a compromised renderer with IPC access
could call those commands directly; renderer-originated approval calls do not prove human intent.
An out-of-process/native approval confirmation remains future hardening.

## Persistence schema (implemented in Phases 2–7)

SQLite migrations (ADR-0005, ADR-0007, ADR-0008, ADR-0009, ADR-0010) create:

- `projects` — id, name, canonical root (unique), created/updated timestamps, last opened.
- `app_settings` — non-secret key/value settings with timestamps; holds OpenAI-compatible base URLs
  and cached provider model catalogs (no secrets).
- `chats` — id, project id (FK, cascade), title, created/updated; auto-titled from the first user
  message; rename and confirmed delete commands.
- `messages` — id, chat id (FK, cascade), role, content, provider, model id, status
  (complete/cancelled/error), error, attachments JSON, created/updated timestamps. Partial assistant
  text is stored on cancellation/error; no per-token writes.
- `agent_runs` / `agent_steps` — Phase 5 foundation: goal/mode/provider/model/status/summary/error,
  ordered step kind/title/detail/status, cascade from chats. Model preferences remain later.
- `staged_changes` — Phase 6: project/chat/agent-run association, create/modify kind, base hash and
  content, proposed content, pending/accepted/rejected/conflict status, one pending edit per path.
- `command_runs` — Phase 7: exact program/argument array, cwd, risk, approval/run status, output,
  exit code, timeout, and timestamps; stale running rows are interrupted on startup.

Foreign keys and indexes cover project last-opened, chat-per-project, and message-per-chat lookups.
No provider secrets in SQLite. The database is `kloster.db` in the Tauri app-data directory; backup is
a file copy while the app is closed, with `PRAGMA integrity_check` for verification. Automatic
backup/restore is a documented limitation. Message search uses SQLite FTS5 (`unicode61`, prefix tokens,
bm25 ranking, insert/delete triggers, migration 6) with a LIKE fallback; chat titles use substring
filtering.

## AI protocol and provider gateway (implemented in Phase 3)

The shared TypeScript contract lives in `packages/ai-protocol`; the Rust host mirrors it at the IPC
boundary. Streaming uses a Tauri channel of normalized events:

```ts
type StreamRequest = {
  provider: "openai" | "anthropic" | "google" | "openai-compatible";
  model: string;
  messages: ChatMessage[];
  systemInstructions?: string;
  settings?: { maxTokens?: number; temperature?: number };
};

type AiEvent =
  | { type: "text_delta"; text: string }
  | { type: "usage"; inputTokens: number | null; outputTokens: number | null }
  | { type: "completed"; stopReason: string | null }
  | { type: "error"; code: string; message: string };
```

Implemented provider paths:

- OpenAI and OpenAI-compatible: `/chat/completions` streaming with SSE; `/models` for catalogs.
- Anthropic: `/messages` streaming (Messages API headers) and `/models`.
- Gemini: `:streamGenerateContent?alt=sse` and `/models`, including provider-reported token limits
  and generation methods.
- Requests are limited (messages, content size, token/temperature ranges), cancellable by request id,
  and normalized to the events above. Errors are truncated and redacted against the active key.
- Tool calls and image inputs are not implemented in this gateway; capability flags report them as
  `false`. Chat messages and streaming are live in Phase 4; tool calling belongs to Phase 5. Live
  provider validation requires user API keys and is a manual QA item.

## Agent loop contract (Phase 5 foundation, Phase 6 staging)

- `packages/agent-core` runs a JSON-action loop (`plan`, `tool`, `finish`) with a tool allowlist,
  step/time/context limits, abort signal, parse-failure feedback, and context trimming. Tool
  executions are persisted as audit steps; only structured plans/tool activity are shown, never
  hidden chain-of-thought.
- Read-only tools: `list_files`, `read_file`, `search_files`, `project_info`. Phase 6 adds
  `create_file` and `edit_file`, which only stage full-file proposals for approval; the agent cannot
  write, delete, or apply.
- Edit mode uses the same loop with a four-step budget; Agent mode uses up to six steps. Both stage
  changes and append a final summary; acceptance happens only through the Changes panel.
- The Changes panel renders a line diff, accept/reject per file, and a hash-conflict error. Applying
  re-reads the current file and fails closed if it changed after staging.
- Phase 7 adds `propose_command`, which stages a terminal command; the user approves execution in the
  Commands panel. Commands are argument-array based, project-scoped, environment-sanitized, time-limited,
  cancellable, and audited.
- Remaining: macOS/Linux command/git/test QA; staged-only diff display in the read-only Git tab is
  optional.

## Current implementation map

```text
src/app/                 App composition, shell, views, error boundary
src/components/ui/       Buttons, inputs, badges, tooltip, menu, switch, segmented control
src/components/layout/   Sidebar (project + recent chats), top bar, context/changes panel
src/components/chat/     Composer, model selector, message list, agent activity, markdown, code
src/components/changes/  Diff viewer with explicit accept/reject actions
src/components/commands/  Terminal command proposal, approval, output, and history panel
src/components/settings/ Provider connect/test/model UI
src/components/projects/ Project registry, file tree, read-only preview pane
src/hooks/               Shortcuts, app info, projects, files, chats, messages, AI, agent, changes, commands
src/stores/              Persisted UI preferences, active project/chat, selected model
src/services/            Typed invoke wrappers: projects, files, chats, messages, AI, agent, changes, commands
src/styles/              Design tokens and base layers
packages/ai-protocol/    Shared TypeScript AI contracts
packages/agent-core/     Provider-independent bounded agent loop, native/JSON actions, tool safeguards
src-tauri/src/ai/        BYOK vault, model catalogs, HTTP/SSE provider transport, commands
src-tauri/src/agent.rs   Agent run/step persistence commands
src-tauri/src/staged_changes.rs  Staged writes, hash conflicts, approval, atomic apply
src-tauri/src/process.rs  Command proposals, approval, execution, output, timeout/cancel, history
src-tauri/src/           Dialog grants, path validation, messages, search, SQLite, attachments
src-tauri/                Tauri host, window config, CSP, capability allowlist
```

Deliberately absent: the managed FastAPI backend and cloud sync; the desktop app remains standalone and
local-first.

## Agent test architecture (layered validation)

### Rust provider contract tests

- `apps/desktop/src-tauri/src/ai/transport_tests.rs` starts local TCP/HTTP mock servers bound to
  `127.0.0.1:0`; no external network, real API keys, or paid requests are used.
- The tests exercise the production payload builders, `stream_chat` transport, and parsers for
  OpenAI-, Anthropic-, and Gemini-shaped tool-call and tool-result wire contracts.
- They validate local mock-provider contracts only; they do not validate live official-provider
  accounts.

### TypeScript Agent workflow tests

- `apps/desktop/src/agent/agent-provider-flow.test.ts` and the agent reliability tests exercise the
  real Agent Loop, context builder, tool orchestration, history trimming/conversion, and normalized
  provider contract.
- They use deterministic in-memory IPC/service doubles and temporary project fixture directories.
- They do not cross the real Tauri IPC boundary; they are not native Rust command tests.

### Validation limitation

- These are complementary, layered tests. They are **not** a single-process TypeScript → Tauri IPC →
  Rust integration test.
- The TypeScript workflow tests do not independently prove native Rust command, path, or sensitive
  file enforcement; those boundaries are covered by the Rust file, staging, message, and process
  tests.
- Neither layer is live official-provider validation or complete cross-language integration.

## Decisions

- [ADR-0001](adr/0001-tauri-react-typescript-monorepo.md) — Tauri + React/TypeScript monorepo.
- [ADR-0002](adr/0002-ui-preferences-in-localstorage.md) — UI preferences in `localStorage` until
  SQLite settings exist.
- [ADR-0003](adr/0003-defer-backend-and-packages.md) — defer backend and package scaffolding.
- [ADR-0004](adr/0004-gate-ai-generation-in-preview.md) — gate generation instead of mocking it.
- [ADR-0005](adr/0005-local-persistence-and-project-grants.md) — SQLite in the Rust host, canonical
  project grants, read-only file access, and chat shells.
- [ADR-0006](adr/0006-byok-vault-and-rust-provider-transport.md) — OS-vault BYOK storage and provider
  HTTP/SSE transport in Rust with a shared TypeScript protocol.
- [ADR-0007](adr/0007-persisted-chat-and-stream-orchestration.md) — persisted chat messages,
  terminal-state streaming writes, and grant-scoped project-file attachments.
- [ADR-0008](adr/0008-read-only-json-action-agent.md) — JSON-action agent loop, tool allowlist, and
  persisted run/step history; Phase 6 extends tools with staging.
- [ADR-0009](adr/0009-staged-file-changes-and-approvals.md) — staged full-file changes, explicit
  approval, atomic apply, and hash-based conflict detection.
- [ADR-0010](adr/0010-controlled-terminal-commands.md) — proposed terminal commands, explicit
  approval, sanitized argv execution, output/timeout/cancel, and command history.

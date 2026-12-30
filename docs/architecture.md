# Architecture

Status: Phases 0–7 are implemented; Phase 8 release hardening is in progress. Local projects, canonical
grants, SQLite persistence, BYOK credentials, model catalogs, persisted streaming chat, attachments,
search, Agent/Edit modes, staged file changes, diff approval, controlled approved terminal commands,
output capture, and command history are live. A workflow builds unsigned installers for Windows, macOS,
and Linux, tries them on fresh machines, and lets an old version update itself. Browser
Playwright/axe checks pass, and the installed app loads Home, Projects, and Settings under the
production CSP with no console/page errors or WCAG 2.2 A/AA violations. See [roadmap.md](roadmap.md)
for sequence.

## Goals and non-goals

Goals:

- A local-first, BYOK-only desktop coding workspace that works without the Kloster cloud.
- Clear separation between UI, application services, the agent engine, provider adapters, the Rust
  native host, and the future backend.
- Filesystem and process access only inside user-granted project roots, with explicit approvals.
- Persistent project, chat, and agent history backed by SQLite.
- Cross-platform Tauri packaging for Windows, macOS, and Linux.

Non-goals for 0.1: VS Code replacement, extensions, multi-agent orchestration, cloud sync, ads in
the app (the separate website may show them, ADR-0013), payments, or managed cloud models.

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
- `src/i18n/` holds every interface text in English, Russian, Uzbek, Spanish, Turkish, and Simplified
  Chinese. The first three live in typed area dictionaries; the additional three are full typed
  `Messages` modules under `locales/`. Prompts, tool results, and stored records stay in English; the
  renderer translates known codes and history lines when it shows them (ADR-0015, ADR-0019).
- Zustand stores only local UI state: language, setup state, sidebar, panel, mode, motion, New Year look, active
  project/chat, and the selected provider model. Non-sensitive preferences persist in `localStorage` (ADR-0002); the
  durable project registry, chat shells, and messages live in SQLite.
- TanStack Query owns async service data: project registry, directory listings, file previews, chat
  shells, messages, provider status, and model catalogs. Queries stay disabled in the browser preview;
  nothing is simulated. Queries and mutations use `networkMode: "always"`: they call the local host, so
  the app must not wait for the internet to open a project or a task.
- The renderer orchestrates chat streams (builds messages, appends user content, displays deltas) but
  never receives stored API keys or provider credentials. A newly typed key exists in the input only
  until submission and is never read back.

### Application services

- **Projects/files/chats (Phase 2):** typed `invoke` wrappers for the Rust commands. Rust
  opens the folder picker itself, then canonicalizes and stores the grant. File services pass a project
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

- Project grants: `add_project` takes no path. It opens the system folder dialog from Rust,
  canonicalizes the chosen folder with `dunce`, rejects non-directories, and stores it uniquely, so
  the renderer cannot grant itself a folder. The renderer's own dialog permission is limited to
  `dialog:allow-open`, used by the attachment picker.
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
- The AI gateway (Rust) calls official OpenAI, Anthropic, Gemini, OpenRouter, Ollama, and OpenAI-compatible endpoints
  (ADR-0022 for OpenRouter, ADR-0023 for Ollama and signing in through the browser).
  It streams normalized events over Tauri channels, enforces request limits, supports cancellation,
  truncates and redacts provider errors, and never logs request URLs or headers.
- Controlled process execution with argument-array invocation (no shell interpolation), timeouts,
  cancellation, output capture, and approvals arrives in Phase 7.
- `updates.rs` asks GitHub Releases for a new version and installs it after a click. The renderer has
  no permission for the updater plugin and cannot name an address or a file. Every package needs a
  signature of our update key for exactly the offered version. A copy without that key never asks, and
  a `.deb` only announces the version (ADR-0016).
- `problems.rs` keeps a short list of failures as names and codes from our own code, never error texts,
  and `startup.rs` explains in a system dialog why the app cannot open its data (ADR-0018). The person
  can copy the report or open a prefilled email to `klosteraistudio@gmail.com`; the app sends nothing
  itself.
- `command_queue.rs` runs the commands of the renderer on another thread than the window, in the order they came;
  eight reads of the project run beside it (ADR-0027).
- `links.rs` opens a web address from an answer in the browser after a system dialog has shown all of it.
- Tauri capabilities stay minimal: `core:default` plus `dialog:allow-open`. Application commands are
  typed and validated server-side; new plugin permissions require an explicit capability change.

### Release pipeline — `.github/workflows/installers.yml` and `installer.yml`, `scripts/release`

Builds the installers, tries them on fresh machines, lets an old version update itself, and prepares a
draft release for a tag. `scripts/release` holds the names of the packages, the checks of the version,
and `latest.json`, which the app reads. [How to release](releases/how-to-release.md) is the guide for
the owner.

### Server for accounts and managed models (`apps/server`)

FastAPI + PostgreSQL: sign-in with a code from an email, the model catalog, credits, limits, SSE streaming
through our own OpenRouter key, and the owner's page (ADR-0024). Plans and packs are
sold on pages of Dodo Payments, so far only in its test mode (ADR-0025). It is not deployed. The desktop
app talks to it through `src-tauri/src/ai/kloster.rs` when it is built with `KLOSTER_SERVER`; without that
address Kloster is not offered. Without a key for models the server has only accounts, and the app shows only the account
unless it is built with `KLOSTER_MODELS=1` (ADR-0032). That stage is prepared for Vercel, which stops the server between
requests (`vercel.py`, ADR-0034). The local BYOK app must keep working when the server is unreachable. Credits are held before
a request leaves and the real cost is charged when it ends; texts of requests and answers are never stored.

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
those views. Provider keys travel only in request headers, redirects are refused, response sizes are
capped, and provider error bodies are redacted (ADR-0012).
CI saves, reads, and deletes a key in the vault of Windows, macOS, and Linux (GNOME Keyring).

Release hardening still requires code signing and OS-level command isolation. The installers are
unsigned; commands are approved but run with the user's OS
privileges; no sandboxing is claimed until implemented and tested.

**Approval boundary:** Agent tools are staging-only and cannot apply changes or execute commands.
Approving a command (`approve_durable_command`, `approve_terminal_command`) and granting a folder
(`add_project`) also need an answer in an operating-system dialog that the Rust host opens, so a
compromised renderer cannot approve a command or add a project alone (ADR-0012). File approvals
(`apply_staged_change`, `approve_durable_operation`) still rely on the renderer:
a compromised renderer with IPC access could apply a staged file change inside a granted project.
Path, sensitive-file, and base-hash checks apply to it, but it does not prove that a person clicked.

**Autopilot exception:** The Composer toolbar has a session-only Autopilot switch for one task. Turning it on requires ticking a risk disclaimer in a dialog; the switch is never
persisted and turns off on close. While active, `useAutoPilot` approves and executes pending file
operations and commands, passes `auto_pilot: true` to `approve_durable_command` so the native
confirmation dialog is skipped, and resumes a settled `awaiting_operation_results` run once. It acts
only in the task it was turned on for, while that task is open. Failed, timed-out, stopped, and unknown
outcomes turn it off; interrupted runs and used-up step or tool limits wait for the person. This is the deliberate exception to the approval boundary
and is recorded in ADR-0020.

## MCP servers and skills

`mcp_client.rs` connects to a server (stdio or Streamable HTTP), `mcp_servers.rs` keeps the list and the vault
entries, and `skills.rs` keeps skills. `services/agent-extensions.ts` reads both lists before every model
request and adds the extension tools and a bounded prompt section. `call_mcp_tool` becomes a row of
`agent_command_operations` with the program `mcp:<server>` and an `mcp_server_id`; a worker thread carries it
out after approval. Connections stay open for later calls and close with the app, or when the server is
changed, turned off, or removed. See [ADR-0021](adr/0021-mcp-servers-and-skills.md).

## Web pages, pictures, rules, and undo

See [ADR-0030](adr/0030-gaps-closed-before-the-beta.md).

- `web_page.rs` reads one public page. `read_web_page` becomes a row of `agent_command_operations` with the program
  `web:` and the address as its argument, so approval, stopping, and recovery are those of a command.
- `images.rs` checks and encodes pictures. They are stored with the message as an attachment. For a run, the host adds
  the pictures of the message that started it to every request.
- `read_project_rules` gives the first of `AGENTS.md` and `CLAUDE.md`; `services/project-rules.ts` puts it into the prompt.
- `services/model-memory.ts` takes the size of the model's memory from the catalog and limits messages and answers.
- `undo_durable_operation` restores a file only while its content is still what the task wrote.
- `chat_export.rs` writes a conversation as Markdown to a place that the person picks in a system dialog.

## Persistence schema (implemented in Phases 2–7)

SQLite migrations (ADR-0005, ADR-0007, ADR-0008, ADR-0009, ADR-0010) create:

- `projects` — id, name, canonical root (unique), created/updated timestamps, last opened.
- `mcp_servers`, `skills`, `skill_files` (migration 12) — servers without their secret values, and copies of
  skills.
- `agent_pending_operations.undone_at` (migration 13) — when a written change was taken back.
- `app_settings` — non-secret key/value settings with timestamps; holds OpenAI-compatible base URLs
  and cached provider model catalogs (no secrets).
- `chats` — id, project id (FK, cascade), title, created/updated; auto-titled from the first user
  message; rename and confirmed delete commands.
- `messages` — id, chat id (FK, cascade), role, content, provider, model id, status
  (complete/cancelled/error), error, error code (migration 11), attachments JSON, created/updated
  timestamps. The interface translates the code and falls back to the stored English text. Partial
  assistant text is stored on cancellation/error; no per-token writes.
- `agent_runs` / `agent_steps` — Phase 5 foundation: goal/mode/provider/model/status/summary/error,
  ordered step kind/title/detail/status, cascade from chats. Model preferences remain later.
- `staged_changes` — Phase 6: project/chat/agent-run association, create/modify kind, base hash and
  content, proposed content, pending/accepted/rejected/conflict status, one pending edit per path.
- `command_runs` — Phase 7: exact program/argument array, cwd, risk, approval/run status, output,
  exit code, timeout, and timestamps; stale running rows are interrupted on startup.

Foreign keys and indexes cover project last-opened, chat-per-project, and message-per-chat lookups.
No provider secrets in SQLite. The database is `kloster.db` in the Tauri app-data directory. Before an
update changes an existing database, the host keeps a copy, `kloster-before-update.db`, for 30 days; a
database from a newer version is not opened (ADR-0018). There is no restore button: going back means
replacing the file while the app is closed. Message search uses SQLite FTS5 (`unicode61`, prefix tokens,
bm25 ranking, insert/delete triggers, migration 6) with a LIKE fallback; chat titles use substring
filtering.

## Durable workflow foundation (Agent 0.2.2.1, migration 7)

Migration 7 is additive and keeps existing rows valid as `workflow_kind = 'legacy'`. It adds
`projects.archived_at`, `chats.archived_at`, an active-only project-root unique index, a chat-delete
trigger for chats that retain agent runs, durable snapshot/counter/lease columns on `agent_runs`, and
the `agent_model_requests`, `agent_messages`, `agent_checkpoints`, and `agent_state_events` tables.
Existing runs, messages, steps, staged changes, and commands are preserved; foreign keys are checked
after upgrade. Chats and projects without runs still hard-delete. Those containing runs are archived
transactionally, hidden from normal lists/search, and retain audit rows; deleting them directly is
blocked by the trigger/`RESTRICT` relationships.

`create_durable_agent_run` creates a `created` durable run with frozen provider/model/settings/loop
limits, trusted prompt/tool-definition identifiers, a native bounded workspace fingerprint, zeroed
counters, and one `run_created` event. It creates no lease, model attempt, checkpoint, or provider
call. Legacy `create_agent_run` remains the legacy-only path and rejects archived targets.

Lease acquisition and substantive state mutations increment `run_version`; acquisition increments
`lease_epoch`. Renewal only extends `lease_expires_at` and returns the current `run_version` without
incrementing version or epoch. All lease-bearing operations validate owner, epoch, expiry, version
where applicable, active chat/project, and state inside an immediate SQLite transaction. Model
attempts are allocated before any provider call with per-turn `attempt_number` beginning at 1,
one in-flight attempt per run, and explicit retry rows (`retry_of_attempt_id`) for unknown attempts;
the original attempt is never mutated.

`commit_model_response` atomically writes one checkpoint for one of the eight Agent Loop outcomes
(`native_tool_calls`, `json_tool_action`, `json_plan_action`, `json_finish_action`,
`native_non_final_continuation`, `native_non_final_failure`, `json_parse_continuation`,
`json_parse_failure`; older databases can also hold `tool_budget_exhausted`) and `state_after` in
(`executing_tools`, `executing_model`, `completed`, `failed`). Counter semantics match the loop:
`steps_used` increments per committed response; recognized JSON invocations increment
`tool_calls_used` before parse (including parse failures).
For native tool calls, up to 32 calls are admitted into the checkpoint transaction (larger native
responses fail with `invalid_model_response` without a checkpoint). Each admitted call gets a final
result: the first eight calls are processed, further calls receive an explicit `tool_call_overflow`
result and consume tool budget while budget remains, calls beyond remaining budget are not charged and
are marked `budget_exhausted`, and calls after a terminal call are marked `not_eligible`. Native
responses never silently discard calls. `consume_durable_tool_call` is retained only as an idempotent
compatibility lookup and never changes counters or versions. Non-final and parse failure counters gate
continuation at two attempts in a row, and a turn that used a tool resets them; JSON plans set
`plan_recorded` and reset `plan_recovery_failures`. A response marked `cutOff` counts as non-final: the
model is told that nothing in it was run.

`allocate_model_request` checks the limits of the run before every model turn. At a limit the run
becomes `interrupted` with `step_limit_reached` or `tool_limit_reached`. `resume_agent_run` continues
such a run only with an `extension` (1–100 steps, 1–400 tool calls), which the UI sends when the user
presses Continue. It stores the raised limits with a `limit_extended` event in the same transaction,
up to 500 steps and 2,000 tool calls for one run ([ADR-0014](adr/0014-provider-requests-and-task-limits.md)).

Every committed native call has exactly one result. A valid `plan` records validated steps; a sole
valid `finish` completes the run; the four read-only observation tools (`list_files`, `read_file`,
`search_files`, `project_info`) execute immediately as native final results with no approval and no
file/command operation rows; mutating file tools and `propose_command` create pending durable
operations with provisional result messages when plan and duplicate limits allow; invalid, duplicate,
plan-required, budget-exhausted, overflow, and unsupported native calls receive final fail-closed
results and continue. JSON fallback tool actions use the same native read-only executor, argument
validation, result serialization, and plan gating, and native/JSON mutation duplicates share
normalized `tool + arguments` fingerprints whose counts persist across restarts. Model allocation
requires every call in the previous checkpoint to have a final `consumed` disposition or a linked
pending operation, and no legacy filesystem, legacy IPC, or legacy process side effect occurs from
durable commits.

Durable prompt/tool identity comes from the shared `packages/agent-core/src/agent-manifest.json`
manifest embedded by Rust and imported by TypeScript; tool and prompt hashes cover actual
descriptions, parameter schemas, and prompt template with parity tests. Precommitted Agent Loop
results are bound to a model-response ID and consumed once per response/tool call or JSON action
(including input matching). Startup durable recovery is separate from legacy recovery: in-flight
attempts become `unknown` without retry, committed checkpoints are never replayed, remaining
provisional rows become `not_executed`, and terminalization leaves no provisional results. Legacy
mutation IPC rejects durable-linked rows with `durable_operation_not_supported_by_legacy_ipc` before
side effects, and archived chats/projects are checked on all legacy staged change, terminal command,
and legacy run read/mutation paths.

## Durable file operations and approvals (Agent 0.2.2.2, migration 8)

Migration 8 adds `agent_pending_operations` and `agent_operation_events` without modifying migration 7.
Each operation is uniquely owned by a durable run, committed model request/checkpoint, and originating
native tool call or stable JSON-fallback action identity. Decision state (`pending`, `approved`,
`rejected`, `cancelled`) and execution state (`not_started`, `claimed`, `applying_or_starting`,
`running`, `succeeded`, `failed`, `unknown`, `not_required`) are separate columns. Same-run composite
foreign keys, unique result-message links, and partial unique native/JSON identities preserve ownership
and audit rows; operation events retain previous/next states and metadata.

Supported native and JSON file tools (`create_file`, `edit_file`, `apply_patch`, `delete_file`) create
one pending operation plus a provisional tool result during the response checkpoint transaction; the run
moves to `awaiting_approval` with its lease cleared. Proposal validation, path/symlink checks, sensitive
file rejection, content limits, original-state capture, and patch application to desired content happen
natively before persistence; no files are written at proposal time. `propose_command` remains
fail-closed at `durable_operations_not_implemented`.

Approval, rejection, and cancellation are explicit native commands with expected-run-version fencing and
idempotent repeats; approval records a decision but never executes. Execution requires an approved
`not_started` operation: a short immediate transaction claims it and persists `applying_or_starting`
before filesystem mutation; checks original-state hashes, applies create/edit/patch through atomic
replacement (delete removes the file), and persists succeeded/failed/unknown with the matching tool
result finalization. Conflicts preserve current files. Recovery reconciles `claimed` (reset to
`not_started`), `applying_or_starting`/`running` by observable original/desired/neither file state:
desired => reconciled success, original => reset for explicit retry, neither => `unknown` with
provisional result retained and no auto-retry. Runs stay paused in `awaiting_approval` or
`awaiting_operation_results`; no next model turn is allocated. Legacy IPC rejects operation-linked
staged records, and `prune_resolved` skips durable-run- or operation-linked staged changes.

## Durable command execution, verification, and resume (Agent 0.2.2.3, migration 9)

Migration 9 adds `agent_command_operations` and `agent_command_events` without modifying migrations 7
or 8. Durable commands are owned by one run, committed checkpoint, and native tool call or JSON
fallback action identity, with a unique provisional result-message link, immutable proposal fields
(program, arguments, cwd, reason, risk, timeout, pre-execution workspace fingerprint), separate
decision/execution states, attempt/claim/process metadata, bounded stdout/stderr and truncation,
unknown-outcome and acknowledgment/verification fields, and restrictive audit relationships.

`propose_command` from native tool calls or JSON fallback now creates one pending command operation and
one provisional result during the response checkpoint transaction; the run pauses in
`awaiting_approval`. Proposal validation reuses legacy program/argument/shell safety checks, active
project root and cwd containment, and native fingerprinting; it never executes a process. Approval,
rejection, and cancellation are explicit fenced native commands. Approved execution claims the
operation once in a short transaction, persists `starting` before spawn, records PID/attempt metadata
for audit only, bounds stdout/stderr and timeout, and persists terminal status only from observed
process evidence (`succeeded`, `failed`, `cancelled`, `timed_out`) or `unknown` when termination/outcome
cannot be confirmed. Cancellation is requested through the native runtime's live child handle; recovery
never signals a persisted PID and marks `claimed`/`starting`/`running` operations unknown on restart.
On Windows the native runtime assigns each child to a Job Object with kill-on-close and kills the
job for cancellation/timeout; a child can spawn descendants in the short interval before job
assignment, so an escaped descendant that also closes inherited pipes can evade confirmation. On
Unix the child starts in its own process group and the group is signaled (compiled for Unix, not
host-tested on this Windows machine). Persisted stdout/stderr are decoded and passed through bounded
redaction for common prefixed credentials, bearer tokens, and private-key blocks before storage, and
legacy live stream events pass through the same line-buffered redactor so tokens split across read
chunks are still matched; this is a pattern heuristic, not a guarantee against arbitrary secret
output. Stream readers use a bounded drain grace, and an open-stream or unconfirmed tree termination
(including a natural direct exit whose tree cannot be confirmed) records `unknown` instead of a
false terminal success. Commands are not OS-sandboxed and may access files or network beyond the
project; execution uses the project directory and sanitized environment without privilege
elevation. A narrow same-user TOCTOU window remains between final path rechecks and
create/rename/remove syscalls because Rust std lacks handle-relative no-follow operations;
replacements use unique `create_new` temp files, reject symlinks, recheck base hashes, and never
auto-retry unknown operations.

Unknown command outcomes require two separate actions: acknowledgment records that the user understands
the uncertainty without changing technical state or releasing the run; verification requires
acknowledgment, captures a fresh native bounded workspace fingerprint compared with the pre-execution
fingerprint, and records an explicit user-attested outcome (`completed`, `not_applied`, `partial`,
`unresolved`). Only `completed`/`not_applied` release the run; partial/unresolved remain blocked. The
historical execution stays `unknown` with no observed exit code, and the final tool result is marked as
user-attested, not an observed process exit. Fingerprints (`v2:`) recursively hash deterministic,
bounded workspace content (lexicographically sorted entries selected before entry-cap truncation,
per-file and total byte caps, depth cap, ignored dependency/build directories, sensitive files
hashed as metadata only), not external/network side effects. Unknown file operations gain explicit
reconciliation: desired state => succeeded, original state => failed `operation_not_applied` without
retry, neither/unreadable => still unknown. Agent Panel workflow E2E tests use a mocked Tauri bridge
to cover approval, execution, cancellation, timeout, unknown acknowledgment/attestation, stale
errors, reload state, multi-operation blocking, duplicate resume, and axe scans; they do not replace
live-provider or native-host QA.

`resume_agent_run` is a native immediate-transaction admission that validates active run, resolved
operations, verified unknowns, complete finalized history, no in-flight attempt, lease/version fencing
and run limits, then atomically acquires a new lease epoch and allocates the next model attempt;
duplicate/concurrent resume cannot create a second request. Known provider failures during a resumed
model call use `suspend_agent_model_request` (recoverable `interrupted` state with a failed attempt) and
can be explicitly resumed with a new attempt identity (`retry_of_attempt_id`); unknown provider
outcomes are not auto-retried. The production ChatView now routes agent tasks through
`runDurableProjectAgent`; the side panel has a Task tab for durable approval/execution, command
preview/disclosure, unknown acknowledgment/verification, file-unknown reconciliation, and explicit
resume. The legacy runner remains for legacy runs; durable runs never fall back to legacy mutation IPC.

## Durable read-only observation tools (Agent 0.2.3.1)

The production durable path executes `list_files`, `read_file`, `search_files`, and `project_info`
in Rust without creating file-operation or command rows and without requiring approval. Read calls
respect active run/project ownership, native path containment, symlink checks, segment-aware
sensitive-path exclusions (including `.env*`, `.npmrc`, `.netrc`, `.git-credentials`, `.aws/`,
`.ssh/`, private-key/certificate names), binary/UTF-8 checks, output bounds, and tool-call budgets.
`read_file` supports bounded line ranges (`start_line`, `line_count`), line-numbered content,
total-line count, explicit truncation metadata, and a fresh workspace fingerprint. `list_files`
returns deterministic sorted bounded depth listings with truncation/inaccessible flags;
`search_files` returns path/content hits with line numbers, bounded snippets, glob/case filters,
root `.gitignore` subset support, deterministic ordering before result limits, and explicit
result/scan truncation (4,000 candidate files, 20,000 scanned entries, depth 32, 16 MiB total content
scan cap; final serialized read/project metadata outputs are capped at 16 KiB). Native and JSON
fallback actions share the Rust executor, strict argument validation, and result JSON; JSON
success/failure messages are stored as final synthetic results linked to the checkpoint. Responses
with more than eight calls receive explicit final `tool_call_overflow` results instead of silent
dropping, and responses over the admitted call limit are rejected before commit. Read-only I/O and
the fresh fingerprint run synchronously inside the commit transaction; future work may move them out
or add a cached project profile.

## Runtime liveness, cancellation, and in-session recovery (Agent 0.2.3.2)

Durable leases retain a 60-second TTL. The renderer runner renews an active lease every 15 seconds
through existing owner/epoch fencing without incrementing `run_version`; renewal is single-flight,
starts only after lease acquisition/allocation (including resume), updates the active token after
renewal/commit/allocation, and stops on every terminal, paused, cancelled, error, or lease-loss exit.
An expired lease cannot be renewed; a stale owner cannot renew or commit after fencing. Renewal
failure immediately stops the renderer from allocating/committing, aborts the active model call,
queries native state, and invokes in-session recovery rather than continuing under rejected ownership.

Provider requests have a full-lifecycle timeout covering request dispatch, response headers,
response-body consumption, and SSE streams: 30 minutes for a streamed answer, which also fails after
5 minutes without data, and 10 minutes for an answer that arrives whole. A timeout returns
`provider_timeout` without automatic retry and does not claim provider rollback. The model caller preserves provider error
codes and only allows the tool-less JSON fallback for explicit tool-unsupported error codes; timeout,
cancellation, and unknown outcomes never trigger a second provider request. A timeout transitions
through in-session recovery so the in-flight attempt becomes `unknown`/interrupted rather than being
recorded as a known failed provider response. Cancellation is checked before dispatch and raced
against non-streaming send/body futures and SSE waits; cancellation after possible dispatch still
means provider processing may have occurred. Normal turns issue one HTTP request; the sole
exception is an explicit provider tool-unsupported error (`provider_tools_unsupported`), which
allows one tool-less JSON-fallback request. Timeout, cancellation, unknown outcomes, and generic
provider errors never trigger a second request.

Run-level cancellation (`cancel_agent_run`) is native-authoritative and idempotent. Active run
versions are required for non-terminal runs; terminal runs return their existing state. Cancellation
marks an in-flight model attempt `unknown` (never fabricated as provider-confirmed cancellation),
finalizes unlinked provisional results, cancels only approved+`not_started` file operations through
their normal result/event lifecycle (claimed/applying/running/unknown operations are untouched),
preserves pending/unresolved operations and history, clears the lease, bumps the run version, and
sets terminal `cancelled` with `cancel_requested_at` and a `run_cancelled` event. Pending/approved
commands remain under the existing command cancellation/unknown lifecycle; running commands are not
retroactively marked cancelled. Late outcomes from already claimed/applying/running file operations
or running commands still persist their result, result message, event, and run-version bump while the
run's terminal `cancelled` status is preserved (the run is never reopened). Allocation, commit,
renew, acquire, and resume reject cancellation.

`recover_agent_run` provides idempotent in-session recovery without restarting the app. Terminal runs
are returned unchanged (so a committed response recognized after IPC failure is not duplicated);
an active lease owned by another worker is never interfered with. When the caller's matching
owner/epoch holds the lease or the lease is absent/expired, stale in-flight attempts are marked
`unknown` (`model_request_outcome_unknown`), active in-progress states become `interrupted`, stray
leases are cleared, unlinked provisional results are finalized, and an `in_session_recovered` event
is appended in one immediate transaction. Stray/expired leases on created or paused runs are cleared
idempotently with a `stale_lease_cleared` event. Startup recovery is lease-aware: it skips runs with
an unexpired active lease, and the Tauri process also acquires a native OS single-instance lock
(standard file lock on a per-user temp lock path acquired before database open or startup recovery)
so a second app instance shows an explicit "already running" message and exits without touching
recovery, execution, or another instance's active work. Expired or absent leases are recovered
normally, including cancelled runs whose operations/commands were still active. Recovery never
retries provider requests, commands, or file operations. Approved-but-unexecuted file operations can
also be cancelled individually via `cancel_durable_operation`; claimed or applying operations remain
on their execution/recovery path. No schema migration was required; existing run statuses, lease,
attempt, operation, event, and `cancel_requested_at` fields support these transitions.

The Task tab states cancellation scope explicitly: "Stop the task" cancels the agent run and unstarted
approved file operations but does not stop an already-running command; "Stop command" is the control
for a running command. The conversation offers "Stop the task" during durable agent runs and "Stop the
answer" during ordinary chat streaming.
Polling for operation/command lists continues while any row is still claimed/starting/applying/
running even if the parent run is terminal, and fresh detail responses merge into cached list rows
by version so stale badges and cancel controls disappear. Terminal runs keep approve/execute
disabled but allow safe cleanup: pending operations/commands can be rejected and approved
not_started/unstarted or running commands can be cancelled while preserving the terminal run
status (late outcomes persist without reopening), and inspect/acknowledge/verify/reconcile remain
available for unknown states created by recovery, never auto-retrying. UI never
optimistically declares cancellation and always renders the native-returned state. On uncertain
commit/allocate/transcript/resume IPC failures the runner stops the heartbeat, queries/reconciles
native state through recovery, and never resubmits a non-idempotent action blindly.

## Authoritative context envelope, compaction, and snapshot lifecycle (Agent 0.2.3.3)

Context accounting uses Unicode scalar values (TS `Array.from(text).length`, Rust
`text.chars().count()`), never tokens, over `totalChars = systemChars + toolsChars + messagesChars`.
System instructions are measured trimmed; tool definitions use a sorted-key compact canonical JSON
profile; each message is measured as canonical JSON containing role, content, and present tool-call
IDs/names/arguments/toolCallId/toolName. `toolCallArgsChars` is a diagnostic subtotal inside
`messagesChars`, not added again. Global limits: system 32,000, tool definitions 32,000, messages
section 200,000, single message content 100,000, total envelope 264,000. Ordinary Ask requests share
this validation (the messages section now includes protocol framing/tool arguments). Durable runs
also enforce stored `maxContextChars` (8,000–200,000, default 120,000) against the complete envelope.
A request carries at most 400 messages; compaction drops the oldest groups first. Model token context
windows remain a separate, not-yet-wired concern.

Durable provider dispatch uses a native-bound command: it prechecks run state, lease
owner/epoch/expiry, matching in-flight attempt, request provider/model, and embedded manifest
identity, prepares provider availability (vault/base URL, no network), then measures/validates the
actual envelope, records a full envelope report and hash, and atomically inserts a deterministic
`dispatch:<attemptId>` `context_request_prepared` state event in the same transaction as the
one-time authorization.
A second dispatch invocation for the same attempt fails with `attempt_already_dispatched` before any
transport call; crash after authorization cannot auto-redispatch and is reconciled as unknown,
preserving existing no-auto-retry semantics. Budget/global-envelope rejection persists the attempt
and run failure with `context_budget_exceeded` (no authorization event, zero HTTP requests) before
returning the error. Because one attempt authorizes at most one provider request, durable runs do
not perform the tool-unsupported second-request fallback; legacy/Ask fallback remains restricted to
explicit `provider_tools_unsupported` errors.

Durable compaction derives a request view without mutating persisted transcript history. It pins
the original user goal, complete latest assistant tool-call batch and matching tool results, system
instructions, tool definitions, context snapshot, and a re-injected informational block
`Recorded plan (informational): ...` from the persisted plan. It removes only oldest complete
non-pinned turn/tool groups, measures the whole envelope after each removal, never splits tool
calls/results or multi-tool batches, is deterministic/idempotent, and fails closed with
`context_budget_exceeded` (native durable failure, no provider call, history preserved) when
mandatory state cannot fit. A 1 MiB tool argument is fully accounted and cannot evict critical state.

New project context snapshots are native-built `ProjectContextSnapshotV1` JSON stored in the
existing `context_snapshot` column (schema version 1, integer capturedAt, capturedBy "native", v2
workspace fingerprint, bounded project name/top-60 top-level entries, manifest flags, truncated
flag, optional previous fingerprint/refresh reason; ≤16,000 chars). Native construction reuses
summarize_project and workspace fingerprinting with before/after fingerprint coherence; sensitive
names are filtered; the absolute project root is not stored in the snapshot or included in the
model-visible rendered prompt. Renderer validates/renders V1 deterministically; malformed
JSON-like snapshots are rejected rather than treated as legacy; existing plain-text snapshots
remain readable as schema 0 under the envelope budget. Native run creation rebuilds V1 snapshots
itself instead of trusting a renderer-declared `capturedBy:"native"`.

Native `resume_durable_run` itself enforces context freshness for every caller (renderer runner
or direct `resume_agent_run` IPC). A read-only preflight validates active/manifest/status/version/
in-flight/lease state and computes the snapshot outside the SQLite transaction using native
fingerprinting (workspace-change coherence enforced). Inside the single resume transaction it
revalidates all lifecycle/history/step-limit constraints and the old fingerprint/snapshot guard,
then persists a refreshed V1 snapshot and workspace fingerprint in the same update as status/lease/
version before allocating the next attempt. Resume performs only its normal single version bump
(the renderer no longer pre-calls refresh before resume); a `context_refreshed` event with old/new
fingerprint, snapshot hash, reason `resume`, and version transition is emitted only when the
fingerprint changed or an empty/legacy schema-0 snapshot is upgraded to native V1. Unchanged V1
snapshots emit no refresh event and reuse existing snapshot/fingerprint; request_hash is computed
from the refreshed run. The standalone version-fenced `refresh_durable_run_context` command remains
available for explicit paused/interrupted refresh with no active lease (unchanged fingerprint is a
no-op); unchanged snapshots never bump version. Because approved file/command execution always
leaves a run paused without a lease and no model turn can dispatch until explicit resume, native
resume is the bounded freshness path after run-owned mutations; no file watcher or background
indexer exists.

Snapshot entry validation is shared between TS and Rust: C0/DEL/C1 controls are rejected (legacy
snapshots reject all control chars except newline/tab/CR); entries are non-empty, ≤200 Unicode
scalars, reject leading `/` or `\`, drive prefixes, `.`/`..` or empty path components after
splitting on both `/` and `\`, allow one trailing `/` directory marker, and permit internal
backslashes as literal filename characters for Unix platform fidelity (snapshot metadata is never
used for filesystem resolution). Native builder sanitizes controls/oversized names and skips
invalid entries while marking `truncated`; empty/control-only project names fail closed. Manifest
compatibility (stored prompt_version/tool_defs_hash vs embedded manifest) is checked on
allocation, resume preflight/transaction, dispatch precheck/authorization, and explicit refresh;
mismatch returns `run_incompatible` without allocating, dispatching, erasing history, refreshing
snapshot state, or terminalizing the old run. No database migration was needed.

## Observable durable workflow surface (Agent 0.2.4)

The native host exposes read-only workflow projections without new tables: `get_durable_run_timeline`
returns the bounded run summary, current plan, plan revisions, latest checkpoints, pending summary
and up to 100 chronologically ordered, control-stripped/allowlisted timeline items (no raw file
contents, command stdout/stderr, provider payloads, or credential material; command tokens in
titles are redacted). Valid native/JSON plans insert one `plan_recorded` event in the same commit
transaction with revision sequence, steps and replaced flag; older runs fall back to the stored
plan. `list_durable_attention` returns project-scoped attention rows for active/paused/interrupted
runs, terminal runs with unresolved/pending/unknown operations or unverified unknown commands, and
completed runs that no check confirms. The last kind is information only: it does not block the next
message in the chat (`attentionNeedsDecision`), and the host admits a new run there.
Tauri run creation uses a transactional per-chat admission guard that returns `chat_run_active`
(with existing run id/status) when the chat already has a blocking run or unresolved terminal work;
internal fixtures retain an explicit unguarded helper. Approved file/command claim transactions also
serialize active mutations per project across chats (`workspace_mutation_busy`) without a new table.

React Query hooks (`useDurableAttention`, `useDurableRunTimeline`, `useActiveDurableRun`,
`mergeDurableRunIntoCache`) treat native state as authoritative, poll only while active/unresolved,
merge run versions safely, and invalidate after workflow actions. Chat places the run in the
conversation, between the message that started it and the answer that followed: one status line, the
steps taken so far, one list with every proposed change and command, and a closed Details section (informational recorded
plan, step/tool/context budgets, bounded timeline, model-reported summary). It hydrates from
persisted state on reload even with the side panel closed. The open change or command stands beside
the conversation from 1280 px on, and below its row in a narrower window. Decisions use the same
native commands as the Task tab (`useFileOperationActions`, `useCommandActions`):
approval and execution stay two calls, and the second click of a double click is ignored so it cannot
do both. Unknown command outcomes are recorded in the Task tab. Home lists tasks that wait for the
user from `list_durable_attention`; Task/Changes/Commands badges and durable-aware
Changes/Commands notices remain. Resumed runs join shared active state, disable sending, and expose Cancel. Durable file ops
reuse line-diff `DiffPreview` with raw-patch fallback; durable commands reuse `parseTestSummary`.
Home hands its draft to Chat in memory (`taskDraft`, never persisted), where it is sent once in a new
chat. Home-to-Chat mode is preserved, New task opens a fresh draft, provider/model status is derived from
actual configuration, and stale Phase/read-only labels are removed. No schema migration was needed.

Remaining limitations: workflow projection is bounded/derived and refreshes by polling; structured plan
revisions/replanning, project intelligence, patch-engine rewrite, verification loop, Ask project
context, token-window budgeting and release hardening remain deferred.
## Evidence-based verification diagnostics and truthful completion (Agent 0.2.5.1)

Durable command execution no longer derives its timeout from the model loop's
`toolTimeoutMs`: effective command timeout defaults to 120 seconds, clamped natively to 1–300
seconds, while model tool/provider timeouts remain separate. Process stdout/stderr capture is
redacted incrementally before bounded head+tail retention; each stream records total character
counts, independent truncation flags, deterministic head/tail previews, and an explicit
`[... output omitted: N characters ...]` marker that cannot be clipped away. Legacy live stream
events remain redacted; persisted bounded output remains the source for previews (no duplicate
unrestricted output in events).

Each terminal command execution records a `VerificationReceipt` metadata event (hydrated into
previews from the persisted command row) with run/model-request/checkpoint/turn/call/attempt
identity, sanitized `commandDisplay` (sensitive flags redacted), cwd, risk, effective timeout,
conservative native command-kind classifier (`test|build|lint|typecheck|format|unknown` with
confidence; formatting, arbitrary unrelated commands, and metadata/no-run/watch/fix
invocations—including `=value` long-flag forms and no-test filters such as `--passWithNoTests` or
`go test -run '^$'`—do not establish verification pass), execution state, exit code, termination
confirmation, timeout/cancel flags/timestamps, output counts/truncation, advisory parsed test
summary (Cargo/Vitest/Jest/pytest/Node test runner/generic; framework, counts, shared-parser extraction, aggregated
multi-target Cargo summaries at high confidence, bounded failure names capped at 12 × 240 chars,
confidence, parser version, truncated-input flag; explicit no-tests output such as `no tests to
run/found/ran`, `[no test files]`, `0 passing`, `0 examples`, or `executed 0 tests` yields a
zero-count summary; the emitted head/tail marker auto-detects both production `characters` and
legacy `bytes` forms in Rust and TypeScript; shared golden fixtures), execution-start and
post-execution bounded workspace fingerprints plus coverage, `evidenceKind`
(`observed_exit|timed_out|cancelled|unknown|user_attested`), freshness (`fresh|stale|unknown`) and
stale reasons. Proposal and verification-unknown fingerprints are precomputed outside SQLite write
transactions and revalidated inside the transaction; execution-start and post-execution
fingerprints are captured outside transactions and stored with the receipt. Later successful file
operations, tracked workspace changes, or divergence between execution-start and post-execution
fingerprints (`workspace_changed_during_verification`) invalidate prior evidence. Standard verifier
cache/artifact paths (for example `.pytest_cache`, `.ruff_cache`, `.mypy_cache`, `.eslintcache`,
`.tsbuildinfo`, coverage and Playwright output directories) are excluded from the workspace
fingerprint so they do not self-invalidate a passing verification. Output/parser truncation,
low-confidence parser output, parser-detected failures, and zero-executed-test summaries
(`parser_no_tests`) also block fresh/passed completion. Unknown-outcome attestation remains a
distinct user-attested evidence kind (execution state unknown, exit code null) and never maps to
observed success; `partial` and `unresolved` outcomes keep verification required and are not
labelled as completion attestations.

At finish commit, native code precomputes the current workspace fingerprint outside the
transaction, validates the usual run/attempt/lease/version/history invariants, rejects unresolved
work, evaluates operation/command receipts and freshness deterministically, and appends a
`run_completion_assessed` event atomically with the checkpoint. `agent_runs.status` values are
unchanged: `completed` is lifecycle-only. `CompletionAssessment.kind` distinguishes
`unverified`, `execution_confirmed`, `partially_verified`, and `verification_confirmed`, while the
model text is retained separately as `reportedSummary`; stale/failed/attested/unclassified evidence
cannot upgrade completion. Completion evidence results are bounded to the latest 20 commands.
Later late results do not rewrite historical assessments; projection recomputes current
freshness/staleness against the latest workspace and mutations, styles completion events with
blockers or stale reasons as warnings, and labels only `verified` completed/not_applied unknown
commands as user-attested. Timeline projection exposes `completion`, `verification` (status,
bounded latest receipts, current receipt, stale reasons), sanitized command display, effective
timeout, and parser confidence/truncation. Attention includes terminal runs with
unverified/partially verified completion or failed/stale/partial verification without keeping
fully verified runs permanently active.

Chat renders explicit labels (`Run completed · Unverified`, `Execution confirmed`,
`Partially verified`, `Verification passed` with scoped check count) and separates the
model-reported summary from observed evidence; a compact verification summary shows check status,
observed-vs-attested wording, failure tail, truncation, stale/re-verification reasons, and a review
CTA. The Task tab adds a single-column Checks section with latest receipt, timeout/exit/
termination details, parser confidence, head/tail output, attestation and stale labels, completion
assessment, and collapsed bounded history. Partial/unresolved outcomes render as “Verification
still required — run remains blocked” rather than attested completion. Receipt-less raw output may
show an advisory neutral parsed summary but never green evidence; all green-eligibility helpers
require a qualifying kind (`test|build|lint|typecheck` with non-low confidence), safe observed
exit/freshness, positive executed tests, and (for completion) present verification data. No green
pass styling is used for failed, timed-out, cancelled, unknown, user-attested, truncated/
low-confidence, zero-test, or stale evidence.
Durable operation path validation now applies the same Windows colon/ADS and reserved-device-name
lexical rejection as `path_guard`. No schema migration or manifest/tool schema change was required.

Remaining limitations: commands are not OS-sandboxed; Windows process-tree ownership has a
CreateProcess-to-job-assignment race where an escaped descendant that closes inherited pipes can
evade confirmation, and Unix process-group paths are host-untested; no
retention/purge/archive restoration; command-output redaction is heuristic; workspace fingerprints
do not cover external side effects and truncate deterministically beyond configured caps; file
mutations retain a narrow same-user path TOCTOU window; legacy `trimMessages`/`runProjectAgent`
still use renderer-side content-only UTF-16 trimming, while durable runs use the authoritative
whole-envelope compaction and native budget described above; legacy schema-0 plain-text snapshots
are passed through verbatim and may therefore contain arbitrary text/paths (only new native V1
snapshots guarantee omission of the absolute workspace root); provider failure during initial start
uses the same recoverable suspension path;
patch application supports standard unified hunks; durable read-only tools are bounded and
deterministic but do not provide a full project index, symbol graph, or automatic managed
`.gitignore`; Windows symlink tests are skipped when the host lacks symlink privilege; provider
timeouts/cancellation cannot prove the provider skipped processing after possible dispatch; run
cancellation does not signal an already-running approved command (use the command-specific lifecycle);
lease heartbeat timers are renderer-lifetime bound, so renderer close/sleep/crash stops renewal and
the run can only be recovered after lease expiry or explicit reconciliation (no native background
keeper); Unix single-instance lock defaults to a shared temp path so multi-user hosts should
override `KLOSTER_INSTANCE_LOCK_PATH`; tool-unsupported fallback is available only to non-durable/legacy turns and is disabled for durable
one-time dispatch; char budgets are not token estimates and model context-window metadata is not yet
wired; prompt assembly remains renderer-side with native validation enforcement; native resume
enforces snapshot freshness (explicit refresh only on changed workspace or legacy snapshot
upgrade); snapshots refresh on explicit resume (no model dispatch while paused); direct native
sandbox/macOS/Linux runtime validation and live-provider release QA remain outside this phase.

## AI protocol and provider gateway (implemented in Phase 3)

The shared TypeScript contract lives in `packages/ai-protocol`; the Rust host mirrors it at the IPC
boundary. Streaming uses a Tauri channel of normalized events:

```ts
type StreamRequest = {
  provider: "openai" | "anthropic" | "google" | "openai-compatible";
  model: string;
  messages: ChatMessage[];
  systemInstructions?: string;
  settings?: { maxTokens?: number };
  tools?: ToolDefinition[];
};

type AnswerEnd = "complete" | "cancelled" | "cut_off" | "refused" | "invalid";

type AiEvent =
  | { type: "text_delta"; text: string }
  | { type: "usage"; inputTokens: number | null; outputTokens: number | null }
  | { type: "completed"; stopReason: string | null; end: AnswerEnd; toolCalls?: ToolCall[] }
  | { type: "error"; code: string; message: string };
```

Implemented provider paths:

- OpenAI: `/responses` streaming with `store: false`; `/models` for catalogs.
- OpenAI-compatible: `/chat/completions`, streamed for text and whole for tool turns; `/models`.
- Anthropic: `/messages` streaming (Messages API headers) and `/models` with the token limits of each
  model.
- Gemini: `:streamGenerateContent?alt=sse` and `/models`, including provider-reported token limits
  and generation methods.
- Requests are limited (messages, content size, answer tokens), cancellable by request id, and
  normalized to the events above. Errors are truncated and redacted against the active key. An answer
  may use up to 32,000 tokens, or the lower limit that the provider reports for the model. Sampling
  settings are never sent. A chosen level of reasoning goes only to OpenRouter and Kloster, whose lists name
  the levels of each model (ADR-0024); an agent task stores it in its model settings.
- A stream that ends without the provider's closing event is an error, never a finished answer. Tool
  calls are passed on only when the answer ended as `complete`.
- `ai/assembly.rs` collects a streamed tool turn. `ai/turns.rs` and `ai/turn_store.rs` keep the
  provider's reasoning items and signatures for the open run and send them back to the same provider
  and model. A trigger deletes them when the run ends.
- Image inputs are not implemented; capability flags report them as `false`. Live provider validation
  requires user API keys and is a manual QA item.

## Agent loop contract (Phase 5 foundation, Phase 6 staging)

- `packages/agent-core` runs a JSON-action loop (`plan`, `tool`, `finish`) with a tool allowlist,
  step/time/context limits, abort signal, parse-failure feedback, and context trimming. Tool
  executions are persisted as audit steps; only structured plans/tool activity are shown, never
  hidden chain-of-thought.
- Read-only tools: `list_files`, `read_file`, `search_files`, `project_info`. Phase 6 adds
  `create_file` and `edit_file`, which only stage full-file proposals for approval; the agent cannot
  write, delete, or apply.
- Edit mode uses the same loop with 10 steps and 40 tool calls; Agent mode has 25 steps and 100 tool
  calls. At a limit the run stops and the user can continue it. Both stage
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
src/components/chat/     Composer, mode choice, model selector, message list, markdown, code
src/components/changes/  Diff viewer with explicit accept/reject actions
src/components/commands/  Terminal command proposal, approval, output, and history panel
src/components/durable/  Task progress, decisions, side review, results, task panel
src/components/home/     First-start steps and task lists
src/components/models/   Connecting a model, shared by first start and Settings
src/components/settings/ Language, model connections, and preferences
src/components/projects/ Project registry, file tree, read-only preview pane
src/hooks/               Shortcuts, app info, projects, files, chats, messages, AI, agent, changes, commands
src/i18n/                Interface texts in eleven languages, dates, number forms, error texts
src/stores/              Persisted UI preferences, active project/chat, selected model
src/services/            Typed invoke wrappers: projects, files, chats, messages, AI, agent, changes, commands
src/styles/              Design tokens and base layers
packages/ai-protocol/    Shared TypeScript AI contracts
packages/agent-core/     Provider-independent bounded agent loop, native/JSON actions, tool safeguards
src-tauri/src/ai/        BYOK vault, model catalogs, HTTP/SSE provider transport, commands
src-tauri/src/agent.rs   Agent run/step persistence commands
src-tauri/src/staged_changes.rs  Staged writes, hash conflicts, approval, atomic apply
src-tauri/src/process.rs  Command proposals, approval, execution, output, timeout/cancel, history
src-tauri/src/native_dialog.rs  System dialogs for commands and folders, in eleven languages
src-tauri/src/           Dialog grants, path validation, messages, search, SQLite, attachments
src-tauri/                Tauri host, window config, CSP, capability allowlist
```

The public website in `apps/site` is a separate static build. It shares only the color tokens and the
Tailwind theme with the desktop app and has no connection to it (ADR-0013). Its six
languages are described in ADR-0029, and its download buttons, which lead to GitHub Releases, in ADR-0017.

Deliberately absent from the app: cloud sync. Managed models appear only in a build with a server address; the desktop app remains standalone and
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
- [ADR-0011](adr/0011-read-only-git-inspection.md) — fixed read-only Git status and diff panel.
- [ADR-0012](adr/0012-security-hardening-after-audit.md) — native approval dialogs, hardened Git
  inspection, endpoint and transport rules, and the remaining known gaps.
- [ADR-0013](adr/0013-public-website-and-ads.md) — static public website, ads only on guide articles,
  and an app without ads.
- [ADR-0014](adr/0014-provider-requests-and-task-limits.md) — provider requests, cut-off answers, and
  tasks that pause at their limit.
- [ADR-0015](adr/0015-interface-languages-and-first-start.md) — interface in English, Russian, and
  Uzbek, plain words, and the first start.
- [ADR-0016](adr/0016-installers-and-updates.md) — installers built and tried in CI, signatures, and
  updates that install only on request.
- [ADR-0017](adr/0017-website-languages-and-downloads.md) — website in three languages, download
  buttons, and ads only in languages that AdSense supports.
- [ADR-0018](adr/0018-work-that-goes-on-and-problem-reports.md) — work that goes on when the view
  changes, a copy of the database before an update, and problem reports that only the person sends.
- [ADR-0019](adr/0019-more-interface-languages.md) — Spanish, Turkish, and Simplified Chinese added
  to the desktop interface and installer.
- [ADR-0020](adr/0020-session-only-autopilot.md) — session-only Autopilot after a checked risk
  acceptance; automatic file/command approval with unknown outcomes and errors left to the person.
- [ADR-0021](adr/0021-mcp-servers-and-skills.md) — MCP servers whose calls are approved like commands, and
  skills that the model reads.
- [ADR-0022](adr/0022-openrouter.md) — OpenRouter as a provider.
- [ADR-0023](adr/0023-ways-to-connect-a-model.md) — Ollama, signing in to OpenRouter, and known services.
- [ADR-0024](adr/0024-server-for-managed-models.md) — a server that gives access to models with credits and
  limits; optional, and separate from own keys.
- [ADR-0027](adr/0027-commands-off-the-window-thread-and-links.md) — commands that do not freeze the window, and
  links from answers that open after a question.
- [ADR-0028](adr/0028-sign-in-with-google-and-github.md) — signing in to Kloster with Google and GitHub through our server.
- [ADR-0029](adr/0029-website-in-six-languages.md) — the website in the six languages of the app.
- [ADR-0030](adr/0030-gaps-closed-before-the-beta.md) — undo, project rules, pictures, web pages, and several tasks at once.
- [ADR-0031](adr/0031-five-more-languages.md) — German, French, Brazilian Portuguese, Japanese, and Korean.
- [ADR-0032](adr/0032-accounts-before-models.md) — accounts that work before our own models and payments are open.
- [ADR-0033](adr/0033-a-profile-in-the-account.md) — a name, a picture, and ways to sign in on the account page.
- [ADR-0034](adr/0034-accounts-on-a-host-that-sleeps.md) — accounts alone on Vercel and Neon, which stop between requests.

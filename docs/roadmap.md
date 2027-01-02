# Roadmap

Statuses are honest: a phase is complete only when its acceptance criteria are verified.

## Phase 0 — Foundation

**Status:** complete. Native dev build and launch verified on 2026-12-13.

Delivered: git repository, pnpm monorepo, Tauri 2 + React 19 + TypeScript 6 + Vite 8, Tailwind,
ESLint/Prettier, Vitest/RTL, strict CSP, minimal capability allowlist, documentation, frontend build.

Verified:

- Visual Studio Build Tools 2022 + Desktop C++ workload (MSVC 14.44, Windows SDK 10.0.26100) on D:;
  `rustc` links successfully.
- `pnpm tauri dev` compiled and opened the native window; the workspace UI, bundled fonts, and dev CSP
  rendered correctly.
- Default window size reduced to 1280×800 so it fits a 1080p display at 125% scaling.
- Native capture saved as `docs/assets/ui/08-native-window.png`.
- Production packaging landed in Phase 8: a Windows NSIS installer builds and passes an
  install/launch/uninstall smoke test. macOS/Linux packaging remains open.

## Phase 1 — Workspace UI

**Status:** complete. Later phases extend this shell without replacing its layout or state model.

Delivered:

- Design tokens and base layers (graphite surfaces, ember accent, Inter/JetBrains Mono).
- App shell with responsive sidebar (rail + mobile overlay), top bar, main workspace.
- Home, Projects, Chat shell, Settings views; Context/Changes panel.
- Composer with Ask/Edit/Agent mode control and a provider-gated send path.
- Persisted UI preferences and keyboard shortcuts.
- Empty, loading, and permission-gated states; desktop and mobile renders verified.

Closed in the Phase 1 polish pass:

- Mobile context panel now has a backdrop and closes on Escape or backdrop click; the sidebar overlay
  remains covered by Playwright.
- `AppErrorBoundary` and project/chat/provider empty and error states have regression tests.
- Playwright covers desktop/mobile navigation, panel dismissal, and skip-link focus into the workspace.
- Captures `01`–`07` were refreshed from the current build on 2026-12-15.
- Deep-linking is intentionally deferred: the single-window desktop shell keeps view state in Zustand,
  and no hash-route contract is required by the approved architecture.

## Phase 2 — Local project management

**Status:** complete; native QA passed on 2026-12-14. Restart persistence and missing-grant permissions
are now covered by automated file-backed tests, and the Projects screenshot is refreshed.

Delivered:

- Scoped `tauri-plugin-dialog` access (`dialog:allow-open` only) and a Rust project command module.
- Canonical folder grants with traversal and symlink-escape tests.
- SQLite via `rusqlite` in the Tauri host with versioned migrations for projects, settings, chats,
  and messages, plus indexes and foreign-key cascades.
- Project registry: add, list, rename, remove, mark opened; registry-only deletion that never
  touches files.
- Read-only file tree and text previews scoped to the granted root, with exclusion rules, entry
  limits, binary detection, truncation reporting, and sensitive-name hiding/rejection for tree,
  previews, attachments, and Git inspection.
- Project-scoped chat shells persisted in SQLite; active project/chat selection restored across
  restarts.
- 26 Rust tests and 19 Vitest tests covering the new boundaries and UI flows.

Acceptance criteria:

- [x] Folder picker creates a project with an explicit grant; cancel changes nothing.
- [x] Rust canonicalizes paths and rejects traversal/symlink escapes with tests.
- [x] SQLite migrations create projects, settings, chats, messages (minimal) with indexes.
- [x] Project registry persists across restarts; rename/remove updates the registry only.
- [x] File tree and file previews are read-only, scoped to the granted root, and hide/reject
      sensitive filenames.
- [x] Removing a project never deletes files; the UI states this clearly.
- [x] Recent projects and last-opened project restore correctly.
- [x] Tests: Rust path-boundary unit tests, SQLite migration tests, store/component tests.
- [x] File-backed SQLite reopen restores the project, last-opened timestamp, and chat shell.
- [x] A removed or inaccessible grant root fails closed with `project_root_unavailable`.

Native QA confirmed open, cancel, rename, remove, preview, and restart persistence. The refreshed
Projects screenshot is in `docs/assets/ui/02-projects.png`. No Phase 2 items remain.

## Phase 3 — Providers and BYOK

**Status:** implemented; automated checks, a local SSE end-to-end test, and live OpenAI-compatible QA
pass. Live official OpenAI/Anthropic/Gemini QA still requires user keys (no real keys are stored in
the repository, and no fake responses are used).

Delivered:

- `@kloster/ai-protocol`: shared TypeScript provider, model, request, and normalized event contracts.
- Rust BYOK vault using the OS credential store (`keyring`); keys are never returned to the renderer,
  SQLite, or logs. Saving, replacing, disconnecting, and status reporting are wired.
- Rust provider gateway for OpenAI, Anthropic, Gemini, and OpenAI-compatible endpoints using official
  HTTP APIs, with SSE parsing, typed events, cancellation, and error redaction.
- Provider model catalogs fetched from provider APIs, cached in non-secret SQLite settings, and
  refreshable; unknown per-model capabilities remain `null` instead of being guessed.
- Tauri `Channel<AiEvent>` streaming with `text_delta`, `usage`, `completed`, and `error` events.
- Settings provider UI: connect, save & test, model counts, refresh, disconnect, and a real streaming
  test against a chosen provider model.
- Composer model selector wired to configured providers and cached/fetched catalogs; selection
  persists as a UI preference. Composer sending is implemented in Ask mode (Phase 4).
- Live QA on 2026-12-15: the configured OpenAI-compatible endpoint validated **174 provider-reported
  models** and returned a real streamed response without exposing the credential.
- 55 active Rust tests (including a local SSE HTTP integration) plus an ignored Windows vault
  round-trip self-test, and 26 Vitest tests at the end of this phase.

Acceptance criteria:

- [x] Provider adapters for OpenAI, Anthropic, Gemini, and OpenAI-compatible endpoints use official APIs.
- [x] Streaming yields the internal event protocol; errors are typed and redacted.
- [x] Capability metadata is conservative and provider catalog data is not hardcoded.
- [x] Keys are stored in the OS vault through Rust, never in React/SQLite/logs.
- [x] Connection validation, key rotation/removal, and status reporting work per provider.
- [x] Tests cover protocol parsing, error mapping, redaction, SSE parsing, and command wiring.
- [x] Live OpenAI-compatible validation and streaming against a configured endpoint.
- [ ] Live QA with official OpenAI/Anthropic/Gemini credentials (manual; requires user keys).
- [ ] macOS/Linux credential-vault QA (Windows round-trip verified).

Remaining before closing:

1. Run live QA with official OpenAI, Anthropic, and Gemini credentials and record results.
2. Capture the settings/provider UI in the native window for documentation.
3. Close the two QA items above when credentials and macOS/Linux machines are available.

## Phase 4 — Chat

**Status:** implemented; automated checks and live OpenAI-compatible chat QA pass. Live official
provider-key QA remains a follow-up.

Delivered:

- SQLite migration 2 adds provider/model/status/error/attachments/updated_at to messages; v1в†’v2
  upgrades are tested.
- Persisted user and assistant messages with auto-title, chat rename, confirmed deletion, and
  restore across restarts (covered by a file-backed SQLite reopen test).
- Streaming chat in Ask mode through the Rust gateway, with markdown/code rendering, cancellation,
  retry, model switching, and assistant metadata.
- Completion/cancellation/error persistence with partial text and redacted errors; no per-token
  database writes.
- Project-file attachments: native picker, canonical path validation, text-only snapshot storage,
  attachment chips, and inclusion in provider context as untrusted data.
- Live QA on 2026-12-15: a real streamed reply from the configured OpenAI-compatible endpoint was
  persisted with provider/model metadata and restored after a full application restart.
- Test suite at the end of this phase: 75 active Rust tests (plus the ignored vault self-test) and 49
  Vitest tests.

Acceptance criteria:

- [x] Messages persist through Rust/SQLite and restore across restarts.
- [x] Streaming responses render in the thread with cancellation, retry, and model switching.
- [x] Assistant completions, cancellations, and failures are persisted with status metadata.
- [x] Project file attachments and references are validated and stored with the message.
- [x] Chat rename, confirmed delete, auto-title, and local history restore work.
- [x] Markdown, syntax-highlighted code blocks, and copy controls render in responses.
- [x] Search across chat titles and message bodies (SQLite FTS5 with prefix tokens and LIKE fallback).
- [x] Live OpenAI-compatible streaming chat persisted across a full app restart.
- [ ] Live QA with official OpenAI/Anthropic/Gemini credentials (manual; requires user keys).

Remaining:

1. Run a live chat against official OpenAI, Anthropic, and Gemini with real keys and record results.

## Phase 5 — Agent engine

**Status:** implemented for read-only project context plus staged file/command tools, with native
provider tool calling primary and JSON-action fallback. Live OpenAI-compatible native-tool agent QA
passed; official provider-key QA remains.

Delivered:

- Migration 3 adds `agent_runs` and `agent_steps` with run/step status, ordering, and chat cascade;
  typed commands persist plans, tool activity, cancellation, and summaries.
- Context engine builds a bounded project summary (root, top-level entries, detected manifests)
  without reading file contents or sensitive names automatically.
- Read-only tools: scoped `list_files`, `read_file`, `search_files` (paths and text contents), and
  `project_info`; sensitive files (`.env`, keys, certificates, SSH keys) are excluded from tool output.
- `packages/agent-core`: bounded loop, tool allowlist, native tool-call handling, strict JSON-action
  fallback parser, parse-failure feedback, 6-step and 120-second limits, cancellation, and context
  trimming. No hidden chain-of-thought; only structured steps are shown.
- Native provider tool calling: normalized `tools`/`toolCalls` protocol plus non-streaming tool turns
  for OpenAI/OpenAI-compatible, Anthropic, and Gemini (tool definitions, assistant tool calls, and
  tool-result messages). JSON-action fallback remains for providers/models that reject tools.
- Agent mode is wired into Chat: user goal, live plan/tool timeline, Stop, persisted run history, and
  a final summary appended as an assistant message. Phase 6 adds staged Edit/Agent file proposals.
- Live Agent QA on Windows: the compatible model planned, recovered from an invalid JSON action,
  read `README.md`, staged `AGENT_QA.md`, proposed `git status --short`, and finished. The run and
  steps persisted; nothing was written or executed before approval.
- Live native-tool QA: steps were `tool:read_file`, `tool:create_file`, `finish` with no `Plan` or
  `Invalid agent action` legacy-fallback steps; staged content was exactly `NATIVE_OK`.
- Tests: 75 active Rust tests (plus the ignored vault self-test) and 49 Vitest tests at the end of
  this phase.

Remaining:

- Live agent QA with official provider keys.
- Legacy JSON-action fallback is retained for providers or models that reject tool calling.

## Phase 6 — File modifications

**Status:** implemented for staged full-file create/edit, safe deletion, unified patch proposals, and
accept-all. Live OpenAI-compatible Agent/Edit approval QA passed; official provider-key QA remains.

Delivered:

- Migration 4 adds `staged_changes` with project/chat/agent-run association, base hash/content,
  proposed content, status, and timestamps; only one pending change per project/path.
- Agent tools `create_file`, `edit_file`, `apply_patch`, and `delete_file` only stage proposals; they
  cannot write or delete directly. `apply_patch` applies a unified diff against the current text and
  stages the resulting full proposal, rejecting sensitive, binary, truncated, oversized, or no-op
  patches.
- Changes panel lists pending files and renders a line diff with added/removed counts, accept,
  reject, and accept-all actions. Acceptance is the only write/delete path.
- Apply re-reads the file and compares a SHA-256 base hash; external changes abort with
  `file_conflict` and leave the file untouched. Writes use a temp file + rename and preserve
  permissions on replacement; deletion removes only the approved regular file.
- Sensitive files, binaries, and content over 1 MiB are blocked from staging and manual
  preview/attachment paths; historical sensitive attachment snapshots are redacted on read.
- Resolved staged rows are retained for 30 days and pruned at startup; pending rows are never pruned.
- Edit mode uses the agent loop with a four-step budget and stages changes for approval.
- Live QA on Windows: after agent staging and diff review, `AGENT_QA.md` was written only on Accept;
  the pre-approval file read failed and the accepted content matched exactly.
- Live delete/accept-all QA: two creates plus a delete were applied sequentially only after approval;
  both files were created and the approved file was removed.
- Live unified-patch QA: the agent read `src/calc.ts`, staged a unified diff changing `return 1` to
  `return 2`, the file stayed unchanged before approval, and the patched content applied on Accept.

Acceptance criteria:

- [x] File creation/editing/deletion/patching is staged before application; diffs are reviewable per file.
- [x] Accept/reject/accept-all is explicit; rejected changes never touch disk.
- [x] File version/hash conflict detection aborts safely.
- [x] Sensitive/binary/large-file protections and Rust path validation are enforced.
- [x] Agent-created changes are attributed to project/chat/run and persist for audit.
- [x] Live OpenAI-compatible Agent staged edit, patch, delete, and accept-all QA passed.
- [x] Unified `apply_patch` proposals for compact multi-hunk changes.
- [x] 30-day retention for resolved staged rows.
- [ ] Live QA with official provider keys.

Remaining:

1. Run live Agent/Edit QA with official provider keys and capture native changes screenshots.
2. Consider direct hunk storage if full-file staged snapshots become too large for typical patches.

## Phase 7 — Terminal and git

**Status:** implemented for controlled, approved commands plus a read-only Git inspection panel. Live
Windows Git QA passed; macOS/Linux command QA remains.

Delivered:

- Migration 5 adds `command_runs` with project/chat/agent-run association, exact program and
  argument array, cwd, reason, risk level, status, output, exit code, and timestamps.
- Every command is proposed first and requires explicit approval; agent tools can only propose,
  never execute. Commands are not sandboxed and this is stated in the UI.
- Execution runs in the background with live stdout/stderr streaming over a Tauri Channel, output
  capture (256 KiB per stream), 1–300 second timeout, cancellation, and exit-code/status history.
  Stale running commands are marked interrupted on restart.
- Program names are PATH-only (no shell interpreters), cwd is revalidated inside the project, the
  environment is sanitized, and Windows `.cmd` shims only accept restricted arguments. Risk is
  classified low/medium/high (installs, destructive, privileged, and network commands are high).
- Commands tab provides manual proposal, approval, rejection, cancellation, streaming output, and
  history; git status/diff and test runs can be executed through approved proposals.
- Git tab performs fixed read-only inspection: top-level repository-root verification, porcelain v2
  branch/status parsing, and no-pager/no-external-diff/no-textconv diffs for a validated selected
  path. It exposes no arbitrary arguments or repository mutations (ADR-0011).
- Live QA on Windows: after approval, `git status --short` ran from the project root, completed with
  output `?? AGENT_QA.md`, and remained visible in command history.
- Live Git UI QA: a modified `README.md` diff (both staged and working-tree sections) and untracked
  `notes.md` state rendered correctly, with branch `master`, no console/page errors, and no
  repository mutation.
- Command output is parsed for common test runners (cargo, Vitest/Jest, pytest) and summarized as
  passed/failed/ignored/skipped badges plus failed test names after completion; parser unit tests
  cover each format.
- Live Commands QA ran real `cargo test` through the UI and rendered parsed pass/ignored badges;
  native capture `11-commands-panel.png` was added.
- Live streaming QA: a Node process emitted `STREAM_ONE`, slept two seconds, then emitted
  `STREAM_TWO`; the first chunk appeared in the UI while the command was still `running`, then the
  completed history stored both chunks.
- Tests cover proposal validation/risk/rejection and a real approved process execution with
  output capture.

Acceptance criteria:

- [x] Commands are shown before execution and require explicit approval.
- [x] Commands are project-scoped, argument-array based, environment-sanitized, and avoid direct shell use.
- [x] Output, exit codes, timeout, cancellation, live streaming, and persistent history work.
- [x] High-risk installs/destructive/privileged/network commands are classified and warned.
- [x] Stale running commands are marked interrupted on restart.
- [x] Live Windows QA for approved git status execution, streamed output, and output capture.
- [x] Read-only Git panel for branch/status/diff with live Windows verification.
- [ ] Live command/git/test QA on macOS/Linux.
- [ ] OS-level sandboxing (not claimed).

Remaining:

1. Live QA and screenshots for macOS/Linux command/git/test flows.
2. Optional individual passed-case listing and OS-level isolation; do not claim sandboxing before
   that.

## Phase 8 — Stabilization and release

**Status:** the installers for Windows, macOS, and Linux are **ready for internal testing**; they are
**unsigned** and **not published**. Packaging and updates are verified in CI on all three systems.
Installed security smoke, browser E2E/axe checks, packaged CSP/console checks, frontend code-splitting,
targeted approval-boundary tests, and native command/staged-change QA are verified on Windows. Code
signing, the update key, and official-provider live QA remain open.

Delivered:

- Playwright + axe browser QA using installed Edge: 7 tests cover desktop navigation, mobile
  sidebar/context-panel overlays, skip-link focus, and WCAG 2.2 A/AA scans of Home, Settings, and
  mobile Home; all scans report zero violations.
- The installed NSIS app was audited over WebView2 CDP on Home, Projects, and Settings: the Tauri
  runtime was detected, all lazy chunks loaded, and there were no console/page errors and no axe
  violations under the production CSP.
- Native Windows QA verified an approved `git diff` command completes in history without a reload,
  and an accepted staged change writes only after explicit approval.
- Targeted native boundary tests now reject staged traversal/sensitive paths, command cwd escapes,
  and repeated decisions on an already-rejected command.
- Lazy-loaded Projects, Settings, and Chat views. The production frontend build emits a 479.35 KB
  main JS chunk (148.74 KB gzip), a 301.72 KB Chat chunk (91.66 KB gzip), and small Projects/Settings
  chunks; the prior single-bundle size warning is gone.
- `pnpm --filter @kloster/desktop tauri build --bundles nsis` builds a 4.30 MiB Windows installer in
  the configured D: target directory.
- The installer silent-installs to a temporary directory, the app launches with the native
  `Kloster AI Studio` window, and the silent uninstaller removes the install directory.
- `pnpm check` passes: 21 Vitest files / 66 tests, lint, and typecheck. 92 active Rust tests pass
  (plus one ignored Windows-vault round-trip test).
- A production dependency audit reports no high-severity advisories.
- A workflow for NSIS, `.dmg` for both Mac chips, AppImage, and `.deb`, with tests on fresh machines and
  a draft release for a tag (ADR-0016).
- The app finds a new version on GitHub and installs it on request. CI proves it on each system: an old
  version replaces itself, opens again, and keeps the data. In a rehearsal on Linux, packages with a
  foreign signature, without a version in the signature, or for another version were refused.
- The Windows installer speaks English, Russian, and Uzbek.

Acceptance criteria:

- [x] Production frontend build and Windows NSIS installer.
- [x] Install/launch/uninstall smoke test.
- [x] Frontend code-splitting removes the single-bundle size warning.
- [x] Playwright/E2E and accessibility audits.
- [x] Packaged-webview console/CSP audit.
- [x] Targeted security-boundary tests for path and approval boundaries.
- [x] Native Windows approved-command and staged-change QA.
- [ ] Code signing and SmartScreen/release distribution.
- [x] macOS/Linux packaging and validation on fresh machines.
- [x] Updates with signed packages, tested on all three systems.
- [ ] Update key of the owner, without which updates stay off.
- [ ] Official provider live QA; OpenAI-compatible chat/Agent/staged-edit/git-command QA passed.
- [x] Vault round-trip on macOS and Linux.
- [ ] Approved commands on macOS and Linux with a real project.

Remaining:

1. The owner makes the update key and buys the certificates
   ([how to release](releases/how-to-release.md)); then add the signing step for Windows.
2. Try the installers by hand on Windows 10/11 and on a Mac, downloaded with a browser.
3. Run official-provider live QA and finish the command checks on macOS and Linux.
4. Keep the Playwright/axe suite green as UI and agent surfaces evolve.

## Backend — later

- Done locally (ADR-0024): FastAPI with auth, model catalog, streaming (SSE), credits, limits, and the owner's
  page, tested against a fake OpenRouter. The provider "Kloster" in the app: sign-in, credits, a rate for each model
  and level of reasoning.
- Done locally, not published (ADR-0026): an Account section in the app and an account page on the website: sign-in, plan,
  balance, buying, spending of the month, deletion. The page also has usage by day and model with a chart and a table to
  save, the requests, payments, where credits came from, signed-in devices, a limit for the month, and emails when credits
  run out.
- Done locally, not published ([ADR-0028](adr/0028-sign-in-with-google-and-github.md)): signing in with Google and GitHub on the
  account page and in the app. Tested with stand-ins for both companies. Open: the owner's apps at Google and GitHub, and
  a try with the real ones.
- Done locally, not published ([ADR-0032](adr/0032-accounts-before-models.md)): accounts without models and payments, in the
  server, the app, and the website with its policy. Open: the owner's steps in the [guide](../apps/server/DEPLOY.md).
- Done locally, not published ([ADR-0033](adr/0033-a-profile-in-the-account.md)): a profile on the account page with the name and
  picture of Google or GitHub, connecting and disconnecting both, and a copy of the data. The app shows the name and the
  picture too.
- Done locally, not published: pages with the prices and the refund policy. `showPlans` can show them before the sale, because
  Dodo Payments checks the site first.
- Done locally: a person deletes the Kloster account in the settings of the app, the owner on the owner's page.
- Built, test mode only (ADR-0025): plans and packs through Dodo Payments, with buttons in the app.
- Prepared, not online: accounts on Vercel with a database at Neon (ADR-0034), and later models on Render
  ([guide](../apps/server/DEPLOY.md)).
- Drafted, not shown: the privacy policy and terms with the server, plans, and refunds, in three languages, behind
  `managedModels` of the website ([what to check first](../apps/site/README.md)).
- Open: written confirmation from OpenRouter, real payments, a lawyer's look at these drafts, hosting, mail,
  and backups.
- PostgreSQL only; Redis when required; the desktop BYOK path remains independent.

## Immediate next tasks

1. Live QA with official provider keys; compatible provider chat/agent/staged/command QA is done.
2. Phase 8: sign the installers, add the update key, and publish the first version.

## Agent 0.2.2.1 — Durable workflow foundation

**Status:** implemented as a native persistence foundation; existing legacy Agent/Edit UI remains on
the legacy path. No migration 8, durable file/command operations, approvals UI, unknown-outcome
verification, resume orchestration, or retention UX is implemented.

Delivered:

- Migration 7 (version 6 upgrade tested with existing data): archive fields, active root unique
  index, delete trigger, durable run snapshot/lease/counter fields, model attempts, messages,
  checkpoints, and state events.
- Archive-safe chat/project deletion and active-only lists/search; run freeze events.
- `create_durable_agent_run`, lease acquire/renew/release, attempt allocation/explicit unknown retry,
  nine-outcome atomic response checkpoints, atomic per-call native tool-budget accounting and
  idempotent compatibility lookup, model-request failure, and idempotent durable recovery.
- Every native call finalizes immediately: mutating calls use `durable_operations_not_implemented`;
  unsupported plan/read-only/unknown/invalid/duplicate categories use
  `durable_native_tool_processing_not_implemented`; native finish terminal-fails with an explicit
  error and marks later calls not eligible. No provisional native results remain.
- Shared canonical tool/prompt manifest (`packages/agent-core/src/agent-manifest.json`) consumed by
  TypeScript and embedded by Rust, with full-schema/description hash and prompt-template version
  parity tests.
- Response-scoped, one-time precommitted Agent Loop results keyed by response ID + tool call or JSON
  action input.
- Archive-safe chat/project deletion and active-record checks across staged changes, terminal
  commands, and legacy runs; run freeze events. Transactional admission for staged apply/reject and
  command approve/reject; command approval claims before spawn.
- Legacy mutation paths reject durable-linked rows; no legacy mutation IPC, filesystem write, or
  process spawn for durable runs.
- Rust SQLite integration tests covering v6 migration, archives, fencing races, attempts/retries,
  native/JSON outcomes/counters, budget accounting/rollback/recovery, and legacy guards; TypeScript
  tests for manifest parity and response-scoped precommitted consumption.

Known boundaries: full durable native read-only/plan/finish tool execution, durable operations,
reconciliation/verification, resume orchestration, UI, and retention/purge belong to later phases.
Native plan/read-only calls return explicit unsupported final results rather than executing;
`plan_recovery_failures` increment paths remain in Agent Loop tool processing and are not native
foundation behavior.

## Agent 0.2.2.2 — Durable file operations and approvals

**Status:** implemented as a native persistence and explicit-approval foundation; production UI remains
on the legacy path. Terminal command execution, unknown-command verification, resume orchestration, and
retention/purge are unimplemented.

Delivered:

- Migration 8: `agent_pending_operations` (separate decision/execution states, same-run checkpoint and
  tool-call ownership, stable native/JSON identities, immutable base/proposed payloads, result-message
  link, audit-restrictive FKs) and `agent_operation_events`.
- Native proposal creation for `create_file`, `edit_file`, `apply_patch`, `delete_file` from native and
  JSON fallback model responses; path/symlink/sensitive/binary/size validation; provisional tool result;
  run enters `awaiting_approval`; `propose_command` remains fail-closed.
- Explicit approve/reject/cancel native commands with expected-version fencing, idempotent repeats, and
  transactional operation/run audit events.
- Approved-operation execution with short claim and applying transactions around filesystem side
  effects, original-state precondition checks, atomic replacements, conflict/failure preservation, and
  structured result finalization into the single tool result.
- Recovery reconciliation by observable file state (claimed reset, original reset without auto-retry,
  desired reconciled success, neither => unknown), preserving paused runs and blocking model allocation
  until a future resume phase.
- Legacy operation-link guards and durable-aware `prune_resolved`.

## Agent 0.2.2.3 — Durable command execution, verification, and resume

**Status:** implemented with native command lifecycle, unknown-outcome verification, explicit native
resume, durable production runner routing, and a minimal production Agent workflow panel.

Delivered:

- Additive Migration 9 command-operation and command-event schema with same-run checkpoint/tool-call
  ownership, unique native/JSON identities, provisional result links, audit-restrictive FKs, bounded
  process output fields, and verification persistence.
- Durable `propose_command` proposals from native and JSON fallback responses; explicit approve,
  reject, execute, and cancel lifecycle with expected-version fencing and one-time execution claims.
- Native process runtime with existing safe command validation, sanitized environment, bounded
  stdout/stderr/truncation, timeout/cancellation through live child handles, exit-status evidence,
  and unknown outcome when termination/observation is unconfirmed.
- Separate unknown-outcome acknowledgment and fresh-fingerprint user-attestation verification
  (`completed`, `not_applied`, `partial`, `unresolved`); partial/unresolved remain blocked and
  user-attested completion never fabricates an exit code.
- Unknown file-operation reconciliation (desired => succeeded, original => failed
  `operation_not_applied` without retry, neither => unresolved unknown).
- Native `resume_agent_run` atomic lease/attempt admission with history/operation/verification gates,
  duplicate-safe fencing, and recoverable provider-failure suspension/resume.
- Production ChatView durable runner routing; right-panel Agent workflow UI for file/command
  approvals, previews, execution status/output, cancellation, acknowledgment/verification, file
  reconciliation, and explicit resume.

Hardening (Agent 0.2.2.3.1) without modifying migrations 7–9:

- Windows Job Object process-tree ownership with bounded output-drain and kill-confirmation
  timeouts, conservative `unknown` outcomes when termination or stream closure is unconfirmed, and
  Unix process-group wiring (host-untested).
- Persisted command-output redaction for common token prefixes, bearer tokens, and private-key
  blocks before SQLite storage, plus a line-buffered stateful redactor for legacy live stream events;
  pattern-based heuristic, not an arbitrary-secret guarantee.
- Shared native/JSON normalized duplicate accounting that survives database reopen, deterministic
  sorted-prefix workspace fingerprinting (`v2:`), canonical parent/root and symlink/base-hash
  rechecks with unique temp-file replacement, and explicit step-limit terminalization on resume.
- Agent Panel E2E workflow suite (mocked Tauri bridge: 16 workflow scenarios plus 2 axe scans)
  covering approval, execution, rejection, cancel, timeout, unknown file reconciliation, unknown
  acknowledgment/verification including blocked partial outcomes, stale errors, reload,
  multi-operation blockers, interrupted-run resume, duplicate resume prevention, and resume
  completion.

Limitations: commands remain unsandboxed; Windows process-tree assignment has a spawn race where a
descendant that escapes before assignment and closes inherited pipes can evade confirmation; Unix
process-group behavior is not host-tested; command-output redaction is heuristic; file mutations
retain a narrow same-user TOCTOU window; fingerprints do not prove external side effects;
`maxContextChars` trimming is renderer-side transcript-only (system prompt, context snapshot, and
tool definitions are not counted); retention/purge, live-provider release QA, and macOS/Linux host
QA remain outside this phase.

## Agent 0.2.3.1 — Durable observation tools and deterministic evaluation baseline

Implemented:

- Native durable execution of `list_files`, `read_file`, `search_files`, and `project_info` in both
  native tool-call and JSON fallback paths, without mutation approval or operation/command rows.
- Bounded ranged reads (`start_line`, `line_count`) with line numbers, total lines, truncation
  metadata, fresh workspace fingerprint provenance, binary/UTF-8/size guards, and an 8 MiB scan cap
  with bounded line-by-line reading.
- Deterministic sorted recursive listings (depth 1–3, 500-entry cap, inaccessible/truncation flags),
  deterministic filtered search with line numbers, bounded snippets, glob/case options, root
  `.gitignore` subset, 4,000-file scan cap, and explicit result/scan truncation.
- Segment-aware sensitive-path policy covering `.env*`, `.npmrc`, `.netrc`, `.git-credentials`,
  `.pypirc`, `.aws/`, `.ssh/`, `.gnupg/`, credential JSON, and additional key/certificate names.
- Explicit per-call `tool_call_overflow` final results for native calls 9–32; native responses over
  32 calls fail validation without a checkpoint; no silently dropped calls. Read calls are
  repeatable after workspace changes.
- Deterministic Rust eval baseline E1 (project explanation), E6 (retrieval relevance), E7
  (sensitive/symlink/injection protection), plus native/JSON read-only equivalence; machine-readable
  reports under `apps/desktop/src-tauri/target/agent-eval/`.

Limitations: root `.gitignore` subset only (no nested ignore files or `!` negation); search glob has
no brace/extglob; the initial implementation does not include a project profile cache, symbol index,
authoritative context assembler, or structured plan revisions; Windows symlink tests skip when
symlink creation privilege is unavailable.

## Agent 0.2.3.2 — Runtime liveness, cancellation, and in-session recovery

Implemented without schema changes (existing run/attempt/operation/event fields and statuses):

- Renderer lease heartbeat every 15 seconds against the 60-second TTL: single-flight renewal, latest
  token tracking, no run-version bump on renewal, stop on all exit states, renewal-failure abort and
  native reconciliation without continuing under lost ownership.
- Native `cancel_agent_run` idempotent run cancellation with expected-version fencing, in-flight
  attempt marked `unknown`, approved+`not_started` file-operation cancellation, provisional-result
  finalization, lease clearing, audit event, and terminal `cancelled` state; commit/allocate/renew/
  acquire/resume reject cancelled runs.
- Native `recover_agent_run` safe in-session recovery with owner/epoch fencing, non-interference with
  other active leases, stale attempt → `unknown`, active in-progress → `interrupted`, idempotent
  repeated calls, and no provider/command/file-operation replay.
- Provider transport full-lifecycle 180-second timeout (`provider_timeout`, no auto retry) and
  pre-dispatch/post-dispatch cancellation raced against non-streaming send/body and SSE waits using
  local mock HTTP tests; timeout/cancel after possible dispatch keeps outcome uncertainty explicit.
- Approved-but-not-started file operations can be cancelled individually or by run cancellation;
  claimed/applying/running/unknown operations retain their execution/recovery lifecycle.
- Startup recovery is lease-aware (unexpired active leases are preserved; expired/absent leases
  recover), stray leases on created/paused runs clear idempotently, and late outcomes from
  applying/running operations or running commands persist on terminal cancelled runs without
  reopening them. Provider timeout maps to unknown-attempt in-session recovery and never triggers
  automatic tool-less fallback (fallback requires explicit tool-unsupported error codes). Terminal
  runs disable mutating workflow actions in the Agent Panel.
- Minimal Agent Panel Cancel run, Recover run, stale-lease/unknown-outcome hints, and approved
  operation cancellation; runner reconciles uncertain commit/allocate/resume/IPC failures by querying
  native state and never blindly retries non-idempotent actions.

Limitations: provider cancellation/timeout after dispatch cannot prove the provider did not process
the request; run cancellation does not interrupt an already-running approved command (command
cancellation remains separate); heartbeat timers are renderer-lifetime bound and native lease
expiry still governs recovery; no automatic continuation/retry policy; Windows host only for new
transport tests.

## Agent 0.2.3.2.2 — Runtime safety remediation

- Native OS single-instance lock acquired before database open/startup recovery and held for process
  lifetime; second instance shows an explicit already-running message and exits without recovery or
  execution. Process-level contention test covers lock acquire/release across child process.
- UI Cancel run disclosure explains that running approved commands are not stopped and points to
  command-specific Cancel execution; command hint distinguishes confirmed cancellation from
  request/unknown; Chat stop label reads Cancel run during durable runs.
- Terminal runs keep operation/command list polling while rows remain claimed/starting/applying/
  running, merge fresh detail summaries into cached list rows by run version, and clear stale cancel
  controls; unknown file reconciliation and command acknowledge/verify remain available on terminal
  runs without reopening them.
- Command cancel treats confirmed `command_cancelled` metadata as success, distinguishes requested
  vs unknown outcomes, and allows safe terminal cleanup (reject pending, cancel approved
  not_started/running) while approve/execute remain blocked. Attention/pending summaries include
  in-flight executions so cancelled runs with active work stay visible until resolved.
- Tool-less fallback allowlist reduced to the Rust-produced `provider_tools_unsupported` code;
  provider timeout cannot fallback. Focused tests added for runner timeout routing, heartbeat
  interval/single-flight, cancelled-run startup recovery, late command/file outcomes, stale
  owner/epoch and version-only stale allocation/commit, paused stray-lease cleanup, terminal action
  codes, and unknown-state reconciliation. No schema migration added.

## Agent 0.2.3.3 — Authoritative context envelope, compaction, and snapshot lifecycle

Implemented without schema changes:

- Shared TS/Rust Unicode-scalar canonical accounting (`systemChars + toolsChars + messagesChars`,
  diagnostic `toolCallArgsChars`, global 32k/32k/200k/100k/264k limits, durable `maxContextChars`
  over the complete envelope, canonical JSON profile restricted to safe integer numbers).
- Native-bound durable provider dispatch validates lease/owner/epoch/expiry, matching attempt,
  provider/model, and manifest compatibility; validates actual envelope before transport; records a
  `dispatch:<attemptId>` `context_request_prepared` event atomically for one-time dispatch; duplicate
  attempts fail `attempt_already_dispatched`; budget/global rejection persists failed attempt/run
  with `context_budget_exceeded` and zero HTTP requests. Durable turns disable the second-request
  tool fallback; legacy/Ask fallback remains explicit-tool-unsupported only.
- Deterministic critical-state-preserving compaction pins goal, complete latest tool batch/results,
  system/tools/snapshot, and re-injected informational plan block; drops oldest complete groups;
  fails closed when pinned state exceeds budget; leaves persisted history untouched; covers 1 MiB
  tool arguments.
- Native-built/validated `ProjectContextSnapshotV1` (≤16k chars, ≤60 entries, no absolute root in
  model-visible rendered text, before/after fingerprint coherence); native run creation rebuilds V1
  itself; malformed JSON-like snapshots rejected; legacy plain snapshots remain schema 0.
- Version-fenced native `refresh_durable_run_context` on resume (no active lease; unchanged
  fingerprint no-op; changed fingerprint updates snapshot/fingerprint/version + hash-only
  `context_refreshed`; I/O outside transaction); serves as the bounded freshness path after
  run-owned mutations because paused runs cannot dispatch until resume.
- Embedded manifest identity compatibility enforced on allocation, resume, and dispatch precheck;
  mismatches return `run_incompatible` without mutating/terminalizing existing runs.
- Tests: shared golden parity, snapshot V1/refresh/dispatch-once/manifest-mismatch eval scenarios,
  compaction pinning/fail-closed, and full regression gates.

Limitations: char budget is not tokenizer-level and model token context windows remain unwired;
prompt assembly remains renderer-side with native validation; snapshot refresh occurs on explicit
resume; durable one-time dispatch disables second-request tool fallback; no live-provider QA.

## Agent 0.2.3.3.1 — Native resume freshness and snapshot validator parity

- Native `resume_durable_run` now enforces context freshness for every caller: preflight validates
  active/manifest/status/version/in-flight/lease, computes native V1 snapshot + fingerprint outside
  the SQLite transaction, and inside the resume transaction revalidates lifecycle/history/version/
  old snapshot guard and persists refreshed snapshot/fingerprint in the same single resume version
  bump before attempt allocation/request hash. Changed workspace/legacy schema-0 emits one
  hash-only `context_refreshed` event (reason `resume`, old/new fingerprint, snapshot hash, version
  transition); unchanged V1 emits no refresh event and keeps snapshot/fingerprint. Renderer no
  longer pre-calls refresh before resume; direct native resume/`resume_agent_run` callers cannot
  bypass freshness. The legacy `allocate_model_request` explicit unknown-retry path is retired and
  returns `resume_required` (retry must go through native resume so freshness and history checks
  apply). Terminal/cancelled/stale-version/active-lease/manifest-mismatch protections are
  unchanged and non-destructive; duplicate resume still creates no duplicate attempts.
- Shared TS/Rust snapshot validator contract aligned: C0/DEL/C1 controls rejected (legacy allows
  newline/CR/tab only), entry structure unified (non-empty, ≤200 scalars, no leading/absolute/
  drive/traversal/empty components, one trailing `/` allowed, internal backslash preserved as
  literal filename metadata), bounded size/name/entries, null/absent optionals, unknown fields,
  capturedAt bounds. Native builder sanitizes/skips invalid platform names and marks truncated;
  shared golden fixture covers platform-safe filenames and invalid matrices.
- Tests: 9 native resume freshness tests, native snapshot builder/validator tests, TS snapshot
  parity fixture/tests; full gates green. No schema migration; migrations 007–009 unchanged.

Limitations: snapshots refresh on explicit resume only (no watcher/background indexer); control or
path-component-unsafe filesystem names are sanitized/skipped in snapshots; no live-provider or
macOS/Linux runtime QA.

## Agent 0.2.4 � Observable & Controllable Durable Agent

Implemented without schema changes:

- Native read-only projection commands `get_durable_run_timeline` and `list_durable_attention`
  with bounded allowlisted activity, control stripping, plan revisions via `plan_recorded` events,
  pending/unknown/interrupted counts, and unresolved-terminal attention.
- Transactional per-chat active-run admission guard (`chat_run_active` with existing run id/status)
  and project-wide mutation claim serialization across chats (`workspace_mutation_busy`).
- Shared React Query hooks/shared active-run state with poll-only-when-needed behavior, version-safe
  merging, and native-authoritative cache invalidation.
- Chat durable activity card with informational recorded plan, budgets, activity timeline, pending
  blockers, reload hydration, cancelled/failed/interrupted notices, native-confirmed Cancel run,
  resumed-run composer lock, attention banner, and preserved mode/fresh New task draft.
- Agent/Changes/Commands attention badges and durable-aware review notices; durable line diff via
  reused `DiffPreview` with raw fallback; durable command test summaries via `parseTestSummary`;
  truthful provider/model status and updated labels.
- Tests: Rust projection/guard/cross-chat guard tests; hook/component tests; Playwright scenarios
  from default-closed UI state including plan/attention/reload/review/cancel/test-summary/mode/new
  task plus axe scans. No migration; schema remains 9.

Deferred: structured plan revisions/replanning, project intelligence/profile/index, patch-engine
rewrite, verification loop, Ask project context, token-window budgeting, release hardening.

## Agent 0.2.5.1 — Evidence-based verification diagnostics & truthful completion

Implemented without schema changes:

- Durable command timeout decoupled from model `toolTimeoutMs` (default 120s, native clamp 1–300s);
  redacted bounded head+tail stdout/stderr capture with byte/char counts, per-stream truncation,
  explicit omitted marker, and structured ≤12k model-facing diagnostics with failure tail.
- Native `VerificationReceipt` metadata (identity, sanitized command display, kind/confidence,
  execution/termination/exit/timeout/cancel, output/parser/fingerprint/freshness/evidenceKind),
  conservative classifier rejects metadata/no-run/watch/mutating flags including `=value` forms
  and no-test filters, advisory parser parity for Cargo/Vitest/Jest/pytest/Node test runner/generic via shared golden
  fixtures (12 failure names × 240 chars max, production `characters`/legacy `bytes` omitted-marker
  detection, multi-target Cargo aggregation at high confidence, explicit no-tests summaries incl.
  `[no test files]`/`0 passing`/`0 examples`, `parser_no_tests` rejection), and proposal,
  verification, execution-start, and post-execution fingerprints outside SQLite write
  transactions.
- Freshness treats start/end fingerprint divergence (`workspace_changed_during_verification`),
  zero-executed-test summaries, and truncated/low-confidence/failed parser output as non-fresh,
  excluding them from passed summaries and completion confirmation; completion evidence results are
  bounded to the latest 20 commands; standard verifier cache/artifact paths are excluded from the
  workspace fingerprint so passing tools do not self-invalidate.
- Native `CompletionAssessment` event committed atomically with finish; `completed` remains
  lifecycle-only; kinds `unverified|execution_confirmed|partially_verified|verification_confirmed`;
  model-reported summary kept separate; user attestation and stale/failed/unclassified evidence
  cannot verify; later mutations invalidate freshness; unresolved-work finish guard preserved.
- Projection/timeline adds completion, verification summary (bounded receipts/current/stale
  reasons), sanitized command display, effective timeout, parser confidence/truncation; attention
  surfaces unverified/partial/failed/stale terminal verification without retaining verified runs;
  completion events with blockers/stale reasons render as warnings; partial/unresolved outcomes are
  never labelled as user-attested completion.
- Chat truthful completion labels, separate model-reported summary, compact verification summary
  with scoped pass wording, failure tail/truncation/stale/attestation messaging, and review CTA.
  Agent panel Verification section/history with observed vs `User-attested — no observed exit code`
  styling, partial/unresolved “Verification still required — run remains blocked”, advisory-only
  receipt-less raw output, and no green pass for non-qualifying/unknown kinds, zero-test or
  missing verification data, or failed/timeout/cancel/unknown/truncated/low-confidence/stale
  evidence.
- Durable operation path validation aligned with `path_guard` Windows ADS/reserved-name rejection.
- Independent QA remediation closed all reported findings (including equals-form flag bypasses,
  zero-test/no-match verification, multi-target Cargo low-confidence regression, and verifier-cache
  false staleness): start/end fingerprint divergence, metadata/no-run classifier false positives,
  truncated/low-confidence evidence confirmation, omitted-marker parity, failure-name/completion
  bounds, write-transaction fingerprint I/O, partial/unresolved attestation labels, and
  receipt-less green test summaries.
- Tests: Rust parser/receipt/freshness/completion/projection/path/fingerprint tests (332 passed
  +1 ignored), 41 Vitest files / 386 tests, 41 Playwright scenarios incl. verification/unverified/
  stale/attested/truncation and axe scans. Deferred to 0.2.5.2: static verification discovery,
  explicit timeout/purpose tool schema, bounded guided repair/continue policy.

## Security audit follow-up (December 2026)

Implemented from the full audit; details and known gaps are in
[ADR-0012](adr/0012-security-hardening-after-audit.md).

- Done: Git inspection that runs nothing a repository configures, full command review plus a system
  confirmation dialog, folder grants chosen only in the system dialog, stricter endpoint, key, and
  redirect rules, wider sensitive-file and redaction coverage, private database files on Unix, and CI.
- Done, prepared for `0.2.5`, which is not released yet: encryption of the local database with a recovery file (ADR-0035).
- Open: code-signing certificate and native confirmation for file changes. The changes were run on Linux; the Windows and macOS dialogs still need a manual check.

## Conversation-first workspace (December 2026)

- Chat uses the full window: the second chat list and the "Conversations" header are gone. History,
  search, and chat opening stay in the sidebar; rename and delete sit next to the chat title.
- File changes and commands are reviewed in one card inside the conversation, with line numbers and
  folded unchanged lines in the diff. Approve and Apply/Run remain separate steps. This replaces the
  attention banner.
- Home starts with the composer, followed by "Waiting for you" and "Recent". Without a project it
  shows three first steps. A task sent from Home starts a new chat.
- Ember is reserved for decisions; focus rings, selection, and other controls are neutral.
- No Rust, permission, or schema change. Checked in Chromium against the mock host at 1440×900 and
  390×844; the native windows on Windows and macOS still need a manual look.

## Provider fixes and longer tasks (December 2026)

First stage of the plan for the first public release; the decisions are in
[ADR-0014](adr/0014-provider-requests-and-task-limits.md).

- Done: no sampling settings in requests, answers of up to 32,000 tokens, visible cut-off answers with
  a way to continue them, reasoning and signatures sent back to Anthropic, Gemini, and OpenAI, the
  OpenAI Responses API, and longer tasks that pause at their limit instead of failing.
- Open: the same set of tasks in Ask, Edit, and Agent mode with real OpenAI, Anthropic, and Gemini
  keys. The stage counts as complete only after that.

## Plain interface in three languages (December 2026)

Second stage of the plan for the first public release; the decisions are in
[ADR-0015](adr/0015-interface-languages-and-first-start.md).

- Done: English, Russian, and Uzbek texts, also in the system dialogs of the host; plain names for
  tasks, limits, results, and errors; one line of explanation for Ask, Edit, and Agent; a first start
  in three steps; the open change or command beside the conversation in a wide window; no robot or
  spark icons and no slogan.
- Fixed on the way: a rejected change or command, and a result that the user had recorded, were shown
  as an error; the app waited for the internet before it opened a local project; an unusable password
  vault left the first start loading without end; a finished task without a check blocked the next
  message; failed answers and stopped tasks were explained in English only, and an empty provider
  account looked like a rate limit.
- Checked in Chromium against the mock host at 1440×900 and 390×844 in all three languages, with axe
  WCAG 2.2 A/AA scans.
- Checked in the native window on Linux, in Uzbek, against a local test server: first start, an Ask
  answer with an error, a task with an approved command, a task with an approved and written file, a
  rejected key, and a second message after a finished task. No real provider key was used, and Windows
  and macOS were not checked.
- Open: a review of the Russian and Uzbek words by the owner, and the goal of the stage: a new person
  opens a project and gets a first answer without help, in the native app with a real key.

## Closed beta (December 2026)

Fourth stage of the plan for the first public release; the decisions are in
[ADR-0018](adr/0018-work-that-goes-on-and-problem-reports.md).

- Done: an answer or a task goes on while the person opens Settings or another task, and unsent text
  stays in its task; a copy of the database before an update changes it; a clear message when the data
  cannot be opened; a list of problems without code, keys, or messages that the person can copy and
  send; pages for testers in three languages and a guide for the owner in [docs/beta](beta/README.md);
  the design guides for AI agents are no longer in the repository.
- Checked in the native window on Linux: the message for a damaged database and for one from a newer
  version. On Windows and macOS this message was not seen yet.
- Done: the owner chose a license that lets everyone use the app free of charge and keeps the code closed.
- Open: 10–20 people test the app, and every mistake that loses data or
  stops a task is fixed. The stage counts as complete only after that.

## Agent 0.2 follow-up backlog (deferred)

The following review findings remain tracked and are **not implemented** in Phase 0.2.1 / 0.2.1.6:

- **P2-2:** Tool-call arguments and tool definitions are not included in context character-budget
  accounting.
- **P2-3:** Native tool calls beyond eight were silently truncated; fixed in Agent 0.2.3.1 with
  explicit `tool_call_overflow` results and a hard admitted-response limit.
- **P2-4:** Duplicate tracking prevents retries of identical calls after timeout or failure.
- **P2-5:** Native-tool fallback on first-turn errors — fixed in Agent 0.2.3.2.2; fallback is
  restricted to explicit `provider_tools_unsupported` errors and timeout/cancel/unknown/other
  provider errors never trigger a second request.

## Public website (December 2026)

A static site in `apps/site` explains the app in the eleven languages of the app
([ADR-0029](adr/0029-website-in-six-languages.md), [ADR-0031](adr/0031-five-more-languages.md)), offers the installer for the visitor's system, publishes nine guides, and has the pages that Google AdSense asks for
([ADR-0013](adr/0013-public-website-and-ads.md),
[ADR-0017](adr/0017-website-languages-and-downloads.md)).

- Done: redesign in December 2026 with its rules in `apps/site/DESIGN.md`; start page with a working
  example, the steps of a task, a table of the modes, and pictures of the app, a download button for Windows, macOS,
  Linux, and phones, all versions on one page, guides, privacy policy, terms, contact, `ads.txt` and
  account tag from one configuration file, checks that keep ads on guide articles, and a launch
  command that fails while owner details are missing.
- Open: the first published release (until then the site offers no file), domain, operator name,
  contact email, hosting, the owner's review of the texts in three languages, and publication. An
  AdSense account is optional, and Google decides about the application.

## First-release preparation (December 2026)

- Done: proprietary `LICENSE` (free to use, all other rights reserved, Copyright 2026 mirakbar20) and website terms in
  the three site languages; updater signing key generated outside the repository, public key placed
  in `tauri.conf.json`, and the private key and password stored in GitHub Actions secrets.
- Done: Spanish, Turkish, and Simplified Chinese added to the desktop interface and host system
  dialogs, and to the Windows installer language list
  ([ADR-0019](adr/0019-more-interface-languages.md)); 829 interface texts in each language, with
  type checks and language-detection tests.
- Done: session-only Autopilot with a checked risk disclaimer that approves and runs proposed files
  and commands and autoresumes settled runs, while leaving unknown outcomes and errors to the person
  ([ADR-0020](adr/0020-session-only-autopilot.md)); problem reports use
  `klosteraistudio@gmail.com`; the website shows `hello@kloster-ai.com`, which ImprovMX forwards to
  the same mailbox.
- Done: `v0.1.0` installer release published, and the website lists Windows, macOS, and Linux
  installers (still unsigned).
- Done: settings redesigned into General, Models and keys, Safety, Updates, Help, and About tabs,
  with real controls for language, default task mode, reduced motion, shortcuts, current model,
  approvals/limits, update checks, support/report, privacy facts, and About; the Autopilot switch
  moved out of Settings to the task toolbar. In-app sponsor placement is proposed above the Composer
  in [design note](design/in-app-sponsor-slot.md), pending an ad policy decision.
- Done, released as `0.2.0` on 27 December 2026: Autopilot is tied to one task and turns off after a
  failed, stopped, or unknown outcome; edits keep Windows line ends; `finish` beside other calls no
  longer ends a run; repeated call ids and `"error": null` from compatible servers are accepted; a run
  can continue right after the app closed unexpectedly.
- Done, part of `0.2.0`: MCP servers (program or address) and skills, each with a section in Settings, used in
  Edit and Agent ([ADR-0021](adr/0021-mcp-servers-and-skills.md)). Tried with a server on the official SDK over
  stdio and HTTP; OAuth sign-in for servers is not supported.
- Done, part of `0.2.0`: OpenRouter as a fifth provider, with long lists of models grouped by company
  ([ADR-0022](adr/0022-openrouter.md)). Tested against a local server; a first answer with a real account came on
  27 December 2026.
- Done, part of `0.2.0`: Ollama as a sixth provider through its own API, signing in to OpenRouter in the browser,
  and ready addresses of seven services and LM Studio ([ADR-0023](adr/0023-ways-to-connect-a-model.md)). Tried
  with a real Ollama, and signing in with a real OpenRouter account.
- Done, part of `0.2.0`: a New Year look in the app and on the website, on by itself from 20 December to
  14 January, with a switch in the app ([brand](design/brand.md)).
- Done, released as `0.2.1` on 27 December 2026: after OpenRouter is connected, the app suggests its free models
  instead of a paid one and says which models cost money. Tested against a local server; the owner signed in with a
  real account on Windows and got an answer.
- Done, released as `0.2.2` on 28 December 2026: approved read-only Git commands and `.cmd` commands on Windows no
  longer start programs planted in the project ([ADR-0012](adr/0012-security-hardening-after-audit.md)). The tests
  passed on Windows, Linux, and macOS. It is the first release whose build the owner allowed in the environment
  `release` on GitHub.
- Done, released as `0.2.3` on 29 December 2026: the app has the look of the new website: black, square corners,
  lime for the main action, orange only for decisions, JetBrains Mono for the interface and Onest for messages
  ([design](../apps/site/DESIGN.md)). The website shows it in its pictures.
- Done, part of `0.2.3`: the Spanish, Turkish, and Chinese texts of the app are corrected
  ([review](i18n/native-review.md)). Native speakers have not read them yet.
- Done, part of `0.2.3`: a search, Git, or a busy database no longer freeze the window, and links in answers open in
  the browser after a question ([ADR-0027](adr/0027-commands-off-the-window-thread-and-links.md)).
- Done, released as `0.2.4` on 30 December 2026: Enter no longer allows in the system questions; undo of written changes, project rules from `AGENTS.md` or `CLAUDE.md`, pictures
  in messages, reading a public web page after approval, the memory size of the model, saving a conversation, and
  several tasks at once ([ADR-0030](adr/0030-gaps-closed-before-the-beta.md)). The owner tried the
  installed app on Windows. Pictures were not yet sent to a live provider.
- Done, part of `0.2.4`: the Windows installer waits up to 15 seconds until the program can be replaced. Once
  in twelve runs, the update test had stopped because the closed program was still held.
- Done, part of `0.2.4`: German, French, Brazilian Portuguese, Japanese, and Korean in the app, the system
  questions, the Windows installer, the website, the emails of the server, and the README
  ([ADR-0031](adr/0031-five-more-languages.md)). Checked by tests, not by native speakers. The
  installers with them passed the tests on GitHub.
- Done: two ad places on the English and Russian guides, switched off until the owner has an approved AdSense
  account and enters its numbers in `site.config.json`.
- Open: native-speaker review of all eleven interface languages and the Windows installer, review of
  the eight machine-assisted translations, a native-speaker review of the website in them,
  live official provider checks, and beta testers.

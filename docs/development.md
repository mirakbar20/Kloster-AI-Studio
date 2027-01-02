# For developers

How Kloster AI Studio is built, what is ready, how it is tested, and what is still open. For what the app does and
how to install it, see the [README](../README.md).

## What is real in this build

| Area                                                                                                 | State                                                                                       |
| ---------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| Tauri 2 + React 19 + TypeScript 6 + Vite 8 application                                               | Configured, compiled, and launched natively                                                 |
| Desktop shell: window config, strict CSP, minimal `core:default` capability set                      | Verified in dev and packaged app                                                            |
| Responsive workspace UI: sidebar, top bar, home, projects, chat shell, settings                      | Implemented                                                                                 |
| Eleven interface languages, five of them new in 0.2.4 (ADR-0031)                                  | Implemented; wording needs a review by native speakers                                      |
| First start in three steps: project folder, model, first task                                        | Implemented; tested against a mock host, native check pending                               |
| Optional side panel: Project, Changes, Commands, Task, Git                                           | Implemented                                                                                 |
| Design system: black, square corners, lime for actions, orange for decisions, JetBrains Mono + Onest | Implemented                                                                                 |
| UI preferences (language, sidebar, panel, mode, reduced motion, New Year look)                       | Persisted to `localStorage`                                                                 |
| Keyboard shortcuts `Ctrl+B`, `Ctrl+Shift+B`, `Ctrl+N`, `Ctrl+,`                                      | Implemented                                                                                 |
| Composer with Ask / Edit / Agent selector                                                            | Ask chat; Edit/Agent stage changes for review                                               |
| Local folder grants with canonical path validation and symlink-escape rejection                      | Implemented (read-only)                                                                     |
| Project registry: SQLite persistence, rename/remove, last-opened restore                             | Implemented                                                                                 |
| Read-only file tree and text previews scoped to granted roots                                        | Implemented                                                                                 |
| Chat shells and messages persisted in SQLite                                                         | Implemented; restores across restarts                                                       |
| BYOK provider gateway: OpenAI, Anthropic, Gemini, OpenRouter, Ollama, OpenAI-compatible              | Implemented; official APIs, text streaming in the Rust host                                 |
| Provider keys in the OS credential vault                                                             | Implemented; round-trip verified in CI on all three systems                                 |
| Provider model catalogs fetched from provider APIs and cached                                        | Implemented; refreshable, no hardcoded availability                                         |
| Streaming chat, cancellation, retry, rename, project-file attachments, search                        | Implemented (Ask mode); external files project-only                                         |
| Agent/Edit mode: context, native tools, staged edits/commands, history                               | Implemented; compatible live QA passed, official pending                                    |
| Agent run/step persistence, read/write/command staging tools, bounded loop                           | Implemented                                                                                 |
| Staged diff review, accept/reject/accept-all, conflict detection, retention                          | Implemented (create/edit/delete/unified patch)                                              |
| MCP servers (program or address) and skills for Edit and Agent                                       | Implemented; tried with a server on the official SDK, no OAuth                              |
| Undo of written changes, one by one or all at once, while the file is unchanged since  | Implemented; tested against a mock host                          |
| Rules of a project from `AGENTS.md` or `CLAUDE.md` in all three modes            | Implemented                                                      |
| Pictures in messages: file or paste, PNG/JPEG/WebP up to 3 MB                     | Implemented; request formats tested, no live provider check yet  |
| Reading a public web page after approval of its address (Edit and Agent)         | Implemented; no search, no scripts, no proxy                     |
| Size of the model's memory from its catalog decides how much is sent             | Implemented                                                      |
| Several tasks at work at the same time; a conversation saved as Markdown         | Implemented                                                      |
| Git: read-only branch/status/diff panel plus approved terminal commands                              | Implemented; live-validated on Windows                                                      |
| Controlled terminal: approve/run/cancel, streaming output, timeout, history                          | Implemented; not sandboxed                                                                  |
| Installers: Windows, macOS (Apple silicon, Intel), Linux (AppImage, deb)                             | Built and tried in CI on fresh machines; published, unsigned                                |
| Updates from GitHub Releases, installed only on request                                              | Live since 0.1.0; update files are signed with our own key                                  |
| Problem report copied or emailed to `klosteraistudio@gmail.com`; app sends nothing                   | Implemented; tested against a mock host, native check on Linux                              |
| Public website (`apps/site`) in eleven languages, five not published yet: downloads, guides, legal pages | Online at https://www.kloster-ai.com                             |
| Server for managed models (`apps/server`): sign-in, credits, limits, owner's page                    | Built and tested locally with a fake OpenRouter; not deployed                               |
| Buying plans and credits through Dodo Payments (ADR-0025)                                            | Tested against a fake shop and by hand in the test mode of Dodo Payments; no real money yet |
| Account page on the website (ADR-0026): plan, balance, buying, usage, payments, devices, own limit   | Tested against the local server; the published site does not have it                        |
| Signing in with Google and GitHub, on the website and in the app (ADR-0028)                          | Tested with stand-ins for both; the real ones need the keys of the owner                    |
| Accounts without models and payments (ADR-0032)                                                      | Tested against the local server and with mock hosts; not online                             |
| Profile, ways to sign in, and a copy of the data on the account page (ADR-0033)                      | Tested with stand-ins for Google and GitHub; not online                                    |
| Kloster as a provider in the app: sign-in by email, account, model rates                             | Tested against the local server; hidden in builds without a server address                  |

### Verified toolchain

The native Tauri app compiles and launches: `pnpm tauri dev` opens the workspace window with the
dark theme, bundled fonts, and configured CSP. The default window is 1280×800 so it fits a 1080p
display at 125% scaling.

On this workstation: Node 24 / pnpm 12, Rust 1.97.1 (MSVC), Visual Studio Build Tools 2022 with the
Desktop C++ workload and Windows SDK 10.0.26100, and WebView2 158. Rust build artifacts may be
redirected to another drive through a local, git-ignored Cargo config. End users will only need the
packaged application, not this toolchain. Prerequisites for other machines:
<https://tauri.app/start/prerequisites/>.

## Stack

- **Desktop:** Tauri 2, Rust, React 19, TypeScript, Vite, Tailwind CSS, shadcn-style primitives,
  Lucide icons, Zustand, TanStack Query, SQLite (`rusqlite`), OS credential vault (`keyring`)
- **AI gateway:** Rust HTTP/SSE adapters; `@kloster/ai-protocol` TypeScript contracts; Tauri IPC
  channels for streaming
- **Planned:** Monaco for the file/code editor, TypeScript agent engine

The 0.1 desktop app is local-first and must remain usable with no backend installed.

## Quick start

Prerequisites: Node.js ≥ 20.19, pnpm 12, Rust stable (MSVC toolchain), and the Tauri platform
prerequisites for your OS. The host builds OpenSSL from source for the encrypted database, which needs Perl
and takes several minutes the first time. On Windows install Strawberry Perl and set `OPENSSL_SRC_PERL` to
its `perl.exe`; the Perl that comes with Git does not work.

```powershell
pnpm install
pnpm dev            # browser preview at http://localhost:1420
pnpm tauri dev      # native desktop shell (requires MSVC C++ build tools)
pnpm dev:site       # public website at http://localhost:4321
pnpm check          # lint + typecheck + unit tests
pnpm build          # typecheck + production frontend bundle
cargo test --manifest-path apps/desktop/src-tauri/Cargo.toml
pnpm format         # Prettier
```

### Provider setup

The first start asks for a project folder, then for a key, and suggests a model from the list that the
provider reports. Later, open **Settings → Models and keys**, paste a key, and choose **Connect**.
**Models** below it sends a real test question to one model. With OpenRouter, a menu next to the model sets
how long it thinks, when the model has such levels. Keys are written to the OS credential
vault and are never returned to the UI, SQLite, or logs.

The interface speaks English, Russian, Uzbek, Spanish, Turkish, and Simplified Chinese, also in the
host's system dialogs. It starts in the language of the system, and **Settings → Language** changes
it. See [ADR-0015](adr/0015-interface-languages-and-first-start.md) and
[ADR-0019](adr/0019-more-interface-languages.md).

A copy from our installer asks GitHub for a new version when it opens and every 12 hours, and installs
it only after a click. **Settings → Updates** turns this off. Copies built from source never ask. See
[ADR-0016](adr/0016-installers-and-updates.md).

To chat: open a project, create or select a chat, choose a connected model, keep **Ask** mode active,
and send. Responses stream into the thread and are persisted locally; **Stop the answer** cancels,
failed or stopped answers offer **Try again**, and an answer that reached its length limit offers
**Continue the answer**. **Add file** attaches text files from the granted project (max 4 files,
32 KiB each); files outside the project are rejected. A task sent from Home opens a new conversation
and starts there. Recent tasks are in the sidebar.

Work goes on while you look at Settings or another task, and unsent text stays in its task. Only one
task works at a time; the sidebar marks it.

If something fails, **Settings → Help → Report a problem** shows a list of error codes from this computer that
you can copy and email to `klosteraistudio@gmail.com` or send through your mail app. The app sends
nothing itself. People who test the app start with [docs/beta](beta/README.md).

In Edit and Agent mode, each proposed file change and command is listed in the conversation. The open
one stands beside the conversation in a wide window and below its row in a narrow one. **Approve** and
**Write to file** (or **Run command**) are separate steps, and nothing touches the disk before both.
The ember color marks only what needs your decision.

**Autopilot** in the task toolbar is an explicit, session-only exception: turning it on opens a risk
dialog that must be accepted by checkbox. It covers only that task, and only while the task is open on
the screen. While on, pending file changes and commands are approved and run without asking, and the
run resumes by itself. A failed, stopped, or unknown outcome turns it off, at a step or tool limit it
waits for the person, and closing the app turns it off. The
dialog states that Kloster AI Studio and its authors are not responsible for data loss, damage, costs,
or other consequences. See [ADR-0020](adr/0020-session-only-autopilot.md).

Settings is split into **General**, **Models and keys**, **MCP servers**, **Skills**, **Safety**,
**Updates**, **Help**, and **About**. MCP servers are added by hand or from the `mcpServers` JSON that other
apps use; every call waits for approval like a command. Skills come from a folder with a `SKILL.md` or are
written in place. See [ADR-0021](adr/0021-mcp-servers-and-skills.md). General holds language, the mode for new tasks, reduced motion, the real keyboard
shortcuts, and resetting the interface. Provider keys live only in Models and keys, where they are
stored in the OS credential vault and never shown again. Safety explains the approval rules, task
limits, and Autopilot's session-only behavior; the Autopilot switch itself stays in the task toolbar
behind its risk dialog.

An Edit task may use 10 steps and 40 tool calls, an Agent task 25 steps and 100 tool calls. At a limit
the task pauses. **Continue** shows how much more it allows and picks up from there.

## Repository layout

```text
apps/desktop/                 Tauri + React desktop application
  src/
    app/                      App shell, views, error boundary
    components/               UI primitives, layout, chat, project, and settings components
    i18n/                     Interface texts in eleven languages
    hooks/                    App info, shortcuts, projects, files, chats, AI providers
    lib/                      Utilities and workspace configuration
    services/                 Async application services and typed invoke wrappers
    stores/                   Zustand UI state
    styles/                   Design tokens and Tailwind layers
    test/                     Test setup and render helpers
    types/                    Shared workspace types
  src-tauri/ai/               BYOK vault, model catalog, HTTP/SSE provider transport
  src-tauri/                  Rust host, SQLite, window config, capabilities
apps/site/                    Public website: downloads, guides, legal pages in eleven languages
docs/                         Architecture, ADRs, roadmap, UI captures
packages/ai-protocol/         Shared TypeScript AI request/event/capability contracts
```

`apps/server` is the optional server for managed models (FastAPI, PostgreSQL); the desktop app does not need
it. See [its README](../apps/server/README.md) and [ADR-0024](adr/0024-server-for-managed-models.md).

## Testing and verification

- `pnpm --filter @kloster/desktop test` — 66 Vitest files, 637 tests: UI store behavior and
  persistence, texts in all eleven languages, the first start, composer gating/attachments/model selection, sensitive-file handling, view
  navigation, error boundaries, loading/empty/error states, project registry/file preview flows,
  shared TS/Rust context accounting and snapshot contracts, durable runner/agent workflows
  including lease heartbeat, cancellation, recovery, snapshot refresh, critical-state compaction,
  uncertain IPC reconciliation, terminal-run polling/detail merge, command cancellation semantics,
  chat streaming and message persistence, provider settings, and desktop command payloads.
- `pnpm --filter @kloster/desktop test:e2e` — 61 Playwright tests against installed Edge: first start,
  language change, a new version of the app, work without the internet, desktop navigation, mobile overlays, durable Agent workflow/approval/recovery/run-cancellation scenarios
  including reconciliation, partial verification, interrupted resume and axe WCAG 2.2 A/AA scans.
- `pnpm --filter @kloster/site test` and `test:e2e` — the public website: links, the same
  content in eleven languages, download addresses, the button for each system, required privacy
  statements, where ads may load, layout at two sizes, and axe WCAG 2.2 A/AA scans of every page.
- `cargo test --manifest-path apps/desktop/src-tauri/Cargo.toml` — 441 active Rust tests (plus 1
  ignored credential-vault test): migrations (including v1→v12 upgrades), canonical path grants,
  traversal/symlink rejection, command cwd escape and approval-state checks, durable file/command
  lifecycles, read-only observation tools, deterministic E1/E6/E7 and context-envelope/snapshot/
  dispatch-once/manifest-mismatch evaluations, shared context budget accounting, snapshot V1
  native builder/validator, resume refresh, one-time provider dispatch authorization, lease
  renewal/cancel fencing, single-instance lock contention, late operation/command outcomes,
  unknown-state reconciliation, in-session recovery, workspace fingerprints, provider
  timeout/cancellation races, provider request/event parsing, model catalogs, error redaction,
  and an end-to-end SSE stream against a local test server.
- A packaged-app audit over WebView2 CDP confirmed the Tauri runtime, no console/page errors, and
  zero axe violations on Home, Projects, and Settings under the production CSP.
- Live QA against the configured OpenAI-compatible endpoint validated 174 provider-reported models
  and returned a real streamed response without exposing the credential. The chat, provider/model
  metadata, and assistant message survived a full application restart.
- Live Agent QA on Windows: the agent planned, recovered from an invalid action, read `README.md`,
  staged `AGENT_QA.md`, and proposed `git status --short`. Nothing touched disk or ran before
  approval; after approval the file was written and the command reported `?? AGENT_QA.md`.
- Live native-tool QA: the agent used provider tool calls directly (`read_file`, `create_file`,
  `finish`) with no legacy JSON fallback and staged `NATIVE_TOOL_QA.md` with exact content
  `NATIVE_OK`. Native capture `12-agent-activity.png` shows the expanded timeline.
- Live Commands QA ran real `cargo test` through the UI; the test summary rendered parsed pass and
  ignored badges, persisted the output, and produced console errors: 0. Native capture
  `11-commands-panel.png` was added.
- Live delete/accept-all QA: the agent staged two creates and a deletion; Accept all removed the
  existing file and created both new files only after approval, with no console/page errors.
- Live unified-patch QA: the agent read `src/calc.ts`, staged a unified diff changing `return 1` to
  `return 2`, the file stayed unchanged before approval, and the patched content applied on Accept.
- Live command-streaming QA: the first output chunk was visible in the UI while the persisted
  command was still `running` and its database output was still empty; the final output contained
  both chunks and the command completed.
- Live Git UI QA: the read-only panel showed branch `master`, both staged and working-tree diff
  sections for `README.md`, and the untracked state for `notes.md` with no console/page errors.
  Native captures `09-git-panel.png` and `10-changes-panel.png` were added.
- Native Windows QA verified an approved `git diff` command completes in history without a reload,
  and an accepted staged change writes only after explicit approval.
- `pnpm --filter @kloster/desktop lint`, `typecheck`, and `build` all pass.
- The production frontend lazy-loads Projects, Settings, and Chat: the main JS bundle includes the
  texts of eleven languages, and the Chat chunk is loaded separately. The app loads both from disk.
- `pnpm --filter @kloster/desktop tauri build --bundles nsis` produced a 4.30 MiB Windows installer.
  A silent install to a temporary directory, launch (native window titled Kloster AI Studio), and
  silent uninstall all passed. The installer is unsigned.
- The current UI was captured at 1440×900 and 390×844 in Chromium. The native captures `08`–`12` are
  older. See `docs/assets/ui/`. Official provider QA requires the user's own API keys;
  no real keys are stored in the repository or tests.
- The [Installers](../.github/workflows/installers.yml) workflow installs, starts, installs again, and
  removes the packages on Windows Server 2022 and 2025, macOS 15 (Intel) and 26 (Apple chip), and Ubuntu
  24.04 and 26.04. It also lets an old version update itself with real clicks, on macOS only with an
  Intel chip.
  Windows 10/11 themselves, SmartScreen, and Gatekeeper for a downloaded file were not tried yet.

## Known limitations

- The texts of all languages except English, also those of the Windows installer, were
  not yet reviewed by native speakers.
- Ask chat, Edit mode, and Agent mode are available. Edit/Agent changes are staged and require an
  explicit diff approval before they touch disk.
- Attachments are text files from a granted project only, capped at 4 files / 32 KiB each. External
  OS files are rejected; stored attachments are snapshots.
- Search uses SQLite FTS5 (`unicode61`, prefix tokens, bm25 ranking) for message bodies with a LIKE
  fallback for symbol-only queries; chat titles use substring filtering in the sidebar.
- File changes are staged full-file creates/replacements, safe deletions, or unified patch
  proposals, limited to 1 MiB text files; accept-all applies all pending changes sequentially.
  Resolved staged rows are retained for 30 days and pruned at startup; pending rows are untouched.
  Binary and sensitive files are blocked from staging. Sensitive filenames are also hidden from the
  project tree and rejected by previews, manual attachments, Git status/diff, and message persistence;
  historical sensitive attachment snapshots are redacted when messages are read.
- Commands normally run only after explicit approval; session-only Autopilot, after a checked risk
  acceptance, approves and runs them without asking. Commands are not sandboxed, stream stdout/stderr
  live through a Tauri Channel while capping each stream at 256 KiB, and use restricted arguments for
  Windows `.cmd` shims. The Git tab performs only fixed read-only status/diff inspection at a repository root;
  mutating/arbitrary Git commands still require terminal approval, and staged-only diffs are not
  shown in the Git tab.
- The installers are not signed, so Windows and macOS warn before the first start. On Linux, the app
  needs a running password service, such as GNOME Keyring, to keep a key. The `.deb` cannot update
  itself; the app only says that a new version is out.
- OpenAI-compatible streaming and restart persistence are live-verified; official
  OpenAI/Anthropic/Gemini QA still requires the user's keys, and approved commands were tried by hand
  only on Windows.

## Security posture

Found a vulnerability? Report it privately, as [SECURITY.md](../SECURITY.md) describes.

Implemented now: BYOK keys live in the OS credential vault behind Rust commands and are never
returned to the renderer; provider HTTP/SSE transport and error redaction run in Rust; Tauri exposes
`core:default` plus `dialog:allow-open` for the attachment picker only; adding a project and approving
a command each need an answer in a system dialog opened by Rust; project roots are
canonicalized and every file command revalidates relative paths; file access is read-only outside the staged-change flow;
SQLite is reached only through typed Rust commands; staged writes and terminal commands normally
require explicit user approval, while session-only Autopilot bypasses that gate only after the
checked risk acceptance (ADR-0020); command cwd is validated, environment is sanitized, output is capped, and
no shell is used directly (Windows `.cmd` shims get restricted arguments); staged writes fail closed
if the file changed after staging; model catalogs and provider base URLs are non-secret data. Project-file attachments are explicitly selected, canonicalized inside the grant,
capped, and stored as snapshots only after the user picks them; the provider system prompt labels
project files as untrusted. Chat messages and attachments stay local and are never sent to a Kloster
backend. A strict CSP is configured; the dev window renders under the dev CSP, and the installed NSIS
app loads Home, Projects, and Settings with no console/page errors under the production CSP. UI
preferences contain no sensitive data. Provider keys travel only in request
headers, redirects are refused, a key is never sent over plain http to another computer, and changing
the endpoint server removes the stored key. The Git tab disables every program that a repository can
configure. See [ADR-0012](adr/0012-security-hardening-after-audit.md).

A web page is read by the Rust host only after its whole address was approved, over HTTPS, without cookies, and
never from an address inside the computer or its network. See [ADR-0030](adr/0030-gaps-closed-before-the-beta.md).

MCP servers that run on this computer are confirmed in a system dialog before they are saved, and their
secret values stay in the OS vault. After that they run with the user's rights and are not sandboxed.

The local database is encrypted with SQLCipher (ADR-0035). Known gaps: the installers are unsigned; the
database is not encrypted on a computer without a password store (on Linux and macOS it is readable only
by the current user); file-change approvals are confirmed in the app window, not in a
system dialog; approved `git` commands other than a plain `status`, `diff`, `log`, or `show` still run
with the repository's own Git configuration. On Linux, another program of the same user can cut the app off
from the password vault (RUSTSEC-2026-0724 in `zbus`), until the `keyring` library moves to the fixed version.
Autopilot deliberately bypasses per-step approvals after a risk acceptance; it is not persisted and
turns off when the app closes.

Planned invariants (documented in [architecture](architecture.md)): OS-level command isolation
and hardened packaging. No sandboxing is claimed; commands are approved (or accepted under Autopilot)
and run with the user's OS privileges.

## Roadmap

| Phase | Scope                                                                      | Status                                  |
| ----- | -------------------------------------------------------------------------- | --------------------------------------- |
| 0     | Monorepo, Tauri/React foundation, tooling, docs, build verification        | Done (native dev build verified)        |
| 1     | Design tokens, shell, sidebar, home, projects, chat UI, composer, settings | Complete                                |
| 2     | Local project management, filesystem grants, SQLite, chat persistence      | Done (native QA passed)                 |
| 3     | Provider gateway, OpenAI/Anthropic/Gemini/compatible adapters, BYOK vault  | Implemented; live key QA pending        |
| 4     | Streaming chat, markdown, attachments, conversation history                | Implemented; live-key QA pending        |
| 5     | Context engine, planner, tool registry, agent loop, execution history      | Implemented; live-key QA pending        |
| 6     | Diff viewer, approvals, conflict detection                                 | Implemented (staged create/edit)        |
| 7     | Controlled terminal, git, test execution                                   | Implemented; live QA pending            |
| 8     | Cross-platform release, security and performance hardening                 | In progress; audit fixes done           |
| Later | FastAPI managed-model backend (optional, BYOK unaffected)                  | Server built; not deployed or connected |

Detailed acceptance criteria and next tasks: [docs/roadmap.md](roadmap.md).

## Documentation

- [Architecture](architecture.md)
- [Roadmap](roadmap.md)
- [How to release a version](releases/how-to-release.md)
- Release notes: [0.2.5](releases/notes/0.2.5.md) (not released yet), [0.2.4](releases/notes/0.2.4.md), [0.2.3](releases/notes/0.2.3.md), [0.2.2](releases/notes/0.2.2.md), [0.2.1](releases/notes/0.2.1.md), [0.2.0](releases/notes/0.2.0.md), [0.1.0](releases/notes/0.1.0.md)
- [Security and how to report a vulnerability](../SECURITY.md)
- [Agent conventions](../AGENTS.md)
- [ADR index](adr/)
- UI captures: [docs/assets/ui/](assets/ui/)
- Pictures of the README: `node scripts/brand/readme.mjs` draws them again from the live website and Microsoft Edge into
  [docs/assets/readme/](assets/readme/)

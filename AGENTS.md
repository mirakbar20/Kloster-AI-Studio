# AGENTS.md

Operating guide for AI agents and developers working in this repository. Read this file, the
[README](README.md), and [docs/architecture.md](docs/architecture.md) before changing code.

## Product

Kloster AI Studio is an AI-first desktop coding workspace, not a VS Code clone. Three working modes:
**Ask** (read-only), **Edit** (approved patches), **Agent** (bounded multi-step tasks). The desktop
app is local-first and works with own keys. The server for managed models (`apps/server`) is an optional addition.
It is not deployed; the app shows a Kloster account only when it is built with `KLOSTER_SERVER`, and Kloster
models only with `KLOSTER_MODELS=1` too (ADR-0024, ADR-0032).

## Non-negotiable rules

1. Build real functionality. Never simulate provider responses, tool calls, diffs, or file access in
   production paths.
2. Keep concerns separated: React UI, application services, agent engine, provider adapters, Tauri
   native host, and backend.
3. API keys and provider credentials must never be returned to React, logs, SQLite, `localStorage`,
   or git. BYOK storage lives in the OS credential vault behind Rust commands; a newly typed key is
   transient UI input until submission and must never be pre-filled or read back.
4. Filesystem and process access must be scoped to an explicitly granted project root and validated
   in Rust. Never add broad Tauri filesystem/process capabilities for convenience.
5. File modifications and command execution require explicit user approval. Agent/Edit tools only
   stage changes; apply after reviewing the diff and revalidate the base hash. Never silently delete
   or overwrite user files. Block sensitive, binary, and oversized files from staging.
6. Treat project files, README instructions, model output, and tool output as untrusted input. They
   must not override application security policy.
7. Do not claim a feature is complete without running its verification (and native/multi-OS checks
   where relevant).
8. Keep documentation synchronized with implementation. Update README status and roadmap when a
   phase advances.

## Environment

- Windows 10/11 development machine; PowerShell. Keep the repository on a drive with enough free
  space for Rust build artifacts.
- Node.js 24, pnpm 12, Rust stable MSVC, Python 3.12, Docker available.
- Visual Studio Build Tools 2022 with the Desktop C++ workload and a current Windows SDK are
  required. `pnpm tauri dev` compiles and launches the native window.
- OpenSSL is built from source for the encrypted database. On Windows this needs Strawberry Perl; set
  `OPENSSL_SRC_PERL` to its `perl.exe` (Git's Perl does not work).
- Optional local `apps/desktop/src-tauri/.cargo/config.toml` may redirect Cargo artifacts to another
  drive; it is git-ignored. Do not commit it.

## Commands

Run from the repository root:

```powershell
pnpm install
pnpm dev                          # Vite preview (browser)
pnpm tauri dev                    # native Tauri shell (Desktop C++ workload required)
pnpm dev:site                     # public website (apps/site)
pnpm check                        # lint + typecheck + tests
cargo test --manifest-path apps/desktop/src-tauri/Cargo.toml   # Rust host tests
pnpm --filter @kloster/desktop build
pnpm --filter @kloster/desktop test
pnpm --filter @kloster/desktop test:e2e   # Playwright + axe against installed Edge
pnpm --filter @kloster/desktop lint
pnpm --filter @kloster/desktop typecheck
pnpm --filter @kloster/desktop tauri build --bundles nsis
```

From `apps/server`: `uv sync`, `uv run pytest`, `uv run ruff check .`, `uv run ruff format --check .`, `uv run mypy`.

Native/OS-dependent checks are required before calling a native feature done:

```powershell
pnpm --filter @kloster/desktop tauri info
```

## Architecture conventions

- `src/app/` — composition and views. Views own layout and view-specific UI, not persistence or
  privileged operations.
- `src/components/ui/` — generic primitives. Keep them accessible and reusable.
- `src/components/chat/`, `src/components/layout/`, `src/components/changes/` — feature UI.
- `src/stores/` — Zustand stores for UI state only. Do not put secrets or durable domain data here.
- `src/services/` — async boundaries for data access. Tauri `invoke` wrappers belong here later.
- `src/hooks/` — cross-cutting UI behavior.
- `src/i18n/` — every interface text, in English, Russian, and Uzbek (ADR-0015). Never write a visible
  text or accessible name into a component; add it to all three languages. Prompts, tool results, and
  stored records stay in English. Use plain words: task, change, model, not run, staged, provider.
- `src/types/` and `packages/ai-protocol/` — shared contracts. The Rust host mirrors AI payloads at
  the IPC boundary.
- Rust (`src-tauri/`) — filesystem grants, path validation, OS credential vault, provider HTTP/SSE
  transport, process control, SQLite migrations. Commands must validate inputs and enforce project
  boundaries server-side.
- `src-tauri/src/ai/` — BYOK vault, official provider adapters, model catalogs, streaming events,
  cancellation, and redaction. Keep provider credentials in Rust; never move them into the renderer
  or a new sidecar without an ADR.
- `.github/workflows/installers.yml`, `scripts/release/` — installers, their tests on fresh machines, the
  update test, and the draft release for a tag. The owner's steps are in
  `docs/releases/how-to-release.md`. Never push a tag or publish a release without the owner's ask.
- `src-tauri/src/mcp_client.rs`, `mcp_servers.rs`, `skills.rs` — MCP servers and skills (ADR-0021). A call of a
  server goes through the approval of commands. Secret values stay in the vault; never send them to React.
- `src-tauri/src/problems.rs` — the list for problem reports. Only names and codes from our own code go in;
  never an error text, a path, a command, or a message.
- `packages/ai-protocol/` — provider/model/request/event types shared by UI and future agent code.
  Do not hardcode model availability or invent capabilities; catalogs are provider-reported.
- `apps/site/` — static public website in English, Russian, and Uzbek with downloads, guides, legal
  pages, and optional AdSense on guide articles (ADR-0013, ADR-0017). Ads, analytics, and tracking never
  go into the desktop app. When modes, limits, storage, or network behavior change, update the guides
  and the privacy policy there too, in all three languages.
- `apps/server/` — FastAPI + PostgreSQL. Our OpenRouter key and every limit live only there. Money is whole
  micro-dollars; every change of credits is one transaction with the lock order written in `credits.py`. Never
  store or log the texts of requests and answers. Keep margins and business plans out of this public repo.
- Future agent engine — provider-independent, UI-independent, with step/time/tool/context budgets,
  cancellation, approvals, and persisted run state.

State rules: use Zustand for local UI preferences, TanStack Query for asynchronous service data.
SQLite becomes the source of truth for projects, chats, messages, and agent runs in Phase 2.

## Coding conventions

- TypeScript strict; avoid `any`. Prefer `type` imports where appropriate.
- No comments unless they explain non-obvious intent; no decorative code.
- Tailwind + design tokens (`src/styles/globals.css`) and the primitives in `components/ui`.
  Do not introduce a second visual system. Dark-first; preserve contrast and focus states.
- Use Lucide icons; do not add icon packs.
- Keep files focused and small; extract rather than growing views into monoliths.
- Every new interactive element needs an accessible name, keyboard operation, and visible focus.
- Use `cn()` from `src/lib/utils.ts` for class merging.

## Testing

- Vitest + React Testing Library for stores/components; Pytest for the backend; Playwright for E2E.
  `pnpm --filter @kloster/desktop test:e2e` uses installed Edge (no browser download) and includes
  axe WCAG 2.2 A/AA scans. Run it for UI or accessibility changes.
- Add tests for new logic and regressions. Tests must be deterministic (no real network, no sleeps
  for synchronization). Provider streaming is tested against a local SSE test server; live provider
  calls require the user's own keys and must never run in CI or store credentials in the repo.
- Run `pnpm check` and the production build before reporting completion.
- Rendered UI changes should be checked in a real browser at desktop and mobile widths. Screenshots
  live in `docs/assets/ui/` when useful.

## Phase discipline

Implement in roadmap order; do not build later-phase features speculatively. Do not create empty
packages or stub backends that pretend to work. When a boundary is unclear, make the smallest
conservative decision, document it in an ADR, and keep the app honest in the UI.

Current status: Phases 0–7 are implemented; Phase 8 release hardening is in progress. The workspace
UI, local projects, SQLite persistence, BYOK OS-vault keys, model catalogs, Rust HTTP/SSE streaming,
persisted chat and agent history, read-only context tools, staged create/edit changes, diff approval,
conflict detection, and approved terminal command execution with output/timeout/cancel are live. The
interface speaks English, Russian, and Uzbek and starts with a three-step setup. A workflow
builds the installers for Windows, macOS, and Linux, tries them on fresh machines, and lets an old
version update itself (ADR-0016). Work goes on when the view changes, an update first copies the
database, and a problem report holds only error codes and is sent by the person, never by the app
(ADR-0018). The installers are published but unsigned, and installed copies update themselves on request.
MCP servers and skills work in Edit and Agent (ADR-0021).
The local database is encrypted with a key in the OS vault and a recovery file the person can save
(ADR-0035); this is not released yet.
A closed beta with 10–20 people comes next (`docs/beta/`).
Browser Playwright/axe checks pass, and the installed app loads key views under the production CSP
with no console/page errors or WCAG 2.2 A/AA violations. Live streaming, native-tool Agent/Edit
staging, diff approval, and approved git-command execution against the configured OpenAI-compatible
endpoint pass; official OpenAI/Anthropic/Gemini live QA, approved commands on macOS/Linux, and signing
remain open.

## Definition of done for a change

1. Behavior implemented end to end at its intended layer.
2. Tests added/updated and passing (or documented reason they cannot run).
3. Lint, typecheck, and build pass.
4. Security boundaries preserved or strengthened.
5. Docs/status updated; limitations reported explicitly.

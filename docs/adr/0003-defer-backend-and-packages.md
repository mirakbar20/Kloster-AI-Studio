# ADR-0003: Defer backend and shared-package scaffolding

## Status

Accepted — 2026-12-13

## Context

The target repository outline includes `backend/` and several `packages/` modules
(`ai-protocol`, `agent-core`, `provider-adapters`, `context-engine`, `shared-types`, `validation`).
Building them during Phase 0 would produce empty packages and a backend that cannot serve managed
models yet. That conflicts with the project rule to avoid stubs that pretend to work, adds
maintenance and disk cost (the system drive is constrained), and creates contracts before the first
real consumer exists.

## Decision

- The Phase 0 monorepo workspace is configured for `apps/*` and `packages/*`, but packages are created
  only when their phase introduces real, tested code. `packages/README.md` records the plan.
- `backend/` is not scaffolded until a later backend milestone. The desktop app is standalone and
  BYOK-only; it must not depend on a backend to launch or chat.
- Architecture documents describe the intended boundaries, AI protocol, schema, and endpoints so the
  phases can be implemented consistently.

## Consequences

- The on-disk structure intentionally differs from the initial outline early on; this ADR is the
  documented reason required by `AGENTS.md`.
- When `packages/shared-types` or `ai-protocol` is added, both the package and its first consumer ship
  in the same change, with tests and workspace wiring.
- The backend phase will add FastAPI, PostgreSQL/Redis configuration, auth, and SSE only when managed
  model access is actually being built. BYOK never sends keys to it.

## Alternatives considered

- **Scaffold everything now:** violates phase discipline; produces unverified endpoints and module
  placeholders.
- **Backend now with only `/health`:** adds Python tooling and deployment surface without user value
  at this stage; the native desktop foundation had priority.

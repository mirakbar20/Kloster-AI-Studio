# ADR-0002: Persist UI preferences in localStorage until SQLite lands

## Status

Accepted — 2026-12-13; revisit in Phase 2.

## Context

Phase 1 delivers the workspace shell before the SQLite layer exists. The shell still needs to remember
sidebar state, context-panel visibility/tab, the selected working mode, and the reduced-motion
preference across launches. Blocking the UI milestone on database plumbing would invert the roadmap.

## Decision

Store only non-sensitive UI preferences with Zustand's `persist` middleware under the key
`kloster.ui.v1`:

- `sidebarCollapsed`
- `rightPanelOpen`
- `rightPanelTab`
- `composerMode`
- `reduceMotion`

The active view, mobile overlay state, editor contents, conversations, and any domain data are not
persisted. No secrets, credentials, file contents, or project metadata are allowed in this store.

## Consequences

- Preferences survive app restarts but are per-webview storage and are lost if site data is cleared.
  That is acceptable for chrome-level preferences.
- When Phase 2 introduces `app_settings`, these keys migrate there (one-time read of the legacy key,
  then removal) and localStorage remains reserved for purely ephemeral UI state or is dropped.
- Tests reset the store and localStorage explicitly to stay deterministic.

## Alternatives considered

- **Wait for SQLite:** delays a usable shell for a small amount of state.
- **Plain `localStorage` calls:** scatters persistence logic across components; the middleware gives a
  single versioned boundary.
- **Persist everything, including the current view:** restoring into a chat that no longer exists is a
  poor first-run experience; view state stays in memory.

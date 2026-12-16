# ADR-0004: Gate AI generation in the preview instead of mocking it

## Status

Accepted — 2026-12-13. Superseded for Ask-mode chat by ADR-0006/ADR-0007; the gating rule still
applies to Edit and Agent modes until the agent engine ships.

## Context

The first milestone delivers the workspace UI before providers, chat persistence, or the agent engine.
A polished composer invites typing and sending. Demonstrating it with canned assistant responses,
fake tool calls, or fabricated diffs would make the product look complete while teaching users to
distrust it.

## Decision

- The composer is real UI for drafting, mode selection, and future integration, but the send button
  stays disabled until a provider connection and generation path exist.
- Attachments and project file references are disabled until local project access ships.
- A visible notice explains what is gated and links to provider settings; the model menu reports
  "No provider connected."
- No simulated streaming, tool events, diffs, or file results exist anywhere in production paths.
- A regression test asserts the gated state.

## Consequences

- The Phase 1 preview cannot generate text; that is deliberate and stated in the UI and README.
- Ungating requires the Phase 3 provider gateway, credential validation, cancellation, and error
  paths; the gating constant is replaced by real readiness state, not removed wholesale.
- This keeps the demo bar low and the honesty bar high, matching the project's non-negotiable rules.

## Alternatives considered

- **Mock streaming with canned text:** fast to demo, directly prohibited by the project rules, and
  hard to remove later without confusing behavior.
- **Leave the send button enabled with a toast:** invites actions that cannot succeed and hides the
  dependency; an explicit disabled state is clearer.

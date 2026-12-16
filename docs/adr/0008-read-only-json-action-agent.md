# ADR-0008: Read-only JSON-action agent loop for Phase 5

Status: Accepted — Phase 5 read-only agent implemented; Phase 6 extends the tool set with staged
create/edit proposals (ADR-0009), Phase 7 adds command proposals under ADR-0010, and the loop now
uses provider-native tool calling as primary with this JSON protocol retained as fallback.

## Context

Phase 5 needs a provider-independent agent loop with planning, tool execution, limits,
cancellation, and persisted execution history. The Phase 3 gateway currently implements text
streaming only; provider-native tool-call protocols (OpenAI tool calls, Anthropic tool use, Gemini
function calling) are not implemented yet and differ per provider.

Implementing four native tool-call dialects at once would delay the agent engine and multiply the
untested surface. The agent must still be bounded, auditable, and unable to modify files in this
phase.

## Decision

- The Phase 5 foundation is a **read-only** agent. It uses a strict JSON action protocol over ordinary
  text completions:
  - `{"action":"plan","steps":[...]}`
  - `{"action":"tool","tool":"list_files|read_file|search_files|project_info","input":{...}}`
  - `{"action":"finish","summary":"..."}`
- `packages/agent-core` owns the provider-independent action parser and loop. It receives model and
  tool execution functions by injection, enforces a step limit, context budget, abort signal, and
  returns concise plan/tool/finish events. It never exposes hidden chain-of-thought; only structured
  actions and results are surfaced.
- The app supplies read-only tools backed by the Rust host; sensitive filenames (`.env`, key,
  certificate, and SSH-key patterns) are excluded from context enrichment, listings, searches, and
  reads:
  - `list_files` uses the scoped directory listing.
  - `read_file` uses the scoped preview with size/binary limits.
  - `search_files` uses the new Rust filesystem search with exclusions, a scan/file cap, and no
    symlink traversal.
  - `project_info` reports the canonical root, top-level entries, and common manifest presence.
- Agent runs and steps persist through migration 3 (`agent_runs`, `agent_steps`) with a run status
  (`running/completed/cancelled/error`), step index/kind/title/detail/status, and cascade from the
  chat. No file writes, process execution, or approvals are part of this slice; those belong to
  Phases 6–7.
- Model/tool output is treated as untrusted. Tool inputs are validated in the app before execution;
  Rust still enforces project boundaries. Parse failures are fed back to the model with a bounded
  retry count and visible error steps.
- The protocol is retained as a fallback. Native provider tool calling (OpenAI/OpenAI-compatible
  function tools, Anthropic tool_use/tool_result, Gemini functionCall/functionResponse) is now the
  primary path for Agent/Edit runs; providers or models that reject tools fall back to JSON actions.
  The agent loop consumes normalized `toolCalls` and emits `tool` role results without changing
  persistence or UI.
- Native tool turns use non-streaming provider responses with full tool definitions and assistant
  tool-call/tool-result history; Ask chat streaming remains unchanged.

## Consequences

- The agent works uniformly across configured providers without provider-specific tool-call code,
  but relies on the model following JSON instructions. Tests cover parser rejection, bounded loops,
  tool execution, and plans.
- Agent mode is wired into Chat with a bounded project context, live plan/tool timeline, Stop, final
  summary, and persisted run/step history. Mutation/process tools and approvals remain later phases.
- Read-only tools can run without per-tool approval; every tool invocation is persisted as a step.
  Mutation tools will require the approval and diff pipeline from Phase 6.
- Provider-native function calling is primary; legacy JSON fallback, richer context relevance, and
  token accounting remain follow-ups.

## Alternatives considered

- **Implement four native tool-call adapters now:** more robust but a much larger untested surface;
  deferred until the read-only agent and persistence are proven.
- **ReAct text parsing without strict schema:** harder to validate and easier to prompt-inject;
  rejected in favor of a single JSON object with a tool allowlist.
- **Unbounded tool loop:** violates the bounded-execution requirement; rejected.

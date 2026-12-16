# AI protocol

Shared TypeScript contracts for provider-independent AI requests, normalized streaming events, model
catalog data, and provider capabilities.

The Rust Tauri host mirrors these payloads at the IPC boundary and owns the actual provider
transport and credential vault (ADR-0006). No secrets or provider-specific SDK types belong here.

- `AIRequest` equivalent: `StreamRequest`.
- Normalized events: `AiEvent` (`text_delta`, `usage`, `completed`, `error`).
- Provider metadata and capability flags come from the runtime gateway, not hardcoded model lists.
- Models are returned by providers and cached by the gateway; `chatCapable`/`supportsStreaming` stay
  `null` when the provider does not disclose them.

# ADR-0006: BYOK vault in Rust with a Rust provider transport

Status: Accepted — Phase 3.

## Context

Kloster must support user-owned provider keys for OpenAI, Anthropic, Google Gemini, and
OpenAI-compatible endpoints. The non-negotiable rules are: keys never reach React, logs, SQLite,
`localStorage`, or git; provider requests run through a controlled application layer; and adapters
use official APIs rather than invented endpoints.

A TypeScript provider adapter executing in the renderer would need the key in the renderer. A Node
sidecar would add a second runtime and another secret-bearing process. The desktop already has a
Rust host that owns filesystem boundaries and will own secure storage and process control.

## Decision

### Secrets live only in the OS credential vault

- The Rust host uses the `keyring` crate: Windows Credential Manager, macOS Keychain, and the Linux
  Secret Service store. Entries use the service `ai.kloster.studio` and account
  `provider-key:<provider>`.
- Commands accept a newly typed key, store it, report only `configured: true/false`, and never
  return the key. There is no read-back API. The React key input exists only until submission and is
  cleared immediately after the save attempt; it is never pre-filled, persisted, or logged.
- Removing credentials deletes the vault entry, clears the provider base URL and cached model list,
  and clears the selected model if it belongs to that provider.
- A manual, ignored self-test (`os_credential_vault_round_trip`) verifies the OS store on the
  developer machine. It uses a dedicated self-test entry and deletes it. It was verified on Windows;
  macOS/Linux QA remains.

### Provider transport runs in Rust; the shared contract stays in TypeScript

- `packages/ai-protocol` defines the shared TypeScript contracts: provider IDs, capability metadata,
  `StreamRequest`, `ChatMessage`, `AiEvent`, `ModelInfo`, and catalog/status payloads. Future agent
  code and backend code can consume the same shapes.
- The Rust host owns HTTP calls, auth headers, provider-specific request bodies, SSE parsing, error
  mapping, and redaction. It uses official endpoints:
  - OpenAI: `POST /v1/chat/completions`, `GET /v1/models` (Bearer auth).
  - Anthropic: `POST /v1/messages`, `GET /v1/models` (`x-api-key`, `anthropic-version`).
  - Gemini: `POST /v1beta/models/{model}:streamGenerateContent?alt=sse` and `GET /v1beta/models`
    (key query parameter, as required by the official API).
  - OpenAI-compatible: the OpenAI Chat Completions shape against a validated user base URL.
- Streaming uses Tauri's `Channel<AiEvent>` with typed events (`text_delta`, `usage`, `completed`,
  `error`). Cancellation is registered per request id and interrupts the stream wait via a
  `tokio::sync::Notify`.
- Provider configuration (base URL) and non-secret model catalogs are stored in SQLite
  `app_settings`; secrets are never stored there. Base URLs must be absolute http/https URLs without
  embedded credentials, query strings, or fragments; local http endpoints are allowed for local
  servers.
- Model lists are fetched from providers and cached, not hardcoded. Gemini exposes token limits and
  streaming capability; other providers often do not, so unknown model capabilities remain `null`
  rather than being guessed. Tool-call and image capabilities are reported as `false` because the
  gateway does not implement those paths yet.
- Errors from HTTP, streams, and provider bodies are truncated and redacted against the active key
  before reaching the UI. Raw URLs (including Gemini's key query parameter), headers, and request
  bodies are never logged.

### Phase boundary

Phase 3 exposes the gateway through the Settings provider panel, including a real streaming test
against a chosen model. Composer sending and persisted messages remain Phase 4; the composer model
selector is wired and stores the selected model locally as a UI preference.

## Consequences

- The renderer and agent engine never hold provider secrets. Future agent tools call the Rust
  gateway through typed commands/channels.
- Provider-specific code is concentrated in Rust modules (`ai/transport`, `ai/parsers`,
  `ai/catalog`), while UI and future agent logic depend only on `@kloster/ai-protocol`.
- Adding a provider requires a Rust adapter plus a protocol-compatible capability entry; adding a
  model does not require a code change because catalogs are provider-reported and refreshable.
- Live provider calls require the user's own keys and cannot be part of CI. Unit tests cover request
  shapes, SSE parsing, model parsing, redaction, and a local SSE end-to-end stream.
- Tool calling, image input, and usage guarantees beyond provider-reported values are not claimed.
  They land with the agent/tool phases and will require new adapter work and tests.

## Alternatives considered

- **TypeScript adapters in the renderer:** rejected because the key would have to exist in React.
- **Node sidecar with keytar:** adds a second runtime/process and secret surface; no product benefit
  for the current desktop-only scope.
- **Rust auth proxy only, provider parsing in TypeScript:** still requires provider-specific request
  construction and streaming parsing in the renderer, and complicates cancellation and redaction.
- **Static model catalog:** rejected because availability and capabilities change; the gateway
  fetches and caches provider-reported catalogs instead.

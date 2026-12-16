# Workspace packages

Packages are added with their first real consumer, tests, and workspace wiring in the same change
(ADR-0003). `ai-protocol` and the Phase 5 `agent-core` foundation exist now; provider transport
deliberately lives in the Rust host so keys never enter a TypeScript process (ADR-0006).

| Package          | Phase | Responsibility                                                           |
| ---------------- | ----- | ------------------------------------------------------------------------ |
| `ai-protocol`    | 3     | Created: provider/model/request/event contracts and capability metadata  |
| `agent-core`     | 5     | Created foundation: JSON-action parser, bounded read-only agent loop     |
| `shared-types`   | later | IDs, project/chat/message contracts shared by desktop and later services |
| `validation`     | 3+    | Runtime schemas for tool inputs, IPC payloads, and provider config       |
| `context-engine` | 5     | Project discovery, relevance selection, exclusions, token budgeting      |

Rules:

- No placeholder exports, empty packages, or packages that only re-export `undefined`.
- Provider HTTP/SSE adapters live in `apps/desktop/src-tauri/src/ai/`; they use official APIs and
  report conservative, provider-derived capabilities. Do not invent endpoints or model availability.
- Secrets never enter these packages' serialized state or logs.
- Keep the dependency direction one-way: UI → application services → native host. Packages may not
  import React or Tauri renderer APIs.

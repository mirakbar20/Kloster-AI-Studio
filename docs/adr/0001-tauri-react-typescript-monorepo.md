# ADR-0001: Tauri 2 + React/TypeScript monorepo

## Status

Accepted — 2026-12-13

## Context

Kloster needs a cross-platform desktop shell with a strict security boundary between a fast, modern
UI and native capabilities (scoped filesystem access, OS credential vault, controlled processes,
SQLite). The product is AI-first but intentionally not a full editor. An Electron-based approach
would put Node APIs closer to the renderer and produce larger installers. A fully native per-OS UI
would multiply delivery cost before product fit is proven.

## Decision

- Tauri 2 with a Rust host owns native capabilities and security enforcement.
- React 19, TypeScript (strict), Vite, Tailwind CSS, and a small shadcn-style primitive layer own the
  UI. Zustand handles local UI state; TanStack Query is reserved for async service data.
- A pnpm monorepo holds the desktop app now; shared TypeScript packages, the agent engine, provider
  adapters, and the optional backend attach to the same workspace in later phases.
- The Tauri capability set stays minimal; future commands are allowlisted individually rather than
  enabling broad filesystem/process permissions.

## Consequences

- Developers need Node.js, pnpm, Rust, and the platform toolchain (on Windows: MSVC C++ build tools).
  The browser preview (`pnpm dev`) still covers UI-only work.
- The renderer has no direct filesystem, process, or secret access; every privileged operation is a
  typed Tauri command that can validate inputs and enforce project boundaries.
- Native compilation is verified on the Windows development workstation; each target OS still needs
  verification before release.
- WebView2 is used on Windows; macOS and Linux rely on their system webviews.

## Alternatives considered

- **Electron:** mature, but a larger runtime and a broader renderer/Node boundary for the security
  posture this product needs.
- **Native UI per platform:** best fit-and-finish, but three UI implementations before the AI workflow
  is validated.
- **Web-only PWA:** cannot enforce local project grants, credential-vault storage, or controlled
  process execution with the required trust boundary.

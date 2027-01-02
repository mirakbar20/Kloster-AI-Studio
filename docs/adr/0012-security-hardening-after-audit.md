# ADR-0012: Security hardening after the December 2026 audit

Status: Accepted — Phase 8.

## Context

A full audit reproduced several ways to get past the boundaries described in ADR-0006, ADR-0010, and
ADR-0011. The attacker models were a hostile repository opened by the user, hostile model output, a
hostile or mistyped custom endpoint, and a compromised renderer.

## Decision

### Git inspection runs nothing that the repository configures

Opening the Git tab ran programs named in the repository's own `.git/config` through clean filters,
the `post-index-change` hook, submodule filters, and partial-clone lazy fetches. Every Git call now
disables hooks, fsmonitor, optional locks, lazy fetching, and all transports. Every configured
`filter.*` driver is overridden, and inspection stops with `git_config_unsafe` when a driver name
cannot be overridden. Submodule contents are not inspected. Because nothing from the repository can
run, no "trust this folder" prompt is needed. Pathspecs are literal, and the diff must report exactly
the requested file, so `*` can no longer include a hidden `.env`.

### Approval shows the exact command and is confirmed outside the renderer

- A pending command is shown with every argument, unredacted and unshortened. Line breaks, control,
  zero-width, and direction characters and long padding appear as visible markers. The redacted form
  is used only in lists and after the decision.
- Rust opens a system dialog with the same command before it records an approval. The dialog keeps
  the start and end of a very long command and states how many lines it leaves out. "Cancel" is its first button, so Enter, Esc, and closing the
  window all refuse: the question can appear while the person types.
- `add_project` accepts no path; Rust opens the folder dialog.

### Risk and shell rules

Shells are refused as direct programs and behind launchers such as `env`, `xargs`, or `busybox`.
Low risk is an allowlist of read-only Git forms and `git --version`. A version query of another tool is
medium, because a project can choose the program that answers (`rust-toolchain.toml`, `.yarnrc.yml`).
Inline code, `npx`-style downloads, package changes, and
Git options that run programs are high. The label is advice for the reader, not a security boundary.

### Approved commands do not start programs planted in the project

Added on 27 December 2026, after a comparison with the published advisories of similar tools.

- An approved `git status`, `diff`, `log`, or `show` with only read-only flags runs with overrides that
  the app adds: no fsmonitor, hooks, filters, external diff, text conversion, signature programs, pager,
  or network, and no Git process inside a submodule. The approval shows the command without them. If a
  filter cannot be overridden, the command stops with `git_config_unsafe`.
- On Windows, commands and MCP servers run with `NoDefaultCurrentDirectoryInExePath`, so `cmd.exe` does
  not look for a bare program name in the project folder first. A script that relies on this has to
  write `.\gradlew` and not `gradlew`.
- Empty and relative entries of `PATH` are skipped when a program is looked up.

### Provider endpoints

- Plain http is allowed for this computer, and for private network addresses without a key. Saved
  addresses are checked again on use.
- A stored key belongs to the server it was entered for. Changing the scheme, host, or port removes
  the key before the new address is saved.
- Redirects are refused. The Gemini key is sent in the `x-goog-api-key` header.
- Bodies are capped at 16 MiB, error bodies at 64 KiB, and one stream at 64 MiB.

### Files and local data

- The sensitive-file list covers more credential files, folders, backups, and Windows aliases. Rust
  and TypeScript are tested against one shared case file. Both staging paths check the link target.
- Command output redaction covers more token formats. It is best effort.
- On Unix the data folder is `0700` and the database `0600`.
- The CSP also blocks plugins, frames, form submission, and `<base>`.

### Automated checks

`.github/workflows/ci.yml` runs lint, types, tests, the production build, dependency audits, and Rust
tests on Linux and Windows. Dependabot proposes grouped monthly updates.

## Known gaps

- **Signing.** The installer stays unsigned until the project owns a code-signing certificate. With
  one installed, set `bundle.windows.certificateThumbprint`, `digestAlgorithm`, and `timestampUrl` in
  `tauri.conf.json`. Never commit the certificate or its password.
- **Encryption at rest.** Chats and command output are not encrypted. It needs an encrypted SQLite
  build, a key in the OS vault, a migration, and a recovery plan, because a lost key would lose all
  history. Full-disk encryption protects this data today. Closed by ADR-0035.
- **File approvals** are confirmed only in the renderer. A dialog per file would make multi-file
  changes impractical; path, sensitive-file, and hash checks still apply.
- **Approved commands** are not sandboxed. Any other approved `git` command, such as `commit` or
  `checkout`, uses the repository's own Git configuration and hooks, and build tools run project code.

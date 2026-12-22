# ADR-0010: Controlled terminal commands with explicit approval

Status: Accepted — Phase 7. Approval dialog, launcher, and risk rules extended by ADR-0012.

## Context

Phase 6 allowed the agent to stage file changes but not execute anything. Phase 7 introduces process
execution: package scripts, tests, git status/diff, and other project commands. An AI model must
never be able to execute a command on its own, commands must remain project-scoped, shell injection
must be avoided, and output/exit/timeout/cancellation must be visible and auditable.

## Decision

### Proposal, approval, then execution

- `command_runs` (migration 5) stores project/chat/agent-run association, exact program, argument
  array, relative cwd, reason, risk level, status, stdout/stderr, exit code, timeout, and timestamps.
- Agent tools can only **propose** a command. The Commands panel shows the exact program and
  arguments, cwd, reason, and risk; the user must approve before execution. Rejection never runs.
- The manual command form takes a program and one argument per line, so the UI never parses a shell
  command string.

### Execution boundary

- Program names are bare PATH names; path-like program values and shell interpreters (`cmd`,
  `powershell`, `pwsh`, `sh`, `bash`, etc.) are rejected as direct programs.
- Commands are built as argument arrays, never by concatenating a shell string. On Windows, package
  manager `.cmd` shims need `cmd.exe`; this is the only shell shim path, and its arguments are
  restricted to a safe character set. No sandboxing is claimed.
- The working directory is a project-relative path, canonicalized and required to stay inside the
  granted root.
- The child environment is cleared and replaced with a small allowlist (PATH, home/temp/OS variables,
  Rust/pnpm homes). Application environment secrets are not inherited.
- stdout/stderr are capped at 256 KiB per stream; output is truncated visibly. The process has a
  1–300 second timeout and can be cancelled; both paths are reflected in status and exit data.
- Commands run in the background; the UI polls while running. Approval/execution history and output
  remain in local SQLite. Running commands left by an app restart are marked interrupted on startup.
- Risk classification marks package installs/updates, destructive commands, privileged tools, and
  network tools as high; all commands still require approval.

### Scope boundaries

- Arbitrary git/test commands go through the same approval flow; the dedicated Git tab runs only
  fixed read-only status/diff inspections (ADR-0011).
- OS-level isolation/resource limits are not implemented and must not be described as sandboxing.
- The Commands panel streams stdout/stderr live via a Tauri Channel while capping each stream at
  256 KiB and persisting final output to SQLite.
- Unified file patches, safe deletion, and accept-all are staged through ADR-0009's approval
  pipeline; no separate privileged file-mutation lane exists.

## Consequences

- Models can request commands but cannot run them; users review exact argv before approval.
- Output and history are local; commands can still affect the user's machine and run with user
  privileges, which the UI states explicitly.
- Sanitized environments may break tools that require custom environment variables; those can be
  supported later through an explicit project-level environment policy.
- Windows `.cmd` shim handling requires a restricted shell path; a future change should prefer direct
  executables/Node entry points or documented shims to remove it.

## Alternatives considered

- **Let the agent execute directly after a prompt:** no reliable approval surface, difficult audit;
  rejected.
- **Run only .exe binaries:** safer but breaks pnpm/npm/yarn on Windows; restricted shim handling is a
  pragmatic compromise.
- **Use a full shell command string:** convenient but exposes injection; rejected.
- **Claim sandboxing via a virtual shell:** misleading; no OS isolation was implemented.

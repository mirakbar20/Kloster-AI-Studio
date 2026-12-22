# ADR-0011: Read-only Git inspection panel

Status: Accepted — Phase 7 follow-up. The Git arguments below were hardened by ADR-0012, which found
that the original set still let a repository run its own programs.

## Context

Phase 7 originally exposed Git only through approved terminal commands. Users needed a quicker way
to inspect branch, working-tree status, and diffs without manually proposing `git status`/`git diff`.

Arbitrary process execution requires explicit approval. A Git panel must not become a general command
runner, must not escape the granted project root, and must not trigger external diff helpers,
textconv filters, pagers, network access, or repository mutations.

## Decision

Add a dedicated read-only **Git** tab in the context panel and a Rust `git` module that executes only
fixed, non-mutating Git inspections:

- `git rev-parse --show-toplevel` to confirm the repository top level equals the canonical project
  grant root. If the project is a subfolder of a repository, the panel reports that it is not a Git
  repository root instead of exposing parent-repository data.
- `git --no-pager -c core.fsmonitor=false -c core.quotePath=false status --porcelain=v2 --branch`
  to render branch/upstream/ahead/behind and staged, unstaged, untracked, renamed, or unmerged paths.
- `git --no-pager -c core.fsmonitor=false diff --no-ext-diff --no-textconv --no-color -- <path>`
  for the selected path, after rejecting absolute paths and any non-normal path component.

Commands use sanitized environment variables, direct argument arrays without a shell, a 10-second
timeout, and a 512 KiB output cap. Git paths are only passed to the fixed diff command after
validation. The UI never mutates the repository and clearly states that it is read-only. Arbitrary
Git operations (commit, checkout, reset, push) and all test commands continue to require explicit
approval through the terminal command pipeline (ADR-0010).

## Consequences

- Opening or refreshing the Git tab is the user's explicit action that triggers the fixed read-only
  inspections; no arbitrary arguments are accepted from the renderer.
- The panel works without consuming command history or approval dialogs, while keeping any mutating
  or arbitrary command behind approval.
- Staged-only diffs are not shown yet; the diff view intentionally reports that no working-tree diff
  exists. This can be extended later without changing the approval boundary.
- Git must be installed on PATH. Missing Git, non-repositories, timeouts, and command failures are
  surfaced as explicit UI states.

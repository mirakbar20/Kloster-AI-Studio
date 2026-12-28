# ADR-0027: Commands leave the thread of the window, and links open after a question

Status: Accepted — December 2026.

## Context

Tauri runs a command that is not `async` on the thread of the window. 87 of our commands were such, among them the
search, Git, and the snapshot of a project. The window did not react while they ran. Moving only the slow ones is not
enough: `commit_model_response` holds the database while it searches files, so any quick command would wait on the
thread of the window again.

Links in the answers of a model did nothing: Tauri refuses new windows, and nothing else opened them.

## Decision

- **Every command starts on one other thread, in the order in which it came** (`command_queue.rs`). The order between
  commands stays as it was, so nothing that relied on it changes. New commands go there by themselves.
- **Eight commands that only read the project run beside this order:** search, Git status and diff, the folder, file,
  and attachment reads, the project summary, and the first snapshot. They hold the database only to find the folder.
- **Closing the app waits up to ten seconds** for commands that already came, so a write is not cut off.
- **A link is opened by the host** (`links.rs`), only `http` and `https`, without a name or password in it, and up to
  1,200 characters. The system dialog shows the site and the whole address first, because a model could put a part of the
  project into it. Look-alike letters are shown in their `xn--` form. Other links in an answer are a plain text.
- No plugin and no new permission of the window. The window still cannot open anything itself.

## Consequences

- A slow command can still delay other commands, but not the window.
- A person answers a question for every link. There is no "always allow".

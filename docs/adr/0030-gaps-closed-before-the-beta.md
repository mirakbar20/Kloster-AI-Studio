# ADR-0030: Gaps closed before the beta

Status: Accepted — December 2026.

## Context

An audit compared the app with other AI coding tools. Seven things were missing that people expect: undo, project rules,
pictures, the memory size of the model, a saved conversation, reading a web page, and several tasks at once.

## Decision

- **Undo** restores a file only if its content is still exactly what the task wrote. Otherwise nothing is touched.
- **Rules** come from the first of `AGENTS.md` and `CLAUDE.md` in the main folder. They steer how work is done and are
  marked as text of the project: they cannot change approvals or limits.
- **Pictures** (PNG, JPEG, WebP, 3 MB each) are recognised by their bytes and not by their name. Whether a model sees
  pictures is said by its catalog; when the catalog is silent, the app lets the person try.
- **Memory size** also comes from the catalog. Without it, the old fixed limits stay.
- **Web pages** are read by the host and not by the window. Every address is approved like a command, because an address
  can carry a part of the project out. Only `https` and public addresses are allowed, checked again after the name is
  looked up and for the exact address of the connection. A redirect to another site ends the reading and names the new
  address, so it can be approved on its own. No cookies, no scripts, no proxy, at most 2 MB and 30 seconds. The text
  is marked as data and not as instructions. Autopilot approves pages as it approves commands.
- **Search in the web is not built in.** It would need a service and its key. An MCP server can add it.
- **Several tasks** may work at once, one run in each conversation.
- **Saving** a conversation writes Markdown with the names of attachments, without their contents.

## Consequences

- Pages that are built by scripts give little or no text, and the answer says so.
- Networks that reach the web only through a proxy cannot use the reading of pages.
- Two tasks in the same project can change the same file. The check of the base hash stops the second one.

# ADR-0021: MCP servers and skills

Status: Accepted — December 2026. Builds on ADR-0009, ADR-0010, ADR-0012, and ADR-0020.

## Context

The owner requires MCP servers and skills in the app. An MCP server is foreign code: a program with the
rights of the user, or a service on the internet. A skill is foreign text that the model follows. Both
must fit the rule that nothing runs and nothing is sent without approval.

## Decision

**Client.** The Rust host speaks JSON-RPC itself (`mcp_client.rs`), over stdio and Streamable HTTP. It
uses only tools; prompts, resources, sampling, and OAuth sign-in are not offered. It opens with the
`initialize` handshake of the 2024-11-05 to 2025-11-25 revisions. Servers built with version 2 of the
official SDK answer it by default. A server that accepts only the 2026-07-28 revision does not connect.

**Servers.** `mcp_servers` holds the name, program or address, and the names of the secret values. Each
value is in the credential vault and never returns to React, SQLite, or logs. A program must be confirmed
in a system dialog that shows its command, arguments, and variable names, whenever anything but its name
changes. Shells are refused. An address must use https, or http on this computer and in the local network;
values are not sent over http to another computer. A saved value does not move to another address. Variables
that load code or choose the program, such as `NODE_OPTIONS` or `PATH`, are refused, because the dialog shows
only names. A connection made with old settings is never used after a change, and saved values are removed from
what a server answers or reports as an error.

**Calls.** The model gets one tool, `call_mcp_tool`, and not one tool for each server tool. A call is a row
of `agent_command_operations` with `mcp_server_id`, so it has the approval, system dialog, cancellation,
recovery, and unknown outcome of a command. It is never called low risk, is never evidence that a check
passed, and is not repeated when its outcome is unknown. Stopping a call only stops the waiting: the server may finish. Autopilot covers it, and its risk text says so.
`describe_mcp_tool` and `read_skill` only read saved data, so they need no approval.

**Skills.** A skill is a name, a description, instructions, and text files, copied into SQLite from a folder
that the person picks in a system dialog, or written in the settings. Sensitive, binary, and large files are
left out. A skill with a name that is already used is replaced only after a system dialog. Kloster never runs a script of a skill. The model can only propose a command as usual.

**Prompt.** Names and descriptions go into the system prompt in a bounded section that is marked as text of
third parties. The extension tools are in `agent-manifest.json` but not in its hash, so adding a server does
not make a paused task incompatible.

## Consequences

- An allowed program is not sandboxed. It starts again without a question when a task needs it.
- Ask mode has no tools, so it uses neither servers nor skills.
- The privacy policy and guides name MCP servers as receivers of data.

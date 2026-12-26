# ADR-0020: Session-only Autopilot with explicit risk acceptance

Status: Accepted — December 2026. Narrows the exception to the approval boundary in ADR-0009,
ADR-0010, and ADR-0012.

## Context

The default product rule is that file changes and terminal commands wait for a person's explicit
approval. The owner asked for a mode where an agent can continue through its own proposed changes
and commands without asking at every step, with the person accepting the risk first. Commands are
not sandboxed and can change files, reach the network, or affect things outside the project, so this
cannot be a silent default.

## Decision

- Autopilot is a session-only switch in the Composer toolbar. It starts off, is not stored in `localStorage`, and turns off when the app closes.
- Turning it on always opens a plain-language risk dialog. The person must tick the acceptance
  checkbox before the enable button becomes available. The text says that Kloster AI Studio and its
  authors are not responsible for data loss, damage, costs, or other consequences, and that the
  person accepts full responsibility.
- While Autopilot is on, the chat run automatically approves and executes pending file operations
  and commands, approves commands without the native system confirmation dialog, and resumes an
  `awaiting_operation_results` run once no blockers remain. Unknown command or file outcomes,
  unacknowledged outcomes, interrupted runs, and a changed run version are never handled
  automatically; they remain for the person.
- Autopilot is tied to the one task it was turned on for. Opening another task never lets it act on
  older proposals there. It acts only while its task is open on the screen.
- A failed, timed-out, stopped, or unknown file or command turns Autopilot off and shows the reason in
  the run card. Turning it on again accepts what went wrong before.
- Autopilot never extends a used-up step or tool limit, because that costs more of the person's money.
  It waits until the person chooses Continue.
- The only backend change is an optional `auto_pilot` flag on `approve_durable_command`; when true
  the native confirmation dialog is skipped. No schema, status, or tool-manifest change is made.

## Consequences

- The person can let a multi-step task finish without clicking every file and command, after an
  explicit per-session risk acceptance.
- The approval boundary is deliberately weaker while Autopilot is on; reviews of the diff and
  command list are no longer a gate. The README, settings, approval text, and run card must say so.
- Closing the app resets the risk acceptance, so a paused run cannot be auto-approved after a restart.
- Commands remain unsandboxed; the safety of anything the model proposes still depends on the model,
  the command policy, and the person watching the run.

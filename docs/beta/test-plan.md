# Closed-beta test plan

Use this checklist with the tester page in the tester's language. The goal is evidence for one
decision: can a person finish real work without losing data or getting blocked?

## Setup

- Tester uses a copy of a project, never the only copy of important work.
- Tester connects a free model through OpenRouter, or their own key with a small provider limit. Never ask
  for the key. Write down the model: a weak free model explains some failures.
- Autopilot stays off, except in B12.
- Record the app version, OS, interface language, and start time.
- Keep the filled [observations.csv](observations.csv) and roster private.

## Scenarios

| ID | Area | What the tester does | What to observe | If it fails |
| --- | --- | --- | --- | --- |
| B1 | Install and first start | Install on Windows, macOS, or Linux; pick a folder; connect a model; open the first task. | Warning screens, missing language, folder picker problems, key never shown again, settings survive restart. | Blocker |
| B2 | Language | Switch between two of the eleven interface languages and reopen the app. | Text fits buttons and dialogs at 100% and 125%; system dialogs use the same language. | Confusing |
| B3 | Ask | In Ask mode ask one question about the project and attach up to four project files. | Answer arrives, project context is relevant, files outside the project are rejected. | Blocker |
| B4 | Edit and approval | In Edit mode ask for a small change, review the diff, reject one proposal, then approve and write another. | File is unchanged before writing; only the intended file changes; conflict or stale base stops the write. | Blocker / data loss |
| B5 | Agent and context | In Agent mode ask it to inspect the project or make a small test change. | Run and steps are visible; provider receives project context; approval is required before every file change or command. | Blocker |
| B6 | Command and verification | Ask the agent to propose a harmless verification command for the project. | Program, arguments, folder, timeout and risk are visible; native system dialog asks again; output and exit code are recorded; a fresh receipt is shown. | Blocker |
| B7 | Completion truth | After B6, change a file or run a command that fails; read the completion label. | Failed, stale, truncated, low-confidence, user-attested, and zero-test evidence is not shown as a green verification pass. | Confusing |
| B8 | Work and resume | Switch to Settings or another task while the agent works; close and reopen the app; resume the run. | Work continues or pauses safely; tasks and messages are still there; a request or unknown command is not silently repeated. | Blocker / data loss |
| B9 | Updates and reports | Check Settings → Updates if a new build exists; open Settings → Help → Report a problem. | Update installs only after a click; report contains only problem names and codes, no text or keys; app sends nothing itself. | Blocker if report leaks data |
| B10 | Real task | Tester does one real task they actually need. | They can finish it or can name the single next step that blocked them. | Blocker if they cannot finish |
| B11 | Free model | Sign in with OpenRouter in the browser, choose a model from the group "Free", and ask a question. | The browser returns to the app; the tester sees which models cost money (0.2.0 selects a paid one at first, later versions the free one); the message about the daily limit is clear. | Blocker |
| B12 | Extensions and Autopilot (only for experienced testers) | Add an MCP server or a skill and use it in Agent mode; turn on Autopilot in a copy of a project. | Each action of the server waits for approval while Autopilot is off; the risk text is read and understood; Autopilot turns off after a failure and for another task. | Blocker |

## Severity

Use the same words as [README](README.md):

| Word | Meaning | When to fix |
| --- | --- | --- |
| data loss | A file, task, or text disappeared or was overwritten | Stop the round; fix immediately |
| blocker | The task cannot be finished | Fix before the next build |
| confusing | Finished, but the tester got lost or asked for help | Fix if three testers hit it |
| minor | A word, colour, or placement | Fix at the end |

## Closing questions

1. How long did it take until the first answer?
2. Where did you get stuck or need help?
3. Which words were unclear?
4. Did you lose anything: text, a task, a file?
5. Will you open the app tomorrow? If not, why not?

## Evidence to keep

- Tester number, OS, language, app version, and duration.
- One row per event in the private observations sheet.
- Copied problem-report text (no keys, no private file contents) and, with permission, a screenshot
  with personal data removed.
- After a fix: the new build version, who re-tested, and whether the same step now passes.

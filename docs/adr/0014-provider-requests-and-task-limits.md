# ADR-0014: Provider requests, unfinished answers, and task limits

Status: Accepted — December 2026. Replaces the request format in ADR-0006 for the official OpenAI
provider, and the step limits in ADR-0008.

## Context

Edit and Agent mode were tested against one OpenAI-compatible endpoint. The official APIs have moved
on, and several of our assumptions fail there:

- Current Anthropic models reject a request that sets `temperature`. We always sent 0.2.
- We asked for 2,048 tokens. Models that think before they answer count the thinking in that number,
  so an answer or a file could stop in the middle. The app showed it as finished.
- Gemini rejects a tool result when the signature it sent with the tool call does not come back.
  Anthropic ties its thinking blocks to the turn in a similar way. We kept neither.
- Current OpenAI models support tools together with reasoning only on the Responses API.
- An Agent run ended as `failed` after six steps. The work was lost, although nothing was wrong.

## Decision

**Requests**

- No sampling settings are sent. Every provider uses its own default.
- One answer may use up to 32,000 tokens, or less when the provider reports a lower limit for the
  model.
- The official OpenAI provider uses `POST /responses` with `store: false`. OpenAI-compatible servers
  keep `/chat/completions`, because most of them offer nothing else.
- Tool turns are streamed for the three official providers. A streamed request may take 30 minutes,
  but it fails after 5 minutes without data.

**Provider records**

- The reasoning items and signatures of a tool turn are stored in `agent_model_requests` and sent
  back only to the same provider and model, in the same run. The app never shows them.
- A database trigger deletes them when the run is completed, failed, or cancelled.
- If the provider rejects a stored record, the request is sent once more without the records.

**How an answer ends**

- `AiEvent.completed` carries `end`: `complete`, `cancelled`, `cut_off`, `refused`, or `invalid`.
  Tool calls are passed on only with `complete`, so half a command or half a file is never staged.
- In Ask mode, a cut-off answer is saved as `truncated`, says so, and offers **Continue the answer**.
  That adds a visible message to the chat.
- In a run, the model is told once that its answer was cut off and that nothing in it was run. The
  second time in a row, the run fails with `answer_cut_off`.

**Task limits**

- Edit gets 10 steps and 40 tool calls, Agent 25 steps and 100 tool calls, both with a context of
  120,000 characters.
- A run that reaches a limit becomes `interrupted`, not `failed`. Tool calls over the limit are
  reported to the model as not run.
- Only the user can raise a limit, by pressing **Continue**. The text next to the button says how
  many more steps and tool calls it allows. The host checks the numbers and stores the new limits together with a
  `limit_extended` event. One run can never use more than 500 steps or 2,000 tool calls.

## Consequences

- A run can cost more than before, because it may go on for longer. The limits and the text next to
  **Continue** keep the number of steps visible. Costs in money are not shown yet.
- Reasoning records make the local database larger while a run is open. They can hold parts of the
  project, like the rest of the database, which is not encrypted.
- Runs that failed at the old limit stay failed.
- The request formats are tested against a local server with the documented events. Runs with real
  OpenAI, Anthropic, and Gemini keys are still open.

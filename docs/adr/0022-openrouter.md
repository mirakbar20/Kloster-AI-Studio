# ADR-0022: OpenRouter as a provider

Status: Accepted — December 2026. Builds on ADR-0006 and ADR-0014.

## Context

The owner asked for OpenRouter: one key and one bill for models of many companies, some of them free. It worked
only by hand as an "own server", where any key passed the check and names, limits, and reasoning were lost.

## Decision

- `openrouter` is a provider of its own with a fixed address and a required key in the OS vault.
- **Key check.** OpenRouter shows its list of models to everyone, so the app asks `GET /key` first and loads the
  list only when the key is accepted.
- **Models.** The list keeps the reported names, context sizes, and answer limits. Models that do not write text
  and `:batch` variants, which answer within a day, are left out. A list of more than 60 models is shown by
  company, with the free ones first.
- **First choice.** The app suggests `openrouter/free`, which passes each request to a free model. A new account has
  no money, so a paid model would refuse the first question. Without that entry the person chooses. (Until 0.2.0
  the newest Claude Sonnet was suggested.)
- **Requests.** Chat Completions. Chat is streamed; answers with tools come in one piece, like those of custom
  servers, so that `reasoning_details` arrive complete. They go back unchanged with the original call ids and are
  dropped once if the service refuses them, as for the other providers.
- **Errors.** OpenRouter can report a failure inside an answer with status 200; its code is read like an HTTP
  status. "No endpoints found that support tool use" switches to the JSON format.
- The app sends no `HTTP-Referer` or title header. They are optional and would make the use of the app public in
  OpenRouter's rankings.

## Consequences

- Code goes to OpenRouter and to the company behind the model. The guides on the website say so.
- An answer with tools shows no text until it is complete.
- Verified against a local server. On 27 December 2026 the owner signed in with a real account on Windows and got an
  answer.

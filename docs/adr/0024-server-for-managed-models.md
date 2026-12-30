# ADR-0024: A server for managed models

Status: Accepted — December 2026. Ends the deferral of the backend in ADR-0003.

## Context

People without a key of their own cannot try the app. A server can give them models through one OpenRouter
account, with free credits for cheap models and paid credits for all of them. Then we pay for every request, so
the cost has to be limited before a request leaves, not counted afterwards.

## Decision

- **`apps/server`** is FastAPI with PostgreSQL. The desktop app stays complete without it: own keys and Ollama
  do not go through the server and are not limited.
- **Our OpenRouter key stays on the server.** People get a session token, never a key.
- **Hold, then charge.** Before a request leaves, its highest price is held from the credits of the person, and
  the length of the answer is cut to what they can pay. OpenRouter reports the exact cost at the end; that is
  charged and the rest is freed. If a person leaves early, the cost is looked up by the id of the answer.
- **Three levels of limits:** credits of each person, a monthly limit for everything paid with free credits, and
  a monthly limit for all requests. One row in the database is the lock for the shared limits. The owner can
  stop everything with one button.
- **The whole catalogue** of text models with tools is offered. Free credits work for models whose usual task
  costs up to $0.03. Batch and free copies, and models with a price for each request, are left out.
- Only known fields are passed on. Tools that OpenRouter runs itself, pictures, and plugins are refused, because
  their price is not covered by the held credits. `max_price` keeps dearer companies out.
- **Privacy:** texts are never stored or logged; only the model, tokens, cost, and time are. Requests go only to
  companies that do not collect data (`data_collection: deny`). OpenRouter gets a hash instead of the person.
- **Sign-in** is a six-digit code from an email. Codes and tokens are stored as hashes. Only the first account of
  a mailbox gets free credits.

## In the app

- **Kloster is one more provider.** Its address is fixed when the app is built (`KLOSTER_SERVER`, HTTPS, or a
  local address; a development build also reads it when it starts). A build without an address does not show
  Kloster at all, so nothing leads nowhere until the server is online.
- **The token is handled like a key.** Rust changes the code from the email into the token, saves it in the OS
  vault, and never gives it to React. Disconnecting deletes it and ends the session on the server.
- **A person deletes the account in the app,** after typing the email. The server removes the email, the sessions, and
  the customer number, but keeps the row with costs and payments: the limits of the month and the books would be wrong
  without them. It refuses while a plan still takes money, and for a blocked account. A keyed hash of the mailbox stays
  for 30 days, so that deleting does not bring new free credits.
- **A rate before a task, not a price.** The model list and the task field show how a usual task compares with one that
  costs $0.37, such as `0.25x` or `5x`, rounded up. The task field also shows what is left for the chosen model. The
  base is fixed in the app, so a rate changes only with the price or with the level of reasoning. The list is kept for an hour at most.
- **The level of reasoning is the person's choice.** A menu next to the model offers the levels that the catalogue names
  for it, and nothing for other models. The server adds the cost of a usual task at each level: the input stays the same,
  only the output grows or shrinks by an estimate compared with the usual level. What is charged is still the real cost.
  Nothing is sent for the usual level, so the model decides itself. A task keeps the level it was started with. The
  same menu, without rates, works for an own OpenRouter key; the other services do not name their levels.
- **The account has a place of its own** in the settings and at the bottom of the sidebar: email, plan, balance, buying,
  spending of the month, signing out, and deleting. ADR-0026 describes the same account on the website.
- **Everything on the account is in credits;** dollars are only the price that is paid. One credit is $0.001 of model
  use, so a pack holds 10,000 and the Start plan 3,000 a month. Credits are only a way to show the balance: the
  server counts in micro-dollars. They cannot be paid out, passed on, or sold, and the rate stays the same for
  what is already sold.
  A pack has no end date and is used after the credits of a plan.
- Refusals of the server have names; the app turns them into its own texts in every language. A refusal of
  OpenRouter against our account is shown as "not working right now", never as a problem of the person.

## Consequences

- The terms of OpenRouter forbid reselling access to its API. The server is part of our own product, but a
  written confirmation is needed before paid plans are sold.
- Payments are described in ADR-0025.
- The planned host for models is Render in Frankfurt, described in `render.yaml` and `apps/server/DEPLOY.md`
  (accounts alone start elsewhere: [ADR-0034](0034-accounts-on-a-host-that-sleeps.md)). It runs the container and a database that can go back to any moment of the last three days, so there is little to look after.
- Before launch: hosting with HTTPS and backups, a mail service, and a new privacy policy, because the
  website says today that there is no Kloster server.
- Somebody with many mailboxes can collect free credits many times. The shared monthly limit bounds the loss.
- The count of input tokens before a request is an estimate. A request that costs more than was held is charged
  from other paid credits; what is still missing is shown to the owner.
- The shared limits add up the requests of the month each time. With many thousands of requests an hour they
  will need a running total.

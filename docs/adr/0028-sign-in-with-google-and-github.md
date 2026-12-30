# ADR-0028: Signing in with Google and GitHub

Status: Accepted, not online — December 2026. Extends ADR-0024 and ADR-0026. ADR-0033 changes what is asked for and kept,
and adds connecting and disconnecting.

## Context

People had one way into a Kloster account: a code from an email. Many expect a button of Google or GitHub. The page of the
account may not load foreign scripts, and the app may not show a token to React.

## Decision

- **Our server does it all.** The browser opens `/v1/sign-in/with/google` or `/github` on our server, goes on to the company,
  and comes back to our server. The website and the app never see a secret or a token of Google or GitHub, and no script
  of theirs loads.
- **Only the browser that started can finish.** What was started is kept in a signed cookie for 10 minutes: `HttpOnly`,
  `SameSite=Lax`, only for this path. The company gets `state` and PKCE, Google also `nonce`.
- **The website gets its usual cookie** (ADR-0026). The part for the website still answers only its own `Origin`.
- **The app waits on `127.0.0.1`,** as for OpenRouter. The browser brings it a code that works once within five minutes and only
  with a secret that never left the app. The Rust host changes it into a token and puts the token into the vault.
- **We ask only for the email.** We keep the number of the person at the company, because an email can change there. We
  keep no name, picture, or token.
- **Only a confirmed email counts.** It leads to the account that has this email, or to a new one. So all ways lead to one
  account, with one gift of free credits. Later the number leads there, even when the email at the company changes.
- **One Google and one GitHub person for each account.** When another person of the same company comes with the same confirmed
  email, that person takes the place of the first one: a mailbox can get a new owner.
- **The buttons appear by themselves** when the server has the keys of a company. A code from an email always works.
- The owner's page still opens only with a code from an email.

## Consequences

- Whoever controls the mailbox, the Google account, or the GitHub account of a person can open the Kloster account. The terms
  say so.
- Somebody who once confirmed an email at Google or GitHub and lost that mailbox can still reach the account of that email.
  This is the usual trade of joining accounts by a confirmed email.
- A person cannot take a company off the account yet, only delete the account. This belongs in the settings later.
- The owner has to make an app at both companies and keep two secrets. The steps are in
  [DEPLOY.md](../../apps/server/DEPLOY.md).

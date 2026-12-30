# ADR-0032: Accounts before models

Status: Accepted, not online — December 2026. Extends ADR-0024, ADR-0026, and ADR-0028.

## Context

The server, the app, and the website treated an account and our own models as one thing. So nobody could make an account
before the agreement with the supplier of models, and a server needed a key for models and a mail service to start.

## Decision

- **The key for models decides what the server is.** Without `OPENROUTER_API_KEY` it has only accounts: signing in, devices, and
  deletion. The addresses for models, plans, use, and payments do not exist then, and the owner's page shows only people.
  Keys for payments without a key for models are refused at the start.
- **Codes by email are optional.** They need `SMTP_HOST`. A public server needs at least one way to sign in, and with
  models it still needs mail. `/v1/sign-in/ways` says whether codes work, and the forms show only what works.
- **The owner without a mail service** gets the code for `/owner` in the log of the server. Only people with access to the
  hosting account can read it. Nobody else can ask for a code then.
- **The app has two switches when it is built:** `KLOSTER_SERVER` gives it the account, `KLOSTER_MODELS=1` adds Kloster to the
  services with models. The app asks nobody to find this out. Without the second one, Kloster is in the sidebar and in
  **Settings → Account**, but not in any list of models.
- **The website follows its settings:** `accountServer` alone gives the account page and its own parts of the privacy policy and
  the terms, `managedModels` adds everything about models and money.
- **The account answers `models`.** The page of the account shows credits, plans, and use only when it is true.
- **The gift of free credits starts with the first look at the account on a server with models,** not at signing up. So people
  who came early get it when the models open. A deleted mailbox is remembered only if it got free credits.

## Consequences

- Nothing in the app needs the account yet. The app and the policy say so.
- Opening models later needs a key and mail on the server, a new version of the app, and a change of the website with new
  dates of the policy and the terms.
- An app that was built with `KLOSTER_MODELS=1` against a server without models can sign in but finds no models. Do not build it
  before the server has them.

# Kloster server

Gives people models without a key of their own: sign-in, credits, limits, and the owner's page. The decisions are
in [ADR-0024](../../docs/adr/0024-server-for-managed-models.md). It is **not deployed**. Payments
([ADR-0025](../../docs/adr/0025-payments-through-dodo.md)) work only in a test mode so far. The desktop app uses it only when it is built with its address in `KLOSTER_SERVER`.

## Try it without spending anything

```powershell
uv sync
uv run python tests/demo.py
```

This starts a real server and a real PostgreSQL with a fake OpenRouter and invented people. It prints the address of
the owner's page and the codes to sign in. `PORT` sets a fixed port. The buttons of Google and GitHub do not ask
anything here: they sign in as an invented person. `--accounts` starts it without models and payments.

With the app, from the root of the repository in a second window:

```powershell
$env:KLOSTER_SERVER = "http://localhost:8787"; $env:KLOSTER_MODELS = "1"; pnpm tauri dev
```

Without `KLOSTER_MODELS` the app has only the account.

The Rust host has a test against this server: ask for a code for `rust@example.com` at `/v1/sign-in/code`, set
`KLOSTER_TEST_SERVER` and `KLOSTER_TEST_CODE`, and run `cargo test kloster_server -- --ignored`.

With the account page of the website: in `apps/site/site.config.json`, set `accountServer` to `http://localhost:8787`
and, for models, `managedModels` to `true` without committing it, set `$env:PORT = "8787"` for the demo, and run
`pnpm --filter @kloster/site build` and `pnpm --filter @kloster/site preview`. Open `http://localhost:4321/account/`.
Use `localhost` for both: with `127.0.0.1` the browser does not send the cookie.

## Try buying with test cards

1. In the dashboard of Dodo Payments, turn on **Test Mode**, open **Developer → API Keys**, and make a key.
2. Copy `.env.example` to `.env` and set `DODO_API_KEY`. Git ignores this file.
3. `uv run --env-file .env python -m kloster_server.products` creates the plans and the pack. Put the lines it
   prints into `.env`.
4. `uv run --env-file .env python tests/demo.py` starts the demo with this shop. Models are still fake.

The card `4242 4242 4242 4242`, `06/32`, `123` pays and `4000 0000 0000 0002` is declined. No notification
reaches this computer, so the server asks about each open page itself: every 10 seconds in the first hour, then twice
an hour for two days. Renewals and refunds need notifications, and so a public address.

## Checks

```powershell
uv run pytest
uv run ruff check .
uv run ruff format --check .
uv run mypy
```

The tests bring their own PostgreSQL. `TEST_DATABASE_URL` uses another one; **its tables are emptied**.

## Run

Set the variables from `.env.example`, then:

```powershell
uv run --env-file .env python -m kloster_server
```

Without `KLOSTER_PUBLIC=1` it listens only on this computer, and without `SMTP_HOST` it writes sign-in codes to its
window. Without `OPENROUTER_API_KEY` it has only accounts ([ADR-0032](../../docs/adr/0032-accounts-before-models.md)).
The limit of codes counts addresses of visitors. Behind a proxy, set `KLOSTER_ADDRESS_HEADER` to a header that
the proxy always overwrites; never to one that a visitor can write.

Google and GitHub are optional ([ADR-0028](../../docs/adr/0028-sign-in-with-google-and-github.md)). Each needs its
own pair of `…_CLIENT_ID` and `…_CLIENT_SECRET`, and both need `KLOSTER_ADDRESS`. Codes by email need `SMTP_HOST` on a
public server. The forms show only the ways that work.

How to put it online, first with Vercel and Neon, later with Render: [DEPLOY.md](DEPLOY.md).

## Addresses

| Address                                                | What it does                                                                                                        |
| ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------- |
| `POST /v1/sign-in/code`, `/v1/sign-in`, `/v1/sign-out` | Sign in with a code from an email                                                                                   |
| `GET /v1/sign-in/ways`                                 | Which of Google and GitHub are set up, and whether codes by email work                                              |
| `GET /v1/sign-in/with/{google or github}`              | Opened in a browser: goes to the provider and comes back to the website or the app                                  |
| `POST /v1/sign-in/app`                                 | The app changes the code from the browser into its token                                                            |
| `GET /v1/account`                                      | Plan, credits, and spending of this month                                                                           |
| `GET /v1/plans`, `/v1/models`                          | Plans; models with prices, the cost of a usual task, also at each level of reasoning, and whether free credits work |
| `POST /v1/chat/completions`                            | An answer of a model, also streamed, in the format of OpenRouter                                                    |
| `GET /v1/profile`                                      | Name and picture, for the app                                                                                       |
| `DELETE /v1/account`                                   | Deletes the account; costs and payments stay without a name                                                         |
| `POST /v1/checkout`, `/v1/portal`                      | A page of Dodo Payments to buy on, or to end a plan and find receipts                                               |
| `POST /v1/payments/dodo`                               | Notifications of Dodo Payments, checked by their signature                                                          |
| `/v1/web/…`                                            | The same for the account page of the website, with a cookie; only with `KLOSTER_SITE`                               |
| `GET /v1/web/usage`, `/requests`, `/money`             | Use by day and model, the requests without texts, payments and credits                                              |
| `GET`, `DELETE /v1/web/devices`                        | Where the person is signed in, and signing out there                                                                |
| `/v1/web/profile`, `/v1/web/profile/picture`           | Name, picture, sign-up date, and connected ways; changing the name, removing the picture                            |
| `POST`, `DELETE /v1/web/ways/{google or github}`       | Connects it to the account of this browser, or takes it off                                                         |
| `GET /v1/web/data`                                     | A copy of what is kept about the person                                                                             |
| `POST /v1/web/settings`                                | The limit for a month, and whether to write when credits run out                                                    |
| `/owner`                                               | Costs, limits, people, and the stop button                                                                          |

Money is in micro-dollars: 1,000,000 is one dollar. A refusal is `{"error": {"code", "name", "message"}}`.

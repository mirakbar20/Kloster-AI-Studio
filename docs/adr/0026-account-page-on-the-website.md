# ADR-0026: An account page on the website

Status: Accepted, not online — December 2026. Extends ADR-0024 and ADR-0025.

## Context

People could see their plan and buy only in the app. Somebody who has not installed it yet, or sits at another
computer, needs the same account in a browser. Until now the website had no accounts, forms, or cookies.

## Decision

- **The website stays static.** `/account/` is a page like the others; a script loads the account from our server.
  The page exists only when `managedModels` is `true` and `accountServer` is set, so nothing leads nowhere today.
- **The server has a separate part for it, `/v1/web`.** It is there only with `KLOSTER_SITE`, and answers only requests
  whose `Origin` is exactly that address. The part for the app and the owner's page stay closed to websites.
- **The session is a cookie that scripts cannot read:** `HttpOnly`, `SameSite=Strict`, `Secure` on a public server, only
  for `/v1/web`, for 30 days. It is another kind of session than that of the app: neither works in place of the other.
  The website and the server must share a domain, such as `www.example.com` and `api.example.com`.
- **No asking for consent.** The cookie is set only when somebody signs in, and only to keep them signed in.
- **No ads and no foreign scripts on this page.** Its own content policy allows scripts of the website and connections to
  the server only. Search engines do not list it.
- **Payment pages are opened only on `dodopayments.com`,** as in the app. Dodo Payments leads back to `/account/`. The page
  removes the email and payment number from the address, and shows the balance of the server, never a result it was told.
- **Plans, balance, and spending are in credits,** as in the app (ADR-0024). Dollars are only the price that is paid.
- **Five parts in one page:** overview, usage, plan and credits, payments, and settings. The part stands in the address
  (`/account/#usage`), so links and the back button work, and the website stays static.
- **Usage is counted by the days of the person,** for 7, 30, or 90 days, by model. The table is saved as a file by the
  browser itself. The list of requests has no numbers from our database: they would show how many requests everybody
  makes. It has no texts either, because we do not store them.
- **Payments and credits show no numbers of Dodo Payments.** Receipts are on its page.
- **Devices** are the sessions of the app and the website. A session keeps the kind, the system, and the browser as words
  from our own list, never what the browser sent, and no IP address. The day of the last use is written once a day. A
  session has a random name for the page, which opens nothing.
- **A limit of one's own** is for paid credits in a calendar month (UTC). Free credits go on working. A request holds no
  more than the limit leaves, so an answer gets shorter instead of passing it. Only when the count of tokens before a
  request was too low can the real price go slightly over.
- **An email when credits run out:** when less than a tenth is left of the newest paid credits, or of the limit. It is
  written down in the same transaction as the charge and sent within about a minute, once for each purchase or limit, and
  not at all when it is no longer true. People can turn it off. The language is that of the last sign-in or saving.
- Sign-in is the same code by email. Google and GitHub came later (ADR-0028).

## Later

Buying again automatically, and teams.

## Consequences

- A mistake in a script of the website could act for a signed-in person, so nothing foreign may be added to this page.
- The policy and the terms speak of the page and the cookie only when `managedModels` is `true`.

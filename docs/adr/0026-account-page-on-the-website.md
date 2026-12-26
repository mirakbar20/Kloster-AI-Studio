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
- Sign-in is the same code by email. Google and GitHub can be added later.

## Consequences

- A mistake in a script of the website could act for a signed-in person, so nothing foreign may be added to this page.
- The policy and the terms speak of the page and the cookie only when `managedModels` is `true`.

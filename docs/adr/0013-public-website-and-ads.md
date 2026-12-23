# ADR-0013: Public website with ads, separate from the desktop app

Status: Accepted — December 2026. [ADR-0017](0017-website-languages-and-downloads.md) adds Russian and
Uzbek, limits ads to the English and Russian guides, and lets the site launch without ads.

## Context

The project needs a public page that explains the app, and the owner wants to apply for Google
AdSense. AdSense accepts sites with original content, a clear privacy policy, and working
navigation. It does not allow its ad code in desktop software, it does not support Uzbek as a site
language, and it does not allow ads on pages without content or close to download buttons.

## Decision

- `apps/site` is a static website in English. React renders every page to HTML at build time, and the
  browser gets one small script for the example on the start page. There is no server code, no
  account, no form, no analytics, and no cookie of our own.
- The desktop app stays free of ads, tracking, and network calls to Kloster. The website never shares
  code with it except the color tokens in `apps/desktop/src/styles/tokens.css` and the Tailwind theme.
- The ad script is loaded only on guide articles, and only when `site.config.json` has a publisher
  ID. Every page carries the account meta tag, so Google can confirm the owner.
- Values that only the owner knows (domain, name, email, hosting company, publisher ID) live in
  `site.config.json`. Until all are set, every page asks search engines not to index it, and
  `pnpm --filter @kloster/site launch` fails. This prevents a public privacy policy without a
  responsible person or a contact address.
- Consent in the EEA, the United Kingdom, and Switzerland comes from Google's own certified message
  in the AdSense account. We do not build a consent banner, because one that is not certified does
  not meet Google's rules.
- The site states what is not finished: no public installer, no sandbox, no database encryption, and
  no test on macOS.

## Consequences

- Statements about the app exist in two places. A change to modes, limits, storage, or network
  behavior must also update the guides and the privacy policy in `apps/site`.
- The strict script policy of the desktop app cannot be used on pages with AdSense. The site sets the
  headers that do not conflict with it and has no login or user data to protect.
- Google decides about the application. Meeting the documented rules does not guarantee approval.

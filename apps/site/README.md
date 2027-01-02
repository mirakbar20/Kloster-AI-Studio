# Kloster website

The public pages for Kloster AI Studio in English, Russian, Uzbek, Spanish, Turkish, and
Simplified Chinese: a start page, downloads, guides, and the pages that Google AdSense asks for. It is a static site, so any host for static files can serve
it. The reasons behind it are in [ADR-0013](../../docs/adr/0013-public-website-and-ads.md),
[ADR-0017](../../docs/adr/0017-website-languages-and-downloads.md), and
[ADR-0029](../../docs/adr/0029-website-in-six-languages.md), and its look in [DESIGN.md](DESIGN.md).

```bash
pnpm dev:site                            # http://localhost:4321
pnpm --filter @kloster/site test         # checks of the generated pages
pnpm --filter @kloster/site test:e2e     # browser and accessibility checks in Edge
pnpm --filter @kloster/site build        # writes apps/site/dist
pnpm --filter @kloster/site launch       # the same, but fails while a value is missing
```

## Before the site goes public

Fill in `site.config.json`. The build lists what is missing. Until then, every page tells search
engines not to index it.

| Value                | What to enter                                                              |
| -------------------- | -------------------------------------------------------------------------- |
| `url`                | Your own domain, such as `https://example.com`, without a slash at the end |
| `operatorName`       | The person or company that runs the site. It is shown publicly             |
| `contactEmail`       | A mailbox that somebody reads. It is shown publicly                        |
| `hosting`            | `{ "name": "…", "privacyUrl": "https://…" }` of the hosting company        |
| `adsenseSlots`       | The numbers of your two ad units, or `null` for a place without an ad      |
| `installers`         | Systems with a published release: `["windows", "macos", "linux"]`          |
| `signed`             | Systems whose installer is signed. The page explains the warning of others |
| `showPlans`          | `true` shows prices and the refund policy before the sale. See below       |
| `accountServer`      | The address of the server, such as `https://api.example.com`, or `null`    |
| `managedModels`      | `true` once that server gives models and sells credits                     |
| `adsensePublisherId` | The ID from your AdSense account, or `null` for a site without ads         |

The privacy policy, the terms, and the download page follow these values. Without a publisher ID, for
example, they do not speak of ads.

Then read the privacy policy, the terms, and all guides yourself, in all eleven languages. They promise things in your name,
for example an answer to a data request within one month and the deletion of messages after twelve
months. If a promise is not right for you, change the text. When you change the policy or the terms,
also change `privacyUpdated` or `termsUpdated`. This text is not legal advice.

### Before `showPlans` becomes `true`

Dodo Payments checks the site before it allows live payments. It looks for what is sold, the prices, the terms, the
privacy policy, the refund and cancellation policy, and a contact. `showPlans` adds `/pricing/` and `/refunds/` and
the parts of the terms about plans. All of them say that nothing is on sale yet. The privacy policy does not change,
because there is still no server.

1. Read the prices, the refund policy, and the terms in all eleven languages, and show them to a lawyer.
2. Set `termsUpdated` to the new date.
3. Read the [acceptance policy](https://docs.dodopayments.com/miscellaneous/merchant-acceptance) of Dodo Payments
   again. In December 2026 it turned away products that cannot be used right after the payment, and the resale of AI
   models without permission. A failed review can be appealed once. So ask them first, or wait for the server.

The prices are in `src/plans.ts`. A test compares them with the server.

### Before `accountServer` is set

It turns on the account page, which needs a server on the same domain
([ADR-0026](../../docs/adr/0026-account-page-on-the-website.md)). With `managedModels` still `false`, the page, the privacy
policy, the terms, and the guide `what-leaves-your-computer` speak only of accounts
([ADR-0032](../../docs/adr/0032-accounts-before-models.md)).

1. Put the server online: [its guide](../server/DEPLOY.md).
2. Read the part "Kloster account" in the policy and the terms, and compare it with what the server really does and with
   the current terms of Vercel, Neon, Google, GitHub, and, if codes by email are on, Resend.
3. Set `accountServer`, and set `privacyUpdated` and `termsUpdated` to the new date.

### Before `managedModels` becomes `true`

The privacy policy and the terms already hold the parts about the Kloster server, plans, and refunds, in all three
languages. They are drafts: nobody sees them while the value is `false`. Before you turn them on:

1. Show them to a lawyer. The owner decides on the 14 days for refunds, the notice of 30 days before closing, the
   ages of 16 and 18, and the month for deleting an account by hand.
2. Compare them with what the server really does and with the current terms of Render, OpenRouter, Resend, and Dodo
   Payments.
3. Change the pages that say that there is no account, no price, or no server in between: the start page
   (`src/text/home.ts`), the download page, and the guides `what-leaves-your-computer`, `connect-an-ai-provider`,
   and `ask-edit-or-agent`.
4. Set `privacyUpdated` and `termsUpdated` to the new date.

## Hosting

- Build command: `pnpm --filter @kloster/site launch`
- Output folder: `apps/site/dist`
- Node.js 24

The site needs its own domain, because AdSense looks for `ads.txt` at the root of the domain. Check
that the host's plan allows commercial use, since ads count as commercial use on some free plans.
`public/_headers` works on Cloudflare Pages and Netlify. Other hosts need the same headers in their
own settings.

The site is on Vercel at https://www.kloster-ai.com. A push to `main` publishes it. The project there
has `apps/site` as its root directory. `vercel.json` holds the build command, the output folder, and the
same headers as `public/_headers`.

## AdSense, step by step

1. Create an AdSense account and copy the publisher ID into `site.config.json`.
2. Publish the site and open `/privacy/`, `/contact/`, and `/ads.txt` on your domain.
3. In AdSense, add the site and confirm it with the meta tag or `ads.txt`. Both are already there.
4. Under **Privacy & messaging**, publish the message for European regulations and the one for US
   states. Without the European message, visitors there do not see personalized ads.
5. Ask for the review. It usually takes a few days and can take several weeks.
6. After approval, make two **Display ads** under **Ads > By ad unit**, square or responsive. Copy the
   ten digits after `data-ad-slot` into `adsenseSlots`: `middle` is between two sections of a guide and
   `end` is below its text. Leave Auto ads off, or Google adds more ads in places of its own choice.
7. The ad code is only on the guide articles in English and Russian, so no other page can show an ad.
   AdSense does not support Uzbek, and the privacy policy names only these two languages. Do not click on your own ads.

The desktop app must stay without AdSense code. Google does not allow it in desktop software.

## Keep it true

Long texts are in `src/content/<language>`, short ones in `src/text`. The pictures of the app are in
`public/images/<language>`. `apps/desktop/e2e/site-pictures.spec.ts` takes the pictures
again after the app changes; its first lines say how.

The page "What's new" shows the notes from `docs/releases/notes`. `src/versions.ts` holds the day of each release, and a
version without a day is not shown. The names of the services in the models section come from the desktop app.

The guides describe version 0.2.5. When the app changes, update the text in all eleven languages and the
date in `src/guides.ts`. `src/site.test.ts` checks that the languages have the same headings, commands,
and links, that the download buttons match the files of a release, the required statements in the
privacy policy, and that ads stay on guide pages.

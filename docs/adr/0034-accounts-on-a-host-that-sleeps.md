# ADR-0034: Accounts on a host that sleeps

Status: accepted, not online. Changes the host of [ADR-0024](0024-server-for-managed-models.md) for the stage of
[ADR-0032](0032-accounts-before-models.md).

## Context

The first stage has only accounts and earns nothing, so the owner does not want to pay for a server that always runs. The
website is on Vercel already. On 30 December 2026 its free plan ran FastAPI, and Neon had a free database without an end date.
The free database of Render was deleted after 30 days.

## Decision

- **Stage 1 runs on Vercel with a database at Neon, both in Frankfurt.** `apps/server` is a second project next to the website.
  `index.py` starts `vercel.py`, and `vercel.json` holds the settings.
- **It refuses to start with a key for models.** Answers that stream for minutes, their bookkeeping, and the search for payments
  need a server that never sleeps. Stage 2 goes to Render with `render.yaml`, and the database moves there.
- **Nothing runs in the background there.** Old records go when a server starts and once a day, when Vercel calls `/v1/tidy` with
  `CRON_SECRET`. Vercel may be up to an hour late, so records of codes are removed from the age of 12 hours. The policy says two
  days.
- **Connections come from the pool of Neon.** It gives another connection to each transaction, so nothing is prepared on one.
  The server already keeps its locks inside transactions. Each small server holds at most four connections.
- **The address of a visitor is read from `X-Vercel-Forwarded-For`,** which Vercel writes itself.
- **Only `main` is put online.** The secrets are set for production only, so another branch could not reach the database.

## Consequences

- The first visitor after a pause waits a moment longer.
- A change on `main` puts a new version of the server online by itself. `main` takes only commits with green checks. A new
  migration has to work with the old version for a moment.
- The free plan of Vercel is for personal and non-commercial use. Ads, plans, or payments need a paid plan or another host.
- The terms of that plan let Vercel train models on content of the customer unless this is turned off in the settings of the
  team. The owner turns it off before anybody signs in.
- Neon's free plan can go back only 6 hours. The owner has to make other copies by hand.
- The policy names Vercel and Neon in the part for accounts only, and Render in the part for models. If the host changes, change it
  first.

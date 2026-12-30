# Putting the server online

The server is **not online yet**. These files only prepare it. Nothing is created or paid for until the owner does the steps
below.

There are two stages ([ADR-0032](../../docs/adr/0032-accounts-before-models.md)). **Accounts** come first: signing in with Google
and GitHub, devices, and deletion. They run for free on Vercel with a database at Neon
([ADR-0034](../../docs/adr/0034-accounts-on-a-host-that-sleeps.md)). **Models** and payments come later and need a server that
never sleeps: [`Dockerfile`](Dockerfile) and [`render.yaml`](../../render.yaml) prepare it for Render.

## Who can hold the accounts

Read the current terms of each company before signing up. On 30 December 2026, Vercel and Render did not allow people under 16,
Render asked for somebody who can make a binding contract, and Resend was for adults only. Where the owner cannot agree to such
terms, a parent, a guardian, or another adult has to hold the account and pay. Always give the true age.

## Stage 1: accounts

Needed first: the website is online with its privacy policy, because Google shows links to it, and `apps/server/index.py` is on
`main`, because Vercel reads it from there. Make the apps with the accounts of the project, not with personal ones, and type the
secrets only into Vercel.

1. **Google.** In the [Google Cloud console](https://console.cloud.google.com), make a project and open **Google Auth
   Platform**. Audience: **External**. Branding: the name, `https://www.kloster-ai.com`, the addresses of the privacy
   policy and the terms, and the domain `kloster-ai.com`. Data access: only `openid`,
   `.../auth/userinfo.email`, and `.../auth/userinfo.profile`.
   Then **Clients → Create client → Web application** with this redirect address:
   `https://api.kloster-ai.com/v1/sign-in/with/google/callback`. The secret is shown once. At the end, publish the app under
   **Audience**.
2. **GitHub.** In **Settings → Developer settings → OAuth Apps → New OAuth App**, set the home page
   `https://www.kloster-ai.com` and the callback `https://api.kloster-ai.com/v1/sign-in/with/github/callback`. Then
   make a client secret.
3. **Neon.** Make a project on the free plan in **AWS Europe (Frankfurt)**. Copy the connection string with **connection pooling**
   on: its host has `-pooler` in it.
4. **Vercel, training.** In the settings of the team, turn off the use of data for training models. On the free plan it is on
   ([terms, section 3](https://vercel.com/legal/terms)).
5. **Vercel, project.** Import this repository a second time, with **Root Directory** `apps/server`. Before the first deployment
   add these values, only for **Production**, each marked as sensitive:

   | Name                                       | What to type                                              |
   | ------------------------------------------ | --------------------------------------------------------- |
   | `DATABASE_URL`                             | From step 3                                               |
   | `KLOSTER_SECRET`, `CRON_SECRET`            | Two different random texts, see below                     |
   | `KLOSTER_OWNERS`                           | The email of the owner; several are split by commas       |
   | `KLOSTER_ADDRESS`                          | `https://api.kloster-ai.com`                              |
   | `KLOSTER_SITE`                             | `https://www.kloster-ai.com`                              |
   | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | From step 1                                               |
   | `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` | From step 2                                               |

   This puts a random text into the clipboard without showing it. Run it once for each of the two:

   ```powershell
   $b = [byte[]]::new(48); [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b); [Convert]::ToBase64String($b) | Set-Clipboard
   ```

6. **Address.** In the settings of the new project add the domain `api.kloster-ai.com`.
7. Open `https://api.kloster-ai.com/health`. It answers `{"ok":true}`. Then open `/owner` and ask for a code. Without a mail
   service, the code is in **Logs** of the project in Vercel, for one hour. Give nobody access to that account.
8. **Website.** Set `accountServer` to `https://api.kloster-ai.com`, and leave `managedModels` at `false`.
   [Its README](../site/README.md) says what to check. An address such as `….vercel.app` does not work here:
   the cookie needs the same domain as the website. Try each button, also with an email that has an account already.
9. **App.** Build the next version with `KLOSTER_SERVER=https://api.kloster-ai.com` and without `KLOSTER_MODELS`. The workflow
   for installers does not set it yet. Do this last, or people get a button that leads nowhere.

Do not change `KLOSTER_SECRET` later: codes that were sent stop working, and OpenRouter sees everybody as a new person.

### Codes by email

Optional in this stage. Make an account at [Resend](https://resend.com), add the domain, and put the DNS records it shows into
Vercel. Use a subdomain such as `mail.kloster-ai.com`, so that the forwarding of `hello@kloster-ai.com` stays as it is. Make
an API key. In Vercel, add these values and deploy again; the field for the email then appears by itself:

| Name            | What to type                         |
| --------------- | ------------------------------------ |
| `SMTP_HOST`     | `smtp.resend.com`                    |
| `SMTP_PORT`     | `465`                                |
| `SMTP_USER`     | `resend`                             |
| `SMTP_PASSWORD` | The API key of Resend                |
| `MAIL_FROM`     | `Kloster <code@mail.kloster-ai.com>` |

## Stage 2: models

Needed first:

- The server on Render: **New → Blueprint** with this repository and `main`. Check the price before you agree. Use the same
  `KLOSTER_SECRET` as before, stop the project in Vercel, move the database with `pg_dump`, and change the record of
  `api.kloster-ai.com`. Change the policy first: it names other companies then.
- A written agreement with OpenRouter ([ADR-0024](../../docs/adr/0024-server-for-managed-models.md)).
- The privacy policy and the terms with the parts about models. The drafts are in the website behind
  `managedModels`; [its README](../site/README.md) says what to check before they are shown.
- In the privacy settings of OpenRouter, the storing of prompts and answers is off. The policy relies on it.
- Codes by email, as above. A public server with models does not start without them.

Then make a separate key with a monthly limit at OpenRouter, and add it in Render as `OPENROUTER_API_KEY`. Look at the limits
on `/owner`. Then set `managedModels` in the website, and build the app with `KLOSTER_MODELS=1` too.

## Payments

Add them after the models work. In Dodo Payments, make a notification address
`https://api.kloster-ai.com/v1/payments/dodo`. Then add the `DODO_…` values from [`.env.example`](.env.example) to the
service. A public server with `DODO_API_KEY` does not start without `DODO_WEBHOOK_SECRET`.

## Check on the first day

- **The limit of codes sees visitors, not the proxy.** Ask for a code on `/owner` from two networks and look at
  `SELECT address FROM login_codes`. The addresses must be different and public. On Vercel they come from
  `X-Vercel-Forwarded-For`. On Render it is `CF-Connecting-IP`, which Render does not describe, and
  `FORWARDED_ALLOW_IPS=*` must never be set.
- **The server is in Frankfurt.** The answer of `/health` has the header `X-Vercel-Id` with `fra1` in it.
- **Old records go.** On the next day, **Cron Jobs** in Vercel shows a call of `/v1/tidy` with the answer 204.
- **A backup can be restored.** Neon's free plan goes back 6 hours. Make a copy with `pg_dump` before each change of the
  database, keep it safe, and delete it soon: it holds the data of people.

## Delete an account

People do it themselves in the settings of the app or on the account page of the website. If somebody writes instead, from the address of the account, find
them on the owner's page, open **Изменить**, and type their email next to **Удалить навсегда**. It cannot be undone,
and unused credits are lost. The privacy policy promises this within one month.

- A plan that still takes money has to be ended in Dodo Payments first. The server asks there and refuses until then.
- Costs and payments stay under a name such as `deleted-5`, because the limits and the books need them.
- A blocked person cannot delete the account themselves. After you delete it, the same email can sign up again.
- Somebody may pay later on a page that was still open. The log then says `is for a deleted account`: refund that
  payment in Dodo Payments.

## New versions

On Vercel, a push to `main` puts the new version online. Other branches are left out.

On Render, a push changes nothing. Press **Manual Deploy**. The new server starts next to the old one, prepares the
database, and takes over when `/health` answers. The old one has up to 240 seconds to finish the answers it is
writing; longer ones are cut off and still charged for what they cost.

## Try the image on a computer

```powershell
docker build -t kloster-server apps/server
```

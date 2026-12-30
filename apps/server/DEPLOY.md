# Putting the server online with Render

The server is **not online yet**. These files only prepare it: [`Dockerfile`](Dockerfile) and
[`render.yaml`](../../render.yaml). Nothing is created or paid for until the owner does the steps below.

There are two stages ([ADR-0032](../../docs/adr/0032-accounts-before-models.md)). **Accounts** come first: signing in with Google
and GitHub, devices, and deletion. **Models** and payments are added to the same server later.

## Who can hold the accounts

Read the current terms of each company before signing up. On 30 December 2026, Render did not allow people under 16 and asked
for somebody who can make a binding contract, and Resend was for adults only. Where the owner cannot agree to such terms,
a parent, a guardian, or another adult has to hold the account and pay. Always give the true age.

## Stage 1: accounts

Needed first: the website is online with its privacy policy, because Google shows links to it, and `render.yaml` is on GitHub,
because Render reads it from there. Make the apps with the accounts of the project, not with personal ones, and type the secrets
only into Render.

1. **Google.** In the [Google Cloud console](https://console.cloud.google.com), make a project and open **Google Auth
   Platform**. Audience: **External**. Branding: the name, `https://www.kloster-ai.com`, the addresses of the privacy
   policy and the terms, and the domain `kloster-ai.com`. Data access: only `openid`,
   `.../auth/userinfo.email`, and `.../auth/userinfo.profile`.
   Then **Clients → Create client → Web application** with this redirect address:
   `https://api.kloster-ai.com/v1/sign-in/with/google/callback`. At the end, publish the app under **Audience**;
   before that only the test people you list can sign in.
2. **GitHub.** In **Settings → Developer settings → OAuth Apps → New OAuth App**, set the home page
   `https://www.kloster-ai.com` and the callback `https://api.kloster-ai.com/v1/sign-in/with/github/callback`. Then
   make a client secret.
3. **Render.** Make an account and choose **New → Blueprint**, then this repository and the branch. Render shows
   what it will create and the price. Check both before you agree. It asks for five values:

   | Name                                       | What to type                                        |
   | ------------------------------------------ | --------------------------------------------------- |
   | `KLOSTER_OWNERS`                           | The email of the owner; several are split by commas |
   | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | From step 1                                         |
   | `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` | From step 2                                         |

4. **Address.** In the settings of the service add `api.kloster-ai.com`, and add the record it shows in Vercel.
5. Open `https://api.kloster-ai.com/health`. It answers `{"ok":true}`. Then open `/owner` and ask for a code. Without a mail
   service, the code is in **Logs** of the service in Render. Give nobody access to that account.
6. **Website.** Set `accountServer` to `https://api.kloster-ai.com`, and leave `managedModels` at `false`.
   [Its README](../site/README.md) says what to check. The address of Render itself (`….onrender.com`) does not work here:
   the cookie needs the same domain as the website. Try each button, also with an email that has an account already.
7. **App.** Build the next version with `KLOSTER_SERVER=https://api.kloster-ai.com` and without `KLOSTER_MODELS`. The workflow
   for installers does not set it yet. Do this last, or people get a button that leads nowhere.

`KLOSTER_SECRET` is made by Render. Do not change it later: codes that were sent stop working, and OpenRouter sees
everybody as a new person.

### Codes by email

Optional in this stage. Make an account at [Resend](https://resend.com), add the domain, and put the DNS records it shows into
Vercel. Use a subdomain such as `mail.kloster-ai.com`, so that the forwarding of `hello@kloster-ai.com` stays as it is. Make
an API key. In Render, add these values; the field for the email appears by itself after the restart:

| Name            | What to type                         |
| --------------- | ------------------------------------ |
| `SMTP_HOST`     | `smtp.resend.com`                    |
| `SMTP_PORT`     | `465`                                |
| `SMTP_USER`     | `resend`                             |
| `SMTP_PASSWORD` | The API key of Resend                |
| `MAIL_FROM`     | `Kloster <code@mail.kloster-ai.com>` |

## Stage 2: models

Needed first:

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

- **The limit of codes sees visitors, not the proxy.** `KLOSTER_ADDRESS_HEADER` is `CF-Connecting-IP`, because the first
  address in `X-Forwarded-For` can be invented. Render does not describe this header, so check it: ask for a
  code from two networks and look at `SELECT address FROM login_codes`. The addresses must be different and public. In stage 1
  without mail, ask for a code on `/owner`.
  Never set `FORWARDED_ALLOW_IPS=*`.
- **A backup can be restored.** In the page of the database, restore a copy of a moment and open it. The cheapest
  plan keeps three days.
- **Memory.** Look at the graph after some hours of use.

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

A push changes nothing. Press **Manual Deploy** in Render. The new server starts next to the old one, prepares the
database, and takes over when `/health` answers. The old one has up to 240 seconds to finish the answers it is
writing; longer ones are cut off and still charged for what they cost.

## Try the image on a computer

```powershell
docker build -t kloster-server apps/server
```

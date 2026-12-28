# Putting the server online with Render

The server is **not online yet**. These files only prepare it: [`Dockerfile`](Dockerfile) and
[`render.yaml`](../../render.yaml). Nothing is created or paid for until the owner does the steps below.

## Before

- A written agreement with OpenRouter ([ADR-0024](../../docs/adr/0024-server-for-managed-models.md)).
- The privacy policy and the terms with the parts about the server. The drafts are in the website behind
  `managedModels`; [its README](../site/README.md) says what to check before they are shown.
- In the privacy settings of OpenRouter, the storing of prompts and answers is off. The policy relies on it.
- `render.yaml` on GitHub: Render reads it from there.

## Steps of the owner

1. **Mail.** Make an account at [Resend](https://resend.com), add the domain, and put the DNS records it shows into
   Vercel. Use a subdomain such as `mail.kloster-ai.com`, so that the forwarding of `hello@kloster-ai.com` stays as it
   is. Make an API key: it is the `SMTP_PASSWORD`.
2. **Key for models.** At OpenRouter, make a separate key with a monthly limit.
3. **Render.** Make an account and choose **New → Blueprint**, then this repository and the branch. Render shows
   what it will create and the price. Check both before you agree.
4. Render asks for four values. Type them only there:

   | Name                 | What to type                                        |
   | -------------------- | --------------------------------------------------- |
   | `SMTP_PASSWORD`      | The API key of Resend                               |
   | `MAIL_FROM`          | `Kloster <code@mail.kloster-ai.com>`                |
   | `KLOSTER_OWNERS`     | The email of the owner; several are split by commas |
   | `OPENROUTER_API_KEY` | The key from step 2                                 |

5. **Address.** In the settings of the service add `api.kloster-ai.com`, and add the record it shows in Vercel.
6. Open `https://api.kloster-ai.com/health`. It answers `{"ok":true}`. Then sign in at `/owner` and look at the limits.

`KLOSTER_SECRET` is made by Render. Do not change it later: codes that were sent stop working, and OpenRouter sees
everybody as a new person.

## Account page of the website

`render.yaml` sets `KLOSTER_SITE` to the address of the website, exactly as the browser shows it. After step 6, set
`accountServer` to `https://api.kloster-ai.com` in the settings of the website, together with `managedModels`. The address
of Render itself (`….onrender.com`) does not work here: the cookie needs the same domain as the website.

## Signing in with Google and GitHub

Optional. Without these steps people sign in with a code from an email. The website has to be online with its privacy
policy first: Google shows links to it. Make both apps with the accounts of the project, not with personal ones, and
type the secrets only into Render.

1. **Google.** In the [Google Cloud console](https://console.cloud.google.com), make a project and open **Google Auth
   Platform**. Audience: **External**. Branding: the name, `https://www.kloster-ai.com`, the addresses of the privacy
   policy and the terms, and the domain `kloster-ai.com`. Data access: only `openid` and `.../auth/userinfo.email`.
   Then **Clients → Create client → Web application** with this redirect address:
   `https://api.kloster-ai.com/v1/sign-in/with/google/callback`. At the end, publish the app under **Audience**;
   before that only the test people you list can sign in.
2. **GitHub.** In **Settings → Developer settings → OAuth Apps → New OAuth App**, set the home page
   `https://www.kloster-ai.com` and the callback `https://api.kloster-ai.com/v1/sign-in/with/github/callback`. Then
   make a client secret.
3. In Render, add `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GITHUB_CLIENT_ID`, and `GITHUB_CLIENT_SECRET`.
   `KLOSTER_ADDRESS` is set in `render.yaml`. The buttons appear by themselves after the restart.
4. Try each button on the website and in the app, once with an email that has an account already.

## Payments

Add them after the server works. In Dodo Payments, make a notification address
`https://api.kloster-ai.com/v1/payments/dodo`. Then add the `DODO_…` values from [`.env.example`](.env.example) to the
service. A public server with `DODO_API_KEY` does not start without `DODO_WEBHOOK_SECRET`.

## Check on the first day

- **The limit of codes sees visitors, not the proxy.** `KLOSTER_ADDRESS_HEADER` is `CF-Connecting-IP`, because the first
  address in `X-Forwarded-For` can be invented. Render does not describe this header, so check it: ask for a
  code from two networks and look at `SELECT address FROM login_codes`. The addresses must be different and public.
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

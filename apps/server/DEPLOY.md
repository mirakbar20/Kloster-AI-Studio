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

The privacy policy promises this within one month after an email from the address of the account. There is no button yet.
First make sure in Dodo Payments that the person has no running plan, and write down the payments that the law makes
you keep. Then run this in the database, with the address in the first line. It cannot be undone.

```sql
BEGIN;
CREATE TEMP TABLE gone ON COMMIT DROP AS SELECT 'person@example.com'::text AS email;
DELETE FROM login_codes WHERE email = (SELECT email FROM gone);
UPDATE owner_actions SET action = replace(action, (SELECT email FROM gone), 'deleted account')
 WHERE starts_with(action, (SELECT email || ':' FROM gone))
    OR right(action, (SELECT length(email) + 1 FROM gone)) = (SELECT ' ' || email FROM gone);
DELETE FROM users WHERE email = (SELECT email FROM gone);
COMMIT;
```

The last `DELETE` has to say `DELETE 1`. It also removes the sessions, credits, requests, and payments of the person.

## New versions

A push changes nothing. Press **Manual Deploy** in Render. The new server starts next to the old one, prepares the
database, and takes over when `/health` answers. The old one has up to 240 seconds to finish the answers it is
writing; longer ones are cut off and still charged for what they cost.

## Try the image on a computer

```powershell
docker build -t kloster-server apps/server
```

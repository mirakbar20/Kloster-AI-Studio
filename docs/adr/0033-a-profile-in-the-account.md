# ADR-0033: A profile in the account

Status: Accepted, not online — December 2026. Changes ADR-0028.

## Context

The account page showed an email, devices, and a button to delete the account. Kilo, Claude, ChatGPT, and Lovable show who is
signed in and how. The owner chose a profile with the name and the picture of Google or GitHub, although it means more personal
data than ADR-0028 allowed.

## Decision

- **The name and the picture are copied once,** when Google or GitHub is connected to an account, and only into empty places.
  Later sign-ins do not bring back what a person changed or removed. GitHub gives the username when there is no name.
- **We ask Google for `openid email profile`.** GitHub needs no new access. We still keep no token.
- **Our server fetches the picture and keeps it.** The browser of the person never asks Google or GitHub for it. Only addresses
  of both companies over HTTPS are allowed, without redirects, up to 300 KB, and only PNG, JPEG, GIF, or WebP by their bytes.
  A picture that does not come never stops signing in.
- **The page gets the picture inside the answer,** as a `data:` address, so its content security policy stays closed. Without a
  picture it shows our mascot.
- **Nobody else sees them.** They are not on the owner's page or in any list. The app shows them only to the signed-in
  person. It asks `GET /v1/profile`, keeps them in memory, and its host lets through only a small PNG, JPEG, GIF, or WebP as a
  `data:` address.
- **A signed-in person can connect Google or GitHub,** also with another email. Only the account page can start this. The signed
  cookie of ADR-0028 also names the session, so nobody can be led to connect their Google to a stranger's account. If the
  person signed out meanwhile, nothing is connected. A Google or GitHub that opens another account stays there.
- **Disconnecting is possible, except for the last way in.** Where codes by email work, there is always one more.
- **A copy of the data** is one JSON file: the account, the picture, ways to sign in, devices, payments, credits, and requests.
  Hashes of codes and tokens are left out.
- Deleting the account removes the name and the picture at once.

## Consequences

- Backups of the database now hold names and pictures. The privacy policy names both.
- Somebody who disconnects Google and then signs in with it and the same email connects it again. The page says so. This follows
  from joining accounts by a confirmed email.
- There is no uploading of an own picture. It would need checks of what people upload.

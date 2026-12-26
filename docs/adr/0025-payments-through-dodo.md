# ADR-0025: Payments through Dodo Payments

Status: Accepted for the test mode — December 2026. Extends ADR-0024.

## Context

Plans and packs have to be sold to people in many countries by an owner without a company. Dodo Payments is the
seller towards the buyer: it takes the card, pays the taxes, and sends receipts. Its answer to us was that an
individual in Uzbekistan can apply; the decision is made when the account is verified.

## Decision

- **Paying happens on a page of Dodo Payments in the browser.** Neither the app nor the server ever sees a card. Rust
  asks our server for the page and opens it only when it is HTTPS on `dodopayments.com`. React gets no address.
- **A notification is only a hint.** Its signature is checked, then the server asks Dodo Payments for the payment
  itself and decides by that answer. So order, repeats, and old notifications do not matter.
- **Each payment gives its credits once.** The id of the payment is part of the source of the credits, which is unique
  for a person.
- **The buyer is found by our own record of the page,** never by the email typed there.
- **Payments are also found without notifications.** The server asks about open pages for two days.
- **A plan is given for the month that was paid,** and only for a payment of a whole month. A second plan is refused
  while one is running; to change it, a person ends the first one. Paid credits stay.
- **Money that goes back takes the unused credits along:** a full refund and an open dispute end the credits of
  that payment. A partial refund changes nothing. After a dispute that we win, the owner gives the credits again by hand.
- We store the ids, the item, the sum, the tax, and the state of a payment. Names, cards, and addresses stay with
  Dodo Payments.
- **A price lives in two places:** `plans.py` is what we show, the product at Dodo Payments is what is charged. A change of
  `plans.py` does not reach a product that exists, so change it there too before anybody can buy.
- Without a key and products nothing is offered, and the app shows no prices. `DODO_MODE` is `test` unless it is
  set to `live`.

## Checked in the test mode (26 December 2026)

With a real test account: a declined card gave nothing; a pack gave its credits and the Start plan its month within
seconds, without a notification; a second plan was refused; the page to manage a plan opened. Notifications, renewals,
refunds, and disputes are tested only against our fake shop, because they need a public address.

## Consequences

- Dodo Payments gets the email of the buyer. The privacy policy has to say so before anything is sold.
- Somebody who opens two pages for a plan and pays on both has two subscriptions. The owner refunds one.
- Before `live`: the written confirmation of OpenRouter, the verification of the account, hosting with a public address
  for notifications, terms with refunds, and one real payment with a refund.

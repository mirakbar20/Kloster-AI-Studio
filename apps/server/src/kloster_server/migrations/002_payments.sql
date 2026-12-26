-- A page of Dodo Payments that we opened for a person. It says whose payment it is.
CREATE TABLE checkouts (
  id          text PRIMARY KEY,
  user_id     bigint NOT NULL REFERENCES users ON DELETE CASCADE,
  item        text NOT NULL,
  session_id  text UNIQUE,
  -- Asked again without a notification, so a payment is found even when no notification comes.
  open        boolean NOT NULL DEFAULT true,
  checked_at  timestamptz NOT NULL DEFAULT now(),
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX checkouts_user ON checkouts (user_id, created_at);
CREATE INDEX checkouts_open ON checkouts (checked_at) WHERE open;

CREATE TABLE subscriptions (
  id            text PRIMARY KEY,
  user_id       bigint NOT NULL REFERENCES users ON DELETE CASCADE,
  plan          text NOT NULL,
  status        text NOT NULL,
  ends          boolean NOT NULL,
  next_payment  timestamptz,
  updated_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX subscriptions_user ON subscriptions (user_id);

-- Only what is needed for the books. Card and address stay with Dodo Payments.
CREATE TABLE payments (
  id               text PRIMARY KEY,
  user_id          bigint NOT NULL REFERENCES users ON DELETE CASCADE,
  item             text NOT NULL,
  customer_id      text NOT NULL,
  subscription_id  text,
  -- In the smallest unit of the currency, with tax.
  amount           bigint NOT NULL,
  tax              bigint NOT NULL,
  currency         text NOT NULL,
  status           text NOT NULL CHECK (status IN ('paid', 'refunded', 'disputed')),
  created_at       timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX payments_user ON payments (user_id, created_at);

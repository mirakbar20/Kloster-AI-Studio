-- The most that a person wants to spend from paid credits in one month, in micro-dollars.
ALTER TABLE users ADD COLUMN month_limit bigint CHECK (month_limit > 0);
-- Whether to write when paid credits or this limit are almost used up, and in which language.
ALTER TABLE users ADD COLUMN mail boolean NOT NULL DEFAULT true;
ALTER TABLE users ADD COLUMN language text NOT NULL DEFAULT 'en';
ALTER TABLE login_codes ADD COLUMN language text NOT NULL DEFAULT 'en';

-- Emails to send. They are written down together with the charge that caused them, so a restart or
-- a mail server that is down loses none, and the same thing is never told twice.
CREATE TABLE notices (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id     bigint NOT NULL REFERENCES users ON DELETE CASCADE,
  kind        text NOT NULL CHECK (kind IN ('low', 'limit')),
  -- low: the newest paid credits. limit: the month and the limit.
  about       text NOT NULL,
  tries       integer NOT NULL DEFAULT 0,
  sent_at     timestamptz,
  created_at  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, kind, about)
);
CREATE INDEX notices_waiting ON notices (tries, id) WHERE sent_at IS NULL;

-- Money is kept in micro-dollars: 1 dollar = 1,000,000.

CREATE TABLE users (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  email       text NOT NULL UNIQUE,
  -- The mailbox behind the address. a+1@gmail.com is its own account, because on some mail servers
  -- it belongs to somebody else, but only the first account of a mailbox gets free credits.
  mailbox     text NOT NULL,
  free_credits boolean NOT NULL,
  plan        text NOT NULL DEFAULT 'free',
  plan_until  timestamptz,
  blocked     boolean NOT NULL DEFAULT false,
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX users_mailbox ON users (mailbox);

CREATE TABLE login_codes (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  email       text NOT NULL,
  mailbox     text NOT NULL,
  address     text NOT NULL,
  code_hash   text NOT NULL,
  attempts    integer NOT NULL DEFAULT 0,
  used        boolean NOT NULL DEFAULT false,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX login_codes_email ON login_codes (email, id);
CREATE INDEX login_codes_mailbox ON login_codes (mailbox, created_at);
CREATE INDEX login_codes_address ON login_codes (address, created_at);

CREATE TABLE sessions (
  token_hash  text PRIMARY KEY,
  user_id     bigint NOT NULL REFERENCES users ON DELETE CASCADE,
  kind        text NOT NULL CHECK (kind IN ('app', 'owner')),
  expires_at  timestamptz NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX sessions_user ON sessions (user_id);

CREATE TABLE grants (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id     bigint NOT NULL REFERENCES users ON DELETE CASCADE,
  -- Names what the credits were given for. A second try with the same name gives nothing.
  source      text NOT NULL,
  -- Credits that nobody paid for: only for the cheap models and only within the shared limit.
  free        boolean NOT NULL,
  amount      bigint NOT NULL CHECK (amount > 0),
  held        bigint NOT NULL DEFAULT 0 CHECK (held >= 0),
  spent       bigint NOT NULL DEFAULT 0 CHECK (spent >= 0),
  expires_at  timestamptz,
  created_at  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, source),
  CHECK (held + spent <= amount)
);

CREATE TABLE requests (
  id                bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id           bigint NOT NULL REFERENCES users ON DELETE CASCADE,
  model             text NOT NULL,
  -- open: running. pending: finished, but its price is not known yet. settled: the price is known.
  -- released: it did not run. lost: the price never became known; the person pays nothing.
  status            text NOT NULL DEFAULT 'open'
                    CHECK (status IN ('open', 'pending', 'settled', 'released', 'lost')),
  held              bigint NOT NULL,
  cost              bigint NOT NULL DEFAULT 0,
  -- The part of the cost that no credits were left for.
  unpaid            bigint NOT NULL DEFAULT 0,
  input_tokens      bigint,
  cached_tokens     bigint,
  output_tokens     bigint,
  generation_id     text,
  created_at        timestamptz NOT NULL DEFAULT now(),
  finished_at       timestamptz
);
CREATE INDEX requests_user ON requests (user_id, created_at);
CREATE INDEX requests_time ON requests (created_at);
CREATE INDEX requests_unfinished ON requests (created_at) WHERE status IN ('open', 'pending');

CREATE TABLE parts (
  request_id  bigint NOT NULL REFERENCES requests ON DELETE CASCADE,
  grant_id    bigint NOT NULL REFERENCES grants ON DELETE CASCADE,
  held        bigint NOT NULL,
  spent       bigint NOT NULL DEFAULT 0,
  PRIMARY KEY (request_id, grant_id)
);
CREATE INDEX parts_grant ON parts (grant_id);

-- One row. It is also the lock that keeps two requests from passing the shared limits together.
CREATE TABLE controls (
  id            boolean PRIMARY KEY DEFAULT true CHECK (id),
  paused        boolean NOT NULL DEFAULT false,
  free_limit    bigint NOT NULL DEFAULT 50000000,
  total_limit   bigint NOT NULL DEFAULT 100000000
);
INSERT INTO controls DEFAULT VALUES;

CREATE TABLE owner_actions (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  owner       text NOT NULL,
  action      text NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now()
);

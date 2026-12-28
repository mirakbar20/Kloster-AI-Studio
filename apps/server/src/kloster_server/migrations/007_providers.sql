-- People who sign in with Google or GitHub. The number they have there stays the same when their
-- email changes, so they keep their account. Nothing else from there is kept.
CREATE TABLE identities (
  provider    text NOT NULL CHECK (provider IN ('google', 'github')),
  subject     text NOT NULL,
  user_id     bigint NOT NULL REFERENCES users ON DELETE CASCADE,
  created_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (provider, subject),
  UNIQUE (user_id, provider)
);

-- What the browser brings back to the app. The app changes it into a token once, within minutes.
CREATE TABLE app_codes (
  code_hash   text PRIMARY KEY,
  user_id     bigint NOT NULL REFERENCES users ON DELETE CASCADE,
  challenge   text NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now()
);

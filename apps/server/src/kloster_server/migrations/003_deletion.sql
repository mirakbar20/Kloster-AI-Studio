-- A deleted account keeps its row without the email, because the limits of the month and the books
-- need what it cost and what was paid.
ALTER TABLE users ADD COLUMN deleted_at timestamptz;

-- Keeps a person from deleting an account again and again to get new free credits.
CREATE TABLE deleted_mailboxes (
  mailbox_hash  text PRIMARY KEY,
  created_at    timestamptz NOT NULL DEFAULT now()
);

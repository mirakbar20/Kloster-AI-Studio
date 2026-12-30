-- What the account page shows of a person. Both are copied once from Google or GitHub, when the person
-- connects it, and the person can change or remove them. Nobody else gets to see them.
ALTER TABLE users ADD COLUMN name text NOT NULL DEFAULT '' CHECK (char_length(name) <= 60);

-- Its own table, because every request reads the row of the person.
CREATE TABLE pictures (
  user_id     bigint PRIMARY KEY REFERENCES users ON DELETE CASCADE,
  kind        text NOT NULL CHECK (kind IN ('png', 'jpeg', 'gif', 'webp')),
  content     bytea NOT NULL CHECK (octet_length(content) <= 300000)
);

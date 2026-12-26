-- Sessions of the account page on the website. They cannot be used for models.
ALTER TABLE sessions DROP CONSTRAINT sessions_kind_check;
ALTER TABLE sessions ADD CONSTRAINT sessions_kind_check CHECK (kind IN ('app', 'owner', 'web'));

-- The account page shows where a person is signed in. The name is random, so that it can be sent to
-- the page: it opens nothing and does not tell how many sessions there are.
ALTER TABLE sessions ADD COLUMN name uuid NOT NULL DEFAULT gen_random_uuid() UNIQUE;
-- Only words from our own list, such as "windows" and "edge". Never what the browser sent.
ALTER TABLE sessions ADD COLUMN system text NOT NULL DEFAULT '';
ALTER TABLE sessions ADD COLUMN browser text NOT NULL DEFAULT '';
-- A day is enough to recognise a device, and writes one row a day instead of one for each request.
ALTER TABLE sessions ADD COLUMN last_day date NOT NULL DEFAULT CURRENT_DATE;

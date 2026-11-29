-- A reported event (#6617): one line an account an event, read by the admin. `down_at` set is the admin's take-down:
-- the page, its picture and its calendar file are gone to everyone but the crew who edit it and the admin.
CREATE TABLE event_reports (event_id TEXT NOT NULL, user_id TEXT NOT NULL, why TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (event_id, user_id));
ALTER TABLE events ADD COLUMN down_at INTEGER;

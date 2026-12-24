-- A studio's game played before it is deployed (play.tsx, /play/<id>): the public codeSplitter repo it runs from, and the friends
-- its studio let in with a party's invite link while it is a draft (at most GUESTS_MAX a game, listings.ts).
ALTER TABLE listings ADD COLUMN play TEXT;
CREATE TABLE listing_guests (app TEXT NOT NULL, user_id TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (app, user_id));
CREATE INDEX listing_guests_user ON listing_guests (user_id);

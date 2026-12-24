-- When a studio took back a friend it let into a draft (listings.ts removeGuest), null while they are in. The row stays, so a party
-- link from before then doesn't let them in again.
ALTER TABLE listing_guests ADD COLUMN removed INTEGER;

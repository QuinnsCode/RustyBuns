-- Booking links (src/booking.ts): one row per slot taken through a link. `start` is the slot's moment in UTC ms.
-- UNIQUE (plugin_id, start) is what refuses a double booking, even when two visitors race for the same slot.
CREATE TABLE bookings (id TEXT PRIMARY KEY, org_id TEXT NOT NULL, plugin_id TEXT NOT NULL, start INTEGER NOT NULL,
  email TEXT NOT NULL, contact_id TEXT, activity_id TEXT, created_at INTEGER NOT NULL, UNIQUE (plugin_id, start));
CREATE INDEX bookings_email ON bookings (plugin_id, email, created_at);

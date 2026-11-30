-- "Want us to host your game?" (host-asks.ts): one ask a person a game, sent again to change it. The super admin reads them.
-- `places` is a JSON list of where it plays (web, desktop, phone).
CREATE TABLE host_asks (user_id TEXT NOT NULL, app TEXT NOT NULL, studio_id TEXT NOT NULL, players TEXT NOT NULL, places TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '', at INTEGER NOT NULL, PRIMARY KEY (user_id, app));

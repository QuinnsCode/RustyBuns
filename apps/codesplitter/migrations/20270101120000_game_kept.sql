-- The game as its maker last said yes to it: the rev each of its files stood at (src/play-kept.ts). No text is copied, since a file's
-- Durable Object can show itself as it was at a rev. No rows: nobody has an agent on the game yet, so there is no "before".
CREATE TABLE game_kept (
  owner TEXT NOT NULL, repo TEXT NOT NULL, path TEXT NOT NULL, rev INTEGER NOT NULL,
  PRIMARY KEY (owner, repo, path)
);

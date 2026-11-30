-- Push-out mirrors: this machine is the source of truth and GitHub (or any
-- upstream) only receives. 1: a sync never fetches or merges upstream's commits,
-- and pushes main only once this machine's own checks passed on it. NULL: as before.
ALTER TABLE repos ADD COLUMN mirror_push_out INTEGER;

-- Backup copies of a repo's git, kept by the desktop: a bare repo in another
-- folder or disk, or any git remote (another Mac over ssh). Every commit pushes
-- branches, tags and notes to each, never forced.
CREATE TABLE IF NOT EXISTS repo_backups (
  owner TEXT NOT NULL,
  repo TEXT NOT NULL,
  target TEXT NOT NULL,
  added_at INTEGER NOT NULL,
  last_sha TEXT,
  last_at INTEGER,
  error TEXT,
  PRIMARY KEY (owner, repo, target)
);

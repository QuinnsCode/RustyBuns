-- What an open game asks for to know a file changed (play.ts): one number for the repo, so a poll reads one row however many
-- files or players there are. NULL until the game is first played, and then nothing is counted for it. An edit to a file moves
-- it (file-do.ts notePlay); a file added or removed, by any door, moves it here.
ALTER TABLE repos ADD COLUMN play_rev INTEGER;
CREATE TRIGGER files_play_added AFTER INSERT ON files BEGIN UPDATE repos SET play_rev = play_rev + 1 WHERE owner = NEW.owner AND name = NEW.repo AND play_rev IS NOT NULL; END;
CREATE TRIGGER files_play_removed AFTER DELETE ON files BEGIN UPDATE repos SET play_rev = play_rev + 1 WHERE owner = OLD.owner AND name = OLD.repo AND play_rev IS NOT NULL; END;

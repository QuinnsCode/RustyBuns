-- What the maker's open game last said of itself (maker/said.ts), for the agent that holds this key: its state and its errors, as
-- JSON, with when it came. It sits on the key's own row, so taking the key back takes it too. NULL: nothing yet.
ALTER TABLE api_tokens ADD COLUMN game_said TEXT;

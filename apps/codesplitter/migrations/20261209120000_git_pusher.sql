-- Who pushed main's new tip over ssh (#7321): "<commit> <handle>", set when the gate's pre-receive refusals let a
-- push to main in. A push whose POST /api/ssh/pushed notice went missing still lands as the pusher's edits
-- (mirror.ts landNow), not the owner's. NULL until a push over ssh.
ALTER TABLE repos ADD COLUMN git_pusher TEXT;

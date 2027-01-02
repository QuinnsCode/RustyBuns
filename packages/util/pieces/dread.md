## Dread that tightens
`piece` · also: horror music, tension, suspense, heartbeat, stinger, scare, stealth music, crickets · see: packages/util/src/dread.ts, packages/util/pieces/samples/dread.html

One number, `threat` from 0 to 1, drives a low drone, high strings, a heartbeat, and crickets that hush.

- When: hiding, being hunted, the dark. Not a fight: it never lets go.
- Feel: rest at 0.1, not 0, so it is never quite safe. Reach 1 when danger is about 10 metres off. The heart goes from 64 beats a minute to 132. Call `stinger` as threat climbs past 0.75.
- Wrong: call `update` once a frame, at about 60 a second: slower frames make it react later. Nothing plays until the game wakes its sound card on a press. Stingers closer than 8 seconds apart are dropped.
- Used by: Park Hide and Seek

## Smooth friends
`piece` · also: interpolation, netcode, remote player, ghost, jitter, lag, dead reckoning, teleporting, multiplayer · see: packages/util/src/friend.ts, packages/util/pieces/samples/friend.html

Draws another player smoothly from a few updates a second, by showing them a moment in the past.

- When: any game where you see others move.
- Feel: send 5 times a second and draw 250 milliseconds behind. Send more often and you can draw closer to now: a little over one gap. Coast for about one gap more, 300 here.
- Wrong: time updates by your own clock as they arrive, never by theirs. Call `forget` when they go through a door, or they slide across the map. Say `moving: false` in the message that stops them, or they walk past the spot. After a lost update they still skip a little.
- Used by: Mythic Masters

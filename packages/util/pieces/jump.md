## Jump feel
`piece` · also: coyote time, jump buffer, kept press, short hop, variable jump height, late jump, fall faster, platformer · see: packages/util/src/jump.ts, packages/util/pieces/samples/jump.html

A jump pressed a moment late or early still works, a tap is a short hop, and the fall is heavier than the rise.

- When: any game where a person jumps.
- Feel: late and early 0.08 to 0.15 seconds; fall 1.2 to 1.6 times; a tap cut to 0.4 to 0.6 of the jump.
- Wrong: take the press once, not while it is held, or they bounce for ever. Call `letGo` only after a jump, or a tap cancels a blow that threw them up. A late time over 0.2 looks like jumping on air.
- Used by: Git Recon

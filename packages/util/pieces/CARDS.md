# The shelf: game pieces

Small parts lifted out of our own games, for you or your agent to build a game from. Each has one card: what it does, when to
reach for it, the numbers that make it feel right, and what goes wrong. Every mechanic in every game, and which copy is best:
[notes/GAME_PIECES.md](../../../notes/GAME_PIECES.md).

## Fixed steps
`piece` · also: game loop, tick, timestep, frame rate, accumulator · see: packages/util/src/steps.ts, packages/util/pieces/samples/steps.html

Runs the game's rules at one steady rate, whatever rate the screen draws at, so a slow phone and a fast monitor play the same game.

- When: anything that moves, falls, fights or is played by two people. Start every game with it.
- Feel: 60 steps a second for a fight or a platformer, 30 for a battle or a party game, 10 for a big slow fleet. Drop frames longer than 0.1 to 0.25 seconds. Draw between the last two steps with `part`.
- Wrong: a press read once a frame is lost when no step is due, so keep it until a step takes it. Below 60 steps without `part`, motion judders.
- Used by: Two Fronts, Hippo Tycoon, Mythic Masters, Five Buoys

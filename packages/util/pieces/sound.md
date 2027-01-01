## Sound effects from numbers
`piece` · also: sfx, gunshot, explosion, beep, pickup, hit sound, distance, panning, deafened · see: packages/util/src/sound.ts, packages/util/pieces/samples/sound.html

`effects()` plays a sweep, a burst of noise, or both, from one line of numbers. `place` makes it quieter with distance and puts it on its side.

- When: shots, hits, pickups, blasts. Not music, voices or a sound that never stops.
- Feel: a tick 0.04 to 0.1 seconds, a shot 0.05 to 0.4, a blast 0.7 to 1.3. Volume 0.06 for something constant, 0.45 for the biggest. Sweep down for weight, up for a reward.
- Wrong: browsers stay silent until a press. Call `wake` on it, or the first shot hitches. Every play is a new voice, so hold back a crowd.
- Used by: Git Recon

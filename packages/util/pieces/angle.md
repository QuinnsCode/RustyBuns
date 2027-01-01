## Turn toward
`piece` · also: angle wrap, rotate to face, aim, heading, yaw, steering, turn speed · see: packages/util/src/angle.ts, packages/util/pieces/samples/angle.html

Turns one heading to another the short way round, by a share of the way or at a top speed.

- When: anything that faces, follows or aims: a guard, a ship, a camera, a networked friend.
- Feel: a top speed gives weight: 1 to 4 radians a second for a camera. A share feels quick: use `1 - Math.exp(-rate * dt)`, rate 5 to 14, so it is the same at any frame rate.
- Wrong: subtracting two headings yourself works until one crosses the seam, then it spins right round. Lockstep games need their own trig.
- Used by: Mythic Masters, Skate Tech Park, Park Hide and Seek, Git Recon, Two Fronts, Hippo Tycoon, Sound Guy Simulator

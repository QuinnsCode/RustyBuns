## Shapes on a floor
`piece` · also: collision, wall, polygon, inside, distance to a line, push out, slide along · see: packages/util/src/floor.ts, packages/util/pieces/samples/floor.html

How far a line is, whether you are inside an outline, and the way out of a turned box.

- When: walls and furniture to walk round, a path to stay on, a lake or zone to be in.
- Feel: a body 0.25 to 0.4 metres in radius for a person. Push out after every move, and it slides along the wall by itself.
- Wrong: a move longer than half the radius jumps through a thin wall, so split it. Two boxes closer than the body is wide push it back and forth.
- Used by: Park Hide and Seek, Mythic Masters, Two Fronts, Sound Guy Simulator, Excalibrawl, Splat Rooms

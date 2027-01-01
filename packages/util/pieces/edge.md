## Off-screen marker
`piece` · also: waypoint, objective arrow, edge arrow, compass, indicator, enemy arrow · see: packages/util/src/edge.ts, packages/util/pieces/samples/edge.html

Shows where something is: over it when you can see it, at the screen's edge with an arrow when you can't.

- When: the next job, a friend, a big enemy, the way home.
- Feel: keep it in from the edge by half its size plus 16 to 40 pixels, and more where a score bar sits. Hide it when you arrive, at about 14 metres.
- Wrong: a point behind the camera comes back mirrored, so the arrow sends you the wrong way. More than three or four at once is noise.
- Used by: Two Fronts, on the ground and in space

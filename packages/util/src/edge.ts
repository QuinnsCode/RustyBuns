// Off-screen marker: where on the screen to show something in the world, held at the edge with an arrow when it is out of
// view or behind you. Takes what a camera gives (three.js: `v.project(camera)`), so it knows no engine. Card: pieces/edge.md.
// Side: shared

/** How far in from each edge the marker stays, in pixels: half its own size and some air. */
export type Pad = { side: number; top: number; bottom: number };
/** `x`, `y` in pixels from the top left; `off` when it is held at the edge; `angle` from the middle of the screen out to it (0 right, a quarter turn down). */
export type Marker = { x: number; y: number; off: boolean; angle: number };

/** `at` is the point as the camera sees it: x and y from -1 to 1 across the screen, y up, z over 1 behind you. */
export function edgeMarker(at: { x: number; y: number; z: number }, width: number, height: number, pad: Pad): Marker {
  // Behind you the camera gives the point mirrored through the middle, so turn it back.
  const behind = at.z > 1, flip = behind ? -1 : 1, w = width / 2, h = height / 2;
  let x = flip * at.x * w, y = -flip * at.y * h + 0; // + 0 turns minus zero, which points the angle the other way about, into zero
  // Dead behind there is no way to point: say down, which reads as "turn round".
  if (behind && Math.hypot(x, y) < 1) y = 1;
  const right = w - pad.side, tall = h - (y < 0 ? pad.top : pad.bottom), off = behind || Math.abs(x) > right || Math.abs(y) > tall;
  if (off) {
    // Out, or in, along its line from the middle until it sits on the margin.
    const k = Math.min(right / Math.max(1e-6, Math.abs(x)), tall / Math.max(1e-6, Math.abs(y)));
    x *= k; y *= k;
  }
  return { x: w + x, y: h + y, off, angle: Math.atan2(y, x) };
}

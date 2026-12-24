// How a big ship goes: one speed, and a turn that takes a long time to begin, to bite and to end.
import type { Vec } from "../fx.ts";
import type { Flight } from "../staging.ts";

type Turn = { from: number; to: number; by: number };
/** Its way from second -10 on: where it is at second 0, which way it heads (yaw: 0 is +x, a quarter turn is -z), how fast, and its turns. */
export function sail(at: Vec, yaw: number, speed: number, turns: readonly Turn[] = [], seconds = 110): Flight["path"] {
  const heading = (t: number) => turns.reduce((y, k) => { const u = Math.min(1, Math.max(0, (t - k.from) / (k.to - k.from))); return y + k.by * u * u * u * (u * (u * 6 - 15) + 10); }, yaw);
  const out: [number, number, number, number][] = [[-10, at[0] - Math.cos(yaw) * speed * 10, at[1], at[2] + Math.sin(yaw) * speed * 10]];
  for (let t = -10, [, x, , z] = out[0]!; t < seconds; ) {
    for (let i = 0; i < 4; i++, t += 0.25) { const h = heading(t + 0.125); x += Math.cos(h) * speed * 0.25; z -= Math.sin(h) * speed * 0.25; }
    out.push([t, x, at[1], z]);
  }
  return out;
}
/** Ships in rows: `n` along, up and across, so far apart, each a little out of its place. */
export function rows(middle: Vec, n: Vec, apart: Vec, loose = 0): Vec[] {
  const out: Vec[] = [];
  for (let i = 0; i < n[0]; i++) for (let j = 0; j < n[1]; j++) for (let k = 0; k < n[2]; k++) {
    const slip = (s: number) => { const v = Math.sin((i * 37 + j * 71 + k * 113) * 12.9 + s * 78.2) * 43758.5; return (v - Math.floor(v) - 0.5) * 2 * loose; };
    out.push([middle[0] + (i - (n[0] - 1) / 2) * apart[0] + slip(1) * apart[0], middle[1] + (j - (n[1] - 1) / 2) * apart[1] + slip(2) * apart[1], middle[2] + (k - (n[2] - 1) / 2) * apart[2] + slip(3) * apart[2]]);
  }
  return out;
}

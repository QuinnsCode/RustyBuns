// Where the ships of a big fleet stand.
import type { Vec } from "../fx.ts";

/** Ships in rows: `n` along, up and across, so far apart, each a little out of its place. */
export function rows(middle: Vec, n: Vec, apart: Vec, loose = 0): Vec[] {
  const out: Vec[] = [];
  for (let i = 0; i < n[0]; i++) for (let j = 0; j < n[1]; j++) for (let k = 0; k < n[2]; k++) {
    const slip = (s: number) => { const v = Math.sin((i * 37 + j * 71 + k * 113) * 12.9 + s * 78.2) * 43758.5; return (v - Math.floor(v) - 0.5) * 2 * loose; };
    out.push([middle[0] + (i - (n[0] - 1) / 2) * apart[0] + slip(1) * apart[0], middle[1] + (j - (n[1] - 1) / 2) * apart[1] + slip(2) * apart[1], middle[2] + (k - (n[2] - 1) / 2) * apart[2] + slip(3) * apart[2]]);
  }
  return out;
}

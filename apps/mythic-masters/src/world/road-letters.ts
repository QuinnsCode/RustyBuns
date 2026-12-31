// Painted capitals for the road's signs, as thin strokes: a sign is built in a worker, where there is no page to set type on.
import type { Kit } from "./prop-models/kit.ts";

/** Each letter as lines through points on a grid 2 wide and 4 high, "xy" each, from the bottom left. */
const STROKES: Readonly<Record<string, string>> = {
  A: "00 03 14 23 20,02 22", B: "00 04 14 23 12 02,12 21 10 00", E: "24 04 00 20,02 12", F: "24 04 00,02 12", G: "23 14 03 01 10 21 22 12", H: "00 04,20 24,02 22", I: "10 14", K: "00 04,24 02 20", L: "04 00 20",
  M: "00 04 12 24 20", N: "00 04 20 24", O: "10 01 03 14 23 21 10", R: "00 04 14 23 12 02,12 20", S: "23 14 03 12 21 10 01", T: "04 24,14 10", U: "04 01 10 21 24", V: "04 10 24", W: "04 00 12 20 24", Y: "04 12 24,12 10",
  D: "00 04 14 23 21 10 00", "3": "03 14 23 12 21 10 01", "4": "10 14 01 21", ",": "11 00",
};
/** `text` (capitals; "|" starts a line) centred at (x, y) facing z, `h` high or as small as fits in `w`. */
export function lettering(k: Kit, text: string, x: number, y: number, z: number, h: number, hex: number, w = Infinity) {
  const lines = text.split("|"), most = Math.max(...lines.map((l) => l.length)), u = Math.min(h / 4, w / (most * 2.9)), step = u * 2.9, t = u * 0.55;
  lines.forEach((line, n) => [...line].forEach((ch, i) => {
    const x0 = x + (i - line.length / 2) * step + u * 0.45, y0 = y + ((lines.length - 1) / 2 - n) * u * 5.8 - u * 2;
    for (const run of (STROKES[ch] ?? "").split(",").filter(Boolean)) {
      const at = run.split(" ").map((p) => [x0 + Number(p[0]) * u, y0 + Number(p[1]) * u] as const);
      for (let j = 1; j < at.length; j++) { const [ax, ay] = at[j - 1]!, [bx, by] = at[j]!; k.box(Math.hypot(bx - ax, by - ay) + t * 0.8, t, 0.003, (ax + bx) / 2, (ay + by) / 2, z, hex, { b: 0, rz: Math.atan2(by - ay, bx - ax) }); }
    }
  }));
}

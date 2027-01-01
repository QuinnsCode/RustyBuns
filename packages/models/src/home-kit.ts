// What every room's things are written with (home.ts, and a file a room): what a thing says about itself, and the parts
// more than one of them has, legs, cupboard fronts and base cupboards.
import { bar, board, type Bit, type HomeSlot, type V3 } from "./home-look.ts";

/** Where a body goes: `sit` at the top of the seat, under the thighs; `lie` at the top of the bed under the hips, with
 *  the head toward `yaw`'s back; `stand` at the feet; `recline` is lying back
 *  in something, legs out ahead, `at` under the seat. `yaw` 0 looks toward -z. `hands`: what they hold or touch there. */
export interface Spot { does: "sit" | "lie" | "recline" | "stand"; at: V3; yaw: number; hands?: readonly V3[];
  /** How far back the body leans, radians, for its back to meet the cushion. */
  lean?: number;
  /** How far the body sinks into it, metres: a cushion gives, a board (left out) hardly does. */
  sink?: number;
  /** Where the feet go when it isn't flat on the floor: how high, and how far ahead of the seat. */
  feet?: readonly [height: number, ahead: number];
  /** The seat is another thing, drawn up to this one. */ bring?: true }
export interface Making { w: number; far: boolean; rnd: () => number; tone(): number }
/** How a thing is made and used; its numbers are in home-ids.ts. */
export interface Thing {
  bits(m: Making): Bit[];
  spots(w: number): Spot[];
}

export const both = [-1, 1] as const, Q = Math.PI / 2;
/** Four legs at the corners of `w` by `d`, tapering to the floor and leaning out by `out`. */
export const legs = (slot: HomeSlot, w: number, d: number, top: number, r: number, { out = 0.03, seg = 10 } = {}): Bit[] =>
  both.flatMap((x) => both.map((z) => bar(slot, [x * (w / 2 + out), 0, z * (d / 2 + out)], [x * w / 2, top, z * d / 2], r * 0.6, { r2: r, seg })));
/** A cupboard's front in its frame: a flat panel set back in four rails, and its handle (`low`: down where
 *  you reach up to it). */
export function front(w: number, h: number, at: V3, far: boolean, handle: "bar" | "low" | "pull" | "none", side: -1 | 1 = 1): Bit[] {
  const [x, y, z] = at, t = 0.02, rail = Math.min(0.07, h * 0.24);
  if (far) return [board("paint", [w, h, t], at, { edge: 0 }), ...(handle === "bar" || handle === "low" ? [board("steel", [0.018, 0.16, 0.02], [x + side * (w / 2 - rail / 2), y + (handle === "low" ? -1 : 1) * (h / 2 - rail - 0.07), z - 0.025], { edge: 0 })] : [])];
  // the panel stands a little clear of its frame, with a dark line all round it
  const out: Bit[] = [board("paint", [w - rail, h - rail, t * 0.4], [x, y, z + t * 0.3], { edge: 0, tone: 0.62 }), board("paint", [w - rail * 2 - 0.007, h - rail * 2 - 0.007, 0.004], [x, y, z + t * 0.1 - 0.001], { edge: 0 })];
  for (const s of both) out.push(board("paint", [w, rail, t], [x, y + s * (h - rail) / 2, z], { edge: 0.002 }), board("paint", [rail, h - rail * 2, t], [x + s * (w - rail) / 2, y, z], { edge: 0.002 }));
  const f = z - t / 2;
  if (handle === "pull") {
    out.push(bar("steel", [x - 0.07, y, f - 0.028], [x + 0.07, y, f - 0.028], 0.005, { seg: 8 }));
    for (const s of both) out.push(bar("steel", [x + s * 0.05, y, f], [x + s * 0.05, y, f - 0.028], 0.004, { seg: 6 }));
  }
  if (handle === "bar" || handle === "low") {
    const hx = x + side * (w / 2 - rail / 2), hy = y + (handle === "low" ? -1 : 1) * (h / 2 - rail - 0.07);
    out.push(bar("steel", [hx, hy - 0.07, f - 0.028], [hx, hy + 0.07, f - 0.028], 0.005, { seg: 8 }));
    for (const s of both) out.push(bar("steel", [hx, hy + s * 0.05, f], [hx, hy + s * 0.05, f - 0.028], 0.004, { seg: 6 }));
  }
  return out;
}

/** A row of base cupboards `w` wide without their top: carcass, plinth and fronts, up to `h`. `drawers`: a row over them. */
export function cupboards(w: number, d: number, h: number, far: boolean, drawers = false): Bit[] {
  const n = Math.max(1, Math.round(w / 0.5)), fw = w / n, foot = 0.1, dh = drawers ? 0.16 : 0, z = -d / 2 + 0.012, tall = h - foot - 0.015 - dh;
  const out: Bit[] = [board("paint", [w - 0.004, h - foot, 0.018], [0, foot + (h - foot) / 2, d / 2 - 0.01], { edge: 0 }), board("paint", [w - 0.004, 0.018, d - 0.04], [0, foot + 0.01, 0.01], { edge: 0 }), ...both.map((s) => board("iron", [w - 0.02, foot, 0.018], [0, foot / 2, s < 0 ? -d / 2 + 0.075 : d / 2 - 0.02], { edge: 0 }))];
  for (const x of both) out.push(board("paint", [0.018, h, d - 0.03], [x * (w / 2 - 0.009), h / 2, 0.005], { edge: 0 }));
  out.push(board("shadow", [w - 0.04, h - foot - 0.03, 0.004], [0, foot + 0.02 + (h - foot - 0.03) / 2, -d / 2 + 0.03], { edge: 0 }));
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + fw * (i + 0.5);
    out.push(...front(fw - 0.006, tall, [x, foot + 0.005 + tall / 2, z], far, "bar", i % 2 || (i === n - 1 && n > 1) ? -1 : 1));
    if (drawers) out.push(...front(fw - 0.006, dh - 0.006, [x, h - 0.007 - dh / 2, z], far, "pull"));
  }
  return out;
}

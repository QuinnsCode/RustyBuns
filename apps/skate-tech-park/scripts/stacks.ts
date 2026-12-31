// The rhyolite columns of Chiricahua, built in code: the rock stacks a line is ridden over and between.
//
//   bun scripts/stacks.ts
//
// Writes public/models/kit-{stack,column,balanced}-{hi,mid,low}.glb, three modules of the kit (src/render/kit.ts): each a
// unit box, x and z -0.5..0.5 and y 0..1, fitted to its piece, so its top is the floor the sim rides. The far skyline of
// the same columns is `stacks` in scripts/landmarks.ts, made of the profiles here.
//
//   stack      a broad column with a flat cap out to its edges: the ones the line lands on
//   column     a tall round one, waisted at every ash layer, its top worn round
//   balanced   a column worn to a thin neck, with a boulder sitting on it
import { triangles } from "@rustybuns/models";
import { toGlb } from "@rustybuns/models/glb";
import { matt, outward, paint, perlin, strip, toPart, type Poly, type V3 } from "./mesh.ts";

export const PALETTE = { rhyolite: "#B08F76", "rhyolite-dark": "#7F6452", "rhyolite-pale": "#D2B99C", lichen: "#A09A6E", "rhyolite-stain": "#9E7F69" };
export const STACKS = ["stack", "column", "balanced"] as const;
export type StackShape = (typeof STACKS)[number];

/** Each shape's outline: how high up (0..1), and how far out as a share of its half width. A layer line is a pinch between two bulges. */
const OUTLINE: Record<StackShape, [y: number, r: number][]> = {
  stack: [[0, 0.99], [0.07, 0.92], [0.2, 0.95], [0.24, 0.83], [0.28, 0.92], [0.44, 0.94], [0.48, 0.8], [0.52, 0.9], [0.68, 0.93], [0.72, 0.81], [0.77, 0.93], [0.95, 1], [1, 0.99]],
  column: [[0, 0.99], [0.05, 0.88], [0.27, 0.84], [0.3, 0.72], [0.33, 0.82], [0.42, 0.84], [0.44, 0.75], [0.47, 0.86], [0.7, 0.8], [0.74, 0.58], [0.78, 0.74], [0.9, 0.8], [0.97, 0.72], [1, 0.62]],
  balanced: [[0, 0.99], [0.06, 0.82], [0.26, 0.74], [0.29, 0.64], [0.32, 0.72], [0.5, 0.66], [0.58, 0.5], [0.62, 0.36], [0.64, 0.38], [0.68, 0.74], [0.76, 0.96], [0.86, 0.98], [0.95, 0.86], [1, 0.68]],
};
/** Where a block has slid on the one under it: from this height up, by this much across. */
const SLID: Record<StackShape, [y: number, x: number, z: number][]> = { stack: [], column: [[0.3, 0.03, -0.02], [0.44, -0.05, 0.02], [0.74, 0.06, 0.03]], balanced: [[0.29, -0.03, 0.02], [0.63, 0.04, -0.03]] };
/** How square each is in plan: 2 is a circle, more is a rounded box. */
const SQUARE: Record<StackShape, number> = { stack: 9, column: 2.4, balanced: 2.2 };
const SEGS = { hi: 24, mid: 12, low: 7 } as const;

const noise = perlin(29);

/** One stack in the unit box, `seg` points round. `seed` turns its lumps. */
export function stackPolys(shape: StackShape, seg: number, seed = 0): Poly[] {
  const n = SQUARE[shape], outline = OUTLINE[shape];
  const rings = outline.map(([y, r], j) => Array.from({ length: seg }, (_, i): V3 => {
    const a = (2 * Math.PI * (i + 0.5)) / seg, c = Math.cos(a), s = Math.sin(a);
    const round = 1 / (Math.abs(c) ** n + Math.abs(s) ** n) ** (1 / n), edge = j >= outline.length - 2 && shape === "stack"; // the cap stays full out to its edges
    const lump = edge ? 1 : 1 + 0.17 * noise(c * 1.6 + seed, y * 2.2, s * 1.6) + 0.1 * noise(c * 4 + seed, 7, s * 4); // the joints that split it run all the way up
    const k = 0.5 * round * Math.min(0.998 * (edge ? r : 1), r * lump);
    const [dx, dz] = SLID[shape].reduce(([x, z], [from, sx, sz]) => (y >= from ? [x + sx * 0.5, z + sz * 0.5] : [x, z]), [0, 0] as [number, number]);
    const x = c * k + dx, z = s * k + dz, over = shape === "stack" ? 1 : Math.max(1, Math.hypot(x, z) / 0.498); // a round one stays inside the circle its piece is solid in
    return [x / over, y, z / over];
  }));
  const polys: Poly[] = [{ pts: [...rings.at(-1)!].reverse(), slot: "rhyolite" }, { pts: [...rings[0]!], slot: "rhyolite" }];
  for (let j = 1; j < rings.length; j++) polys.push(...strip(rings[j - 1]!, rings[j]!, "rhyolite", true));
  return paint(outward(polys), (c, normal) => {
    if (normal.y > 0.8) return "rhyolite-pale";
    const pinch = outline.some(([y, r], j) => j > 0 && j < outline.length - 1 && r < outline[j - 1]![1] && r < outline[j + 1]![1] && Math.abs(c.y - y) < 0.03);
    if (pinch) return "rhyolite-dark";
    const k = noise(c.x * 2.2 + seed, c.y * 5, c.z * 2.2); // broad stains, not a patchwork
    return k > 0.3 ? "lichen" : k < -0.22 ? "rhyolite-stain" : "rhyolite";
  });
}

if (import.meta.main) {
  for (const shape of STACKS) for (const budget of ["hi", "mid", "low"] as const) {
    const g = toPart(shape, stackPolys(shape, SEGS[budget]), matt(PALETTE), 40), glb = await toGlb(g);
    await Bun.write(new URL(`../public/models/kit-${shape}-${budget}.glb`, import.meta.url), glb);
    console.log(`${triangles(g)} triangles -> public/models/kit-${shape}-${budget}.glb (${Math.round(glb.byteLength / 1024)} KB)`);
  }
}

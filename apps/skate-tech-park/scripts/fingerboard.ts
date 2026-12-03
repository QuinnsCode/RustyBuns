// The giant fingerboard, built in code and written out at three polygon budgets.
//
//   bun scripts/fingerboard.ts
//
// Writes public/models/fingerboard-{hi,mid,low}.glb. Same size and layout as `fingerboard()` in src/models.ts (deck 4.4 m
// by 1.25 m, top at 0.52 m, wheels of 0.19 m radius at x = +-0.5, z = +-0.95), so the sim's collision box still fits what
// you see. Built in the game's frame (y up, nose toward +z). Each material is named after a slot of the parts picker
// (deck, accent, edge, grip, steel, bushing, tyre, core); `dressBoard` swaps in the page's own materials by those names, so
// colours stay live. Budgets are built directly (fewer rows, points round and bevel steps), not cut down from a dense mesh.
import * as THREE from "three";
import { R, box, loft, triangles } from "@rustybuns/models";
import { toGlb } from "@rustybuns/models/glb";
import { faceOf, fromPiece, outward, paint, strip, toPart, triangleCount, type Poly, type V3 } from "./mesh.ts";

const LENGTH = 4.4, WIDTH = 1.25;
const TOP = 0.52, THICK = 0.1, CONCAVE = 0.04, FLAT = 1.45, RISE = 0.34, NOSE = 0.6, BEVEL = 0.025;
const TRUCK_Z = 0.95, WHEEL_R = 0.19, WHEEL_H = 0.11, WHEEL_X = 0.5;

/** Per budget: points across the deck, rows down its straight middle and round each end, steps round a bevel, steps round a
 * wheel, points round a round part (scaled), a chamfer on the trucks or none, and the cap the whole board must fit. */
const BUDGETS = {
  hi: { cols: 24, mid: 80, end: 16, arc: 3, tyre: 48, core: 32, round: 1, chamfer: true, bolts: true, cap: 30000 },
  mid: { cols: 10, mid: 22, end: 5, arc: 2, tyre: 16, core: 12, round: 0.5, chamfer: true, bolts: true, cap: 6000 },
  low: { cols: 4, mid: 8, end: 2, arc: 1, tyre: 8, core: 6, round: 0.4, chamfer: false, bolts: false, cap: 1500 },
} as const;
type Budget = (typeof BUDGETS)[keyof typeof BUDGETS];

// Colours here are only for a look at the file on its own: the page paints every slot from the parts picker.
const PALETTE = {
  deck: ["#D9572B", 0.55, 0], accent: ["#F2E8D1", 0.6, 0], edge: ["#D9B88A", 0.7, 0], grip: ["#1C1C1F", 0.95, 0],
  steel: ["#A6ABB5", 0.3, 0.9], bushing: ["#E8D44A", 0.8, 0], tyre: ["#F2F0E3", 0.45, 0], core: ["#2B2B2B", 0.5, 0],
} satisfies Record<string, [string, number, number]>;

// ---- deck ----

const lift = (z: number) => { const a = Math.abs(z); return a <= FLAT ? 0 : RISE * Math.min(1, (a - FLAT) / (LENGTH / 2 - FLAT)) ** 1.6; };
const halfWidth = (z: number) => { const d = (Math.abs(z) - (LENGTH / 2 - NOSE)) / NOSE; return (WIDTH / 2) * (d <= 0 ? 1 : Math.sqrt(Math.max(0, 1 - d * d))); };
const surface = (x: number, z: number) => TOP + lift(z) + CONCAVE * (x / (WIDTH / 2)) ** 2;
/** The top's unit normal at (x, z). */
function up(x: number, z: number) {
  const e = 1e-4, dx = (surface(x + e, z) - surface(x - e, z)) / (2 * e), dz = (surface(x, z + e) - surface(x, z - e)) / (2 * e);
  return new THREE.Vector3(-dx, 1, -dz).normalize();
}
const v3 = (v: THREE.Vector3): V3 => [v.x, v.y, v.z];

/** The deck as one closed solid: the dished, kicked underside inset by the bevel, the same sheet a ply's thickness over it for the grip, and
 * round the outline a rounded edge (a quarter round into the top, the ply side, a quarter round into the bottom). */
function deck(b: Budget): Poly[] {
  const straight = LENGTH / 2 - NOSE, nose = NOSE - BEVEL / 2, half = WIDTH / 2 - BEVEL; // the tip leans back up the kick, so it gives up less
  const us = Array.from({ length: b.cols + 1 }, (_, j) => (j / b.cols) * 2 - 1);
  // Rows down the straight middle (with a row at each edge of the graphic's accent band), then each round end as a square
  // squeezed onto a half-disk, so no row closes to a point and the tips stay as clean as the middle.
  const zs = [...new Set([...Array.from({ length: b.mid + 1 }, (_, i) => -straight + (2 * straight * i) / b.mid), -0.45, 0.45].map((z) => +z.toFixed(5)))].sort((p, q) => p - q);
  const rows: [number, number][][] = [];
  for (let k = b.end; k > 0; k--) { const v = k / b.end; rows.push(us.map((u) => [-straight - nose * v * Math.sqrt(1 - (u * u) / 2), half * u * Math.sqrt(1 - (v * v) / 2)])); }
  for (const z of zs) rows.push(us.map((u) => [z, half * u]));
  for (let k = 1; k <= b.end; k++) { const v = k / b.end; rows.push(us.map((u) => [straight + nose * v * Math.sqrt(1 - (u * u) / 2), half * u * Math.sqrt(1 - (v * v) / 2)])); }
  // The surface is the underside, as Blender's Solidify grew the old model's ply up from it: the grip is a ply higher.
  const under = rows.map((row) => row.map(([z, x]): V3 => [x, surface(x, z), z]));
  const top = under.map((row) => row.map((p): V3 => v3(new THREE.Vector3(...p).addScaledVector(up(p[0], p[2]), THICK))));
  const out: Poly[] = [];
  for (let i = 0; i + 1 < top.length; i++) {
    out.push(...strip(top[i]!, top[i + 1]!, "grip"));
    out.push(...strip(under[i]!, under[i + 1]!, "deck").map((p) => ({ ...p, pts: p.pts.reverse() })));
  }
  // The outline, once round: along the first row, down the last column, back along the last row, up the first column.
  const n = top.length - 1, c = b.cols, loop: [number, number][] = [];
  for (let j = 0; j < c; j++) loop.push([0, j]);
  for (let i = 0; i < n; i++) loop.push([i, c]);
  for (let j = c; j > 0; j--) loop.push([n, j]);
  for (let i = n; i > 0; i--) loop.push([i, 0]);
  const profiles = loop.map(([i, j], k) => {
    const p = new THREE.Vector3(...top[i]![j]!), nrm = up(under[i]![j]![0], under[i]![j]![2]);
    const [pi, pj] = loop[(k + loop.length - 1) % loop.length]!, [ni, nj] = loop[(k + 1) % loop.length]!;
    const along = new THREE.Vector3(...top[ni]![nj]!).sub(new THREE.Vector3(...top[pi]![pj]!));
    const out3 = new THREE.Vector3(along.z, 0, -along.x);
    if (out3.dot(new THREE.Vector3(p.x, 0, p.z)) < 0) out3.negate();
    out3.addScaledVector(nrm, -out3.dot(nrm)).normalize();
    const pts: V3[] = [];
    for (let s = 0; s <= b.arc; s++) { const a = (s / b.arc) * (Math.PI / 2); pts.push(v3(p.clone().addScaledVector(nrm, -BEVEL + BEVEL * Math.cos(a)).addScaledVector(out3, BEVEL * Math.sin(a)))); }
    for (let s = 0; s <= b.arc; s++) { const a = (s / b.arc) * (Math.PI / 2); pts.push(v3(p.clone().addScaledVector(nrm, -(THICK - BEVEL) - BEVEL * Math.sin(a)).addScaledVector(out3, BEVEL * Math.cos(a)))); }
    pts[0] = top[i]![j]!; // the same corners as the sheets', so the solid is closed
    pts[pts.length - 1] = under[i]![j]!;
    return { pts, spine: p.clone().addScaledVector(nrm, -THICK / 2) };
  });
  profiles.forEach((pr, k) => {
    const next = profiles[(k + 1) % profiles.length]!;
    for (const f of strip(pr.pts, next.pts, "edge")) {
      const { c: mid, n: face } = faceOf(f.pts);
      if (face.dot(mid.sub(pr.spine)) < 0) f.pts.reverse(); // facing away from the deck's middle
      out.push(f);
    }
  });
  // Paint: the top inside a thin border is grip, the sides are ply, the underside is the graphic with a band of accent.
  return paint(out, (c, n) => n.y > 0.6 ? (Math.abs(c.x) < halfWidth(c.z) - 0.03 ? "grip" : "edge")
    : n.y < -0.6 ? (Math.abs(c.z) < 0.45 || (Math.abs(c.z) > 1.6 && Math.abs(c.z) < 1.75) ? "accent" : "deck") : "edge");
}

// ---- trucks ----

const turn = (x: number, y: number, z: number, rx = 0, rz = 0) =>
  new THREE.Matrix4().makeTranslation(x, y, z).multiply(new THREE.Matrix4().makeRotationX(rx)).multiply(new THREE.Matrix4().makeRotationZ(rz));

/** A cylinder standing on y (radius r1 at the foot, r2 at the top), its cap edges chamfered, placed by `m`. */
function cyl(slot: string, r1: number, r2: number, h: number, m: THREE.Matrix4, seg: number, chamfer: number) {
  const c = Math.min(chamfer, h / 4), rings = c > 0
    ? [R(-h / 2, r1 - c), R(-h / 2 + c, r1), R(h / 2 - c, r2), R(h / 2, r2 - c)]
    : [R(-h / 2, r1), R(h / 2, r2)];
  return fromPiece(loft(slot, rings, { seg: Math.max(5, seg), m }));
}

function truck(z: number, b: Budget): Poly[] {
  const toward = z > 0 ? -1 : 1, lean = toward * 0.5, across = Math.PI / 2; // the kingpin leans in toward the middle of the board
  const seg = (n: number) => Math.round(n * b.round), sc = b.chamfer ? 0.012 : 0, rc = b.chamfer ? 0.01 : 0;
  const block = (slot: string, size: V3, at: V3, rx = 0, bevel = 0) => fromPiece(box(slot, size, at, { bevel, rot: [rx, 0, 0] }));
  const out = [
    // Baseplate: a plate under the riser and a boss under it that the kingpin and the pivot cup sit in, so the truck reaches the deck.
    ...block("steel", [0.5, 0.035, 0.4], [0, TOP - 0.05 - 0.0175, z], 0, sc),
    ...block("steel", [0.3, 0.068, 0.26], [0, 0.4, z], 0, sc),
    // Hanger: a wide, flat-bottomed bar that narrows to the axle, and the pivot arm reaching up to the cup.
    ...block("steel", [0.72, 0.09, 0.15], [0, 0.205, z], 0, sc),
    ...block("steel", [0.26, 0.11, 0.2], [0, 0.235, z + toward * 0.02], 0, sc),
    ...block("steel", [0.09, 0.07, 0.2], [0, 0.3, z - toward * 0.11], -toward * 0.6, sc),
    ...cyl("steel", 0.03, 0.03, 0.24, turn(0, 0.3, z + toward * 0.03, lean), seg(12), sc), // kingpin
    ...cyl("steel", 0.045, 0.045, 0.02, turn(0, 0.18, z + toward * 0.09, lean), 6, 0), // kingpin nut
    ...cyl("steel", 0.028, 0.028, 1.24, turn(0, 0.19, z, 0, across), seg(12), sc), // axle
    ...[-1, 1].flatMap((x) => cyl("steel", 0.04, 0.04, 0.03, turn(x * 0.625, 0.19, z, 0, across), 6, 0)), // axle nuts
    ...block("bushing", [0.52, 0.05, 0.42], [0, TOP - 0.025, z], 0, rc), // riser pad, under the deck
    ...cyl("bushing", 0.08, 0.07, 0.05, turn(0, 0.29, z + toward * 0.025, lean), seg(18), rc), // bushings, above and below the hanger
    ...cyl("bushing", 0.07, 0.08, 0.04, turn(0, 0.17, z + toward * 0.085, lean), seg(18), rc),
    ...cyl("bushing", 0.05, 0.05, 0.05, turn(0, 0.31, z - toward * 0.17, -toward * 0.6), seg(14), rc), // pivot cup
  ];
  if (b.bolts) for (const x of [-1, 1]) for (const dz of [-0.12, 0.12]) out.push(...cyl("steel", 0.035, 0.035, 0.02, turn(x * 0.16, TOP + THICK + 0.01, z + dz), seg(10), 0)); // mounting bolt heads on the grip
  return out;
}

// ---- wheels ----

/** A closed (radius, offset along the axle) outline spun round an axle along x through `at`, as a closed solid. */
function lathe(slot: string, profile: [number, number][], steps: number, at: V3): Poly[] {
  const rings = Array.from({ length: steps }, (_, s) => {
    const a = (2 * Math.PI * s) / steps;
    return profile.map(([r, h]): V3 => [at[0] + h, at[1] + r * Math.cos(a), at[2] + r * Math.sin(a)]);
  });
  const out: Poly[] = [];
  for (let s = 0; s < steps; s++) out.push(...strip(rings[s]!, rings[(s + 1) % steps]!, slot, true));
  return outward(out);
}

function wheel(x: number, z: number, b: Budget): Poly[] {
  const r = WHEEL_R, h = WHEEL_H, at: V3 = [x, r, z];
  // Urethane: rounded lips on both faces, a slight crown on the contact patch, dished in to the core.
  const lips: [number, number][] = b === BUDGETS.low
    ? [[r - 0.04, 1], [r, 0.6], [r, -0.6], [r - 0.04, -1]]
    : [[r - 0.045, 1], [r - 0.02, 0.97], [r - 0.006, 0.85], [r, 0.6], [r + 0.002, 0.2], [r + 0.002, -0.2], [r, -0.6], [r - 0.006, -0.85], [r - 0.02, -0.97], [r - 0.045, -1]];
  const tyre: [number, number][] = [[0.105, 0.86], ...lips, [0.105, -0.86]];
  // Core: a hub that sits proud of the urethane, with a bearing ring and the axle hole.
  const core: [number, number][] = b === BUDGETS.low
    ? [[0.03, 1.08], [0.105, 0.95], [0.105, -0.95], [0.03, -1.08]]
    : [[0.03, 1.08], [0.075, 1.08], [0.085, 1.0], [0.105, 0.9], [0.105, -0.9], [0.085, -1.0], [0.075, -1.08], [0.03, -1.08]];
  return [...lathe("tyre", tyre.map(([a, c]) => [a, c * h]), b.tyre, at), ...lathe("core", core.map(([a, c]) => [a, c * h]), b.core, at)];
}

// ---- build, budget, write ----

export function board(name: keyof typeof BUDGETS): THREE.Group {
  const b = BUDGETS[name], polys = [...deck(b)];
  for (const z of [-TRUCK_Z, TRUCK_Z]) {
    polys.push(...truck(z, b));
    for (const x of [-WHEEL_X, WHEEL_X]) polys.push(...wheel(x, z, b));
  }
  if (triangleCount(polys) > b.cap) throw new Error(`the ${name} board is ${triangleCount(polys)} triangles, over its ${b.cap}`);
  return toPart("fingerboard", polys, PALETTE, 35);
}

if (import.meta.main) {
  for (const name of Object.keys(BUDGETS) as (keyof typeof BUDGETS)[]) {
    const g = board(name), glb = await toGlb(g);
    await Bun.write(new URL(`../public/models/fingerboard-${name}.glb`, import.meta.url), glb);
    console.log(`${triangles(g)} triangles -> public/models/fingerboard-${name}.glb (${Math.round(glb.byteLength / 1024)} KB)`);
  }
}

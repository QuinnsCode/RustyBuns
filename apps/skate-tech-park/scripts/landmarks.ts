// The far landmarks, built in code and written out at three polygon budgets.
//
//   bun scripts/landmarks.ts
//
// Writes public/models/landmark-<model>-{hi,mid,low}.glb. Backdrops, not terrain: nothing rides on them. Each is a
// silhouette that reads at a kilometre through the haze, standing past the park's edge (a `peak` landmark with the
// model's name, drawn by src/render/peak.ts, which scales it by `tall` and stands it on `y`). Each is built in the game's
// frame (y up) with its crest 1 high near x = 0 and its foot on y = 0, inside x -1..1.5 and z -1.3..1.3. The glTF
// materials are named for what they paint and the page tints them toward the haze.
//
//   half-dome  a sheer face on the west (-x), a rounded shoulder falling away east, forest and talus at the foot, dark
//              water streaks down the face
//   arch       a free-standing sandstone arch on a slickrock pedestal, thicker at the legs than the crown
//   hoodoos    an amphitheatre of spires: banded orange and white, stepped where a harder layer caps a softer one,
//              rising out of a fin that climbs away from the park (+x) and comes down to the ground on every side
//   mesa       a flat-topped monolith: sheer banded walls, a pale cap, a talus apron, a notch on one shoulder
//   stacks     a ridge crowded with rhyolite columns (scripts/stacks.ts), some with a boulder balanced on top
//   volcano    a snow-capped cone with glacier-cut ridges, the snowline two thirds of the way up, forest at the foot
//
// Budgets are built directly (fewer columns, rings and points round), not cut down from a dense mesh. Ground past a
// model's foot, flat and under the park's own ground, is left out, so the triangles go where the shape is.
import type * as THREE from "three";
import { toGlb } from "@rustybuns/models/glb";
import { triangles } from "@rustybuns/models";
import { PALETTE as RHYOLITE, stackPolys } from "./stacks.ts";
import { field, outward, paint, perlin, smoothstep, steps, stream, strip, toPart, transform, triangleCount, matt, type Poly, type V3 } from "./mesh.ts";

const BUDGET_NAMES = ["hi", "mid", "low"] as const;
type Budget = (typeof BUDGET_NAMES)[number];
/** Triangle caps per budget: what the page's peak budgets were drawn for. */
const CAP: Record<Budget, number> = { hi: 24000, mid: 8100, low: 2400 };

const noise = perlin(11);
const wobble = (x: number, z: number, seed: number, cell: number) => noise(x / cell, z / cell, seed);
const FLOOR = 1e-6 - 0.004; // fields sit 4 mm under their foot so the foot is a clean line on the ground

// --- half dome ----------------------------------------------------------------------------------------------------

const SHOULDER = 1.5, FOOT = 0.55, DEPTH = 1.3;
const WALL = 0.1; // the sheer wall's share of the way from the crest line to the foot
const TALUS = 0.2; // how high the apron of fallen rock rises against the wall
const TREELINE = 0.2;
const DOME: Record<Budget, [number, number]> = { hi: [120, 96], mid: [72, 56], low: [40, 30] }; // columns along x, rows along z

function domeHeight(x: number, z: number) {
  // Across: a rounded ridge, flat-topped near z = 0 and falling to nothing at +-DEPTH.
  const across = Math.max(0, 1 - (Math.abs(z) / DEPTH) ** 2.4) ** 0.8;
  let along: number;
  if (x >= 0) along = Math.max(0, 1 - Math.min(1, x / SHOULDER) ** 1.9) ** 0.7; // the shoulder: domed at the crest, then a long curve down
  else {
    const u = -x / FOOT;
    if (u < WALL) { // the wall: vertical to within a few degrees, a lip rounded off at the crest
      const t = u / WALL;
      along = 1 - (1 - TALUS) * (t > 0.1 ? t ** 1.4 : 0.1 ** 1.4 * (t / 0.1) ** 2);
    } else along = TALUS * (1 - (u - WALL) / (1 - WALL)) ** 1.8; // the talus apron, steep at the wall and easing out
  }
  const h = across * along;
  // Ridges and ledges: a little broken stone on the shoulder, vertical fluting down the face.
  return x >= 0 ? h * (1 + 0.025 * wobble(x, z, 3.1, 0.18) + 0.012 * wobble(x, z, 8.3, 0.05)) : h * (1 + 0.03 * wobble(x * 0.15, z, 5.7, 0.07));
}

function halfDome(budget: Budget): Poly[] {
  const [cols, rows] = DOME[budget];
  const xs = steps(0, 1, cols).map((t) => -FOOT + (SHOULDER + FOOT) * t ** 1.6); // dense over the face, looser out along the shoulder
  return paint(field(domeHeight, xs, steps(-DEPTH, DEPTH, rows), "granite"), (c, n) => {
    const flat = n.y; // 1 on level ground, near 0 on the sheer face
    if (c.y < TREELINE * (0.8 + 0.4 * wobble(c.x, c.z, 1.7, 0.2)) && flat > 0.55) return "forest";
    if (c.y < 0.16 && flat > 0.2) return "talus";
    if (flat < 0.45) { // the face: pale rock with dark streaks running down it
      const streak = wobble(c.x * 0.1, c.z, 9.1, 0.12);
      return streak > 0.1 ? "streak" : streak > -0.12 ? "granite-dark" : "granite";
    }
    const k = wobble(c.x, c.z, 4.4, 0.7); // the cap and shoulder: pale, mottled, a patch of lichen
    return k > 0.3 && c.y < 0.7 ? "lichen" : k < -0.25 ? "granite-dark" : "granite";
  });
}

// --- arch ---------------------------------------------------------------------------------------------------------

function arch(budget: Budget): Poly[] {
  const segs = { hi: 48, mid: 28, low: 14 }[budget], profN = { hi: 14, mid: 10, low: 7 }[budget];
  // The arch's centre line: a semicircle in the x-y plane, legs splayed and sunk into the pedestal.
  const R = 0.58, span = 0.95, rings: V3[][] = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs, a = Math.PI * (1 - t); // from the -x foot over the crown to the +x foot
    const x = (span / 2) * Math.cos(a) * (1 + 0.15 * Math.sin(a)), y = Math.max(0, 0.12 + R * Math.sin(a) * 1.45);
    let tx = -(span / 2) * Math.sin(a) * (1 + 0.15 * Math.sin(a)) + (span / 2) * Math.cos(a) * 0.15 * Math.cos(a), ty = R * 1.45 * Math.cos(a);
    const len = Math.hypot(tx, ty);
    tx /= len; ty /= len;
    const bx = ty, by = -tx; // tangent x (0, 0, 1): across the arch in its own plane
    // One leg is a fat buttress and the other slender, as the wind leaves them; the crown is the thinnest and is wider
    // front to back than across, so the opening reads as a window from the side.
    const leg = (1 - Math.sin(a)) ** 1.3, fat = smoothstep(1 - t / 0.5) * 1.6 + smoothstep((t - 0.5) / 0.5) * 0.9;
    const thick = 0.11 + 0.12 * leg * fat, depth = 0.2 + 0.08 * leg * fat;
    rings.push(Array.from({ length: profN }, (_, k): V3 => {
      const u = Math.cos((2 * Math.PI * k) / profN), v = Math.sin((2 * Math.PI * k) / profN);
      const p: V3 = [x + bx * thick * v, y + by * thick * v, depth * u];
      const w = 0.012 * wobble(p[0] * 3, p[1] * 3 + p[2], 2.0, 0.3);
      return [p[0] + w, p[1], p[2] + w];
    }));
  }
  const body: Poly[] = [];
  for (let i = 0; i < segs; i++) body.push(...strip(rings[i]!, rings[i + 1]!, "sandstone", true));
  body.push({ pts: [...rings[0]!].reverse(), slot: "sandstone" }, { pts: [...rings[segs]!], slot: "sandstone" });
  paint(outward(body), (c, n) => {
    const band = wobble(0, c.y * 4, 1.0, 0.5);
    return c.y > 0.9 && n.y > 0.4 ? "sandstone-pale" : band > 0.2 ? "sandstone-dark" : "sandstone";
  });
  // The pedestal: a bowl of slickrock the arch stands on, higher under the legs, with ledges like the real fins.
  const cols = { hi: 90, mid: 56, low: 30 }[budget];
  const ground = (x: number, z: number) => {
    const r = Math.hypot(x * 0.9, z * 1.2);
    const base = 0.16 * smoothstep(1 - r / 1.25) + 0.06 * smoothstep(1 - r / 0.55);
    const ledges = (0.012 * Math.floor(6 * (0.5 + 0.5 * wobble(x, z, 7.0, 0.6)))) / 6;
    return Math.max(0, base + 0.02 * wobble(x, z, 3.0, 0.25) + ledges) - 0.004;
  };
  const pedestal = paint(field(ground, steps(-1, 1.4, cols), steps(-1.3, 1.3, Math.floor(cols * 0.8)), "slickrock", FLOOR),
    (c, n) => (n.y < 0.75 ? "sandstone-dark" : wobble(c.x, c.z, 5.0, 0.12) > 0.3 ? "sandstone" : "slickrock"));
  return [...body, ...pedestal];
}

// --- hoodoos ------------------------------------------------------------------------------------------------------

function hoodoos(budget: Budget, detail: number): Poly[] {
  const k = (n: number) => Math.max(5, Math.round(n * detail));
  const nSpires = { hi: 40, mid: 28, low: 16 }[budget];
  const rings = k({ hi: 22, mid: 14, low: 8 }[budget]), segs = k({ hi: 16, mid: 10, low: 7 }[budget]), cols = k({ hi: 80, mid: 52, low: 28 }[budget]);
  const rand = stream(11), uniform = (a: number, b: number) => a + (b - a) * rand();
  const fin = (x: number, z: number) => { // the amphitheatre wall the spires grow from: high at the back (-x), falling to its toe at the front (+x, the side farPeak turns to the park)
    const back = smoothstep((1.1 - x) / 1.6) * 0.52;
    // Down to the ground before every edge of the sheet: it has no underside, so an edge left in the air is see-through from the park.
    const skirt = smoothstep((x + 1) / 0.4) * smoothstep((1.5 - x) / 0.2) * smoothstep((1.3 - Math.abs(z)) / 0.35);
    return skirt * Math.max(0, back * (1 - 0.35 * smoothstep(Math.abs(z) / 1.3 - 0.4)) + 0.03 * wobble(x, z, 2.0, 0.3)) - 0.004;
  };
  const cell = Math.hypot(2.5 / cols, 2.6 / Math.floor(cols * 0.8));
  /** Under every facet of the fin within `r` of a spot, and under the flat quad that stands in for the ground. */
  const rootOf = (x: number, z: number, r: number) => {
    const reach = steps(-r - cell, r + cell, 12);
    return Math.min(...reach.flatMap((dx) => reach.map((dz) => fin(x + dx, z + dz)))) - 0.002;
  };
  const out = paint(field(fin, steps(-1, 1.5, cols), steps(-1.3, 1.3, Math.floor(cols * 0.8)), "hoodoo", FLOOR),
    (c, n) => (c.y < 0.03 && n.y > 0.9 ? "scrub" : n.y < 0.6 ? "hoodoo-dark" : "hoodoo"));
  const spires: V3[] = [[0, 0, 1]]; // the tallest at the origin: the crest
  for (let i = 1; i < nSpires; i++) spires.push([uniform(-0.6, 1), uniform(-1, 1), uniform(0.3, 0.75)]);
  for (const [x, z, tall] of spires) {
    const foot = fin(x, z), h = tall < 1 ? foot + tall * (1 - foot) : tall; // the rest rise out of the fin
    const r0 = 0.045 + 0.035 * h, cuts = [uniform(0.25, 0.45), uniform(0.6, 0.8)]; // where a harder cap steps the spire in
    const root = rootOf(x, z, r0 * 1.3), ringPts: V3[][] = []; // the bottom ring goes down into the slope
    for (let j = 0; j <= rings; j++) {
      const t = j / rings;
      let r = r0 * (1 - 0.55 * t) * (1 + 0.08 * wobble(t * 3, x + z, 4.0, 0.3));
      for (const c of cuts) r *= Math.abs(t - c) < 0.05 ? 1.18 : t > c ? 0.9 : 1; // a hard layer: fat just under it, thinner above
      ringPts.push(Array.from({ length: segs }, (_, i): V3 => [x + r * Math.cos((2 * Math.PI * i) / segs), j ? foot + (h - foot) * t : root, z + r * Math.sin((2 * Math.PI * i) / segs)]));
    }
    const spire: Poly[] = [];
    for (let j = 0; j < rings; j++) spire.push(...strip(ringPts[j + 1]!, ringPts[j]!, "hoodoo", true).map((p) => ({ ...p, pts: p.pts.reverse() })));
    spire.push({ pts: [...ringPts[rings]!].reverse(), slot: "hoodoo" });
    out.push(...paint(spire, (c) => {
      const s = (c.y - foot) / (h - foot);
      return cuts.some((cut) => Math.abs(s - cut) < 0.06) || s > 0.93 ? "hoodoo-pale" : wobble(0, c.y * 9, 2.0, 0.5) > 0.25 ? "hoodoo-dark" : "hoodoo";
    }));
  }
  return out;
}

// --- stacks -------------------------------------------------------------------------------------------------------

function stacks(budget: Budget, detail: number): Poly[] {
  const seg = Math.max(5, Math.round({ hi: 12, mid: 8, low: 6 }[budget] * detail)), n = Math.round({ hi: 62, mid: 38, low: 13 }[budget] * detail), cols = Math.round({ hi: 64, mid: 40, low: 22 }[budget] * detail);
  const rand = stream(64), uniform = (a: number, b: number) => a + (b - a) * rand();
  const ridge = (x: number, z: number) => { // down to the ground before every edge, as the hoodoos' fin is
    const skirt = smoothstep((x + 1) / 0.4) * smoothstep((1.5 - x) / 0.5) * smoothstep((1.3 - Math.abs(z)) / 0.35);
    return skirt * Math.max(0, 0.42 * smoothstep((1.2 - x) / 1.5) + 0.05 * wobble(x, z, 2.0, 0.35)) - 0.004;
  };
  const out = paint(field(ridge, steps(-1, 1.5, cols), steps(-1.3, 1.3, cols), "scrub", FLOOR), (c, n) => (n.y < 0.72 ? "rhyolite-dark" : wobble(c.x, c.z, 5.0, 0.2) > 0.1 ? "rhyolite" : "scrub"));
  const spots: V3[] = [[0, 1, 0]]; // the tallest at the origin: the crest
  for (let tries = 0; spots.length < n && tries < 4000; tries++) {
    const x = uniform(-0.55, 0.95), z = uniform(-1, 1);
    if (spots.every(([a, , b]) => Math.hypot(a - x, b - z) > 0.13)) spots.push([x, uniform(0.2, 0.44), z]);
  }
  spots.forEach(([x, tall, z], i) => {
    const w = i ? uniform(0.09, 0.15) : 0.17, foot = Math.min(...[-1, 0, 1].flatMap((a) => [-1, 0, 1].map((b) => ridge(x + a * w, z + b * w)))) - 0.01, top = i ? ridge(x, z) + tall : 1;
    out.push(...transform(stackPolys(i % 3 ? "column" : "balanced", seg, i * 3.7), ([a, y, b]) => [x + a * w, foot + y * (top - foot), z + b * w]));
  });
  return out;
}

// --- mesa ---------------------------------------------------------------------------------------------------------

function mesa(_: Budget, cols: number): Poly[] {
  const height = (x: number, z: number) => {
    // a rounded-rectangle plan with a notch on the +x shoulder; sheer walls over a talus apron
    const qx = Math.abs(x - 0.15) - 0.42, qz = Math.abs(z) - 0.6;
    let d = Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0) - 0.18; // signed distance to the cap's edge
    d += 0.05 * wobble(x, z, 6.0, 0.35);
    const notch = smoothstep(1 - Math.hypot((x - 0.55) * 2.2, z + 0.5) / 0.5) * 0.3;
    const cap = 0.98 - 0.08 * smoothstep((x - 0.3) / 0.6) + 0.015 * wobble(x, z, 1.0, 0.2), wallW = 0.08;
    let top: number;
    if (d < 0) top = cap;
    else if (d < wallW) { const t = d / wallW; top = 0.3 + (cap - 0.3) * (1 - t ** 1.6) + 0.02 * wobble(x * 0.2, z, 9.0, 0.06) * (1 - t); } // the wall: nearly vertical, fluted
    else top = 0.3 * Math.max(0, 1 - (d - wallW) / 0.7) ** 1.7; // the talus apron
    top = Math.max(0, top - notch) + 0.01 * wobble(x, z, 3.0, 0.15);
    return Math.max(0, top * smoothstep(1 - Math.hypot(x / 1.4, z / 1.3) ** 2 * 0.3)) - 0.004;
  };
  return paint(field(height, steps(-1, 1.5, cols), steps(-1.3, 1.3, Math.floor(cols * 0.9)), "cap", FLOOR), (c, n) =>
    c.y < 0.06 && n.y > 0.85 ? "scrub" : c.y < 0.3 && n.y > 0.5 ? "talus" : n.y > 0.8 && c.y > 0.6 ? "cap" : wobble(0, c.y * 8, 2.0, 0.5) > 0.2 ? "wall-dark" : "wall");
}

// --- volcano ------------------------------------------------------------------------------------------------------

function volcano(_: Budget, cols: number): Poly[] {
  const height = (x: number, z: number) => {
    const r = Math.hypot(x, z * 0.95), a = Math.atan2(z, x);
    const cone = Math.max(0, 1 - r / 1.25) ** 1.55;
    // ridges and the glacier valleys between them: eight spokes, sharper and deeper further from the crater
    const spoke = Math.cos(a * 8 + 0.4 + 0.6 * wobble(x, z, 2.0, 0.6));
    const ridges = 1 + (0.05 + 0.16 * smoothstep(r / 0.9)) * (Math.abs(spoke) ** 0.6 * Math.sign(spoke)) * smoothstep(r / 0.15) + 0.05 * wobble(x, z, 5.0, 0.22);
    const crater = -0.06 * smoothstep(1 - r / 0.08);
    return Math.max(0, cone * ridges + crater) * (1 - 0.1 * smoothstep(r / 1.1)) - 0.004;
  };
  return paint(field(height, steps(-1, 1.5, cols), steps(-1.3, 1.3, cols), "rock", FLOOR), (c, n) => {
    const valley = smoothstep(-Math.cos(Math.atan2(c.z, c.x) * 8 + 0.4) * 1.5); // 1 in a glacier valley, 0 on a ridge
    const snowline = 0.62 - 0.22 * valley + 0.04 * wobble(c.x, c.z, 4.0, 0.3); // glaciers reach further down the valleys
    if (c.y > snowline) return n.y > 0.6 ? "snow" : "snow-shade";
    if (c.y < 0.18 + 0.05 * wobble(c.x, c.z, 6.0, 0.2) && n.y > 0.7) return "forest";
    return n.y < 0.62 ? "rock-dark" : "rock";
  });
}

// --- build, budget, write -----------------------------------------------------------------------------------------

/** Foot exactly on 0 and crest exactly at 1, the same scale all round. */
function normalise(polys: Poly[]) {
  const ys = polys.flatMap((p) => p.pts.map((q) => q[1]));
  const lo = Math.min(...ys), s = 1 / (Math.max(...ys) - lo);
  return transform(polys, ([x, y, z]) => [x * s, (y - lo) * s, z * s]);
}

/** The largest detail (columns, rings, points round) whose faces fit under the budget's cap. */
function fit(build: (detail: number) => Poly[], cap: number) {
  for (let d = 1; d > 0.1; d -= 0.02) { const polys = build(d); if (triangleCount(polys) <= cap) return polys; }
  throw new Error(`nothing fits under ${cap} triangles`);
}

const PALETTES = {
  "half-dome": { granite: "#9A958C", "granite-dark": "#6A655E", streak: "#45413C", lichen: "#7A8A5A", forest: "#3F5638", talus: "#8A8478" },
  arch: { sandstone: "#C8744A", "sandstone-dark": "#9E5536", "sandstone-pale": "#E2A77C", slickrock: "#B9865E" },
  hoodoos: { hoodoo: "#D9804E", "hoodoo-pale": "#EFD6B8", "hoodoo-dark": "#A75A33", scrub: "#6B7A4A" },
  stacks: { ...RHYOLITE, scrub: "#7A8352" },
  mesa: { cap: "#E9DFCF", wall: "#B45E3C", "wall-dark": "#7E3F27", talus: "#9A7A62", scrub: "#6B7A4A" },
  volcano: { snow: "#F4F6F8", "snow-shade": "#C9D2DC", rock: "#6E6A66", "rock-dark": "#4C4845", forest: "#3F5638" },
};
export const LANDMARKS = Object.keys(PALETTES) as (keyof typeof PALETTES)[];

const BUILDS: Record<(typeof LANDMARKS)[number], (b: Budget) => Poly[]> = {
  "half-dome": (b) => halfDome(b), // its crest is already 1 high at x = 0, as the park's spec lays it out
  arch: (b) => normalise(arch(b)),
  hoodoos: (b) => normalise(fit((d) => hoodoos(b, d), CAP[b])),
  stacks: (b) => normalise(fit((d) => stacks(b, d), CAP[b])),
  mesa: (b) => normalise(fit((d) => mesa(b, Math.round({ hi: 150, mid: 96, low: 52 }[b] * d)), CAP[b])),
  volcano: (b) => normalise(fit((d) => volcano(b, Math.round({ hi: 150, mid: 96, low: 52 }[b] * d)), CAP[b])),
};

/** One landmark at one budget, as the object the GLB holds. */
export function landmark(name: (typeof LANDMARKS)[number], budget: Budget): THREE.Group {
  return toPart(name, BUILDS[name](budget), matt(PALETTES[name]), name === "half-dome" ? 55 : 50);
}

if (import.meta.main) {
  for (const name of LANDMARKS) for (const budget of BUDGET_NAMES) {
    const g = landmark(name, budget), glb = await toGlb(g);
    await Bun.write(new URL(`../public/models/landmark-${name}-${budget}.glb`, import.meta.url), glb);
    console.log(`${triangles(g)} triangles -> public/models/landmark-${name}-${budget}.glb (${Math.round(glb.byteLength / 1024)} KB)`);
  }
}

// The navy's carriers, built from one pod. A pod is an engine, a power plant and a hangar in one: an armoured shaft, a
// drive box slid in between its rails, an engine box behind that. Every pod is the same pod. Four, five or six of them
// clamp to a keel, and the same pods move to make three shapes. From above, count the tails: one is a destroyer
// carrier, two a command carrier, three a super carrier. All in metres; the pod is 1,600 long.
import { Kit, type Plating, type Quad, away, on, push, sub4 } from "./kit.ts";
import { beam, bridge, drive, guard, hangar, lance, mast, radiator, rib, truss, turret } from "./parts.ts";

const BIG: Plating = { size: [74, 25], thick: [1.6, 6.5], gap: 0.6, bevel: 0.8, open: 0.02 };
const MID: Plating = { size: [44, 16], thick: [1.2, 4.5], gap: 0.45, bevel: 0.6, open: 0.03 };
const BELT: Plating = { size: [112, 38], thick: [2.5, 9], gap: 0.8, bevel: 1.2, open: 0.008 };
const BLUE: Plating = { ...BIG, coat: "band" };

/** Half a pod's width and height, and where along it the clamps go on. */
const A = 150, B = 125, FORE = 572, AFT = -55;
export const SIDES = ["up", "down", "port", "starboard"] as const;
export type Side = (typeof SIDES)[number];

/** A patch of one of a pod's four faces: `x0` to `x1` along it, `v0` to `v1` across it, `h` further out than the skin. */
const patch = (s: Side, x0: number, x1: number, v0: number, v1: number, h = 0): Quad => {
  const c = (x: number, v: number) => (s === "up" ? [x, B + h, v] : s === "down" ? [x, -B - h, v] : [x, v, (A + h) * (s === "port" ? -1 : 1)]) as [number, number, number];
  return away([c(x0, v0), c(x1, v0), c(x1, v1), c(x0, v1)], [(x0 + x1) / 2, 0, 0]);
};

/** A sunk gallery: a plated wall with its decks of lit ports. */
function gallery(k: Kit, q: Quad, deep: number) {
  const wall = push(k.well(q, deep), deep * 0.5), decks = Math.max(2, Math.round(k.frame(wall).h / 6.5));
  k.plates(wall, { ...MID, size: [30, 9], thick: [0.4, 1.2], bevel: 0.2, gap: 0.25 }); k.ports(push(wall, 1.1), decks, 3.6, 0.5, [1.7, 0.9]);
}

/** One of the shaft's four hangars: shut behind two leaves of armour, or open with the leaves swung out. */
function bay(k: Kit, s: Side, open: boolean) {
  const [v0, v1] = s === "up" || s === "down" ? [-88, 88] : [-74, 30], q = patch(s, 26, 520, v0, v1), f = k.frame(q);
  if (!open) {
    k.quad("dark", q);
    for (const [a, b] of [[0, 0.485], [0.515, 1]] as const) for (let i = 0; i < 3; i++) k.slab(sub4(q, (i + 0.012) / 3, (i + 0.988) / 3, a, b), 9, 5, { ...BELT, size: [84, 30], thick: [1.6, 5] });
    return;
  }
  hangar(k, q, 52);
  for (const [t, way] of [[0, -1], [1, 1]] as const) for (let i = 0; i < 3; i++) {
    const a = on(q, (i + 0.012) / 3, t), b = on(q, (i + 0.988) / 3, t), l = (v1 - v0) * 0.485, d = [0, 1, 2].map((n) => f.n[n]! * 0.94 + f.v[n]! * way * 0.34), up = (p: readonly number[], r: number) => [0, 1, 2].map((n) => p[n]! + d[n]! * r + f.v[n]! * way * 3) as unknown as [number, number, number];
    const leaf: Quad = [up(a, 4), up(b, 4), up(b, l), up(a, l)], out = [0, 1, 2].map((n) => on(leaf, 0.5, 0.5)[n]! - f.v[n]! * way * 50) as unknown as [number, number, number];
    const skin = push(away(leaf, out), 5), back = push(away(leaf, out), -3); k.plates(skin, BLUE); const inside = away([back[1], back[0], back[3], back[2]], [0, 1, 2].map((n) => on(leaf, 0.5, 0.5)[n]! + f.v[n]! * way * 50) as unknown as [number, number, number]); k.plates(inside, { ...MID, coat: "dark", open: 0.12 });
    for (let e = 0; e < 4; e++) { const g = (e + 1) % 4; k.quad("armour", away([skin[e]!, skin[g]!, back[g]!, back[e]!], on(leaf, 0.5, 0.5))); }
  }
}


/** The pod. `open`: the hangars standing open. `apart`: its boxes pulled out of the shaft, to show how it goes together. */
export function pod(k: Kit, open: readonly Side[] = [], apart = false) {
  const flat = (j: number) => j % 2 === 0;
  // The shaft: a square tube with its corners cut, a blunt nose, and a proud ring at each end of the hangars for the clamps.
  k.hull([rib(-110, 0, 0, 2 * A, 2 * B, 46, 42), rib(735, 0, 0, 2 * A, 2 * B, 46, 42)], (q, _, j) => { if (!flat(j)) k.plates(q, BIG); });
  k.hull([rib(735, 0, 0, 2 * A, 2 * B, 46, 42), rib(800, 0, 0, 196, 150, 34, 30)], (q) => k.plates(q, { ...BLUE, size: [60, 26] }), false);
  k.plates(away([[800, -70, -90], [800, -70, 90], [800, 70, 90], [800, 70, -90]], [0, 0, 0]), { ...BIG, coat: "dark" }); k.slab(away([[802, -44, -62], [802, -44, 62], [802, 44, 62], [802, 44, -62]], [0, 0, 0]), 9, 9, BIG);
  for (const x of [FORE, AFT]) {
    const ring = [rib(x - 34, 0, 0, 2 * A, 2 * B, 46, 42), rib(x - 24, 0, 0, 2 * A + 28, 2 * B + 28, 52, 48), rib(x + 24, 0, 0, 2 * A + 28, 2 * B + 28, 52, 48), rib(x + 34, 0, 0, 2 * A, 2 * B, 46, 42)];
    k.hull(ring, (q, i, j) => { k.plates(q, i === 1 ? { ...BLUE, size: [48, 34] } : MID); if (i === 1 && flat(j)) k.works(push(sub4(q, 0.2, 0.8, 0.3, 0.7), 5), 0.9, 6, "metal"); }, false);
  }
  for (const s of SIDES) {
    const v = s === "up" || s === "down" ? A - 46 : B - 42, deck = v > 100;
    k.plates(patch(s, FORE + 34, 735, -v, v), BIG); k.plates(patch(s, -110, AFT - 34, -v, v), BIG);
    if (deck) { k.plates(patch(s, AFT + 34, FORE - 34, -v, -88), MID); k.plates(patch(s, AFT + 34, FORE - 34, 88, v), MID); }
    else { k.plates(patch(s, AFT + 34, FORE - 34, -v, -74), MID); k.plates(patch(s, AFT + 34, FORE - 34, 30, 40), MID); k.plates(patch(s, AFT + 34, FORE - 34, 72, v), MID); gallery(k, patch(s, AFT + 34, FORE - 34, 40, 72), 12); }
    k.plates(patch(s, AFT + 34, 26, deck ? -88 : -74, deck ? 88 : 30), MID); k.plates(patch(s, 520, FORE - 34, deck ? -88 : -74, deck ? 88 : 30), MID);
    bay(k, s, open.includes(s));
  }
  turret(k, 668, B, 0, 46); turret(k, 668, -B, 0, 46, 0, 0.05, true); k.both(() => { for (const x of [690, -92]) for (const u of [1, -1] as const) guard(k, [x, u * 100, 132], 10, u); });
  // Four rails run aft from the shaft. The boxes ride between them.
  k.heat = 0.1; for (const y of [1, -1]) for (const z of [1, -1]) beam(k, [-108, y * (B - (y > 0 ? 0 : 38)), z * (A - 20)], [-640, y * (B - (y > 0 ? 0 : 38)), z * (A - 20)], 40, 38);
  k.works([[-111, -B + 30, -A + 30], [-111, -B + 30, A - 30], [-111, B - 30, A - 30], [-111, B - 30, -A + 30]], 0.95, 12);

  // The drive box: the power plant, radiators on all four faces.
  k.at(apart ? -640 : 0, 0, 0, () => {
    const a = A - 24, b = B - 24, x0 = -334, x1 = -136, c = -235;
    for (const y of [1, -1]) radiator(k, away([[x0, y * b, -a + 18], [x1, y * b, -a + 18], [x1, y * b, a - 18], [x0, y * b, a - 18]], [c, 0, 0]), 10, 0.5);
    for (const z of [1, -1]) radiator(k, away([[x0, -b + 18, z * a], [x1, -b + 18, z * a], [x1, b - 18, z * a], [x0, b - 18, z * a]], [c, 0, 0]), 10, 0.5);
    k.heat = 0.15; for (const x of [x0, x1]) { for (const y of [1, -1]) k.block("armour", x, y * (b - 4), 0, 16, 16, 2 * a - 22, 2); for (const z of [1, -1]) k.block("armour", x, 0, z * (a - 4), 16, 2 * b, 16, 2); }
    for (const [x, s] of [[x0, -1], [x1, 1]] as const) { const e: Quad = [[x, -b + 8, -a + 8], [x, -b + 8, a - 8], [x, b - 8, a - 8], [x, b - 8, -a + 8]]; k.works(away(e, [c, 0, 0]), 0.95, 14); k.lathe("metal", [x, 0, 0], [s, 0, 0], [[0, 62], [10, 62], [14, 54], [14, 0]], 32); }
  });
  // The engine box: the thrust frame and its fuel, one great bell and four small ones to steer by.
  k.at(apart ? -1010 : 0, 0, 0, () => {
    const x0 = -640, x1 = -356, c = -500, a = A - 3, b = B - 3, q = [away([[x0, b, -a + 42], [x1, b, -a + 42], [x1, b, a - 42], [x0, b, a - 42]], [c, 0, 0]), away([[x0, -b, -a + 42], [x1, -b, -a + 42], [x1, -b, a - 42], [x0, -b, a - 42]], [c, 0, 0]), ...[1, -1].map((z) => away([[x0, -b + 40, z * a], [x1, -b + 40, z * a], [x1, b - 40, z * a], [x0, b - 40, z * a]], [c, 0, 0]))];
    k.hull([rib(x0 + 2, 0, 0, 2 * a - 4, 2 * b - 4, 46, 44), rib(x1 - 2, 0, 0, 2 * a - 4, 2 * b - 4, 46, 44)], (f) => k.works(f, 0.9, 16));
    k.heat = 0.24; for (const f of q) { k.plates(f, BIG); k.slab(push(sub4(f, 0.08, 0.92, 0.1, 0.9), 5), 13, 12, { ...BELT, band: 0 }); } k.sign(push(q[0]!, 19), 2, 19, 13, 0.14, 0.2, 11); for (const f of q.slice(2)) k.sign(push(f, 19), 8, 14, 26, 0.14, 0.38, 11);
    k.heat = 0.3; k.works([[x0 - 2, -b, -a], [x0 - 2, -b, a], [x0 - 2, b, a], [x0 - 2, b, -a]], 0.9, 18); k.heat = 0;
    drive(k, x0 - 4, 0, 0, 94); for (const y of [1, -1]) for (const z of [1, -1]) drive(k, x0 - 8, y * 94, z * 118, 19);
  });
}

/** The command hull: the bridge, the crew and the one long gun. The only part of a carrier that isn't a pod. `x`: its middle. */
function head(k: Kit, x: number, y: number) {
  k.at(x, y, 0, () => {
    k.hull([rib(-290, 0, 0, 130, 70), rib(-230, 0, 0, 200, 118), rib(120, 0, 0, 200, 118), rib(250, -8, 0, 150, 84), rib(290, -18, 0, 84, 44)], (q, i, j) => {
      if (i === 1 && (j === 2 || j === 6)) { k.plates(sub4(q, 0, 1, 0, 0.2), MID); k.plates(sub4(q, 0, 1, 0.8, 1), MID); return gallery(k, sub4(q, 0, 1, 0.2, 0.8), 7); }
      k.plates(q, i === 2 && j % 4 !== 0 ? { ...BLUE, size: [44, 16] } : MID);
    });
    bridge(k, 150, 52, 0, 150, 78, 118); mast(k, 88, 100, 28, 105); mast(k, 84, 100, -30, 70); lance(k, -200, 520, -82, 0, 25);
    k.both(() => { guard(k, [60, 50, 84], 9); guard(k, [-190, -50, 74], 9, -1); });
  });
}

export type Place = { x: number; y: number; z: number; /** Nose in or out, radians. */ yaw: number; open: readonly Side[] };
export const SHAPES = ["racer", "catamaran", "deck"] as const;
export type Shape = (typeof SHAPES)[number];
/** The lower row rides this far aft of the upper, so its engine boxes show past the row above. */
const BACK = 480;

/** Where each pod sits. Three above; the rest below and set back: one on the middle line, or two, or three. */
export function places(n: 4 | 5 | 6, shape: Shape): Place[] {
  const wide = { racer: 334, catamaran: 420, deck: 760 }[shape], up = shape === "deck" ? 270 : 152, at = shape === "racer" ? -650 : 0;
  const low = { 4: [0], 5: [-0.5, 0.5], 6: [-1, 0, 1] }[n];
  const outer = (z: number): Side[] => (z ? [z > 0 ? "starboard" : "port"] : []), lower = low.map((a): Place => ({ x: at - BACK, y: -up, z: a * wide, yaw: 0, open: shape === "deck" ? ["down", ...outer(a)] : [] }));
  // A racer's outer two go ahead and pull, noses in a little so their fire passes clear of the pods they tow.
  const upper = [-1, 0, 1].map((a): Place => (shape === "racer" && a ? { x: 1000, y: 0, z: a * 730, yaw: a * 0.06, open: [] } : { x: at, y: up, z: a * wide, yaw: 0, open: shape === "deck" ? ["up", ...outer(a)] : [] }));
  return [...upper, ...lower];
}

/** Everything that isn't a pod: the keel, the arms from it to each pod's two clamps, and the command hull. */
export function frame(k: Kit, n: 4 | 5 | 6, shape: Shape) {
  const all = places(n, shape), towed = all.filter((p) => p.yaw === 0), racer = shape === "racer", x0 = Math.min(...towed.map((p) => p.x)) + AFT - 60, x1 = racer ? 230 : 700;
  beam(k, [x0, 24, 0], [x1, 24, 0], 74, 48, "dark");
  for (const p of towed) for (const c of [FORE, AFT]) {
    const x = p.x + c, s = Math.sign(p.y), foot = p.y - s * (B + 8);
    if (p.z) beam(k, [x, 23, Math.sign(p.z) * 30], [x, 23, p.z + Math.sign(p.z) * 40], 56, 46);
    if (Math.abs(foot) > 60) { for (const d of [-34, 34]) beam(k, [x, 0, p.z + d], [x, foot, p.z + d], 26, 34); k.block("dark", x, foot - s * 8, p.z, 62, 16, 120, 3); }
  }
  if (racer) {
    // In tension, so it can be thin: a yoke to the pullers' after clamps, long stays to the fore ones.
    beam(k, [935, 26, -600], [935, 26, 600], 48, 46);
    truss(k, 200, 940, 0, 40, 60, 14);
    k.both(() => { for (const y of [34, -34]) { k.tube("metal", [250, y, 40], [928, y, 575], 7, 7, 10); k.tube("metal", [960, y, 60], [1560, y, 552], 6, 6, 10); k.tube("metal", [-60, y, 60], [928, y, 580], 5, 5, 10); } k.block("dark", 935, 0, 592, 90, 90, 40, 4); });
  }
  head(k, racer ? 560 : 760, shape === "catamaran" ? -88 : racer ? -86 : -2);
}

export const CARRIERS = { destroyer: 4, command: 5, super: 6 } as const;
export type Carrier = keyof typeof CARRIERS;

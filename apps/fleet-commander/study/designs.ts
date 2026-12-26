// The navy's ships, and the pod they share. A pod is an engine, a power plant and a hangar in one: an armoured shaft, a
// drive box slid in between its rails, an engine box behind that. A capital ship is an armoured wedge that is mostly
// empty bays, and pods slot into them; a smaller ship is one pod with its guns, dishes or tanks clamped on. All in metres.
import { Kit, type P, type Plating, type Quad, away, on, push, sub4 } from "./kit.ts";
import { beam, bridge, chined, drive, guard, hangar, lance, mast, radiator, rib, truss, turret } from "./parts.ts";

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

/** A small ship's command cabin: the bridge and the crew, about (`x`, `y`). */
function head(k: Kit, x: number, y: number) {
  k.at(x, y, 0, () => {
    k.hull([rib(-290, 0, 0, 130, 70), rib(-230, 0, 0, 200, 118), rib(120, 0, 0, 200, 118), rib(250, -8, 0, 150, 84), rib(290, -18, 0, 84, 44)], (q, i, j) => {
      if (i === 1 && (j === 2 || j === 6)) { k.plates(sub4(q, 0, 1, 0, 0.2), MID); k.plates(sub4(q, 0, 1, 0.8, 1), MID); return gallery(k, sub4(q, 0, 1, 0.2, 0.8), 7); }
      k.plates(q, i === 2 && j % 4 !== 0 ? { ...BLUE, size: [44, 16] } : MID);
    });
    bridge(k, 150, 52, 0, 150, 78, 118); mast(k, 88, 100, 28, 105); mast(k, 84, 100, -30, 70);
    k.both(() => { guard(k, [60, 50, 84], 9); guard(k, [-190, -50, 74], 9, -1); });
  });
}

/** How big the pod is built, and half the width of the bay it slots into. */
export const SCALE = 0.72;
const HW = 114, PITCH = 252, DEEP = 1085, STAGGER = 520, SLOPE = 0.28, DECK = 0.93;
/** The pod at its real size, 1,150 m, with full-size plates and ports on it. */
export const sized = (k: Kit, f: () => void) => { const was = k.unit; k.unit = SCALE; k.at(0, 0, 0, f, [0, 0, 0], SCALE); k.unit = was; };

export const HULLS = { destroyer: 4, command: 5, super: 6 } as const;
export type Hull = keyof typeof HULLS;
export const LOADS = ["empty", "part", "full"] as const;
export type Load = (typeof LOADS)[number];

/** A hull's lines: a wedge with `n` bays let into its stern, the inner ones further forward. x is 0 at the stern of the outermost. */
function lines(n: number) {
  const z = Array.from({ length: n }, (_, i) => (i - (n - 1) / 2) * PITCH), far = z[n - 1]!, apex = (far + HW + 18) / DECK / SLOPE + DEEP, nose = apex - 150;
  const stern = (at: number) => Math.round((far - Math.abs(at)) / PITCH) * STAGGER;
  return { z, far, apex, nose, stern, front: (at: number) => stern(at) + DEEP, mid: nose / 2, wide: (x: number) => SLOPE * (apex - x), top: (x: number) => 160 - (100 * x) / nose };
}

/** Where the pods go: middle of each, and whether that bay is filled. Loads stay even, so she still flies straight. */
export function bays(size: Hull, load: Load) {
  const n = HULLS[size], l = lines(n), out = (z: number) => Math.round(Math.abs(z) / PITCH - (n % 2 ? 0 : 0.5));
  return l.z.map((z) => ({ x: l.front(z) - 594 - l.mid, y: 0, z, full: load === "full" || (load === "part" && (n === 5 ? out(z) !== 1 : out(z) === 1)) }));
}

/** A face with a gallery sunk across its middle. */
const sunk = (k: Kit, q: Quad, deep: number) => { k.plates(sub4(q, 0, 1, 0, 0.34), MID); k.plates(sub4(q, 0, 1, 0.7, 1), MID); gallery(k, sub4(q, 0, 1, 0.34, 0.7), deep); };

/** The citadel: two raked storeys on the deck, the bridge at their front. `x` its middle. */
function citadel(k: Kit, x: number, y: number, l: number, w: number, storey = 74) {
  const one = [chined(x - l * 0.56, [w * 0.3, y + 10, w * 0.34, y, w * 0.36, y - 20]), chined(x - l * 0.46, [w * 0.36, y + storey, w * 0.47, y + storey * 0.4, w * 0.5, y - 20]), chined(x + l * 0.36, [w * 0.34, y + storey, w * 0.46, y + storey * 0.4, w * 0.5, y - 20]), chined(x + l * 0.52, [w * 0.2, y + 12, w * 0.24, y, w * 0.26, y - 20])];
  k.hull(one, (q, i, j) => { if (j === 3) return; if (i === 1 && (j === 1 || j === 5)) return sunk(k, q, 7); k.plates(q, i === 1 && j === 0 ? { ...MID, coat: "band" } : MID); });
  const t = y + storey, two = [chined(x - l * 0.3, [w * 0.16, t + 8, w * 0.2, t, w * 0.2, t - 10]), chined(x - l * 0.22, [w * 0.22, t + storey * 0.7, w * 0.29, t + 14, w * 0.29, t - 10]), chined(x + l * 0.16, [w * 0.2, t + storey * 0.7, w * 0.27, t + 14, w * 0.27, t - 10]), chined(x + l * 0.3, [w * 0.1, t + 10, w * 0.14, t, w * 0.14, t - 10])];
  k.hull(two, (q, i, j) => { if (j === 3) return; if (i === 1 && (j === 1 || j === 5)) return sunk(k, q, 5); k.plates(q, MID); });
  bridge(k, x + l * 0.04, t + storey * 0.7, 0, w * 0.4, storey * 0.95, w * 0.5); mast(k, x - l * 0.13, t + storey * 0.7, w * 0.1, storey * 2.3); mast(k, x - l * 0.2, t + storey * 0.7, -w * 0.12, storey * 1.6);
}

/** A capital ship: an armoured wedge that is mostly open bays. Each bay is a slot clean through her, open above, below and
 *  aft, so a pod's hangars can still open up and down and its engine fires out of the stern. On her own she can only creep. */
export function hull(k: Kit, size: Hull) {
  const n = HULLS[size], l = lines(n), wide = n % 2 ? [0] : [], inside: P = [l.nose * 0.4, 0, 0];
  const tip = (z: number) => Math.min(l.nose, l.apex - z / (DECK * SLOPE)), blunt = DECK * SLOPE * 150;
  // Strips of deck from the middle line out: walls between bays run to the stern, the rest start where a bay ends.
  type Strip = { z0: number; z1: number; x0: number; wall: boolean };
  const strips: Strip[] = [], add = (z0: number, z1: number, x0: number, wall: boolean) => { for (const [a, b] of z0 < blunt && z1 > blunt ? [[z0, blunt], [blunt, z1]] : [[z0, z1]]) strips.push({ z0: a!, z1: b!, x0, wall }); };
  const mine = l.z.filter((z) => z >= 0);
  if (wide.length) add(0, HW, l.front(0), false); else add(0, PITCH / 2 - HW, l.stern(mine[0]!) - 30, true);
  mine.forEach((z, i) => { if (z) add(z - HW, z + HW, l.front(z), false); const next = mine[i + 1]; if (next !== undefined) add(z + HW, next - HW, l.stern(next) + 40, true); });
  const cheek = l.far + HW, aft = -40;
  k.at(-l.mid, 0, 0, () => {
    k.both(() => { for (const up of [1, -1] as const) {
      const p = (x: number, z: number, y = l.top(x)): P => [x, up * y, z], face = (a: P, b: P, c: P, d: P) => away([a, b, c, d], inside);
      for (const s of strips) {
        const q = face(p(s.x0, s.z0), p(tip(s.z0), s.z0), p(tip(s.z1), s.z1), p(s.x0, s.z1)), flip = q[0][0] > q[1][0], cut = (a: number, b: number, c = 0, d = 1) => (flip ? sub4(q, 1 - b, 1 - a, c, d) : sub4(q, a, b, c, d));
        if (s.wall) {
          const t = Math.min(0.9, (l.front(s.z0) - s.x0) / (tip(s.z0) - s.x0)); k.plates(cut(0, t), { ...BLUE, size: [60, 24] }); k.plates(cut(t, 1), BIG);
          for (let i = 1; i < 19; i++) k.block("lamp", s.x0 + ((l.front(s.z0) - s.x0) * i) / 19, up * (l.top(s.x0 + ((l.front(s.z0) - s.x0) * i) / 19) + 5), (s.z0 + s.z1) / 2, 3, 3, 3);
        } else {
          k.plates(cut(0, 0.05), { ...BLUE, size: [40, 30] }); k.plates(cut(0.05, 0.86), BIG); k.plates(cut(0.86, 1), BLUE);
          if (s.z1 - s.z0 > 60) { k.slab(push(cut(0.09, 0.44, 0.07, 0.93), 5), 8, 14, BELT); k.slab(push(cut(0.47, 0.8, 0.07, 0.93), 5), 8, 14, BELT); }
        }
      }
      // The cheek: from the last bay out to the deck's edge, narrowing to nothing.
      const e0 = DECK * l.wide(aft), q = face(p(aft, cheek), p(tip(cheek), cheek), p(tip(cheek), cheek), p(aft, e0)); k.plates(q, BIG);
      const w = e0 - cheek, armour = face(p(aft + 90, cheek + 26), p(tip(cheek) - 520, cheek + 26), p(tip(cheek) - 520, DECK * l.wide(tip(cheek) - 520) - 22), p(aft + 90, DECK * l.wide(aft + 90) - 26)); k.slab(push(armour, 5), 15, 14, BELT);
      for (const x of [240, 560]) turret(k, x, up * (l.top(x) + 18), cheek + w * (0.5 - x / 4200), 42, 0, 0.06, up < 0);
      for (const t of [0.42, 0.62]) { const x = l.nose * t, z = DECK * l.wide(x) * 0.62; if (x > l.front(z) + 60) turret(k, x, up * (l.top(x) + 16), z, 40, 0, 0.06, up < 0); }
      // The side: a steep belt of armour from deck to chine, with the crew's lit decks sunk in it.
      const side = (a: number, b: number, c: number, d: number) => { const at = (x: number, t: number): P => { const y = l.top(x), o = l.wide(x); return [x, up * (7 + (y - 7) * t), o * (1 + (DECK - 1) * t)]; }; return away([at(a, c), at(b, c), at(b, d), at(a, d)], [(a + b) / 2, 0, 0]); };
      const parts = 5; for (let i = 0; i < parts; i++) { const a = aft + ((l.nose - aft) * i) / parts, b = aft + ((l.nose - aft) * (i + 1)) / parts; k.plates(side(a, b, 0, 0.4), i === parts - 1 ? BLUE : BELT); if (i < 3) gallery(k, side(a, b, 0.4, 0.6), 12); else k.plates(side(a, b, 0.4, 0.6), BIG); k.plates(side(a, b, 0.6, 1), i === parts - 1 ? BLUE : BIG); }
      for (let i = 0; i < 7; i++) { const x = 160 + ((l.nose - 500) * i) / 7; guard(k, [x, up * (l.top(x) - 4), DECK * l.wide(x) - 14], 11, up); }
      if (up > 0) { k.sign(push(q, 9), 8, 14, 44, 0.1, 0.12, 14); }
    }
    // The stern of the cheek, with the hull's own small drive; the chine between the two belts; the blunt nose.
    const T = l.top(aft), e0 = DECK * l.wide(aft); k.heat = 0.25; k.works(away([[aft, -T, cheek], [aft, -T, e0], [aft, T, e0], [aft, T, cheek]], inside), 0.9, 16); k.works(away([[aft, T, e0], [aft, 0, l.wide(aft)], [aft, 0, l.wide(aft)], [aft, -T, e0]], inside), 0.8, 8); k.heat = 0;
    drive(k, aft - 6, 0, (cheek + e0) / 2, 62);
    k.quad("dark", away([[aft, 7, l.wide(aft)], [l.nose, 7, l.wide(l.nose)], [l.nose, -7, l.wide(l.nose)], [aft, -7, l.wide(aft)]], inside));
    { const t = l.top(l.nose), z = blunt; k.plates(away([[l.nose, -t, 0], [l.nose, -t, z], [l.nose, t, z], [l.nose, t, 0]], inside), { ...MID, coat: "dark" }); k.plates(away([[l.nose, t, z], [l.nose, 0, l.wide(l.nose)], [l.nose, 0, l.wide(l.nose)], [l.nose, -t, z]], inside), MID); }
    // Inside the bays: rails and lit walkways on the walls, a docking ring at the head.
    for (const s of strips) if (s.wall) { const t = l.top(s.x0); k.plates(away([[s.x0, -t, s.z0], [s.x0, -t, s.z1], [s.x0, t, s.z1], [s.x0, t, s.z0]], inside), MID); }
    mine.forEach((z) => { for (const o of z ? [1, -1] : [1]) {
      const at = z + o * HW, next = z + o * PITCH, x0 = Math.abs(next) > l.far + 1 ? aft : Math.abs(next) < 1 && !z ? l.stern(z) : o > 0 ? l.stern(next) + 40 : z - PITCH / 2 < 1 ? l.stern(z) - 30 : l.stern(z) + 40, x1 = l.front(z), t0 = l.top(x0), t1 = l.top(x1), c: P = [(x0 + x1) / 2, 0, at + o * 50];
      const band = (a: number, b: number) => away([[x0, t0 * a, at], [x1, t1 * a, at], [x1, t1 * b, at], [x0, t0 * b, at]], c);
      k.plates(band(-1, -0.5), MID); k.works(band(-0.5, -0.18), 0.7, 5); gallery(k, band(-0.18, 0.14), 6); k.works(band(0.14, 0.5), 0.7, 5); k.plates(band(0.5, 1), MID);
    }
      const x1 = l.front(z), t = l.top(x1), head = away([[x1, -t, z - HW], [x1, -t, z + HW], [x1, t, z + HW], [x1, t, z - HW]], [x1 + 90, 0, z]);
      if (z || wide.length) { k.works(head, 0.7, 9); k.lathe("metal", [x1 - 2, 0, z], [-1, 0, 0], [[0, 58], [9, 58], [12, 50], [12, 0]], 36); }
    });
  });
  });
  // Cradles under every bay: what a pod's two clamps come down on, and all there is in an empty one.
  for (const b of bays(size, "empty")) for (const x of [FORE * SCALE, AFT * SCALE, -400]) for (const up of [1, -1]) if (up < 0 || x > 0) k.block(up < 0 ? "armour" : "dark", b.x + x + (up > 0 ? 170 : 0), up * (l.top(b.x + x + l.mid) - 8), b.z, up < 0 ? 40 : 16, 16, 2 * HW + 4, 2);
  const x = l.front(l.z[Math.floor(n / 2)]!) + 360 - l.mid; citadel(k, x, l.top(x + l.mid) + 8, 470, 300, 58);
  lance(k, l.nose - l.mid - 420, l.nose - l.mid + 190, -l.top(l.nose) - 26, 0, 24);
}

export const SMALL = ["escort", "support", "supply"] as const;
export type Small = (typeof SMALL)[number];
/** A smaller ship: one pod, with everything else clamped to its two rings. */
export function fit(k: Kit, kind: Small) {
  const fore = FORE * SCALE, aft = AFT * SCALE, top = (B + 14) * SCALE, out = (A + 14) * SCALE;
  const cabin = (x: number) => { for (const c of [x - 70, x + 60]) k.block("dark", c, top + 6, 0, 36, 50, 90, 3); k.at(x, top + 62, 0, () => head(k, 0, 0), [0, 0, 0], 0.6); };
  if (kind === "escort") {
    cabin(170); lance(k, -260, 860, -top - 44, 0, 24); for (const x of [fore, aft]) k.block("armour", x, -top - 16, 0, 60, 40, 70, 4);
    k.both(() => {
      beam(k, [fore, 20, out - 14], [fore, 20, out + 70], 62, 40); beam(k, [aft, 20, out - 14], [aft, 20, out + 60], 62, 40);
      const z = out + 120; k.hull([rib(fore - 200, 0, z, 60, 50), rib(fore - 150, 0, z, 118, 92), rib(fore + 110, 0, z, 118, 92), rib(fore + 190, 0, z, 54, 40)], (q, i) => k.plates(q, i === 2 ? { ...BLUE, size: [44, 16] } : MID)); turret(k, fore - 20, 47, z, 46); turret(k, fore - 20, -47, z, 46, 0, 0.05, true); guard(k, [fore + 82, 44, z], 10);
      k.hull([rib(aft - 310, 0, z - 8, 112, 104), rib(aft + 40, 0, z - 8, 112, 104), rib(aft + 110, 0, z - 8, 56, 48)], (q, i, j) => (i === 0 && j === 6 ? k.slab(q, 9, 8, BIG) : k.plates(q, MID))); drive(k, aft - 308, 0, z - 8, 48);
    });
  } else if (kind === "support") {
    cabin(aft + 60); k.tube("dark", [fore - 30, top, 0], [fore - 30, top + 130, 0], 20, 14, 16); const bowl: [number, number][] = [[0, 14], [14, 60], [38, 108], [74, 150], [108, 172]];
    k.lathe("armour", [fore - 40, top + 150, 0], [0.8, 0.6, 0], bowl, 56, true); k.lathe("dark", [fore - 43, top + 148, 0], [0.8, 0.6, 0], bowl.map(([a, r]) => [a, r + 2] as [number, number]), 56); const eye: P = [fore - 40 + 0.8 * 175, top + 150 + 0.6 * 175, 0];
    for (const a of [0, 2.1, 4.2]) k.tube("metal", [fore - 40 + 0.8 * 106 - 0.6 * 168 * Math.cos(a), top + 150 + 0.6 * 106 + 0.8 * 168 * Math.cos(a), 168 * Math.sin(a)], eye, 2.2, 2.2, 8); k.lathe("dark", eye, [0.8, 0.6, 0], [[-12, 0], [-12, 9], [10, 9], [10, 0]], 16);
    k.both(() => {
      beam(k, [aft, 16, out - 14], [aft, 16, out + 420], 34, 30); for (let i = 0; i < 4; i++) { const z = out + 48 + i * 98, q: Quad = [[aft - 170, 4, z], [aft + 170, 4, z], [aft + 170, 4, z + 88], [aft - 170, 4, z + 88]]; for (const up of [1, -1]) k.plates(away(push(q, up * 3), [aft, 0, z + 44]), { size: [42, 21], thick: [0.6, 1.4], gap: 0.8, bevel: 0.3, coat: "band", open: 0 }); }
      beam(k, [fore, 10, out - 14], [fore, 10, out + 60], 50, 36); k.block("armour", fore, 10, out + 66, 90, 74, 60, 5); beam(k, [fore, 10, out + 70], [fore + 250, 60, out + 130], 20, 20); beam(k, [fore + 250, 60, out + 130], [fore + 430, -30, out + 40], 16, 16); k.block("dark", fore + 432, -32, out + 38, 40, 26, 34, 4);
      mast(k, aft - 150, top - 10, 60, 170); guard(k, [fore + 90, 70, 84], 10);
    });
  } else {
    cabin(fore - 40);
    k.both(() => { for (const y of [66, -66]) { for (let i = 0; i < 2; i++) { const x = -300 + i * 390, z = out + 72; k.lathe(i ? "armour" : "metal", [x, y, z], [1, 0, 0], [[0, 8], [14, 40], [36, 62], [314, 62], [336, 40], [350, 8]], 40); for (const o of [70, 175, 280]) k.lathe("band", [x + o - 8, y, z], [1, 0, 0], [[0, 62], [0, 65], [16, 65], [16, 62]], 40); } }
      for (const x of [fore + 40, 60, aft - 280]) { beam(k, [x, 12, out - 40], [x, 12, out + 150], 24, 24); for (const y of [1, -1]) k.block("armour", x, y * 66, out + 142, 22, 116, 14, 3); }
      truss(k, -330, 470, 0, 34, 34, 10); guard(k, [fore + 90, 70, 84], 10);
    });
    for (let i = 0; i < 3; i++) k.lathe("armour", [-190 + i * 150, -top - 74, 0], [0, 1, 0], [[-66, 0], [-60, 28], [-40, 52], [0, 66], [40, 52], [60, 28], [66, 0]], 40); for (const z of [40, -40]) k.block("dark", -40, -top - 8, z, 440, 14, 14, 2);
  }
}

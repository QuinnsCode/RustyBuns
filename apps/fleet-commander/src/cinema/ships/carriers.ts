// The navy's two film carriers, and the pod they share. A pod is an engine, a power plant and a hangar in one: an armoured
// shaft, a drive box slid in between its rails, an engine box behind that. A carrier is a wedge of armour that is mostly
// open bays, and pods slot into them. The owner loves these two as they are: shapes and places come from the design he
// approved, and only how they are made and finished is new. Drawn in the lines of `specs.ts`, then scaled to her length.
import { type Kit, type P, type Plating, type Quad, away, on, push, sub4 } from "./kit.ts";
import { beam, bridge, chined, drive, hangar, lance, mast, radiator, rib } from "./parts.ts";
import { AFT, CREEP, DECK, HW, type Hull, PITCH, POD, SLOPE, lines, scaleOf } from "./specs.ts";

const BIG: Plating = { size: [62, 34], thick: [1.2, 3.6], gap: 0.55, bevel: 0.45, open: 0.015 };
const MID: Plating = { size: [34, 19], thick: [0.8, 2.4], gap: 0.4, bevel: 0.35, open: 0.02 };
const BELT: Plating = { size: [84, 46], thick: [1.8, 4.6], gap: 0.8, bevel: 0.7, open: 0.004, cut: 0.3 };
const BLUE: Plating = { ...BIG, coat: "band" };

const { a: A, b: B, fore: FORE, aft: BACK } = POD;
const SIDES = ["up", "down", "port", "starboard"] as const;
type Side = (typeof SIDES)[number];
/** A patch of one of a pod's four faces: `x0` to `x1` along it, `v0` to `v1` across it, `h` further out than the skin. */
const patch = (s: Side, x0: number, x1: number, v0: number, v1: number, h = 0): Quad => {
  const c = (x: number, v: number): P => (s === "up" ? [x, B + h, v] : s === "down" ? [x, -B - h, v] : [x, v, (A + h) * (s === "port" ? -1 : 1)]);
  return away([c(x0, v0), c(x1, v0), c(x1, v1), c(x0, v1)], [(x0 + x1) / 2, 0, 0]);
};

/** A sunk gallery: a plated wall down in a slot, with its decks of lit ports. */
function gallery(k: Kit, q: Quad, deep: number) {
  const wall = k.well(q, deep), decks = Math.max(2, Math.round((k.frame(wall).h * k.unit) / 7.5));
  k.under(0.75, () => { k.plates(wall, { ...MID, size: [24, 9], thick: [0.3, 0.9], bevel: 0.15, gap: 0.25 }); k.ports(push(wall, 0.75 / k.unit), decks); });
}
/** A face with a gallery sunk across its middle. */
const sunk = (k: Kit, q: Quad, deep: number) => { k.plates(sub4(q, 0, 1, 0, 0.34), MID); k.plates(sub4(q, 0, 1, 0.7, 1), MID); gallery(k, sub4(q, 0, 1, 0.34, 0.7), deep); };

/** One of the shaft's four hangars: shut behind two leaves of armour, or open with the leaves swung out. */
function doors(k: Kit, s: Side, open: boolean) {
  const [v0, v1] = s === "up" || s === "down" ? [-88, 88] : [-74, 30], q = patch(s, 26, 520, v0, v1), f = k.frame(q);
  if (!open) {
    k.quad("works", q, { ao: [0.3, 0.3, 0.3, 0.3] });
    for (const [a, b] of [[0, 0.485], [0.515, 1]] as const) for (let i = 0; i < 3; i++) {
      const leaf = sub4(q, (i + 0.012) / 3, (i + 0.988) / 3, a, b); k.slab(leaf, 9, 5, { ...BELT, size: [60, 34], thick: [1, 2.6] });
      // Hinge knuckles along the outside edge.
      const out = a ? 1 : 0; for (let j = 0; j < 4; j++) k.box("dark", on(leaf, (j + 0.5) / 4, out), f, [9, 7, 5], 1);
    }
    return;
  }
  hangar(k, q, 52);
  for (const [t, way] of [[0, -1], [1, 1]] as const) for (let i = 0; i < 3; i++) {
    const a = on(q, (i + 0.012) / 3, t), b = on(q, (i + 0.988) / 3, t), l = (v1 - v0) * 0.485, d = (n: 0 | 1 | 2) => f.n[n] * 0.94 + f.v[n] * way * 0.34, up = (p: P, r: number): P => [p[0] + d(0) * r + f.v[0] * way * 3, p[1] + d(1) * r + f.v[1] * way * 3, p[2] + d(2) * r + f.v[2] * way * 3];
    const leaf: Quad = [up(a, 4), up(b, 4), up(b, l), up(a, l)], mid = on(leaf, 0.5, 0.5), to = (r: number): P => [mid[0] + f.v[0] * way * r, mid[1] + f.v[1] * way * r, mid[2] + f.v[2] * way * r];
    const skin = push(away(leaf, to(-50)), 5), back = push(away(leaf, to(-50)), -3); k.plates(skin, BLUE); k.plates(away([back[1], back[0], back[3], back[2]], to(50)), { ...MID, coat: "dark", open: 0.12 });
    for (let e = 0; e < 4; e++) { const g = (e + 1) % 4; k.quad("armour", away([skin[e]!, skin[g]!, back[g]!, back[e]!], mid)); }
  }
}

/** The pod at the size of a pod drawn at 1. `open`: the hangars standing open. */
function podLines(k: Kit, open: readonly Side[]) {
  const flat = (j: number) => j % 2 === 0;
  // The shaft: a square tube with its corners cut, a blunt nose, and a proud ring at each end of the hangars for the clamps.
  k.hull([rib(-110, 0, 0, 2 * A, 2 * B, 46, 42), rib(735, 0, 0, 2 * A, 2 * B, 46, 42)], (q, _, j) => { if (!flat(j)) k.plates(q, BIG); });
  k.hull([rib(735, 0, 0, 2 * A, 2 * B, 46, 42), rib(800, 0, 0, 196, 150, 34, 30)], (q) => k.plates(q, { ...BLUE, size: [44, 26] }), false);
  k.plates(away([[800, -70, -90], [800, -70, 90], [800, 70, 90], [800, 70, -90]], [0, 0, 0]), { ...BIG, coat: "dark" }); k.slab(away([[802, -44, -62], [802, -44, 62], [802, 44, 62], [802, 44, -62]], [0, 0, 0]), 9, 9, BIG);
  for (const x of [FORE, BACK]) {
    const ring = [rib(x - 34, 0, 0, 2 * A, 2 * B, 46, 42), rib(x - 24, 0, 0, 2 * A + 28, 2 * B + 28, 52, 48), rib(x + 24, 0, 0, 2 * A + 28, 2 * B + 28, 52, 48), rib(x + 34, 0, 0, 2 * A, 2 * B, 46, 42)];
    k.hull(ring, (q, i, j) => { k.plates(q, i === 1 ? { ...BLUE, size: [40, 34] } : MID); if (i === 1 && flat(j)) k.works(push(sub4(q, 0.2, 0.8, 0.3, 0.7), 5), 0.9, 6, 12); }, false);
  }
  for (const s of SIDES) {
    const v = s === "up" || s === "down" ? A - 46 : B - 42, deck = v > 100;
    k.plates(patch(s, FORE + 34, 735, -v, v), BIG); k.plates(patch(s, -110, BACK - 34, -v, v), BIG);
    if (deck) { k.plates(patch(s, BACK + 34, FORE - 34, -v, -88), MID); k.plates(patch(s, BACK + 34, FORE - 34, 88, v), MID); }
    else { k.plates(patch(s, BACK + 34, FORE - 34, -v, -74), MID); k.plates(patch(s, BACK + 34, FORE - 34, 30, 40), MID); k.plates(patch(s, BACK + 34, FORE - 34, 72, v), MID); gallery(k, patch(s, BACK + 34, FORE - 34, 40, 72), 12); }
    k.plates(patch(s, BACK + 34, 26, deck ? -88 : -74, deck ? 88 : 30), MID); k.plates(patch(s, 520, FORE - 34, deck ? -88 : -74, deck ? 88 : 30), MID);
    doors(k, s, open.includes(s));
  }
  // Four rails run aft from the shaft. The boxes ride between them.
  k.hot(0.1, () => { for (const y of [1, -1]) for (const z of [1, -1]) beam(k, [-108, y * (B - (y > 0 ? 0 : 38)), z * (A - 20)], [-640, y * (B - (y > 0 ? 0 : 38)), z * (A - 20)], 40, 38); });
  k.under(0.6, () => k.works([[-111, -B + 30, -A + 30], [-111, -B + 30, A - 30], [-111, B - 30, A - 30], [-111, B - 30, -A + 30]], 0.95, 12));

  // The drive box: the power plant, radiators on all four faces.
  const a = A - 24, b = B - 24, x0 = -334, x1 = -136, c: P = [-235, 0, 0];
  for (const y of [1, -1]) radiator(k, away([[x0, y * b, -a + 18], [x1, y * b, -a + 18], [x1, y * b, a - 18], [x0, y * b, a - 18]], c), 10, 0.5);
  for (const z of [1, -1]) radiator(k, away([[x0, -b + 18, z * a], [x1, -b + 18, z * a], [x1, b - 18, z * a], [x0, b - 18, z * a]], c), 10, 0.5);
  k.hot(0.15, () => {
    for (const x of [x0, x1]) { for (const y of [1, -1]) k.block("armour", x, y * (b - 4), 0, 16, 16, 2 * a - 22, 2); for (const z of [1, -1]) k.block("armour", x, 0, z * (a - 4), 16, 2 * b, 16, 2); }
    for (const [x, s] of [[x0, -1], [x1, 1]] as const) { k.under(0.6, () => k.works(away([[x, -b + 8, -a + 8], [x, -b + 8, a - 8], [x, b - 8, a - 8], [x, b - 8, -a + 8]], c), 0.95, 14)); k.lathe("metal", [x, 0, 0], [s, 0, 0], [[0, 62], [10, 62], [14, 54], [14, 0]], 32); }
  });
  // The engine box: the thrust frame and its fuel, one great bell and four small ones to steer by.
  const e0 = -640, e1 = -356, w = A - 3, h = B - 3, mid: P = [-500, 0, 0];
  const faces = [1, -1].map((y) => away([[e0, y * h, -w + 42], [e1, y * h, -w + 42], [e1, y * h, w - 42], [e0, y * h, w - 42]], mid)), flanks = [1, -1].map((z) => away([[e0, -h + 40, z * w], [e1, -h + 40, z * w], [e1, h - 40, z * w], [e0, h - 40, z * w]], mid));
  k.hot(0.16, () => {
    k.hull([rib(e0 + 2, 0, 0, 2 * w - 4, 2 * h - 4, 46, 44), rib(e1 - 2, 0, 0, 2 * w - 4, 2 * h - 4, 46, 44)], (f) => k.works(f, 0.9, 16));
    for (const f of [...faces, ...flanks]) { k.plates(f, BIG); k.slab(push(sub4(f, 0.08, 0.92, 0.1, 0.9), 5), 13, 12, BELT); }
    k.sign(push(faces[0]!, 19), 2, 19, 13, 0.14, 0.2, 5); for (const f of flanks) k.sign(push(f, 19), 8, 14, 26, 0.14, 0.38, 5);
  });
  stern(k, [[e0 - 2, -h, -w], [e0 - 2, -h, w], [e0 - 2, h, w], [e0 - 2, h, -w]], [e0 - 2, 0, 0], POD.drive.r);
  drive(k, POD.drive.x, 0, 0, POD.drive.r); for (const y of [1, -1]) for (const z of [1, -1]) drive(k, e0 - 8, y * 94, z * 118, 19, true);
}

/** A stern face with a drive through it: a heavy armoured rim, machinery inside it, and a thrust collar with its bolts round the drive. */
function stern(k: Kit, q: Quad, o: P, r: number) {
  const f = k.frame(q), g = 1 / k.unit, rim = Math.min(f.w, f.h) * 0.07;
  k.hot(0.2, () => {
    k.under(0.75, () => k.works(q, 0.85, Math.min(16, 15 * g), 24));
    const edge = { ...MID, size: [30, 14] as const }, m = rim / f.w, n = rim / f.h; for (const s of [sub4(q, 0, 1, 0, n), sub4(q, 0, 1, 1 - n, 1), sub4(q, 0, m, n, 1 - n), sub4(q, 1 - m, 1, n, 1 - n)]) k.slab(s, 14 * g, 3 * g, edge);
    k.lathe("armour", o, f.n, [[0, r * 1.34], [9 * g, r * 1.3], [13 * g, r * 1.24], [13 * g, r * 0.98], [2 * g, r * 0.9]], 48, { ao: [0.6, 0.9, 1, 0.8, 0.3] }); k.lathe("dark", o, f.n, [[2 * g, r * 0.95], [2 * g, 0]], 32, { ao: [0.3, 0.3] });
    for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2, d: P = [0, Math.cos(a), Math.sin(a)]; k.box("metal", [o[0] + f.n[0] * 13 * g, o[1] + d[1] * r * 1.11, o[2] + d[2] * r * 1.11], { u: d, n: f.n, v: [0, -d[2], d[1]] }, [r * 0.09, 3 * g, r * 0.035], 0.4 * g); }
  });
}

/** The pod at its real size in a ship of `size`, with full-size plates and ports on it. */
export function pod(k: Kit, size: Hull, open: readonly Side[] = []) {
  const s = POD.scale * scaleOf(size), was = k.unit; k.unit = s; k.at(0, 0, 0, () => podLines(k, open), [0, 0, 0], s); k.unit = was;
}

/** The citadel: two raked storeys on the deck, the bridge at their front. `x` its middle. */
function citadel(k: Kit, x: number, y: number, l: number, w: number, storey: number) {
  const one = [chined(x - l * 0.56, [w * 0.3, y + 10, w * 0.34, y, w * 0.36, y - 20]), chined(x - l * 0.46, [w * 0.36, y + storey, w * 0.47, y + storey * 0.4, w * 0.5, y - 20]), chined(x + l * 0.36, [w * 0.34, y + storey, w * 0.46, y + storey * 0.4, w * 0.5, y - 20]), chined(x + l * 0.52, [w * 0.2, y + 12, w * 0.24, y, w * 0.26, y - 20])];
  k.hull(one, (q, i, j) => { if (j === 3) return; if (i === 1 && (j === 1 || j === 5)) return sunk(k, q, 7); k.plates(q, i === 1 && j === 0 ? { ...MID, coat: "band" } : MID); });
  const t = y + storey, two = [chined(x - l * 0.3, [w * 0.16, t + 8, w * 0.2, t, w * 0.2, t - 10]), chined(x - l * 0.22, [w * 0.22, t + storey * 0.7, w * 0.29, t + 14, w * 0.29, t - 10]), chined(x + l * 0.16, [w * 0.2, t + storey * 0.7, w * 0.27, t + 14, w * 0.27, t - 10]), chined(x + l * 0.3, [w * 0.1, t + 10, w * 0.14, t, w * 0.14, t - 10])];
  k.hull(two, (q, i, j) => { if (j === 3) return; if (i === 1 && (j === 1 || j === 5)) return sunk(k, q, 5); k.plates(q, MID); });
  bridge(k, x + l * 0.04, t + storey * 0.7, 0, w * 0.4, storey * 0.95, w * 0.5); mast(k, x - l * 0.13, t + storey * 0.7, w * 0.1, storey * 2.3); mast(k, x - l * 0.2, t + storey * 0.7, -w * 0.12, storey * 1.6);
}

/** A carrier without her pods: an armoured wedge that is mostly open bays. Each bay is a slot clean through her, open above,
 *  below and aft, so a pod's hangars can still open up and down and its engine fires out of the stern. */
export function hull(k: Kit, size: Hull) {
  const s = scaleOf(size), was = k.unit, l = lines(size); k.unit = s; k.at(-l.mid * s, 0, 0, () => hullLines(k, size), [0, 0, 0], s); k.unit = was;
}
function hullLines(k: Kit, size: Hull) {
  const l = lines(size), n = l.n, odd = n % 2 === 1, inside: P = [l.nose * 0.4, 0, 0], cheek = l.cheek;
  const tip = (z: number) => Math.min(l.nose, l.apex - z / (DECK * SLOPE)), blunt = DECK * SLOPE * 150;
  // Strips of deck from the middle line out: walls between bays run to the stern, the rest start where a bay ends.
  type Strip = { z0: number; z1: number; x0: number; wall: boolean };
  const strips: Strip[] = [], add = (z0: number, z1: number, x0: number, wall: boolean) => { if (z0 < blunt && z1 > blunt) strips.push({ z0, z1: blunt, x0, wall }, { z0: blunt, z1, x0, wall }); else strips.push({ z0, z1, x0, wall }); };
  const mine = l.z.filter((z) => z >= 0);
  if (odd) add(0, HW, l.front(0), false); else add(0, PITCH / 2 - HW, l.stern(mine[0]!) - 30, true);
  mine.forEach((z, i) => { if (z) add(z - HW, z + HW, l.front(z), false); const next = mine[i + 1]; if (next !== undefined) add(z + HW, next - HW, l.stern(next) + 40, true); });
  k.both(() => {
    for (const up of [1, -1] as const) {
      const p = (x: number, z: number, y = l.top(x)): P => [x, up * y, z], face = (a: P, b: P, c: P, d: P) => away([a, b, c, d], inside);
      for (const t of strips) {
        const q = face(p(t.x0, t.z0), p(tip(t.z0), t.z0), p(tip(t.z1), t.z1), p(t.x0, t.z1)), flip = q[0][0] > q[1][0], cut = (a: number, b: number, c = 0, d = 1) => (flip ? sub4(q, 1 - b, 1 - a, c, d) : sub4(q, a, b, c, d));
        if (t.wall) {
          const at = Math.min(0.9, (l.front(t.z0) - t.x0) / (tip(t.z0) - t.x0)), g = 1 / k.unit; k.plates(cut(0, at), { ...BLUE, size: [44, 24] }); k.plates(cut(at, 1), BIG);
          for (let i = 1; i < 19; i++) { const x = t.x0 + ((l.front(t.z0) - t.x0) * i) / 19, z = (t.z0 + t.z1) / 2; k.block("dark", x, up * (l.top(x) + 4 * g), z, 3 * g, 3 * g, 3 * g, 0.4 * g); k.lamp(x, up * (l.top(x) + 7 * g), z, 1.5 * g); }
        } else {
          k.plates(cut(0, 0.05), { ...BLUE, size: [40, 30] }); k.plates(cut(0.05, 0.86), BIG); k.plates(cut(0.86, 1), BLUE);
          if (t.z1 - t.z0 > 60) { k.slab(push(cut(0.09, 0.44, 0.07, 0.93), 4), 8, 14, BELT); k.slab(push(cut(0.47, 0.8, 0.07, 0.93), 4), 8, 14, BELT); }
        }
      }
      // The cheek: from the last bay out to the deck's edge, narrowing to nothing.
      const e0 = DECK * l.wide(AFT), q = face(p(AFT, cheek), p(tip(cheek), cheek), p(tip(cheek), cheek), p(AFT, e0)); k.plates(q, BIG);
      const armour = face(p(AFT + 90, cheek + 26), p(tip(cheek) - 520, cheek + 26), p(tip(cheek) - 520, DECK * l.wide(tip(cheek) - 520) - 22), p(AFT + 90, DECK * l.wide(AFT + 90) - 26)); k.slab(push(armour, 4), 15, 14, BELT);
      // The side: a steep belt of armour from deck to chine, with the crew's lit decks sunk in it.
      const side = (a: number, b: number, c: number, d: number) => { const at = (x: number, t: number): P => { const y = l.top(x), o = l.wide(x); return [x, up * (7 + (y - 7) * t), o * (1 + (DECK - 1) * t)]; }; return away([at(a, c), at(b, c), at(b, d), at(a, d)], [(a + b) / 2, 0, 0]); };
      const parts = 5; for (let i = 0; i < parts; i++) { const a = AFT + ((l.nose - AFT) * i) / parts, b = AFT + ((l.nose - AFT) * (i + 1)) / parts; k.plates(side(a, b, 0, 0.4), i === parts - 1 ? BLUE : BELT); if (i < 3) gallery(k, side(a, b, 0.4, 0.6), 12); else k.plates(side(a, b, 0.4, 0.6), BIG); k.plates(side(a, b, 0.6, 1), i === parts - 1 ? BLUE : BIG); }
      if (up > 0) k.sign(push(q, 9), 8, 14, 44 * k.unit, 0.1, 0.12, 14 * k.unit);
    }
    // The stern of the cheek, with the hull's own small drive; the chine between the two belts; the blunt nose.
    const T = l.top(AFT), e0 = DECK * l.wide(AFT), c = (cheek + e0) / 2;
    stern(k, away([[AFT, -T, cheek], [AFT, -T, e0], [AFT, T, e0], [AFT, T, cheek]], inside), [AFT, 0, c], CREEP); k.hot(0.25, () => k.works(away([[AFT, T, e0], [AFT, 0, l.wide(AFT)], [AFT, 0, l.wide(AFT)], [AFT, -T, e0]], inside), 0.8, 8));
    drive(k, AFT - 6, 0, c, CREEP);
    k.quad("dark", away([[AFT, 7, l.wide(AFT)], [l.nose, 7, l.wide(l.nose)], [l.nose, -7, l.wide(l.nose)], [AFT, -7, l.wide(AFT)]], inside), { ao: [0.5, 0.5, 0.5, 0.5] });
    const tn = l.top(l.nose); k.plates(away([[l.nose, -tn, 0], [l.nose, -tn, blunt], [l.nose, tn, blunt], [l.nose, tn, 0]], inside), { ...MID, coat: "dark" }); k.plates(away([[l.nose, tn, blunt], [l.nose, 0, l.wide(l.nose)], [l.nose, 0, l.wide(l.nose)], [l.nose, -tn, blunt]], inside), MID);
    // Inside the bays: rails and lit walkways on the walls, a docking ring at the head. Less sky the further down.
    for (const t of strips) if (t.wall) { const h = l.top(t.x0); k.plates(away([[t.x0, -h, t.z0], [t.x0, -h, t.z1], [t.x0, h, t.z1], [t.x0, h, t.z0]], inside), MID); }
    for (const z of mine) {
      for (const o of z ? [1, -1] : [1]) {
        const at = z + o * HW, next = z + o * PITCH, x0 = Math.abs(next) > l.far + 1 ? AFT : Math.abs(next) < 1 && !z ? l.stern(z) : o > 0 ? l.stern(next) + 40 : z - PITCH / 2 < 1 ? l.stern(z) - 30 : l.stern(z) + 40, x1 = l.front(z), t0 = l.top(x0), t1 = l.top(x1), mid: P = [(x0 + x1) / 2, 0, at + o * 50];
        const band = (a: number, b: number) => away([[x0, t0 * a, at], [x1, t1 * a, at], [x1, t1 * b, at], [x0, t0 * b, at]], mid);
        k.under(0.85, () => { k.plates(band(-1, -0.5), MID); k.plates(band(0.5, 1), MID); }); k.under(0.6, () => { k.works(band(-0.5, -0.18), 0.45, 6, 30); gallery(k, band(-0.18, 0.14), 6); k.works(band(0.14, 0.5), 0.45, 6, 30); });
      }
      // The middle line's own is laid in two halves, one a side.
      const x1 = l.front(z), h = l.top(x1), z0 = z ? z - HW : 0, head = away([[x1, -h, z0], [x1, -h, z + HW], [x1, h, z + HW], [x1, h, z0]], [x1 + 90, 0, (z0 + z + HW) / 2]);
      k.under(0.6, () => { k.works(head, 0.7, 9, 20); k.lathe("metal", [x1 - 2, 0, z], [-1, 0, 0], [[0, 58], [9, 58], [12, 50], [12, 44], [4, 40], [4, 0]], 48, { ao: [0.6, 0.9, 1, 0.8, 0.5, 0.5] }); });
    }
  });
  // Cradles under every bay: what a pod's two clamps come down on, and all there is in an empty one.
  for (const z of l.z) for (const x of [FORE, BACK, -400 / POD.scale]) for (const up of [1, -1]) { const at = l.front(z) - 594 + x * POD.scale; if (up < 0 || x > 0) k.block(up < 0 ? "armour" : "dark", at + (up > 0 ? 170 : 0), up * (l.top(at) - 8), z, up < 0 ? 40 : 16, 16, 2 * HW + 4, 2); }
  const x = l.front(l.z[Math.floor(n / 2)]!) + 360; citadel(k, x, l.top(x) + 8, 470, 300, 58);
  lance(k, l.nose - 420, l.nose + 190, -l.top(l.nose) - 26, 0, 24);
}

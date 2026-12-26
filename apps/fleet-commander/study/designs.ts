// Three answers to "what does the navy's flagship look like": rough, but built plate by plate at full size, 3,900 m.
// `big` false draws the navy's destroyer (1,600 m) from the same lines with less on it, to see whether a family holds.
// All three share the navy's hand: hard chines, long strakes, a lit gallery sunk along the side, dusk-blue bands.
import * as THREE from "three";
import { Kit, type P, type Plating, type Quad, away, mix, on, push, sub4 } from "./kit.ts";
import { beam, bridge, chined, drive, guard, hangar, lance, mast, radiator, truss, turret } from "./parts.ts";

const BIG: Plating = { size: [74, 25], thick: [1.6, 6.5], gap: 0.6, bevel: 0.8, open: 0.02 };
const MID: Plating = { size: [44, 16], thick: [1.2, 4.5], gap: 0.45, bevel: 0.6, open: 0.03 };
const BELT: Plating = { size: [112, 38], thick: [2.5, 9], gap: 0.8, bevel: 1.2, open: 0.008 };
const BLUE: Plating = { ...BIG, coat: "band" };

/** A face with a sunk gallery of machinery and lit ports from `a` to `b` of the way across it. */
function gallery(k: Kit, q: Quad, p: Plating, a = 0.4, b = 0.56, deep = 18) {
  k.plates(sub4(q, 0, 1, 0, a), p); k.plates(sub4(q, 0, 1, b, 1), p);
  // Inside: a plated wall with its decks of ports, and pipework over it.
  const floor = k.well(sub4(q, 0, 1, a, b), deep), wall = push(sub4(floor, 0, 1, 0.04, 0.56), deep * 0.55), decks = Math.max(2, Math.round((k.frame(wall).h * k.unit) / 6.5));
  k.plates(wall, { ...MID, size: [30, 9], thick: [0.4, 1.2], bevel: 0.2, gap: 0.25 }); k.quad("dark", [on(wall, 0, 1), on(wall, 1, 1), on(floor, 1, 0.56), on(floor, 0, 0.56)]); k.ports(push(sub4(wall, 0, 1, 0.1, 0.9), 1.1 / k.unit), decks, 3.6, 0.5, [1.7, 0.9]);
}
const row = (n: number, a: P, b: P, f: (p: P, i: number) => void) => { for (let i = 0; i < n; i++) f(mix(a, b, n > 1 ? i / (n - 1) : 0), i); };
/** The stern: a sooted plate of machinery the bells stand out of. */
const stern = (k: Kit, x: number, y: number, h: number, w: number, z = 0) => { k.heat = 0.55; k.works([[x, y - h, z - w], [x, y - h, z + w], [x, y + h, z + w], [x, y + h, z - w]], 0.95, 24); k.heat = 0; };
/** The citadel: two raked storeys on the deck, the bridge at their front. `x` its middle. */
function citadel(k: Kit, x: number, y: number, l: number, w: number, storey = 74) {
  const one = [chined(x - l * 0.56, [w * 0.3, y + 10, w * 0.34, y, w * 0.36, y - 20]), chined(x - l * 0.46, [w * 0.36, y + storey, w * 0.47, y + storey * 0.4, w * 0.5, y - 20]), chined(x + l * 0.36, [w * 0.34, y + storey, w * 0.46, y + storey * 0.4, w * 0.5, y - 20]), chined(x + l * 0.52, [w * 0.2, y + 12, w * 0.24, y, w * 0.26, y - 20])];
  k.hull(one, (q, i, j) => { if (j === 3) return; if (i === 1 && (j === 1 || j === 5)) return gallery(k, q, MID, 0.36, 0.72, 7); k.plates(q, i === 1 && j === 0 ? { ...MID, coat: "band" } : MID); });
  const t = y + storey, two = [chined(x - l * 0.3, [w * 0.16, t + 8, w * 0.2, t, w * 0.2, t - 10]), chined(x - l * 0.22, [w * 0.22, t + storey * 0.7, w * 0.29, t + 14, w * 0.29, t - 10]), chined(x + l * 0.16, [w * 0.2, t + storey * 0.7, w * 0.27, t + 14, w * 0.27, t - 10]), chined(x + l * 0.3, [w * 0.1, t + 10, w * 0.14, t, w * 0.14, t - 10])];
  k.hull(two, (q, i, j) => { if (j === 3) return; if (i === 1 && (j === 1 || j === 5)) return gallery(k, q, MID, 0.3, 0.7, 5); k.plates(q, MID); });
  bridge(k, x + l * 0.04, t + storey * 0.7, 0, w * 0.4, storey * 0.95, w * 0.5); mast(k, x - l * 0.13, t + storey * 0.7, w * 0.1, storey * 2.3); mast(k, x - l * 0.2, t + storey * 0.7, -w * 0.12, storey * 1.6);
}

/** 1. Shieldbearer. A plough of armour a mile wide carried ahead on struts; everything soft lives in its shadow. */
export function shieldbearer(k: Kit, big = true) {
  // The plough: four great petals meeting at a cutwater, the lances looking out through the seam.
  k.both(() => {
    const T: P = [1690, 330, 14], M: P = [1945, -8, 14], B: P = [1700, -330, 14], U: P = [1190, 300, 610], O: P = [1130, 22, 770], O2: P = [1130, -40, 770], L: P = [1200, -320, 590];
    for (const [q, up] of [[[M, O, U, T], 1], [[[1945, -62, 14] as P, O2, L, B], -1]] as [Quad, number][]) {
      const face = away(q, [0, 0, 0]), back = push(face, -46); k.plates(away(back, [0, 0, 0], true), { ...MID, coat: "dark" });
      for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; k.plates(away([face[i]!, face[j]!, back[j]!, back[i]!], mix(on(face, 0.5, 0.5), on(back, 0.5, 0.5), 0.5)), { ...MID, size: [90, 46] }); }
      // Two layers of tile on the face: worn field armour, and thicker slabs over what matters most.
      k.plates(face, { ...BELT, size: [96, 44], thick: [4, 15], bevel: 2, gap: 1 });
      const s = (a: number, b: number, c: number, d: number, blue = false) => k.slab(push(sub4(face, a, b, c, d), 16), 34, 26, { ...BELT, bevel: 1.6, ...(blue ? { coat: "band" as const } : {}) });
      if (up > 0) k.sign(push(face, 54), big ? 0 : 9, 8.4, big ? 36 : 14, 0.485, 0.44, 6); s(0.03, 0.44, 0.08, 0.92); s(0.47, 0.72, 0.08, 0.92, up > 0); s(0.75, 0.97, 0.08, 0.92); for (const t of [0.455, 0.735]) beam(k, on(push(face, 34), t, 0.04), on(push(face, 34), t, 0.96), 16, 16, "dark");
    }
    for (const [a, b] of [[[760, 120, 150], [1350, 190, 380]], [[760, -110, 150], [1370, -200, 360]], [[620, 30, 230], [1180, 10, 640]], [[1080, 90, 110], [1560, 150, 120]]] as [P, P][]) beam(k, a, b, 40, 40, "dark");
  });
  if (big) k.both(() => lance(k, 1180, 2000, -36, 96, 32)); else lance(k, 1000, 2010, -36, 0, 46);
  const fore = [chined(230, [90, 120, 140, 10, 90, -110]), chined(330, [150, 200, 265, 20, 140, -185]), chined(560, [150, 205, 270, 20, 140, -190]), chined(1240, [110, 160, 210, 15, 110, -150]), chined(1330, [70, 100, 130, 10, 70, -100])];
  k.hull(fore, (q, i, j) => { if (i === 0) return k.works(q, 0.9, 22); if (i === 2 && (j === 5 || j === 1)) return gallery(k, q, BIG); k.plates(q, i === 1 && j === 0 ? BLUE : BIG); });
  k.hull([chined(-660, [70, 95, 110, 0, 70, -95]), chined(240, [70, 95, 110, 0, 70, -95])], (q) => k.works(q, 0.95, 26)); truss(k, -680, 270, 0, 300, 330, 8);
  k.both(() => { for (let i = 0; i < 5; i++) { const x = -560 + i * 172; for (const y of [78, -78]) k.lathe(i % 3 === 1 ? "metal" : "armour", [x - 76, y, 205], [1, 0, 0], [[0, 10], [12, 46], [30, 64], [122, 64], [140, 46], [152, 10]], 32); k.block("dark", x + 86, 0, 200, 12, 300, 60, 3); } });
  for (const s of [1, -1]) k.slab(away([[-690, s * 158, -120], [300, s * 158, -120], [300, s * 158, 120], [-690, s * 158, 120]], [0, 0, 0]), 34, 30, BIG);
  k.both(() => { for (const s of big ? [1, -1] : [1]) {
    const y0 = big ? 185 * s : 20, q: Quad = [[180, y0, 185], [-640, y0, 185], [-520, big ? 330 * s : 60, 590], [20, big ? 320 * s : 60, 560]];
    for (const up of [1, -1]) radiator(k, away(push(q, up * 7), on(q, 0.5, 0.5)), 12, 0.9);
    beam(k, q[0], q[3], 26, 26); beam(k, q[3], q[2], 20, 20); beam(k, q[1], q[2], 22, 22);
  } });
  const heart = [chined(-1725, [190, 190, 330, 10, 180, -180]), chined(-1560, [230, 285, 450, 15, 220, -260]), chined(-900, [220, 285, 430, 20, 220, -260]), chined(-730, [150, 190, 270, 10, 150, -180]), chined(-640, [80, 110, 130, 0, 80, -110])];
  k.hull(heart, (q, i, j) => { k.heat = i === 0 ? 0.4 : 0; if (i === 3) return k.works(q, 0.85, 20); if (i === 1 && (j === 5 || j === 1)) { gallery(k, q, BIG, 0.62, 0.8); return; } k.plates(q, i === 0 && j === 0 ? BLUE : BIG); if (i === 1 && (j === 2 || j === 4)) k.slab(push(sub4(q, 0.08, 0.94, 0.14, 0.86), 8), 26, 24, BELT); }); k.heat = 0;
  k.hull([chined(-300, [90, -190, 150, -230, 90, -290]), chined(-220, [120, -170, 210, -230, 130, -320]), chined(180, [120, -170, 210, -230, 130, -320]), chined(260, [90, -190, 150, -230, 90, -290])], (q, i, j) => (i === 1 && j === 3 ? hangar(k, sub4(q, 0.05, 0.95, 0.1, 0.9), 90) : k.plates(q, MID)));
  citadel(k, -1200, 290, big ? 560 : 620, big ? 400 : 440, big ? 74 : 100);
  stern(k, -1727, 0, 175, 300); if (big) { drive(k, -1712, 0, 0, 128); k.both(() => { for (const y of [96, -96]) drive(k, -1738, y, 232, 90); }); } else { drive(k, -1690, 10, 0, 130); k.both(() => drive(k, -1690, 5, 240, 118)); }
  const g = big ? 1 : 1.35;
  k.both(() => { if (big) { turret(k, 1010, 178, 62 + 50, 52); turret(k, 720, 200, 62 + 60, 56); turret(k, -1430, 238, 330, 58); turret(k, -1000, 235, 318, 56); } turret(k, 520, -196, 80, 50 * g, 0, 0.05, true); turret(k, -1300, -266, 150, 58 * g, 0, 0.05, true);
    row(4, [-1500, 95, 416], [-900, 100, 396], (p) => guard(k, p, 14 * g)); row(3, [1180, 90, 176], [420, 116, 220], (p) => guard(k, p, 13 * g)); });
  if (!big) { turret(k, 900, 192, 0, 74); turret(k, 560, 212, 0, 78); }
}

/** 2. Twinblade. Two tall hulls side by side, the lances slung in the slot between them, a castle bridging the stern. */
export function twinblade(k: Kit, big = true) {
  const Z = big ? 400 : 330;
  k.both(() => {
    const b = [chined(-1660, [60, 150, 110, 10, 60, -150], Z), chined(-1470, [84, 262, 178, 15, 84, -240], Z), chined(-250, [84, 268, 182, 8, 84, -250], Z), chined(-130, [84, 226, 176, 0, 84, -250], Z), chined(880, [74, 210, 158, -8, 74, -220], Z), chined(1000, [70, 170, 150, -10, 70, -205], Z, 0), chined(1520, [54, 146, 116, -18, 54, -170], Z, 0.35), chined(1760, [26, 122, 44, -24, 26, -140], Z, 1.1)];
    k.hull(b, (q, i, j) => {
      k.heat = i === 0 ? 0.36 : 0; const inner = j === 1 || j === 2;
      if (inner && (i === 3 || i === 1)) { radiator(k, away(sub4(q, 0.02, 0.98, 0.06, 0.94), [q[0][0], 0, Z]), i === 3 ? 18 : 20, 0.55); return; }
      if (j === 5 && i === 5) { k.sign(q, big ? 0 : 9, 8.4, big ? 46 : 26, 0.34, 0.24, 9); k.sign(q, 1, 5, big ? 26 : 16, 0.05, 0.3, 9); }
      if (j === 5 && (i === 1 || i === 3 || i === 5)) return gallery(k, q, BIG, 0.62, 0.84, 16);
      k.plates(q, (i === 6 && j !== 3) || (i === 4 && j === 0) || (i === 2 && j === 0) ? BLUE : BIG);
      if (j === 4 && (i === 1 || i === 3)) { const n = 3; for (let s = 0; s < n; s++) k.slab(push(sub4(q, (s + 0.04) / n, (s + 0.96) / n, 0.2, 0.98), 6), 26, 22, BELT); }
    }); k.heat = 0;
    stern(k, -1662, 0, 138, 80, Z); for (const y of [74, -74]) drive(k, -1650, y, Z, 82);
    row(3, [760, 0, 0], [40, 0, 0], ([x], i) => turret(k, x, [216, 220, 226][i]!, Z, (big ? 58 : 74))); turret(k, -420, 270, Z, big ? 62 : 80); if (big) turret(k, -1330, 266, Z, 58, Math.PI);
    row(big ? 3 : 2, [620, 0, 0], [-620, 0, 0], ([x], i) => turret(k, x, -[228, 242, 250][i]!, Z, big ? 54 : 74, 0, 0.05, true));
    row(big ? 8 : 5, [1450, 0, 0], [-1380, 0, 0], ([x], i) => guard(k, [x, 50, Z + (big ? [104, 128, 143, 146, 150, 155, 160, 158] : [104, 143, 150, 158, 158])[i]!], big ? 13 : 18));
  });
  if (big) k.both(() => lance(k, -420, 1640, -10, 74, 38)); else lance(k, -420, 1700, -10, 0, 58);
  for (const x of big ? [1330, 720, 110] : [1200, 300]) { const w = Z - 90; for (const s of [1, -1]) k.at(x, -10 + s * 104, 0, () => { k.hull([chined(-70, [w, 14, w, 0, w, -22]), chined(-44, [w, 36, w, 0, w, -26]), chined(44, [w, 36, w, 0, w, -26]), chined(70, [w, 14, w, 0, w, -22])], (q, i, j) => (j === 0 && i === 1 ? k.plates(q, { ...MID, coat: "band" }) : k.plates(q, MID)), false); }, [s < 0 ? Math.PI : 0, 0, 0]); for (const z of big ? [0, 128, -128] : [84, -84]) k.block("dark", x, -10, z, 60, 190, 16, 3); }
  const w = Z - 150, mid = [chined(-1700, [w * 0.8, 110, w, 0, w * 0.8, -110]), chined(-1560, [w, 180, w + 10, 0, w, -170]), chined(-560, [w, 180, w + 10, 0, w, -170]), chined(-440, [w * 0.8, 90, w, 0, w * 0.8, -110]), chined(-400, [w * 0.7, 70, w * 0.8, 0, w * 0.7, -90])];
  k.hull(mid, (q, i, j) => { k.heat = i === 0 ? 0.42 : 0; if (i === 1 && j === 3) { k.plates(sub4(q, 0, 0.3, 0, 1), BIG); return hangar(k, sub4(q, 0.3, 0.97, 0.06, 0.94), 130); } if (i === 3) return k.works(q, 0.9, 18); k.plates(q, BIG); }); k.heat = 0;
  stern(k, -1702, 0, 100, w * 0.85); if (big) k.both(() => drive(k, -1690, 0, 118, 100)); else drive(k, -1690, 0, 0, 120);
  // The saddle: two armoured arches from blade to blade, the castle on them.
  for (const x of [-1290, -760]) k.hull([chined(x - 150, [Z - 60, 200, Z - 40, 180, Z - 60, 160]), chined(x - 90, [Z - 60, 300, Z - 20, 240, Z - 60, 160]), chined(x + 90, [Z - 60, 300, Z - 20, 240, Z - 60, 160]), chined(x + 150, [Z - 60, 200, Z - 40, 180, Z - 60, 160])], (q, i, j) => k.plates(q, i === 1 && j === 0 ? BLUE : MID));
  citadel(k, -1010, 296, big ? 640 : 700, big ? 420 : 430, big ? 78 : 104);
}

/** 3. Duskwing. A long neck and two armoured wings folded round the belly: the wedge turned back to front. */
export function duskwing(k: Kit, big = true) {
  const body = [chined(-1720, [90, 130, 165, 0, 90, -130]), chined(-1480, [130, 200, 230, 5, 130, -190]), chined(-420, [140, 235, 255, 10, 140, -215]), chined(420, [120, 215, 225, 5, 120, -190]), chined(900, [86, 158, 170, -4, 86, -150]), chined(1560, [62, 104, 130, -14, 62, -120]), chined(1770, [30, 70, 62, -22, 30, -96], 0, 1.1)];
  k.hull(body, (q, i, j) => { k.heat = i === 0 ? 0.32 : 0; if (i === 1 && j === 3) return hangar(k, sub4(q, 0.08, 0.92, 0.06, 0.94), 130); if ((j === 1 || j === 5) && i === 4) { if (j === 5) k.sign(q, big ? 0 : 9, 8.4, big ? 34 : 24, 0.3, 0.1, 8); return gallery(k, q, MID, 0.5, 0.78, 12); } k.plates(q, (i === 5 && j !== 3) || (i === 3 && j === 0) ? BLUE : BIG); if (i === 4 && (j === 2 || j === 4)) k.slab(push(sub4(q, 0.05, 0.95, 0.1, 0.8), 5), 18, 18, BIG); }); k.heat = 0;
  if (big) k.both(() => lance(k, 420, 1740, -20, 192, 33)); else lance(k, 300, 1760, -172, 0, 50);
  if (big) for (const x of [1500, 1080]) k.hull([chined(x - 60, [200, 6, 236, -20, 200, -46]), chined(x - 34, [206, 26, 244, -20, 206, -66]), chined(x + 34, [206, 26, 244, -20, 206, -66]), chined(x + 60, [200, 6, 236, -20, 200, -46])], (q) => k.plates(q, MID));
  // Root on the body, shoulder where the wing folds, hem where it ends. Stations run from the shoulder's leading edge to the tail.
  const S: readonly (readonly [P, P, P])[] = big ? [
    [[800, 110, 120], [430, 62, 880], [330, -240, 940]], [[330, 150, 170], [20, 48, 945], [-80, -290, 985]], [[-270, 165, 190], [-460, 10, 880], [-550, -310, 900]],
    [[-820, 160, 190], [-930, -28, 770], [-1010, -300, 770]], [[-1330, 140, 170], [-1450, -60, 620], [-1560, -240, 590]],
  ] : [[[700, 110, 120], [260, 40, 800], [140, -190, 850]], [[0, 160, 180], [-260, 20, 860], [-380, -230, 880]], [[-1000, 150, 180], [-1250, -40, 640], [-1420, -210, 610]]];
  k.both(() => {
    const deep: P = [-300, -900, 200], inn = (p: P, y: number, z: number): P => [p[0], p[1] - y, p[2] - z];
    for (let i = 0; i + 1 < S.length; i++) {
      const [r0, s0, d0] = S[i]!, [r1, s1, d1] = S[i + 1]!, top = away([r1, r0, s0, s1], deep), fold = away([s1, s0, d0, d1], deep), last = i === S.length - 2;
      k.heat = last ? 0.14 : 0;
      k.plates(top, BIG); k.plates(fold, BIG); k.slab(push(sub4(top, 0.1, 0.9, 0.16, 0.52), 6), 24, 26, BELT); k.slab(push(sub4(top, 0.1, 0.9, 0.58, 0.93), 6), 24, 26, i % 2 ? BELT : { ...BELT, coat: "band" }); k.slab(push(sub4(fold, 0.08, 0.92, 0.1, 0.62), 6), 26, 22, BELT);
      k.ports(push(sub4(fold, 0.1, 0.9, 0.7, 0.76), 7), 3, 4.6, 0.42, [2.1, 1.1]);
      radiator(k, away([inn(r1, 70, 0), inn(r0, 70, 0), inn(s0, 50, 40), inn(s1, 50, 40)], deep, true), 10, 0.62); radiator(k, away([inn(s1, 40, 46), inn(s0, 40, 46), inn(d0, 0, 46), inn(d1, 0, 46)], [0, -200, 0], true), 10, 0.4);
      k.plates(away([d0, d1, inn(d1, 0, 46), inn(d0, 0, 46)], [0, 900, 700]), { ...MID, coat: "dark" });
    }
    k.heat = 0;
    // The fingers: a deep armoured spar at every station, heaviest in front, knuckled at the fold.
    { const [r, s, d] = S[0]!, f = (p: P, x: number, y: number, z = 0): P => [p[0] + x, p[1] + y, p[2] + z], re = f(r, 120, -38), se = f(s, 130, -42, 6), de = f(d, 70, 6, -24), si = f(s, 0, -70, -46), ri = f(r, 0, -76), di = f(d, -10, 0, -50), c = f(mix(r, s, 0.5), 10, -36), e = f(mix(s, d, 0.5), 10, 0, -24);
      for (const q of [[r, s, se, re], [ri, si, se, re]] as Quad[]) { const face = away(q, c); k.plates(face, BELT); if (q[0] === r) k.slab(push(sub4(face, 0.06, 0.94, 0.12, 0.8), 6), 14, 16, BLUE); } for (const q of [[s, d, de, se], [si, di, de, se]] as Quad[]) k.plates(away(q, e), BELT); }
    S.forEach(([r, s, d], i) => { if (!i) return; const w = 54, h = 50, up = (p: P): P => [p[0], p[1] + (i ? 14 : 0), p[2]]; beam(k, up(r), up(s), w, h); beam(k, up(s), d, h, w * 0.8); k.box("dark", [s[0], s[1] - h * 0.62, s[2]], { u: [1, 0, 0], n: [0, 1, 0], v: [0, 0, -1] }, [w * 0.56, h * 1.12, h * 0.55], 9); });
    const tz = big ? 470 : 430; k.at(0, 0, 0, () => k.hull([chined(-1650, [70, -10, 110, -90, 70, -170], tz), chined(-1480, [84, 10, 126, -90, 84, -190], tz), chined(-1180, [50, -10, 80, -80, 50, -150], tz + 30)], (q, i) => { k.heat = i ? 0 : 0.36; k.plates(q, MID); })); k.heat = 0; drive(k, -1650, -90, tz, big ? 92 : 104);
    if (big) { turret(k, 210, 108, 520, 58); turret(k, -360, 92, 540, 60); turret(k, -880, 70, 480, 56); drive(k, -1690, 0, 200, 70); turret(k, 660, -170, 74, 48, 0, 0.05, true); } else { turret(k, -120, 100, 500, 84); }
    row(big ? 5 : 3, [300, 66, 846], [-1300, -30, 630], (p) => guard(k, p, big ? 13 : 19)); row(3, [1500, 60, 92], [980, 96, 124], (p) => guard(k, p, big ? 11 : 16));
  });
  stern(k, -1722, 0, 118, 130); drive(k, -1700, 0, 0, big ? 110 : 130); citadel(k, -250, 236, big ? 620 : 700, big ? 330 : 350, big ? 74 : 100);
  turret(k, 560, 208, 0, big ? 60 : 80); if (big) turret(k, 830, 176, 0, 52); turret(k, -760, 236, 0, big ? 58 : 74, Math.PI);
}

const small = (f: (k: Kit, big: boolean) => void) => (k: Kit) => { const s = 1600 / 3900; k.unit = s; k.within(new THREE.Matrix4().makeScale(s, s, s), () => f(k, false)); k.unit = 1; };
export const DESIGNS = { shieldbearer, twinblade, duskwing, "shieldbearer-destroyer": small(shieldbearer), "twinblade-destroyer": small(twinblade), "duskwing-destroyer": small(duskwing) } as const;
export type Design = keyof typeof DESIGNS;

// Dead Water: between two systems there is a place where an older war was fought, beside a hole in the sky. Nothing on the
// bridge can see into it, so five go in to look. What is watching is shown to us before it is shown to them: a mine that wakes
// as they go by, lamps coming on inside a hulk, one more of them at every stroke of lightning. Five are sent, and five
// come back, and one of the five was lost.
import type { Vec } from "../fx.ts";
import { along, chance, type Actor, type Flight, type Mine, type Staging, type Volley } from "../staging.ts";

/** Seconds of the world: they drop; the mine wakes; the hulk lights up; the mine finds somebody; the sun goes; three strokes; round the hole; home. */
const DROP = 31, WAKES = 51.5, LIT = 76, BREAK = 83, MINED = 107, FLARE = 111.5, STROKES = [132, 137.4, 142.8] as const, ROUND = 163, HOME = 187;
const HOLE: Vec = [5200, 180, 0], HULK: Vec = [2330, -70, 270];
type Path = Flight["path"];
const EYES: Path = [[36, 160, -70, 0], [46, 640, -40, 20], [56, 1020, -20, 40], [65, 1420, 10, -20], [73, 1760, 20, 40], [80, 2080, 0, 60], [85, 2380, 20, 60], [90, 2860, 90, 260], [95, 2900, 190, 680], [100, 2440, 170, 820], [105, 2010, 60, 560], [110, 2190, -30, 150], [116, 2760, -40, 300], [123, 2700, 0, 900], [131, 2500, 10, 1420], [139, 2760, 50, 1950], [147, 3500, 60, 1880], [155, 4500, -60, 1350], [ROUND, 5650, -130, 980], [170, 6260, 40, 120], [177, 5760, 190, -860], [HOME, 3600, 150, -820], [198, 900, 90, -190], [212, -500, 60, 160]];
/** Behind them by so many seconds, and off to one side. */
const behind = (from: number, to: number, late: number, off: Vec = [0, 0, 0]): Path => { const out: (readonly [number, number, number, number])[] = []; for (let t = from; t <= to; t += 1.5) { const [x, y, z] = along(EYES, t - late); out.push([t, x + off[0], y + off[1], z + off[2]]); } return out; };
/** Dead in the hulk's side until they have gone by. */
const lurk = (n: number): Flight => { const at: Vec = [HULK[0] - 50 + n * 34, HULK[1] + 62 + (n % 2) * 9, HULK[2] - 78 - (n % 3) * 7]; return { id: `lurk-${n}`, side: "rim", role: "interceptor", count: 1, spread: [0, 0, 0], quiet: [{ from: -99, to: BREAK - 1.6 + n * 0.3 }], path: [[-20, ...at], [BREAK - 1.4 + n * 0.3, ...at], ...behind(BREAK + 4 + n * 0.3, n < 3 ? MINED + 6 : 126, 1.1 + n * 0.25, [0, (n % 3 - 1) * 14, (n - 2) * 11])], ...(n < 3 ? { lost: { count: 1, from: MINED, to: MINED + 0.2 } } : n === 4 ? { lost: { count: 1, from: 98.4, to: 98.6 } } : {}) }; };
const shots = (start: number, ours = false): Volley => { const a = along(EYES, start - 1.3), b = along(EYES, start + 0.5); return { from: ours ? b : a, to: ours ? a : b, gun: "bolt", side: ours ? "navy" : "rim", size: 0.6, start, end: start + 0.6, every: 0.09, spread: [18, 10, 18], miss: true }; };

const hulk = (id: string, kind: Actor["kind"], at: Vec, turn: Vec, cuts: readonly number[], how: "spine" | "burn" | "magazine", spin: Vec = [0.004, 0.003, 0.006]): Actor => ({ id, kind, at, turn, spin, drive: 0, dark: -200, breaks: { at: -40, cuts, apart: 0.05, lead: 0.5, how } });
const FOLLOWS: Mine = { at: [700, -62, 66], wakes: WAKES, gone: MINED, path: [[-20, 690, -66, 66], [WAKES + 2.5, 700, -62, 66], ...behind(WAKES + 9, MINED + 3, 4.4, [0, -9, 6])] };
const MINES: Mine[] = [FOLLOWS, ...Array.from({ length: 46 }, (_, i): Mine => ({ at: [500 + chance(i, 1) * 2500, (chance(i, 2) - 0.5) * 520, (chance(i, 3) - 0.5) * 1300], vel: [(chance(i, 4) - 0.5) * 0.8, (chance(i, 5) - 0.5) * 0.5, 0] })).filter((m) => EYES.every(([, x, y, z]) => Math.hypot(m.at[0] - x, m.at[1] - y, m.at[2] - z) > 90))];

export const deadWater: Staging = {
  sky: { deep: "#030409", dust: "#1c2338", glow: "#101a30", sun: [0.88, 0.2, 0.43], sunTint: "#ffdcae", sunSize: 1.3, fill: 0.2 },
  grade: { exposure: 1.12, dark: "#1a2c48", light: "#fff1dc", bleach: 0.26 }, hand: 0.16,
  actors: [
    { id: "flagship", kind: "destroyer", at: [0, 0, 0], vel: [2, 0, 0], drive: 0.3 },
    { id: "vigil", kind: "destroyer", at: [-260, -50, -330], vel: [2, 0, 0], drive: 0.3 },
    hulk("grave", "carrier", [1090, 110, -180], [0.7, 0.2, 0.5], [0.1], "spine"),
    hulk("rib", "destroyer", [1500, -120, 130], [2.2, -0.3, 1.1], [-0.2, 0.3], "magazine"),
    hulk("keel", "cruiser", [1800, 140, -110], [-0.6, 0.4, 0.3], [0.05], "burn"),
    { ...hulk("warm", "carrier", HULK, [0.12, 0.05, 0.2], [0.42], "spine"), spin: [0, 0, 0] },
    hulk("crown", "dreadnought", [2900, 330, -460], [2.7, 0.3, -0.5], [-0.3, 0.25], "magazine"),
    hulk("bone", "cruiser", [880, -190, 330], [1.3, 0.1, 2], [-0.1], "burn"),
    hulk("tooth", "destroyer", [2060, -190, -300], [0.4, 0.8, 1.4], [0.1], "spine"),
  ],
  launches: [{ kind: "tubes", id: "drop", from: "flagship", role: "interceptor", at: DROP, salvos: 1, every: 4, most: 5, runIn: 4, until: 37 }],
  flights: [
    { id: "eyes", flock: true, side: "navy", role: "interceptor", count: 5, spread: [4, 2, 4], path: EYES, quiet: [{ from: 57, to: BREAK }, { from: 159, to: 176 }], lost: { count: 1, from: 94, to: 94.2 } },
    ...[0, 1, 2, 3, 4, 5].map(lurk),
    // In the cloud: two, then six, then all of them. Nobody sees them come; they are there at the next stroke.
    ...([[2, STROKES[0] - 4, 0.8], [4, STROKES[1] - 3, 1.05], [8, STROKES[2] - 3, 1.4]] as const).map(([count, from, late], i): Flight => ({ id: `pack-${i}`, side: "rim", role: i ? "escort" : "interceptor", count, spread: [22 + i * 20, 12 + i * 9, 24 + i * 22], quiet: [{ from: 0, to: STROKES[i]! }], path: [...behind(from, ROUND - 1 + late, late), [ROUND + 5 + late, HOLE[0] + 420, HOLE[1] - 90, HOLE[2] + 420], [ROUND + 9 + late, HOLE[0] + 40, HOLE[1] - 10, HOLE[2] + 60]] })),
    // The fifth.
    { id: "fifth", side: "rim", role: "interceptor", count: 1, spread: [0, 0, 0], quiet: [{ from: 0, to: 204.6 }], path: behind(HOME - 8, 213, 0.14, [0, -4, 12]) },
  ],
  volleys: [
    ...[86.5, 88, 89.6, 91.4, 93.4, 95, 97, 99.2, 101.4, 103.4, 105.2, 117, 119.4, 121.6, 145, 147.2, 149.4, 151.6, 154, 156.4].map((t) => shots(t)), ...[98, 102.6, 120.4].map((t) => shots(t, true)),
  ],
  blasts: [{ at: MINED, where: along(EYES, MINED - 2.2), size: 30, kind: "nuke" }, ...[0, 1, 2].map((n) => ({ at: MINED + 0.3 + n * 0.25, where: ((p: Vec): Vec => [p[0] + n * 16 - 14, p[1] + n * 9 - 8, p[2] - n * 14])(along(EYES, MINED - 1.6 - n * 0.3)), size: 7, kind: "kill" as const }))],
  hazards: {
    hole: { at: HOLE, r: 175, tilt: [0.42, 0, 0.2] },
    storms: [{ at: [2640, 20, 1480], spread: [900, 380, 860], count: 190, size: 230, tint: "#40508e", bolt: "#b9a6ff", seed: 5, strikes: STROKES.map((at, i) => { const [x, y, z] = along(EYES, at - 2.6); return { at, from: [x - 60 + i * 30, y + 250, z - 40], to: [x + 70 - i * 40, y - 230, z - 90 + i * 30] }; }) }],
    flares: [{ at: 5, rise: 3, hold: 1, k: 0.22 }, { at: FLARE, rise: 1.8, hold: 7, k: 0.27 }],
    mines: MINES,
  },
  bridge: [
    { from: 14, to: 31, tall: [1.9, 1.5], side: [-1.1, -0.94], ahead: 0.2, others: [{ who: "cast.flagcaptain", side: 1.3, ahead: 0.3 }] },
    { from: 111, to: 120, tall: 1.35, side: -0.85, ahead: 0.2, others: [{ who: "cast.flagcaptain", side: 1.15, ahead: 0.4 }] },
    { from: 186, to: 203.6, tall: [1.5, 1.15], side: [-0.92, -0.78], ahead: 0.2, others: [{ who: "cast.flagcaptain", side: 1.15, ahead: 0.4 }] },
  ],
};

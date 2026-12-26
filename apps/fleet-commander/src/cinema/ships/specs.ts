// The film ships in numbers: how big each is, where her guns, drives, bays and bridge sit. No model, no page, no wait, so
// the sound, the shields and the tests can ask before anything is drawn. Metres in the hull's frame: x to the nose, y up,
// z to starboard, her middle at 0. `carriers.ts` builds from the same lines.
import type { ShipKind } from "../../names.ts";

export type XZ = readonly [x: number, z: number];
export type Works = "phase" | "rail" | "heavy" | "bay" | "guard" | "box" | "horn";
/** A gun's place on solid deck: one to each side unless `z` is 0, on her back or her belly. `feed`: the way its power comes, over solid deck, from the pod's ring at a bay's head to the gun; none for the small ones. */
export type FilmSeat = { works: Works; x: number; z: number; belly: boolean; feed: readonly XZ[] };
/** A drive's mouth: `x` is its lip, where the plume starts. */
export type FilmNozzle = { x: number; y: number; z: number; r: number; high: number; wide: number; round: true };
/** A bay for a pod: a slot clean through her, open above, below and aft. `x`, `z`: its pod's middle. `from`, `to`: its open end and its head. */
export type FilmBay = { x: number; z: number; from: number; to: number; wide: number; full: boolean };
export type FilmSpec = {
  size: { length: number; height: number; beam: number };
  /** How big her guns are, as `mounts.ts` counts it, and where they sit. */ guns: { size: number; seats: readonly FilmSeat[] };
  nozzles: readonly FilmNozzle[]; bays: readonly FilmBay[];
  /** The middle of the bridge window. */ bridge: readonly [number, number, number];
  /** The end of the gun she is built round. */ lance: readonly (readonly [number, number, number])[];
};

export const HULLS = { destroyer: 4, command: 5 } as const;
export type Hull = keyof typeof HULLS;
/** Which bays have a pod in them. Loads stay even, so she still flies straight. */
export type Load = "empty" | "part" | "full";

/** Half a pod's width and height, where along it the clamps go on, and how big it is in a hull drawn at 1. */
export const POD = { a: 150, b: 125, fore: 572, aft: -55, scale: 0.72, drive: { x: -644, r: 94 } } as const;
/** Half a bay's width, bay to bay, how long a bay is, how far each starts ahead of the next one out, the wedge's slope, and the share of it that is flat deck. */
export const HW = 114, PITCH = 252, DEEP = 1085, STAGGER = 520, SLOPE = 0.28, DECK = 0.93;
/** The stern's plane, the hull's own small drives, and how far past the nose the lance reaches. */
export const AFT = -40, CREEP = 62, REACH = 212;
/** A bell's length for its radius. */
export const BELL = 1.75;

/** A hull's lines before she is scaled: a wedge with `n` bays let into its stern, the inner ones further forward. x is 0 at the stern of the outermost. */
export function lines(size: Hull) {
  const n = HULLS[size], z = Array.from({ length: n }, (_, i) => (i - (n - 1) / 2) * PITCH), far = z[n - 1]!, apex = (far + HW + 18) / DECK / SLOPE + DEEP, nose = apex - 150;
  const stern = (at: number) => Math.round((far - Math.abs(at)) / PITCH) * STAGGER, back = AFT - 6 - CREEP * BELL, length = nose + REACH - back;
  return { n, z, far, apex, nose, stern, front: (at: number) => stern(at) + DEEP, wide: (x: number) => SLOPE * (apex - x), top: (x: number) => 160 - (100 * x) / nose, mid: (nose + REACH + back) / 2, long: length, cheek: far + HW };
}

/** How long each is, and the kind she plays. The lengths are the game's own. */
export const LONG: { readonly [H in Hull]: number } = { destroyer: 1600, command: 3900 };
export const HULL_OF: { readonly [K in ShipKind]?: Hull } = { dreadnought: "command", destroyer: "destroyer" };
export const scaleOf = (size: Hull) => LONG[size] / lines(size).long;

type Laid = readonly [works: Works, x: number, z: number, belly?: true];
/** Where the guns go, on the lines before they are scaled. */
const GUNS: { readonly [H in Hull]: { size: number; at: readonly Laid[] } } = {
  command: { size: 0.64, at: [["rail", 2830, 92], ["phase", 2250, 246], ["heavy", 1930, 300], ["phase", 1400, 456], ["bay", 1200, 520], ["rail", 420, 712], ["heavy", 130, 748], ["guard", 3130, 62], ["guard", 2540, 236], ["guard", 1720, 440], ["guard", 700, 676], ["guard", -8, 846],
    ["phase", 2500, 0, true], ["rail", 2720, 0, true], ["heavy", 2300, 236, true], ["bay", 2240, 0, true], ["heavy", 130, 748, true], ["guard", 2560, 200, true], ["guard", 1720, 440, true], ["guard", 700, 676, true], ["box", 2870, 0, true]] },
  destroyer: { size: 0.3, at: [["rail", 2420, 0], ["phase", 1850, 230], ["heavy", 1480, 314], ["bay", 1240, 356], ["rail", 380, 592], ["heavy", 140, 624], ["guard", 2640, 48], ["guard", 2130, 176], ["guard", 800, 530], ["guard", -8, 730],
    ["phase", 2100, 0, true], ["rail", 2300, 0, true], ["heavy", 1900, 190, true], ["bay", 1750, 0, true], ["heavy", 140, 624, true], ["guard", 2050, 210, true], ["guard", 800, 530, true], ["box", 2240, 146, true]] },
};

export function specOf(size: Hull, load: Load): FilmSpec {
  const l = lines(size), k = scaleOf(size), X = (x: number) => (x - l.mid) * k, { size: big, at } = GUNS[size], e0 = DECK * l.wide(AFT);
  const outward = (z: number) => Math.round(Math.abs(z) / PITCH - (l.n % 2 ? 0 : 0.5));
  const bays = l.z.map((z): FilmBay => ({ x: X(l.front(z) - 594), z: z * k, from: X(l.stern(z)), to: X(l.front(z)), wide: 2 * HW * k, full: load === "full" || (load === "part" && (l.n === 5 ? outward(z) !== 1 : outward(z) === 1)) }));
  const nozzle = (x: number, z: number, r: number): FilmNozzle => ({ x: x - r * BELL, y: 0, z, r: r * 0.95, high: r * 0.95, wide: r * 0.95, round: true });
  // Out from the pod's ring at the head of the nearest bay that ends behind the gun, and round the citadel if it stands in the way; to the ones on the quarters, back along the outside of the outermost, from where the deck is first wide enough for it.
  const feed = (works: Works, x: number, z: number): XZ[] => {
    if (works === "guard" || works === "horn") return [];
    const head = (b: number): XZ => [l.front(b) + 60, b], b = l.z.filter((v) => v >= 0 && l.front(v) + 60 < x).sort((p, q) => Math.abs(p - z) - Math.abs(q - z))[0], wide = x > l.front(l.n % 2 ? 0 : PITCH / 2) + 600 ? Math.max(z, 176) : z, path: XZ[] = b === undefined ? [[l.front(l.far) - 330, l.cheek + 30], [Math.max(x + 110, Math.min(l.front(l.far) - 400, x + 200)), l.cheek + 30], [x + 80, z]] : [head(b), [l.front(b) + 60, wide], [x - (wide === z ? 110 : 170), wide], [x - 110, z]];
    return path.map(([px, pz]) => [X(px), pz * k]);
  };
  return {
    size: { length: LONG[size], height: 2 * 235 * k, beam: 2 * l.wide(AFT) * k },
    guns: { size: big, seats: at.map(([works, x, z, belly]) => ({ works, x: X(x), z: z * k, belly: !!belly, feed: feed(works, x, z) })) },
    nozzles: [...[1, -1].map((s) => nozzle(X(AFT - 6), ((s * (l.cheek + e0)) / 2) * k, CREEP * k)), ...bays.filter((b) => b.full).map((b) => nozzle(b.x + POD.drive.x * POD.scale * k, b.z, POD.drive.r * POD.scale * k))],
    bays, bridge: [X(l.front(l.z[Math.floor(l.n / 2)]!) + 440), (l.top(l.front(0) + 400) + 145) * k, 0], lance: [[X(l.nose + REACH), (-l.top(l.nose) - 26) * k, 0]],
  };
}

const LOADED: { readonly [H in Hull]: Load } = { command: "part", destroyer: "part" };
/** A kind's film ship in numbers, or null when she has none and wears the game's hull. */
export function filmSpec(kind: ShipKind): FilmSpec | null { const h = HULL_OF[kind]; return h ? specOf(h, LOADED[h]) : null; }

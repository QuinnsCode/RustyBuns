// The film ships in numbers: how big each is, where her guns, drives, bays and bridge sit. No model, no page, no wait, so
// the sound, the shields and the tests can ask before anything is drawn. Metres in the hull's frame: x to the nose, y up,
// z to starboard, her middle at 0. `carriers.ts` builds from the same lines.
import type { ShipKind } from "../../names.ts";

export type XZ = readonly [x: number, z: number];
/** The last two are what keeps small things off her: `guard` is the close-in gun, for missiles, rockets and what gets through; `slag` throws hot slag wide across the path of a wing of craft. */
export type Works = "phase" | "rail" | "heavy" | "bay" | "box" | "horn" | "guard" | "slag";
/** A gun's place on solid deck: one to each side unless `z` is 0, on her back or her belly. `feed`: the way its power comes, over solid deck, from the pod's ring at a bay's head to the gun; none for the small ones. */
export type FilmSeat = { works: Works; x: number; z: number; belly: boolean; feed: readonly XZ[]; /** Its own size, where it isn't the ship's. */ size?: number; /** Only on the side `z` says: for a ship whose sides differ. */ alone?: true; /** Built into the ship, its foot this high: she turns to aim it, and all of it that moves is its barrel, `slung` in `guns.ts`. */ fixed?: number };
/** A drive's mouth: `x` is its lip, where the plume starts. */
export type FilmNozzle = { x: number; y: number; z: number; r: number; high: number; wide: number; round: true; /** Stolen from the navy and overfed: `flames` in `firing.ts` says how it burns. */ forced?: true };
/** A bay for a pod: a slot clean through her, open above, below and aft. `x`, `z`: its pod's middle. `from`, `to`: its open end and its head. */
export type FilmBay = { x: number; z: number; from: number; to: number; wide: number; full: boolean };
/** A searchlight's place: its foot on the plate, on her back (`up` 1) or under her, and the radius of its glass. `beam`: narrow, and a long way. `bowl`: a flood. */
export type LampSeat = { kind: "beam" | "bowl"; x: number; y: number; z: number; up: 1 | -1; r: number };
/** How far above its foot a lamp tilts, for a glass of radius 10. */
export const tiltOf = { beam: 15, bowl: 10.6 } as const;
/** What the films can put on the stage: every kind the game has, and ships only the films know. */
export type FilmKind = ShipKind | "sniper" | /** The Hive carrier, new: not `carrier` until the owner has said so, or the films would be wearing it. */ "hive";
export type FilmSpec = {
  size: { length: number; height: number; beam: number };
  /** How big her guns are, as `mounts.ts` counts it, and where they sit. */ guns: { size: number; seats: readonly FilmSeat[] };
  nozzles: readonly FilmNozzle[]; bays: readonly FilmBay[];
  /** The middle of the bridge window. */ bridge: readonly [number, number, number];
  /** The end of the gun she is built round. */ lance: readonly (readonly [number, number, number])[];
  lamps?: readonly LampSeat[];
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
  command: { size: 0.64, at: [["rail", 2830, 92], ["phase", 2250, 246], ["heavy", 1930, 300], ["phase", 1400, 456], ["bay", 1200, 520], ["rail", 420, 712], ["heavy", 130, 748], ["guard", 3130, 62], ["guard", 2540, 236], ["guard", 1720, 440], ["guard", 700, 676], ["guard", -8, 846], ["slag", 2690, 190], ["slag", 2130, 318], ["slag", 1570, 480], ["slag", 960, 620], ["slag", 340, 788],
    ["phase", 2500, 0, true], ["rail", 2720, 0, true], ["heavy", 2300, 236, true], ["bay", 2240, 0, true], ["heavy", 130, 748, true], ["guard", 2560, 200, true], ["guard", 1720, 440, true], ["guard", 700, 676, true], ["slag", 2100, 330, true], ["slag", 1250, 550, true], ["slag", 380, 770, true], ["box", 2870, 0, true]] },
  destroyer: { size: 0.3, at: [["rail", 2420, 0], ["phase", 1850, 230], ["heavy", 1480, 314], ["bay", 1240, 356], ["rail", 380, 592], ["heavy", 140, 624], ["guard", 2640, 48], ["guard", 2130, 176], ["guard", 800, 530], ["guard", -8, 730], ["slag", 1680, 312], ["slag", 1010, 492], ["slag", 600, 598],
    ["phase", 2100, 0, true], ["rail", 2300, 0, true], ["heavy", 1900, 190, true], ["bay", 1750, 0, true], ["heavy", 140, 624, true], ["guard", 2050, 210, true], ["guard", 800, 530, true], ["slag", 1500, 360, true], ["slag", 620, 590, true], ["box", 2240, 146, true]] },
};

export function specOf(size: Hull, load: Load): FilmSpec {
  const l = lines(size), k = scaleOf(size), X = (x: number) => (x - l.mid) * k, { size: big, at } = GUNS[size], e0 = DECK * l.wide(AFT);
  const outward = (z: number) => Math.round(Math.abs(z) / PITCH - (l.n % 2 ? 0 : 0.5));
  const bays = l.z.map((z): FilmBay => ({ x: X(l.front(z) - 594), z: z * k, from: X(l.stern(z)), to: X(l.front(z)), wide: 2 * HW * k, full: load === "full" || (load === "part" && (l.n === 5 ? outward(z) !== 1 : outward(z) === 1)) }));
  const nozzle = (x: number, z: number, r: number): FilmNozzle => ({ x: x - r * BELL, y: 0, z, r: r * 0.95, high: r * 0.95, wide: r * 0.95, round: true });
  // Out from the pod's ring at the head of the nearest bay that ends behind the gun, and round the citadel if it stands in the way; to the ones on the quarters, back along the outside of the outermost, from where the deck is first wide enough for it.
  const feed = (works: Works, x: number, z: number): XZ[] => {
    if (works === "guard" || works === "slag" || works === "horn") return [];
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


/** The Liberation's two, both a graft: a tanker's drum behind, a freighter's bow in front, a bare truss between. Neither half lines up with the other, so most of their guns stand alone. */
const bells = (at: readonly (readonly [x: number, y: number, z: number, r: number])[]): FilmNozzle[] => at.map(([x, y, z, r]) => ({ x: x - r * BELL, y, z, r: r * 0.95, high: r * 0.95, wide: r * 0.95, round: true }));
const seat = (works: Works, x: number, z: number, size: number, belly = false): FilmSeat => ({ works, x, z, belly, feed: [], size, alone: true });
export const DRIVES = { cruiser: [[-478, 0, 93, 54], [-478, 0, -25, 54]], corvette: [[-209, 0, 13, 34]], sniper: [[-466, -108, 0, 64], [-492, -30, 158, 42], [-492, -30, -158, 42]], hive: [[-530, 0, 74, 70], [-530, 0, -74, 70], [-584, 0, 262, 44], [-584, 0, -262, 44]] } as const;
/** All theirs but a sniper's boosters are the navy's, cut out of wrecks. Nobody finds many, so a ship has one or two, and each is overfed. */
const taken = (all: FilmNozzle[], n = all.length): FilmNozzle[] => all.map((b, i) => (i < n ? { ...b, forced: true } : b));
const GRAFTS: { readonly [K in FilmKind]?: FilmSpec } = {
  // The gun is the ship. `sniper.ts` draws what holds it, and its barrel ends at `lance`.
  sniper: {
    size: { length: 1180, height: 400, beam: 440 }, nozzles: taken(bells(DRIVES.sniper), 1), bays: [], bridge: [292, -104, -70], lance: [[592, 40, 0]], lamps: [{ kind: "beam", x: 196, y: 112, z: 0, up: 1, r: 30 }],
    guns: { size: 0.4, seats: [{ ...seat("horn", 592 - 1010 * 0.86, 0, 0.86), fixed: 40 - 78 * 0.86 }, seat("guard", -240, 158, 0.6), seat("guard", -240, -158, 0.6), seat("guard", -100, 0, 0.6, true)] },
  },
  hive: {
    size: { length: 1360, height: 330, beam: 700 }, nozzles: taken(bells(DRIVES.hive), 2), bays: [], bridge: [570, 100, -8], lance: [], lamps: [{ kind: "beam", x: 392, y: 34, z: 172, up: 1, r: 36 }],
    guns: { size: 0.5, seats: [seat("heavy", 120, 0, 0.58), seat("rail", -166, 0, 0.55), seat("bay", 330, 0, 0.42), seat("heavy", 120, 0, 0.5, true), seat("box", -166, 0, 0.5, true),
      ...([1, -1] as const).flatMap((s) => [seat("slag", -350, s * 228, 0.62), seat("slag", 60, s * 228, 0.62), seat("guard", 230, s * 228, 0.62), seat("guard", -130, s * 228, 0.62), seat("slag", -140, s * 228, 0.62, true), seat("guard", 200, s * 228, 0.62, true)]), seat("guard", 486, 84, 0.62), seat("guard", 486, -66, 0.62)] },
  },
  cruiser: {
    size: { length: 1180, height: 270, beam: 300 }, nozzles: taken(bells(DRIVES.cruiser)), bays: [], bridge: [470, 87, -12], lance: [], lamps: [{ kind: "beam", x: 196, y: 40, z: 118, up: 1, r: 28 }],
    guns: { size: 0.5, seats: [seat("horn", 58, 0, 0.5), seat("heavy", 420, -94, 0.28), seat("heavy", 350, -46, 0.28, true), /* Clear of the long gun's barrel overhead when it lies along her. */ seat("bay", 335, 23, 0.22), seat("box", 440, -70, 0.36, true),
      seat("slag", -300, 34, 0.55), seat("slag", -160, 34, 0.55), seat("slag", -230, 34, 0.6, true), seat("guard", 128, 74, 0.5), seat("guard", -12, -74, 0.5), seat("guard", 480, -98, 0.6), seat("guard", 290, -100, 0.6, true), seat("guard", -310, 34, 0.6, true)] },
  },
  corvette: {
    size: { length: 540, height: 150, beam: 160 }, nozzles: taken(bells(DRIVES.corvette)), bays: [], bridge: [211, 42, -6], lance: [], lamps: [{ kind: "beam", x: 88, y: 14, z: 60, up: 1, r: 15 }],
    guns: { size: 0.32, seats: [seat("heavy", 43, 0, 0.32), seat("bay", 150, 8, 0.18), seat("box", 205, -20, 0.24, true), seat("guard", -110, 13, 0.55), seat("guard", 150, -20, 0.55, true)] },
  },
};

// ---- the navy's two wedges (canopy.ts) ----
export type WedgeKind = "dreadnought" | "destroyer";
type Pod = "power" | "crew" | "supply" | "arms";
type WedgeLines = {
  /** The size of her fittings: 1 on the flagship. */ s: number;
  /** Half her outline, stern corner to nose: the plan she has always had. */ plan: readonly XZ[];
  /** Half the gap between the canopies aft, and at the nose; where the roof peaks and the gap starts to close. */ open: number; shut: number; peak: number;
  /** A panel's thickness at her spine, and how far the canopy climbs from its edge to her middle, above and below. */ thick: number; roof: number; keel: number;
  /** How far each joint between panels runs forward from her edge to her middle. */ sweep: number;
  /** Where the beams cross her, stern to nose, and the joints between panels out from the middle, as shares of her half beam. */ stations: readonly number[]; rows: readonly number[];
  /** What is parked between one beam and the next. */ cargo: readonly (Pod | null)[];
  /** The engine block: its back and front, half its width, and its bells. */ stern: number; block: number; wide: number; bells: readonly (readonly [z: number, r: number])[];
  guns: { from: number; to: number; r: number; z: number }; hangar: { from: number; to: number; wide: number }; drum: { x: number; r: number; bore: number; holes: readonly (readonly [n: number, far: number])[] };
};
export const WEDGES: { readonly [K in WedgeKind]: WedgeLines } = {
  dreadnought: {
    s: 1, plan: [[-1850, 700], [-1350, 950], [-300, 661], [900, 330], [1950, 0]], open: 82, shut: 7, peak: -300, thick: 27, roof: 128, keel: 74, sweep: 170,
    stations: [-1850, -1350, -1000, -650, -300, 100, 500, 900, 1300, 1950], rows: [0, 0.36, 0.7, 1], cargo: [null, "power", "power", "crew", "crew", "supply", "supply", "arms", null],
    stern: -1790, block: -1400, wide: 620, bells: [[-400, 66], [-200, 72], [0, 72], [200, 72], [400, 66]],
    guns: { from: -300, to: 1660, r: 25, z: 50 }, hangar: { from: -320, to: -1150, wide: 300 }, drum: { x: -60, r: 192, bore: 32, holes: [[1, 0], [6, 74], [12, 150]] },
  },
  destroyer: {
    s: 0.45, plan: [[-760, 300], [-540, 410], [800, 0]], open: 37, shut: 4, peak: -200, thick: 12, roof: 58, keel: 33, sweep: 76,
    stations: [-760, -540, -370, -200, -30, 140, 310, 480, 800], rows: [0, 0.4, 0.72, 1], cargo: [null, "power", "crew", "crew", "supply", "supply", "arms", null],
    stern: -735, block: -560, wide: 262, bells: [[-160, 29], [-54, 32], [54, 32], [160, 29]],
    guns: { from: -225, to: 700, r: 13, z: 0 }, hangar: { from: -250, to: -480, wide: 120 }, drum: { x: -120, r: 116, bore: 32, holes: [[1, 0], [6, 74]] },
  },
};
export type Wedge = ReturnType<typeof wedge>;
/** A wedge's lines as surfaces: how wide she is, how far the canopies stand off her middle plane, and where her deck and keel lie. */
export function wedge(l: WedgeLines) {
  const nose = l.plan.at(-1)![0], fall = (x: number) => Math.min(1, Math.max(0, (nose - x) / (nose - l.peak)));
  const half = (x: number) => { for (let i = 0; i + 1 < l.plan.length; i++) { const [a, p] = l.plan[i]!, [b, q] = l.plan[i + 1]!; if (x <= b || i + 2 === l.plan.length) return Math.max(0, p + ((Math.max(x, l.plan[0]![0]) - a) / (b - a)) * (q - p)); } return 0; };
  const gap = (x: number) => l.shut + (l.open - l.shut) * fall(x);
  /** From her middle plane out to the inside of a canopy, `t` of the way from her spine to her edge. */
  const under = (x: number, t: number, up: 1 | -1) => gap(x) + (up > 0 ? l.roof : l.keel) * fall(x) * (1 - t);
  const share = (x: number, z: number) => { const h = half(x); return h ? Math.min(1, Math.abs(z) / h) : 1; };
  /** A panel's thickness: full at her spine, thin as a blade at her edge and her nose. */
  const skin = (x: number, t: number) => l.thick * (1 - 0.66 * t) * (0.4 + 0.6 * fall(x));
  /** Where joint `i` crosses the line `t` of the way out: the inside of the canopy, or its weather side. */
  const on = (i: number, t: number, up: 1 | -1, out: 0 | 1): readonly [number, number, number] => { const e = l.stations[i]!, last = l.stations.length - 1, x = e + (i && i < last ? l.sweep * (1 - t) : 0), z = half(e) * t, s = i === last ? t : share(x, z); return [x, up * (under(x, s, up) + out * skin(x, s)), z]; };
  return { ...l, half, gap, under, skin, on, /** How tall a pod is: clear of both canopies at the edge. */ tall: l.open * 1.5, deck: (x: number, z: number) => under(x, share(x, z), 1) + skin(x, share(x, z)), keel: (x: number, z: number) => under(x, share(x, z), -1) + skin(x, share(x, z)) };
}
/** How far a long gun's bore lies above the deck, in half-widths of the gun. */
export const LIFT = 1.15;
const mouths = (kind: WedgeKind) => { const w = wedge(WEDGES[kind]), { to, r, z } = w.guns, y = w.deck(to, 0) + r * LIFT; return (z ? [z, -z] : [0]).map((side) => [to, y, side] as const); };
/** The navy's four floods, `z` out on her back and under her. They stand level with the forward rail guns and inboard of them: further on, one would be in front of a muzzle. */
const bowls = (kind: WedgeKind, x: number, [back, belly]: readonly [number, number], r: number): LampSeat[] => { const w = wedge(WEDGES[kind]); return ([1, -1] as const).flatMap((up) => { const z = up > 0 ? back : belly; return [z, -z].map((side): LampSeat => ({ kind: "bowl", x, y: up > 0 ? w.deck(x, z) : -w.keel(x, z), z: side, up, r })); }); };
const pair = (works: Works, x: number, z: number, size: number, belly = false): FilmSeat => ({ works, x, z, belly, feed: [], size });
const WEDGE_SPECS: { readonly [K in WedgeKind]: FilmSpec } = {
  dreadnought: {
    size: { length: 3900, height: 920, beam: 1900 }, nozzles: bells(WEDGES.dreadnought.bells.map(([z, r]) => [WEDGES.dreadnought.stern - 4, 0, z, r] as const)), bays: [], bridge: [-1130, 440, 0], lance: mouths("dreadnought"), lamps: bowls("dreadnought", 700, [130, 68], 32),
    guns: { size: 0.9, seats: [pair("rail", 760, 230, 0.85), pair("phase", 420, 322, 0.9), pair("heavy", 60, 400, 0.95), pair("phase", -280, 430, 0.95), pair("heavy", -640, 520, 0.95), pair("heavy", -960, 610, 0.95), pair("phase", -1330, 690, 0.95), pair("bay", -1640, 200, 0.7),
      pair("guard", 1180, 190, 0.75), pair("guard", 600, 368, 0.8), pair("slag", 240, 468, 0.85), pair("guard", -120, 565, 0.8), pair("slag", -470, 655, 0.85), pair("guard", -820, 748, 0.8), pair("slag", -1160, 842, 0.85), pair("guard", -1560, 780, 0.8),
      pair("rail", 760, 150, 0.8, true), pair("phase", 380, 0, 0.9, true), pair("heavy", -420, 420, 0.9, true), pair("box", -1350, 300, 0.8, true), pair("heavy", -1500, 560, 0.9, true), pair("guard", 1100, 90, 0.75, true), pair("slag", 180, 400, 0.85, true), pair("guard", -760, 600, 0.8, true), pair("slag", -1120, 720, 0.85, true)] },
  },
  destroyer: {
    size: { length: 1600, height: 400, beam: 820 }, nozzles: bells(WEDGES.destroyer.bells.map(([z, r]) => [WEDGES.destroyer.stern - 2, 0, z, r] as const)), bays: [], bridge: [-290, 122, 0], lance: mouths("destroyer"), lamps: bowls("destroyer", 250, [32, 32], 15),
    guns: { size: 0.45, seats: [pair("rail", 330, 66, 0.42), pair("phase", 150, 104, 0.45), pair("heavy", -40, 140, 0.45), pair("phase", -230, 180, 0.45), pair("heavy", -430, 220, 0.45), pair("bay", -650, 90, 0.36),
      pair("guard", 420, 88, 0.42), pair("slag", 40, 198, 0.45), pair("guard", -130, 245, 0.42), pair("slag", -330, 305, 0.45), pair("guard", -560, 350, 0.42),
      pair("phase", 180, 0, 0.45, true), pair("heavy", -300, 200, 0.45, true), pair("box", -600, 130, 0.36, true), pair("guard", 330, 60, 0.42, true), pair("slag", -60, 180, 0.45, true), pair("guard", -480, 290, 0.42, true)] },
  },
};
const isWedge = (kind: FilmKind): kind is WedgeKind => kind === "dreadnought" || kind === "destroyer";
export const wedgeOf = (kind: FilmKind): WedgeKind | null => (isWedge(kind) ? kind : null);

/** A kind's film ship in numbers, or null when she has none and wears the game's hull. */
export function filmSpec(kind: FilmKind): FilmSpec | null { return isWedge(kind) ? WEDGE_SPECS[kind] : (GRAFTS[kind] ?? null); }

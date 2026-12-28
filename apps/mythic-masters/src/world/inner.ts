// The world under the world (#8482): one cavern so big it has a jungle, a river and clouds of its own, behind the rope at
// the back of the show cave (region 8). This is where it is and how you walk it: a black passage, a geode, a ledge with
// the whole place under it, a way down, the wood under the fallen roof, a river with a beach, and the Underkin's lamps on
// the far wall. Local metres, the way in at the origin, the place running off to -z. No three.js: inner-view.ts draws it.
import { arr, obj, str } from "@rustybuns/util/guard";
import { mulberry32 } from "@rustybuns/util";
import INNER_JSON from "../../content/inner.json";

export interface Spot3 { x: number; y: number; z: number }
const Line = str(240, { min: 1 });
/** content/inner.json: what the place says. */
export const Words = obj({
  name: str(40), rope: Line, enter: Line, geode: Line, ledge: Line, shaft: Line, beach: Line, leave: Line, lamp: arr(Line, 3),
  burr: arr(Line, 4), burrWaits: Line, granny: arr(Line, 4), grannyWaits: Line, delve: arr(Line, 4),
  tape: obj({ title: str(60), lines: arr(Line, 6) }),
});
export const WORDS = Words(INNER_JSON);

/** The hall: its middle, its half widths, and how high its roof stands. */
export const HALL = { x: 0, z: -232, rx: 118, rz: 168, roof: 96 } as const;
/** Where the roof fell in. */
export const HOLE = { x: 22, z: -212, r: 34 } as const;
export const GEODE = { x: 0, y: 24.2, z: -34, r: 8 } as const;
export const LEDGE = { x: 0, y: 26, z: -76, r: 7 } as const;
/** The passage in, through the geode and out onto the ledge. */
export const PASSAGE: readonly Spot3[] = [{ x: 0, y: 24, z: 3 }, { x: 2.5, y: 24, z: -9 }, { x: -1.5, y: 24.3, z: -21 }, { x: 0, y: 24.2, z: -34 }, { x: -1, y: 24.4, z: -46 }, { x: 2.5, y: 25.2, z: -57 }, { x: 0, y: 26, z: -70 }];
export const PASSAGE_W = 3.4;
/** Down from the ledge along the left wall. */
export const RAMP: readonly Spot3[] = [{ x: 0, y: 26, z: -74 }, { x: -22, y: 24.5, z: -81 }, { x: -48, y: 19, z: -98 }, { x: -68, y: 12, z: -130 }, { x: -60, y: 5, z: -166 }, { x: -40, y: 0.4, z: -190 }];
export const RAMP_W = 4.6;
/** The river: in at the right, round behind the wood, out at the left. */
export const RIVER: readonly { x: number; z: number }[] = [{ x: 122, z: -168 }, { x: 84, z: -226 }, { x: 46, z: -286 }, { x: 4, z: -306 }, { x: -50, z: -300 }, { x: -92, z: -268 }, { x: -124, z: -240 }];
export const RIVER_W = 15;
export const WATER = -0.9;
export const BRIDGE = { a: { x: 13, y: 0.75, z: -283 }, b: { x: 11, y: 0.35, z: -319 }, w: 2.4 } as const;
/** The far wall, where the lamps are. */
export const VILLAGE = { x: 4, z: -366 } as const;
/** The trodden way from the ramp's foot, through the wood, past the beach and over the bridge to the lamps. */
export const TRAIL: readonly { x: number; z: number }[] = [{ x: -40, z: -190 }, { x: -18, z: -200 }, { x: 4, z: -218 }, { x: 14, z: -240 }, { x: 2, z: -264 }, { x: -8, z: -282 }, { x: 13, z: -281 }, { x: 11, z: -321 }, { x: 6, z: -344 }, { x: 4, z: -362 }];
/** The five sights on the way, each with how near counts as seeing it. */
export const SIGHTS = [
  { id: "geode", x: 0, z: -34, r: 6 }, { id: "ledge", x: 0, z: -77, r: 8 }, { id: "shaft", x: 4, z: -218, r: 12 }, { id: "beach", x: -8, z: -284, r: 9 }, { id: "village", x: 4, z: -354, r: 12 },
] as const;
export type Sight = (typeof SIGHTS)[number]["id"];
/** The three road lamps that went out: the errand. */
export const LAMPS = [{ x: -62.5, z: -160 }, { x: 8.5, z: -224 }, { x: -10.8, z: -280.5 }] as const;
export const PEOPLE = { burr: { x: 2.6, z: -72, yaw: -2.6 }, granny: { x: 6.4, z: -356, yaw: 1.5 }, delve: { x: -16, z: -285, yaw: -0.4 } } as const;
export type Who = keyof typeof PEOPLE;
export const WILDS = [{ id: "tatzelwurm", level: 3, x: 44, z: -196 }, { id: "kongamato", level: 5, x: -70, z: -232 }, { id: "grootslang", level: 8, x: 66, z: -330 }] as const;
export const START: Spot3 = { x: 0.6, y: 24, z: -1 };

const clamp01 = (v: number) => Math.min(1, Math.max(0, v)), ease = (a: number, b: number, v: number) => { const k = clamp01((v - a) / (b - a)); return k * k * (3 - 2 * k); };
/** A smooth lump of noise, 0 to 1, `s` lumps a metre. */
export function lumps(x: number, z: number, s: number): number {
  const X = x * s, Z = z * s, i = Math.floor(X), j = Math.floor(Z), u = X - i, v = Z - j, f = u * u * (3 - 2 * u), g = v * v * (3 - 2 * v);
  const h = (a: number, b: number) => { const n = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return n - Math.floor(n); };
  return (h(i, j) * (1 - f) + h(i + 1, j) * f) * (1 - g) + (h(i, j + 1) * (1 - f) + h(i + 1, j + 1) * f) * g;
}
/** How far (x, z) is from a line of points, and the line's height at the nearest one (0 where it has none). */
export function along(line: readonly { x: number; z: number; y?: number }[], x: number, z: number): { off: number; y: number } {
  let off = Infinity, y = 0;
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1]!, b = line[i]!, dx = b.x - a.x, dz = b.z - a.z, t = clamp01(((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz)), d = Math.hypot(x - a.x - dx * t, z - a.z - dz * t);
    if (d < off) { off = d; y = (a.y ?? 0) + ((b.y ?? 0) - (a.y ?? 0)) * t; }
  }
  return { off, y };
}
/** 0 in the hall's middle, 1 at its wall. */
export const outward = (x: number, z: number) => Math.hypot((x - HALL.x) / HALL.rx, (z - HALL.z) / HALL.rz);

/** The ground of the hall, the bridge aside: rolling, banked at the walls, a hill of fallen roof under the hole, the
 *  river's bed, and the spur the ledge and the way down stand on. */
export function ground(x: number, z: number): number {
  const e = outward(x, z), hill = Math.hypot(x - HOLE.x, z - HOLE.z), river = along(RIVER, x, z).off;
  let y = 1.5 * lumps(x, z, 0.045) + 0.7 * lumps(x, z, 0.13) + 9 * ease(0.8, 1.02, e) + 7.5 * Math.exp(-((hill / 24) ** 2));
  const trod = ease(4, 1.4, along(TRAIL, x, z).off); y -= 0.35 * trod;
  const beach = z > -300 && x < 24 ? 9 : 4.5; // a long shelf of sand on the near side
  y = -3.4 + (y + 3.4) * ease(RIVER_W / 2 - 3, RIVER_W / 2 + beach, river);
  const flat = Math.hypot(x - VILLAGE.x, z - VILLAGE.z); y += (1.6 - y) * ease(34, 16, flat) * ease(RIVER_W / 2 + 2, RIVER_W / 2 + 12, river);
  const ramp = along(RAMP, x, z), ledge = Math.hypot(x - LEDGE.x, z - LEDGE.z);
  const spur = Math.max(ramp.y - 1.75 * Math.max(0, ramp.off - RAMP_W / 2), LEDGE.y - 2.4 * Math.max(0, ledge - LEDGE.r));
  return Math.max(y, spur);
}
/** The bridge's deck over (x, z), sagging in the middle; undefined off it. */
export function deck(x: number, z: number): number | undefined {
  const { a, b, w } = BRIDGE, dx = b.x - a.x, dz = b.z - a.z, L = dx * dx + dz * dz, t = ((x - a.x) * dx + (z - a.z) * dz) / L;
  if (t < 0 || t > 1 || Math.hypot(x - a.x - dx * t, z - a.z - dz * t) > w / 2) return undefined;
  return a.y + (b.y - a.y) * t - 0.6 * Math.sin(t * Math.PI);
}

/** Stone standing in the hall: stalagmites, and columns that go up to the roof. */
export interface Pillar { x: number; z: number; r: number; h: number; column: boolean; seed: number }
export const PILLARS: readonly Pillar[] = (() => {
  const r = mulberry32(8481), out: Pillar[] = [];
  const clear = (x: number, z: number, room: number) => outward(x, z) < 0.93 && along(TRAIL, x, z).off > room + 3 && along(RAMP, x, z).off > room + 5 && along(RIVER, x, z).off > RIVER_W / 2 + room
    && Math.hypot(x - LEDGE.x, z - LEDGE.z) > 16 + room && Math.hypot(x - VILLAGE.x, z - VILLAGE.z) > 24 + room && !out.some((p) => Math.hypot(p.x - x, p.z - z) < p.r + room + 1.5)
    && WILDS.every((w) => Math.hypot(w.x - x, w.z - z) > room + 5) && !(Math.abs(x) < 16 && z > -200 && z < -84); // nothing in the way of the view from the ledge
  // the big ones by hand: they frame the view
  for (const [x, z, rad, h, column] of [[-34, -148, 6.5, 34, 0], [48, -140, 7.5, 0, 1], [74, -186, 6, 27, 0], [-86, -196, 7, 0, 1], [-52, -252, 5.5, 31, 0], [86, -262, 7, 0, 1], [-66, -336, 6.5, 0, 1], [52, -350, 5.5, 24, 0]] as const) out.push({ x, z, r: rad, h, column: column === 1, seed: out.length + 1 });
  for (let i = 0; i < 900 && out.length < 84; i++) {
    const a = r() * Math.PI * 2, k = Math.sqrt(r()) * 0.95, x = HALL.x + Math.cos(a) * HALL.rx * k, z = HALL.z + Math.sin(a) * HALL.rz * k, rad = 0.5 + r() ** 3 * 2.6;
    if (Math.hypot(x - HOLE.x, z - HOLE.z) > 30 && clear(x, z, rad)) out.push({ x, z, r: rad, h: rad * (1.3 + r() * 2.6), column: false, seed: i });
  }
  return out;
})();

const inPassage = (x: number, z: number) => {
  if (z > 4 || z < -71) return undefined;
  const p = along(PASSAGE, x, z);
  return p.off < PASSAGE_W / 2 - 0.35 || Math.hypot(x - GEODE.x, z - GEODE.z) < GEODE.r - 2.6 ? p.y : undefined;
};
/** The floor you can stand on at (x, z) coming from height `y`; undefined where there is rock, deep water or a drop. */
export function floorAt(x: number, z: number, y: number): number | undefined {
  const p = inPassage(x, z); if (p !== undefined) return p;
  const d = deck(x, z); if (d !== undefined && Math.abs(d - y) < 1.2) return d;
  if (z > -68 || (outward(x, z) > 0.93 && Math.hypot(x - LEDGE.x, z - LEDGE.z) > LEDGE.r && along(RAMP, x, z).off > RAMP_W / 2)) return undefined;
  const g = ground(x, z);
  if (g < WATER - 0.55 || Math.abs(g - y) > 0.9) return undefined;
  return PILLARS.some((q) => Math.hypot(q.x - x, q.z - z) < q.r * 0.86 + 0.35) ? undefined : g;
}
const TURNS = [0, 0.35, -0.35, 0.7, -0.7, 1.05, -1.05];
/** A step by (dx, dz): straight on, or sliding along whatever is there, or not at all. Nothing here lets you fall. */
export function step(at: Spot3, dx: number, dz: number): Spot3 {
  const far = Math.hypot(dx, dz); if (!far) return at;
  for (const a of TURNS) {
    const c = Math.cos(a), s = Math.sin(a), x = at.x + (dx * c - dz * s) * c, z = at.z + (dz * c + dx * s) * c, y = floorAt(x, z, at.y);
    if (y === undefined || Math.abs(y - at.y) > 0.3) continue;
    // too steep is judged over a stride, not a footstep: the seams of the ground are little kerbs, a cliff is a cliff all the way
    const k = 0.6 / far, ax = at.x + (x - at.x) * k, az = at.z + (z - at.z) * k;
    if (z > -69 || deck(ax, az) !== undefined || deck(x, z) !== undefined || Math.abs(ground(ax, az) - at.y) < 0.92) return { x, y, z };
  }
  return at;
}
/** Water over the floor, metres. */
export const depth = (at: Spot3) => (deck(at.x, at.z) !== undefined && at.y > WATER ? 0 : Math.max(0, at.z < -69 ? WATER - at.y : 0));
/** Back out of the way in. */
export const outside = (at: Spot3) => at.z > 2;
/** Which way the sun comes in at `hour`: a direction to it. The patch it makes crosses the hall through the day. */
export function sunAt(hour: number): { x: number; y: number; z: number; up: number } {
  const lean = ((hour - 12.4) / 6) * 0.95, x = Math.tan(Math.max(-0.95, Math.min(0.95, lean))) * 0.8, z = 0.16, L = Math.hypot(x, 1, z);
  return { x: x / L, y: 1 / L, z: z / L, up: ease(5.6, 8, hour) * (1 - ease(17, 19.4, hour)) };
}

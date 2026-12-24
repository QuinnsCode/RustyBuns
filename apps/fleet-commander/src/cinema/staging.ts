// A battle staged for the camera, as plain data with no three.js in it: who is there and how they move, who fires on
// whom and when, what blows up. Every number is a second of the scene's own world or battle units (a Lance destroyer is
// 190 long), so a shot can be asked for at any second, and a slow take slows the guns with it. `src/cinema/bake.ts`
// turns it into fire, `src/cinema/stage.ts` draws it.
import type { Role, ShipKind, Side } from "../names.ts";
import type { Vec } from "./fx.ts";
import type { Launch, Patrol } from "./launch.ts";

export interface Actor {
  id: string; kind: ShipKind;
  at: Vec; vel?: Vec;
  /** Flown instead of `at` and `vel`: timed points it goes through, nose first, leaning into its turns. */
  path?: Flight["path"];
  /** It has weight: its nose goes into a turn this many seconds before its way bends, and it does not lean. */
  heavy?: number;
  /** The way its own drives take it, when something else has pushed it off that: its nose goes by this. */
  steers?: Flight["path"];
  /** Its shield, up until this second, worn thin over its last `failing` seconds. `tuned`: when its strength is moved across to the other side. */
  shield?: { until: number; failing?: number; tuned?: readonly { at: number; to: 1 | -1 }[] };
  /** Its plating, whole until this second: rounds that get past the shield spark, scorch and glance off it, and nothing burns. */
  armor?: number;
  /** It comes about: turns this far (radians) off its way between these seconds. */
  swing?: { from: number; to: number; yaw: number };
  /** What its one reactor is asked for beyond what it has: lights and drives sink together. `trips`: the second it shuts down. Then the drives go cold, a few lamps stay lit, and it keeps the way and the turn it had. */
  strain?: readonly { from: number; to: number; by: number }[]; trips?: number;
  /** Yaw, pitch and roll in radians: yaw 0 puts the nose along +x, a quarter turn along -z. */
  turn?: Vec; spin?: Vec;
  /** It comes out of hyperspace at this second, or goes into it. */
  comes?: number; leaves?: number;
  /** Its drives, 0 (cold) to 1, and the second its power fails. */
  drive?: number; dark?: number;
  /** It breaks: the second, and where along it (-1 stern, 1 nose). `apart`: how hard the pieces are thrown. */
  breaks?: { at: number; cuts: readonly number[]; apart?: number; /** Seconds of small blasts before it goes (0: no warning at all). */ lead?: number; /** Its magazines (the default), its back, or fire from end to end. */ how?: "magazine" | "spine" | "burn" };
  /** Hits it carries into the scene or takes in it, at fractions of its length, height and beam. */
  wounds?: readonly { at: number; where: Vec; size: number; quiet?: boolean }[];
}

/** A point on the stage, or a place on an actor (fractions of its length, height and beam). */
export type Mark = Vec | { on: string; where?: Vec };

/** `heat`: a slow heavy round that melts and splits rock. `phase`: a beam held on its mark from `start` to `end`. */
export const GUNS = ["bolt", "pdc", "flak", "torp", "lance", "heat", "phase"] as const;
export interface Volley {
  from: Mark; to: Mark; gun: (typeof GUNS)[number]; side: Side;
  /** From one second to another, a round every so many seconds. */
  start: number; end: number; every: number;
  /** How far rounds scatter round the mark, in battle units (flak: the size of the curtain). */
  spread?: number | Vec;
  /** How heavy its rounds are (1). */
  size?: number;
  /** They go past instead of striking. */
  miss?: boolean;
}
/** Craft flying a path together. `lost`: how many of them die, and between which seconds. */
export interface Flight { id: string; side: Side; role: Role; count: number; path: readonly (readonly [t: number, x: number, y: number, z: number])[]; spread: Vec; lost?: { count: number; from: number; to: number } }
export interface Blast { at: number; where: Mark; size: number; kind?: "hit" | "kill" | "nuke" | "pop" }

export interface Sky { deep: string; dust: string; glow: string; /** Which way the sun is. */ sun: Vec; sunTint: string; sunSize?: number; fill?: number; /** How bright the stars are (1). */ stars?: number }
export interface World3 { at: Vec; r: number; land: string; sea: string; air: string; seed: number; burning?: number; /** How far it moves a second: a sun coming up behind it. */ drift?: Vec; /** Its ring, lying flat: from its middle, and its colour. */ ring?: { inner: number; outer: number; tint: string } }
export interface Staging {
  sky: Sky;
  world?: World3;
  /** The picture's exposure and its tint in the darks and the lights. */
  grade?: { exposure?: number; dark?: string; light?: string; grain?: number; bleach?: number };
  actors: readonly Actor[];
  volleys?: readonly Volley[];
  flights?: readonly Flight[];
  /** Craft leaving their ships, each side its own way, and craft already out round them (launch.ts). */
  launches?: readonly Launch[];
  patrols?: readonly Patrol[];
  blasts?: readonly Blast[];
  /** Wreckage already there: how many pieces, round where, how far out, up to what size. */
  wreck?: readonly { at: Vec; spread: Vec; count: number; size: number; drift?: Vec; side?: Side }[];
  /** Lifepods: a dark can drifting with a lamp that blinks every so many seconds, until it stops. */
  pods?: readonly { id: string; at: Vec; vel: Vec; from: number; every: number; until?: number; /** It is not there after this. */ gone?: number; tint?: string }[];
  /** Asteroids: `r` is about half of how wide one is. */
  rocks?: readonly Rock[];
  /** What a shield leans on that is no shot: a rock it goes too near. */
  touches?: readonly (Strike & { on: string })[];
  /** When the camera is on our bridge, over the commander's right shoulder: how many metres of it fill the picture's height, and how far across he stands. */
  bridge?: readonly Bridge[];
  /** Fleets too far and too many to be actors. */
  ranks?: readonly Rank[];
  /** The rocks are ice. */
  ice?: boolean;
  /** How much the camera is held by hand, 0 to 1. */
  hand?: number;
}

/** Somebody on the bridge: who they are in the wardrobe, their uniform when it isn't their own, how far across they stand (metres, left is below 0) and how much nearer the glass than the commander's place. */
export interface Stood { who?: string; wears?: string; side: number; ahead: number }
/** The commander's place (a pair: it changes over the shot), who else is there, and the second its lamps go red. */
export interface Bridge { from: number; to: number; tall: number | readonly [number, number]; side: number | readonly [number, number]; ahead?: number; who?: string; wears?: string; others?: readonly Stood[]; alarm?: number }
/** One hull many times over. `lamps`: when they light, one by one; `out`: a share of them die; `leaves`: they jump, one after the next; `drive`: when their drives light, `wave` seconds later for each unit further along. */
export interface Rank { id: string; kind: ShipKind; at: readonly Vec[]; yaw: number; vel?: Vec; lamps?: { from: number; over: number; /** Bigger lamps than its own. */ k?: number }; out?: { from: number; over: number; share: number }; leaves?: { from: number; over: number }; drive?: { from: number; k: number; wave: number } }
export interface Rock { at: Vec; r: number; seed: number; /** Shells that land on it: when, and which way from its middle. */ shelled?: readonly { at: number; way: Vec }[]; /** The second it comes apart. */ gone?: number }
/** A push on a shield: when, where (a direction from its middle, each axis over its own reach), how hard (about 1), and for how long. */
export interface Strike { at: number; where: Vec; size: number; hold?: number }

export type Pose = { x: number; y: number; z: number; yaw: number; pitch: number; roll: number };
export function poseOf(a: Actor, t: number): Pose {
  if (a.path) {
    // Without power it keeps the way it was pointing, and tumbles.
    const { path } = a, on = Math.min(t, a.trips ?? a.dark ?? (a.breaks?.at ?? Infinity) - 0.4), [x, y, z] = along(path, t), s = a.spin ?? [0, 0, 0], loose = t - on;
    if (a.heavy) {
      const at = (w: number) => { const k = a.heavy!, own = a.steers ?? path, p = along(own, w - 1), q = along(own, w), r = along(own, w + 1), n = [0, 1, 2].map((i) => (r[i]! - p[i]!) / 2 + (r[i]! - 2 * q[i]! + p[i]!) * k); return { yaw: Math.atan2(-n[2]!, n[0]!), pitch: Math.atan2(n[1]!, Math.hypot(n[0]!, n[2]!)) }; };
      // Thrust turns it; with none, it keeps the turn it had.
      const now = at(on), was = at(on - 0.5), k = loose * 2, u = a.swing ? Math.min(1, Math.max(0, (t - a.swing.from) / (a.swing.to - a.swing.from))) : 0;
      return { x, y, z, yaw: now.yaw + (now.yaw - was.yaw) * k + s[0] * loose + (a.swing?.yaw ?? 0) * u * u * (3 - 2 * u), pitch: now.pitch + (now.pitch - was.pitch) * k + s[1] * loose, roll: s[2] * loose };
    }
    const way = (w: number) => { const p = along(path, w - 0.4), q = along(path, w + 0.4), dx = q[0] - p[0], dy = q[1] - p[1], dz = q[2] - p[2]; return { yaw: Math.atan2(-dz, dx), pitch: Math.atan2(dy, Math.hypot(dx, dz)) }; };
    const { yaw, pitch } = way(on), swing = way(on + 0.5).yaw - way(on - 0.5).yaw, turn = Math.atan2(Math.sin(swing), Math.cos(swing));
    return { x, y, z, yaw: yaw + s[0] * loose, pitch: pitch + s[1] * loose, roll: Math.max(-0.5, Math.min(0.5, -turn * 2.2)) + s[2] * loose };
  }
  const v = a.vel ?? [0, 0, 0], r = a.turn ?? [0, 0, 0], s = a.spin ?? [0, 0, 0];
  // Out of hyperspace: it covers the last of the way in a blink and is still slowing as it stops.
  const late = a.comes === undefined ? 0 : Math.max(0, t - a.comes), rush = a.comes === undefined ? 0 : 520 * Math.exp(-late * 5);
  const off = a.leaves !== undefined && t > a.leaves ? (t - a.leaves) ** 2 * 9000 : 0, go = off - rush;
  const yaw = r[0] + s[0] * t, pitch = r[1] + s[1] * t, c = Math.cos(pitch);
  return { x: a.at[0] + v[0] * t + Math.cos(yaw) * c * go, y: a.at[1] + v[1] * t + Math.sin(pitch) * go, z: a.at[2] + v[2] * t - Math.sin(yaw) * c * go, yaw, pitch, roll: r[2] + s[2] * t };
}
/** How fast it is going, and which way, at second `t`. */
export function velOf(a: Actor, t: number): Vec {
  if (!a.path) return a.vel ?? [0, 0, 0];
  const p = along(a.path, t), q = along(a.path, t + 0.1);
  return [(q[0] - p[0]) * 10, (q[1] - p[1]) * 10, (q[2] - p[2]) * 10];
}
/** Whether it is there at all at second `t`. */
export const present = (a: Actor, t: number) => (a.comes === undefined || t >= a.comes) && (a.leaves === undefined || t < a.leaves + 0.35);

/** What its reactor gives its lights and its drives at second `t`, 0 to 1. */
export function powerOf(a: Actor, t: number): { lights: number; drives: number } {
  const ease = (u: number) => { const k = Math.min(1, Math.max(0, u)); return k * k * (3 - 2 * k); }, off = t - (a.trips ?? Infinity);
  if (a.dark !== undefined && t > a.dark) return { lights: Math.max(0, (off > 0 ? 0.2 : 0.5) - (t - a.dark) * 0.4), drives: 0 };
  if (off > 0) return { lights: off < 1.6 ? (Math.sin(off * 23) * Math.sin(off * 9.1) > 0.1 ? 0.55 : 0.05) * (1 - off / 2.4) : 0.2 * ease((off - 1.6) / 2.5), drives: (a.drive ?? 0.7) * Math.exp(-off * 1.3) * 0.7 };
  let give = 1;
  for (const s of a.strain ?? []) give -= s.by * ease((t - s.from) / 0.7) * (1 - ease((t - s.to) / 3)) * (0.88 + 0.12 * Math.sin(t * 19) * Math.sin(t * 7.3));
  return { lights: Math.max(0.08, give), drives: (a.drive ?? 0.7) * Math.max(0.12, give) };
}

/** A fraction from two numbers, the same every run. */
export const chance = (i: number, k: number) => { const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return v - Math.floor(v); };

/** A smooth way through timed points (Catmull-Rom), held at its ends. */
export function along(path: Flight["path"], t: number): [number, number, number] {
  const last = path.length - 1;
  let i = 0;
  while (i < last - 1 && t >= path[i + 1]![0]) i++;
  const b = path[i]!, c = path[Math.min(last, i + 1)]!, a = path[Math.max(0, i - 1)]!, d = path[Math.min(last, i + 2)]!;
  const k = c[0] === b[0] ? 0 : Math.min(1.4, Math.max(-0.4, (t - b[0]) / (c[0] - b[0])));
  const at = (n: 1 | 2 | 3) => 0.5 * (2 * b[n] + (c[n] - a[n]) * k + (2 * a[n] - 5 * b[n] + 4 * c[n] - d[n]) * k * k + (3 * b[n] - a[n] - 3 * c[n] + d[n]) * k * k * k);
  return [at(1), at(2), at(3)];
}
/** Where craft `i` of a flight is at second `t`: its place in the spread, weaving. */
export function craftOf(f: Flight, i: number, t: number): [number, number, number] {
  const [x, y, z] = along(f.path, t - chance(i, 9) * 0.5), w = chance(i, 4) * 6.28, r = 0.8 + chance(i, 5) * 0.8;
  return [
    x + (chance(i, 1) - 0.5) * 2 * f.spread[0] + Math.sin(t * r + w) * f.spread[0] * 0.18,
    y + (chance(i, 2) - 0.5) * 2 * f.spread[1] + Math.sin(t * r * 1.3 + w * 2) * f.spread[1] * 0.3,
    z + (chance(i, 3) - 0.5) * 2 * f.spread[2] + Math.cos(t * r + w) * f.spread[2] * 0.18,
  ];
}
/** The second craft `i` of a flight dies (never: Infinity). */
export const diesAt = (f: Flight, i: number) => (f.lost && i < f.lost.count ? f.lost.from + chance(i, 6) * (f.lost.to - f.lost.from) : Infinity);

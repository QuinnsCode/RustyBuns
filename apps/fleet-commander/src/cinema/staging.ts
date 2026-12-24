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
  /** Its shield, up until this second. It shows only where grit strikes it, and more of the time in its last `failing` seconds. */
  shield?: { until: number; failing?: number; /** No grit reaches it: only guns and rocks do. */ clean?: boolean; /** When its strength is moved across to the other side. */ tuned?: readonly { at: number; to: 1 | -1 }[] };
  /** It comes about: turns this far (radians) off its way between these seconds. */
  swing?: { from: number; to: number; yaw: number };
  /** From this second its drives only stutter. */
  limps?: number;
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

export const GUNS = ["bolt", "pdc", "flak", "torp", "lance"] as const;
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

export interface Sky { deep: string; dust: string; glow: string; /** Which way the sun is. */ sun: Vec; sunTint: string; sunSize?: number; fill?: number }
export interface World3 { at: Vec; r: number; land: string; sea: string; air: string; seed: number; burning?: number }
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
  /** How much the camera is held by hand, 0 to 1. */
  hand?: number;
}

export interface Rock { at: Vec; r: number; seed: number; /** The second a ship goes through it. */ gone?: number }
export interface Strike { at: number; where: Vec; size: number }

export type Pose = { x: number; y: number; z: number; yaw: number; pitch: number; roll: number };
export function poseOf(a: Actor, t: number): Pose {
  if (a.path) {
    // Without power it keeps the way it was pointing, and tumbles.
    const { path } = a, on = Math.min(t, a.dark ?? (a.breaks?.at ?? Infinity) - 0.4), [x, y, z] = along(path, t), s = a.spin ?? [0, 0, 0], loose = t - on;
    const way = (w: number) => { const p = along(path, w - 0.4), q = along(path, w + 0.4), dx = q[0] - p[0], dy = q[1] - p[1], dz = q[2] - p[2]; return { yaw: Math.atan2(-dz, dx), pitch: Math.atan2(dy, Math.hypot(dx, dz)) }; };
    const { yaw, pitch } = way(on), swing = way(on + 0.5).yaw - way(on - 0.5).yaw, turn = Math.atan2(Math.sin(swing), Math.cos(swing));
    const w = a.swing, about = w ? Math.min(1, Math.max(0, (t - w.from) / (w.to - w.from))) : 0, off = w ? w.yaw * about * about * (3 - 2 * about) : 0;
    return { x, y, z, yaw: yaw + off + s[0] * loose, pitch: pitch + s[1] * loose, roll: Math.max(-0.5, Math.min(0.5, -turn * 2.2)) + s[2] * loose };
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

/** Grit on its shield: when, where on it (fractions) and how hard (about 1). The same every run. */
export function strikesOn(a: Actor): Strike[] {
  const out: Strike[] = [], s = a.shield;
  if (!s || s.clean) return out;
  for (let t = 0.6, i = 0; t < s.until - 0.4; i++) {
    const bad = Math.max(0, 1 - (s.until - t) / (s.failing ?? 5)), side = chance(i, 32) < 0.5 ? -1 : 1, top = chance(i, 33) < 0.4;
    out.push({ at: t, where: [chance(i, 31) * 1.5 - 0.55, top ? 0.9 : chance(i, 34) * 1.4 - 0.7, top ? chance(i, 35) * 1.6 - 0.8 : side * 0.95], size: 0.3 + chance(i, 36) ** 2 * 0.4 + bad * 0.2 });
    t += (0.9 + chance(i, 37) * 1.9) * (1 - bad * 0.62);
  }
  return out;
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

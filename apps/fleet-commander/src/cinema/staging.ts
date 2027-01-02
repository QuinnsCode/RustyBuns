// A battle staged for the camera, as plain data with no three.js in it: who is there and how they move, who fires on
// whom and when, what blows up. Every number is a second of the scene's own world or battle units (a Lance destroyer is
// 190 long), so a shot can be asked for at any second, and a slow take slows the guns with it. `src/cinema/bake.ts`
// turns it into fire, `src/cinema/stage.ts` draws it.
import type { Role, ShipKind, Side } from "../names.ts";
import type { Vec } from "./fx.ts";
import type { Launch, Patrol } from "./launch.ts";

export interface Actor {
  id: string; kind: ShipKind;
  /** The film hull she is dressed in when it is not her kind's own. */
  wears?: "sniper";
  /** Her searchlights: lit from one second to another, looking at a place or a ship. `reach`: how far a shaft shows past what is nearer. `bright`: how much of their full light, 0 to 1. */
  seeks?: readonly { from: number; to: number; at: Mark; reach?: number; bright?: number }[];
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
  /** What its reactors make and who gets it. One `core` runs one thing in full: its shield, its drives or its guns. Lamps and air live on what is left. */
  power?: { cores: number; plan: readonly Share[] };
  /** Its drives lit from one second to another, pushing the way its nose is then, so many units a second a second. Between burns it coasts. */
  burns?: readonly { from: number; to: number; push: number }[];
  /** It turns on its thrusters: yaw, pitch and roll added, from `at`, taking `over` seconds. */
  turns?: readonly { at: number; over: number; by: Vec }[];
  /** She draws a veil over herself from this second, bow first, over so many: the light behind her bends round her. `show`: how much of it an eye can catch, 0 to 1. */
  veil?: { from: number; over: number; show: number };
  /** Blows that set the whole hull rocking: when, and how far over (radians). */
  jolts?: readonly { at: number; by: number }[];
  /** Heavy blows that swing her: when each lands, which way it turns her (yaw, pitch and roll, in radians at the most) and how
   *  many seconds until she is furthest over. She goes slowly, and her thrusters bring her back. She keeps to her path. */
  shoves?: readonly { at: number; by: Vec; over: number }[];
  /** Yaw, pitch and roll in radians: yaw 0 puts the nose along +x, a quarter turn along -z. */
  turn?: Vec; spin?: Vec;
  /** It comes out of hyperspace at this second, or goes into it. */
  comes?: number; leaves?: number;
  /** Its drives, 0 (cold) to 1, and the second its power fails. */
  drive?: number; dark?: number;
  /** She is running for her life: whatever slows her, it is not her own jets. */
  runs?: boolean;
  /** It goes in on edge: rolled up like a blade between these seconds, so what is ahead of it sees next to nothing. */
  edge?: { from: number; to: number; /** How far over she lies, in radians (1.5: right up on edge). */ tilt?: number; /** Seconds one roll takes (9). A big hull wants twenty and more: she starts and stops so softly that nobody sees when. */ over?: number };
  /** The second its weapons are brought round, quietly, to where they will be wanted, and its bays opened. */
  ready?: number;
  /** It breaks: the second, and where along it (-1 stern, 1 nose). `apart`: how hard the pieces are thrown. */
  breaks?: { at: number; cuts: readonly number[]; apart?: number; /** Seconds of small blasts before it goes (0: no warning at all). */ lead?: number; /** Its magazines (the default), its back, or fire from end to end. */ how?: "magazine" | "spine" | "burn" };
  /** Hits it carries into the scene or takes in it, at fractions of its length, height and beam. */
  wounds?: readonly { at: number; where: Vec; size: number; quiet?: boolean }[];
}

/** From this second its reactors are shared out so, each 0 to 1. */
export type Share = { at: number; shield: number; drive: number; guns: number };
/** A point on the stage, or a place on an actor (fractions of its length, height and beam). */
export type Mark = Vec | { on: string; where?: Vec };

/** Three kinds of heavy weapon, each with its own work. `phase`: a beam held on its mark from `start` to `end`; it drains
 *  a shield, and only warms plate. `ballista`: a long iron rod thrown so hard it goes in one side of a ship and out of the
 *  other; a shield stops it dead, so it is for when the shield is down. `heat`, its slow cousin, melts and splits rock.
 *  `missile`: it steers, and its `tip` says what it is for.
 *  `sling`: slugs thrown by a long gun's coils while the ship swings, so they fly in a bow round what is in the way. Each
 *  is so narrow that a shield can't gather against it: it goes through like a needle, and through the ship. */
export const GUNS = ["bolt", "pdc", "flak", "torp", "lance", "heat", "phase", "ballista", "missile", "sling"] as const;
/** What a missile has on its nose: it breaches a plate, shorts out what it lands on, bursts into many, sticks and burns, or is a sun for a moment. */
export type Tip = "breach" | "ion" | "cluster" | "thermite" | "nova";
export interface Volley {
  from: Mark; to: Mark; gun: (typeof GUNS)[number]; side: Side;
  /** From one second to another, a round every so many seconds. */
  start: number; end: number; every: number;
  /** How far rounds scatter round the mark, in battle units (flak: the size of the curtain). */
  spread?: number | Vec;
  /** How heavy its rounds are (1). */
  size?: number;
  /** How fast its rounds go, battle units a second, when the range is too long for their usual. */
  fast?: number;
  /** A `sling`'s slugs leave toward this point and bend round to their mark, each one this much further on than the last. */
  via?: { at: Vec; fan: Vec };
  /** A `sling` that meets a shield drawn up strong enough in front: it stops there. */
  held?: boolean;
  /** What its rounds go through inside her: bare `plate`, which runs molten and does not burn, or the `mains` to her guns (1, toward
   *  the bow) or her drives (-1), which carry the fire along her from one place to the next. */
  finds?: "plate" | { mains: 1 | -1 };
  /** They go past instead of striking. */
  miss?: boolean;
  /** A missile's nose (a breaching charge if left out), and the share of them shot down on the way. */
  tip?: Tip; downed?: number;
}
/** Craft flying a path together. `lost`: how many of them die, and between which seconds. */
export interface Flight { id: string; side: Side; role: Role; count: number; /** They keep station in arrowheads and break out of them in pairs (flock.ts). */ flock?: boolean;
  /** Its drives are out between these seconds: it coasts, dark. */
  quiet?: readonly { from: number; to: number }[]; path: readonly (readonly [t: number, x: number, y: number, z: number])[]; spread: Vec; lost?: { count: number; from: number; to: number } }
/** The second each round of a volley is let go: never quite even. The picture and the sound both ask here, so they can't disagree. */
export function shotsOf(v: Volley): number[] {
  const out: number[] = [];
  for (let t = v.start, n = 0; t < v.end; n++) { out.push(t); t += v.every * (0.6 + 0.8 * chance(v.start * 7.31 + n, 71)); }
  return out;
}
/** Where a slung slug is, `k` of the way (0 to 1) from its gun, off toward `via` and round to its mark; and how long that way is. */
export const bow = (a: Vec, via: Vec, b: Vec, k: number): Vec => { const u = (1 - k) ** 2, v = 2 * k * (1 - k), w = k * k; return [a[0] * u + via[0] * v + b[0] * w, a[1] * u + via[1] * v + b[1] * w, a[2] * u + via[2] * v + b[2] * w]; };
export const bowed = (a: Vec, via: Vec, b: Vec): number => { let far = 0, p = a; for (let i = 1; i <= 16; i++) { const q = bow(a, via, b, i / 16); far += Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]); p = q; } return far; };
/** What slug `n` of a volley leaves toward. */
export const viaOf = (v: Volley, n: number): Vec | null => v.via ? [v.via.at[0] + v.via.fan[0] * n, v.via.at[1] + v.via.fan[1] * n, v.via.at[2] + v.via.fan[2] * n] : null;
export interface Blast { at: number; where: Mark; size: number; kind?: "hit" | "kill" | "nuke" | "pop" }

export interface Sky { deep: string; dust: string; glow: string; /** Which way the sun is. */ sun: Vec; sunTint: string; sunSize?: number; fill?: number; /** How much of what is around them ships and rocks mirror in their shade (1.6): the less, the more one sun does all the lighting. */ around?: number; /** The light the world below throws back, instead of the blue lamp opposite the sun: its colour, and how bright (that lamp is 0.9). */ thrown?: { tint: string; k: number }; /** How bright the stars are (1). */ stars?: number }
export interface World3 { at: Vec; r: number; land: string; sea: string; air: string; seed: number; burning?: number; /** How bright the sun is in its seas (1). */ shine?: number; /** How far it moves a second: a sun coming up behind it. */ drift?: Vec; /** Its ring, lying flat: from its middle, and its colour. */ ring?: { inner: number; outer: number; tint: string } }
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
  /** Searchlights: a ship's lamp, and the timed points its light goes through. */
  lights?: readonly { on: string; path: Flight["path"]; wide: number; tint: string }[];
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
  /** We are inside a planet's ring: a sheet of dust lying at this height, about so thick. */
  dust?: { y: number; thick: number; tint: string; /** How much of what is behind the sheet it hides, 0 to 1, close by. */ cover?: number; /** Blown open: where (x and z), how wide, from which second. */ holes?: readonly { at: readonly [x: number, z: number]; r: number; from: number }[] };
  /** The rocks are ice. */
  ice?: boolean;
  /** What is out there to be feared (hazards.ts). */
  hazards?: Hazards;
  /** How much the camera is held by hand, 0 to 1. */
  hand?: number;
  /** It is played as in a real vacuum. Drives burn only while a ship gathers way and bow jets fire as she loses it; between,
   *  the bells only glow. Fire flashes and is gone, and sparks never slow. Shells raise steam off ice, not embers. */
  vacuum?: boolean;
  /** The loose rock turns, each piece about itself, and the small stuff drifts about so far a second. */
  adrift?: Vec;
  /** Nothing that goes off shakes the camera. */
  still?: boolean;
  /** Her shield takes a laser as one wide soft dent. For a film where two beams hold one shield at once: rings from both fold into each other. */
  softShields?: boolean;
}

/** A black hole (its shadow's radius and its disc), clouds with lightning in them, the sun flaring, and mines left by somebody else's war. */
export interface Hazards {
  hole?: { at: Vec; r: number; tilt?: Vec };
  storms?: readonly { at: Vec; spread: Vec; count: number; size: number; tint: string; bolt: string; seed: number; /** Times as long between strokes: a quiet sky. */ calm?: number; /** Strokes laid by hand, as well as its own. */ strikes?: readonly { at: number; from: Vec; to: Vec }[] }[];
  flares?: readonly { at: number; rise: number; hold: number; k: number }[];
  mines?: readonly Mine[];
}
/** A mine: it drifts, its lamp blinks slowly, and from `wakes` it knows about somebody. */
export interface Mine { at: Vec; vel?: Vec; /** Flown instead: it has started to follow. */ path?: Flight["path"]; wakes?: number; gone?: number }

/** Somebody on the bridge: who they are in the wardrobe, their uniform when it isn't their own, how far across they stand (metres, left is below 0) and how much nearer the glass than the commander's place. */
export interface Stood { who?: string; wears?: string; side: number; ahead: number }
/** The commander's place (a pair: it changes over the shot), who else is there, and the second its lamps go red. */
export interface Bridge { from: number; to: number; tall: number | readonly [number, number]; side: number | readonly [number, number]; ahead?: number; who?: string; wears?: string; others?: readonly Stood[]; alarm?: number; /** What makes them look up: when, and how far across the glass it is (metres, left is below 0). */ stirs?: readonly { at: number; across: number }[]; /** Seconds an order is given: the crew below bend to their screens. */ orders?: readonly number[] }
/** How much of somebody's mind is on what happened at `at`: nothing for a beat, a beat of their own (`own`, 0 to 1), then all of it, and slowly back to their work. */
export const minds = (at: number, t: number, own: number) => { const on = t - at - 0.35 - own * 0.45, up = Math.min(1, Math.max(0, on / 0.6)), gone = Math.min(1, Math.max(0, (on - 1.8 - own) / 1.6)); return up * up * (3 - 2 * up) * (1 - gone * gone * (3 - 2 * gone)); };
/** One hull many times over. `lamps`: when they light, one by one; `out`: a share of them die; `leaves`: they jump, one after the next; `drive`: when their drives light, `wave` seconds later for each unit further along. */
export interface Rank { id: string; kind: ShipKind; at: readonly Vec[]; yaw: number; vel?: Vec; lamps?: { from: number; over: number; /** Bigger lamps than its own. */ k?: number }; out?: { from: number; over: number; share: number }; leaves?: { from: number; over: number }; drive?: { from: number; k: number; wave: number } }
export interface Rock { at: Vec; r: number; seed: number; /** Shells that land on it: when, and which way from its middle. */ shelled?: readonly { at: number; way: Vec }[]; /** The second it comes apart. */ gone?: number; /** Times as hard as its pieces are thrown (1: they part and drift). */ hard?: number;
  /** Pulled out of round, along its own axes: a splinter, a slab. */ long?: Vec; /** What it is made of: a tint over the stone or the ice. */ tint?: string; /** There is metal in it: it throws sparks. */ iron?: boolean; /** Swept away by what burst beside it: when, and how fast. */ blown?: { at: number; way: Vec } }
/** A push on a shield: when, where (a direction from its middle, each axis over its own reach), how hard (about 1), and for how long. */
export interface Strike { at: number; where: Vec; size: number; hold?: number; /** It went through: a pinhole, and the skin leaping back out after it in a thin spike. */ through?: boolean; /** Where it is now, for a beam that is held on her while she moves. */ now?: (t: number) => Vec }

/** From 0 to 1 with no jolt at either end. */
export const smooth = (u: number) => { const k = Math.min(1, Math.max(0, u)); return k * k * k * (k * (k * 6 - 15) + 10); };
/** How far round a roll is. A slow one gathers way, glides at one even speed, and loses it as softly. */
const rolled = (k: number, slow?: number) => { const u = Math.min(1, Math.max(0, k)); if (!slow) return smooth(u);
  const soft = 0.35, eased = (v: number) => soft * (v ** 3 - v ** 4 / 2); return (u < soft ? eased(u / soft) : u > 1 - soft ? 1 - soft - eased((1 - u) / soft) : u - soft / 2) / (1 - soft); };
/** Which way a ship that isn't flown along points, its thrusters' turns in. */
const facing = (a: Actor, t: number): Vec => { const r: [number, number, number] = [...(a.turn ?? [0, 0, 0])]; for (const w of a.turns ?? []) { const k = smooth((t - w.at) / w.over); for (const n of [0, 1, 2] as const) r[n] += w.by[n] * k; } return r; };
/** How far its burns have taken it off its first line: half the push by the seconds squared, and what it kept after. */
function burnt(a: Actor, t: number, gain = false): [number, number, number] {
  const out: [number, number, number] = [0, 0, 0];
  for (const b of a.burns ?? []) {
    const on = Math.min(t, b.to) - b.from;
    if (on <= 0) continue;
    const [yaw, pitch] = facing(a, b.from), far = gain ? b.push * on : b.push * on * (on / 2 + Math.max(0, t - b.to));
    out[0] += Math.cos(yaw) * Math.cos(pitch) * far; out[1] += Math.sin(pitch) * far; out[2] -= Math.sin(yaw) * Math.cos(pitch) * far;
  }
  return out;
}
/** How hard its nose is being swung, yaw and pitch, in radians a second a second: what its thrusters are doing. */
export function swung(a: Actor, t: number): [number, number] {
  const p = poseOf(a, t - 0.25), q = poseOf(a, t), r = poseOf(a, t + 0.25);
  return t > (a.trips ?? a.dark ?? a.breaks?.at ?? Infinity) - 0.4 ? [0, 0] : [(r.yaw - 2 * q.yaw + p.yaw) / 0.0625, (r.pitch - 2 * q.pitch + p.pitch) / 0.0625];
}
/** Who is getting what at second `t`: it takes a moment to move across. */
export function shareOf(p: NonNullable<Actor["power"]>, t: number): Omit<Share, "at"> {
  const i = p.plan.findLastIndex((s) => s.at <= t), now = p.plan[Math.max(0, i)]!, was = p.plan[Math.max(0, i - 1)]!, k = smooth((t - now.at) / 1.6), mix = (n: "shield" | "drive" | "guns") => was[n] + (now[n] - was[n]) * k;
  return { shield: mix("shield"), drive: mix("drive"), guns: mix("guns") };
}

/** Knocked about: it rings like a bell, and settles. */
const rung = (a: Actor, t: number): number => { let k = 0; for (const j of a.jolts ?? []) { const on = t - j.at; if (on > 0) k += j.by * Math.exp(-on * 0.9) * Math.sin(on * 5.2); } return k; };
/** How far over a blow has her, `u` of the way to the furthest: 1 at 1, off with no jolt, and slowly back to nothing. */
const swayed = (u: number) => (u > 0 ? u * u * Math.exp(2 - 2 * u) : 0);
export type Pose = { x: number; y: number; z: number; yaw: number; pitch: number; roll: number };
export function poseOf(a: Actor, t: number): Pose { const p = steady(a, t); if (a.jolts) { const k = rung(a, t); p.roll += k; p.pitch += k * 0.3; } for (const s of a.shoves ?? []) { /* Broken, she has nothing to come back with. */ const k = swayed((Math.min(t, a.breaks?.at ?? t) - s.at) / s.over); p.yaw += s.by[0] * k; p.pitch += s.by[1] * k; p.roll += s.by[2] * k; } return p; }
function steady(a: Actor, t: number): Pose {
  if (a.path) {
    // Without power it keeps the way it was pointing, and tumbles.
    const { path } = a, on = Math.min(t, a.trips ?? a.dark ?? (a.breaks?.at ?? Infinity) - 0.4), [x, y, z] = along(path, t), s = a.spin ?? [0, 0, 0], loose = t - on;
    if (a.heavy) {
      const at = (w: number) => { const k = a.heavy!, own = a.steers ?? path, p = along(own, w - 1), q = along(own, w), r = along(own, w + 1), n = [0, 1, 2].map((i) => (r[i]! - p[i]!) / 2 + (r[i]! - 2 * q[i]! + p[i]!) * k); return { yaw: Math.atan2(-n[2]!, n[0]!), pitch: Math.atan2(n[1]!, Math.hypot(n[0]!, n[2]!)) }; };
      // Thrust turns it; with none, it keeps the turn it had.
      const now = at(on), was = at(on - 0.5), k = loose * 2, u = a.swing ? Math.min(1, Math.max(0, (t - a.swing.from) / (a.swing.to - a.swing.from))) : 0;
      return { x, y, z, yaw: now.yaw + (now.yaw - was.yaw) * k + s[0] * loose + (a.swing?.yaw ?? 0) * u * u * (3 - 2 * u), pitch: now.pitch + (now.pitch - was.pitch) * k + s[1] * loose, roll: s[2] * loose + (a.turns ? facing(a, t)[2] : 0) + (a.edge ? (a.edge.tilt ?? 1.5) * rolled((t - a.edge.from) / (a.edge.over ?? 9), a.edge.over) * (1 - rolled((t - a.edge.to) / (a.edge.over ?? 9), a.edge.over)) : 0) };
    }
    const way = (w: number) => { const p = along(path, w - 0.4), q = along(path, w + 0.4), dx = q[0] - p[0], dy = q[1] - p[1], dz = q[2] - p[2]; return { yaw: Math.atan2(-dz, dx), pitch: Math.atan2(dy, Math.hypot(dx, dz)) }; };
    const { yaw, pitch } = way(on), swing = way(on + 0.5).yaw - way(on - 0.5).yaw, turn = Math.atan2(Math.sin(swing), Math.cos(swing));
    return { x, y, z, yaw: yaw + s[0] * loose, pitch: pitch + s[1] * loose, roll: Math.max(-0.5, Math.min(0.5, -turn * 2.2)) + s[2] * loose };
  }
  const v = a.vel ?? [0, 0, 0], r = facing(a, t), s = a.spin ?? [0, 0, 0], [bx, by, bz] = burnt(a, t);
  // Out of hyperspace: it covers the last of the way in a blink and is still slowing as it stops.
  const late = a.comes === undefined ? 0 : Math.max(0, t - a.comes), rush = a.comes === undefined ? 0 : 520 * Math.exp(-late * 5);
  const off = a.leaves !== undefined && t > a.leaves ? (t - a.leaves) ** 2 * 9000 : 0, go = off - rush;
  const yaw = r[0] + s[0] * t, pitch = r[1] + s[1] * t, c = Math.cos(pitch);
  return { x: a.at[0] + v[0] * t + bx + Math.cos(yaw) * c * go, y: a.at[1] + v[1] * t + by + Math.sin(pitch) * go, z: a.at[2] + v[2] * t + bz - Math.sin(yaw) * c * go, yaw, pitch, roll: r[2] + s[2] * t };
}
/** Whether a lens is in a ship's wheelhouse: over her keel line, whichever way she is headed. */
export const inWheelhouse = (p: Pose, eye: { x: number; z: number }): boolean => { const x = eye.x - p.x, z = eye.z - p.z, c = Math.cos(p.yaw), s = Math.sin(p.yaw), ahead = x * c - z * s; return Math.abs(x * s + z * c) < 14 && ahead > 0 && ahead < 95; };
/** How fast it is going, and which way, at second `t`. */
export function velOf(a: Actor, t: number): Vec {
  if (!a.path) { const v = a.vel ?? [0, 0, 0], [x, y, z] = burnt(a, t, true); return [v[0] + x, v[1] + y, v[2] + z]; }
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
  if (a.power) {
    // Lamps and air get what nothing else wanted, and flicker when that is nothing.
    const s = shareOf(a.power, t), left = a.power.cores - s.shield - s.drive - s.guns, sag = left < 0.1 ? 0.93 + 0.07 * Math.sin(t * 2.3) * Math.sin(t * 0.9) : 1;
    return { lights: Math.min(1, 0.2 + Math.max(0, left) * 1.2) * sag, drives: Math.max(0.04, s.drive) };
  }
  let give = 1;
  for (const s of a.strain ?? []) give -= s.by * ease((t - s.from) / 0.7) * (1 - ease((t - s.to) / 3)) * (0.94 + 0.06 * Math.sin(t * 2.3) * Math.sin(t * 0.9));
  return { lights: Math.max(0.08, give), drives: (a.drive ?? 0.7) * Math.max(0.12, give) };
}

/** How hard its drives are really burning: a ship that is only keeping its way needs none, and shows a glow. */
export function burnOf(a: Actor, t: number): number {
  const { drives } = powerOf(a, t);
  if (a.burns) { let k = 0.1; for (const b of a.burns) k = Math.max(k, Math.min(1, Math.max(0, (t - b.from) / 0.5)) * Math.min(1, Math.max(0, (b.to - t) / 0.35 + 1))); return drives * k * (k > 0.1 ? 1.25 : 1); }
  if (!a.path) return drives * 0.62;
  const u = velOf(a, t - 0.5), v = velOf(a, t + 0.5), n = Math.hypot(...v) || 1, more = ((v[0] - u[0]) * v[0] + (v[1] - u[1]) * v[1] + (v[2] - u[2]) * v[2]) / n;
  return drives * (0.62 + Math.min(0.7, Math.max(-0.4, more * 0.5)));
}

/** How fast a ship is gathering way along her own nose, in units a second a second. Under 0 she is losing it. Taken over a
 *  second and a half, so nothing jumps, and a moment early: the drives light, and then she moves. */
function pushOf(a: Actor, t: number): number {
  const u = velOf(a, t - 0.45), v = velOf(a, t + 1.05), p = poseOf(a, t), c = Math.cos(p.pitch);
  return ((v[0] - u[0]) * Math.cos(p.yaw) * c + (v[1] - u[1]) * Math.sin(p.pitch) - (v[2] - u[2]) * Math.sin(p.yaw) * c) / 1.5;
}
/** What a flown ship's drives and her bow jets do in a real vacuum, each 0 to 1. Holding a speed takes neither. A ship that
 *  has gone dark has no power for the jets, and one that lies low keeps them cold. */
export function thrustOf(a: Actor, t: number): { burn: number; brake: number } {
  const { drives } = powerOf(a, t), push = pushOf(a, t), over = (v: number, from: number, full: number) => smooth((v - from) / (full - from));
  return t > (a.breaks?.at ?? Infinity) - 0.4 ? { burn: 0, brake: 0 } : { burn: drives * (0.07 + 0.93 * over(push, 0.08, 1.8)), brake: a.runs ? 0 : over(-push, 0.12, 1.4) * over(drives, 0.05, 0.3) };
}

/** A fraction from two numbers, the same every run. */
export const chance = (i: number, k: number) => { const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return v - Math.floor(v); };

/** A smooth way through timed points. Its speed at each point is measured in seconds, not in points, so legs of different
 *  lengths join without a jolt; it never swings back past where it came from to get a run at the next leg, and before the
 *  first point and after the last it keeps going. */
export function along(path: Flight["path"], t: number): [number, number, number] {
  const last = path.length - 1;
  let i = 0;
  while (i < last - 1 && t >= path[i + 1]![0]) i++;
  const b = path[i]!, c = path[Math.min(last, i + 1)]!, h = c[0] - b[0];
  if (!h) return [b[1], b[2], b[3]];
  const leg = (k: number, n: 1 | 2 | 3) => { const p = path[k]!, q = path[k + 1]!; return (q[n] - p[n]) / (q[0] - p[0] || 1); };
  const speed = (k: number, n: 1 | 2 | 3) => {
    if (k === 0 || k === last) return leg(k ? last - 1 : 0, n);
    const u = path[k]![0] - path[k - 1]![0], v = path[k + 1]![0] - path[k]![0], p = leg(k - 1, n), q = leg(k, n), m = (p * v + q * u) / (u + v || 1), most = 3 * Math.min(Math.abs(p), Math.abs(q));
    return p * q > 0 ? Math.sign(m) * Math.min(Math.abs(m), most) : m;
  };
  const at = (n: 1 | 2 | 3) => {
    const p = speed(i, n), q = speed(i + 1, n);
    if (t < b[0]) return b[n] + p * (t - b[0]);
    if (t > c[0]) return c[n] + q * (t - c[0]);
    const k = (t - b[0]) / h, k2 = k * k, k3 = k2 * k;
    return b[n] * (2 * k3 - 3 * k2 + 1) + p * h * (k3 - 2 * k2 + k) + c[n] * (3 * k2 - 2 * k3) + q * h * (k3 - k2);
  };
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

/** Somewhere no rock may be: along these points, so far out from the line to the rock's nearest side. */
export interface Lane { along: readonly Vec[]; r: number }
/** An asteroid belt between two corners. Not evenly sown: rocks lie in shoals, with a lot of small ones round each big one, and past
 *  the corners the rest of the belt goes on as far as anyone can see. The lanes stay open: hulls, guns and lenses go down them. */
export function belt(o: { from: Vec; to: Vec; seed: number; /** How thick it is sown (1). */ many?: number; lanes: readonly Lane[] }): Rock[] {
  const out: Rock[] = [], many = o.many ?? 1, size = [0, 1, 2].map((n) => o.to[n]! - o.from[n]!), roll = (i: number, k: number) => chance(o.seed * 131 + i, k);
  const legs = o.lanes.flatMap((l) => l.along.slice(0, Math.max(1, l.along.length - 1)).map((a, i) => ({ a, b: l.along[i + 1] ?? a, r: l.r })));
  const clear = (p: Vec, r: number) => legs.every(({ a, b, r: wide }) => {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]] as const, long = d[0] ** 2 + d[1] ** 2 + d[2] ** 2, k = long ? Math.min(1, Math.max(0, ((p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1] + (p[2] - a[2]) * d[2]) / long)) : 0;
    return Math.hypot(p[0] - a[0] - d[0] * k, p[1] - a[1] - d[1] * k, p[2] - a[2] - d[2] * k) > wide + r * 1.25;
  });
  const shoals = Array.from({ length: 46 }, (_, i): Vec => [o.from[0] + roll(i, 1) * size[0]!, o.from[1] + roll(i, 2) * size[1]!, o.from[2] + roll(i, 3) * size[2]!]);
  // How many, from what size to what size, and how much the small end is favoured.
  for (const [n, [count, small, big, lean]] of ([[70, 26, 74, 1.6], [900, 5, 24, 1.7], [2600, 0.9, 5, 1.5]] as const).entries()) for (let i = 0; i < count * many; i++) {
    const id = n * 5000 + i, r = small + roll(id, 4) ** lean * (big - small), s = shoals[Math.floor(roll(id, 5) * shoals.length)]!, near = roll(id, 6) < 0.6, wide = 0.05 + roll(id, 7) * 0.16;
    const at = [0, 1, 2].map((k) => (near ? s[k]! + (roll(id, 8 + k) + roll(id, 11 + k) - 1) * size[k]! * wide * 1.6 : o.from[k]! + roll(id, 8 + k) * size[k]!)), p: Vec = [at[0]!, at[1]!, at[2]!];
    if (clear(p, r)) out.push({ at: p, r, seed: id });
  }
  // The rest of it, far off: a band round us, thin from where we are.
  const mid = [0, 1, 2].map((k) => (o.from[k]! + o.to[k]!) / 2), reach = Math.max(...size) * 0.6;
  for (let i = 0; i < 700 * many; i++) { const a = roll(i, 21) * Math.PI * 2, d = reach * (1.15 + roll(i, 22) * 3.2); out.push({ at: [mid[0]! + Math.cos(a) * d, mid[1]! + (roll(i, 23) + roll(i, 24) - 1) * size[1]! * (0.7 + d / reach * 0.5), mid[2]! + Math.sin(a) * d], r: 9 + roll(i, 25) ** 3 * 80, seed: i }); }
  return out;
}

// A scene as data: a shot list in JSON that compiles to a reel (reel.ts) and a scene the Director plays
// (director.ts), so a scene is written, checked and shot without writing code (`bun run scene`).
//
//   { "id": "hail", "seconds": 7,
//     "cast":   { "you": "bridge.commander", "them": "hail.captain" },   // names -> anchors the game resolves
//     "assets": { "cast.captain": "hail.captain" },                     // asset id -> the anchor it stands at
//     "takes":  [ { "shot": "overShoulder", "subject": "you", "look": "them", "seconds": 3 },
//                 { "shot": "push", "subject": "you", "seconds": 4, "into": { "blend": 0.6 }, "slow": 0.5 } ],
//     "events": [ { "at": 0, "cue": "hail.open" }, { "at": 1, "line": { "who": "Captain", "text": "Commander." } } ],
//     "look":   { "sky": "#02040a", "sun": { "color": "#fff1dc", "intensity": 1.6, "from": [40, 80, 55] },
//                 "lights": [ { "name": "ring", "at": "them", "color": "#7fd8ff", "intensity": 30 } ] },
//     "clips":  [ { "on": "you", "clip": "salute", "at": 1, "seconds": 2 },            // the game's animation, by name
//                 { "on": "them", "move": [0, 0, -3], "at": 3, "seconds": 2 } ] }      // walks 3 m from its anchor
//
//   const c = compile(json, resolve);   // throws Bad: "takes.1.subject: no cast name \"yuo\" (you, them)"
//   director.play(c.scene);             // c.reel.at(t) is the camera
//
// The takes' seconds must add up to the scene's. A point is a cast name, { "on": name, "offset": [x, y, z] } or
// [x, y, z]. y is up; angles (`toward`, `start`) are radians, 0 is +z. An anchor may move: it is asked for a point
// at the world's second, which runs slow in a slow take, and can start moving from a cue.
//
// `look` is the scene's lighting as data (optional: without it a game keeps its own): the sky, fog, a sun, the sky's
// bounce, exposure and point lights standing at points like any take's. A studio edits it like the takes.
//
// `clips` is what the cast does (optional): a clip is an animation the game knows by name, played over `seconds` of
// the world from `at`, on whatever stands at that cast member's anchor; a move carries it from where its anchor has
// it, and the camera and the lights on it follow. Clips stack: the one that starts later wins where two overlap, and
// `mask` keeps one to the upper or lower body. They compile to a timeline (timeline.ts), so any second can be asked for.
//
// One definition is both the guard and the JSON Schema (`shotListSchema`), so the two can't disagree.
import { lerp, clamp } from "../index.ts";
import { arr, Bad, int, isRecord, num, obj, oneOf, str, type Guard, type Of } from "../guard.ts";
import { smoothstep as smooth } from "../motion.ts";
import { crane, dollyZoom, orbit, reel, truck, type Cam, type Reel, type Shot, type Take } from "../reel.ts";
import type { Look, Scene } from "../director.ts";
import { CURVES, DEFAULT_IMPACT, evaluate, warp, type Hit, type Lane } from "./timeline.ts";
import type { Vec3 } from "../sweep.ts";

// --- a guard that also knows its schema ---------------------------------------------------------------------------

type Json = string | number | boolean | Json[] | { [key: string]: Json };
export type JsonSchema = { [key: string]: Json };
type S<T> = Guard<T> & { schema: JsonSchema; optional: boolean };

const s = <T>(g: Guard<T>, schema: JsonSchema, optional = false): S<T> => Object.assign((v: unknown) => g(v), { schema, optional });
const text = (max: number) => s(str(max), { type: "string", minLength: 1, maxLength: max });
const name = s(str(64, { re: /^[A-Za-z0-9][A-Za-z0-9_.-]*$/ }), { type: "string", pattern: "^[A-Za-z0-9][A-Za-z0-9_.-]*$", maxLength: 64 });
const n = (lo: number, hi: number) => s(num(lo, hi), { type: "number", minimum: lo, maximum: hi });
const whole = (lo: number, hi: number) => s(int(lo, hi), { type: "integer", minimum: lo, maximum: hi });
const one = <const T extends readonly string[]>(list: T) => s(oneOf(list), { enum: [...list] });
const flag = s((v: unknown) => { if (typeof v !== "boolean") throw new Bad("true or false"); return v; }, { type: "boolean" });
const may = <T>(g: S<T>) => s<T | undefined>((v) => (v === undefined ? undefined : g(v)), g.schema, true);
const list = <T>(g: S<T>, max: number, min = 0) => s(arr(g, max, { min }), { type: "array", items: g.schema, minItems: min, maxItems: max });
const tuple = <const T extends readonly S<unknown>[]>(items: T) => s((v: unknown) => {
  if (!Array.isArray(v) || v.length !== items.length) throw new Bad(`a list of ${items.length} numbers`);
  return items.map((g, i) => g(v[i]));
}, { type: "array", prefixItems: items.map((g) => g.schema), minItems: items.length, maxItems: items.length });
const num3 = n(-1e6, 1e6);
const vec = s((v: unknown): [number, number, number] => { const [x, y, z] = tuple([num3, num3, num3])(v); return [num3(x), num3(y), num3(z)]; }, tuple([num3, num3, num3]).schema);
const pair = (lo: number, hi: number) => {
  const one = n(lo, hi), two = tuple([one, one]);
  return s((v: unknown): [number, number] => { const [a, b] = two(v); return [one(a), one(b)]; }, two.schema);
};

/** An object with these fields and no others: a misspelt field in a file is an error, not silence. */
function exact<Sh extends { [key: string]: S<unknown> }>(shape: Sh) {
  const read = obj(shape), keys = Object.keys(shape);
  return s((v: unknown) => {
    if (isRecord(v)) for (const k of Object.keys(v)) if (!keys.includes(k)) throw new Bad(`not a field here (${keys.join(", ")})`, [k]);
    return read(v);
  }, {
    type: "object", additionalProperties: false,
    properties: Object.fromEntries(keys.map((k) => [k, shape[k]!.schema])),
    required: keys.filter((k) => !shape[k]!.optional),
  });
}
/** A map from names to `g`. */
const map = <T>(g: S<T>, max: number) => s((v: unknown): { [key: string]: T } => {
  if (!isRecord(v)) throw new Bad("an object");
  const keys = Object.keys(v);
  if (keys.length > max) throw new Bad(`up to ${max} keys`);
  return Object.fromEntries(keys.map((k) => [k, under(k, () => g(v[k]))]));
}, { type: "object", additionalProperties: g.schema, maxProperties: max });
/** Names `key` in what `f` throws. */
const under = <T>(key: string | number, f: () => T): T => {
  try { return f(); } catch (e) { throw e instanceof Bad ? new Bad(e.why, [key, ...e.path]) : e; }
};

// --- the format ---------------------------------------------------------------------------------------------------

export type Point = string | [number, number, number] | { on: string; offset?: [number, number, number] | undefined };
const onPoint = exact({ on: name, offset: may(vec) });
const point = s((v: unknown): Point => (typeof v === "string" ? name(v) : Array.isArray(v) ? vec(v) : isRecord(v) ? onPoint(v) : name(v)),
  { anyOf: [name.schema, vec.schema, onPoint.schema] });

const lensOne = n(5, 140), lensTwo = pair(5, 140);
/** A lens in vertical degrees, or [from, to] across the take. */
const lens = s((v: unknown): number | [number, number] => (Array.isArray(v) ? lensTwo(v) : lensOne(v)), { anyOf: [lensOne.schema, lensTwo.schema] });

const len = n(0.05, 10);
const joins = { blend: exact({ blend: len }), whip: exact({ whip: len }), dip: exact({ dip: len }), flash: exact({ flash: len }) };
const into = s((v: unknown) => {
  if (v === "cut") return "cut" as const;
  if (isRecord(v)) {
    if ("blend" in v) return joins.blend(v);
    if ("whip" in v) return joins.whip(v);
    if ("dip" in v) return joins.dip(v);
    if ("flash" in v) return joins.flash(v);
  }
  throw new Bad(`"cut", or one of {blend}, {whip}, {dip}, {flash} in seconds`);
}, { anyOf: [{ const: "cut" }, ...Object.values(joins).map((j) => j.schema)] });

const m = n(-1e5, 1e5);
const common = { seconds: n(0.1, 120), into: may(into), slow: may(n(0.05, 1)), speed: may(n(0, 1)), note: may(text(200)) };
const take = <K extends string, Sh extends { [key: string]: S<unknown> }>(shot: K, shape: Sh) => exact({ shot: one([shot]), ...common, ...shape });

const TAKES = {
  truck: take("truck", { subject: point, vista: point, back: may(m), height: may(m), travel: may(m), side: may(one(["left", "right"])), keep: may(n(0, 1)), lens: may(lensOne) }),
  orbit: take("orbit", { focus: point, radius: may(m), height: may(m), turns: may(n(-4, 4)), start: may(m), rise: may(m), look: may(m), lens: may(lensOne) }),
  crane: take("crane", { subject: point, vista: point, back: may(pair(-1e5, 1e5)), height: may(pair(-1e5, 1e5)), shoulder: may(m), lens: may(lensTwo), reach: may(n(0, 1)) }),
  dollyZoom: take("dollyZoom", { focus: point, toward: may(m), near: may(n(0.1, 1e5)), far: may(n(0.1, 1e5)), height: may(m), lens: may(lensOne), look: may(m) }),
  still: take("still", { from: point, at: point, lens: may(lensOne), roll: may(n(-4, 4)) }),
  /** The camera goes from `from` to `to`, looking at `look` (turning to `lookTo`). */
  dolly: take("dolly", { from: point, to: point, look: point, lookTo: may(point), lens: may(lens) }),
  /** Behind `subject`'s shoulder, on `look`. */
  overShoulder: take("overShoulder", { subject: point, look: point, back: may(m), side: may(m), height: may(m), aim: may(m), lens: may(lens) }),
  /** In toward `subject`, from `far` metres to `near`, from the side `toward`. */
  push: take("push", { subject: point, far: may(n(0.1, 1e5)), near: may(n(0.1, 1e5)), toward: may(m), height: may(m), look: may(m), lens: may(lens) }),
  /** With a moving `subject`: `offset` from where it was `lag` seconds ago, looking at where it is. */
  track: take("track", { subject: point, offset: may(vec), lag: may(n(0, 3)), look: may(m), lens: may(lens) }),
};
export type Kind = keyof typeof TAKES;
export const KINDS: readonly Kind[] = ["truck", "orbit", "crane", "dollyZoom", "still", "dolly", "overShoulder", "push", "track"];
export type ShotTake = { [K in Kind]: Of<(typeof TAKES)[K]> }[Kind];
const kind = one(["truck", "orbit", "crane", "dollyZoom", "still", "dolly", "overShoulder", "push", "track"]);
const shotTake = s((v: unknown): ShotTake => {
  if (!isRecord(v)) throw new Bad("a take: an object with a shot and seconds");
  return TAKES[under("shot", () => kind(v.shot))](v);
}, { anyOf: Object.values(TAKES).map((t) => t.schema) });

const at = n(0, 600);
const EVENTS = {
  line: exact({ at, line: exact({ who: may(text(40)), text: text(200) }), seconds: may(n(0.1, 60)) }),
  card: exact({ at, card: exact({ text: text(80), sub: may(text(120)), kind: may(name) }), seconds: may(n(0.1, 60)) }),
  photo: exact({ at, photo: exact({ id: name, caption: text(120) }) }),
  look: exact({ at, look: one(["dip", "flash", "whip"]), seconds: may(n(0.05, 10)) }),
  cue: exact({ at, cue: name }),
};
type ShotEvent = { [K in keyof typeof EVENTS]: Of<(typeof EVENTS)[K]> }[keyof typeof EVENTS];
const shotEvent = s((v: unknown): ShotEvent => {
  if (isRecord(v)) {
    if ("line" in v) return EVENTS.line(v);
    if ("card" in v) return EVENTS.card(v);
    if ("photo" in v) return EVENTS.photo(v);
    if ("look" in v) return EVENTS.look(v);
    if ("cue" in v) return EVENTS.cue(v);
  }
  throw new Bad("an event: at, and one of line, card, photo, look, cue");
}, { anyOf: Object.values(EVENTS).map((e) => e.schema) });

const hex = s(str(7, { re: /^#[0-9a-fA-F]{6}$/ }), { type: "string", pattern: "^#[0-9a-fA-F]{6}$" });
const glow = n(0, 1e4);
/** A light standing at a point (a cast name, an offset from one, or [x, y, z]). */
const lamp = exact({ name, at: point, color: hex, intensity: glow, range: may(n(0, 1e5)) });
const look = exact({
  /** The background. */
  sky: may(hex),
  fog: may(exact({ color: hex, near: n(0, 1e6), far: n(0, 1e6) })),
  /** A directional light shining from `from` toward the origin. */
  sun: may(exact({ color: may(hex), intensity: glow, from: vec })),
  /** The sky's bounce: a hemisphere light, `sky` above and `ground` below. */
  ambient: may(exact({ sky: may(hex), ground: may(hex), intensity: glow })),
  /** Tone-mapping exposure (1: as drawn). */
  exposure: may(n(0.05, 8)),
  lights: may(list(lamp, 16)),
});
export type SceneLook = Of<typeof look>;
export type SceneLamp = Of<typeof lamp>;

const time = { on: name, at, seconds: n(0.05, 50), curve: may(one(CURVES)), /** "strike" only: where in it (0 to 1) it connects. */ impact: may(n(0.05, 0.95)) };
const CLIPS = {
  /** An animation of the game's, by name. */
  clip: exact({
    ...time, clip: name,
    /** How many times it plays through in its seconds (default 1). */
    times: may(n(0.5, 100)),
    mask: may(one(["full", "upper", "lower"])),
    gain: may(n(0, 1)), fadeIn: may(n(0, 60)), fadeOut: may(n(0, 60)),
    /** Keeps its last pose after it ends; the first such clip also keeps its first pose before it starts. */
    hold: may(flag),
  }),
  /** Carries it `move` metres from where its anchor has it, turning it `turn` radians, and leaves it there. */
  move: exact({ ...time, move: vec, turn: may(n(-100, 100)) }),
};
const sceneClip = s((v: unknown): SceneClip => {
  if (isRecord(v) && "move" in v) return CLIPS.move(v);
  if (isRecord(v) && "clip" in v) return CLIPS.clip(v);
  throw new Bad("a clip: on, at, seconds, and a clip or a move");
}, { anyOf: Object.values(CLIPS).map((c) => c.schema) });
export type SceneClip = { [K in keyof typeof CLIPS]: Of<(typeof CLIPS)[K]> }[keyof typeof CLIPS];

const file = exact({
  $schema: may(text(300)),
  id: s(str(64, { re: /^[a-z0-9-]+$/ }), { type: "string", pattern: "^[a-z0-9-]+$", maxLength: 64 }),
  about: may(text(200)),
  seconds: n(0.1, 600),
  /** Where it comes in the story: `list` sorts by it. */
  order: may(whole(0, 10_000)),
  skip: may(flag),
  hold: may(flag),
  cast: map(name, 40),
  assets: may(map(name, 80)),
  takes: list(shotTake, 60, 1),
  events: may(list(shotEvent, 200)),
  look: may(look),
  clips: may(list(sceneClip, 200)),
});
export type ShotList = Of<typeof file>;

/** The file's JSON Schema, from the same definition as the guard. */
export const shotListSchema: JsonSchema = { $schema: "https://json-schema.org/draft/2020-12/schema", title: "Shot list", ...file.schema };

const pointNamed = (field: string, point: Point) => [field, point] as const;
const pointsOf = (t: ShotTake): (readonly [field: string, point: Point])[] => {
  switch (t.shot) {
    case "truck": case "crane": return [["subject", t.subject], ["vista", t.vista]];
    case "orbit": case "dollyZoom": return [["focus", t.focus]];
    case "still": return [["from", t.from], ["at", t.at]];
    case "dolly": return [["from", t.from], ["to", t.to], ["look", t.look], ...(t.lookTo === undefined ? [] : [pointNamed("lookTo", t.lookTo)])];
    case "overShoulder": return [["subject", t.subject], ["look", t.look]];
    case "push": case "track": return [["subject", t.subject]];
  }
};

/** A file read and checked against itself: the shape, the takes' seconds, the events' times, the cast names used. */
export const shotList: Guard<ShotList> = (v) => {
  const l = file(v);
  const sum = l.takes.reduce((a, t) => a + t.seconds, 0);
  if (Math.abs(sum - l.seconds) > 0.001) throw new Bad(`the takes add up to ${Math.round(sum * 1000) / 1000} s, not ${l.seconds}`, ["seconds"]);
  l.takes.forEach((t, i) => {
    for (const [field, p] of pointsOf(t)) {
      const who = typeof p === "string" ? p : Array.isArray(p) ? null : p.on;
      if (who !== null && !Object.hasOwn(l.cast, who)) throw new Bad(`no cast name "${who}" (${Object.keys(l.cast).join(", ")})`, ["takes", i, field]);
    }
  });
  l.look?.lights?.forEach((g, i) => {
    const who = typeof g.at === "string" ? g.at : Array.isArray(g.at) ? null : g.at.on;
    if (who !== null && !Object.hasOwn(l.cast, who)) throw new Bad(`no cast name "${who}" (${Object.keys(l.cast).join(", ")})`, ["look", "lights", i, "at"]);
  });
  l.events?.forEach((e, i) => { if (e.at >= l.seconds) throw new Bad(`before the scene ends at ${l.seconds} s`, ["events", i, "at"]); });
  l.clips?.forEach((c, i) => {
    if (!Object.hasOwn(l.cast, c.on)) throw new Bad(`no cast name "${c.on}" (${Object.keys(l.cast).join(", ")})`, ["clips", i, "on"]);
    if (c.at >= l.seconds) throw new Bad(`before the scene ends at ${l.seconds} s`, ["clips", i, "at"]);
  });
  return l;
};

// --- what the game answers ----------------------------------------------------------------------------------------

/** Where something is: a point, or a point at the world's second `t` (`since(cue)`: seconds since it fired, 0 before). */
export type Place = Vec3 | ((t: number, since: (cue: string) => number) => Vec3);
export type Resolve = (anchor: string) => Place | undefined;
/** An animation the game can play on an asset: how long it runs at its own pace, and how a new one is best placed. */
export interface ClipSpec { seconds: number; hold?: boolean; mask?: "upper" | "lower"; /** Seconds to ease in and out. */ fade?: number }
/** A game's side of its scenes: its anchors, the asset ids it can put on stage and the cues it handles. */
export interface SceneStage {
  resolve: Resolve;
  assets: readonly string[];
  cues: readonly string[];
  /** The clips `asset` can play, by name; undefined when it can't be moved or animated. Without this, no scene has clips. */
  clips?: (asset: string) => { readonly [clip: string]: ClipSpec } | undefined;
  /** What's wrong with the game's own side of its scenes (who wears what, say): added to every check. */
  faults?: () => string[];
}

/** The clips cast member `who` can play in `l`: those of the assets standing at its anchor. Null when nothing there can
 *  be moved or animated. */
export function clipsFor(l: ShotList, who: string, stage: SceneStage): { [clip: string]: ClipSpec } | null {
  const can = Object.entries(l.assets ?? {}).flatMap(([id, a]) => { const c = a === l.cast[who] ? stage.clips?.(id) : undefined; return c ? [c] : []; });
  return can.length ? Object.assign({}, ...can) : null;
}

/** What's wrong with a file for this game, one line each with its path; none is a scene that plays. */
export function problems(json: unknown, stage: SceneStage): string[] {
  let l: ShotList;
  try { l = shotList(json); } catch (e) { if (e instanceof Bad) return [e.message]; throw e; }
  const out: string[] = [];
  const anchor = (path: string, a: string) => { if (stage.resolve(a) === undefined) out.push(`${path}: the game has no anchor "${a}"`); };
  for (const [k, a] of Object.entries(l.cast)) anchor(`cast.${k}`, a);
  for (const [k, a] of Object.entries(l.assets ?? {})) {
    if (!stage.assets.includes(k)) out.push(`assets.${k}: the game has no asset "${k}"`);
    anchor(`assets.${k}`, a);
  }
  l.events?.forEach((e, i) => { if ("cue" in e && !stage.cues.includes(e.cue)) out.push(`events.${i}.cue: the game has no cue "${e.cue}"`); });
  l.clips?.forEach((c, i) => {
    const can = clipsFor(l, c.on, stage);
    if (!can) out.push(`clips.${i}.on: nothing that takes clips stands at "${c.on}" (${l.cast[c.on]})`);
    else if ("clip" in c && !Object.hasOwn(can, c.clip)) out.push(`clips.${i}.clip: "${c.on}" has no clip "${c.clip}" (${Object.keys(can).join(", ") || "it only moves"})`);
  });
  out.push(...(stage.faults?.() ?? []));
  return out;
}

// --- compile ------------------------------------------------------------------------------------------------------

export interface ShotScene extends Scene {
  reel: Reel;
  /** Named hooks the game handles, and when each fires. */
  cues: readonly (readonly [at: number, cue: string])[];
}
export interface Compiled {
  list: ShotList;
  reel: Reel;
  scene: ShotScene;
  /** The world's second at scene second `t`: slow takes run it slow. */
  world(t: number): number;
  /** Seconds of the world since `cue` last fired, at scene second `t` (0 before it does). */
  since(cue: string, t: number): number;
  /** The scene second at which `seconds` of the world have passed since scene second `t` (the scene's end if they don't). */
  after(t: number, seconds: number): number;
  /** The clips playing on whatever stands at `anchor` at scene second `t`, weighted; `clipTime` counts plays through (1.5: half way through the second). */
  playing(anchor: string, t: number): Hit[];
  /** How far moves have turned what stands at `anchor` by scene second `t`, radians. */
  turned(anchor: string, t: number): number;
  /** Where `anchor` is at scene second `t`, moves and all. */
  where(anchor: string, t: number): Vec3;
  /** Where a point of the file (a cast name, an offset from one, or [x, y, z]) is at scene second `t`: a light's `at`. */
  point(p: Point, t: number): Vec3;
}

const v3 = (x: number, y: number, z: number): Vec3 => ({ x, y, z });
const mix = (a: Vec3, b: Vec3, k: number) => v3(lerp(a.x, b.x, k), lerp(a.y, b.y, k), lerp(a.z, b.z, k));
const up = (a: Vec3, y: number) => v3(a.x, a.y + y, a.z);
const lensAt = (l: number | [number, number] | undefined, u: number, dflt: number) => (l === undefined ? dflt : typeof l === "number" ? l : lerp(l[0], l[1], smooth(u)));

/** One take as a reel shot. `P(p, u, lag)` is where a point is `u` through the take. */
function shotOf(t: ShotTake, P: (p: Point, u: number, lag?: number) => Vec3): Shot {
  switch (t.shot) {
    case "truck": return (u) => truck(P(t.subject, u), P(t.vista, u), { back: t.back, height: t.height, travel: t.travel, side: t.side === "left" ? -1 : 1, keep: t.keep, lens: t.lens })(u);
    case "orbit": return (u) => orbit(P(t.focus, u), { radius: t.radius, height: t.height, turns: t.turns, start: t.start, rise: t.rise, look: t.look, lens: t.lens })(u);
    case "crane": return (u) => crane(P(t.subject, u), P(t.vista, u), { back: t.back, height: t.height, shoulder: t.shoulder, lens: t.lens, reach: t.reach })(u);
    case "dollyZoom": return (u) => dollyZoom(P(t.focus, u), { toward: t.toward, near: t.near, far: t.far, height: t.height, lens: t.lens, look: t.look })(u);
    case "still": return (u): Cam => ({ from: P(t.from, u), at: P(t.at, u), fov: t.lens ?? 42, roll: t.roll });
    case "dolly": return (u) => {
      const e = smooth(u), look = P(t.look, u);
      return { from: mix(P(t.from, u), P(t.to, u), e), at: t.lookTo === undefined ? look : mix(look, P(t.lookTo, u), e), fov: lensAt(t.lens, u, 42) };
    };
    case "overShoulder": return (u) => {
      const { back = 2, side = 0.8, height = 1.95, aim = 1.45 } = t;
      const a = P(t.subject, u), b = P(t.look, u), dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz) || 1;
      // A slow creep in, so a held shoulder shot still breathes.
      const k = back * (1 - 0.12 * smooth(u));
      return { from: v3(a.x - (dx / d) * k - (dz / d) * side, a.y + height, a.z - (dz / d) * k + (dx / d) * side), at: up(b, aim), fov: lensAt(t.lens, u, 36) };
    };
    case "push": return (u) => {
      const { far = 6, near = 2, toward = 0, height = 1.6, look = 1.4 } = t;
      const f = P(t.subject, u), r = lerp(far, near, smooth(u));
      return { from: v3(f.x + Math.sin(toward) * r, f.y + height, f.z + Math.cos(toward) * r), at: up(f, look), fov: lensAt(t.lens, u, 40) };
    };
    case "track": return (u) => {
      const [x, y, z] = t.offset ?? [0, 3, -10];
      const was = P(t.subject, u, t.lag ?? 0.2);
      return { from: v3(was.x + x, was.y + y, was.z + z), at: up(P(t.subject, u), t.look ?? 0), fov: lensAt(t.lens, u, 48) };
    };
  }
}

/** A file as a reel and a scene. Throws `Bad` naming the path: the shape, a cast name, an anchor the game lacks. */
export function compile(json: unknown, resolve: Resolve): Compiled {
  const l = shotList(json);
  const places = new Map<string, Place>();
  const need = (path: (string | number)[], a: string) => {
    const p = resolve(a);
    if (p === undefined) throw new Bad(`the game has no anchor "${a}"`, path);
    places.set(a, p);
  };
  for (const [k, a] of Object.entries(l.cast)) need(["cast", k], a);
  for (const [k, a] of Object.entries(l.assets ?? {})) need(["assets", k], a);

  // The world's clock: each take runs it at its own speed.
  const spans: { from: number; to: number; world: number; slow: number }[] = [];
  let from = 0, world = 0;
  for (const t of l.takes) {
    spans.push({ from, to: from + t.seconds, world, slow: t.slow ?? 1 });
    from += t.seconds;
    world += t.seconds * (t.slow ?? 1);
  }
  const worldAt = (t: number) => {
    const sp = spans.find((p) => t < p.to) ?? spans.at(-1)!;
    return sp.world + (clamp(t, sp.from, sp.to) - sp.from) * sp.slow;
  };
  const events = [...(l.events ?? [])].sort((a, b) => a.at - b.at);
  const cues = events.flatMap((e) => ("cue" in e ? [[e.at, e.cue] as const] : []));
  const since = (cue: string, t: number) => {
    const fired = cues.filter(([a, c]) => c === cue && a <= t).at(-1);
    return fired ? worldAt(t) - worldAt(fired[0]) : 0;
  };
  const after = (t: number, seconds: number) => {
    const want = worldAt(t) + seconds, sp = spans.find((p) => want <= p.world + (p.to - p.from) * p.slow);
    return sp ? sp.from + (want - sp.world) / sp.slow : from;
  };

  // The clips, by the anchor they play at and in the order they start: a timeline each, the later clip on top.
  const lanes = new Map<string, Lane[]>();
  const moves = new Map<string, { start: number; move: Extract<SceneClip, { move: unknown }> }[]>();
  const put = <T>(to: Map<string, T[]>, k: string, v: T) => { const had = to.get(k); if (had) had.unshift(v); else to.set(k, [v]); };
  const held = new Set<string>();
  for (const { c, i } of (l.clips ?? []).map((c, i) => ({ c, i })).sort((a, b) => a.c.at - b.c.at)) {
    const anchor = l.cast[c.on]!, start = worldAt(c.at);
    if ("move" in c) { put(moves, anchor, { start, move: c }); continue; }
    const times = c.times ?? 1, id = `clip.${i}`;
    put(lanes, anchor, { id, name: c.clip, mask: c.mask ?? "full", mute: false, solo: false, regions: [{
      id, clip: c.clip, start, in: 0, out: times, speed: times / c.seconds, curve: c.curve ?? "linear", impact: c.impact ?? DEFAULT_IMPACT,
      gain: c.gain ?? 1, fadeIn: c.fadeIn ?? 0, fadeOut: c.fadeOut ?? 0, hold: !c.hold ? undefined : held.has(anchor) ? "after" : "both",
    }] });
    if (c.hold) held.add(anchor);
  }
  const playing = (anchor: string, t: number): Hit[] => { const on = lanes.get(anchor); return on ? evaluate({ lanes: on }, worldAt(t)) : []; };
  /** Each move on `anchor` with how much of it is done at `t`. */
  const moved = (anchor: string, t: number) => (moves.get(anchor) ?? []).map(({ start, move }) => ({ move, k: warp(move.curve ?? "linear", (worldAt(t) - start) / move.seconds, move.impact) }));
  const turned = (anchor: string, t: number) => moved(anchor, t).reduce((a, { move, k }) => a + (move.turn ?? 0) * k, 0);

  const placeAt = (p: Place, t: number): Vec3 => (typeof p === "function" ? p(worldAt(t), (c) => since(c, t)) : p);
  const where = (anchor: string, t: number) => {
    const p = places.get(anchor) ?? resolve(anchor);
    if (p === undefined) throw new Bad(`the game has no anchor "${anchor}"`);
    const at = placeAt(p, t);
    return moved(anchor, t).reduce((a, { move: { move: by }, k }) => v3(a.x + by[0] * k, a.y + by[1] * k, a.z + by[2] * k), at);
  };

  const takes: Take[] = l.takes.map((t, i) => {
    const start = spans[i]!.from;
    const P = (p: Point, u: number, lag = 0): Vec3 => {
      if (Array.isArray(p)) return v3(...p);
      const on = typeof p === "string" ? p : p.on, off = typeof p === "string" ? undefined : p.offset;
      const a = where(l.cast[on]!, Math.max(0, start + u * t.seconds - lag));
      return off ? v3(a.x + off[0], a.y + off[1], a.z + off[2]) : a;
    };
    return { seconds: t.seconds, shot: shotOf(t, P), into: t.into, slow: t.slow, speed: t.speed };
  });
  const made = reel(takes, { handBack: 0 });

  const lines: (readonly [number, string])[] = [];
  for (const e of events) if ("line" in e) {
    lines.push([e.at, e.line.who ? `${e.line.who}: ${e.line.text}` : e.line.text]);
    if (e.seconds !== undefined) lines.push([e.at + e.seconds, ""]);
  }
  // A line's end must not clear the one that starts at that second.
  lines.sort((a, b) => a[0] - b[0] || a[1].length - b[1].length);

  const pulses = events.flatMap((e) => ("look" in e ? [{ kind: e.look, at: e.at, seconds: e.seconds ?? 0.4 }] : []));
  const scene: ShotScene = {
    id: l.id, seconds: l.seconds, skip: l.skip ?? true, hold: l.hold ?? true, reel: made, lines, cues,
    cards: events.flatMap((e) => ("card" in e ? [[e.at, Math.min(l.seconds, e.at + (e.seconds ?? 3)), { text: e.card.text, sub: e.card.sub, kind: e.card.kind }] as const] : [])),
    photos: events.flatMap((e) => ("photo" in e ? [[e.at, e.photo] as const] : [])),
    look: (t) => {
      const out: Partial<Look> = {};
      for (const p of pulses) {
        const half = p.seconds / 2, k = 1 - smooth(Math.abs(t - p.at - half) / half);
        if (k > 0) out[p.kind] = Math.max(out[p.kind] ?? 0, k);
      }
      return out;
    },
  };
  const point = (p: Point, t: number): Vec3 => {
    if (Array.isArray(p)) return v3(...p);
    const on = typeof p === "string" ? p : p.on, off = typeof p === "string" ? undefined : p.offset;
    const a = where(l.cast[on]!, t);
    return off ? v3(a.x + off[0], a.y + off[1], a.z + off[2]) : a;
  };
  return { list: l, reel: made, scene, world: worldAt, since, after, playing, turned, where, point };
}

/** `count` seconds spread evenly through `seconds`, each in the middle of its slice: a contact sheet's frames. */
export const frames = (seconds: number, count: number): number[] => Array.from({ length: count }, (_, i) => Math.round(((i + 0.5) / count) * seconds * 100) / 100);

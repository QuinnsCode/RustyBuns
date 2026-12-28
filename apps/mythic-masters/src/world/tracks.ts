// Tracking a cryptid you do not hold (#8482). The Book gives a first clue; its sign, or somebody who saw it, gives the
// second and puts a ring on the map; each fresher sign makes the ring smaller, until it is round the den. The den is a
// real one, where that cryptid circles (world.ts `wildsNear`, trail.ts `onTrailDen`), so whoever stands in the last ring
// is standing beside it. Its signs lie on the way there from where you began, each one nearer than the last. The ring is the cases' own (cases.ts `ringRound`): it goes round every den it could still be.
// The journey keeps only which den, where you began and how many signs (`tracks`). No three.js and no DOM: quest-desk.ts plays it.
import type { Journey } from "../journey.ts";
import { cleared, elusive, SECTIONS, sections } from "../journey.ts";
import { REGIONS } from "../regions.ts";
import { ringRound, type Ring } from "../cases.ts";
import { stir, stirOf } from "../released.ts";
import { creature } from "../roster.ts";
import { NIGHT } from "../tiers.ts";
import { landscape } from "./landform.ts";
import { onOpenGround, signSite, type Site } from "./ground-of.ts";
import { bandAt, onTrailDen, TRAILS, trailWilds, WORLD } from "./trail.ts";
import { ARENA_R, arenaOf, dry, wildsNear } from "./world.ts";

export interface Pt { x: number; z: number }
export interface TrackDen extends Pt { den: string; id: string; level: number; /** The trail section it is in, 0-based. */ k: number }
/** Signs from the first to the den's doorstep. */
export const SIGNS = 3;
export const SIGN_R = 12; // walk this close to a sign to read it
/** After each sign: how many dens it could still be and how far apart, and the smallest the ring may be. */
const STEPS = [{ dens: 10, span: 1400, ring: 700 }, { dens: 5, span: 700, ring: 380 }, { dens: 2, span: 260, ring: 190 }, { dens: 1, span: 0, ring: 70 }] as const;
/** The first sign lies no further than this from where you began, and no two lie closer than APART: you read one at a time. */
const FIRST = 50, APART = SIGN_R + 1;

// The shared ground with the hills and lakes on it. A view of its own: `landscape(WORLD)` would raise them for everything
// that reads WORLD after it. The heights are shared, so ground streamed in fine is fine here too.
const LAND = landscape({ ...WORLD });

const seen = new Map<string, TrackDen[]>();
/** Every den of region n that holds the same cryptid whenever you come, by day and after dark (a night one: after dark). */
function dens(n: number, now: Date): TrackDen[] {
  const key = `${n}:${now.getMonth()}:${now.getDate()}`, had = seen.get(key);
  if (had) return had;
  const t = TRAILS.get(n), g = REGIONS[n - 1];
  if (!t || !g) return [];
  const a = arenaOf(g), w = LAND, open = new Set([n]), reach = Math.hypot(t.pts[0]!.x - a.x, t.pts[0]!.z - a.z) + 100;
  // it laps its den in about two minutes: a den on the line between two sections would change hands on the way round
  const looks = [false, true].map((night) => [0, 31, 63, 94].map((s) => new Map([...wildsNear(w, a.x, a.z, s, open, reach, now, night), ...trailWilds(a.x, a.z, s, reach).filter((c) => c.region === n)].map((c) => [c.den, onTrailDen(c)]))));
  const out: TrackDen[] = [];
  for (const [den, c] of looks[1]![0]!) {
    const laps = (NIGHT.has(c.id) ? looks.slice(1) : looks).flat().map((l) => l.get(den));
    if (!laps.every((l) => l?.id === c.id)) continue;
    const round = looks[1]!.map((l) => l.get(den)!), x = round.reduce((s, p) => s + p.x, 0) / 4, z = round.reduce((s, p) => s + p.z, 0) / 4, k = bandAt(x, z) - 1;
    if (k >= 0) out.push({ den, id: c.id, level: c.level, x, z, k });
  }
  if (seen.size > 12) seen.clear();
  seen.set(key, out);
  return out;
}
const far = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.z - b.z);
/** The dens of cryptid `id` you can walk to in region n: its section open, and not hunted empty by one you let go. */
export function densOf(j: Journey, id: string, n: number, now = new Date()): TrackDen[] {
  const kind = (c: string) => creature(c).archetype, s = stirOf(j.released ?? [], n, kind);
  return dens(n, now).filter((d) => d.id === id && d.k <= cleared(j, n) && stir({ ...d, region: n }, s, kind).id);
}

/** The den of `id` nearest `me` on foot, by way of its signs: the one a hunt begun here leads to. The nearest as the crow
 *  flies can be over the water. */
export function nearestDen(j: Journey, id: string, n: number, me: Pt, now = new Date()): TrackDen | undefined {
  const at = spot(me), won = cleared(j, n);
  const walk = (d: TrackDen) => { const way = [at, ...signsOn(at, d, signsIn(far(at, d)), n, won), d]; return way.reduce((m, p, i) => m + (i ? far(way[i - 1]!, p) : 0), 0); };
  let best: TrackDen | undefined, least = Infinity;
  for (const d of densOf(j, id, n, now).sort((a, b) => far(a, at) - far(b, at)).slice(0, 8)) {
    if (far(d, at) >= least) break;
    const m = walk(d);
    if (m < least) { best = d; least = m; }
  }
  return best;
}
/** Where you stand, as the journey keeps it: to the metre. */
const spot = (p: Pt): Pt => ({ x: Math.round(p.x), z: Math.round(p.z) });
/** How many signs fit on a walk of `d` metres. With the thing right in front of you there are none: look up. */
const signsIn = (d: number) => Math.max(0, Math.min(SIGNS, Math.floor(d / APART) - 1));

export interface Track { id: string; n: number; /** Signs found, 0 to SIGNS. A hunt begun close by starts with the ones it has no room for. */ s: number; /** What `s` was when it began. */ s0: number; den: TrackDen; /** What it left: at the last sign you read, and at the next. */ marks: Site[]; /** Where the next sign lies, until the last is found. */ sign?: Pt; /** Where to look, once the second clue is in. */ ring?: Ring }
/** Starts tracking `id` in region n from `me`, to its nearest den; one with no sign read yet starts again from here. False when it has no den there you can reach, or it can't be held yet. */
export function start(j: Journey, id: string, n: number, me: Pt, now = new Date()): boolean {
  if (elusive(j, id)) return false;
  const had = trackOf(j, id, now), pick = nearestDen(j, id, n, me, now);
  if (had && (had.s > had.s0 || !pick)) return true;
  if (!pick) return false;
  j.tracks = { ...j.tracks, [id]: { n, den: pick.den, s: SIGNS - signsIn(far(pick, spot(me))), ...spot(me) } };
  return true;
}
/** The hunt for `id` as it stands, or undefined: none begun, or its den is gone (a season turned, or one you let go hunts there). */
export function trackOf(j: Journey, id: string, now = new Date()): Track | undefined {
  const t = j.tracks?.[id];
  if (!t) return undefined;
  const all = densOf(j, id, t.n, now), den = all.find((d) => d.den === t.den);
  if (!den) return undefined;
  const at = STEPS[Math.min(t.s, SIGNS)]!, could = all.filter((d) => far(d, den) <= at.span).sort((a, b) => far(a, den) - far(b, den)).slice(0, at.dens);
  const ring = ringRound(could, 50, at.ring);
  // a save from before hunts kept where they began: from its section's stone, with all its signs
  const kept = t.x !== undefined && t.z !== undefined ? { x: t.x, z: t.z } : undefined, from = kept ?? TRAILS.get(t.n)!.stones[den.k]!;
  const way = signsOn(from, den, kept ? signsIn(far(kept, den)) : SIGNS, t.n, cleared(j, t.n)), s0 = SIGNS - way.length, next = t.s - s0;
  const marks = [next - 1, next].flatMap((i) => (way[i] ? [signSite(id, t.n, way[i], way[i + 1] ?? den, i)] : []));
  return { id, n: t.n, s: t.s, s0, den, marks, ...(way[next] && { sign: way[next] }), ...(t.s > 0 && { ring }) };
}
const WALKS = new Map<string, Pt[]>();
/** The `count` signs on the walk from `from` to `den`, evenly spaced after the first: each nearer the den than the one
 *  before, on open ground you may walk, and off a stone whose keeper would start on you. The world asks every frame, so
 *  a walk is worked out once. */
function signsOn(from: Pt, den: TrackDen, count: number, n: number, won: number): Pt[] {
  const key = `${n}:${den.den}:${from.x},${from.z}:${count}:${won}`, had = WALKS.get(key);
  if (had) return had;
  const stones = TRAILS.get(n)!.stones, d = Math.max(far(from, den), (count + 1) * APART), first = d - Math.min(d / (count + 1), FIRST), gap = first / count;
  const fine = (p: Pt) => onOpenGround(n, p.x, p.z) && dry(LAND, p.x, p.z) && bandAt(p.x, p.z) <= won + 1 && !stones.some((s) => far(s, p) < ARENA_R * 2);
  const out: Pt[] = [];
  for (let i = 0, was = from; i < count; i++) {
    const off = gap * (count - i), a0 = Math.atan2(was.z - den.z, was.x - den.x), at = (a: number, r: number): Pt => ({ x: den.x + Math.cos(a) * r, z: den.z + Math.sin(a) * r });
    let best = at(a0, off), least = fine(best) ? 0 : Infinity;
    // no good straight ahead (a lake, a shop, the coast): the least way round, and never past where the next sign goes
    if (least) for (let k = 0; k < 8; k++) for (let t = -48; t <= 48; t++) {
      const p = at(a0 + (t / 48) * Math.PI, off - gap * 0.09 * k), way = far(was, p) + far(p, den);
      if (way < least && fine(p)) { best = p; least = way; }
    }
    out.push(best); was = best;
  }
  if (WALKS.size > 200) WALKS.clear();
  WALKS.set(key, out);
  return out;
}
/** One more sign found: in the ground, or somebody told you. How many that makes. */
export function found(j: Journey, id: string): number {
  const t = j.tracks?.[id];
  if (!t) return 0;
  const s = Math.min(SIGNS, t.s + 1);
  j.tracks = { ...j.tracks, [id]: { ...t, s } };
  return s;
}
/** You asked for `id` by name: you are tracking it, or the Book points at it. */
export const askedFor = (j: Journey, id: string) => !!j.tracks?.[id] || j.follow === `catch:${id}`;
/** The hunt is over: it is bound. */
export function drop(j: Journey, id: string) {
  if (!j.tracks?.[id]) return;
  const { [id]: _, ...rest } = j.tracks;
  j.tracks = rest;
  if (j.follow === `catch:${id}`) delete j.follow;
}
/** You met `id` at `me` inside the ring you tracked it to, a sign of it read on the way: it stands a little easier for the ink (journey.ts TRACKED). */
export function trackedTo(j: Journey, id: string, me: Pt, now = new Date()): boolean {
  const t = trackOf(j, id, now);
  return !!t?.ring && t.s > t.s0 && far(t.ring, me) <= t.ring.r;
}

/** Who can be caught in region n now and is not held: each cryptid with the first open section it roams. */
export function catchable(j: Journey, n: number): { id: string; k: number; level: number }[] {
  const g = REGIONS[n - 1], held = new Set([...j.party, ...j.journal, ...(j.released ?? [])].map((m) => m.id)), out = new Map<string, { id: string; k: number; level: number }>();
  if (!g) return [];
  for (const s of sections(g).slice(0, Math.min(SECTIONS - 1, cleared(j, n) + 1))) for (const id of s.wilds) if (!held.has(id) && !out.has(id) && !elusive(j, id)) out.set(id, { id, k: s.k, level: s.level });
  return [...out.values()];
}

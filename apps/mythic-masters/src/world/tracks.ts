// Tracking a cryptid you do not hold (#8482). The Book gives a first clue; its sign, or somebody who saw it, gives the
// second and puts a ring on the map; each fresher sign makes the ring smaller, until it is round the den. The den is a
// real one, where that cryptid circles (world.ts `wildsNear`, trail.ts `onTrailDen`), so whoever stands in the last ring
// is standing beside it. The ring is the cases' own (cases.ts `ringRound`): it goes round every den it could still be.
// The journey keeps only which den and how many signs (`tracks`). No three.js and no DOM: quest-desk.ts plays it.
import type { Journey } from "../journey.ts";
import { cleared, elusive, SECTIONS, sections } from "../journey.ts";
import { REGIONS } from "../regions.ts";
import { ringRound, type Ring } from "../cases.ts";
import { stir, stirOf } from "../released.ts";
import { creature } from "../roster.ts";
import { NIGHT } from "../tiers.ts";
import { landscape } from "./landform.ts";
import { bandAt, onTrailDen, TRAILS, WORLD } from "./trail.ts";
import { arenaOf, dry, ownerAt, wildsNear } from "./world.ts";

export interface Pt { x: number; z: number }
export interface TrackDen extends Pt { den: string; id: string; level: number; /** The trail section it is in, 0-based. */ k: number }
/** Signs from the first to the den's doorstep. */
export const SIGNS = 3;
export const SIGN_R = 12; // walk this close to a sign to read it
/** After each sign: how many dens it could still be and how far apart, the smallest the ring may be, and how far off the den the next sign lies. */
const STEPS = [{ dens: 10, span: 1400, ring: 700, off: 300 }, { dens: 5, span: 700, ring: 380, off: 150 }, { dens: 2, span: 260, ring: 190, off: 70 }, { dens: 1, span: 0, ring: 70, off: 0 }] as const;
/** How far off a fresh hunt's den should be: far enough to be a walk, near enough to be tonight's. */
const AWAY = 500;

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
  const looks = [false, true].map((night) => [0, 31, 63, 94].map((s) => new Map(wildsNear(w, a.x, a.z, s, open, reach, now, night).map((c) => [c.den, onTrailDen(c)]))));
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

export interface Track { id: string; n: number; /** Signs found, 0 to SIGNS. */ s: number; den: TrackDen; /** Where the next sign lies, until the last is found. */ sign?: Pt; /** Where to look, once the second clue is in. */ ring?: Ring }
/** Starts tracking `id` in region n from `me`. False when it has no den there you can reach, or it can't be held yet. */
export function start(j: Journey, id: string, n: number, me: Pt, now = new Date()): boolean {
  if (elusive(j, id)) return false;
  if (trackOf(j, id, now)) return true;
  const all = densOf(j, id, n, now), pick = all.sort((a, b) => Math.abs(far(a, me) - AWAY) - Math.abs(far(b, me) - AWAY))[0];
  if (!pick) return false;
  j.tracks = { ...j.tracks, [id]: { n, den: pick.den, s: 0 } };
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
  return { id, n: t.n, s: t.s, den, ...(t.s < SIGNS && { sign: signAt(den, ring, at.off, t.n, cleared(j, t.n) + 1) }), ...(t.s > 0 && { ring }) };
}
/** A sign: near the middle of where it could be, `off` metres from the den or more, on dry ground you may walk. */
function signAt(den: Pt, mid: Pt, off: number, n: number, bands: number): Pt {
  const fine = (p: Pt) => ownerAt(p.x, p.z) === n && dry(LAND, p.x, p.z) && bandAt(p.x, p.z) <= Math.min(SECTIONS - 1, bands);
  const a0 = Math.atan2(mid.z - den.z, mid.x - den.x), d0 = Math.max(off, Math.min(far(den, mid), off * 1.6));
  for (const d of [d0, d0 * 0.75, d0 * 0.5, d0 * 0.25]) for (let i = 0; i < 16; i++) {
    const a = a0 + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * (Math.PI / 8), p = { x: den.x + Math.cos(a) * d, z: den.z + Math.sin(a) * d };
    if (fine(p)) return p;
  }
  return { x: den.x, z: den.z };
}
/** One more sign found: in the ground, or somebody told you. How many that makes. */
export function found(j: Journey, id: string): number {
  const t = j.tracks?.[id];
  if (!t) return 0;
  const s = Math.min(SIGNS, t.s + 1);
  j.tracks = { ...j.tracks, [id]: { ...t, s } };
  return s;
}
/** The hunt is over: it is bound. */
export function drop(j: Journey, id: string) {
  if (!j.tracks?.[id]) return;
  const { [id]: _, ...rest } = j.tracks;
  j.tracks = rest;
}
/** You met `id` at `me` inside the ring you tracked it to: it stands a little easier for the ink (journey.ts TRACKED). */
export function trackedTo(j: Journey, id: string, me: Pt, now = new Date()): boolean {
  const r = trackOf(j, id, now)?.ring;
  return !!r && far(r, me) <= r.r;
}

/** Who can be caught in region n now and is not held: each cryptid with the first open section it roams. */
export function catchable(j: Journey, n: number): { id: string; k: number; level: number }[] {
  const g = REGIONS[n - 1], held = new Set([...j.party, ...j.journal, ...(j.released ?? [])].map((m) => m.id)), out = new Map<string, { id: string; k: number; level: number }>();
  if (!g) return [];
  for (const s of sections(g).slice(0, Math.min(SECTIONS - 1, cleared(j, n) + 1))) for (const id of s.wilds) if (!held.has(id) && !out.has(id) && !elusive(j, id)) out.set(id, { id, k: s.k, level: s.level });
  return [...out.values()];
}

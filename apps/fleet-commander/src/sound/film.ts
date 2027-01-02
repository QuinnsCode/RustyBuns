// A film's sound, worked out from what the film already is: its shot list (cards, cuts, slow takes) and its staging (who
// fires, what breaks, who arrives, whose lamp blinks). There is no second timeline to keep: move a shot or a blast and
// its sound moves with it. All of it is data for a scene's seconds; sound.ts plays it.
//
// The score is one idea: dread builds, the breath is held just before the worst thing happens, and after it there is
// very little left.
import type { Compiled } from "@rustybuns/util/lab/shotlist";
import type { Vec } from "../cinema/fx.ts";
import { along, bowed, craftOf, diesAt, poseOf, powerOf, present, shotsOf, viaOf, type Mark, type Staging, type Tip, type Volley } from "../cinema/staging.ts";
import { RATE } from "../cinema/bake.ts";
import { wearsNew } from "../cinema/fine.ts";
import { heightOf, beamOf, lengthOf } from "../cinema/hull.ts";
import { arrives } from "../cinema/missiles.ts";
import { strikesOf } from "../cinema/hazards.ts";
import { departures } from "../cinema/launch.ts";
import { jumpsAt, rankAt } from "../cinema/ranks.ts";
import type { Heard } from "./mix.ts";
import type { Kind } from "./kit.ts";

/** Something to hear at second `at` of the scene. */
export interface Cue extends Heard { at: number }
/** The score's bed from second `at` on: how loud, how tense (0 a hum, 1 a clash), and the thin tone left afterwards. */
export interface Bed { at: number; level: number; tension: number; after: number }
export interface FilmSound { cues: Cue[]; beds: Bed[]; /** The engines you are near, `STEP` seconds apart, 0 to 1. */ engines: number[]; /** The worst moment, if there is one. */ blow: number | null; /** When the held breath before it starts. */ hush: number | null }

/** What a missile sounds like getting there. */
const LANDS: { readonly [K in Tip]: Kind } = { breach: "torp", ion: "give", cluster: "break", thermite: "heat", nova: "nuke" };
export const STEP = 0.25;
/** The held breath: the score is gone this long before the blow, or this long before the first of the small blasts that lead
 *  to it, whichever is sooner. */
export const HUSH = { blow: 2, lead: 1.1 } as const;
/** How far off something is half as loud, in battle units (a destroyer is 190 long). */
const REACH = 230;
/** A gun's rounds closer together than this are one sound. */
const APART = 0.24;

export function filmSound(c: Compiled, staging: Staging | undefined, /** A set piece of the battle: no score. */ live = false): FilmSound {
  const seconds = c.scene.seconds, cues: Cue[] = [], engines: number[] = [];
  /** The scene's second for a second of its world: slow takes stretch it. */
  const ticks = Array.from({ length: Math.ceil(seconds * 20) + 1 }, (_, i) => c.world(i / 20)), end = c.world(seconds);
  const sceneAt = (w: number) => { const i = ticks.findIndex((v) => v >= w); return i <= 0 ? 0 : (i - 1 + (w - ticks[i - 1]!) / (ticks[i]! - ticks[i - 1]! || 1)) / 20; };
  const hear = (at: number, [x, y, z]: Vec): { near: number; pan: number } => {
    const { from, at: to } = c.reel.at(Math.min(seconds, at)), dx = x - from.x, dy = y - from.y, dz = z - from.z, d = Math.hypot(dx, dy, dz);
    const rx = -(to.z - from.z), rz = to.x - from.x;
    return { near: 1 / (1 + (d / REACH) ** 1.6), pan: Math.max(-0.8, Math.min(0.8, ((dx * rx + dz * rz) / (d * Math.hypot(rx, rz) || 1)) * 0.9)) };
  };
  /** Is the lens in the wheelhouse then? (The picture asks the same of it: stage.ts.) */
  const within = (at: number): boolean => { const helm = staging?.actors.find((a) => a.id === "flagship"), w = c.world(at); if (!helm || !staging?.bridge?.some((b) => w >= b.from && w < b.to)) return false; const p = poseOf(helm, w), { from } = c.reel.at(Math.min(seconds, at)); return Math.abs(from.z - p.z) < 14 && from.x > p.x && from.x < p.x + 95; };
  /** Far off, but seen through a long lens: heard as if it were as near as it looks. */
  const seen = (kind: Kind, w: number, where: Vec, size = 1) => { if (w < 0 || w > end) return; const at = sceneAt(w), { from, at: to } = c.reel.at(Math.min(seconds, at)), dx = where[0] - from.x, dy = where[1] - from.y, dz = where[2] - from.z, d = Math.hypot(dx, dy, dz), k = ((dx * (to.x - from.x) + dy * (to.y - from.y) + dz * (to.z - from.z)) / (d * Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z) || 1)); cues.push({ kind, at, near: Math.min(1, size * (k > 0.8 ? 0.62 : 0.2) / (1 + d / 9000)), pan: hear(at, where).pan, within: within(at) }); };
  /** A sound out in the world, at a second of the world. */
  const out = (kind: Kind, w: number, where: Vec, size = 1) => {
    if (w < 0 || w > end) return;
    const at = sceneAt(w), h = hear(at, where);
    cues.push({ kind, at, near: Math.min(1, h.near * size), pan: h.pan, within: within(at) });
  };
  /** A sound of the score: in the room, at a second of the scene. */
  const score = (kind: Kind, at: number, near = 1) => { if (at >= 0 && at < seconds) cues.push({ kind, at, near, pan: 0 }); };

  /** The big blows, in scene seconds, and the ones that come with no warning (the score gives none either). */
  const blows: number[] = [], sudden = new Set<number>(), leads = new Map<number, number>();
  if (staging) {
    const actors = new Map(staging.actors.map((a) => [a.id, a])), fine = wearsNew(c.list.id);
    const spot = (m: Mark, w: number): Vec => { if (!("on" in m)) return m; const a = actors.get(m.on); if (!a) return [0, 0, 0]; const p = poseOf(a, w), [l, u, s] = m.where ?? [0, 0, 0], h = [(l * lengthOf(a.kind)) / 2, (u * heightOf(a.kind, fine)) / 2, (s * beamOf(a.kind, fine)) / 2] as const; return [p.x + h[0] * Math.cos(p.yaw) + h[2] * Math.sin(p.yaw), p.y + h[1], p.z - h[0] * Math.sin(p.yaw) + h[2] * Math.cos(p.yaw)]; };
    for (const a of staging.actors) {
      const at = (w: number) => spot({ on: a.id }, w);
      if (a.comes !== undefined) out("jump", a.comes, at(a.comes), 1.6);
      if (a.leaves !== undefined) out("jump", a.leaves, at(a.leaves), 1.6);
      for (const h of a.wounds ?? []) if (!h.quiet) out(h.size > 12 ? "torp" : "hull", h.at, at(h.at), 1 + h.size / 40);
      if (a.dark !== undefined) out("dark", a.dark, at(a.dark), 1.5);
      if (a.breaks) {
        const { at: b, lead = 2.4 } = a.breaks;
        for (let t = b - lead; t < b - 0.1; t += 0.45) out("hull", t, at(t));
        out("breakup", b, at(b), 2.2);
        if (b > 0 && b < end) { blows.push(sceneAt(b)); leads.set(sceneAt(b), sceneAt(Math.max(0, b - lead))); if (lead < 0.5) sudden.add(sceneAt(b)); }
      }
    }
    for (const b of staging.blasts ?? []) {
      out(b.kind === "nuke" ? "nuke" : b.kind === "kill" ? "break" : b.kind === "pop" ? "pop" : "hull", b.at, spot(b.where, b.at), b.kind === "nuke" ? 2.4 : 1.2);
      if (b.kind === "nuke" && b.at > 0 && b.at < end) blows.push(sceneAt(b.at));
    }
    const gap = (v: Volley, t: number) => { const p = spot(v.from, t), q = spot(v.to, t); return Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]); };
    for (const v of staging.volleys ?? []) {
      if (v.gun === "phase") {
        // Held: the gun hums where it is, and what it is held on groans, for as long as it is.
        const up = "on" in v.to ? actors.get(v.to.on)?.shield?.until ?? -1 : -1;
        for (let t = v.start; t < v.end - 0.5; t += 3.4) { out("phase", t, spot(v.from, t), 1.2); if (t < up) seen("give", t, spot(v.to, t), 1.3); }
        continue;
      }
      // A rod is there almost as it is thrown; a missile is heard leaving, and again when it arrives, by what it carries.
      if (v.gun === "ballista") { for (const t of shotsOf(v)) { seen("rail", t, spot(v.from, t), 1.3); const then = t + gap(v, t) / (v.fast ?? RATE.ballista); if (!v.miss) seen("hull", then, spot(v.to, then), 1.6); } continue; }
      if (v.gun === "missile") {
        const tip = v.tip ?? "breach";
        for (const t of shotsOf(v)) { out("launch", t, spot(v.from, t)); const then = t + arrives(gap(v, t)); if (!v.miss) out("on" in v.to && then < (actors.get(v.to.on)?.shield?.until ?? -1) ? "give" : LANDS[tip], then, spot(v.to, then), tip === "nova" ? 1.8 : 1.2); }
        continue;
      }
      // A slung slug is a thump of coils, a long quiet while it bows round, and then plate: her shield never slows it.
      if (v.gun === "sling") {
        shotsOf(v).forEach((t, n) => { const via = viaOf(v, n), p = spot(v.from, t), q = spot(v.to, t + 3), then = t + (via ? bowed([...p], via, [...q]) : gap(v, t)) / (v.fast ?? RATE.sling); if (!n) out("boom", t, p, 1.2); if (!v.miss) seen("hull", then, spot(v.to, then), n ? 1.1 : 1.6); });
        continue;
      }
      if (v.gun === "heat") { out("heat", v.start, spot(v.from, v.start), 1.1); continue; }
      const kind: Kind = v.gun === "pdc" || v.gun === "flak" ? "pdc" : v.gun === "torp" ? "launch" : v.gun === "lance" ? "rake" : v.side === "navy" ? "bolt.navy" : "bolt.rim";
      const every = Math.max(v.every, kind === "pdc" ? 0.45 : APART);
      for (let t = Math.max(0, v.start), i = 0; t < Math.min(v.end, end); t += every, i++) {
        out(kind, t, spot(v.from, t));
        // A bolt in three is heard going home.
        if (v.gun === "bolt" && !v.miss && (v.size || i % 3 === 0)) { const s = "on" in v.to ? actors.get(v.to.on)?.shield : undefined, near = Math.hypot(...spot(v.to, t).map((n, k) => n - (spot(v.from, t)[k] ?? 0))) / 620; out(v.size ? (t + near < (s?.until ?? -1) ? "give" : "torp") : "hull", t + (v.size ? near : 0.4), spot(v.to, t + 0.4), v.size ? 1.5 : 0.8); }
      }
    }
    for (const f of staging.flights ?? []) {
      for (let i = 0; i < f.count; i++) { const t = diesAt(f, i); if (t < end) out("pop", t, craftOf(f, i, t)); }
      // Past the lens: the second it is nearest, if that is near.
      let was = 0, rising = false, heard = -9;
      for (let t = 0; t < seconds; t += 0.1) {
        const w = c.world(t), first = f.path[0], last = f.path[f.path.length - 1], p = along(f.path, w), h = hear(t, p);
        if (first && last && w > first[0] && w < last[0]) { if (rising && h.near < was && was > 0.72 && t - heard > 2.6) { heard = t; out("flyby", w - 0.7, p, 1.2); } rising = h.near > was; }
        was = h.near;
      }
    }
    // Craft leaving their ships: a tube salvo shares one second and is one sound, a rack's craft go one by one.
    for (const l of staging.launches ?? []) {
      const ship = actors.get(l.from);
      if (ship) for (const at of new Set(departures(l, ship.kind).map((d) => (l.kind === "tubes" ? l.at + d.salvo * l.every : d.at)))) if (at < (l.until ?? Infinity)) out("launch", at, spot({ on: l.from }, at));
    }
    for (const r of staging.rocks ?? []) { for (const h of r.shelled ?? []) seen("heat", h.at, r.at, 1.1); if (r.gone !== undefined) seen("crack", r.gone, r.at, 1.5); }
    const { storms = [], flares = [], mines = [] } = staging.hazards ?? {};
    // Only what is near enough to matter: a stroke laid by hand always is, a cloud's own only close by.
    for (const s of storms) {
      for (const k of s.strikes ?? []) seen("thunder", k.at, k.from, 1.4);
      let last = -9;
      for (const k of strikesOf(s, end)) if (k.at - last > 1.4 && !(s.strikes ?? []).some((h) => Math.abs(h.at - k.at) < 1.5)) { const near = hear(sceneAt(k.at), k.from).near; if (near > 0.16) { out("thunder", k.at, k.from); last = k.at; } }
    }
    for (const f of flares) score("flare", sceneAt(f.at), Math.min(1, f.k * 2.5));
    for (const m of mines) if (m.wakes !== undefined) for (let t = m.wakes; t < (m.gone ?? end); t += 1.1) out("wakes", t, along(m.path ?? [[0, ...m.at]], t), 1.2);
    for (const k of staging.touches ?? []) seen("give", k.at, spot({ on: k.on }, k.at), 1.2);
    for (const r of staging.ranks ?? []) if (r.leaves) for (let i = 0; i < r.at.length; i += 2) out("jump", jumpsAt(r, i), rankAt(r, i, jumpsAt(r, i)), 1.4);
    // A lifepod's lamp calls each time it blinks, until it stops. One alone comes over the radio; among many, you hear
    // the ones you are near.
    const pods = staging.pods ?? [];
    for (const p of pods) for (let t = p.from; t < Math.min(end, p.until ?? end, p.gone ?? end); t += p.every) {
      const at = sceneAt(t), h = hear(at, [p.at[0] + p.vel[0] * t, p.at[1] + p.vel[1] * t, p.at[2] + p.vel[2] * t]);
      if (pods.length === 1) score("ping", at, 0.8); else if (h.near > 0.5) cues.push({ kind: "ping", at, near: h.near * 0.7, pan: h.pan });
    }
    for (let t = 0; t <= seconds; t += STEP) {
      const w = c.world(t);
      let loud = 0;
      for (const a of staging.actors) if (present(a, w) && w < (a.dark ?? Infinity) && w < (a.breaks?.at ?? Infinity)) { const p = poseOf(a, w); loud = Math.max(loud, (a.trips !== undefined || a.strain ? powerOf(a, w).drives : a.drive ?? 0.5) * hear(t, [p.x, p.y, p.z]).near); }
      engines.push(loud);
    }
  }

  // The worst of it is the last big blow, from where its run of them starts.
  blows.sort((a, b) => a - b);
  let worst = blows.length - 1;
  while (worst > 0 && blows[worst]! - blows[worst - 1]! < 2.5) worst--;
  const blow = blows[worst] ?? null, beds: Bed[] = [];
  const ambush = blow !== null && sudden.has(blow);
  const hush = blow === null ? Infinity : ambush ? blow : Math.max(0, Math.min(blow - HUSH.blow, (leads.get(blow) ?? blow) - HUSH.lead));
  if (!live) {
    // The engines hold their breath with it.
    for (let i = Math.floor(hush / STEP); blow !== null && i < blow / STEP; i++) engines[i]! *= 0.2;
    for (const e of c.list.events ?? []) if ("card" in e && e.card && (e.card.kind === "chapter" || e.card.kind === "toll")) score("toll", e.at, e.card.kind === "chapter" ? 1 : 0.6);
    // A hard cut lands on a heartbeat; the last stretch before the blow has a heart of its own.
    let cut = 0;
    for (const [i, t] of c.list.takes.entries()) { if (i && !t.into && cut < hush) score("pulse", cut, 0.55); cut += t.seconds; }
    if (blow !== null && !ambush) for (let t = hush - 1.2; t > Math.max(3, hush - 14); t -= 2.4) score("pulse", t, 0.35 + 0.5 * (1 - (hush - t) / 14));
    beds.push({ at: 0, level: 0.45, tension: 0.1, after: 0 });
    if (blow === null) beds.push({ at: 1, level: 0.5, tension: 0.4, after: 0 });
    else {
      if (!ambush) for (let k = 1; k <= 4; k++) beds.push({ at: (hush * k) / 5, level: 0.45 + k * 0.12, tension: 0.1 + k * 0.2, after: 0 });
      beds.push({ at: hush, level: 0, tension: ambush ? 0.1 : 1, after: 0 }, { at: blow + 3, level: 0.16, tension: 0, after: 1 });
    }
    beds.push({ at: Math.max(0, seconds - 2.5), level: 0, tension: 0, after: 0 });
    beds.sort((a, b) => a.at - b.at);
  }
  return { cues: cues.sort((a, b) => a.at - b.at), beds, engines, blow, hush: blow === null ? null : hush };
}

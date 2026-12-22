// Sappers: the Liberation's answer to a hull it can't outshoot. Once a hunt, a cold little skiff with a limpet team
// slips off a carrier, cruiser or minelayer at one of your ships in reach, an escort before the flagship. It is slow and
// thin-skinned, and your
// interceptors and escorts shoot it on sight; one that gets there clamps on, and its charges go off `fuse` seconds
// later. The charges hurt a ship and never sink it on their own. No random numbers here: a battle with no sappers
// plays exactly as it did.
import * as dm from "@rustybuns/util/dmath";
import { CRAFT, HULL, alive, fx, hitShip, pdRange, say, ship, type Ship, type World } from "./world.ts";

/** One team on its way, or (`until` not 0) clamped to its ship with the clock running. */
export interface Sapper { id: number; x: number; z: number; hp: number; target: number; from: number; until: number; dead: boolean }

/** `after`: seconds into a battle before a team goes. `reach`: how near a target must be, on the chart. `share`: of
 *  the ship's full hull its charges take, and never more than `most` of what it has left. */
export const SAPPER = { after: 45, reach: 1300, speed: 75, hp: 80, gun: 110, clamp: 25, fuse: 9, share: 0.06, most: 0.5 };
const CARRIES = new Set(["carrier", "cruiser", "minelayer"]), WORTH = new Set(["dreadnought", "destroyer", "frigate", "sensor"]);
const gap = (a: { x: number; z: number }, b: { x: number; z: number }) => dm.hypot(a.x - b.x, a.z - b.z);

function launch(w: World) {
  if (!w.hunt || w.sapped || w.t < SAPPER.after) return;
  // Your escorts first: nobody is watching them. The flagship only when she is alone.
  let best: { from: Ship; to: Ship; d: number } | null = null;
  for (const from of w.ships) {
    if (from.dead || from.side !== "rim" || !CARRIES.has(from.kind) || w.t < from.stunUntil) continue;
    for (const to of w.ships) {
      if (to.dead || to.side !== "navy" || !WORTH.has(to.kind)) continue;
      const d = gap(from, to), lone = to.id === w.flagship;
      if (d < SAPPER.reach * w.scale.spread && (!best || (lone === (best.to.id === w.flagship) ? d < best.d : !lone))) best = { from, to, d };
    }
  }
  if (!best) return;
  w.sapped = true;
  w.sappers.push({ id: w.nextId++, x: best.from.x, z: best.from.z, hp: SAPPER.hp, target: best.to.id, from: best.from.id, until: 0, dead: false });
  say(w, "navy", "Sensors", `Something small and cold off the ${best.from.name}, making for the ${best.to.name}. That's no torpedo. Get fighters on it.`);
}

export function stepSappers(w: World, dt: number) {
  launch(w);
  for (const p of w.sappers) {
    if (p.dead) continue;
    const s = ship(w, p.target);
    if (!s) { p.dead = true; continue; }
    if (p.until) {
      p.x = s.x; p.z = s.z;
      if (w.t < p.until) continue;
      p.dead = true;
      s.charged = (s.charged ?? 0) + 1;
      hitShip(w, s, Math.min(s.hullMax * SAPPER.share, s.hull * SAPPER.most), p.x, p.z, 1, "rim", "charges");
      fx(w, "torphit", "rim", s.x, s.z);
      say(w, "navy", "Damage control", `Charges on the ${s.name}'s hull! They're through to the spine.`);
      continue;
    }
    const d = gap(p, s), k = Math.min(1, (SAPPER.speed * w.scale.craft * dt) / Math.max(1, d));
    p.x += (s.x - p.x) * k; p.z += (s.z - p.z) * k;
    for (const g of w.wings) {
      if (g.side !== "navy" || g.state !== "out" || (g.role !== "interceptor" && g.role !== "escort")) continue;
      for (const c of alive(g)) if (gap(c, p) < SAPPER.gun * w.scale.craft) p.hp -= CRAFT[g.role].dps * dt;
    }
    // Point defence sees it late: it is cold, and it flies like wreckage.
    for (const o of w.ships) if (!o.dead && o.side === "navy" && gap(o, p) < pdRange(w, o.kind) * 0.5) p.hp -= HULL[o.kind].pd * dt;
    if (p.hp <= 0) { p.dead = true; fx(w, "boom", "rim", p.x, p.z); say(w, "navy", "Tactical", "Sapper skiff down. Nobody walks on our hull today."); continue; }
    if (gap(p, s) < HULL[s.kind].r + SAPPER.clamp) { p.until = w.t + SAPPER.fuse; say(w, "navy", "Damage control", `Boots on the ${s.name}'s hull. They're setting charges!`); }
  }
}

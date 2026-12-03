// The Core's last phase: the Director arrives mid-battle in the Sovereign dreadnought and orders a close pass by the
// star, for the show. You obey (your ship flies it with them), cover it (keep a zone on the star side) or refuse (the
// Director flies it alone). Whichever you pick, the Liberation's ships end the Director: the star's heat shear (the
// Theater's veil, src/sim/theater.ts) strips the Sovereign's shields, a strike comes out of the glare, and the
// Lumidian gets its shot. What happens to you after is the chase's record (finishPhase, src/chase/campaign.ts).
// Plain data and a brain, no DOM.
import * as dm from "@rustybuns/util/dmath";
import type { Role, ShipKind } from "../names.ts";
import { veilDepth } from "../sim/theater.ts";
import { CHASE_MAP, DT, addShip, addWing, alive, flagship, fx, hitShip, nextCall, say, ship, type Ship, type Veil, type World } from "../sim/world.ts";
import type { Pass } from "./campaign.ts";

/** The Core on the big map (#6823): the star, and the pass a capital ship flies round it, `K` times as big. */
const K = CHASE_MAP.spread;
/** The star at the Core: its core (nothing flies in) and the heat shear round it. */
export const STAR = { name: "Ashfall", x: -700 * K, z: -700 * K, core: 200 * K };
export const SHEAR: Veil = { kind: "shear", x: STAR.x, z: STAR.z, r: 600 * K, depth: 2 };
/** What the shear does to a hull inside it, a second: its shields first, then its plating. */
const BURN = { shield: 0.07, hull: 0.002 };
/** The pass: its radius round the star, and the arc it flies, in radians (+z, the star's face toward your fleet; the
 *  lane's mouth is on the far side of the board). */
const PASS = { r: 400 * K, from: Math.PI * 0.9, to: Math.PI * 0.1, steps: 6 };
/** Seconds in: the Director drops out of hyperspace; then waits this long for your answer; the pass's longest; the
 *  battle ends this long after the Sovereign does. */
export const TIMES = { arrive: 25, ask: 15, pass: 60, after: 8 };
/** The star-side zone a cover keeps: how far from the star, how wide, and the seconds of the pass it has to be held. */
export const COVER = { r: 300 * K, at: 260 * K, held: 20 };
const ARC = (a: number, r = PASS.r) => ({ x: STAR.x + dm.cos(a) * r, z: STAR.z + dm.sin(a) * r });
export const COVER_AT = ARC(Math.PI * 0.5, COVER.at);

export interface CoreState {
  sovereign: number;
  arrived: boolean; arrivedAt: number;
  pass: Pass | null; passAt: number;
  /** Seconds of the pass a ship or wing of yours sat in the star-side zone. */
  held: number;
  /** The Liberation's strike out of the glare. */
  strike: number;
  lostAt: number;
}

/** Set the Director's phase up: the Core's keep and a screen. The Director comes later. */
export function directorPhase(w: World, add: (kind: ShipKind, x: number, z: number, wings?: Role[]) => Ship, keep: { x: number; z: number }): { core: CoreState; goal: number[] } {
  const station = add("station", keep.x, keep.z, ["interceptor"]);
  station.name = "Core Keep";
  add("corvette", 700, -300, ["interceptor"]);
  add("cruiser", 950, 300, ["bomber"]);
  return { core: { sovereign: 0, arrived: false, arrivedAt: 0, pass: null, passAt: 0, held: 0, strike: 0, lostAt: 0 }, goal: [station.id] };
}

/** The Director's order is waiting on you. */
export const asking = (k: CoreState | undefined) => !!k?.arrived && !k.pass && !k.lostAt;

/** Answer the Director. False if there is nothing to answer. */
export function choose(w: World, k: CoreState, pass: Pass): boolean {
  const sov = ship(w, k.sovereign);
  if (!asking(k) || !sov) return false;
  k.pass = pass; k.passAt = w.t;
  const route = Array.from({ length: PASS.steps + 1 }, (_, i) => ARC(PASS.from + ((PASS.to - PASS.from) * i) / PASS.steps));
  const end = route[route.length - 1];
  sov.order = { k: "move", x: end.x + 400 * K, z: end.z + 200 * K, via: route };
  // Out of the glare behind the star: a raider and its bombers, all for the Sovereign.
  const hide = ARC(Math.PI * 1.5, SHEAR.r + 160 * K);
  const raider = addShip(w, "rim", "corvette", "Long Night", hide.x, hide.z, Math.PI / 2, false);
  raider.order = { k: "engage", target: sov.id, broadside: false };
  for (const [i, role] of (["bomber", "bomber"] as const).entries()) {
    const g = addWing(w, raider, role, nextCall(w, "rim"), 5, 1 + i);
    g.order = { k: "attack", target: sov.id, targetIs: "ship" }; g.push = "allin";
  }
  k.strike = raider.id;
  say(w, "navy", "Director", pass === "obey" ? "Good. Form on me. Let them watch." : pass === "cover" ? "Cover me, then. From the star side." : "Then watch me do it alone.");
  return true;
}

/** The Director's phase, each tick: the arrival, the answer, the pass through the shear, the Liberation's shot, the end. */
export function coreRules(w: World, k: CoreState) {
  const fl = flagship(w);
  // The heat shear burns whoever is inside it, either side. A station isn't flying through it.
  for (const s of w.ships) {
    if (s.dead || s.kind === "station" || !veilDepth({ veils: [SHEAR] }, s.x, s.z)) continue;
    if (s.shield > 0) s.shield = Math.max(0, s.shield - s.shieldMax * BURN.shield * DT);
    else hitShip(w, s, s.hullMax * BURN.hull * DT, STAR.x, STAR.z, 1, s.side === "navy" ? "rim" : "navy");
  }
  if (!k.arrived && w.t >= TIMES.arrive) {
    k.arrived = true; k.arrivedAt = w.t;
    const at = ARC(PASS.from, PASS.r + 380 * K);
    const sov = addShip(w, "navy", "dreadnought", "Sovereign", at.x, at.z, 0, false);
    k.sovereign = sov.id;
    fx(w, "boom", "navy", at.x, at.z);
    say(w, "navy", "Sensors", "Hyperspace wake on our side of the star: the Sovereign. The Director is here.");
    say(w, "navy", "Director", "A close pass by the star. Every eye in the Core will see the Sovereign do it.");
  }
  const sov = k.sovereign ? w.ships.find((s) => s.id === k.sovereign) : undefined;
  if (!sov) return;
  // Nobody answered (no page asks): the Director takes silence as a yes.
  if (asking(k) && w.t - k.arrivedAt > TIMES.ask) choose(w, k, "obey");
  if (k.pass && !k.lostAt) {
    const into = w.t - k.passAt;
    if (k.pass === "obey" && fl) {
      // On the Sovereign's outer beam, through the same shear.
      const a = dm.atan2(sov.z - STAR.z, sov.x - STAR.x);
      fl.order = { k: "move", x: sov.x + dm.cos(a) * 230 * K, z: sov.z + dm.sin(a) * 230 * K };
    }
    if (k.pass === "cover" && covered(w, k)) k.held += DT;
    // The Liberation's shot: the reactor, through plating the star has already cooked.
    if (!sov.dead && into >= TIMES.pass) {
      say(w, "navy", "Tactical", "Torpedo out of the glare. It's on the Sovereign's reactor.");
      hitShip(w, sov, sov.hull + 1, STAR.x, STAR.z, 1, "rim");
    }
    if (sov.dead) {
      k.lostAt = w.t;
      fx(w, "boom", "navy", sov.x, sov.z);
      say(w, "navy", "Sensors", "The Sovereign is gone. No pods. The Director was aboard.");
    }
  }
  if (!w.outcome && k.lostAt && w.t - k.lostAt >= TIMES.after) { w.outcome = "win"; w.why = "The Sovereign is gone. The Liberation pulls back into the Core."; }
}

/** A ship of yours, or a wing out with craft alive, inside the star-side zone. */
function covered(w: World, k: CoreState) {
  const near = (o: { x: number; z: number }) => dm.hypot(o.x - COVER_AT.x, o.z - COVER_AT.z) < COVER.r;
  return w.ships.some((s) => s.side === "navy" && !s.dead && s.id !== k.sovereign && near(s))
    || w.wings.some((g) => g.side === "navy" && g.state === "out" && alive(g).length > 0 && near(g));
}

/** What the phase leaves: your answer, and whether the cover held. */
export const passOf = (k: CoreState) => ({ choice: k.pass ?? "refuse", kept: k.pass === "cover" && k.held >= COVER.held });

// ---------------------------------------------------------------- the ending cards

/** A line of a card: its symbol (a Lucide icon on the page) and a few words. */
export type Mark = "sun" | "shield" | "ban" | "flame" | "command" | "blame" | "slip";
export interface Card { title: string; mark: Mark; lines: [Mark, string][] }

const PASSED: Record<Pass, [Mark, string]> = { obey: ["sun", "You flew the pass at their side."], cover: ["shield", "You held the star side."], refuse: ["ban", "You let them fly it alone."] };
const VERDICT: Record<Pass, Record<"clean" | "sloppy", string>> = {
  obey: { clean: "Beside them to the end. The fleet is yours.", sloppy: "Beside them, with that record. Blamed." },
  cover: { clean: "You kept them off as long as anyone could. In command.", sloppy: "The cover failed, they say. Blamed." },
  refuse: { clean: "You said no, and your record holds. In command.", sloppy: "You said no. With that record it reads as desertion." },
};

/** The card for how the chase ended: the pass, the Director's end, the verdict, and the record's slips (three at most). */
export function endingCard(e: { pass: Pass; clean: boolean; slips: string[] }): Card {
  const passed: [Mark, string] = e.pass === "cover" && e.slips.some((s) => s.endsWith("dropped the star-side zone")) ? ["shield", "You held the star side, then lost it."] : PASSED[e.pass];
  return {
    title: e.clean ? "In command" : "Blamed",
    mark: e.clean ? "command" : "blame",
    lines: [passed, ["flame", "The Liberation got its shot. The Director is gone."], [e.clean ? "command" : "blame", VERDICT[e.pass][e.clean ? "clean" : "sloppy"]], ...e.slips.slice(0, 3).map((s): [Mark, string] => ["slip", s])],
  };
}

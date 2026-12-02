// The bonus mission mid-chase: once you have fought two systems, the campaign screen offers one side battle before the
// jump, or none. Each is one idea and about two minutes, and costs a watch of their rally (campaign.ts takeMission).
//   convoy  three Lumidian supply haulers run for the lane out. Each one you kill slows their rally.
//   rescue  a crippled destroyer of yours is adrift and Lumidian corvettes are closing. Kill them and she joins you.
// Plain data and a brain on the seeded sim, no DOM.
import * as dm from "@rustybuns/util/dmath";
import type { Role, ShipKind } from "../names.ts";
import { CHASE_MAP, addShip, fx, say, ship, type Ship, type World } from "../sim/world.ts";
import type { MissionId, Prize } from "./campaign.ts";

/** Where the convoy runs to, the hyperspace lane out, and how close counts as gone. */
export const EXIT = { x: 1200 * CHASE_MAP.spread, z: -850 * CHASE_MAP.spread, r: 160 * CHASE_MAP.spread };
/** How fast a laden hauler makes way: slower than your flagship, so a straight chase gets there. */
const LADEN = 12 * CHASE_MAP.spread;
/** The haulers: what hull they sail on (a tender hull, its racks full of stores, not mines) and their names. */
const HAULERS = ["Sheaf", "Tithe Barge", "Grain Ark"];
const HAULER: ShipKind = "minelayer";
/** The adrift destroyer: who she is, and the share of hull she has left when you get there. */
export const STRAY = { name: "Steadfast", hull: 0.45, x: 150 * CHASE_MAP.spread, z: 650 * CHASE_MAP.spread };
const CORVETTES = 4;

export interface MissionState {
  id: MissionId;
  /** The convoy's haulers, or the corvettes closing on the stray. */
  goal: number[];
  /** Haulers that made the lane. */
  escaped: number[];
  /** The stray's ship id (rescue). */
  stray: number;
}

type Add = (kind: ShipKind, x: number, z: number, wings?: Role[], auto?: boolean) => Ship;

/** Set the mission's battle up on a world that already has your fleet in it. */
export function missionSetup(w: World, id: MissionId, add: Add): MissionState {
  const m: MissionState = { id, goal: [], escaped: [], stray: 0 };
  w.goal = { onTime: "loss", why: "", cleared: id === "convoy" ? "Every hauler is caught or gone, and their escort with them." : `The corvettes are broken. The ${STRAY.name} is ours again.` };
  if (id === "convoy") {
    // Line abreast off your bow, already under way for the lane, one corvette riding herd.
    HAULERS.forEach((name, i) => {
      const s = add(HAULER, -200, -350 - i * 200, [], false);
      // Laden with stores, not armour: half a tender's plating, a third of its shields.
      s.name = name; s.hull = s.hullMax *= 0.5; s.shield = s.shieldMax *= 0.35;
      s.order = { k: "move", x: EXIT.x, z: EXIT.z };
      s.most = LADEN;
      m.goal.push(s.id);
    });
    add("corvette", 100, -300, ["interceptor"]);
  } else {
    const s = addShip(w, "navy", "destroyer", STRAY.name, STRAY.x, STRAY.z, -Math.PI / 2, false);
    // Her guns are out with her engines: she can't fight them off herself.
    s.hull = s.hullMax * STRAY.hull; s.shield = 0; s.stunUntil = Infinity;
    m.stray = s.id;
    for (let i = 0; i < CORVETTES; i++) {
      const c = add("corvette", 1300 + (i % 2) * 160, 300 + i * 220, i % 2 ? ["bomber"] : ["interceptor"], false);
      c.order = { k: "engage", target: s.id, broadside: false };
      c.focus = s.id;
      m.goal.push(c.id);
    }
  }
  return m;
}

/** The mission's rules, each tick: the convoy runs, the stray drifts, and when it is over. */
export function missionRules(w: World, m: MissionState, limit: number) {
  const done = (outcome: "win" | "draw", why: string) => { if (!w.outcome) { w.outcome = outcome; w.why = why; } };
  if (m.id === "convoy") {
    for (const id of m.goal) {
      const s = ship(w, id);
      if (!s) continue;
      s.order = { k: "move", x: EXIT.x, z: EXIT.z };
      if (dm.hypot(s.x - EXIT.x, s.z - EXIT.z) < EXIT.r) {
        // Into the lane, stores and all: gone to the rally.
        s.dead = true; m.escaped.push(id);
        fx(w, "jump", "rim", s.x + 600 * CHASE_MAP.spread, s.z + 300 * CHASE_MAP.spread, s.x, s.z);
        say(w, "navy", "Sensors", `The ${s.name} made the lane.`);
      }
    }
    const running = m.goal.filter((id) => ship(w, id)).length, k = kills(w, m);
    if (!running) return k ? done("win", `${k} of ${m.goal.length} haulers caught.`) : done("draw", "The convoy made the lane.");
    if (w.t >= limit) return done(k ? "win" : "draw", `${k} of ${m.goal.length} haulers caught. The rest are away.`);
    return;
  }
  const stray = ship(w, m.stray);
  // Her engines are out: she sits where she drifts.
  if (stray) stray.order = { k: "hold" };
  if (!stray) return done("draw", `The ${STRAY.name} is gone.`);
  if (m.goal.every((id) => !ship(w, id))) return done("win", `The corvettes are broken. The ${STRAY.name} is ours again.`);
  if (w.t >= limit) done("draw", `You could not clear them off her. The ${STRAY.name} is lost.`);
}

/** Haulers killed (not escaped). */
const kills = (w: World, m: MissionState) => m.goal.filter((id) => !ship(w, id) && !m.escaped.includes(id)).length;

/** What a mission leaves behind: haulers killed, and the stray if she is still afloat and cleared. */
export interface MissionReport { id: MissionId; kills: number; saved: Prize | null }
export function missionReport(w: World, m: MissionState): MissionReport {
  const s = m.id === "rescue" && w.outcome === "win" ? ship(w, m.stray) : undefined;
  return { id: m.id, kills: m.id === "convoy" ? kills(w, m) : 0, saved: s ? { kind: s.kind, name: s.name, hull: s.hull / s.hullMax } : null };
}

// The battle's goal in one plain line, always on screen. It follows the takedown: their quarry's shields, then its
// drive, then its engines, then the kill. Read from the world each HUD tick, so it changes the moment the goal does.
import { phase, ship, spooling, type Phase, type Ship, type World } from "../sim/world.ts";

/** The Lumidian capital ship this battle is about: the one spooling its jump, or else the first with a drive and engines. */
const quarry = (w: World): Ship | undefined =>
  spooling(w) ?? w.ships.find((s) => !s.dead && s.side === "rim" && s.core && !s.core.jumped);

/** The hunt's beat (#6824), said first on the goal line: no new panel, the same one line. */
const PHASE_WORD: Record<Phase, string> = { deck: "Decks holding", wave: "Their wave", hold: "Hold the line", counter: "Our counter" };

/** The goal, after the hunt's beat when there is one ("Hold the line · Strip the Hearthfire's shields before they jump"). */
export function goalLine(w: World): string {
  const p = phase(w), goal = theGoal(w);
  return p ? `${PHASE_WORD[p]} · ${goal}` : goal;
}

function theGoal(w: World): string {
  const e = w.goal?.escort;
  if (e) return `Get the ${ship(w, e.ship)?.name ?? "convoy"} into the green ring`;
  // In the fog the Theater's goal is the board, not a ship you may not have seen yet.
  if (w.field?.points.length) return "Take the strongpoints, or find their fleet and break it";
  const q = quarry(w);
  if (q?.core) {
    const c = q.core, run = c.spool && c.drive > 0 ? " before they jump" : "";
    if (c.engine <= 0) return `The ${q.name} is dead in the water: break her or board her`;
    if (c.drive <= 0) return `Drive dead. Now kill the ${q.name}'s engines`;
    if (q.shield > 0) return `Strip the ${q.name}'s shields${run}`;
    return `Shields down. Kill the ${q.name}'s drive${run}`;
  }
  const bastion = w.ships.find((s) => !s.dead && s.side === "rim" && s.kind === "station");
  if (bastion) return `Break the ${bastion.name}, then burn the base on ${w.planet.name}`;
  return "Break every Lumidian ship";
}

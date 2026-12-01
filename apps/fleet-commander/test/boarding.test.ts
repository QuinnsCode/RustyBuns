// Boarding, as a player does it in the chase: an escort cruiser at the anchorage left dead in the water, the shuttles
// sent at her, the capture clock run out, and the prize sailing with you in the next system. With her fighters still
// up the shuttles never get there; and a carrier boarded with her surge in the air is a trap.
import { expect, setDefaultTimeout, test } from "bun:test";
import { PRIZE_HULL, finishPhase, jump, newChase } from "../src/chase/campaign.ts";
import { chaseBrains, commander, phaseWorld, report } from "../src/chase/phases.ts";
import { levelBrains, levelById, startLevel } from "../src/sim/levels.ts";
import { BOARD, alive, board, boardable, hitShip, step, type Ship, type World } from "../src/sim/world.ts";

setDefaultTimeout(30_000);

const run = (w: World, until: () => unknown, seconds = 120, brains = chaseBrains) => { for (let i = 0; i < seconds * 10 && !w.outcome && !until(); i++) step(w, brains); };
/** Engines shot through, shields down: a cruiser has no surge, so she is adrift at once. */
const cripple = (w: World, s: Ship) => { s.shield = 0; hitShip(w, s, s.core!.driveMax + s.core!.engineMax, s.x - 300, s.z); };

/** The anchorage of the first system, her escort cruiser adrift. `clear`: no Lumidian fighter is flying. */
function anchorage(clear: boolean) {
  const c = newChase(3);
  c.phase = 2;
  const w = phaseWorld(c), cruiser = w.ships.find((s) => s.side === "rim" && s.kind === "cruiser")!;
  cripple(w, cruiser);
  if (clear) for (const g of w.wings) if (g.side === "rim") { g.state = "docked"; g.craft = []; }
  for (const s of w.ships) if (s.side === "rim") s.reserve = 0;
  return { c, w, cruiser };
}

test("board an adrift cruiser: she is taken, and sails with you in the next system", () => {
  const { c, w, cruiser } = anchorage(true);
  expect(boardable(cruiser)).toBe(true);
  expect(board(w, cruiser.id)).toBe("");
  run(w, () => w.capture);
  expect(w.capture?.target).toBe(cruiser.id);
  run(w, () => w.taken.length, BOARD.clock + 2);
  expect([w.taken, cruiser.side]).toEqual([[cruiser.id], "navy"]);
  // Fight the anchorage out, and jump after them.
  while (!w.outcome) { commander(w); step(w, chaseBrains); }
  finishPhase(c, report(w, c.fleet));
  expect(c.log.some((l) => l.includes(`boarded the ${cruiser.name}`))).toBe(true);
  jump(c, 0);
  const next = phaseWorld(c), prize = next.ships.find((s) => s.side === "navy" && s.name === cruiser.name)!;
  expect([prize.kind, prize.core]).toEqual(["cruiser", null]);
  expect(prize.hull / prize.hullMax).toBeCloseTo(PRIZE_HULL);
  expect(next.wings.some((g) => g.home === prize.id)).toBe(false);
});

test("her fighters still up: the shuttles are shot down on the way in, and nothing is taken", () => {
  const { w, cruiser } = anchorage(false);
  expect(board(w, cruiser.id)).toBe("");
  run(w, () => w.boarders.every((b) => b.dead), 90);
  expect([w.boarders.map((b) => b.dead), w.boarders.some((b) => b.docked), w.taken]).toEqual([[true, true], false, []]);
  expect(cruiser.side).toBe("rim");
});

test("a carrier boarded with her surge still flying is a trap", () => {
  const w = startLevel(levelById("torpedo-run")!, 1), carrier = w.ships.find((s) => s.side === "rim" && s.kind === "carrier")!;
  carrier.shield = 0;
  hitShip(w, carrier, carrier.core!.driveMax + carrier.core!.engineMax, carrier.x - 500, carrier.z);
  run(w, () => boardable(carrier), 10, levelBrains(w));
  run(w, () => false, 1, levelBrains(w));
  expect(w.wings.some((g) => g.home === carrier.id && alive(g).length)).toBe(true);
  // Dock the marines straight onto her: her own flights come back for her.
  board(w, carrier.id);
  for (const b of w.boarders) { b.x = carrier.x; b.z = carrier.z; }
  run(w, () => w.taken.length || !w.capture && w.boarders.every((b) => b.dead), 20, levelBrains(w));
  expect([w.taken, w.capture, w.boarders.every((b) => b.dead)]).toEqual([[], null, true]);
});

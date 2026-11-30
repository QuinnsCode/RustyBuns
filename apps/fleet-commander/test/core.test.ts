// The Core as a player reaches it: a seeded chase with a scripted helm, system by system, to the Director's arrival.
// Whatever you answer, the Compact ends the Director; the ending card is the one the chase's record earned.
import { expect, setDefaultTimeout, test } from "bun:test";
import { CORE, jump, mark, newChase, phasesAt, finishPhase, type Chase, type Pass } from "../src/chase/campaign.ts";
import { COVER_AT, choose, endingCard } from "../src/chase/core.ts";
import { advance, chaseBrains, commander, phaseOf, phaseWorld, report } from "../src/chase/phases.ts";
import { wingsOf } from "../src/sim/plays.ts";
import { ship, step } from "../src/sim/world.ts";

setDefaultTimeout(60_000);

/** Play `seed` to the Core's last phase with the plain commander, jumping before the mark. */
function toDirector(seed: number): Chase {
  const c = newChase(seed);
  while (!c.outcome && !(c.system === CORE && phasesAt(c.system)[c.phase] === "director")) {
    if (c.between) jump(c, mark(c) * 0.7);
    else advance(c, commander);
  }
  return c;
}

/** Fight the Director's phase: the commander, answering `pass` the moment the Director asks; `hold` sends the
 *  Anchor to the star-side zone once the pass is under way. */
function director(c: Chase, pass: Pass, hold = false) {
  const w = phaseWorld(c), k = phaseOf(w)!.core!;
  const anchor = w.ships.find((s) => s.side === "navy" && s.kind === "frigate")!;
  while (!w.outcome) {
    if (k.arrived && !k.pass) choose(w, k, pass);
    commander(w);
    if (hold && k.pass) anchor.order = { k: "move", x: COVER_AT.x, z: COVER_AT.z };
    step(w, chaseBrains);
  }
  finishPhase(c, report(w, c.fleet));
  return { arrived: k.arrived, dead: !!k.lostAt && !ship(w, k.sovereign) };
}

test("the Director dies whatever you answer, and the ending card is the one the chase's record earned", () => {
  const runs: { seed: number; pass: Pass; hold?: boolean; title: string; slips: string[] }[] = [
    { seed: 1, pass: "refuse", title: "In command", slips: [] },
    { seed: 2, pass: "obey", title: "In command", slips: [] },
    { seed: 2, pass: "cover", hold: true, title: "In command", slips: [] },
    // Covered, and nothing went to the star side: that is the slip on the record, and the blame.
    { seed: 1, pass: "cover", title: "Blamed", slips: ["The Core: dropped the star-side zone"] },
  ];
  for (const r of runs) {
    const c = toDirector(r.seed);
    expect([r.seed, c.outcome, c.system]).toEqual([r.seed, null, CORE]);
    const d = director(c, r.pass, r.hold);
    expect([r, d]).toEqual([r, { arrived: true, dead: true }]);
    expect([r, c.outcome, c.ending]).toEqual([r, "won", { pass: r.pass, clean: !r.slips.length, slips: r.slips }]);
    const card = endingCard(c.ending!);
    expect([r, card.title, card.lines.filter(([m]) => m === "slip").map(([, t]) => t)]).toEqual([r, r.title, r.slips]);
  }
});

test("a slip anywhere on the way is on the card at the end", () => {
  const card = endingCard({ pass: "obey", clean: false, slips: ["Vael: their scouts got away", "Hollow: they jumped whole"] });
  expect(card.title).toBe("Blamed");
  expect(card.lines.map(([, t]) => t)).toContain("Vael: their scouts got away");
});

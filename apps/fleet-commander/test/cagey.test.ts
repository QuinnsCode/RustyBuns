// A cagey Lumidian captain probes and falls back in the quick battle, and only there (#6892, the owner's pick of
// 2026-12-02): in the Chase its waves keep each play's own step and never break off. The quick battle's times are
// pinned, so a sim that drifts between a Mac and CI's Linux runner fails here.
import { expect, setDefaultTimeout, test } from "bun:test";
import { newChase } from "../src/chase/campaign.ts";
import { chaseBrains, commander, phaseWorld } from "../src/chase/phases.ts";
import { autoCommander, brains } from "../src/sim/ai.ts";
import { battle } from "../src/sim/scenarios.ts";
import { step, type Brain, type World } from "../src/sim/world.ts";

setDefaultTimeout(60_000);

/** Fight `w` to the end; the pushes the rim's waves were sent on, and when one first broke off (-1: never). */
function watch(w: World, helm: (w: World) => void, minds: Brain[]) {
  const pushes = new Set<string>();
  let first = -1;
  for (let i = 0; i < 3000 && !w.outcome; i++) {
    helm(w);
    step(w, minds);
    for (const g of w.wings) if (g.side === "rim" && g.breaks) { pushes.add(g.push); if (first < 0 && g.brokeAt > 0) first = g.brokeAt; }
  }
  return { pushes: [...pushes], first, outcome: w.outcome, t: w.t };
}

test("a quick battle's cagey captain probes and falls back, the same battle on every machine", () => {
  const quick = watch(battle({ seed: 2, kind: "assault", strength: 2, temper: "cagey" }), autoCommander, brains);
  expect(quick.pushes).toEqual(["probe"]);
  // Pinned on the deterministic sim: the first wave breaks off at 31.3 s, and by the book wins at 292.7 s (249.5 s
  // before the Liberation called its own tenders, #7706: it calls two, the first at 80 s).
  expect(quick.first).toBeCloseTo(31.3, 6);
  expect(quick.outcome).toBe("win");
  expect(quick.t).toBeCloseTo(292.7, 6);
});

test("a cagey captain in the Chase never breaks off a wave", () => {
  const w = phaseWorld(newChase(1));
  expect(w.rimTemper).toBe("cagey");
  const chase = watch(w, commander, chaseBrains);
  expect(chase.pushes).toEqual([]);
  expect(chase.first).toBe(-1);
});

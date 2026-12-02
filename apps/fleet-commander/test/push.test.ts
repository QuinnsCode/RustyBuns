// How hard (#6866): every order carries one of three steps, and it decides how long a wing presses, when it breaks
// off and what it is willing to lose. The same attack on the same seed: on a probe the fighters fall back early with
// few craft lost; all in they never break off, and pay for it.
import { expect, test } from "bun:test";
import { brains } from "../src/sim/ai.ts";
import { runRoute, wingsOf } from "../src/sim/plays.ts";
import { battle } from "../src/sim/scenarios.ts";
import { PUSH, flagship, step, type Push } from "../src/sim/world.ts";

/** Your fighter wings at their carrier, as a drag onto it sends them, for a minute. */
function attack(push: Push) {
  const w = battle({ seed: 2, kind: "assault", strength: 2, temper: "cagey" });
  for (let i = 0; i < 80; i++) step(w, brains);
  const carrier = w.ships.find((s) => s.side === "rim" && s.kind === "carrier" && !s.dead)!;
  const ws = wingsOf(w, flagship(w)!.id).filter((g) => g.role === "interceptor" || g.role === "escort");
  runRoute(w, ws, [], { k: "attack", target: carrier.id, targetIs: "ship" }, 0, push);
  const before = w.stats.navyCraftLost;
  let broke = Infinity, from = 0;
  for (let i = 0; i < 600 && !w.outcome; i++) {
    step(w, brains);
    for (const g of ws) if (g.brokeAt > 8 && g.brokeAt < broke) { broke = g.brokeAt; from = g.pressFrom; }
  }
  return { broke, from, lost: w.stats.navyCraftLost - before, pushes: ws.map((g) => g.push) };
}

test("the same attack on a probe breaks off earlier and loses fewer craft than all in", () => {
  const probe = attack("probe"), all = attack("allin");
  expect(new Set(probe.pushes)).toEqual(new Set(["probe"]));
  // A probe falls back within its time of first contact (however long the trip there was); all in never does.
  expect(probe.from).toBeGreaterThan(0);
  expect(probe.broke - probe.from).toBeLessThanOrEqual(PUSH.probe.len + 0.2);
  expect(all.broke).toBe(Infinity);
  expect(probe.lost).toBeLessThan(all.lost);
});

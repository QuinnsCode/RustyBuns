// Two friends on the Pine Barrens trail (#7219): both start at its first section, a deer grazing 30 m off. A walks up to
// it and it bolts; on B's page, still watching from where they started, the same deer runs too.
import { expect, setDefaultTimeout, test } from "bun:test";
import { chromePath } from "../../../scripts/chrome.ts";
import { BOLT_R, lifeOf } from "../src/world/trail-life.ts";
import { noise, stride, together, until } from "./together-kit.ts";

setDefaultTimeout(300_000); // two pages open the world together in headless Chrome

test.skipIf(!chromePath())("a deer one friend scares off the trail runs on the other friend's page too", () => together(async ({ open }) => {
  const a = await open("hodag");
  const start = await a.eval<{ x: number; z: number }>(`(mythicMasters.world.peace(true), mythicMasters.world.state())`);
  // The deer nearest where the journey starts, and B landing beside A.
  const deer = lifeOf(1).filter((s) => s.kind === "deer").sort((p, q) => Math.hypot(p.x - start.x, p.z - start.z) - Math.hypot(q.x - start.x, q.z - start.z))[0]!;
  const b = await open("squonk");
  await until(() => b.eval<{ x: number; z: number }>(`(mythicMasters.world.peace(true), mythicMasters.world.state())`), (s) => Math.hypot(s.x - start.x, s.z - start.z) < 10);
  await until(() => b.eval<string>(`mythicMasters.world.online().status`), (s) => s === "in");
  const mode = (t: typeof a) => t.eval<string>(`(mythicMasters.world.state().trailLife.near.find((n) => n.id === ${JSON.stringify(deer.id)}) ?? { mode: "away" }).mode`);
  const bAt = await b.eval<{ x: number; z: number }>(`mythicMasters.world.state()`);
  expect(Math.hypot(bAt.x - deer.x, bAt.z - deer.z)).toBeGreaterThan(BOLT_R); // too far off to scare it from B's page
  expect(["idle", "watch"]).toContain(await mode(b));

  // A walks right up to it (at a pace the room believes): it bolts on A's page, then on B's.
  await stride(a, deer.x, deer.z, BOLT_R / 2);
  await until(() => mode(a), (m) => m === "flee" || m === "gone");
  await until(() => mode(b), (m) => m === "flee" || m === "gone");
  expect(noise(a, b)).toEqual([]);
}));


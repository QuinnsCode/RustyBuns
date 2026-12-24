// The road south through the running app (#8241): with the Ozarks' mythic still standing the Valley of Mexico is shut. Beat
// it in its lair, walk over the border on foot with no swimmer in the line-up, and clear the valley's first section.
import { expect, setDefaultTimeout, test } from "bun:test";
import { chromePath, launchChrome, load, openTab, startVite, waitFor } from "./chrome-kit.ts";
import { TRAILS, WORLD, type Pt } from "../src/world/trail.ts";
import { arenaOf, dry, ownerAt } from "../src/world/world.ts";
import { REGIONS } from "../src/regions.ts";

setDefaultTimeout(180_000); // slow: vite serves the game cold, then the world builds in headless Chrome and two fights play out

/** The border nearest the Ozarks' lair: `from` the last few steps in region 8, `to` well inside region 9, dry all the way. */
function border(): { from: Pt; to: Pt } {
  const lair = arenaOf(REGIONS[7]!), ok = (x: number, z: number, n: number) => ownerAt(x, z) === n && dry(WORLD, x, z, 0.5);
  let best: { from: Pt; to: Pt } | undefined, near = Infinity;
  for (let x = lair.x - 5000; x < lair.x + 5000; x += 100) for (let z = lair.z - 5000; z < lair.z + 5000; z += 100) {
    const d = Math.hypot(x - lair.x, z - lair.z);
    if (d >= near || !ok(x, z, 8)) continue;
    for (const [dx, dz] of [[20, 0], [-20, 0], [0, 20], [0, -20]] as const) if ([1, 2, 3, 4, 5].every((k) => ok(x + dx * k, z + dz * k, 8) || ok(x + dx * k, z + dz * k, 9)) && ok(x + dx * 5, z + dz * 5, 9)) { best = { from: { x, z }, to: { x: x + dx * 5, z: z + dz * 5 } }; near = d; }
  }
  if (!best) throw new Error("no dry border between the Ozarks and the Valley of Mexico");
  // up to the last step on the Ozarks' side, and three back
  const { from, to } = best, step = (i: number) => ({ x: from.x + ((to.x - from.x) * i) / 100, z: from.z + ((to.z - from.z) * i) / 100 });
  let last = 0;
  while (ownerAt(step(last + 1).x, step(last + 1).z) === 8) last++;
  return { from: step(Math.max(0, last - 3)), to };
}

test.skipIf(!chromePath())("beat the Ozarks' mythic, walk into the Valley of Mexico and clear its first section", async () => {
  const { from, to } = border(), stone = TRAILS.get(9)!.stones[0]!;
  const [chrome, vite] = await Promise.all([launchChrome(), startVite(new URL("..", import.meta.url).pathname)]);
  try {
    const tab = await openTab(chrome.cdp, { w: 1280, h: 720 }, false, true);
    await load(chrome.cdp, tab, new URL("/?world=1&a=hodag&draw=0&quality=low", vite.url).href, 3000);
    await waitFor(tab, "the world", "!!mythicMasters.world.state()", 60_000);
    expect(await tab.eval<boolean>(`mythicMasters.journey.begin(["hodag", "squonk", "agropelter"])`)).toBe(true);
    // Grown for the end of the road, and at the Ozarks' last stone.
    await tab.eval("mythicMasters.director.skip(); mythicMasters.world.peace(true); for (const m of mythicMasters.journey.state().party) m.level = 90;");
    expect(await tab.eval<boolean>("mythicMasters.journey.goTo(8, 11)")).toBe(true);
    const stand = (p: Pt) => tab.eval<boolean>(`mythicMasters.world.teleport(${p.x}, ${p.z})`);
    expect(await stand(to)).toBe(false);

    const quiet = "mythicMasters.director.skip(), mythicMasters.book.close()";
    /** Starts the fight and wins it: the foe is thrown off the ring, once. Trading blows from here was a dice roll (#8339): on a
     *  slow page the hodag was knocked out of the ring first, and "back" on a lost fight's note sends in the next creature. */
    const win = async (kind: string, k: number, foe: string) => {
      expect(await tab.eval<string>(`mythicMasters.journey.fight("${kind}", ${k})?.foe.id`)).toBe(foe);
      await tab.eval("mythicMasters.fall(1)");
      await waitFor(tab, `the ${foe} beaten`, `(${quiet}, !document.querySelector("#result").hidden)`, 90_000, "mythicMasters.state()?.fighters?.map((f) => f.hp)");
      expect(await tab.eval<number>("mythicMasters.state().winner")).toBe(0);
      await tab.eval(`document.querySelector("#result #back").click()`);
      await waitFor(tab, "back in the world", `(${quiet}, document.querySelector("#result").hidden)`, 30_000);
    };
    await win("mythic", 11, "ozark-howler");

    // Over the border on foot: no swimmer, no flier.
    expect(await stand(from)).toBe(true);
    await tab.eval(`mythicMasters.world.face(${to.x}, ${to.z})`);
    await waitFor(tab, "the Valley of Mexico underfoot", `(${quiet}, dispatchEvent(new KeyboardEvent("keydown", { code: "KeyW", key: "w" })), mythicMasters.world.state().region === 9)`, 60_000, "mythicMasters.world.state()");
    await tab.eval(`dispatchEvent(new KeyboardEvent("keyup", { code: "KeyW", key: "w" }))`);

    // Its first keeper, on its stone: the section clears and its page is written.
    expect(await stand({ x: stone.x + 8, z: stone.z })).toBe(true);
    await win("keeper", 0, "hoop-snake");
    expect(await tab.eval<string[]>("mythicMasters.journey.state().pages")).toContain("9:0");
  } finally {
    chrome.stop(); vite.stop();
  }
});

// A region's mythic at its lair fights as a giant (#7206), through the running app: walk into the Pine Barrens' lair
// fight and the Jersey Devil is drawn several times your size, then its cosmic move goes off and lights the sky.
// A keeper in the same region stays its own size. The page plays with `?draw=0` (isle-lair.test.ts says why).
import { expect, setDefaultTimeout, test } from "bun:test";
import { chromePath, launchChrome, load, openTab, startVite, waitFor } from "../../../scripts/chrome.ts";

setDefaultTimeout(180_000); // vite serves the game cold, then a fight plays in headless Chrome

type Giant = { scale: number | null; tall: (number | null)[]; sky: { giant: boolean; fired: number; last: string | null } } | null;

test.skipIf(!chromePath())("the lair's mythic towers over your fighter and its cosmic move fires", async () => {
  const [chrome, vite] = await Promise.all([launchChrome(), startVite(new URL("..", import.meta.url).pathname)]);
  try {
    const tab = await openTab(chrome.cdp, { w: 1280, h: 720 }, false, true);
    /** Asks `get` until `ok`, cutting any intro in between. */
    const until = async <T>(what: string, get: string, ok: (v: T) => boolean, ms = 60_000) => {
      const end = Date.now() + ms;
      for (let v = await tab.eval<T>(get); ; v = await tab.eval<T>(get)) {
        if (ok(v)) return v;
        if (Date.now() > end) throw new Error(`never saw ${what}: ${JSON.stringify(v)}`);
        await tab.eval("mythicMasters.director.cut()");
        await Bun.sleep(100);
      }
    };
    await load(chrome.cdp, tab, new URL("/?world=1&a=hodag&draw=0&quality=low", vite.url).href, 3000);
    await waitFor(tab, "the world", "!!mythicMasters.world.state()", 60_000);

    // A keeper is no giant: same size as ever, and no cosmic sky.
    expect(await tab.eval<string>("mythicMasters.journey.fight('keeper', 0)?.kind")).toBe("keeper");
    expect(await tab.eval<Giant>("mythicMasters.giant()")).toMatchObject({ scale: null, sky: { giant: false } });

    // The lair's mythic: both bodies drawn, the devil far the taller.
    expect(await tab.eval<string>("mythicMasters.journey.fight('mythic')?.foe.id")).toBe("jersey-devil");
    const big = await until<Giant>("both fighters drawn", "mythicMasters.giant()", (g) => !!g && g.tall.every((t) => t !== null));
    expect(big!.scale).toBeGreaterThan(1);
    expect(big!.tall[1]!).toBeGreaterThan(big!.tall[0]! * 3);

    // Its energy topped up, its bot reaches for the ultimate: a cosmic move goes off, by its cosmic name.
    const fired = await until<Giant>("a cosmic move", "mythicMasters.giant(true)", (g) => (g?.sky.fired ?? 0) > 0);
    expect(["Aurora Shriek", "Starfall"]).toContain(fired!.sky.last ?? "");
  } finally {
    chrome.stop(); vite.stop();
  }
});

// A bind through the running app (#5386, #5973 rounds 6 and 7): in a wild fight the Book's scrap under the bind box
// (`word`) says the odds in its own words, and they are the fight's own: the chance the bind box rolls against, at
// full, half and low health. Before the foe is worn under the line it already warns that a knockout can't be bound,
// and a press made too early gives way to the call to bind once the foe is worn down.
import { expect, setDefaultTimeout, test } from "bun:test";
import { chromePath, launchChrome, load, openTab, startVite, waitFor } from "../../../scripts/chrome.ts";
import { inTen } from "../src/ink.ts";
import { bindBelow, bindChance } from "../src/journey.ts";

setDefaultTimeout(180_000); // vite serves the game cold, then plays a wild fight in headless Chrome

type Prompt = { chance: number; ink: number; key: string; note: string; word: string } | null;

test.skipIf(!chromePath())("the Book names the fight's own bind odds at full, half and low health, and warns of a knockout before the line", async () => {
  const [chrome, vite] = await Promise.all([launchChrome(), startVite(new URL("..", import.meta.url).pathname)]);
  try {
    const tab = await openTab(chrome.cdp, { w: 1280, h: 720 }, false, true);
    await load(chrome.cdp, tab, new URL("/?world=1&a=hodag&draw=0&quality=low", vite.url).href, 3000);
    await waitFor(tab, "the world", "!!mythicMasters.world.state()", 60_000);
    expect(await tab.eval<boolean>(`mythicMasters.journey.begin(["hodag", "squonk", "agropelter"])`)).toBe(true);
    expect(await tab.eval<string>(`mythicMasters.journey.fight("wild")?.kind`)).toBe("wild");
    await waitFor(tab, "the wild fight", "!!mythicMasters.state() && !mythicMasters.state().over", 60_000, "mythicMasters.state()");
    const at = (frac: number) => tab.eval<Prompt>(`mythicMasters.journey.wear(1, 0); mythicMasters.journey.wear(${frac}); mythicMasters.journey.prompt()`);
    const atLine = inTen(bindChance(bindBelow(false), false));

    // Full health, not yet pressed: the line, its odds there, and the knockout warning, all before the line.
    const full = await at(1);
    expect(full?.chance).toBe(0);
    expect(full?.word).toContain(`${Math.round(bindBelow(false) * 100)}%`);
    expect(full?.word).toContain(atLine);
    expect(full?.word).toContain("knock it out");

    // Pressed too early: the Book says why it can't hold and what the odds become under the line.
    await tab.eval("mythicMasters.journey.bind()");
    const early = await tab.eval<Prompt>("mythicMasters.journey.prompt()");
    expect(early?.word).toContain("never holds");
    expect(early?.word).toContain(atLine);

    // Half and low: the odds it names are the bind box's chance, which is the fight's own.
    for (const frac of [0.4, 0.15]) {
      const p = await at(frac);
      expect(p?.chance).toBeCloseTo(bindChance(frac, false), 2);
      expect(p?.word).toContain(`holds ${inTen(p?.chance ?? -1)}`);
      expect(p?.word).toContain("knocked out");
    }
  } finally {
    chrome.stop(); vite.stop();
  }
});

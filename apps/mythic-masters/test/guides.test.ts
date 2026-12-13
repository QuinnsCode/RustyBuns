import { expect, setDefaultTimeout, test } from "bun:test";
import { chromePath, launchChrome, load, openTab, startVite, waitFor } from "../../../scripts/chrome.ts";
import { loadJourney, newJourney } from "../src/journey.ts";
import { due, GuideBook, GUIDES, mark, type Cue } from "../src/guides.ts";

setDefaultTimeout(180_000); // slow: vite serves the game cold, then the world builds in headless Chrome

test("a new game sees travel step 1 on the trail, combat step 1 at the first fight, and a reload repeats neither", () => {
  const j = newJourney(["hodag", "squonk", "jackalope"], 1000)!;
  const cues = new Set<Cue>(["world"]);

  // the world opens: walk and run, the travel track's first step; nothing for a fight yet
  const walk = due(j, cues, "world")!;
  expect(walk).toMatchObject({ key: "travel.walk", n: 1, of: GUIDES.tracks[0]!.steps.length });
  expect(due(j, cues, "fight")).toBeNull();
  mark(j, walk.key);
  expect(due(j, cues, "world")).toBeNull(); // shown once: the trail is quiet until the next thing happens

  // the first fight: move and face, the combat track's first step
  cues.add("fight");
  const face = due(j, cues, "fight")!;
  expect(face).toMatchObject({ key: "combat.face", n: 1 });
  mark(j, face.key);

  // saved and loaded back: the same cues again (a new session raises them again) show nothing already seen
  const back = loadJourney(JSON.stringify(j))!;
  expect(back.guides).toEqual(["travel.walk", "combat.face"]);
  expect(due(back, cues, "world")).toBeNull();
  expect(due(back, cues, "fight")).toBeNull();
  // the next thing on the trail still teaches, unless the guides are off
  cues.add("strode");
  expect(due(back, cues, "world")?.key).toBe("travel.map");
  expect(due(back, cues, "world", false)).toBeNull();
});

test("a guides file of the wrong shape fails at load", () => {
  expect(() => GuideBook({ tracks: [{ id: "travel", title: "Travel", steps: [{ id: "x", cue: "teleport", where: "world", title: "x", say: "x" }] }] })).toThrow();
});

// On a phone the key caps hide (#7585), so Show me rings the touch controls the step means: on the trail's first card,
// the move stick (set down where a thumb goes) and Run.
test.skipIf(!chromePath())("on a phone, the first card's Show me rings the move stick and the Run button", async () => {
  const [chrome, vite] = await Promise.all([launchChrome(), startVite(new URL("..", import.meta.url).pathname)]);
  try {
    const tab = await openTab(chrome.cdp, { w: 390, h: 844 }, true, true);
    await load(chrome.cdp, tab, new URL("/?world=1&a=hodag&draw=0&quality=low", vite.url).href, 3000);
    await waitFor(tab, "the world", "!!mythicMasters.world.state()", 60_000);
    expect(await tab.eval<boolean>(`mythicMasters.journey.begin(["hodag", "squonk", "agropelter"])`)).toBe(true);
    await tab.eval("mythicMasters.director.skip(); mythicMasters.world.peace(true)");
    await waitFor(tab, "the walk card", `(mythicMasters.director.skip(), mythicMasters.guides().up === "travel.walk")`, 30_000, "mythicMasters.guides()");
    const rung = await tab.eval<{ rings: string[]; stick: boolean }>(`(() => {
      document.querySelector(".mm-guide [data-g=show]").click();
      return { rings: [...document.querySelectorAll(".guide-ring")].map((e) => e.id || e.dataset.id), stick: document.querySelector("#stick").classList.contains("on") };
    })()`);
    expect(rung.rings.sort()).toEqual(["dash", "stick"]);
    expect(rung.stick).toBe(true);
  } finally {
    chrome.stop(); vite.stop();
  }
});

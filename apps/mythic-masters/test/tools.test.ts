// The tools of the road (#8425), in the running game: the end of the Portage hands you the canoe and Wren's First Lamp the
// lamp; you paddle deep water, read the marks after dark, and a reload keeps both.
import { expect, setDefaultTimeout, test } from "bun:test";
import { chromePath, launchChrome, load, openTab, startVite, waitFor } from "./chrome-kit.ts";
import { clearSection, loadJourney, newJourney, SAVE_KEY } from "../src/journey.ts";
import { eveningOf, spotAt } from "../src/world/evenings.ts";
import { handed } from "../src/world/tools.ts";

setDefaultTimeout(180_000); // slow: vite serves the game cold, then the world builds in headless Chrome
const portage = eveningOf("portage")!, spots = portage.steps.flatMap((s) => s.spots), last = spots.at(-1)!;
/** The slow river past the landing. */
const RIVER = { x: 17_450, z: 4_640 };

test("an old save is handed what it has already earned, once; an unknown tool in a save is dropped", () => {
  const j = newJourney(["hodag", "squonk", "agropelter"])!;
  expect(handed(j)).toBeUndefined();
  j.evenings = { portage: spots.map((s) => s.id) };
  expect([handed(j)?.id, handed(j)]).toEqual(["canoe", undefined]);
  expect(loadJourney(JSON.stringify({ ...j, tools: ["canoe", "jetpack"] }))?.tools).toEqual(["canoe"]);
});

test.skipIf(!chromePath())("finish the Portage, paddle a river, follow the marks at night, reload: both tools are still yours", async () => {
  const [chrome, vite] = await Promise.all([launchChrome(), startVite(new URL("..", import.meta.url).pathname)]);
  try {
    const tab = await openTab(chrome.cdp, { w: 1280, h: 720 }, false, true), url = new URL("/?world=1&a=hodag&draw=0&quality=low", vite.url).href;
    const up = async () => { await load(chrome.cdp, tab, url, 3000); await waitFor(tab, "the world", "!!mythicMasters.world.state()", 60_000); await tab.eval("mythicMasters.director.skip(); mythicMasters.world.peace(true); mythicMasters.world.setHour(11)"); };
    const state = "(mythicMasters.director.skip(), mythicMasters.world.state())", tools = `${state}.tools`;
    // a journey one page short of the Portage's end, with Wren's First Lamp behind it, saved before the game runs
    const j = newJourney(["hodag", "squonk", "agropelter"])!;
    for (let k = 0; k < portage.k; k++) clearSection(j, portage.n, k);
    j.evenings = { portage: spots.slice(0, -1).map((s) => s.id) }; j.factions = { met: [], flags: [], done: ["lamplighters.1"], by: {}, marks: [] };
    await load(chrome.cdp, tab, new URL("/src/world/day.ts", vite.url).href, 100);
    await tab.eval(`localStorage.setItem(${JSON.stringify(SAVE_KEY)}, ${JSON.stringify(JSON.stringify(j))}); localStorage.setItem("mythic-masters.world.beaten", "[1,2]")`);
    await up();
    const at = spotAt(portage, last)!;
    await tab.eval(`mythicMasters.world.teleport(${at.x}, ${at.z})`);
    await waitFor(tab, "the landing", `(mythicMasters.director.skip(), document.querySelector("#factionTalk").innerText.includes("You put the canoe down"))`, 30_000);
    await tab.eval(`document.querySelector("#factionTalk [data-go]").click()`);
    await waitFor(tab, "both handed over", `${tools}.has.length === 2`, 60_000, `JSON.stringify(${tools})`);

    await tab.eval(`mythicMasters.world.teleport(${RIVER.x}, ${RIVER.z}); mythicMasters.hold(["KeyW"])`);
    await waitFor(tab, "paddling", `${state}.gait === "paddle" && ${tools}.afloat`, 30_000, `JSON.stringify([${state}.gait, ${state}.depth, ${tools}])`);
    await tab.eval(`mythicMasters.hold(null); mythicMasters.world.teleport(${at.x}, ${at.z}); mythicMasters.world.setHour(23)`);
    await waitFor(tab, "the marks by lamplight, out of the boat", `((t) => t.lit && t.marks > 2 && !t.afloat)(${tools})`, 30_000, `JSON.stringify(${tools})`);

    await up();
    expect(String(await tab.eval(`${tools}.has.toSorted().join()`))).toBe("canoe,lamp");
  } finally { chrome.stop(); vite.stop(); }
});

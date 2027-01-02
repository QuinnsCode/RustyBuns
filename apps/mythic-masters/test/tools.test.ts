// The tools of the road (#8425), in the running game: the end of the Portage hands you the canoe and Wren's First Lamp the
// lamp; you paddle deep water, read the marks after dark, hear a sighting on Sparrow's radio and walk to it, and a reload keeps all three.
import { expect, setDefaultTimeout, test } from "bun:test";
import { chromePath, launchChrome, load, openTab, startVite, waitFor } from "./chrome-kit.ts";
import { num, obj, str } from "@rustybuns/util/guard";
import { clearSection, loadJourney, newJourney, SAVE_KEY } from "../src/journey.ts";
import { eveningOf, spotAt } from "../src/world/evenings.ts";
import { handed, HEARD, radio, type Ears, type Sighting } from "../src/world/tools.ts";

setDefaultTimeout(180_000); // slow: vite serves the game cold, then the world builds in headless Chrome
const portage = eveningOf("portage")!, spots = portage.steps.flatMap((s) => s.spots), last = spots.at(-1)!;
const PIN = obj({ den: str(60), x: num(-1e6, 1e6), z: num(-1e6, 1e6) });
/** The slow river past the landing. */
const RIVER = { x: 17_450, z: 4_640 };

test("an old save is handed what it has already earned, once; an unknown tool in a save is dropped", () => {
  const j = newJourney(["hodag", "squonk", "agropelter"])!;
  expect(handed(j)).toBeUndefined();
  j.evenings = { portage: spots.map((s) => s.id) };
  expect([handed(j)?.id, handed(j)]).toEqual(["canoe", undefined]);
  expect(loadJourney(JSON.stringify({ ...j, tools: ["canoe", "jetpack"] }))?.tools).toEqual(["canoe"]);
});

test("the radio crackles before it speaks, never of a creature you hold, only hisses near Green Bank, and a pin goes once you are there", () => {
  const r = radio(() => 0), out: Sighting[] = [{ den: "a", id: "hodag", x: 300, z: 0 }, { den: "b", id: "squonk", x: 0, z: 200 }];
  const ears: Ears = { x: 0, z: 0, region: 1, dark: false, free: true, owns: (id) => id === "hodag", near: () => out };
  /** Runs `secs` of it, a tenth at a time: what it said, and how often it had crackled by then. */
  const run = (secs: number, e: Partial<Ears> = {}) => { const said: [string, number][] = []; for (let t = 0; t < secs; t += 0.1) { const s = r.step(0.1, { ...ears, ...e }); if (s) said.push([s.id, r.air.crackles]); } return said; };
  expect(run(90, { free: false })).toEqual([]);
  expect(run(90, { region: 2 })).toEqual([]);
  expect([r.air.hisses > 0, r.air.crackles, r.pins().length]).toEqual([true, 0, 0]);
  expect(run(70)).toEqual([["squonk", 1]]);
  expect(run(1, { z: 200 - HEARD.there + 1 })).toEqual([]);
  expect(r.pins()).toEqual([]);
});

test.skipIf(!chromePath())("finish the Portage, paddle a river, follow the marks at night, walk to what the radio heard, reload: all three tools are still yours", async () => {
  const [chrome, vite] = await Promise.all([launchChrome(), startVite(new URL("..", import.meta.url).pathname)]);
  try {
    const tab = await openTab(chrome.cdp, { w: 1280, h: 720 }, false, true), url = new URL("/?world=1&a=hodag&draw=0&quality=low", vite.url).href;
    const up = async () => { await load(chrome.cdp, tab, url, 3000); await waitFor(tab, "the world", "!!mythicMasters.world.state()", 60_000); await tab.eval("mythicMasters.director.skip(); mythicMasters.world.peace(true); mythicMasters.world.setHour(11)"); };
    const state = "(mythicMasters.director.skip(), mythicMasters.world.state())", tools = `${state}.tools`;
    // a journey one page short of the Portage's end, with Wren's First Lamp behind it, saved before the game runs
    const j = newJourney(["hodag", "squonk", "agropelter"])!;
    for (let k = 0; k < portage.k; k++) clearSection(j, portage.n, k);
    j.evenings = { portage: spots.slice(0, -1).map((s) => s.id) }; j.factions = { met: [], flags: [], done: ["lamplighters.1", "lamplighters.2"], by: {}, marks: [] };
    await load(chrome.cdp, tab, new URL("/src/world/day.ts", vite.url).href, 100);
    await tab.eval(`localStorage.setItem(${JSON.stringify(SAVE_KEY)}, ${JSON.stringify(JSON.stringify(j))}); localStorage.setItem("mythic-masters.world.beaten", "[1,2]")`);
    await up();
    const at = spotAt(portage, last)!;
    await tab.eval(`mythicMasters.world.teleport(${at.x}, ${at.z})`);
    await waitFor(tab, "the landing", `(mythicMasters.director.skip(), document.querySelector("#factionTalk").innerText.includes("You put the canoe down"))`, 30_000);
    await tab.eval(`document.querySelector("#factionTalk [data-go]").click()`);
    await waitFor(tab, "all three handed over", `${tools}.has.length === 3`, 60_000, `JSON.stringify(${tools})`);

    await tab.eval(`mythicMasters.world.teleport(${RIVER.x}, ${RIVER.z}); mythicMasters.hold(["KeyW"])`);
    await waitFor(tab, "paddling", `${state}.gait === "paddle" && ${tools}.afloat`, 30_000, `JSON.stringify([${state}.gait, ${state}.depth, ${tools}])`);
    await tab.eval(`mythicMasters.hold(null); mythicMasters.world.teleport(${at.x}, ${at.z}); mythicMasters.world.setHour(23)`);
    await waitFor(tab, "the marks by lamplight, out of the boat", `((t) => t.lit && t.marks > 2 && !t.afloat)(${tools})`, 30_000, `JSON.stringify(${tools})`);

    await tab.eval("mythicMasters.world.setHour(11)");
    const heard = `${tools}.heard`;
    await waitFor(tab, "a sighting, on the map and in a bubble", `${heard}.length > 0 && /metres/.test(document.querySelector(".toast.bubble.them")?.textContent ?? "")`, 90_000, `JSON.stringify(${tools})`);
    const pin = PIN(JSON.parse(String(await tab.eval(`JSON.stringify(${heard}[0])`))));
    await tab.eval(`mythicMasters.world.teleport(${pin.x}, ${pin.z})`);
    await waitFor(tab, "the pin gone once you are there", `!${heard}.some((s) => s.den === ${JSON.stringify(pin.den)})`, 30_000, `JSON.stringify(${tools})`);

    await up();
    expect(String(await tab.eval(`${tools}.has.toSorted().join()`))).toBe("canoe,lamp,radio");
  } finally { chrome.stop(); vite.stop(); }
});

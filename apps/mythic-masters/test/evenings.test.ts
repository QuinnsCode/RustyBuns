// The evenings (#8425): stories you play beside the trail. The journey carries a canoe up the portage in the running game;
// the rest checks that all of them can be found, played and finished, and that a half-played one survives a reload.
import { expect, setDefaultTimeout, test } from "bun:test";
import * as THREE from "three";
import { chromePath, launchChrome, load, openTab, startVite, waitFor } from "./chrome-kit.ts";
import { eveningDesk } from "../src/evening-desk.ts";
import { besidePage, turnTo } from "../src/framing.ts";
import { clearSection, loadJourney, newJourney } from "../src/journey.ts";
import { HUNTS } from "../src/world/hunts.ts";
import { TALK_R } from "../src/world/posts.ts";
import { bandAt } from "../src/world/trail.ts";
import { come, EVENINGS, eveningGoal, eveningOf, foughtAt, over, readEvenings, ready, reply, spotAt, standing, stepOf } from "../src/world/evenings.ts";

setDefaultTimeout(180_000); // slow: vite serves the game cold, then the world builds in headless Chrome
/** A journey that has reached story e, with what it needs behind it. */
function reached(id: string) {
  const e = eveningOf(id)!, j = newJourney(["hodag", "squonk", "agropelter"])!;
  for (let k = 0; k < e.k; k++) clearSection(j, e.n, k);
  return { e, j };
}

test("every evening can be found, played to its end, and leaves something standing", () => {
  for (const { id } of EVENINGS) {
    const { e, j } = reached(id);
    if (e.needs) { expect([id, ready(j, e)]).toEqual([id, false]); j.factions = { met: [], flags: [], done: [e.needs], by: {}, marks: [] }; for (const h of HUNTS.values()) j.hunts = { ...j.hunts, [h.id]: 4 }; }
    for (const step of e.steps) for (const s of step.spots) {
      const at = spotAt(e, s);
      expect([id, s.id, !!at]).toEqual([id, s.id, true]);
      expect([id, s.id, bandAt(at!.x, at!.z) <= e.k + 1]).toEqual([id, s.id, true]); // on ground its section opens, not behind the next curtain
      for (const o of step.spots) if (o !== s) expect(Math.hypot(at!.x - spotAt(e, o)!.x, at!.z - spotAt(e, o)!.z)).toBeGreaterThan(TALK_R * 2);
      const got = come(j, e, s, true);
      if (got.how === "ask") expect(reply(j, e, s, s.replies!.find((r) => !r.wrong)!.id)?.right).toBe(true);
      else if (got.how === "fight") { foughtAt(j, `${id}/${s.id}`, false); expect(over(j, e)).toBe(false); foughtAt(j, `${id}/${s.id}`, true); }
    }
    expect([id, over(j, e), loadJourney(JSON.stringify(j))?.evenings]).toEqual([id, true, j.evenings!]);
    expect(e.things.filter((t) => !t.to && t.from).length).toBeGreaterThan(0);
  }
});

test("the sluice gates: by day they open, the wrong one shuts them all, and the objective follows you", () => {
  const { e, j } = reached("flood-the-bog"), [job] = e.steps[0]!.spots, [top, mid, low] = e.steps[1]!.spots;
  reply(j, e, job!, "ok");
  expect(come(j, e, top!, false).how).toBe("done");
  expect(come(j, e, low!, false).how).toBe("wrong");
  expect(j.evenings![e.id]).toEqual(["job"]);
  for (const s of [top!, mid!]) come(j, e, s, false);
  expect(standing(j, 1).some((t) => t.id === "flood-the-bog/bog-red")).toBe(false);
  const at = spotAt(e, low!)!;
  expect(eveningGoal(j, { ...at, region: 1 })?.line).toContain("(2 of 3)");
  expect(eveningGoal(j, { x: at.x + 2000, z: at.z, region: 1 })).toBeNull();
  come(j, e, low!, false);
  expect(standing(j, 1).some((t) => t.id === "flood-the-bog/bog-red")).toBe(true);
});

test("the night watch waits for dark, and a wrong light is asked again", () => {
  const { e, j } = reached("fire-tower-watch"), [cab] = e.steps[1]!.spots, [first] = e.steps[2]!.spots;
  reply(j, e, e.steps[0]!.spots[0]!, "yes");
  expect(come(j, e, cab!, false).how).toBe("early");
  expect(come(j, e, cab!, true).how).toBe("done");
  expect(reply(j, e, first!, "red")?.right).toBe(false);
  expect(stepOf(j, e)).toBe(2);
  expect(reply(j, e, first!, "gold")?.right).toBe(true);
});

/** Walks up to spot `id` of a story with everything before it done: where the camera is told to turn, and how much it is to hold. */
function turned(id: string) {
  const [story, spot] = id.split("/"), { e, j } = reached(story!), spots = e.steps.flatMap((s) => s.spots), i = spots.findIndex((s) => s.id === spot), at = spotAt(e, spots[i]!)!;
  j.evenings = { [e.id]: spots.slice(0, i).map((s) => s.id) };
  const tag = () => ({ style: { setProperty() {} }, remove() {}, hidden: true }), doc = Object.getOwnPropertyDescriptor(globalThis, "document");
  Object.defineProperty(globalThis, "document", { configurable: true, value: { createElement: tag } });
  let got: { to: { x: number; z: number; yaw: number }; size: { tall: number; reach: number; up: number } } | undefined;
  try {
    const tags = { append() {} } as unknown as HTMLElement; // the desk only hangs name tags in it
    eveningDesk(new THREE.Scene(), () => 0, new THREE.PerspectiveCamera(), tags, { journey: () => j, pose: () => ({ x: at.x, z: at.z, region: e.n, yaw: 0 }), dark: () => false, busy: () => false,
      turn: (to, size) => { got = { to, size }; }, show() {}, saved() {}, murmur() {} }).step(1000);
  } finally { if (doc) Object.defineProperty(globalThis, "document", doc); else Reflect.deleteProperty(globalThis, "document"); }
  return got;
}

test("the lost dog fills a good part of what his page leaves free, and the bog and the tea table are seen from as far as ever (#8551)", () => {
  const { to, size } = turned("lost-dog/biscuit")!, LENS = 55;
  for (const screen of [{ w: 1280, h: 720 }, { w: 390, h: 844 }]) {
    const s = turnTo({ at: { x: to.x, y: 0, z: to.z }, tall: size.tall, reach: size.reach, yaw: Math.PI / 2 - to.yaw }, { yaw: 0, reach: size.reach, screen }, size.up, LENS, () => 0), { from } = s.shot!(s.seconds)!;
    // he is 0.86 m tall and 1.2 m long: his share of the free height, or on a tall phone of its width
    const far = Math.hypot(from.x - to.x, from.y - 0.43, from.z - to.z), lens = 2 * far * Math.tan(LENS * Math.PI / 360), c = besidePage(screen);
    expect(Math.max(0.86 / lens / (c.bottom - c.top), 1.2 / (lens * screen.w / screen.h) / (c.right - c.left))).toBeGreaterThan(0.5);
  }
  for (const id of ["flood-the-bog/rise", "tea-table/cup"]) expect([id, turned(id)?.size]).toEqual([id, { tall: 1, reach: 6.5, up: 0.42 }]);
});

test("a story that names something that is not there is refused", () => {
  const e = EVENINGS[1]!;
  expect(() => readEvenings({ evenings: [{ ...e, after: { ...e.after, on: "nobody" } }] })).toThrow("nobody");
});

test.skipIf(!chromePath())("carry the canoe up the portage: walk past a spruce, name the splintercat's trick, beat it, and the canoe stays", async () => {
  const { e } = reached("portage"), at = (id: string) => spotAt(e, e.steps.flatMap((s) => s.spots).find((s) => s.id === id)!)!;
  const [chrome, vite] = await Promise.all([launchChrome(), startVite(new URL("..", import.meta.url).pathname)]);
  try {
    const tab = await openTab(chrome.cdp, { w: 1280, h: 720 }, false, true);
    await load(chrome.cdp, tab, new URL("/?world=1&a=hodag&draw=0&quality=low", vite.url).href, 3000);
    await waitFor(tab, "the world", "!!mythicMasters.world.state()", 60_000);
    await tab.eval(`mythicMasters.journey.begin(["hodag", "squonk", "agropelter"])`);
    await tab.eval(`mythicMasters.director.skip(); mythicMasters.world.peace(true); mythicMasters.world.beat(1); mythicMasters.world.beat(2); mythicMasters.journey.clearTo(3, 5); mythicMasters.world.setHour(11)`);
    const story = `mythicMasters.evenings.state().find((e) => e.id === "portage")`, sheet = `(mythicMasters.director.skip(), document.querySelector("#factionTalk").innerText)`;
    const walk = async (id: string, says: string) => { const p = at(id); await tab.eval(`mythicMasters.world.teleport(${p.x}, ${p.z})`); await waitFor(tab, id, `${sheet}.includes(${JSON.stringify(says)})`, 30_000, `[${sheet}, JSON.stringify(${story}), JSON.stringify(mythicMasters.world.state())]`);
      // what you see behind the page is where you stand, not the title screen's view of the sea
      expect(await tab.eval<number>(`(() => { const h = mythicMasters.world.highroad(3); return Math.hypot(h.camera[0] - h.x, h.camera[2] - h.z); })()`)).toBeLessThan(40);
    };
    const press = (what: string) => tab.eval(`document.querySelector(${JSON.stringify(`#factionTalk ${what}`)}).click()`);
    // the grower thanks you, and what he says from then on waits until you come back
    const bog = eveningOf("flood-the-bog")!, spots = bog.steps.flatMap((s) => s.spots), grower = spotAt(bog, spots.at(-1)!)!;
    await tab.eval(`mythicMasters.journey.clearTo(1, 5); mythicMasters.journey.state().evenings = ${JSON.stringify({ [bog.id]: spots.slice(0, -1).map((s) => s.id) })}; mythicMasters.world.teleport(${grower.x}, ${grower.z})`);
    await waitFor(tab, "the grower's thanks", `${sheet}.includes("A wolf man?")`, 30_000, sheet);
    const next = async () => { await press("[data-go]"); return tab.eval<string>(`(async () => { for (let i = 0; i < 20; i++) await new Promise(requestAnimationFrame); return document.querySelector("#factionTalk").innerText; })()`); };
    expect(await next()).toBe("");
    // sit down and wait for dark, once, and it is dark
    const watch = eveningOf("fire-tower-watch")!, cab = spotAt(watch, watch.steps[1]!.spots[0]!)!;
    await tab.eval(`(() => { const j = mythicMasters.journey.state(); j.factions = { met: [], flags: [], by: {}, marks: [], ...j.factions, done: [${JSON.stringify(watch.needs)}] }; j.evenings = { [${JSON.stringify(watch.id)}]: ["job"] }; mythicMasters.world.teleport(${cab.x}, ${cab.z}); })()`);
    await waitFor(tab, "the tower by day", `${sheet}.includes("It is still light")`, 30_000, sheet);
    await press('[data-r="wait"]');
    expect(await next()).toContain("one hundred and one steps");
    await press("[data-go]"); await tab.eval("mythicMasters.world.setHour(11)");
    // the wooden hodag is built after dark: a note waits behind its page, and you see the lamps come on before Fair night
    const fair = eveningOf("fair-hodag")!, bare = spotAt(fair, fair.steps[2]!.spots[0]!)!, note = `getComputedStyle(document.querySelector("#worldHud .toast"))`;
    await tab.eval(`(() => { const j = mythicMasters.journey.state(); j.factions.done = [${JSON.stringify(fair.needs)}]; j.evenings = { [${JSON.stringify(fair.id)}]: ${JSON.stringify(fair.steps.slice(0, 2).flatMap((s) => s.spots.map((q) => q.id)))} }; mythicMasters.world.setHour(22); mythicMasters.world.teleport(${bare.x}, ${bare.z}); })()`);
    await waitFor(tab, "the wires", `${sheet}.includes("How many times do you pull?")`, 30_000, sheet);
    await press('[data-r="one"]');
    expect(await tab.eval<string>(`(mythicMasters.world.note("A long note about what you found.", 8000), ${note}.visibility)`)).toBe("hidden");
    await tab.eval(`(() => { const page = document.querySelector("#factionTalk"), f = window.__fair = { from: performance.now(), looked: 0, lit: false, noted: false };
      page.querySelector("[data-go]").click();
      const see = () => { mythicMasters.director.skip(); if (!page.hidden) { f.looked = performance.now() - f.from; return; }
        f.lit ||= mythicMasters.evenings.state().find((e) => e.id === "fair-hodag").stands.includes("fair-hodag/lamp-a"); f.noted ||= ${note}.display !== "none" && ${note}.visibility === "visible"; requestAnimationFrame(see); };
      see(); })()`);
    await waitFor(tab, "Fair night", `window.__fair.looked > 0 && ${sheet}.includes("The lamps are lit")`, 60_000, `JSON.stringify([window.__fair, ${sheet}])`);
    const seen = await tab.eval<{ looked: number; lit: boolean; noted: boolean }>("window.__fair");
    expect([seen.lit, seen.noted, seen.looked > 3000]).toEqual([true, true, true]);
    await press("[data-go]"); await tab.eval("mythicMasters.world.setHour(11)");
    await walk("job", "a thousand lakes"); await press('[data-r="yes"]'); await press("[data-go]");
    await walk("two", "You have gone past one"); await press("[data-go]");
    await walk("one", "as high as a house"); await press("[data-go]");
    await walk("two", "The wood points out"); await press('[data-r="wind"]');
    await waitFor(tab, "asked again", `${sheet}.includes("Look again") && !document.querySelector('#factionTalk [data-r="wind"]')`, 10_000, sheet);
    await press('[data-r="in"]'); await press("[data-go]");
    await walk("three", "still warm"); await press("[data-go]");
    await walk("beast", "It looks at the canoe"); await press("[data-fight]");
    await waitFor(tab, "the fight", `mythicMasters.journey.trip()?.kind === "rival"`, 30_000, "mythicMasters.journey.trip()");
    await tab.eval(`window.__hits = setInterval(() => { window.__on = !window.__on; mythicMasters.hold(window.__on ? ["KeyW", "light"] : ["KeyW"]); }, 120)`);
    await waitFor(tab, "it beaten", `(mythicMasters.director.skip(), mythicMasters.journey.wear(0.01), ${story}.step === "land")`, 90_000, `JSON.stringify([mythicMasters.state(), ${story}])`);
    await tab.eval("clearInterval(window.__hits); mythicMasters.hold(null)");
  } finally { chrome.stop(); vite.stop(); }
});

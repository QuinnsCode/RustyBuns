// The Shay up the grade (#8430): the line stands on real ground, the train goes and stops, and the story is ridden from
// Cass to Bald Knob in the running game, with the fight on the flatcar in the middle.
import { expect, setDefaultTimeout, test } from "bun:test";
import * as THREE from "three";
import { chromePath, launchChrome, load, openTab, startVite, waitFor } from "./chrome-kit.ts";
import { eveningDesk, type Talk } from "../src/evening-desk.ts";
import { clearSection, newJourney } from "../src/journey.ts";
import { ALL_SKINS } from "../src/regions.ts";
import { meetingSpot } from "../src/road.ts";
import { EVENINGS, eveningOf, foughtAt, readEvenings, spotAt } from "../src/world/evenings.ts";
import { alongRoad, landscape, offTrail } from "../src/world/landform.ts";
import { propsOf } from "../src/world/props.ts";
import { byLine, CASS, HALT, LENGTH, lineAt, newTrain, railY, rideAt, run, SHAY_N, TOP } from "../src/world/shay.ts";
import { trailWilds, WORLD } from "../src/world/trail.ts";
import { dry, heightAt } from "../src/world/world.ts";

setDefaultTimeout(240_000); // slow: vite serves the game cold, then the world builds in headless Chrome
const STORY = "shay-up-the-grade";

test("the line climbs from Cass to the knob: over dry ground all the way, steeper as it goes, clear of the path and what stands there", () => {
  const w = landscape(WORLD), ground = (x: number, z: number) => heightAt(w, x, z), rail = (s: number) => railY(s, ground);
  for (let s = 0; s <= LENGTH; s += 2) {
    const p = lineAt(s);
    expect([s, rail(s) > ground(p.x, p.z) + 0.1, dry(WORLD, p.x, p.z), offTrail(SHAY_N, p.x, p.z) > 15, alongRoad(SHAY_N, p.x, p.z, 10)]).toEqual([s, true, true, true, false]);
  }
  const grade = (s: number) => (rail(s + 5) - rail(s - 5)) / 10;
  expect(grade(LENGTH - 20)).toBeGreaterThan(grade(20) * 2.5);
  expect(grade(LENGTH - 20)).toBeLessThan(0.12);
  expect(ground(TOP.x, TOP.z) - ground(CASS.x, CASS.z)).toBeGreaterThan(10);
  for (const p of [...propsOf(SHAY_N), meetingSpot(SHAY_N, 4)!]) expect(byLine(p.x, p.z)).toBe(false);
});

test("the train takes about a minute to the top, stops where it is sent, and rolls home without you", () => {
  const t = newTrain(), ride = () => { for (let i = 1; i < 60 * 200; i++) if (run(t, 1 / 60) || (t.to === null && t.v === 0)) return i / 60; return Infinity; };
  t.to = rideAt(1);
  const up = ride();
  expect(up).toBeGreaterThan(50); expect(up).toBeLessThan(90);
  expect(t.s).toBe(rideAt(1));
  t.to = null; run(t, 1 / 60);
  expect(ride()).toBeLessThan(up / 2);
  expect(t.s).toBe(HALT);
});

test("nobody with a story waits where a wild one walks: they would not speak to you (within 25 m, main.ts `busy`)", () => {
  for (const e of EVENINGS) for (const s of e.steps.flatMap((q) => q.spots)) {
    const p = spotAt(e, s)!;
    let near = Infinity;
    for (let t = 0; t < 130; t += 3) for (const w of trailWilds(p.x, p.z, t, 60)) near = Math.min(near, Math.hypot(w.x - p.x, w.z - p.z)); // once round its den
    expect([e.id, s.id, near > 24]).toEqual([e.id, s.id, true]);
  }
});

test("a spot up the line needs a driver, and the fight's arena is one the game has", () => {
  const e = eveningOf(STORY)!;
  expect(() => readEvenings({ evenings: [{ ...e, driver: undefined }] })).toThrow("nobody drives");
  for (const s of EVENINGS.flatMap((q) => q.steps.flatMap((p) => p.spots))) if (s.fight?.at) expect(ALL_SKINS[s.fight.at]).toBeDefined();
});

test("lose the fight, or turn it down, and you are off the train: it goes home, and carries you back up to the same fight", () => {
  const e = eveningOf(STORY)!, j = newJourney(["hodag", "squonk", "agropelter"])!, doc = Object.getOwnPropertyDescriptor(globalThis, "document");
  for (let k = 0; k < e.k; k++) clearSection(j, e.n, k);
  j.evenings = { [STORY]: ["job"] };
  const el = () => ({ style: { setProperty() {} }, hidden: true, append() {}, remove() {}, querySelector: () => ({}) });
  Object.defineProperty(globalThis, "document", { configurable: true, value: { createElement: el, body: el() } });
  try {
    const me = { x: CASS.x, z: CASS.z, region: SHAY_N, yaw: 0 }, talks: Talk[] = [], downs: ({ x: number; z: number } | undefined)[] = [];
    let now = 1000;
    const desk = eveningDesk(new THREE.Scene(), () => 0, new THREE.PerspectiveCamera(), el() as unknown as HTMLElement, { journey: () => j, pose: () => me, dark: () => false, busy: () => false, turn() {}, saved() {}, murmur() {},
      show: (t) => { talks.push(t); }, ride: (on, off) => { if (!on) downs.push(off); const to = on ?? off; if (to) { me.x = to.x; me.z = to.z; } } });
    const till = (what: string, done: () => boolean) => { for (let i = 0; i < 6000 && !done(); i++) desk.step((now += 50)); expect([what, done()]).toEqual([what, true]); };
    const upTo = (n: number) => { till("the driver", () => talks.length === n); talks.at(-1)!.take!("yes"); till("the fight", () => talks.length === n + 1); expect(talks.at(-1)!.team?.[0]).toMatchObject({ id: "snallygaster", at: "flatcar" }); };
    upTo(1);
    // lost: the game has carried you off to a safe spot, and the train must not take you from there
    foughtAt(j, `${STORY}/beast`, false); me.x = CASS.x + 200;
    till("the train home", () => !desk.train().aboard && desk.train().s === HALT);
    expect([downs, me.x]).toEqual([[undefined], CASS.x + 200]);
    me.x = CASS.x; me.z = CASS.z;
    upTo(3);
    // turned down: you are put down beside it
    till("the train home again", () => !desk.train().aboard && desk.train().s === HALT);
    expect(downs[1]).toBeDefined();
    expect(j.evenings![STORY]).toEqual(["job"]);
  } finally { if (doc) Object.defineProperty(globalThis, "document", doc); else Reflect.deleteProperty(globalThis, "document"); }
});

test.skipIf(!chromePath())("ride the Shay: get off and board again, fight on the flatcar, find the egg, and leave it on Bald Knob", async () => {
  const e = eveningOf(STORY)!, driver = spotAt(e, e.steps[0]!.spots[0]!)!;
  const [chrome, vite] = await Promise.all([launchChrome(), startVite(new URL("..", import.meta.url).pathname)]);
  try {
    const tab = await openTab(chrome.cdp, { w: 1280, h: 720 }, false, true);
    await load(chrome.cdp, tab, new URL("/?world=1&a=hodag&draw=0&quality=low", vite.url).href, 3000);
    await waitFor(tab, "the world", "!!mythicMasters.world.state()", 60_000);
    await tab.eval(`mythicMasters.journey.begin(["hodag", "squonk", "agropelter"])`);
    // a flier in the line-up, for the gorge into the hollows, and all of them strong enough to win
    await tab.eval(`mythicMasters.journey.state().party.forEach((q) => { q.level = 60; }); mythicMasters.journey.state().party[2].id = "jersey-devil"; mythicMasters.world.enter(); mythicMasters.director.skip(); mythicMasters.world.peace(true); mythicMasters.world.beat(1); mythicMasters.journey.clearTo(2, 4); mythicMasters.world.setHour(11)`);
    const sheet = `(mythicMasters.director.skip(), document.querySelector("#factionTalk").innerText)`, train = "mythicMasters.evenings.train()", at = "mythicMasters.world.state()";
    const press = (what: string) => tab.eval(`document.querySelector(${JSON.stringify(`#factionTalk ${what}`)}).click()`);
    const says = (what: string, line: string) => waitFor(tab, what, `${sheet}.includes(${JSON.stringify(line)})`, 60_000, `JSON.stringify([${sheet}, ${train}, ${at}])`);
    const go = (p: { x: number; z: number }) => tab.eval(`mythicMasters.world.teleport(${p.x}, ${p.z})`);
    await go(driver); await says("the driver", "This is a Shay");
    await press('[data-r="yes"]'); await press("[data-go]");
    // it carries you: you move with it, up the line, without a key held
    await waitFor(tab, "the train under way", `${train}.aboard && ${train}.s > ${HALT + 8}`, 60_000, `JSON.stringify([${train}, ${at}])`);
    const here = await tab.eval<{ s: number; x: number; z: number }>(`({ s: ${train}.s, x: ${at}.x, z: ${at}.z })`), on = lineAt(here.s);
    expect(Math.hypot(here.x - on.x, here.z - on.z)).toBeLessThan(2);
    // you can get off, on the ground, and it goes home for you
    await tab.eval(`document.querySelector("aside.coop-ask:not([hidden]) button").click()`);
    await waitFor(tab, "it home again", `!${train}.aboard && ${train}.s === ${HALT}`, 60_000, `JSON.stringify(${train})`);
    await go({ x: CASS.x + 40, z: CASS.z }); await tab.eval("new Promise((r) => setTimeout(r, 1000))"); // sleep: the desk notices you have walked off on its next look, and nothing on the page says so
    await go(CASS); await says("the driver again", "Back again?");
    await press('[data-r="yes"]'); await press("[data-go]");
    await waitFor(tab, "aboard again", `${train}.aboard`, 10_000, `JSON.stringify(${train})`);
    await tab.eval("mythicMasters.evenings.hurry()"); await says("it on the flatcar", "It has a beak");
    await press("[data-fight]");
    await waitFor(tab, "the fight on the flatcar", `mythicMasters.state()?.arena === "flatcar"`, 30_000, "JSON.stringify(mythicMasters.journey.trip())");
    await tab.eval(`window.__hits = setInterval(() => { window.__on = !window.__on; mythicMasters.hold(window.__on ? ["KeyW", "light"] : ["KeyW"]); }, 120)`);
    await waitFor(tab, "it beaten", `(mythicMasters.director.skip(), mythicMasters.journey.wear(0.01), mythicMasters.evenings.state().find((e) => e.id === "${STORY}").step === "box")`, 90_000, "JSON.stringify(mythicMasters.state())");
    await tab.eval(`clearInterval(window.__hits); mythicMasters.hold(null)`);
    await waitFor(tab, "the way back", `!document.querySelector("#result").hidden && !!document.querySelector("#back")`, 30_000);
    await tab.eval(`document.querySelector("#back").click()`);
    // still aboard, and it goes on up
    await waitFor(tab, "the train going on", `${train}.aboard && ${train}.s > ${rideAt(0.52) + 1}`, 60_000, `JSON.stringify([${train}, ${at}])`);
    await tab.eval("mythicMasters.evenings.hurry()"); await says("the box", "not cheese");
    await press('[data-r="shut"]'); await says("the egg again", "something rude");
    await press('[data-r="home"]'); await press("[data-go]");
    await waitFor(tab, "the last of the grade", `${train}.s > ${rideAt(0.68) + 3}`, 60_000, `JSON.stringify(${train})`);
    await tab.eval("mythicMasters.evenings.hurry()"); await says("the knob", "no hair on it");
    await press("[data-go]");
    await waitFor(tab, "you on the knob, and the egg in its nest", `!${train}.aboard && Math.hypot(${at}.x - ${TOP.x}, ${at}.z - ${TOP.z}) < 3 && mythicMasters.evenings.state().find((e) => e.id === "${STORY}").stands.includes("${STORY}/nest-egg")`, 30_000, `JSON.stringify([${train}, ${at}])`);
  } finally { chrome.stop(); vite.stop(); }
});

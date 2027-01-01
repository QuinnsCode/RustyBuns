// Who you meet on the road (#8227): the Second Opinion in every region, and the chance meetings. The journey test beats
// them in the Pine Barrens through the running game and meets them again in the hollows, where they remember it.
import { expect, setDefaultTimeout, test } from "bun:test";
import { chromePath, launchChrome, load, openTab, startVite, waitFor } from "./chrome-kit.ts";
import { loadJourney, newJourney, TRAIL_REGIONS } from "../src/journey.ts";
import { answer, crewFought, crewSpot, crewTeam, hail, lastShow, MEETINGS, meetingsIn, OPINION, type Prop, readMeetings, showIn } from "../src/road.ts";
import { modelled, roadModel } from "../src/world/road-things.ts";
import { TRAILS } from "../src/world/trail.ts";

setDefaultTimeout(180_000); // slow: vite serves the game cold, then the world builds in headless Chrome
const fresh = () => newJourney(["hodag", "squonk", "agropelter"])!;

test("the Second Opinion play every region in the road's order, on ground you can stand on, and remember the last show", () => {
  expect(OPINION.shows.map((s) => s.n)).toEqual([1, 2, 3, 5, 4, 6, 7, 8, 9]);
  const j = fresh();
  for (const g of TRAIL_REGIONS) { expect([g.n, !!crewSpot(g.n)]).toEqual([g.n, true]); expect(crewTeam(showIn(j, g.n)!).length).toBe(g.n === 8 ? 0 : 3); }
  expect(lastShow(j, 2)).toBe("new");
  crewFought(j, 1, true);
  expect([showIn(j, 1), lastShow(j, 2)]).toEqual([undefined, "won"]);
  expect(hail(j, showIn(j, 2)!)[0]).toContain("You cost us a bus!");
  crewFought(j, 2, false); // lost: they are still there to fight again
  expect([showIn(j, 2)?.n, lastShow(j, 3)]).toEqual([2, "lost"]);
  expect(loadJourney(JSON.stringify(j))?.road).toEqual(j.road);
});

test("no meeting stands on a keeper's stone or in the Second Opinion's section, and the same one is never met twice", () => {
  const j = fresh(), met = new Set<string>();
  for (let round = 0; round < 6; round++) for (const g of TRAIL_REGIONS) for (const dark of [false, true]) {
    const here = meetingsIn(j, g.n, dark);
    expect(new Set(here.map((q) => q.m.id)).size).toBe(here.length);
    for (const q of here) {
      expect(TRAILS.get(g.n)!.stones.every((s) => Math.hypot(s.x - q.at.x, s.z - q.at.z) >= 25)).toBe(true);
      expect(met.has(q.m.id)).toBe(false);
      met.add(q.m.id); answer(j, q.m, q.m.replies[0]!.id);
    }
  }
  expect(met.size).toBeGreaterThan(30);
  expect(j.talk?.ink).toBeLessThanOrEqual(3);
});

test("the road's animals and things stand on the ground at the size the camera frames, and only Biscuit sits", () => {
  const box = (prop: Prop, id: string) => { const g = roadModel(prop, id)!; g.computeBoundingBox(); return g.boundingBox!; }, long = (id: string) => { const b = box("dog", id); return b.max.z - b.min.z; };
  for (const m of MEETINGS) if (modelled(m.prop)) { const b = box(m.prop, m.id), held = m.prop === "light"; expect([m.id, held ? b.min.y > 0.9 : b.min.y < 0.02 && b.min.y > -0.2, b.max.y > 0.5 && b.max.y < 3.2]).toEqual([m.id, true, true]); }
  const him = box("dog", "lost-dog/dog");
  expect([Math.abs(him.min.y) < 0.02, him.max.y > 0.8 && him.max.y < 0.95]).toEqual([true, true]);
  expect(long("lost-dog/dog")).toBeLessThan(long("limp") - 0.15); // sat down, he is shorter nose to tail than a dog on its feet
});

test("a kindness comes back: push the cart, and the farmer waits further on with ink; wish them luck, and it is another ditch", () => {
  const by = (id: string) => MEETINGS.find((m) => m.id === id)!;
  for (const [say, next, ink] of [["push", "mudcart-2", 2], ["wish", "mudcart-3", 0]] as const) {
    const j = fresh();
    expect(meetingsIn(j, 1, false).some((q) => q.m.id === next)).toBe(false);
    answer(j, by("mudcart"), say);
    expect(meetingsIn(j, 1, false).some((q) => q.m.id === next)).toBe(true);
    expect(answer(j, by(next), by(next).replies[0]!.id)?.ink).toBe(ink);
  }
  expect(() => readMeetings({ meetings: [{ ...by("pedlar-2"), needs: "pedlar:steal" }, by("pedlar")] })).toThrow("never happens");
});

test.skipIf(!chromePath())("walk up to the bus, beat them, and in the hollows they know you", async () => {
  const [chrome, vite] = await Promise.all([launchChrome(), startVite(new URL("..", import.meta.url).pathname)]);
  try {
    const tab = await openTab(chrome.cdp, { w: 1280, h: 720 }, false, true);
    await load(chrome.cdp, tab, new URL("/?world=1&a=hodag&draw=0&quality=low", vite.url).href, 3000);
    await waitFor(tab, "the world", "!!mythicMasters.world.state()", 60_000);
    await tab.eval(`mythicMasters.journey.begin(["hodag", "squonk", "agropelter"])`);
    await tab.eval("mythicMasters.director.skip(); mythicMasters.world.peace(true)");
    const sheet = "(mythicMasters.director.skip(), mythicMasters.road.state().sheet)", walk = (n: number) => { const c = crewSpot(n, n === 1 ? 0 : undefined)!; return tab.eval(`mythicMasters.world.teleport(${c.x + 2}, ${c.z})`); };
    await tab.eval("mythicMasters.journey.state().party[0].xp = 20"); // a fight won: in the pines that is what brings them (#8482)
    await walk(1);
    await waitFor(tab, "their first show", `${sheet}?.team?.length === 3`, 30_000, sheet);
    await tab.eval(`document.querySelector("#factionTalk [data-fight]").click()`);
    await waitFor(tab, "their fight", `mythicMasters.journey.trip()?.kind === "rival"`, 30_000, "mythicMasters.journey.trip()");
    // that fight won, region 1 behind you, and a flier in the line-up for the gorge into the hollows; then the page is opened again
    await tab.eval(`mythicMasters.journey.state().party[2].id = "jersey-devil"; mythicMasters.journey.clearTo(1, 11); mythicMasters.world.beat(1); mythicMasters.road.fought(1, true)`);
    await load(chrome.cdp, tab, new URL("/?world=1&a=hodag&draw=0&quality=low", vite.url).href, 3000);
    await waitFor(tab, "the world again", "!!mythicMasters.world.state() && !!mythicMasters.road.state()", 60_000);
    await tab.eval("mythicMasters.director.skip(); mythicMasters.world.peace(true); mythicMasters.world.travel(2)");
    await waitFor(tab, "you in the hollows", "(mythicMasters.director.skip(), mythicMasters.world.state().region === 2)", 30_000, "mythicMasters.world.state()");
    await walk(2);
    await waitFor(tab, "their second show", `!!${sheet}?.said[0]?.includes("You cost us a bus!")`, 30_000, sheet);
  } finally { chrome.stop(); vite.stop(); }
});

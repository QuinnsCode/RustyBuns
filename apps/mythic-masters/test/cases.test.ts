// The region cases (#8224): ask by day, hunt by night. The journey test plays region 1's through the running game.
import { describe, expect, setDefaultTimeout, test } from "bun:test";
import { chromePath, launchChrome, load, openTab, startVite, waitFor } from "./chrome-kit.ts";
import { Case, CASES, hear, missing, ringOf, solved, toldAt, trailSpot, warmth } from "../src/cases.ts";
import { clearSection, loadJourney, mythicOf, newJourney, SECTIONS, TRAIL_REGIONS } from "../src/journey.ts";
import { caseDesk } from "../src/case-desk.ts";
import { lead, next } from "../src/next.ts";
import { TOWNS } from "../src/world/towns.ts";
import { arenaOf } from "../src/world/world.ts";

setDefaultTimeout(180_000); // slow: vite serves the game cold, then the world builds in headless Chrome
const fresh = () => newJourney(["hodag", "squonk", "agropelter"])!;

test("a clue that rules an answer out says so and where to ask next; one that does not, does not", () => {
  const j = fresh(), said: string[] = [], desk = caseDesk(() => j, (line) => said.push(line), () => {});
  desk.hear(1, "crane"); desk.hear(1, "prints");
  expect(said[0]).not.toContain("crossed out");
  expect(said[1]).toContain("crossed out a wrong answer");
  expect(said[1]).toEndWith(lead(j, 1).line);
  desk.hear(2, "igloo");
  expect(said[2]).toContain("crossed out 2 wrong answers");
  desk.solve(1); desk.hear(1, "crane");
  expect(said.at(-1)).not.toContain("crossed out"); // the case is closed
});

describe("cases (#8224)", () => {
  test("every trail region has a case its towns, trail and cave can solve without its city, the ring ending on the lair", () => {
    for (const g of TRAIL_REGIONS) {
      const c = CASES.get(g.n)!, j = fresh(), arena = arenaOf(g), first = ringOf(j, g.n)!.r;
      for (const x of c.clues) {
        const place = x.at.startsWith("city:") ? x.or! : x.at, town = /^town:(\d+):(\d+):(\w+)$/.exec(place), sign = /^trail:(\d+):(\d+)$/.exec(place);
        if (town) expect([x.id, [...TOWNS.values()].some((t) => t.n === +town[1]! && t.hunt.k === +town[2]! && t.people.some((p) => p.id === town[3]))]).toEqual([x.id, true]);
        if (sign) expect([x.id, !!trailSpot(+sign[1]!, +sign[2]!)]).toEqual([x.id, true]);
        expect(toldAt(j, place, x.time === "night").map((t) => t.clue.id)).toContain(x.id);
        hear(j, g.n, x.id);
      }
      expect([g.n, solved(j, g.n), missing(j, g.n)]).toEqual([g.n, true, ""]);
      expect(ringOf(j, g.n)).toMatchObject({ x: arena.x, z: arena.z });
      expect(ringOf(j, g.n)!.r).toBeLessThan(first / 10);
      expect(loadJourney(JSON.stringify(j))?.cases).toEqual(j.cases);
    }
  });

  test("a save from before cases is never shut out of a region it was walking; one starting fresh is", () => {
    const old = fresh(); delete old.cases; clearSection(old, 1, 0);
    expect([solved(old, 1), solved(old, 2)]).toEqual([true, false]);
    // and it stays open once that save hears its first clue somewhere else
    hear(old, 2, CASES.get(2)!.clues[0]!.id);
    expect(solved(old, 1)).toBe(true);
    const at = fresh(); for (let k = 0; k < SECTIONS - 1; k++) clearSection(at, 1, k);
    expect([solved(at, 1), next(at).kind]).toEqual([false, "case"]);
  });

  test("a case file that can't be solved is turned away", () => {
    const c = CASES.get(1)!, edit = (f: (x: typeof c) => void) => { const x = structuredClone(c); f(x); return () => Case(x); };
    expect(edit(() => {})).not.toThrow();
    expect(edit((x) => { x.clues[0]!.strikes = [x.truth.what]; })).toThrow();
    expect(edit((x) => { for (const q of x.clues) q.strikes = q.strikes?.filter((s) => s !== "storm"); })).toThrow();
    expect(edit((x) => { delete x.clues.find((q) => q.at.startsWith("city:"))!.or; })).toThrow();
  });

  test("the wampus cat's ground goes from cold to hot as you close on it", () => {
    const at = trailSpot(2, 6)!;
    expect([3000, 1800, 1000, 0].map((d) => warmth(2, at.x + d, at.z)!.band)).toEqual(["cold", "cool", "warm", "hot"]);
  });
});

test.skipIf(!chromePath())("region 1: the lair is empty until you ask; a sign read, the case solved, and the Jersey Devil is home", async () => {
  const [chrome, vite] = await Promise.all([launchChrome(), startVite(new URL("..", import.meta.url).pathname)]);
  try {
    const tab = await openTab(chrome.cdp, { w: 1280, h: 720 }, false, true);
    await load(chrome.cdp, tab, new URL("/?world=1&a=hodag&draw=0&quality=low", vite.url).href, 3000);
    await waitFor(tab, "the world", "!!mythicMasters.world.state()", 60_000);
    await tab.eval(`mythicMasters.journey.begin(["hodag", "squonk", "agropelter"])`);
    await tab.eval("mythicMasters.director.skip(); mythicMasters.world.peace(true); mythicMasters.world.setHour(12); mythicMasters.journey.clearTo(1, 11)");
    const page = "(mythicMasters.director.skip(), mythicMasters.cases.state(1).page)";
    const sign = trailSpot(1, 2)!;
    await tab.eval(`mythicMasters.world.teleport(${sign.x}, ${sign.z})`);
    await waitFor(tab, "the hoofprints read", `${page}.clues.length === 1`, 30_000, page);
    // walks onto the lair's ring the way a player does: from outside it, holding forward
    const a = arenaOf(TRAIL_REGIONS[0]!), trip = "JSON.stringify(mythicMasters.journey.trip() ?? null)", boss = JSON.stringify(mythicOf(TRAIL_REGIONS[0]!).id);
    const walkIn = async () => {
      await tab.eval(`mythicMasters.director.skip(); mythicMasters.world.teleport(${a.x + 40}, ${a.z}); mythicMasters.world.face(${a.x}, ${a.z}); mythicMasters.hold(["KeyW", "ShiftLeft"])`);
    };
    await walkIn();
    await waitFor(tab, "you on the lair's ring", `Math.hypot(mythicMasters.world.state().x - ${a.x}, mythicMasters.world.state().z - ${a.z}) < 6`, 60_000, "mythicMasters.world.state()");
    expect(await tab.eval<string>(trip)).not.toContain(boss);
    expect(await tab.eval<boolean>("mythicMasters.hold(null); mythicMasters.cases.solve(1)")).toBe(true);
    await walkIn();
    await waitFor(tab, "the mythic's fight", `${trip}.includes(${boss})`, 60_000, "mythicMasters.world.state()");
  } finally { chrome.stop(); vite.stop(); }
});

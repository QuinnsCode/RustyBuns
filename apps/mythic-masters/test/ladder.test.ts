// The rival ladder (#8482, docs/LADDER.md): the rules, and one climb of the first rung through the running game.
import { expect, setDefaultTimeout, test } from "bun:test";
import { chromePath, launchChrome, load, openTab, startVite, waitFor } from "./chrome-kit.ts";
import { loadJourney, newJourney } from "../src/journey.ts";
import { dueled, favours, LADDER, ladderPage, leaderOf, leadersIn, leaderSpot, meetLeader, readLadder, teamOf, tellLeader } from "../src/ladder.ts";

setDefaultTimeout(180_000); // slow: vite serves the game cold, then the world builds in headless Chrome
const fresh = () => newJourney(["hodag", "squonk", "agropelter"])!, who = (id: string) => leaderOf(id)!;

test("a tip wears the other side down, they remember who talked, and it is a favour once they are beaten", () => {
  const j = fresh(), level = who("level"), brill = who("brill");
  expect(teamOf(j, brill)).toHaveLength(3);
  expect(tellLeader(j, level)).toBe(level.thanks);
  expect(tellLeader(j, brill)).toBeNull(); // one tip a rung
  expect([teamOf(j, brill).length, teamOf(j, level).length]).toEqual([2, 3]);
  expect(meetLeader(j, brill).said[0]).toBe(brill.grudge);
  dueled(j, brill, false); // a lost duel can be tried again, and nobody owes you yet
  expect([favours(j).length, meetLeader(j, brill).replies.map((r) => r.id)]).toEqual([0, ["fight"]]);
  dueled(j, brill, true);
  expect(favours(j).map((s) => s.id)).toEqual(["level"]);
  expect(loadJourney(JSON.stringify(j))?.ladder).toEqual({ 1: { told: "level", beat: "brill" } });
});

test("beat the very side you told, and nobody owes you a thing", () => {
  const j = fresh();
  tellLeader(j, who("level")); dueled(j, who("level"), true);
  expect(favours(j)).toEqual([]);
});

test("at the top each favour takes one off the company's side, but never all of them, and the friends below never fight", () => {
  const j = fresh(), sizes = [teamOf(j, who("slake")).length];
  for (const r of LADDER.rungs.slice(0, 7)) { tellLeader(j, r.sides[0]!); dueled(j, r.sides[1]!, true); sizes.push(teamOf(j, who("slake")).length); }
  expect(sizes).toEqual([6, 5, 4, 3, 2, 2, 2, 2]);
  expect([teamOf(j, who("tallow")).length, meetLeader(j, who("tallow")).replies.map((r) => r.id)]).toEqual([0, ["tell"]]);
});

test("every leader has dry ground to stand on, apart from their rival, and is there only once you have reached them", () => {
  for (const r of LADDER.rungs) {
    const [a, b] = r.sides.map((s) => leaderSpot(s.id));
    expect([r.n, !!a && !!b && Math.hypot(a.x - b.x, a.z - b.z) > 8]).toEqual([r.n, true]);
  }
  expect(leadersIn(fresh(), 1)).toEqual([]);
});

test("a ladder nobody could climb is refused", () => {
  const { rungs } = LADDER, bad = (r: unknown) => () => readLadder({ ...LADDER, rungs: [r, ...rungs.slice(1)] });
  expect(bad({ ...rungs[0], n: 2 })).toThrow("the road's order");
  expect(bad({ ...rungs[0], size: 4 })).toThrow("team of 4");
  expect(bad({ ...rungs[0], sides: [{ ...rungs[0]!.sides[0], team: ["cow", "squonk", "hodag"] }, rungs[0]!.sides[1]] })).toThrow("no creature");
});

test.skipIf(!chromePath())("tell the Captain about the cooks, beat the head cook, and the Book rules her out", async () => {
  const [chrome, vite] = await Promise.all([launchChrome(), startVite(new URL("..", import.meta.url).pathname)]);
  try {
    const tab = await openTab(chrome.cdp, { w: 1280, h: 720 }, false, true);
    await load(chrome.cdp, tab, new URL("/?world=1&a=hodag&draw=0&quality=low", vite.url).href, 3000);
    await waitFor(tab, "the world", "!!mythicMasters.world.state()", 60_000);
    await tab.eval(`mythicMasters.journey.begin(["hodag", "squonk", "agropelter"]); mythicMasters.journey.clearTo(1, 5); mythicMasters.director.skip(); mythicMasters.world.peace(true)`);
    const sheet = "(mythicMasters.director.skip(), mythicMasters.ladder.state().sheet)", click = (at: string) => tab.eval(`document.querySelector(${JSON.stringify(`#factionTalk ${at}`)}).click()`);
    const walk = (id: string) => { const c = leaderSpot(id)!; return tab.eval(`mythicMasters.world.teleport(${c.x + 1.5}, ${c.z})`); };
    await walk("level");
    await waitFor(tab, "the Captain", `${sheet}?.who.includes("Captain Horace Level")`, 30_000, sheet);
    await click('[data-r="tell"]'); await click("[data-go]");
    await walk("brill");
    await waitFor(tab, "the head cook, cross", `${sheet}?.said[0].includes("spit")`, 30_000, sheet);
    await click('[data-r="fight"]');
    await waitFor(tab, "her team, one short", `${sheet}?.team?.length === 2`, 10_000, sheet);
    await click("[data-fight]");
    await waitFor(tab, "the duel", `mythicMasters.journey.trip()?.kind === "rival"`, 30_000, "mythicMasters.journey.trip()");
    expect(await tab.eval<string>(`mythicMasters.ladder.fought("brill", true)`)).toContain("Head cook Ada Brill");
    expect(await tab.eval<unknown>("mythicMasters.ladder.state().kept")).toEqual({ 1: { told: "level", beat: "brill" } });
  } finally { chrome.stop(); vite.stop(); }
  const j = fresh(); tellLeader(j, who("level")); dueled(j, who("brill"), true);
  expect(ladderPage(j)).toContain("<s>The Salt and Ember Society</s>");
});

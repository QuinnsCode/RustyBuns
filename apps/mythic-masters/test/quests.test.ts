// What we are doing (#8482): the five kinds read off a new save, one in the middle and a finished one; following; a hunt
// from its first clue to its den; and what a finish opens. The journey plays the start of it in the running game.
import { expect, setDefaultTimeout, test } from "bun:test";
import { chromePath, launchChrome, load, openTab, startVite, waitFor } from "./chrome-kit.ts";
import { bind, bindEase, clearSection, loadJourney, newJourney, SECTIONS, TRACKED, TRAIL_REGIONS, wound, type Journey } from "../src/journey.ts";
import { next } from "../src/next.ts";
import { questDesk } from "../src/quest-desk.ts";
import { byKind, follow, followed, KINDS, markOf, openedSince, quests, WORDS } from "../src/quests.ts";
import { crewFought, crewK, crewSpot } from "../src/road.ts";
import { ROSTER } from "../src/roster.ts";
import { catchable, densOf, found, SIGNS, start, trackedTo, trackOf } from "../src/world/tracks.ts";
import { TRAILS } from "../src/world/trail.ts";

setDefaultTimeout(180_000); // slow: vite serves the game cold, then the world builds in headless Chrome
const fresh = () => newJourney(["hodag", "squonk", "agropelter"], 1000)!;
const STONE = TRAILS.get(1)!.stones[0]!;
const win = (j: Journey) => { j.party[0]!.xp += 20; };
const far = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
const at = (j: Journey) => byKind(quests(j), STONE);

test("a new save: the road, somebody to help, something to catch, and no rivals until you have won a fight", () => {
  const j = fresh(), before = JSON.stringify(j), k = at(j);
  expect(k.story.map((q) => q.line)).toEqual([next(j).line]);
  expect(k.side.length).toBeGreaterThan(0);
  expect(k.catch.map((q) => q.id)).toEqual(["catch:wampus-cat", "catch:teakettler"]);
  expect([k.rivals, k.hunt.filter((q) => q.id.startsWith("catch:"))]).toEqual([[], []]);
  expect(JSON.stringify(j)).toBe(before); // it only reads
  win(j);
  expect(at(j).rivals.map((q) => q.id)).toEqual(["rivals:crew:1"]);
});

test("a mid save and a finished one: every line has a place and a reason, no holes left in the words, no id twice", () => {
  const mid = fresh(), end = fresh();
  for (let k = 0; k < 6; k++) clearSection(mid, 1, k);
  for (const g of TRAIL_REGIONS) for (let k = 0; k < SECTIONS; k++) clearSection(end, g.n, k);
  for (const [name, j] of [["mid", mid], ["end", end]] as const) {
    const list = quests(loadJourney(JSON.stringify(j))!, { now: 5000, night: true });
    expect([name, new Set(list.map((q) => q.id)).size]).toEqual([name, list.length]);
    for (const q of list) expect([q.id, [q.title, q.line, q.where, q.get].every((s) => s && !/[{}]|undefined/.test(s))]).toEqual([q.id, true]);
    expect([name, KINDS.filter((k) => byKind(list, STONE)[k].length)]).toEqual([name, [...KINDS]]);
  }
  // the road leads, even standing on the case's own clue
  for (const me of [STONE, quests(mid).find((q) => q.id === "story:case:1")!.at ?? STONE]) expect(byKind(quests(mid), me).story.map((q) => q.id)).toEqual(["story:1:6", "story:case:1"]);
  // every region walked: the mythics let go wait at their arenas
  expect(at(end).catch.some((q) => q.id === "catch:jersey-devil" && q.line === WORDS.loose)).toBe(true);
  for (const c of ROSTER) if (!end.party.some((m) => m.id === c.id)) end.journal.push({ id: c.id, level: 9, xp: 0 });
  expect(at(end).catch).toEqual([]);
});

test("following one points at it, and hands back to the road when it is let go, done, or nobody can stand", () => {
  const j = fresh(), side = at(j).side[0]!;
  expect(followed(j)).toBeUndefined();
  expect(follow(j, "side:nothing", STONE)).toBe(false);
  expect(follow(j, side.id, STONE)).toBe(true);
  expect(followed(loadJourney(JSON.stringify(j))!)).toEqual(side);
  for (const m of j.party) wound(m, 0);
  expect(followed(j)).toBeUndefined(); // everyone flat: next.ts sends you to a fire
  for (const m of j.party) wound(m, 1);
  expect(follow(j, side.id, STONE)).toBe(false);
  win(j); follow(j, "rivals:crew:1", STONE);
  expect(followed(j)?.at).toMatchObject({ x: crewSpot(1, 0)!.x });
  crewFought(j, 1, true);
  expect(followed(j)).toBeUndefined();
});

test("a hunt in every region: each sign shrinks the ring, the ring always holds a real den, and tracking makes the ink easier", () => {
  for (const g of TRAIL_REGIONS) {
    const j = fresh();
    for (const r of TRAIL_REGIONS.slice(0, TRAIL_REGIONS.indexOf(g))) j.cleared[r.n] = SECTIONS;
    const me = TRAILS.get(g.n)!.stones[0]!;
    for (const { id } of catchable(j, g.n)) {
      expect([g.n, id, start(j, id, g.n, me)]).toEqual([g.n, id, true]);
      let was = Infinity;
      for (let s = 0; s <= SIGNS; s++) {
        const t = trackOf(j, id)!;
        expect([g.n, id, s, t.s, !!t.ring, !!t.sign]).toEqual([g.n, id, s, s, s > 0, s < SIGNS]);
        if (t.ring) {
          expect(t.ring.r).toBeLessThan(was);
          expect(far(t.ring, t.den)).toBeLessThan(t.ring.r);
          was = t.ring.r;
        }
        expect([g.n, id, s, trackedTo(j, id, t.den)]).toEqual([g.n, id, s, s > 0]);
        found(j, id);
      }
      expect(densOf(j, id, g.n).some((d) => d.den === trackOf(j, id)!.den.den)).toBe(true);
      expect(was).toBeLessThan(100);
    }
  }
  expect(bindEase(0.4, false, true)! - bindEase(0.4, false)!).toBeCloseTo(TRACKED);
  expect(bindEase(0.5, false, true)).toBeNull(); // no sooner
});

test("tapping a catch makes it a hunt under the same id, and binding it ends the hunt", () => {
  const j = fresh();
  expect(follow(j, "catch:wampus-cat", STONE)).toBe(true);
  expect(followed(j)).toMatchObject({ id: "catch:wampus-cat", kind: "hunt" });
  expect(followed(j)!.ring).toBeUndefined();
  found(j, "wampus-cat");
  expect(followed(loadJourney(JSON.stringify(j))!)!.ring!.r).toBeGreaterThan(100);
  bind(j, "wampus-cat", 3);
  expect(followed(j)).toBeUndefined();
});

test("somebody in a town who has nothing on the case has seen your beast, once; the case's own clue goes first", () => {
  const j = fresh(), said: string[] = [];
  let told: string | null = "a clue to the case";
  const desk = questDesk({ journey: () => j, pose: () => ({ ...STONE, region: 1 }), when: () => ({ now: 0, night: false }), saved: () => {}, say: (l) => said.push(l) });
  const hooks = desk.hooks({ ask: () => told, signs: () => [], at: () => null, ring: () => null });
  desk.follow("catch:wampus-cat");
  expect(hooks.signs(1, false).length).toBe(1);
  expect(hooks.ask("town:1:0:0", false)).toBe(told);
  expect(j.tracks!["wampus-cat"]!.s).toBe(0);
  told = null;
  expect(hooks.ask("cave:1", false)).toBeNull();
  expect(hooks.ask("town:2:0:0", false)).toBeNull(); // the wrong region
  const line = hooks.ask("town:1:0:0", false);
  expect(line).toContain("Wampus Cat");
  expect(line).toContain(WORDS.ringed);
  expect(j.tracks!["wampus-cat"]!.s).toBe(1);
  expect(hooks.ask("town:1:0:0", false)).toBeNull();
  // and its next sign, walked to, brings the ring in
  const sign = trackOf(j, "wampus-cat")!.sign!;
  expect(hooks.at(1, sign.x + 5, sign.z, false)).toBe(WORDS.closer);
});

test("a finish says what it opened, once, and the next stone is left to the Book", () => {
  const j = fresh();
  let was = markOf(j);
  expect(openedSince(was, j)).toBeNull();
  win(j);
  expect(openedSince(was, j)).toBe(WORDS.crewComes);
  was = markOf(j);
  expect(openedSince(was, j)).toBeNull();
  crewFought(j, 1, true);
  const beat = openedSince(was, j); // it opened nothing: what you finished, by name, then back to the road
  expect(beat).toStartWith("The Second Opinion: done");
  expect(beat).toContain(next(j).line);
  expect(beat).not.toContain("nothing");
  // some stones in the pines open somebody new, and the line names them
  const said: (string | null)[] = [];
  for (let k = 0; k < SECTIONS - 1; k++) { was = markOf(j); clearSection(j, 1, k); said.push(openedSince(was, j)); }
  expect(said.filter((s) => s && !/[{}]/.test(s)).length).toBeGreaterThan(2);
  // and the mythic opens the next region
  was = markOf(j); clearSection(j, 1, SECTIONS - 1);
  expect(openedSince(was, j)).not.toBeNull();
});

test("the Second Opinion come early in the pines, and are ahead of you again if you walked past; elsewhere they wait as before", () => {
  const j = fresh();
  expect([crewK(j, 1), crewK(j, 2)]).toEqual([undefined, 3]);
  win(j);
  expect(crewK(j, 1)).toBe(0);
  expect(far(crewSpot(1, 0)!, STONE)).toBeLessThan(150);
  for (let k = 0; k < 3; k++) clearSection(j, 1, k);
  expect(crewK(j, 1)).toBe(3);
});

test.skipIf(!chromePath())("a new game: win the first fight, the crew arrives, open the page, follow a hunt, and its ring is on the map", async () => {
  const [chrome, vite] = await Promise.all([launchChrome(), startVite(new URL("..", import.meta.url).pathname)]);
  try {
    const tab = await openTab(chrome.cdp, { w: 1280, h: 720 }, false, true);
    await load(chrome.cdp, tab, new URL("/?world=1&a=hodag&draw=0&quality=low", vite.url).href, 3000);
    await waitFor(tab, "the world", "!!mythicMasters.world.state()", 60_000);
    await tab.eval(`mythicMasters.journey.begin(["hodag", "squonk", "agropelter"]); mythicMasters.director.skip(); mythicMasters.world.peace(true)`);
    const here = "(mythicMasters.director.skip(), mythicMasters.road.state().here.map((h) => h.id))";
    const stand = (p: { x: number; z: number }) => tab.eval(`mythicMasters.world.teleport(${p.x}, ${p.z})`);
    await stand({ x: STONE.x + 30, z: STONE.z });
    await waitFor(tab, "what is open", "mythicMasters.doing.state().open.length > 2", 30_000);
    expect(await tab.eval<string[]>(here)).not.toContain("crew:1");
    // the first fight, won
    await tab.eval(`mythicMasters.journey.fight("wild", 0)`);
    await waitFor(tab, "the fight", "(mythicMasters.director.skip(), !!mythicMasters.journey.trip())", 30_000);
    await tab.eval("mythicMasters.fall(1)"); // once: each call lifts it back above the lip
    await waitFor(tab, "the win", `(mythicMasters.director.skip(), mythicMasters.book.close(), !document.querySelector("#result").hidden && !!document.querySelector("#back"))`, 90_000, "mythicMasters.state()?.fighters?.map((f) => f.hp)");
    expect(await tab.eval<number>("mythicMasters.state().winner")).toBe(0);
    await tab.eval(`document.querySelector("#back").click()`);
    await waitFor(tab, "the bus", `${here}.includes("crew:1")`, 30_000, here);
    // the page: all five kinds, and a tap that starts a hunt: here one for each of the two that live by the first stone
    await tab.eval("mythicMasters.journey.journal(true)");
    const page = "document.querySelector('#journalBody .doing')";
    await waitFor(tab, "the page", `${page}?.querySelectorAll("section").length === 5`, 30_000, "document.querySelector('#journalBody').innerText");
    expect(await tab.eval<string>(`${page}.querySelector(".k-rivals").textContent`)).toContain("The Second Opinion");
    for (const id of ["catch:teakettler", "catch:wampus-cat"]) {
      await tab.eval(`${page}.querySelector('[data-follow="${id}"]').click()`);
      await waitFor(tab, `${id} under Hunt`, `${page}.querySelector('.k-hunt [data-follow="${id}"]')?.getAttribute("aria-pressed") === "true"`, 10_000);
    }
    expect(await tab.eval<string>(`${page}.querySelector(".k-catch").textContent`)).toContain(WORDS.chasing); // not "I hold everything"
    await tab.eval("mythicMasters.journey.journal(false)");
    // walk to the sign: the second clue, and the ring
    const hunt = "mythicMasters.doing.state().tracks.find((t) => t.id === 'wampus-cat')";
    expect(await tab.eval(`${hunt}.ring ?? null`)).toBeNull();
    await stand(await tab.eval<{ x: number; z: number }>(`${hunt}.sign`));
    await waitFor(tab, "the ring", `(mythicMasters.director.skip(), mythicMasters.doing.state().follow?.ring?.r > 100)`, 30_000, hunt);
    await waitFor(tab, "the Book saying it drew one", `document.querySelector("#worldHud").textContent.includes(${JSON.stringify(WORDS.ringed)})`, 10_000, `document.querySelector("#worldHud").textContent`);
  } finally { chrome.stop(); vite.stop(); }
});

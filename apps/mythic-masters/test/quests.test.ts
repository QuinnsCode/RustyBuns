// What we are doing (#8482): the five kinds read off a new save, one in the middle and a finished one; following; a hunt
// from its first clue to its den; and what a finish opens. The journey plays the start of it in the running game.
import { expect, setDefaultTimeout, test } from "bun:test";
import { chromePath, launchChrome, load, openTab, startVite, waitFor } from "./chrome-kit.ts";
import { bind, bindEase, clearSection, loadJourney, newJourney, SECTIONS, TRACKED, TRAIL_REGIONS, wound, type Journey } from "../src/journey.ts";
import { next } from "../src/next.ts";
import { questDesk } from "../src/quest-desk.ts";
import { byKind, follow, followed, KINDS, markOf, metAt, openedSince, quests, readAt, WORDS } from "../src/quests.ts";
import { answer, crewFought, crewK, crewSpot, meetingsIn } from "../src/road.ts";
import { ROSTER } from "../src/roster.ts";
import { catchable, densOf, drop, found, SIGNS, start, trackedTo, trackOf } from "../src/world/tracks.ts";
import { bandAt, onTrailDen, pointAt, TRAILS, trailWilds } from "../src/world/trail.ts";

setDefaultTimeout(180_000); // slow: vite serves the game cold, then the world builds in headless Chrome
const fresh = () => newJourney(["hodag", "squonk", "agropelter"], 1000)!;
const STONE = TRAILS.get(1)!.stones[0]!;
const win = (j: Journey) => { j.party[0]!.xp += 20; };
const far = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
const at = (j: Journey) => byKind(quests(j), STONE);
/** Far enough back from the first stone for a hunt to have all three of its signs. */
const BACK = pointAt(TRAILS.get(1)!, TRAILS.get(1)!.stoneAt[0]! - 200);
/** A journey with every region before n walked, and `won` sections of n. */
const reached = (n: number, won: number) => {
  const j = fresh();
  for (const r of TRAIL_REGIONS) { if (r.n === n) break; j.cleared[r.n] = SECTIONS; }
  j.cleared[n] = won;
  return j;
};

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

test("after your first catch there is always something small in reach along the first two stretches (#8540)", () => {
  const t = TRAILS.get(1)!, j = fresh(), gaps: string[] = [];
  bind(j, "teakettler", 2);
  // no fights and no fences: what somebody can just walk up to
  for (let s = 0; s <= t.stoneAt[1]!; s += 25) {
    if (s > t.stoneAt[0]! && !j.cleared[1]) clearSection(j, 1, 0);
    const me = pointAt(t, s), near = byKind(quests(j), me).side[0]!, d = Math.round(far(near.at!, me));
    if (d > 310 || bandAt(near.at!.x, near.at!.z) > (j.cleared[1] ?? 0) + 1) gaps.push(`${s} m along: ${near.title} is ${d} m off`);
  }
  expect(gaps).toEqual([]);
  // from the second stone on, a chance meeting is left to chance
  clearSection(j, 1, 1);
  expect(quests(j).filter((q) => q.id.startsWith("side:meeting:"))).toEqual([]);
});

test("the first stone names a story just up the road, even when the bus comes too", () => {
  for (const early of [false, true]) {
    const j = fresh();
    if (early) win(j);
    const was = markOf(j);
    clearSection(j, 1, 0); win(j);
    const line = openedSince(was, j)!;
    expect(line).toContain("Biscuit is missing");
    expect(line.includes(WORDS.crewComes)).toBe(!early);
    expect(line).not.toMatch(/[{}]/);
  }
});

test("a chance meeting you follow is let go once you have had it, and is not pointed out while you stand by it", () => {
  const j = fresh(), [first] = meetingsIn(j, 1, false), id = "side:meeting:1:0";
  expect(follow(j, id, STONE)).toBe(true);
  expect(followed(j)).toMatchObject({ title: first!.m.who, at: { x: first!.at.x, z: first!.at.z } });
  expect(answer(j, first!.m, first!.m.replies[0]!.id)).not.toBeNull();
  metAt(j, 1, 0);
  expect(followed(j)).toBeUndefined();
  const listed = (me: { x: number; z: number }) => readAt(quests(j), j, me, 1).some((q) => q.id === id);
  expect([listed(first!.at), listed(STONE)]).toEqual([false, true]);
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
    const j = reached(g.n, 0), t = TRAILS.get(g.n)!, me = pointAt(t, t.stoneAt[0]! - 200);
    for (const { id } of catchable(j, g.n)) {
      expect([g.n, id, start(j, id, g.n, me)]).toEqual([g.n, id, true]);
      // begun close by, it starts with the signs it has no room for already counted; only then
      const { s0, den } = trackOf(j, id)!;
      expect([g.n, id, s0 > 0]).toEqual([g.n, id, far(den, me) < 52]);
      let was = Infinity;
      for (let s = s0; s <= SIGNS; s++) {
        const t = trackOf(j, id)!;
        expect([g.n, id, s, t.s, !!t.ring, !!t.sign]).toEqual([g.n, id, s, s, s > 0, s < SIGNS]);
        if (t.ring) {
          expect(t.ring.r).toBeLessThan(was);
          expect(far(t.ring, t.den)).toBeLessThan(t.ring.r);
          was = t.ring.r;
        }
        expect([g.n, id, s, trackedTo(j, id, t.den)]).toEqual([g.n, id, s, s > s0]);
        found(j, id);
      }
      expect(densOf(j, id, g.n).some((d) => d.den === trackOf(j, id)!.den.den)).toBe(true);
      expect(was).toBeLessThan(100);
    }
  }
  expect(bindEase(0.4, false, true)! - bindEase(0.4, false)!).toBeCloseTo(TRACKED);
  expect(bindEase(0.5, false, true)).toBeNull(); // no sooner
});

test("no sign leads away from the creature, in every region, from all along the trail (#8482)", () => {
  let hunts = 0;
  for (const g of TRAIL_REGIONS) for (const won of [0, 5, SECTIONS - 1]) {
    const t = TRAILS.get(g.n)!;
    for (let s = 0; s <= t.length; s += 300) {
      const me = pointAt(t, s);
      if (bandAt(me.x, me.z) > won + 1) continue; // past the fence
      const j = reached(g.n, won);
      for (const { id } of catchable(j, g.n)) {
        const led: string[] = [];
        start(j, id, g.n, me);
        for (let from: { x: number; z: number } = me, i = 0; i <= SIGNS; i++) {
          const h = trackOf(j, id)!, to = h.sign ?? h.den;
          if (far(to, h.den) >= far(from, h.den)) led.push(`${g.n} ${id} ${s} m along: sign ${i} is ${Math.round(far(to, h.den))} m from it, you were ${Math.round(far(from, h.den))}`);
          if (!h.sign) break;
          from = to; found(j, id);
        }
        expect(led).toEqual([]);
        hunts++;
      }
    }
  }
  expect(hunts).toBeGreaterThan(500);
});

test("a creature living by its section's stone is hunted there: a sign close by, something at each one, and a short walk", () => {
  for (const g of TRAIL_REGIONS) {
    const j = reached(g.n, SECTIONS - 1);
    for (const { id, k } of catchable(j, g.n)) {
      const me = TRAILS.get(g.n)!.stones[k]!, row = readAt(quests(j), j, me, g.n).find((q) => q.id === `catch:${id}`)!;
      // the one you can see from there is the one the Book means
      const seen = trailWilds(me.x, me.z, 0, 160).map(onTrailDen).filter((c) => c.id === id);
      expect([id, seen.some((c) => far(c, row.at!) < 25)]).toEqual([id, true]);
      start(j, id, g.n, me);
      let from: { x: number; z: number } = me, walk = 0;
      for (let h = trackOf(j, id)!, i = 0; ; h = trackOf(j, id)!, i++) {
        const to = h.sign ?? h.den;
        if (h.sign && !i) expect(far(h.sign, me)).toBeLessThan(60);
        if (h.sign) expect([id, h.marks.some((m) => m.x === to.x && m.z === to.z && m.prints.length > 3)]).toEqual([id, true]);
        walk += far(from, to); from = to;
        if (!h.sign) break;
        found(j, id);
      }
      expect(walk).toBeLessThan(300);
    }
  }
});

test("a hunt with no sign read starts again from where you tap it; a save from before hunts kept their start still leads there", () => {
  const j = fresh();
  start(j, "teakettler", 1, BACK);
  const first = trackOf(j, "teakettler")!.sign!;
  start(j, "teakettler", 1, STONE);
  expect(trackOf(j, "teakettler")!.sign).not.toEqual(first);
  const { den } = trackOf(j, "teakettler")!.den, old = loadJourney(JSON.stringify({ ...j, tracks: { teakettler: { n: 1, den, s: 0 } } }))!;
  for (let was = Infinity, h = trackOf(old, "teakettler")!; h.sign; h = trackOf(old, "teakettler")!) {
    expect(far(h.sign, h.den)).toBeLessThan(was);
    was = far(h.sign, h.den); found(old, "teakettler");
  }
  expect(old.tracks!.teakettler!.s).toBe(SIGNS);
});

test("tapping a catch makes it a hunt under the same id, and binding it ends the hunt", () => {
  const j = fresh();
  expect(follow(j, "catch:wampus-cat", BACK)).toBe(true);
  expect(followed(j)).toMatchObject({ id: "catch:wampus-cat", kind: "hunt", short: "Find the Wampus Cat's sign." });
  expect(followed(j)!.ring).toBeUndefined();
  found(j, "wampus-cat");
  expect(followed(loadJourney(JSON.stringify(j))!)!.ring!.r).toBeGreaterThan(100);
  bind(j, "wampus-cat", 3);
  expect(followed(j)).toBeUndefined();
});

test("somebody in a town who has nothing on the case has seen your beast, once; the case's own clue goes first", () => {
  const j = fresh(), said: string[] = [];
  let told: string | null = "a clue to the case";
  const desk = questDesk({ journey: () => j, pose: () => ({ ...BACK, region: 1 }), when: () => ({ now: 0, night: false }), saved: () => {}, say: (l) => said.push(l) });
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

test("a hunt that ends says so, once, and lets go of what it pointed at", () => {
  const j = fresh(), said: string[] = [];
  const desk = questDesk({ journey: () => j, pose: () => ({ ...BACK, region: 1 }), when: () => ({ now: 0, night: false }), saved: () => {}, say: (l) => said.push(l) });
  let now = 0;
  const stand = (free = true) => { for (let i = 0; i < 12; i++) desk.step(now += 600, free); };
  stand();
  desk.follow("catch:teakettler");
  stand(false); // the fight comes before you have stood still
  bind(j, "teakettler", 2); drop(j, "teakettler");
  stand(); stand();
  expect(said.filter((l) => l.includes("Teakettler hunt"))).toHaveLength(1);
  expect(j.follow).toBeUndefined();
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
    await stand(BACK);
    await tab.eval("mythicMasters.doing.follow('catch:wampus-cat'); mythicMasters.doing.follow('catch:wampus-cat')"); // let go, and asked for again from back here
    expect(await tab.eval(`${hunt}.ring ?? null`)).toBeNull();
    await stand(await tab.eval<{ x: number; z: number }>(`${hunt}.sign`));
    await waitFor(tab, "the ring", `(mythicMasters.director.skip(), mythicMasters.doing.state().follow?.ring?.r > 100)`, 30_000, hunt);
    await waitFor(tab, "the Book saying it drew one", `document.querySelector("#worldHud").textContent.includes(${JSON.stringify(WORDS.ringed)})`, 10_000, `document.querySelector("#worldHud").textContent`);
  } finally { chrome.stop(); vite.stop(); }
});

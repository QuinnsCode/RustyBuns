// Name tags near the edge of a phone (#8607, src/world/tag-place.ts): the whole name shows, and nothing slides over the map
// card or a round button. The rules on their own, then a leader stood at each side of the running game at 390 by 844.
import { expect, setDefaultTimeout, test } from "bun:test";
import { type Box, EDGE, tagAt } from "../src/world/tag-place.ts";
import { chromePath, launchChrome, load, openTab, startVite, waitFor } from "./chrome-kit.ts";

setDefaultTimeout(120_000); // slow: vite serves the game cold

const SCREEN = { w: 390, h: 844 }, TAG = { w: 160, h: 42 }, MAP: Box = { left: 224, top: 629, right: 380, bottom: 828 }, COG: Box = { left: 334, top: 12, right: 378, bottom: 56 }, RUN: Box = { left: 324, top: 540, right: 378, bottom: 594 };
const over = (x: number, y: number, c: Box) => Math.max(0, Math.min(x + TAG.w / 2, c.right) - Math.max(x - TAG.w / 2, c.left)) * Math.max(0, Math.min(y, c.bottom) - Math.max(y - TAG.h, c.top));

test("a tag away from the edges is not moved, even over a card; near one it slides in until the whole of it shows", () => {
  expect(tagAt(195, 400, TAG, SCREEN, [MAP])).toEqual({ x: 195, y: 400 });
  expect(tagAt(280, 700, TAG, SCREEN, [MAP])).toEqual({ x: 280, y: 700 });
  expect(tagAt(4, 400, TAG, SCREEN, [MAP])).toEqual({ x: TAG.w / 2 + EDGE, y: 400 });
  expect(tagAt(386, 400, TAG, SCREEN, [MAP])).toEqual({ x: 390 - TAG.w / 2 - EDGE, y: 400 });
});

test("sliding in never covers more of the map card or a round button than staying put did", () => {
  const cards = [MAP, COG, RUN], all = (x: number, y: number) => cards.reduce((n, c) => n + over(x, y, c), 0), worse: number[][] = [];
  for (let y = 1; y < 844; y += 3) for (let x = 0; x <= 390; x += 2) { const p = tagAt(x, y, TAG, SCREEN, cards); if (all(p.x, p.y) > all(x, y)) worse.push([x, y]); }
  expect(worse).toEqual([]);
  // over the map card by the right edge, it goes up past the button above the card too
  expect(tagAt(389, 660, TAG, SCREEN, cards)).toEqual({ x: 302, y: RUN.top - EDGE });
});

/** Runs in the page: 8 m from the leader, turns until they are almost off one side of the screen, and measures their tag. */
const LOOK = (side: number) => `(async () => {
  const m = mythicMasters, w = m.world, p = m.ladder.state().here.find((l) => l.id === "level"), frame = () => new Promise(requestAnimationFrame);
  const tag = () => [...document.querySelectorAll(".tag.t-rival")].find((t) => !t.hidden && t.textContent.includes("Horace Level"));
  const turn = async (a) => { const me = w.state(), dx = p.x - me.x, dz = p.z - me.z, c = Math.cos(a), s = Math.sin(a); w.face(me.x + dx * c - dz * s, me.z + dx * s + dz * c); m.director.skip(); for (let i = 0; i < 4; i++) await frame(); };
  w.teleport(p.x - 5.6, p.z + 5.6); m.director.cut();
  let a = 0; while (a < 1 && (await turn(${side} * a), tag())) a += 0.03;
  await turn(${side} * (a - 0.04));
  let r, was; do { was = r?.left; await frame(); r = tag()?.getBoundingClientRect(); } while (r && r.left !== was); // until it has stopped moving
  return r ? { turned: a > 0.1, left: r.left >= 0, right: r.right <= innerWidth } : null;
})()`;

test.skipIf(!chromePath())("at phone size a leader at either side of the screen has their whole name showing", async () => {
  const [chrome, vite] = await Promise.all([launchChrome(), startVite(new URL("..", import.meta.url).pathname)]);
  try {
    const tab = await openTab(chrome.cdp, SCREEN, true, true);
    await load(chrome.cdp, tab, new URL("/?world=1&a=hodag&draw=0&quality=low", vite.url).href, 3000);
    await waitFor(tab, "the world", "!!mythicMasters.world.state()", 60_000);
    await tab.eval("(() => { const m = mythicMasters; m.book.close(); m.director.cut(); m.world.peace(true); m.journey.goTo(1, 6); m.book.close(); m.director.cut(); })()");
    await waitFor(tab, "the leader", `mythicMasters.ladder.state().here.some((l) => l.id === "level")`, 20_000);
    for (const side of [-1, 1]) expect([side, await tab.eval<unknown>(LOOK(side))]).toEqual([side, { turned: true, left: true, right: true }]);
  } finally {
    chrome.stop(); vite.stop();
  }
});

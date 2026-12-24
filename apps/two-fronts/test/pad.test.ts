// A turn on a handheld console: a faked pad and nothing else, at 1280x720. The pad's focus must show at every step, and
// what must be read is at least 24 px and inside the middle 90 % of the screen.
import { afterAll, beforeAll, expect, setDefaultTimeout, test } from "bun:test";
import { fakePad } from "@rustybuns/game-controls";
import { chromePath, launchChrome, load, openTab, startVite, until as untilIn, type Tab } from "../../../scripts/chrome.ts";

setDefaultTimeout(30_000); // vite serves the game cold, then plays it in headless Chrome

const A = 0, B = 1, Y = 3, RB = 5, RT = 7, START = 9, RIGHT = 15;
let chrome: Awaited<ReturnType<typeof launchChrome>>, vite: Awaited<ReturnType<typeof startVite>>;
beforeAll(async () => { if (chromePath()) [chrome, vite] = await Promise.all([launchChrome(), startVite(new URL("..", import.meta.url).pathname)]); });
afterAll(() => { chrome?.stop(); vite?.stop(); });

/** The page with a pad plugged in before the game starts. */
const plugIn = async (path: string, first = ""): Promise<Tab> => {
  const tab = await openTab(chrome.cdp, { w: 1280, h: 720 }, false);
  await tab.call("Page.addScriptToEvaluateOnNewDocument", { source: `window.__pad = (${fakePad.toString()})();${first}` });
  await load(chrome.cdp, tab, vite.url + path);
  return tab;
};
/** The shared wait, given up before the test's own limit so that the step that never came is named, with what was in hand. */
const until = async (tab: Tab, expr: string, what = expr, waitMs = 10_000) => {
  try { await untilIn(tab, expr, what, waitMs); } catch (e) {
    throw new Error(`${what}; in hand: ${await tab.eval<string>(`document.activeElement?.outerHTML.slice(0, 160) + " | " + document.getElementById("modal-body").textContent.trim().slice(0, 160)`)}`, { cause: e });
  }
};
/** Down, some frames, up, some frames: the game has read it when this comes back. */
const tap = (tab: Tab, button: number) => tab.eval(`__pad.tap(${button}).then(() => 1)`);
/** Text that is too small or too near the screen's edge, and whether the control in hand is ringed and on screen. */
const look = (tab: Tab) => tab.eval<{ small: string[]; edge: string[]; ringed: boolean }>(`(() => {
  const top = ["#pause", ".gc-dialog", "#vote", "#modal"].map((s) => document.querySelector(s)).find((e) => e && !e.hidden && e.checkVisibility()) ?? document.body;
  const small = [], edge = [], walk = document.createTreeWalker(top, NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) {
    const n = walk.currentNode, p = n.parentElement, text = n.textContent.trim();
    if (!text || p.closest("title, style, script, defs, .beat") || !p.checkVisibility({ visibilityProperty: true, opacityProperty: true })) continue;
    const range = document.createRange(); range.selectNodeContents(n);
    let { left, top, right, bottom } = range.getBoundingClientRect();
    for (let q = p; q && q !== document.body; q = q.parentElement) if (getComputedStyle(q).overflowY !== "visible") {
      const c = q.getBoundingClientRect(); left = Math.max(left, c.left); top = Math.max(top, c.top); right = Math.min(right, c.right); bottom = Math.min(bottom, c.bottom);
    }
    if (right - left < 2 || bottom - top < 2 || bottom < 0 || top > innerHeight) continue;
    const m = p.closest("svg") ? p.getScreenCTM() : null, size = parseFloat(getComputedStyle(p).fontSize) * (m ? Math.hypot(m.a, m.b) : 1);
    if (size < 23.9) small.push(text.slice(0, 30) + " " + size.toFixed(1));
    if (left < innerWidth * 0.05 - 1 || right > innerWidth * 0.95 + 1 || top < innerHeight * 0.05 - 1 || bottom > innerHeight * 0.95 + 1) edge.push(text.slice(0, 30) + " " + [left, top, right, bottom].map(Math.round));
  }
  const el = document.activeElement, r = el.getBoundingClientRect(), s = getComputedStyle(el), hidden = el.matches("input");
  const drawn = el.closest("svg") ? true : parseFloat(s.outlineWidth) >= 3 && s.outlineStyle !== "none";
  return { small, edge, ringed: el !== document.body && document.documentElement.dataset.pad !== undefined && (hidden || drawn) && r.top >= 0 && r.bottom <= innerHeight };
})()`);
const clean = async (tab: Tab, where: string) => expect({ where, ...(await look(tab)) }).toEqual({ where, small: [], edge: [], ringed: true });

test.skipIf(!chromePath())("a pad alone starts a war in two presses, plays a whole turn and pauses", async () => {
  const tab = await plugIn("?seed=3"); // a war where the enemy attacks on turn 1, so the turn has its Answer step
  await until(tab, `!document.getElementById("modal").hidden`);
  const credits = `+document.querySelector(".topbar .res b").textContent`;
  await tap(tab, A); // Play
  await until(tab, `document.getElementById("modal").hidden && !!document.querySelector(".bank")`);
  const before = await tab.eval<number>(credits);
  await tap(tab, A); // the first troop or ship
  await until(tab, `${credits} < ${before}`, "credits spent");
  await clean(tab, "muster");

  await tap(tab, START);
  await until(tab, `!document.getElementById("pause").hidden`);
  await clean(tab, "pause");
  await tap(tab, B);
  await until(tab, `document.getElementById("pause").hidden`);

  await tap(tab, RT); // on to the cards
  await until(tab, `!!document.activeElement.closest(".market, .hand, .buy, .detail, .panel")`, "a card in hand");
  await clean(tab, "cards");

  const phase = (name: string) => until(tab, `!!document.querySelector(".phasebar .on")?.textContent.includes("${name}")`, name);
  await tap(tab, RB); await phase("Deploy");
  await clean(tab, "deploy");
  await tap(tab, RB); await phase("Armada");
  for (let i = 0; i < 5 && !(await tab.eval<boolean>(`document.activeElement.matches(".confirm")`)); i++) await tap(tab, A); // from, to, how many
  await clean(tab, "armada");
  await tap(tab, A); // send them
  await until(tab, `!!document.querySelector(".lane.order, .orders .o-row, [data-undo]")`, "the order on the map");
  await tap(tab, RB); await phase("Invasion");
  await tap(tab, RB); await phase("Battles");
  await clean(tab, "battles");

  await tap(tab, Y); // hand in the orders: they attack
  await until(tab, `document.activeElement.matches("[data-hold]")`, "the answer to their attack");
  await clean(tab, "answer");
  await tap(tab, Y); // hold, and end the turn
  await until(tab, `!document.getElementById("modal").hidden && /turn 1/i.test(document.getElementById("modal-body").textContent)`);
  await clean(tab, "turn report");
  await tap(tab, A);
  await until(tab, `document.getElementById("modal").hidden && /Turn 2/.test(document.querySelector(".banner").textContent)`);
  await clean(tab, "turn 2");
  expect(tab.noise.filter((n) => !/favicon/.test(n))).toEqual([]);
  await tab.close();
});

test.skipIf(!chromePath())("a won fight shakes the pad once, and the pad picks what comes next", async () => {
  // The fight runs but its 3D is not drawn: CI has no graphics card, and drawing was 23 of its 30 s. The page is all there.
  const undrawn = `for (const k of ["drawElements", "drawArrays", "drawElementsInstanced", "drawArraysInstanced"]) WebGL2RenderingContext.prototype[k] = () => {};`;
  const tab = await plugIn("?battle=1&world=forest&cutscenes=off&end=win", undrawn);
  await until(tab, `!document.getElementById("vote").hidden`, "the vote after the fight", 20_000);
  expect(await tab.eval<number>("__pad.rumbles.length")).toBe(1);
  await tap(tab, RIGHT);
  await clean(tab, "next match");
  await tab.close();
});

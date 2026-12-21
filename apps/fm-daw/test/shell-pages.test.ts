// The app shell (src/shell.ts) on the last pages that drew their own corners (#7278), in headless Chrome, signed out:
// Q Builder, Speakers, the decks, the course, a listen link, the front door's full map and its level select. Walking
// from one to the next, the logo and the You chip keep the same box, within 1px, under the same 64px bar,
// and each page's own content starts under it.
import { expect, setDefaultTimeout, test } from "bun:test";
import { load } from "../../../scripts/chrome.ts";
import { chrome, hasChrome, noDraws, openTab, useBrowser, vite, waitFor, SHELL_BOXES } from "./browser-kit.ts";
import { DOOR } from "../src/paths.ts";

setDefaultTimeout(300_000); // slow: vite serves seven pages cold
useBrowser();

// a local eqosys that isn't there, so every page shows the same signed-out chip
const NOBODY = `localStorage.setItem("qollab-studio.eqosys", "http://127.0.0.1:9")`;
// one menu top right (#7936): the You chip, the account (still offering Sign in) inside it, no cog
const BAR = "!!document.querySelector('.qs-shell #qs-you') && !document.querySelector('.qs-shell .qs-account, .qs-shell .qs-cog') && !!document.querySelector('#qs-you-panel .qs-account')?.textContent?.includes('Sign in')";
const top = (q: string) => `Math.round(document.querySelector(${JSON.stringify(q)}).getBoundingClientRect().top)`;

/** Each page, what says it has drawn, and its first box of its own (null: a full-screen page with nothing under the bar). */
const PAGES: { page: string; ready: string; first: string | null }[] = [
  { page: "builder.html", ready: "!!window.qbuilder && !!document.querySelector('.qs-panel .qs-candies') && !!document.querySelector('.qs-tools #q-scope')", first: ".qb-head" },
  { page: "speakers.html", ready: "!!window.qspeakers && !!document.querySelector('.qs-panel .qs-candies') && !!document.querySelector('.qs-tools #q-scope')", first: ".sp-tabs" },
  { page: "decks.html", ready: "!!window.qdecks && !!document.getElementById('q-scope')", first: "#start button" },
  { page: "course.html", ready: "!!document.querySelector('#course header') && document.querySelector('.qs-lm-words b').textContent === 'The course'", first: "#course header" },
  { page: "listen.html", ready: "!!document.getElementById('status')?.textContent && !!document.querySelector('.qs-tools #q-scope')", first: "main > small" },
  { page: `${DOOR.slice(1)}?map=1`, ready: "!!window.qdoor", first: null },
  { page: `${DOOR.slice(1)}?menu=1`, ready: "!!window.qmenu", first: null },
];

test.skipIf(!hasChrome)("the last pages wear the shared bar: the logo and the You chip stay in the same place from page to page", async () => {
  const tab = await openTab(chrome.cdp, { w: 1280, h: 800 }, false);
  await noDraws(tab); // the bars' boxes, not the pages' pictures
  await load(chrome.cdp, tab, `${vite.url}builder.html`, 0);
  await tab.eval(NOBODY);
  let first: number[][] | null = null;
  for (const p of PAGES) {
    await load(chrome.cdp, tab, `${vite.url}${p.page}`, 0);
    await waitFor(tab, p.page, `${p.ready} && ${BAR}`, 90_000);
    const boxes = await tab.eval<number[][]>(SHELL_BOXES);
    first ??= boxes;
    const off = first.map((b, i) => Math.max(...b.map((v, j) => Math.abs(v - boxes[i]![j]!))));
    expect(Math.max(...off), JSON.stringify({ page: p.page, first, boxes })).toBeLessThanOrEqual(1);
    expect(boxes[2]![3]).toBe(64);
    if (p.first) expect(await tab.eval<number>(top(p.first)), p.page).toBeGreaterThanOrEqual(64);
  }

  // the decks open under the bar, and the old round door button is gone: the logo is the way home
  await load(chrome.cdp, tab, `${vite.url}decks.html`, 0);
  await waitFor(tab, "the decks", "!!window.qdecks", 60_000);
  await tab.eval("qdecks.start()");
  await waitFor(tab, "the decks open", "!!document.querySelector('#dj header')?.getClientRects().length", 30_000);
  expect(await tab.eval<number>(top("#dj"))).toBe(64);
  expect(await tab.eval<boolean>("!document.getElementById('qs-back')")).toBe(true);

  // the front door's tabs, once you scroll off the field, stand under the bar, which goes solid
  await load(chrome.cdp, tab, `${vite.url}${DOOR.slice(1)}?map=1`, 0);
  await waitFor(tab, "the door", "!!window.qdoor", 60_000);
  await tab.eval(`qdoor.lane("event")`);
  await waitFor(tab, "the tabs", "document.body.classList.contains('scrolled')", 30_000);
  expect(await tab.eval<number>(top("#tabs"))).toBe(64);
  expect(await tab.eval<string>("getComputedStyle(document.querySelector('.qs-shell')).backgroundColor")).not.toBe("rgba(0, 0, 0, 0)");
});

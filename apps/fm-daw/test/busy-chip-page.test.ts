// The busy chip (#6939) in headless Chrome, on the desk: with the audio clock stubbed to run at half speed, the load
// reads high, the warning comes up after a few seconds, and the percent setting shows it as 100.0%. The desk's
// bar is the logo menu, so the chip stands in the bar itself, never in a closed menu, and the scope is Cmd+K's. The chip
// keeps its box while hidden, so it, Play, All off and You stay where they were through all of it. At a phone's width the
// chip is still in sight and on top of nothing.
import { expect, setDefaultTimeout, test } from "bun:test";
import { load, openTab } from "../../../scripts/chrome.ts";
import { chrome, hasChrome, useBrowser, vite, waitFor } from "./browser-kit.ts";

setDefaultTimeout(120_000); // vite serves the page cold
useBrowser("--autoplay-policy=no-user-gesture-required");

type Box = { x: number; y: number; w: number; h: number };
type Load = { load: number; warn: boolean; percent: boolean; shown: boolean; text: string };
const BOXES = `["#q-load", ".transport .play", ".desk-live .panic", "#qs-you"].map((q) => { const r = document.querySelector(q).getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; })`;
const SEEN = `document.getElementById("q-load").checkVisibility({ visibilityProperty: true })`;
// the clock the page reads runs at half the wall clock's speed: the sound falling behind, as on a busy machine
const SLOW_CLOCK = `(() => { const real = Object.getOwnPropertyDescriptor(BaseAudioContext.prototype, "currentTime").get;
  Object.defineProperty(AudioContext.prototype, "currentTime", { configurable: true, get() { return real.call(this) * 0.5; } }); return 1; })()`;

test.skipIf(!hasChrome)("a busy machine: the warning comes up, the load reads as a percent, and nothing moves", async () => {
  const tab = await openTab(chrome.cdp, { w: 1280, h: 720 });
  try {
    await load(chrome.cdp, tab, new URL("desk", vite.url).href, 0);
    await waitFor(tab, "the desk", "!!window.qscope && [...document.querySelectorAll('button')].some((b) => b.textContent.trim() === 'Start')", 60_000);
    await tab.eval("([...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Start').click(), 1)");
    const state = () => tab.eval<Load>("qscope.load()");
    expect(await state()).toMatchObject({ warn: false, shown: false });
    expect(await tab.eval<boolean>(SEEN)).toBe(false);
    const quiet = await tab.eval<Box[]>(BOXES);
    for (const b of quiet) expect(b.w).toBeGreaterThan(0);

    await tab.eval(SLOW_CLOCK);
    await waitFor(tab, "the busy warning", "qscope.load().warn && qscope.load().shown", 20_000, undefined, 250);
    expect((await state()).load).toBeGreaterThanOrEqual(0.8);
    const before = await tab.eval<Box[]>(BOXES);
    expect(await tab.eval<boolean>(SEEN)).toBe(true);
    expect(before).toEqual(quiet);

    await tab.eval("(document.getElementById('q-load').click(), 1)");
    expect(await state()).toMatchObject({ percent: true, shown: true, text: "100.0%" });
    expect(await tab.eval<Box[]>(BOXES)).toEqual(before);
    await tab.eval("(document.getElementById('q-load').click(), 1)"); // the setting back off for the next page
    expect((await state()).percent).toBe(false);
  } finally { await tab.close(); }
});

test.skipIf(!hasChrome)("at a phone's width the load is in sight in the bar, on top of nothing", async () => {
  const tab = await openTab(chrome.cdp, { w: 390, h: 844 }, false);
  try {
    await load(chrome.cdp, tab, new URL("desk", vite.url).href, 0);
    await tab.eval("(localStorage.setItem('qollab-studio:load-percent', '1'), 1)");
    await load(chrome.cdp, tab, new URL("desk", vite.url).href, 0);
    await waitFor(tab, "the desk", "!!window.qscope && qscope.load().shown && !!document.querySelector('.qs-faces #q-load') && !!document.querySelector('.desk-live .panic') && !!document.querySelector('.qs-shell #qs-you')", 60_000);
    expect(await tab.eval<boolean>(SEEN)).toBe(true);
    const row = await tab.eval<Box[]>(`[".qs-logo-menu", "#key-mode", "#q-load", ".desk-live .panic", "#qs-you"].map((q) => { const r = document.querySelector(q).getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; })`);
    row.forEach((b, i) => expect(b.x, JSON.stringify(row)).toBeGreaterThanOrEqual(i ? row[i - 1]!.x + row[i - 1]!.w : 0));
    expect(row.at(-1)!.x + row.at(-1)!.w).toBeLessThanOrEqual(390);
  } finally { await tab.close(); }
});

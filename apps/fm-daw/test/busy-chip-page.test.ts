// The busy chip (#6939) in headless Chrome, on the desk: with the audio clock stubbed to run at half speed, the load
// reads high, the warning comes up after a few seconds, and the percent setting shows it as 100.0%. In the shared bar a
// hidden chip takes no room (shell.css, #7312), so it has a box only once shown; the scope button beside it stays where
// it was through all of it, and the chip stays put from the warning to the percent.
import { expect, setDefaultTimeout, test } from "bun:test";
import { load, openTab } from "../../../scripts/chrome.ts";
import { chrome, hasChrome, useBrowser, vite, waitFor } from "./browser-kit.ts";

setDefaultTimeout(120_000); // vite serves the page cold
useBrowser("--autoplay-policy=no-user-gesture-required");

type Box = { x: number; y: number; w: number; h: number };
type Load = { load: number; warn: boolean; percent: boolean; shown: boolean; text: string };
const BOXES = `["q-load", "q-scope"].map((id) => { const r = document.getElementById(id).getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; })`;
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
    const [hidden, scope] = await tab.eval<Box[]>(BOXES);
    expect(hidden!.w).toBe(0);
    expect(scope!.w).toBeGreaterThan(0);

    await tab.eval(SLOW_CLOCK);
    await waitFor(tab, "the busy warning", "qscope.load().warn && qscope.load().shown", 20_000, undefined, 250);
    expect((await state()).load).toBeGreaterThanOrEqual(0.8);
    const before = await tab.eval<Box[]>(BOXES);
    expect(before[0]!.w).toBeGreaterThan(0);
    expect(before[1]).toEqual(scope!);

    await tab.eval("(document.getElementById('q-load').click(), 1)");
    expect(await state()).toMatchObject({ percent: true, shown: true, text: "100.0%" });
    expect(await tab.eval<Box[]>(BOXES)).toEqual(before);
    await tab.eval("(document.getElementById('q-load').click(), 1)"); // the setting back off for the next page
    expect((await state()).percent).toBe(false);
  } finally { await tab.close(); }
});

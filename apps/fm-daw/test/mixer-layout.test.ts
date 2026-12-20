// The Qone mixer as a control surface (src/dj/mixer-surface.ts, #7464): a DJ opens Edit layout on the mixer, drags
// channel 2's fader onto channel 3's, closes it, reloads, and the fader is where they put it, on top: a drag there moves
// channel 2, not channel 3 (#7507: a control dropped on one later in the page went under it).
// Then the guard: a mixer layout of the wrong shape is today's face, never a broken mixer.
import { expect, setDefaultTimeout, test } from "bun:test";
import { load } from "../../../scripts/chrome.ts";
import { chrome, hasChrome, openTab, useBrowser, vite, waitFor, warmPage } from "./browser-kit.ts";
import { MIXER } from "../src/dj/mixer-surface.ts";

setDefaultTimeout(30_000); // the decks page twice, as test/deck-layout.test.ts opens it
useBrowser("--autoplay-policy=no-user-gesture-required");
warmPage("decks.html", "!!window.qdecks");

type Box = { x: number; y: number; w: number; h: number };
const FADER = ".mx [data-signal='ch2-fader']";

test.skipIf(!hasChrome)("move channel 2's fader in Edit layout, reload: it stays where it was put and still moves the channel", async () => {
  const tab = await openTab(chrome.cdp, { w: 1440, h: 1000 });
  const page = <T>(expr: string) => tab.eval<T>(`(async () => (${expr}))()`);
  // each wait gets its own short limit, well under the test's 30 s, so a stall (a reload whose load never fires, #7504)
  // fails naming its step instead of eating the whole budget (load waits 60 s, waitFor 30 s by default)
  const STEP = 10_000; // vite compiled the page before the test (warmPage)
  const until = (what: string, expr: string, ms = STEP) => waitFor(tab, what, expr, ms);
  const mouse = (type: string, x: number, y: number) => tab.call("Input.dispatchMouseEvent", { type, x, y, button: "left", buttons: type === "mouseReleased" ? 0 : 1, clickCount: 1 });
  const box = (sel: string) => page<Box>(`(() => { const b = document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height }; })()`);
  const click = async (sel: string) => { const b = await box(sel); await mouse("mousePressed", b.x + b.w / 2, b.y + b.h / 2); await mouse("mouseReleased", b.x + b.w / 2, b.y + b.h / 2); };
  const fader = (ch = 1) => page<number>(`qdecks.state().channels[${ch}].fader`);
  const open = async () => {
    await load(chrome.cdp, tab, `${vite.url}/decks.html`, 0, STEP);
    await until("the decks", "!!window.qdecks");
    await page("qdecks.start()");
    await until("the mixer's face", `!!document.querySelector("${FADER}")`);
  };

  await load(chrome.cdp, tab, `${vite.url}/decks.html`, 0, STEP);
  await page("localStorage.removeItem('qdj.mixer-layout')");
  await open();
  // the face's scale (screen px per face px): it follows the room the mixer has, so the test moves and measures in face px
  const scale = () => page<number>(`document.querySelector(".mx .dj-face").getBoundingClientRect().width / ${MIXER.w}`);
  // where the fader sits on the face (face px), so the mixer's scroll and scale don't count
  const onFace = async () => { const [a, f, k] = [await box(FADER), await box(".mx .dj-face"), await scale()]; return { x: (a.x - f.x) / k, y: (a.y - f.y) / k }; };
  const def = MIXER.defaults.find((s) => s.signal === "ch2-fader")!, DX = MIXER.defaults.find((s) => s.signal === "ch3-fader")!.x - def.x;
  const kept = `qdecks.mixerLayout().find((s) => s.signal === "ch2-fader")`;
  const was = await onFace(), level = await fader(), three = await fader(2);

  // Edit layout: the fader's grip takes the press (the fader doesn't move), and the drag takes it right onto channel 3's fader
  await click(".mx .dj-edit");
  expect(await page<boolean>("qdecks.editMixer()")).toBe(true);
  // the mixer scrolls, and Edit layout's tray can refit the face a frame later: bring the fader into view and press
  // only once it has stopped moving for two frames and its grip is what's under the hand
  await page(`document.querySelector("${FADER}").scrollIntoView({ block: "center" })`);
  await until("channel 2's grip still and under the hand", `(async () => {
    const e = document.querySelector("${FADER}"), r = () => JSON.stringify(e.getBoundingClientRect());
    const a = r(); await new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)));
    const b = e.getBoundingClientRect();
    return a === r() && !!document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2)?.closest("${FADER} .dj-grip");
  })()`);
  const here = await box(FADER), at = { x: here.x + here.w / 2, y: here.y + here.h / 2 }, k = await scale();
  // DX face px right, in screen px at this scale
  await mouse("mousePressed", at.x, at.y);
  for (let i = 1; i <= 6; i++) await mouse("mouseMoved", at.x + (DX / 6) * k * i, at.y);
  await mouse("mouseReleased", at.x + DX * k, at.y);
  expect(await fader()).toBe(level);
  await waitFor(tab, "the move kept in the layout", `${kept}.x > ${def.x + DX - 10}`, STEP,
    `({ kept: ${kept}, scale: document.querySelector(".mx .dj-face").getBoundingClientRect().width / ${MIXER.w}, under: document.elementFromPoint(${at.x}, ${at.y})?.className, editing: qdecks.editMixer(), left: document.querySelector("${FADER}").style.left })`);
  await click(".mx .dj-edit");
  expect(await page<boolean>("qdecks.editMixer()")).toBe(false);

  // after a reload it's still there, kept in the layout, and a drag down it turns channel 2 down, channel 3 not at all
  await open();
  const moved = await onFace();
  expect(moved.x - was.x).toBeCloseTo(DX, -1);
  expect(moved.y - was.y).toBeCloseTo(0, -1);
  expect(await page<number>(`${kept}.x`)).toBeGreaterThan(def.x + DX - 10);
  await page(`document.querySelector("${FADER}").scrollIntoView({ block: "center" })`);
  const now = await box(FADER);
  const cx = now.x + now.w / 2, top = now.y + 10;
  await mouse("mousePressed", cx, top);
  for (let i = 1; i <= 6; i++) await mouse("mouseMoved", cx, top + 30 * i);
  await mouse("mouseReleased", cx, top + 180);
  await until("channel 2 turned down", `qdecks.state().channels[1].fader < ${level - 0.2}`);
  expect(await fader(2)).toBe(three);
});

// #7470: on a short laptop the mixer's room is about square, and the tall face (486 × 716) drew at 0.62 there. A fresh
// mixer takes the short default and fills the room; a layout someone saved stays as they left it; Reset is short again.
test.skipIf(!hasChrome)("on a 1280 × 720 laptop the mixer fills its room, and a saved layout stays as it was", async () => {
  const tab = await openTab(chrome.cdp, { w: 1280, h: 720 });
  const page = <T>(expr: string) => tab.eval<T>(`(async () => (${expr}))()`);
  const STEP = 10_000, COLD = 20_000;
  const open = async (ms = STEP) => {
    await load(chrome.cdp, tab, `${vite.url}/decks.html`, 0, ms);
    await waitFor(tab, "the decks", "!!window.qdecks", STEP);
    await page("qdecks.start()");
    await waitFor(tab, "the mixer's face", `!!document.querySelector("${FADER}")`, STEP);
  };
  /** Screen px per mixer px, and the face's height in mixer px. */
  const face = () => page<{ k: number; h: number }>(`(() => { const f = document.querySelector(".mx .dj-face"), b = f.getBoundingClientRect(); return { k: b.width / ${MIXER.w}, h: f.offsetHeight }; })()`);
  const click = (sel: string) => page(`document.querySelector("${sel}").click()`);

  await load(chrome.cdp, tab, `${vite.url}/decks.html`, 0, COLD);
  await page("localStorage.removeItem('qdj.mixer-layout')");
  await open();
  const fresh = await face();
  expect(fresh.k).toBeGreaterThan(0.78); // the EQ in one line down is taller: 0.8 here, where the tall face drew at 0.62
  expect(fresh.h).toBeLessThan(MIXER.h);

  // each channel's trim and EQ in one line down, and no knob on another (the two-a-row EQ the owner sent back)
  const pots = await page<{ x: number; y: number; w: number }[]>(`["trim", "high", "hi-mid", "lo-mid", "low"].map((k) => { const r = document.querySelector(".mx [data-signal='ch2-" + k + "'] .mx-dial").getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y, w: r.width }; })`);
  for (const [i, p] of pots.entries()) {
    expect(p.x).toBeCloseTo(pots[0]!.x, 0);
    if (i) expect(p.y).toBeGreaterThan(pots[i - 1]!.y + pots[i - 1]!.w);
  }

  // a layout someone saved from the tall face: it stays the tall face, their fader where they put it
  const saved = MIXER.place(MIXER.defaults, "ch2-fader", { x: 20, y: 400, w: 24, h: 286 });
  await page(`localStorage.setItem('qdj.mixer-layout', ${JSON.stringify(JSON.stringify(saved))})`);
  await open();
  expect((await face()).h).toBe(MIXER.h);
  expect(await page<string>(`document.querySelector("${FADER}").style.top`)).toBe("400px");

  // a knob pulled bigger in Edit layout is a bigger knob, not a bigger box round the same one
  const big = MIXER.place(MIXER.defaults, "master", { x: 424, y: 170, w: 56, h: 60 });
  await page(`localStorage.setItem('qdj.mixer-layout', ${JSON.stringify(JSON.stringify(big))})`);
  await open();
  expect(await page<number>(`document.querySelector(".mx [data-signal='master'] .mx-dial").offsetWidth`)).toBe(44);

  // Reset brings the default back, drawn short in this room again
  await click(".mx .dj-edit");
  await click(".mx .dj-edit-reset");
  await waitFor(tab, "the short face back", `document.querySelector(".mx .dj-face").offsetHeight < ${MIXER.h}`, STEP);
  expect((await face()).k).toBeGreaterThan(0.78);
});

test("a fader moved on the mixer reads back where it was put, its 8 px meters and all", () => {
  const moved = MIXER.place(MIXER.defaults, "ch2-fader", { x: 226, y: 426, w: 24, h: 286 });
  expect(MIXER.layoutOf(moved).find((s) => s.signal === "ch2-fader")).toEqual({ signal: "ch2-fader", x: 226, y: 426, w: 24, h: 286 });
});

test("a mixer layout of the wrong shape reads as today's face; a signal twice keeps the first", () => {
  expect(MIXER.layoutOf({ signal: "ch1-fader" })).toEqual(MIXER.defaults);
  expect(MIXER.layoutOf([{ signal: "play", x: 0, y: 0, w: 20, h: 20 }])).toEqual(MIXER.defaults);
  expect(MIXER.layoutOf([{ signal: "master", x: 1, y: 2, w: 30, h: 30 }, { signal: "master", x: 9, y: 9, w: 30, h: 30 }])).toEqual([{ signal: "master", x: 1, y: 2, w: 30, h: 30 }]);
});

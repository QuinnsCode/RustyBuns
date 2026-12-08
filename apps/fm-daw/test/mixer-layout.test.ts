// The Qone mixer as a control surface (src/dj/mixer-surface.ts, #7464): a DJ opens Edit layout on the mixer, drags
// channel 2's fader across the face, closes it, reloads, and the fader is where they put it and still moves channel 2.
// Then the guard: a mixer layout of the wrong shape is today's face, never a broken mixer.
import { expect, setDefaultTimeout, test } from "bun:test";
import { load } from "../../../scripts/chrome.ts";
import { chrome, hasChrome, openTab, useBrowser, vite, waitFor } from "./browser-kit.ts";
import { MIXER } from "../src/dj/mixer-surface.ts";

setDefaultTimeout(30_000); // the decks page twice, as test/deck-layout.test.ts opens it
useBrowser("--autoplay-policy=no-user-gesture-required");

type Box = { x: number; y: number; w: number; h: number };
const FADER = ".mx [data-signal='ch2-fader']";

test.skipIf(!hasChrome)("move channel 2's fader in Edit layout, reload: it stays where it was put and still moves the channel", async () => {
  const tab = await openTab(chrome.cdp, { w: 1440, h: 1000 });
  const page = <T>(expr: string) => tab.eval<T>(`(async () => (${expr}))()`);
  // each wait gets its own short limit, well under the test's 30 s, so a stall (a reload whose load never fires, #7504)
  // fails naming its step instead of eating the whole budget (load waits 60 s, waitFor 30 s by default)
  const STEP = 10_000, COLD = 20_000; // the first load may wait on vite compiling the page
  const until = (what: string, expr: string, ms = STEP) => waitFor(tab, what, expr, ms);
  const mouse = (type: string, x: number, y: number) => tab.call("Input.dispatchMouseEvent", { type, x, y, button: "left", buttons: type === "mouseReleased" ? 0 : 1, clickCount: 1 });
  const box = (sel: string) => page<Box>(`(() => { const b = document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height }; })()`);
  const click = async (sel: string) => { const b = await box(sel); await mouse("mousePressed", b.x + b.w / 2, b.y + b.h / 2); await mouse("mouseReleased", b.x + b.w / 2, b.y + b.h / 2); };
  const fader = () => page<number>("qdecks.state().channels[1].fader");
  const open = async () => {
    await load(chrome.cdp, tab, `${vite.url}/decks.html`, 0, STEP);
    await until("the decks", "!!window.qdecks");
    await page("qdecks.start()");
    await until("the mixer's face", `!!document.querySelector("${FADER}")`);
  };

  await load(chrome.cdp, tab, `${vite.url}/decks.html`, 0, COLD);
  await page("localStorage.removeItem('qdj.mixer-layout')");
  await open();
  // the face's scale (screen px per face px): it follows the room the mixer has, so the test moves and measures in face px
  const scale = () => page<number>(`document.querySelector(".mx .dj-face").getBoundingClientRect().width / ${MIXER.w}`);
  // where the fader sits on the face (face px), so the mixer's scroll and scale don't count
  const onFace = async () => { const [a, f, k] = [await box(FADER), await box(".mx .dj-face"), await scale()]; return { x: (a.x - f.x) / k, y: (a.y - f.y) / k }; };
  const def = MIXER.defaults.find((s) => s.signal === "ch2-fader")!;
  const kept = `qdecks.mixerLayout().find((s) => s.signal === "ch2-fader")`;
  const was = await onFace(), level = await fader();

  // Edit layout: the fader's grip takes the press (the fader doesn't move), and the drag takes it 60 px right, 40 down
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
  // every pointer event the page sees from here, so a drag that moves nothing says which event never came
  await page(`(() => { window.__ev = []; for (const t of ["pointerdown", "pointermove", "pointerup", "pointercancel", "gotpointercapture", "lostpointercapture"]) document.addEventListener(t, (e) => { if (window.__ev.length < 24) window.__ev.push(\`\${t} \${e.target.className || e.target.tagName} \${e.target.closest?.("[data-signal]")?.dataset.signal ?? ""} \${e.defaultPrevented ? "prevented" : ""}\`); }, true); })()`);
  // 60 face px right, 40 down, in screen px at this scale
  await mouse("mousePressed", at.x, at.y);
  for (let i = 1; i <= 6; i++) await mouse("mouseMoved", at.x + 10 * k * i, at.y + (40 / 6) * k * i);
  await mouse("mouseReleased", at.x + 60 * k, at.y + 40 * k);
  expect(await fader()).toBe(level);
  await waitFor(tab, "the move kept in the layout", `${kept}.x > ${def.x + 40}`, STEP,
    `({ kept: ${kept}, scale: document.querySelector(".mx .dj-face").getBoundingClientRect().width / ${MIXER.w}, under: document.elementFromPoint(${at.x}, ${at.y})?.className, editing: qdecks.editMixer(), left: document.querySelector("${FADER}").style.left, events: window.__ev })`);
  await click(".mx .dj-edit");
  expect(await page<boolean>("qdecks.editMixer()")).toBe(false);

  // after a reload it's still there, kept in the layout, and a drag down the fader turns channel 2 down
  await open();
  const moved = await onFace();
  expect(moved.x - was.x).toBeCloseTo(60, -1);
  expect(moved.y - was.y).toBeCloseTo(40, -1);
  expect(await page<number>(`${kept}.x`)).toBeGreaterThan(def.x + 40);
  await page(`document.querySelector("${FADER}").scrollIntoView({ block: "center" })`);
  const now = await box(FADER);
  const cx = now.x + now.w / 2, top = now.y + 10;
  await mouse("mousePressed", cx, top);
  for (let i = 1; i <= 6; i++) await mouse("mouseMoved", cx, top + 30 * i);
  await mouse("mouseReleased", cx, top + 180);
  await until("channel 2 turned down", `qdecks.state().channels[1].fader < ${level - 0.2}`);
});

test("a mixer layout of the wrong shape reads as today's face; a signal twice keeps the first", () => {
  expect(MIXER.layoutOf({ signal: "ch1-fader" })).toEqual(MIXER.defaults);
  expect(MIXER.layoutOf([{ signal: "play", x: 0, y: 0, w: 20, h: 20 }])).toEqual(MIXER.defaults);
  expect(MIXER.layoutOf([{ signal: "master", x: 1, y: 2, w: 30, h: 30 }, { signal: "master", x: 9, y: 9, w: 30, h: 30 }])).toEqual([{ signal: "master", x: 1, y: 2, w: 30, h: 30 }]);
});

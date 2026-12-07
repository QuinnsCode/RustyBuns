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
  const until = (what: string, expr: string, ms?: number) => waitFor(tab, what, expr, ms);
  const mouse = (type: string, x: number, y: number) => tab.call("Input.dispatchMouseEvent", { type, x, y, button: "left", buttons: type === "mouseReleased" ? 0 : 1, clickCount: 1 });
  const box = (sel: string) => page<Box>(`(() => { const b = document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height }; })()`);
  const click = async (sel: string) => { const b = await box(sel); await mouse("mousePressed", b.x + b.w / 2, b.y + b.h / 2); await mouse("mouseReleased", b.x + b.w / 2, b.y + b.h / 2); };
  const fader = () => page<number>("qdecks.state().channels[1].fader");
  const open = async () => {
    await load(chrome.cdp, tab, `${vite.url}/decks.html`, 0);
    await until("the decks", "!!window.qdecks");
    await page("qdecks.start()");
    await until("the mixer's face", `!!document.querySelector("${FADER}")`);
  };

  await load(chrome.cdp, tab, `${vite.url}/decks.html`, 0);
  await page("localStorage.removeItem('qdj.mixer-layout')");
  await open();
  const was = await box(FADER), level = await fader();

  // Edit layout: the fader's grip takes the press (the fader doesn't move), and the drag takes it 60 px right, 40 down
  await click(".mx .dj-edit");
  expect(await page<boolean>("qdecks.editMixer()")).toBe(true);
  const at = { x: was.x + was.w / 2, y: was.y + was.h / 2 };
  await mouse("mousePressed", at.x, at.y);
  for (let i = 1; i <= 6; i++) await mouse("mouseMoved", at.x + 10 * i, at.y + (40 / 6) * i);
  await mouse("mouseReleased", at.x + 60, at.y + 40);
  expect(await fader()).toBe(level);
  await click(".mx .dj-edit");
  expect(await page<boolean>("qdecks.editMixer()")).toBe(false);

  // after a reload it's still there, kept in the layout, and a drag down the fader turns channel 2 down
  await open();
  const now = await box(FADER);
  expect(now.x - was.x).toBeCloseTo(60, -1);
  expect(now.y - was.y).toBeCloseTo(40, -1);
  const def = MIXER.defaults.find((s) => s.signal === "ch2-fader")!;
  const kept = (await page<{ signal: string; x: number }[]>("qdecks.mixerLayout()")).find((s) => s.signal === "ch2-fader")!;
  expect(kept.x).toBeGreaterThan(def.x + 40);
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

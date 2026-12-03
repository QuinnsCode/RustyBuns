// The decks' mixer in headless Chrome (scripts/chrome.ts) on /decks.html, a DJ's first minute on it: deck A plays
// into channel 2 and out of the master; a wheel turn on channel 2's LOW knob kills the bass and a double-click puts it
// back; filter 1 assigned and swept shut all but silences the channel; the crossfader slammed to Y drops A (on X) out of the
// master until its assign goes to THRU. On a phone the booth doesn't scroll sideways, both filters' sweep knobs are on screen,
// and the A tab swings the carousel over to deck A with its whole platter in view.
import { expect, setDefaultTimeout, test } from "bun:test";
import { load } from "../../../scripts/chrome.ts";
import { chrome, hasChrome, openTab, useBrowser, vite, waitFor } from "./browser-kit.ts";

setDefaultTimeout(120_000); // vite serves the decks page cold, then plays audio in headless Chrome
useBrowser("--autoplay-policy=no-user-gesture-required");

test.skipIf(!hasChrome)("deck A through channel 2: kill, filter, crossfader assign; both filters in reach on a phone", async () => {
  const tab = await openTab(chrome.cdp, { w: 1280, h: 860 });
  await load(chrome.cdp, tab, `${vite.url}/decks.html`, 0);
  const page = <T>(expr: string) => tab.eval<T>(`(async () => (${expr}))()`);
  const until = (what: string, expr: string, ms?: number) => waitFor(tab, what, expr, ms, "window.qdecks?.state()");
  /** The loudest a meter reads over 400 ms: `which` is "channels[1]" or "master[0]". */
  const loudest = (which: string) => page<number>(`(async () => { let m = 0; for (let i = 0; i < 20; i++) { m = Math.max(m, qdecks.state().meters.${which}); await new Promise((r) => setTimeout(r, 20)); } return m; })()`);
  const centre = (sel: string) => page<{ x: number; y: number }>(`(() => { const b = document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; })()`);

  await until("the decks", "!!window.qdecks");
  await page("qdecks.start()");
  await until("the demo tracks on", "qdecks.state().decks.every((d) => d.name)");
  const s0 = await page<{ channels: { xf: string }[] }>("qdecks.state()");
  expect(s0.channels.map((c) => c.xf)).toEqual(["off", "x", "y", "off"]);
  // a laptop screen holds the whole booth without scrolling: both PLAY buttons and both filters' sweeps in view
  const inView = await page<boolean[]>(`[...document.querySelectorAll(".dj-play, .mx-l .mx-dial")].map((e) => { const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; })`);
  expect(inView).toEqual([true, true, true, true]);
  await page("qdecks.play(0)");
  // the demo track is 60 s and a slow CI runner takes longer than that to get through this page (#6102): a loop keeps A playing
  await page("qdecks.loop(0, 16)");
  await until("A looping", "!!qdecks.state().decks[0].loop");
  await until("A in channel 2 and the master", "qdecks.state().meters.channels[1] > 0.05 && qdecks.state().meters.master[0] > 0.05");
  expect(await loudest("channels[2]")).toBeLessThan(0.01); // B isn't playing

  // the LOW knob on channel 2, by the wheel: down to a kill; a double-click puts it back to the middle
  const low = await centre('.mx-dial[aria-label^="LOW:"][aria-label$="channel 2"]');
  for (let i = 0; i < 45; i++) await tab.call("Input.dispatchMouseEvent", { type: "mouseWheel", x: low.x, y: low.y, deltaX: 0, deltaY: 100 });
  expect(await page<number>("qdecks.state().channels[1].low")).toBe(-1);
  for (const clickCount of [1, 2]) for (const type of ["mousePressed", "mouseReleased"]) await tab.call("Input.dispatchMouseEvent", { type, x: low.x, y: low.y, button: "left", clickCount });
  await until("LOW back in the middle", "qdecks.state().channels[1].low === 0");

  // filter 1 on channel 2, a low-pass swept all the way down: the channel drops to under a quarter, and comes back off
  const open = await loudest("channels[1]");
  await page(`(qdecks.assignFilter(1, 1), qdecks.filter(0, { on: true, types: ["lp"], freq: 0, res: 0 }))`);
  await until("the low-pass shut", "qdecks.state().filters[0].on");
  await Bun.sleep(200);
  expect(await loudest("channels[1]")).toBeLessThan(open / 4);
  await page("qdecks.filter(0, { on: false })");
  await until("the filter off", "qdecks.state().meters.channels[1] > 0.05");

  // the crossfader to Y: A (on X) leaves the master; on THRU it's back whatever the crossfader says
  await page("qdecks.cross(1)");
  await Bun.sleep(200);
  expect(await loudest("master[0]")).toBeLessThan(0.01);
  await page(`qdecks.assignX(1, "off")`);
  await until("A back in the master on THRU", "qdecks.state().meters.master[0] > 0.05");
  await until("THRU lit on channel 2 (the face draws on the next frame)", `document.querySelector(".mx-strip:nth-child(2) .mx-x button:nth-child(2)").classList.contains("on")`);
  // a press on the switch's slot, not its words, flips it to that end: left X, right Y
  const slot = (dx: number) => page(`(() => { const s = document.querySelector(".mx-strip:nth-child(2) .mx-x"), r = s.getBoundingClientRect(), at = { pointerId: 5, clientX: r.left + r.width / 2 + ${dx}, clientY: r.top + 6, bubbles: true }; s.dispatchEvent(new PointerEvent("pointerdown", at)); s.dispatchEvent(new PointerEvent("pointerup", at)); return true; })()`);
  await slot(-10);
  await until("X lit after a press on the slot's left", `document.querySelector(".mx-strip:nth-child(2) .mx-x button:nth-child(1)").classList.contains("on")`);
  await slot(10);
  await until("Y lit after a press on the slot's right", `document.querySelector(".mx-strip:nth-child(2) .mx-x button:nth-child(3)").classList.contains("on")`);

  // a phone: the mixer takes the width (its strips scroll inside it if they must), the booth never sideways
  const phone = await openTab(chrome.cdp, { w: 390, h: 844 }, true);
  await load(chrome.cdp, phone, `${vite.url}/decks.html`, 0);
  await waitFor(phone, "the decks on a phone", "window.qdecks");
  await phone.eval("qdecks.start()");
  await Bun.sleep(300);
  const fit = await phone.eval<{ dj: number; djW: number; freq: number[][] }>(`(() => { const d = document.getElementById("dj"); return { dj: d.scrollWidth, djW: d.clientWidth, freq: [...document.querySelectorAll(".mx-l .mx-dial")].map((k) => { const r = k.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.right)]; }) }; })()`);
  expect(fit.dj).toBeLessThanOrEqual(fit.djW + 1);
  expect(fit.freq.length).toBe(2);
  for (const [l, r] of fit.freq) { expect(l).toBeGreaterThanOrEqual(0); expect(r).toBeLessThanOrEqual(390); }
  // the phone's carousel opens on the mixer; the A tab brings deck A's platter across, whole on the screen
  expect(await phone.eval<number | null>("qdecks.state().carousel")).toBe(1);
  await phone.eval(`document.querySelector('.dj-tabs button[aria-label="Deck A"]').click()`);
  await waitFor(phone, "deck A across the screen", "document.querySelector('.dj-row').scrollLeft < 1", 5000);
  expect(await phone.eval<number | null>("qdecks.state().carousel")).toBe(0);
  const wheel = await phone.eval<number[]>(`(() => { const r = document.querySelector(".dj-a .dj-wheel").getBoundingClientRect(); return [Math.round(r.left), Math.round(r.right), Math.round(r.width)]; })()`);
  expect(wheel[0]).toBeGreaterThanOrEqual(0); expect(wheel[1]).toBeLessThanOrEqual(390); expect(wheel[2]).toBeGreaterThan(250);
});

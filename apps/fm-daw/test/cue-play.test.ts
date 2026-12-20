// CUE and PLAY on a deck (src/dj/cue-play.ts), in headless Chrome: a track of your own with a cue point partway in,
// played, cued, and PLAY pressed for as long as a hand presses it. The owner lost that press again and again: PLAY
// waited for a click, and its icon was redrawn under the pointer. Then CUE held, let go, slid onto PLAY, and held with
// one finger while another taps PLAY. The rules: CUE playing goes back to the mark and stops; held, it plays until it's
// let go; PLAY after or during either plays.
import { expect, setDefaultTimeout, test } from "bun:test";
import { load } from "../../../scripts/chrome.ts";
import { chrome, hasChrome, openTab, useBrowser, vite, waitFor } from "./browser-kit.ts";

setDefaultTimeout(120_000); // vite serves the decks page cold, then plays audio in headless Chrome
useBrowser("--autoplay-policy=no-user-gesture-required");

interface Deck { name: string | null; playing: boolean; pos: number; cue: number }
/** How long a hand is down on a button, ms: many frames, so anything redrawn under it has been. */
const HAND_MS = 120;

test.skipIf(!hasChrome)("load a track, set a cue, play it, CUE, PLAY: it plays; and PLAY takes over a held CUE", async () => {
  const tab = await openTab(chrome.cdp, { w: 1280, h: 900 });
  await load(chrome.cdp, tab, `${vite.url}/decks.html`, 0);
  const page = <T>(expr: string) => tab.eval<T>(`(async () => (${expr}))()`);
  const until = (what: string, expr: string) => waitFor(tab, what, expr, undefined, "window.qdecks?.state()?.decks");
  const deck = () => page<Deck>("qdecks.state().decks[0]");
  const mouse = (type: string, [x, y]: [number, number]) => tab.call("Input.dispatchMouseEvent", { type, x, y, button: "left", buttons: type === "mouseReleased" ? 0 : 1, clickCount: 1 });
  const centre = (sel: string) => page<[number, number]>(`(() => { const b = document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2]; })()`);
  const press = async (at: [number, number]) => { await mouse("mousePressed", at); await Bun.sleep(HAND_MS); await mouse("mouseReleased", at); };
  const plays = (what: string) => until(what, "(() => { const d = qdecks.state().decks[0]; return d.playing && d.pos > d.cue + 0.3; })()");
  /** Stopped on the mark, and still there a moment later. */
  const onTheMark = async () => { await Bun.sleep(200); const d = await deck(); expect(d).toMatchObject({ playing: false, pos: d.cue }); expect(d.cue).toBeCloseTo(mark, 2); };

  await until("the decks", "!!window.qdecks");
  await page("qdecks.start()");
  // 20 s of a kick twice a second, as a WAV
  await page(`(async () => { const sr = 22050, n = sr * 20, v = new DataView(new ArrayBuffer(44 + n * 2)), s = (o, t) => [...t].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
    s(0, "RIFF"); v.setUint32(4, 36 + n * 2, true); s(8, "WAVEfmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, sr, true); v.setUint32(28, sr * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); s(36, "data"); v.setUint32(40, n * 2, true);
    for (let i = 0; i < n; i++) { const t = (i / sr) % 0.5; v.setInt16(44 + i * 2, Math.sin(380 * t) * Math.exp(-12 * t) * 25000, true); }
    await qdecks.load(0, "mine.wav", [...new Uint8Array(v.buffer)]); return true; })()`);
  const cue = await centre(".dj-a .dj-cue"), play = await centre(".dj-a .dj-play");

  // a cue point partway in: stopped there, press CUE
  await page("(qdecks.quantize(false), qdecks.press(0, 'seek', 0.3))");
  await press(cue);
  const mark = (await deck()).cue;
  expect(mark).toBeGreaterThan(4);
  await onTheMark();

  // play, CUE, PLAY, with the icon redrawn under each press of PLAY
  await page(`(setInterval(() => { const b = document.querySelector(".dj-a .dj-play"); b.innerHTML = b.innerHTML; }, 16), true)`);
  await press(play);
  await plays("the first PLAY");
  for (const round of [1, 2, 3]) {
    await press(cue);
    await onTheMark();
    await press(play);
    await plays(`PLAY after CUE, round ${round}`);
  }
  // playing as usual, PLAY pauses; put it back on the mark
  await press(play);
  expect((await deck()).playing).toBe(false);
  await press(play);
  await press(cue);
  await onTheMark();

  // CUE again, held: plays till it's let go, then back to the mark
  await mouse("mousePressed", cue);
  await plays("the held CUE");
  await mouse("mouseReleased", cue);
  await onTheMark();

  // held and slid onto PLAY: it plays on after the hand lets go
  await mouse("mousePressed", cue);
  await plays("the held CUE");
  const before = (await deck()).pos;
  await mouse("mouseMoved", play);
  await mouse("mouseReleased", play);
  await Bun.sleep(200);
  const slid = await deck();
  expect(slid.playing).toBe(true);
  expect(slid.pos).toBeGreaterThan(before);
  await press(cue);
  await onTheMark();

  // two fingers: one holds CUE, the other taps PLAY, and CUE let go last doesn't stop it
  const touch = (type: string, ...at: [number, number][]) => tab.call("Input.dispatchTouchEvent", { type, touchPoints: at.map(([x, y], id) => ({ x, y, id })) });
  await touch("touchStart", cue);
  await plays("CUE under a finger");
  await touch("touchStart", cue, play);
  await Bun.sleep(HAND_MS);
  await touch("touchEnd", cue);
  await touch("touchEnd");
  await Bun.sleep(200);
  expect((await deck()).playing).toBe(true);

  // Enter on the button, with no pointer
  await page(`document.querySelector(".dj-a .dj-play").click()`);
  expect((await deck()).playing).toBe(false);
});

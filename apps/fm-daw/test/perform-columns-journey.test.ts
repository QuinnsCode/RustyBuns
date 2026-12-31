// QDAW's Perform view on many tracks at once, in headless Chrome over CDP: arm two track cards, Record, sweep both
// pads corner to corner (and an unarmed one), hold the shared stutter, stop. Both armed tracks keep their pad moves as
// automation (on an FM voice the pad's across is its low-pass), the unarmed one keeps nothing, the strip lists the
// selected track's moves; Tone turned left while recording darkens the track and one undo puts it back; the bend wheel springs back, and the moves are still there after the take plays back.
import { expect, setDefaultTimeout, test } from "bun:test";
import { load, openTab } from "../../../scripts/chrome.ts";
import { chrome, hasChrome, useBrowser, vite, waitFor } from "./browser-kit.ts";

setDefaultTimeout(45_000); // slow: boots Chrome on the desk, records a take on three pads, then plays it back
useBrowser("--disable-audio-output", "--autoplay-policy=no-user-gesture-required");

const WOBBLE = 43; // P.LFO_CUT: the pad's up and down
const CUTOFF = 37, HICUT = 49, LOCUT = 50; // the pad's across: an analog voice's cutoff, an FM voice's low-pass
const STUTTER = 101; // LANE_STUTTER
interface Track { moves: { i: number; pts: number }[] }

test.skipIf(!hasChrome)("arm two Perform cards, record pad sweeps and the shared stutter, play back: both are kept, the unarmed one isn't", async () => {
  const tab = await openTab(chrome.cdp, { w: 1280, h: 720 });
  try {
    await load(chrome.cdp, tab, `${vite.url}desk`, 0);
    const page = <T>(expr: string) => tab.eval<T>(`(async () => (${expr}))()`);
    const until = (what: string, expr: string) => waitFor(tab, what, expr, 20_000);
    const mouse = (type: string, x: number, y: number) => tab.call("Input.dispatchMouseEvent", { type, x, y, button: "left", buttons: type === "mouseReleased" ? 0 : 1, clickCount: 1 });
    const box = (sel: string) => page<{ x: number; y: number; w: number; h: number }>(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); e.scrollIntoView({ block: "nearest", inline: "nearest" }); const b = e.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height }; })()`);
    // each drag step lands in its own frame, so the pad hears a sweep rather than one jump
    const frame = () => page(`new Promise((r) => requestAnimationFrame(() => r(0)))`);
    const wobble = (t: number) => page<number>(`fmdaw.state().tracks[${t}].moves.find((l) => l.i === ${WOBBLE})?.pts ?? 0`);

    await until("the start card", `!!window.fmdaw && !!document.querySelector(".gate .play")`);
    const start = await box(".gate .play");
    await mouse("mousePressed", start.x + start.w / 2, start.y + start.h / 2);
    await mouse("mouseReleased", start.x + start.w / 2, start.y + start.h / 2);
    await until("the desk", `!document.querySelector(".gate") && fmdaw.state().audio === "running"`);

    // the Perform view: the shared stutter, a card per track, each with its pad, three knobs reading out and a stutter
    await page(`document.querySelector('.rail [aria-label="Perform"]').click()`);
    await until("the track cards", `document.querySelectorAll(".perf-col").length === fmdaw.state().tracks.length`);
    expect(await page<number>(`document.querySelectorAll(".perf-stutter button").length`)).toBe(4);
    expect(await page<string[]>(`[...document.querySelectorAll('.perf-col[data-track="0"] .knob .desk-val')].map((e) => e.textContent)`)).toHaveLength(3);
    expect(await page<boolean>(`[...document.querySelectorAll('.perf-col[data-track="0"] .knob .desk-val')].every((e) => e.textContent.trim().length > 0)`)).toBe(true);
    expect(await page<number>(`document.querySelectorAll('.perf-col[data-track="0"] .stut button').length`)).toBe(4);
    const before = await page<number>(`fmdaw.state().tracks[2].moves.length`);
    // which of the armed two are FM voices: their pad's across is the low-pass
    const fm = await page<boolean[]>(`[0, 1].map((t) => document.querySelector('.perf-col[data-track="' + t + '"] .xy').getAttribute("aria-label").includes("low-pass"))`);
    expect(fm).toContain(true);

    // the bend wheel: pushed up it bends up, let go it springs back to the middle
    const wheel = await box(".bend-wheel");
    const wx = wheel.x + wheel.w / 2, wy = wheel.y + wheel.h / 2;
    await mouse("mousePressed", wx, wy);
    await mouse("mouseMoved", wx, wy - wheel.h / 4);
    await until("bent up", `Number(document.querySelector(".bend-wheel").getAttribute("aria-valuenow")) > 0`);
    await mouse("mouseReleased", wx, wy - wheel.h / 4);
    await until("sprung back", `Number(document.querySelector(".bend-wheel").getAttribute("aria-valuenow")) === 0`);

    // arm the first two columns, play, Record
    for (const t of [0, 1]) await page(`document.querySelector('.perf-col[data-track="${t}"] .arm').click()`);
    await until("two armed", `JSON.stringify(fmdaw.state().perfArmed) === "[0,1]"`);
    await page(`document.querySelector(".transport .play").click()`);
    await until("the groove playing", `fmdaw.state().playing`);
    await page(`document.querySelector(".rec-wrap .rec").click()`);
    await until("recording", `fmdaw.state().recording`);

    // a sweep corner to corner on each pad, dark and still to bright and wobbling: the two armed ones, then the third, unarmed
    for (const t of [0, 1, 2]) {
      const b = await box(`.perf-col[data-track="${t}"] .xy`);
      await mouse("mousePressed", b.x + 4, b.y + b.h - 4);
      for (let k = 1; k <= 8; k++) { await mouse("mouseMoved", b.x + 4 + (k * (b.w - 8)) / 8, b.y + b.h - 4 - (k * (b.h - 8)) / 8); await frame(); }
      await mouse("mouseReleased", b.x + b.w - 4, b.y + 4);
    }
    // Tone, zero at the top: on the third card it says flat; dragged down it goes dark, and one undo is flat again
    const tone = (t: number) => `document.querySelector('.perf-col[data-track="${t}"] [aria-label="Tone"]')`;
    const turnTone = async (t: number, by: number) => {
      const k = await box(`.perf-col[data-track="${t}"] [aria-label="Tone"]`), x = k.x + k.w / 2, y = k.y + k.h / 2;
      await mouse("mousePressed", x, y);
      for (let n = 1; n <= 4; n++) { await mouse("mouseMoved", x, y + (by * n) / 4); await frame(); }
      await mouse("mouseReleased", x, y + by);
    };
    const says = (t: number) => page<string>(`${tone(t)}.getAttribute("aria-valuetext")`);
    const analogArmed = fm.indexOf(false), turned = analogArmed < 0 ? 0 : analogArmed; // where no pad writes the hi-cut, if there is one
    await turnTone(turned, 40);
    expect(await says(turned)).toStartWith("dark ");

    // hold the shared 1/16 stutter a few frames: it goes on the selected track, armed
    const sel = await page<number>(`fmdaw.state().selected`);
    expect([0, 1]).toContain(sel);
    const stut = await box(".perf-stutter button:nth-child(3)");
    await mouse("mousePressed", stut.x + stut.w / 2, stut.y + stut.h / 2);
    for (let k = 0; k < 6; k++) await frame();
    await mouse("mouseReleased", stut.x + stut.w / 2, stut.y + stut.h / 2);
    await page(`document.querySelector(".rec-wrap .rec").click()`);
    await until("both armed tracks keep their wobble moves", `[0, 1].every((t) => fmdaw.state().tracks[t].moves.some((l) => l.i === ${WOBBLE} && l.pts > 1))`);
    for (const t of [0, 1]) {
      const across = fm[t] ? HICUT : CUTOFF;
      expect(await page<boolean>(`fmdaw.state().tracks[${t}].moves.some((l) => l.i === ${across} && l.pts > 1)`)).toBe(true);
    }
    // a Tone move keeps both its filters' lanes
    expect(await page<number[]>(`fmdaw.state().tracks[${turned}].moves.map((l) => l.i).filter((i) => i === ${HICUT} || i === ${LOCUT}).sort()`)).toEqual([HICUT, LOCUT]);
    await until("the shared stutter kept on the selected track", `fmdaw.state().tracks[${sel}].moves.some((l) => l.i === ${STUTTER})`);
    expect(await page<number>(`fmdaw.state().tracks[2].moves.length`)).toBe(before);
    // the strip lists the selected track's moves
    expect(await page<number>(`document.querySelectorAll(".perform .perf-moves li").length`)).toBe(await page<number>(`fmdaw.state().tracks[${sel}].moves.length`));

    // from dark straight over to thin, and one undo takes the whole turn back
    const was = await says(turned);
    await turnTone(turned, -90);
    expect(await says(turned)).toStartWith("thin ");
    await page(`window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyZ", key: "z", metaKey: true, bubbles: true }))`);
    await until("the turn undone", `${tone(turned)}.getAttribute("aria-valuetext") === ${JSON.stringify(was)}`);

    // play the take back: stop, play again, and the moves are still on both tracks
    const kept = [await wobble(0), await wobble(1)];
    await page(`document.querySelector(".transport .play").click()`);
    await until("stopped", `!fmdaw.state().playing`);
    await page(`document.querySelector(".transport .play").click()`);
    await until("playing the take back", `fmdaw.state().playing`);
    await until("the take sounding", `fmdaw.state().playing && fmdaw.state().peak > 0`);
    expect([await wobble(0), await wobble(1)]).toEqual(kept);
    const tracks = await page<Track[]>(`fmdaw.state().tracks`);
    expect(tracks[0].moves.some((l) => l.i === WOBBLE)).toBe(true);
    expect(tracks[1].moves.some((l) => l.i === WOBBLE)).toBe(true);
  } finally {
    await tab.close();
  }
});

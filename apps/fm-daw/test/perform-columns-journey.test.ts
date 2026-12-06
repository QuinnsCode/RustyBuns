// QDAW's Perform view on many tracks at once, in headless Chrome over CDP: arm two track columns, Record, drag both
// pads (and an unarmed one), stop. Both armed tracks keep their pad moves as automation, the unarmed one keeps
// nothing, and the moves are still there after the take plays back.
import { expect, setDefaultTimeout, test } from "bun:test";
import { load, openTab } from "../../../scripts/chrome.ts";
import { chrome, hasChrome, useBrowser, vite, waitFor } from "./browser-kit.ts";

setDefaultTimeout(45_000); // slow: boots Chrome on the desk, records a take on three pads, then plays it back
useBrowser("--disable-audio-output", "--autoplay-policy=no-user-gesture-required");

const WOBBLE = 43; // P.LFO_CUT: the pad's up and down
interface Track { moves: { i: number; pts: number }[] }

test.skipIf(!hasChrome)("arm two Perform columns, record pad moves on both, play back: both are kept, the unarmed one isn't", async () => {
  const tab = await openTab(chrome.cdp, { w: 1280, h: 720 });
  try {
    await load(chrome.cdp, tab, `${vite.url}desk`, 0);
    const page = <T>(expr: string) => tab.eval<T>(`(async () => (${expr}))()`);
    const until = (what: string, expr: string) => waitFor(tab, what, expr, 20_000);
    const mouse = (type: string, x: number, y: number) => tab.call("Input.dispatchMouseEvent", { type, x, y, button: "left", buttons: type === "mouseReleased" ? 0 : 1, clickCount: 1 });
    const box = (sel: string) => page<{ x: number; y: number; w: number; h: number }>(`(() => { const b = document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height }; })()`);
    // each drag step lands in its own frame, so the pad hears a sweep rather than one jump
    const frame = () => page(`new Promise((r) => requestAnimationFrame(() => r(0)))`);
    const wobble = (t: number) => page<number>(`fmdaw.state().tracks[${t}].moves.find((l) => l.i === ${WOBBLE})?.pts ?? 0`);

    await until("the start card", `!!window.fmdaw && !!document.querySelector(".gate .play")`);
    const start = await box(".gate .play");
    await mouse("mousePressed", start.x + start.w / 2, start.y + start.h / 2);
    await mouse("mouseReleased", start.x + start.w / 2, start.y + start.h / 2);
    await until("the desk", `!document.querySelector(".gate") && fmdaw.state().audio === "running"`);

    // the Perform view: a column per track, each with its pad, four knobs and a stutter
    await page(`document.querySelector('.rail [aria-label="Perform"]').click()`);
    await until("the track columns", `document.querySelectorAll(".perf-col").length === fmdaw.state().tracks.length`);
    expect(await page<number>(`document.querySelectorAll('.perf-col[data-track="0"] .knob').length`)).toBe(4);
    expect(await page<number>(`document.querySelectorAll('.perf-col[data-track="0"] .stut button').length`)).toBe(4);
    const before = await page<number>(`fmdaw.state().tracks[2].moves.length`);

    // arm the first two columns, play, Record
    for (const t of [0, 1]) await page(`document.querySelector('.perf-col[data-track="${t}"] .arm').click()`);
    await until("two armed", `JSON.stringify(fmdaw.state().perfArmed) === "[0,1]"`);
    await page(`document.querySelector(".transport .play").click()`);
    await until("the groove playing", `fmdaw.state().playing`);
    await page(`document.querySelector(".rec-wrap .rec").click()`);
    await until("recording", `fmdaw.state().recording`);

    // a sweep up each pad: the two armed ones, then the third, unarmed
    for (const t of [0, 1, 2]) {
      const b = await box(`.perf-col[data-track="${t}"] .xy`);
      const x = b.x + b.w / 2;
      await mouse("mousePressed", x, b.y + b.h - 4);
      for (let k = 1; k <= 8; k++) { await mouse("mouseMoved", x, b.y + b.h - 4 - (k * (b.h - 8)) / 8); await frame(); }
      await mouse("mouseReleased", x, b.y + 4);
    }
    await page(`document.querySelector(".rec-wrap .rec").click()`);
    await until("both armed tracks keep their wobble moves", `[0, 1].every((t) => fmdaw.state().tracks[t].moves.some((l) => l.i === ${WOBBLE} && l.pts > 1))`);
    expect(await page<number>(`fmdaw.state().tracks[2].moves.length`)).toBe(before);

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

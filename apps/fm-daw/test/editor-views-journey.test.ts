// The editor's three views, Notes | Quantize | Audio, and the mixer's knobs. A snare hit 1/64 of a beat late sits exactly
// where it is in Notes and in Quantize, and switching never moves it; a note drawn in Quantize starts and ends on the
// Grid; the roll stands up (keys along the top, its ruler down the side, zooming and scrolling in time) and lies back down; Audio shows the track's takes. A mixer knob turns
// from 0 at twelve o'clock: minus to the left, plus to the right, and a double click puts it back. In headless Chrome
// over CDP (scripts/chrome.ts).
import { expect, setDefaultTimeout, test } from "bun:test";
import { load, openTab } from "../../../scripts/chrome.ts";
import { chrome, hasChrome, useBrowser, vite, waitFor } from "./browser-kit.ts";

setDefaultTimeout(30_000);
useBrowser();

test.skipIf(!hasChrome)("Notes, Quantize and Audio never move a note; Quantize locks new ones; the roll turns; a knob turns about 0", async () => {
  const tab = await openTab(chrome.cdp, { w: 1280, h: 900 });
  try {
    await load(chrome.cdp, tab, `${vite.url}desk`, 0);
    const page = <T>(expr: string) => tab.eval<T>(`(async () => (${expr}))()`);
    const until = (what: string, expr: string) => waitFor(tab, what, expr, 20_000);
    const mouse = (type: string, x: number, y: number) => tab.call("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: 1 });
    const centre = (sel: string) => page<{ x: number; y: number }>(`(() => { const b = document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; })()`);

    await until("the start card", `!!window.fmdaw && !!document.querySelector(".gate .play")`);
    // a real press: the sound only starts on a trusted gesture
    const start = await centre(".gate .play");
    await mouse("mousePressed", start.x, start.y);
    await mouse("mouseReleased", start.x, start.y);
    await until("the desk", `!document.querySelector(".gate")`);

    const snare = await page<number>(`fmdaw.state().tracks.findIndex((t) => t.name === "Snare")`);
    const late = [{ s: 4 + 1 / 64, l: 0.25, m: 38, v: 0.9 }];
    await page(`fmdaw.notes(${snare}, ${JSON.stringify(late)})`);
    const stored = (t: number) => page<unknown>(`fmdaw.notes(${t})`);
    const view = (id: string) => page(`document.querySelector('.view-switch [data-view="${id}"]').click()`);
    await page(`document.querySelector('.track-name[data-track="${snare}"]').click()`);

    // Notes: the drums as rows of a roll, the late hit exactly where it is, nothing to lock to
    await view("notes");
    await until("the drums as rows of a roll", `!!document.querySelector(".roll.lanes:not(.locked)")`);
    expect(await page<boolean>(`[...document.querySelectorAll(".roll.lanes .note")].some((b) => b.getAttribute("aria-label").startsWith("Snare at beat 5.02"))`)).toBe(true);
    expect(await page<boolean>(`!!document.querySelector('.toolbar [aria-label="Quantize"]')`)).toBe(false);

    // Quantize: the same roll locked, Quantize's tools up, and the late hit still where it was
    await view("quantize");
    await until("the roll locked", `!!document.querySelector(".roll.lanes.locked") && !!document.querySelector('.toolbar [aria-label="Quantize"]')`);
    expect(await page<boolean>(`[...document.querySelectorAll(".roll.lanes .note")].some((b) => b.getAttribute("aria-label").startsWith("Snare at beat 5.02"))`)).toBe(true);
    expect(await stored(snare)).toEqual(late);

    // a note drawn on the Lead in Quantize starts and ends on the Grid's lines, however loosely it was dragged
    const lead = await page<number>(`fmdaw.state().tracks.findIndex((t) => t.name === "Lead")`);
    await page(`fmdaw.notes(${lead}, [])`);
    await page(`document.querySelector('.track-name[data-track="${lead}"]').click()`);
    await until("the Lead's roll", `!!document.querySelector(".roll.locked:not(.lanes)")`);
    const area = await page<{ x: number; y: number; w: number; h: number }>(`(() => { const r = document.querySelector(".roll-area").getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; })()`);
    const roll = await page<{ loopBeats: number; snap: number | null }>(`window.__commands.run("desk_roll_notes")`);
    const snap = roll.snap!;
    expect(snap).toBeGreaterThan(0);
    const span = roll.loopBeats;
    const px = (beat: number) => area.x + (beat / span) * area.w;
    await mouse("mousePressed", px(1.07), area.y + area.h / 2);
    await mouse("mouseMoved", px(2.21), area.y + area.h / 2);
    await mouse("mouseReleased", px(2.21), area.y + area.h / 2);
    await until("the drawn note", `fmdaw.notes(${lead}).length === 1`);
    const drawn = (await stored(lead)) as { s: number; l: number }[];
    const onGrid = (b: number) => Math.abs(b / snap - Math.round(b / snap)) < 1e-6;
    expect(onGrid(drawn[0].s) && onGrid(drawn[0].s + drawn[0].l)).toBe(true);

    // the roll stands up (keys along the top, time running down) and lies back down, the note untouched
    await page(`document.querySelector(".roll [data-turn]").click()`);
    await until("the roll stood up", `!!document.querySelector(".roll.vertical .note")`);
    const tall = await page<{ w: number; h: number }>(`(() => { const r = document.querySelector(".roll.vertical .note").getBoundingClientRect(); return { w: r.width, h: r.height }; })()`);
    expect(tall.h).toBeGreaterThan(tall.w);

    // stood up, the ruler runs down its left side, Zoom in halves the beats shown, and the wheel over it scrolls in time
    const up = await page<{ ruler: number; area: number; marks: number }>(`(() => { const r = document.querySelector(".timeline.vertical .tl-ruler").getBoundingClientRect(), a = document.querySelector(".roll.vertical .roll-area").getBoundingClientRect(); return { ruler: r.right, area: a.left, marks: document.querySelectorAll(".timeline.vertical .tl-ruler .mark").length }; })()`);
    expect(up.ruler).toBeLessThanOrEqual(up.area);
    expect(up.marks).toBeGreaterThan(1);
    const shown = () => page<{ loopBeats: number; from: number }>(`window.__commands.run("desk_roll_notes")`);
    const whole = await shown();
    await page(`document.querySelector('.timeline.vertical [aria-label="Zoom in"]').click()`);
    await until("half the beats", `window.__commands.run("desk_roll_notes").then((r) => r.loopBeats < ${whole.loopBeats})`);
    const zoomed = await shown();
    const down = await centre(".roll.vertical .roll-area");
    await tab.call("Input.dispatchMouseEvent", { type: "mouseWheel", x: down.x, y: down.y, deltaX: 0, deltaY: 300 });
    await until("later in the loop", `window.__commands.run("desk_roll_notes").then((r) => r.from > ${zoomed.from})`);
    await page(`document.querySelector('.timeline.vertical [aria-label="Fit the loop"]').click()`);
    await until("the whole loop again", `window.__commands.run("desk_roll_notes").then((r) => r.loopBeats === ${whole.loopBeats})`);

    await page(`document.querySelector(".roll [data-turn]").click()`);
    await until("the roll on its side", `!!document.querySelector(".roll:not(.vertical) .note")`);
    expect(await stored(lead)).toEqual(drawn);

    // Audio: the takes' view, the roll gone
    await view("audio");
    await until("the Audio view", `!document.querySelector(".roll") && !!document.querySelector(".audio-empty, .clip-lane.tall")`);
    expect(await stored(snare)).toEqual(late);

    // the Mixer: Kick's Low knob sits at 0 straight up; dragged up it boosts, down it cuts, a double click is 0 again
    await page(`[...document.querySelectorAll("button[aria-pressed]")].find((b) => b.textContent.trim() === "Mixer").click()`);
    await until("the knobs", `!!document.querySelector('.desk-strip .desk-knob input[aria-label="Low"]')`);
    const low = `document.querySelector('.desk-strip .desk-knob input[aria-label="Low"]')`;
    expect(await page<string>(`${low}.value`)).toBe("0");
    const dial = await centre(".desk-strip .desk-knob .desk-dial");
    await mouse("mousePressed", dial.x, dial.y);
    await mouse("mouseMoved", dial.x, dial.y - 40);
    await mouse("mouseReleased", dial.x, dial.y - 40);
    expect(Number(await page<string>(`${low}.value`))).toBeGreaterThan(0);
    await mouse("mousePressed", dial.x, dial.y);
    await mouse("mouseMoved", dial.x, dial.y + 80);
    await mouse("mouseReleased", dial.x, dial.y + 80);
    expect(Number(await page<string>(`${low}.value`))).toBeLessThan(0);
    await tab.call("Input.dispatchMouseEvent", { type: "mousePressed", x: dial.x, y: dial.y, button: "left", clickCount: 2 });
    await tab.call("Input.dispatchMouseEvent", { type: "mouseReleased", x: dial.x, y: dial.y, button: "left", clickCount: 2 });
    await until("Low back at 0", `${low}.value === "0"`);
  } finally {
    await tab.close();
  }
});

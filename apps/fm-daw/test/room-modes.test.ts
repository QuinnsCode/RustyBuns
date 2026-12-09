// Where the bass builds up (#7602): a room's modes, its Schroeder frequency, a seat's nulls and the one hint, then
// the room builder's sound panel drawing them in headless Chrome.
import { expect, setDefaultTimeout, test } from "bun:test";
import { load, openTab, until as pageUntil } from "../../../scripts/chrome.ts";
import { modeClusters, modeHint, modeLevel, roomModes, schroeder } from "../src/studio/sound.ts";
import { chrome, hasChrome, useBrowser, vite } from "./browser-kit.ts";

setDefaultTimeout(120_000); // slow: vite serves the builder cold in headless Chrome
useBrowser();

test("a 5 × 4 × 3 m room rings first at 34.3, 42.9 and 57.2 Hz, and a cube stacks its modes", () => {
  const axial = roomModes([5, 4, 3]).filter((m) => m.kind === "axial");
  expect(axial.slice(0, 3).map((m) => +m.hz.toFixed(1))).toEqual([34.3, 42.9, 57.2]);
  expect(modeClusters(roomModes([5, 4, 3])).filter((r) => r[0].hz < 150)).toEqual([]);
  const cube = modeClusters(roomModes([3, 3, 3]));
  expect(cube[0].map((m) => +m.hz.toFixed(1))).toEqual([57.2, 57.2, 57.2]);
});

test("Schroeder for 0.4 s in 60 m³ is about 163 Hz", () => {
  expect(schroeder(0.4, 60)).toBeCloseTo(163.3, 0);
});

test("a seat in the middle of a wall sits in the first mode's null, a corner hears them all", () => {
  const dims = [5, 4, 3] as const, first = roomModes(dims).slice(0, 8);
  const middle = first.filter((m) => modeLevel(m, dims, [2.5, 2, 1.2]) < 0.15).length;
  const corner = first.filter((m) => modeLevel(m, dims, [0, 0, 0]) < 0.15).length;
  expect(modeLevel(first[0], dims, [2.5, 2, 1.2])).toBeCloseTo(0, 6);
  expect(corner).toBe(0);
  expect(middle).toBeGreaterThan(corner);
});

test("the hint names the stack on a square floor, and a gap when there is none", () => {
  expect(modeHint([3, 3, 2.4], roomModes([3, 3, 2.4]), 200))
    .toBe("Your 3.0 × 3.0 m floor stacks two modes at 57 Hz: make one wall longer, or a bass trap in a corner.");
  expect(modeHint([5, 4, 3], roomModes([5, 4, 3]), 150)).toStartWith("Nothing rings from 43 to 57 Hz");
});

test.skipIf(!hasChrome)("the sound panel draws the modes and the picked seat's row, and a seat off the middle has fewer nulls", async () => {
  const tab = await openTab(chrome.cdp, { w: 390, h: 844 });
  try {
    await load(chrome.cdp, tab, `${vite.url}rooms.html`, 0);
    await pageUntil(tab, "!!window.qrooms", "!!window.qrooms", 30_000, 50);
    // The bass synth stands near the middle of the basement's main room, the keys off to one side: fewer nulls there.
    const seen = await tab.eval<{ modes: number; seat: number; hint: string; wide: boolean; middle: number; corner: number }>(`(() => {
      qrooms.load("basement");
      const q = (s) => document.querySelector("#sound " + s);
      const nulls = () => document.querySelectorAll("#sound .bars.seat div.null").length;
      qrooms.pick("bass");
      const middle = nulls(), svg = q("svg.modes");
      const out = { modes: +svg.dataset.modes, seat: +q(".bars.seat").dataset.seat, hint: q(".bars.seat ~ .hint").textContent,
        wide: svg.getBoundingClientRect().right <= document.documentElement.clientWidth };
      qrooms.pick("keys");
      return { ...out, middle, corner: nulls() };
    })()`);
    expect(seen.modes).toBeGreaterThan(8);
    expect(seen.seat).toBe(8);
    expect(seen.hint).toContain("Hz");
    expect(seen.wide).toBe(true);
    expect(seen.corner).toBeLessThan(seen.middle);
  } finally { await tab.close(); }
});

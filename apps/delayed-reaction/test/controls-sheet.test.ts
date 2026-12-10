// The Controls sheet in the running page, in headless Chrome over CDP (scripts/chrome.ts), every channel open: on a desktop
// and on a phone on its side it shows down to Reset without a scroll, on a phone held upright its header stays pinned at the top while it scrolls, and
// the station display prints its numbers at 10 px or more at every size.
import { afterAll, beforeAll, expect, setDefaultTimeout, test } from "bun:test";
import { join } from "node:path";
import { launchChrome, load, openTab, startVite, waitFor } from "../../../scripts/chrome.ts";

setDefaultTimeout(90_000); // vite serves the page cold in headless Chrome
let chrome: Awaited<ReturnType<typeof launchChrome>>;
let vite: Awaited<ReturnType<typeof startVite>>;
beforeAll(async () => {
  [chrome, vite] = await Promise.all([launchChrome(), startVite(join(import.meta.dir, ".."))]);
});
afterAll(() => { chrome?.stop(); vite?.stop(); });

/** The sheet open at a size with every channel open, and a way to read numbers from it. */
async function sheet(w: number, h: number, mobile: boolean) {
  const tab = await openTab(chrome.cdp, { w, h }, mobile, true);
  await load(chrome.cdp, tab, vite.url, 0);
  await waitFor(tab, "the cog", `!!document.querySelector("#controls-host button")`);
  await tab.eval(`document.querySelector("#controls-host button").click()`);
  await waitFor(tab, "the sheet", `!!document.querySelector(".gc-dialog:not([hidden]) .gc-reset")`);
  await tab.eval(`document.querySelectorAll(".gc-dialog .gc-sec.shut .gc-sec-h").forEach((b) => b.click())`);
  return { read: <T>(expr: string) => tab.eval<T>(`(async () => (${expr}))()`), close: tab.close };
}

test("on a desktop the sheet shows down to Reset without a scroll", async () => {
  const s = await sheet(1280, 720, false);
  const m = await s.read<{ bottom: number; vh: number; scroll: number }>(`(() => {
    const card = document.querySelector(".gc-dialog .gc-card");
    return { bottom: document.querySelector(".gc-dialog .gc-reset").getBoundingClientRect().bottom, vh: innerHeight, scroll: card.scrollHeight - card.clientHeight };
  })()`);
  expect(m.bottom).toBeLessThanOrEqual(m.vh);
  expect(m.scroll).toBe(0);
  await s.close();
});

for (const [w, h] of [[1280, 720], [1024, 768], [768, 1024]]) {
  test(`at ${w}x${h} the channels' boxes come in CH 01 to 04 reading order, under the preset keys`, async () => {
    const s = await sheet(w, h, false);
    const m = await s.read<{ boxes: [number, number][]; pre: number }>(`(() => {
      const at = (q) => document.querySelector(".gc-dialog " + q).getBoundingClientRect();
      return { boxes: ["keys", "lookX", "lookY", "music"].map((k) => { const r = at('.gc-sec[data-sec="' + k + '"]'); return [Math.round(r.top), Math.round(r.left)]; }), pre: at(".gc-presets").bottom };
    })()`);
    const [one, two, three, four] = m.boxes;
    expect(two[0]).toBe(one[0]); // CH 02 beside CH 01
    expect(two[1]).toBeGreaterThan(one[1]);
    expect(three[0]).toBeGreaterThan(one[0]); // CH 03 starts the next row, at the left
    expect(three[1]).toBe(one[1]);
    expect(four[0]).toBe(three[0]);
    expect(four[1]).toBeGreaterThan(three[1]);
    expect(one[0]).toBeGreaterThanOrEqual(m.pre);
    await s.close();
  });
}

test("on a phone held upright the header stays pinned at the top while the sheet scrolls", async () => {
  // A small phone: on a 390 x 844 one the sheet now fits whole (a touch screen has no Keyboard channel), so nothing scrolls.
  const s = await sheet(360, 640, true);
  const m = await s.read<{ scrolled: number; top: number }>(`(async () => {
    const card = document.querySelector(".gc-dialog .gc-card");
    card.scrollTop = 1e5;
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    return { scrolled: card.scrollTop, top: document.querySelector(".gc-dialog .gc-head").getBoundingClientRect().top - card.getBoundingClientRect().top - card.clientTop };
  })()`);
  expect(m.scrolled).toBeGreaterThan(100);
  expect(Math.abs(m.top)).toBeLessThan(1);
  await s.close();
});

for (const [w, h] of [[1280, 720], [1024, 768]]) {
  test(`at ${w}x${h} the BPM dial fills its box beside the preset keys`, async () => {
    const s = await sheet(w, h, false);
    const m = await s.read<{ face: number; glass: number; box: number }>(`(() => {
      const at = (q) => document.querySelector(".gc-dialog .dr-monitor " + q).getBoundingClientRect();
      const dial = [...document.querySelectorAll(".gc-dialog .dr-monitor .scale")].find((e) => e.getBoundingClientRect().height > 0);
      const r = dial.getBoundingClientRect(), [, , vw, vh] = dial.getAttribute("viewBox").split(" ").map(Number);
      // The drawn face keeps its shape inside the svg's box, so its height is the smaller of the two fits.
      return { face: Math.min(r.height, r.width * vh / vw), glass: at(".display").height, box: dial.closest(".dr-monitor").clientHeight };
    })()`);
    expect(m.glass).toBeGreaterThan(m.box * 0.75); // the glass runs the box's height
    expect(m.face).toBeGreaterThan(m.glass * 0.7); // and the dial fills the glass
    await s.close();
  });
}

for (const [w, h] of [[390, 844], [844, 390], [1280, 720]]) {
  test(`at ${w}x${h} the station display's numbers and labels print at 10 px or more`, async () => {
    const s = await sheet(w, h, w < 1000);
    const small = await s.read<string[]>(`[...document.querySelectorAll(".gc-dialog .dr-monitor text")]
      .filter((t) => t.textContent.trim() && t.getBoundingClientRect().width > 0)
      .map((t) => [t.textContent, parseFloat(t.getAttribute("font-size")) * t.getScreenCTM().a])
      .filter(([, px]) => px < 9.95).map(([text, px]) => text + " " + px.toFixed(1) + "px")`);
    expect(small).toEqual([]);
    await s.close();
  });
}

test("on a touch screen there is no Keyboard channel, and on a phone on its side both columns end level", async () => {
  const s = await sheet(844, 390, true);
  const m = await s.read<{ keys: number; left: number; right: number }>(`(() => {
    const at = (q) => document.querySelector(".gc-dialog " + q).getBoundingClientRect();
    return { keys: at('.gc-sec[data-sec="keys"]').height, left: Math.round(at('.gc-sec[data-sec="music"]').bottom), right: Math.round(at(".gc-reset").bottom) };
  })()`);
  expect(m.keys).toBe(0);
  expect(Math.abs(m.left - m.right)).toBeLessThanOrEqual(1);
  await s.close();
});

test("on a phone on its side the sheet shows down to Reset without a scroll", async () => {
  const s = await sheet(844, 390, true);
  const m = await s.read<{ bottom: number; vh: number; scroll: number }>(`(() => {
    const card = document.querySelector(".gc-dialog .gc-card");
    return { bottom: document.querySelector(".gc-dialog .gc-reset").getBoundingClientRect().bottom, vh: innerHeight, scroll: card.scrollHeight - card.clientHeight };
  })()`);
  expect(m.bottom).toBeLessThanOrEqual(m.vh);
  expect(m.scroll).toBe(0);
  await s.close();
});

test("on a phone on its side the maker plate sits beside Music, over Reset, all on the first screen", async () => {
  const s = await sheet(844, 390, true);
  const m = await s.read<{ plate: number[]; music: number[]; reset: number[]; vh: number }>(`(() => {
    const at = (q) => { const r = document.querySelector(".gc-dialog " + q).getBoundingClientRect(); return [r.top, r.bottom, r.left, r.width]; };
    return { plate: at(".dr-maker"), music: at('.gc-sec[data-sec="music"]'), reset: at(".gc-reset"), vh: innerHeight };
  })()`);
  expect(m.plate[3]).toBeGreaterThan(0);
  expect(m.plate[2]).toBeGreaterThan(m.music[2]); // the right column
  expect(m.plate[0]).toBeGreaterThanOrEqual(m.music[0] - 1); // level with Music's top
  expect(m.plate[1]).toBeLessThanOrEqual(m.reset[0]); // over Reset
  expect(m.reset[1]).toBeLessThanOrEqual(m.vh);
  await s.close();
});

test("on a phone held upright each channel is one plate, and the sheet shows down to the maker plate without a scroll", async () => {
  const s = await sheet(390, 844, true);
  const m = await s.read<{ head: number[]; plate: number[]; bottom: number; vh: number }>(`(() => {
    const sec = document.querySelector('.gc-dialog .gc-sec[data-sec="lookX"]');
    const h = sec.querySelector(".gc-sec-h"), b = sec.querySelector(".gc-sec-b");
    return { head: [getComputedStyle(h).borderTopWidth, getComputedStyle(b).borderTopWidth].map(parseFloat), plate: [parseFloat(getComputedStyle(sec).borderTopWidth)],
      bottom: document.querySelector(".gc-dialog .dr-maker").getBoundingClientRect().bottom, vh: innerHeight };
  })()`);
  expect(m.head).toEqual([0, 0]); // the strip and the rows have no plates of their own
  expect(m.plate[0]).toBeGreaterThan(0); // the channel is the plate
  expect(m.bottom).toBeLessThanOrEqual(m.vh);
  await s.close();
});

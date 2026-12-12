// An Explore lesson (#7361), walked in headless Chrome over CDP at phone width: on the door's Learn board the "What's
// inside a part" card, marked Explore, lists its five lessons in their own order, and clicking the first opens
// the lesson page (toy, steps, Try it, real version: no maths, no problem set), its toy plays (switch the wire off and
// the flow stops), and "Want the real version?" opens the electron lesson; then back by the page's Learn link to the
// Circuits card, its six lessons in order, the resistor toy's meter, and on to Ohm's law.
import { expect, setDefaultTimeout, test } from "bun:test";
import { load, openTab } from "../../../scripts/chrome.ts";
import { chrome, hasChrome, useBrowser, vite, waitFor } from "./browser-kit.ts";

setDefaultTimeout(60_000); // slow: three page loads on CI
useBrowser();

test.skipIf(!hasChrome)("open an Explore lesson from the Learn board, play its toy, and follow it to the real version", async () => {
  const tab = await openTab(chrome.cdp, { w: 360, h: 760 });
  const page = <T>(expr: string) => tab.eval<T>(`(async () => (${expr}))()`);
  const until = (what: string, expr: string) => waitFor(tab, what, expr, 30_000, undefined, 100);
  try {
    await load(chrome.cdp, tab, `${vite.url}door.html`, 0);
    await tab.eval(`localStorage.setItem("qollab-studio:quality", "low"); localStorage.removeItem("qollab-studio:lessons-done"); localStorage.removeItem("qollab-studio:learn-view")`);
    await load(chrome.cdp, tab, `${vite.url}door.html`, 0);
    await until("the Learn board's quiz", "!!document.querySelector('.sector[data-sector=learn] .lb-skip')");
    await page(`document.querySelector(".lb-skip").click()`);
    await until("the Explore card", `!!document.querySelector('.lb-path[data-path="explore-physics"]:not(.soon)')`);
    const card = await page<{ heading: string; ids: string[] }>(`(() => {
      document.querySelector('.lb-path[data-path="explore-physics"]').click();
      const d = document.querySelector('.lb-volume[data-path="explore-physics"]');
      return { heading: d.querySelector(".lb-level").textContent, ids: [...d.querySelectorAll(".lb-lessons a[data-lesson]")].map((a) => a.dataset.lesson) };
    })()`);
    expect(card.heading).toBe("Explore");
    expect(card.ids).toEqual(["explore-electricity", "explore-conductors", "explore-silicon", "explore-diode", "explore-squash"]);

    // click the lesson on the board, as a person does
    // (a beat later, so this call returns before the page goes)
    await page(`(setTimeout(() => document.querySelector('.lb-volume .lb-lessons a[data-lesson="explore-electricity"]').click(), 0), 0)`);
    await until("the Explore lesson", "!!window.qlearn?.state().ready && window.qlearn.state().lesson === 'explore-electricity'");
    const s = await page<{ level: string; parts: string[] }>("qlearn.state()");
    expect(s.level).toBe("explore");
    expect(s.parts).toEqual(["toy", "steps", "try", "real"]);
    // the toy: switch the loop off and the flow stops
    const toy = `document.querySelector('.lc-big[data-figure-id="toy-wire"]')`;
    await until("the toy", `${toy}.dataset.figure === "on"`);
    expect(await page<string>(`${toy}.querySelector(".lf-read").textContent`)).toContain("medium");
    await page(`${toy}.querySelector('.lf-seg button[data-id="0"]').click()`);
    expect(await page<string>(`${toy}.querySelector(".lf-read").textContent`)).toContain("none: the loop has a gap");
    // nothing wider than the phone
    expect(await page<number>("document.documentElement.scrollWidth")).toBeLessThanOrEqual(360);

    expect(await page<string>(`document.querySelector(".lc-real a[data-real]").getAttribute("href")`)).toBe("/learn.html?lesson=electron");
    await page(`(setTimeout(() => document.querySelector(".lc-real a[data-real]").click(), 0), 0)`);
    await until("the real version", "!!window.qlearn?.state().ready && window.qlearn.state().lesson === 'electron'");
    expect((await page<{ level: string }>("qlearn.state()")).level).toBe("path");

    // back to the board by the page's own link, then the Circuits card: its lessons in order, and one of them played
    await page(`(setTimeout(() => document.querySelector("a.lc-back").click(), 0), 0)`);
    await until("the board again", `!!document.querySelector('.sector[data-sector=learn] .lb-skip, .lb-path[data-path="explore-ee"]:not(.soon), .lb-back')`);
    await page(`(document.querySelector(".lb-back")?.click(), 0)`);
    await page(`(document.querySelector(".lb-skip")?.click(), 0)`);
    await until("the Circuits card", `!!document.querySelector('.lb-path[data-path="explore-ee"]:not(.soon)')`);
    const ee = await page<string[]>(`(() => {
      document.querySelector('.lb-path[data-path="explore-ee"]').click();
      const d = document.querySelector('.lb-volume[data-path="explore-ee"]');
      return [...d.querySelectorAll(".lb-lessons a[data-lesson]")].map((a) => a.dataset.lesson);
    })()`);
    expect(ee).toEqual(["explore-push-flow", "explore-resistor", "explore-row-side", "explore-capacitor", "explore-decibels", "explore-speaker"]);
    await page(`(setTimeout(() => document.querySelector('.lb-volume .lb-lessons a[data-lesson="explore-resistor"]').click(), 0), 0)`);
    await until("the resistor lesson", "!!window.qlearn?.state().ready && window.qlearn.state().lesson === 'explore-resistor'");
    // the toy: a resistor three times as big lets the same 4.5 V drive a third of the current
    const meter = `document.querySelector('.lc-big[data-figure-id="toy-resist"]')`;
    await until("the resistor toy", `${meter}.dataset.figure === "on"`);
    expect(await page<string>(`${meter}.querySelector(".lf-read").textContent`)).toContain("13.6 mA");
    await page(`${meter}.querySelector('.lf-seg button[data-id="1000"]').click()`);
    expect(await page<string>(`${meter}.querySelector(".lf-read").textContent`)).toContain("4.5 mA");
    // the stripes step: each band said in words, the chart's rows for them marked; 4.7 Ω needs a gold multiplier
    const stripes = `document.querySelector('[data-figure-id="colour-code"]')`;
    await page(`(${stripes}.scrollIntoView(), 0)`);
    await until("the colour code chart", `${stripes}.dataset.figure === "on"`);
    expect(await page<string>(`${stripes}.querySelector(".lf-cc-words").textContent`)).toBe("brown · black · orange · gold");
    expect(await page<string[]>(`[...${stripes}.querySelectorAll('.lf-cc tr[aria-current="true"]')].map((r) => r.dataset.colour)`)).toEqual(["black", "brown", "orange", "gold"]);
    await page(`(() => { const s = ${stripes}.querySelector('input[type=range]'); s.value = "16"; s.dispatchEvent(new Event("input")); return 0; })()`);
    expect(await page<string>(`${stripes}.querySelector(".lf-cc-words").textContent`)).toBe("yellow · violet · gold · gold");
    expect(await page<number>("document.documentElement.scrollWidth")).toBeLessThanOrEqual(360);
    await page(`(setTimeout(() => document.querySelector(".lc-real a[data-real]").click(), 0), 0)`);
    await until("the resistor's real version", "!!window.qlearn?.state().ready && window.qlearn.state().lesson === 'ohms-law'");
  } finally {
    await tab.close();
  }
});

// The making boards track (#7423): the "Make a board" card lists its six lessons in order; its first lesson's toy
// lights the net you pick on Q Dist's real board, and its real version is the schematic lesson.
test.skipIf(!hasChrome)("open the Make a board track's first lesson, pick a net on its toy, and follow it to the real version", async () => {
  const tab = await openTab(chrome.cdp, { w: 360, h: 760 });
  const page = <T>(expr: string) => tab.eval<T>(`(async () => (${expr}))()`);
  const until = (what: string, expr: string) => waitFor(tab, what, expr, 30_000, undefined, 100);
  const card = `'.lb-path[data-path="explore-boards"]'`;
  try {
    await load(chrome.cdp, tab, `${vite.url}door.html`, 0);
    await tab.eval(`localStorage.setItem("qollab-studio:quality", "low"); localStorage.removeItem("qollab-studio:learn-view")`);
    await load(chrome.cdp, tab, `${vite.url}door.html`, 0);
    await until("the Learn board's quiz", "!!document.querySelector('.sector[data-sector=learn] .lb-skip')");
    await page(`document.querySelector(".lb-skip").click()`);
    await until("the Make a board card", `!!document.querySelector(${card} + ":not(.soon)")`);
    const ids = await page<string[]>(`(() => { document.querySelector(${card}).click(); const d = document.querySelector(".lb-volume"); return [...d.querySelectorAll(".lb-lessons a[data-lesson]")].map((a) => a.dataset.lesson); })()`);
    expect(ids).toEqual(["explore-schematic", "explore-route", "explore-layers", "explore-fab", "explore-solder", "explore-test"]);

    await page(`(setTimeout(() => document.querySelector('.lb-volume .lb-lessons a[data-lesson="explore-schematic"]').click(), 0), 0)`);
    await until("the lesson", "!!window.qlearn?.state().ready && window.qlearn.state().lesson === 'explore-schematic'");
    expect((await page<{ parts: string[] }>("qlearn.state()")).parts).toEqual(["toy", "steps", "try", "real"]);
    const toy = `document.querySelector('.lc-big[data-figure-id="toy-nets"]')`;
    await until("the toy", `${toy}.dataset.figure === "on"`);
    expect(await page<string>(`${toy}.querySelector(".lf-read").textContent`)).toContain("Pins on it3");
    // ground joins 13 of the board's pins
    await page(`${toy}.querySelector('.lf-seg button[data-id="GND"]').click()`);
    expect(await page<string>(`${toy}.querySelector(".lf-read").textContent`)).toContain("Pins on it13");
    expect(await page<number>("document.documentElement.scrollWidth")).toBeLessThanOrEqual(360);

    expect(await page<string>(`document.querySelector(".lc-real a[data-real]").getAttribute("href")`)).toBe("/learn.html?lesson=schematic-netlist");
    await page(`(setTimeout(() => document.querySelector(".lc-real a[data-real]").click(), 0), 0)`);
    await until("the real version", "!!window.qlearn?.state().ready && window.qlearn.state().lesson === 'schematic-netlist'");
  } finally {
    await tab.close();
  }
});

// "Make it loud" (#7422): its card lists the sound lessons; the sound toy is silent until Play, a pitch change reads
// out in waves a second, Stop stops it, and the real version is the decibels lesson.
test.skipIf(!hasChrome)("open a Make it loud lesson, play its sound only on a press, and follow it to the real version", async () => {
  const tab = await openTab(chrome.cdp, { w: 360, h: 760 });
  const page = <T>(expr: string) => tab.eval<T>(`(async () => (${expr}))()`);
  const until = (what: string, expr: string) => waitFor(tab, what, expr, 30_000, undefined, 100);
  try {
    await load(chrome.cdp, tab, `${vite.url}door.html`, 0);
    await tab.eval(`localStorage.setItem("qollab-studio:quality", "low"); localStorage.removeItem("qollab-studio:learn-view")`);
    await load(chrome.cdp, tab, `${vite.url}door.html`, 0);
    await until("the Learn board's quiz", "!!document.querySelector('.sector[data-sector=learn] .lb-skip')");
    await page(`document.querySelector(".lb-skip").click()`);
    await until("the Make it loud card", `!!document.querySelector('.lb-path[data-path="explore-setup"]:not(.soon)')`);
    const ids = await page<string[]>(`(() => {
      document.querySelector('.lb-path[data-path="explore-setup"]').click();
      const d = document.querySelector('.lb-volume[data-path="explore-setup"]');
      return [...d.querySelectorAll(".lb-lessons a[data-lesson]")].map((a) => a.dataset.lesson);
    })()`);
    expect(ids).toEqual(["explore-sound", "explore-mic", "explore-gain", "explore-hum", "explore-filter"]);
    await page(`(setTimeout(() => document.querySelector('.lb-volume .lb-lessons a[data-lesson="explore-sound"]').click(), 0), 0)`);
    await until("the sound lesson", "!!window.qlearn?.state().ready && window.qlearn.state().lesson === 'explore-sound'");
    const toy = `document.querySelector('.lc-big[data-figure-id="toy-air"]')`;
    await until("the toy", `${toy}.dataset.figure === "on"`);
    // silent until a press
    expect(await page<string>(`${toy}.dataset.sound`)).toBe("off");
    await page(`${toy}.querySelector("button[data-play]").click()`);
    expect(await page<string>(`${toy}.dataset.sound`)).toBe("on");
    await page(`(() => { const r = ${toy}.querySelector("input[type=range]"); r.value = "440"; r.dispatchEvent(new Event("input")); })()`);
    expect(await page<string>(`${toy}.querySelector(".lf-read").textContent`)).toContain("440 waves a second");
    await page(`${toy}.querySelector("button[data-play]").click()`);
    expect(await page<string>(`${toy}.dataset.sound`)).toBe("off");
    expect(await page<number>("document.documentElement.scrollWidth")).toBeLessThanOrEqual(360);

    expect(await page<string>(`document.querySelector(".lc-real a[data-real]").getAttribute("href")`)).toBe("/learn.html?lesson=decibels");
    await page(`(setTimeout(() => document.querySelector(".lc-real a[data-real]").click(), 0), 0)`);
    await until("the real version", "!!window.qlearn?.state().ready && window.qlearn.state().lesson === 'decibels'");
  } finally {
    await tab.close();
  }
});

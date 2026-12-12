// Learn's figures (#7381): the numbers people check by hand (each diode's knee at 1 mA, the RC corner and its −3 dB,
// the junction's barrier and split Fermi levels), and one journey in headless Chrome through all four figures at phone
// width: each mounts with a real slider, answers it in its readout, fits 360 px, and leaves nothing behind on dispose.
import { expect, setDefaultTimeout, test } from "bun:test";
import { load, openTab } from "../../../scripts/chrome.ts";
import { barrier, bandsAt, builtIn, corner, DIODES, diodeCurrent, diodeVoltage, rcIir, responseDb, SI_JUNCTION, slopeResistance, VT } from "../src/learn/figures/figure-maths.ts";
import { currentText, OVER_RATED } from "../src/learn/figures/iv-curve.ts";
import { chrome, hasChrome, useBrowser, vite, waitFor } from "./browser-kit.ts";

setDefaultTimeout(120_000); // slow: vite serves the page cold and Chrome starts in this file's first test

test("each diode's knee: the voltage for 1 mA", () => {
  const knee = (d: (typeof DIODES)[keyof typeof DIODES]) => diodeVoltage(1e-3, d);
  expect(knee(DIODES.si)).toBeGreaterThan(0.55);
  expect(knee(DIODES.si)).toBeLessThan(0.7);
  expect(knee(DIODES.ge)).toBeGreaterThan(0.25);
  expect(knee(DIODES.ge)).toBeLessThan(0.35);
  expect(knee(DIODES.led)).toBeGreaterThan(1.7);
  expect(knee(DIODES.led)).toBeLessThan(1.9);
  expect(knee(DIODES.schottky)).toBeGreaterThan(0.15);
  expect(knee(DIODES.schottky)).toBeLessThan(0.3);
  // the curve goes back through its own knee, leaks about −Is in reverse, and its slope there is n·Vt / I
  expect(diodeCurrent(knee(DIODES.si), DIODES.si)).toBeCloseTo(1e-3, 9);
  expect(diodeCurrent(-1, DIODES.si) / DIODES.si.is).toBeCloseTo(-1, 6);
  expect(slopeResistance(knee(DIODES.si), DIODES.si)).toBeCloseTo((DIODES.si.n * VT) / 1e-3, 3);
});

test("the diode readout at the Voltage slider's top end: past the part's rating it says so, never a number like mega-amps", () => {
  // Shockley with no series resistance gave the Schottky 6.9e15 A at 1.74 V; silicon and germanium go as wild
  for (const part of ["schottky", "si", "ge"] as const) expect(currentText(1.74, part)).toBe(OVER_RATED);
  // under the rating it is still the number, with no prefix above amps
  expect(currentText(0.6, "si")).toBe("1.43 mA");
  expect(currentText(0.3, "schottky")).toMatch(/^[\d.]+ m?A$/);
});

test("an RC filter: 10 kΩ and 10 nF corner at 1.59 kHz, −3.01 dB there, −20 dB a decade on", () => {
  const fc = corner(1e4, 1e-8);
  expect(fc).toBeCloseTo(1591.55, 1);
  expect(responseDb(fc, 1e4, 1e-8, "low")).toBeCloseTo(-3.0103, 3);
  expect(responseDb(fc, 1e4, 1e-8, "high")).toBeCloseTo(-3.0103, 3);
  expect(responseDb(fc * 100, 1e4, 1e-8, "low") - responseDb(fc * 10, 1e4, 1e-8, "low")).toBeCloseTo(-20, 1);
  expect(responseDb(20, 1e4, 1e-8, "high")).toBeLessThan(-35);
  // the sound you hear is the same filter: the IIR's gain at the corner is −3.01 dB too
  for (const kind of ["low", "high"] as const) {
    const k = rcIir(fc, 48000, kind), w = (2 * Math.PI * fc) / 48000;
    const num = [k.feedforward[0]! + k.feedforward[1]! * Math.cos(w), -k.feedforward[1]! * Math.sin(w)];
    const den = [1 + k.feedback[1]! * Math.cos(w), -k.feedback[1]! * Math.sin(w)];
    expect(10 * Math.log10((num[0]! ** 2 + num[1]! ** 2) / (den[0]! ** 2 + den[1]! ** 2))).toBeCloseTo(-3.0103, 2);
  }
});

test("a PN junction's bands: the barrier is q(Vbi − V) and the Fermi level splits by qV", () => {
  const vbi = builtIn(SI_JUNCTION);
  expect(vbi).toBeCloseTo(0.7, 6);
  for (const v of [-2, 0, 0.4]) {
    const n = bandsAt(SI_JUNCTION, v, -6), p = bandsAt(SI_JUNCTION, v, 6), mid = bandsAt(SI_JUNCTION, v, 0);
    expect(p.ec - n.ec).toBeCloseTo(barrier(vbi, v), 9);
    expect(barrier(vbi, v)).toBeCloseTo(vbi - v, 9);
    expect(n.ec - n.ev).toBeCloseTo(SI_JUNCTION.gap, 9);
    expect(mid.efn - mid.efp).toBeCloseTo(v, 9);
  }
  // no bias: one flat Fermi level all along
  expect(bandsAt(SI_JUNCTION, 0, -6).efn).toBeCloseTo(bandsAt(SI_JUNCTION, 0, 6).efp, 9);
});

useBrowser("--autoplay-policy=no-user-gesture-required");

type Seen = { id: string; ranges: number; legend: number; before: string; after: string; fits: boolean; left: number; loopsAfter: number };

// Mounts each figure at 360 px, moves its first slider (and presses a button where it has one), then disposes it.
const JOURNEY = `(async () => {
  document.body.replaceChildren();
  document.body.style.cssText = "margin:0;background:#111315";
  const real = window.requestAnimationFrame.bind(window);
  window.__rafs = 0;
  window.requestAnimationFrame = (cb) => { window.__rafs++; return real(cb); };
  // n of the page's own frames, on the unwrapped requestAnimationFrame so they aren't counted as a figure's
  const frames = (n) => new Promise((r) => { let k = 0; const f = () => (++k >= n ? r() : real(f)); real(f); });
  const move = (input, v) => { input.value = String(v); input.dispatchEvent(new Event("input")); };
  const press = (el, words) => [...el.querySelectorAll("button")].find((b) => b.textContent.trim() === words).click();
  const steps = {
    "iv-curve": (el) => { move(el.querySelector("input[type=range]"), 0.585); },
    "band-diagram": (el) => { press(el, "PN junction"); move([...el.querySelectorAll("input[type=range]")].at(-1), 0.4); },
    "junction-bias": (el) => { move(el.querySelector("input[type=range]"), -5); },
    "rc-filter": (el) => { press(el, "High-pass"); },
  };
  const out = [];
  for (const id of Object.keys(steps)) {
    const el = document.createElement("div");
    el.style.width = "360px";
    document.body.append(el);
    const { mount } = await import("/src/learn/figures/" + id + ".ts");
    const dispose = mount(el, { still: false });
    await frames(2);
    const read = () => el.querySelector(".lf-read").textContent;
    const before = read();
    steps[id](el);
    const after = read();
    const fig = el.firstElementChild;
    const fits = fig.scrollWidth <= 360 && fig.getBoundingClientRect().width <= 360;
    const ranges = el.querySelectorAll("input[type=range]").length, legend = el.querySelectorAll(".lf-legend li").length;
    dispose();
    await frames(2);
    const n0 = window.__rafs;
    await frames(10); // a figure's loop left running would ask for a frame in each of these
    out.push({ id, ranges, legend, before, after, fits, left: el.childNodes.length, loopsAfter: window.__rafs - n0 });
    el.remove();
  }
  return out;
})()`;

test.skipIf(!hasChrome)("all four figures at 360 px: a slider moves each, and dispose leaves nothing running", async () => {
  const tab = await openTab(chrome.cdp, { w: 420, h: 900 }, true);
  try {
    await load(chrome.cdp, tab, new URL("course.html", vite.url).href, 0);
    await waitFor(tab, "the page", "document.readyState === 'complete'", 60_000);
    const seen = await tab.eval<Seen[]>(JOURNEY);
    expect(seen.map((s) => s.id)).toEqual(["iv-curve", "band-diagram", "junction-bias", "rc-filter"]);
    for (const s of seen) {
      expect({ id: s.id, ranges: s.ranges > 0, legend: s.legend > 2, fits: s.fits, left: s.left, loopsAfter: s.loopsAfter }).toEqual({ id: s.id, ranges: true, legend: true, fits: true, left: 0, loopsAfter: 0 });
      expect(s.after).not.toBe(s.before);
    }
    const [iv, band, junction, rc] = seen;
    const ma = Number(/I([\d.]+) mA/.exec(iv!.after)?.[1]);
    expect(ma).toBeGreaterThan(0.9); // the silicon diode's knee: about 1 mA at 0.585 V
    expect(ma).toBeLessThan(1.1);
    expect(band!.after).toContain("0.30 eV"); // 0.70 V built in, 0.40 V forward
    expect(Number(/W([\d.]+) µm/.exec(junction!.after)?.[1])).toBeGreaterThan(Number(/W([\d.]+) µm/.exec(junction!.before)?.[1]) * 2); // reverse bias widens it
    expect(rc!.before).toContain("1.59 kHz");
    expect(rc!.after).toContain("-3.01 dB");
  } finally {
    await tab.close();
  }
});

// Battery (#7976): a figure scrolled out of view asks for no frames; back in view it moves again. One through
// frameLoop (band-diagram) and one with its own loop (junction-bias, three.js).
const OFF_SCREEN = `(async () => {
  document.body.replaceChildren();
  document.body.style.cssText = "margin:0;background:#111315;height:6000px";
  const real = window.requestAnimationFrame.bind(window);
  window.__rafs = 0;
  window.requestAnimationFrame = (cb) => { window.__rafs++; return real(cb); };
  const frames = (n) => new Promise((r) => { let k = 0; const f = () => (++k >= n ? r() : real(f)); real(f); });
  const count = async () => { await frames(3); const n0 = window.__rafs; await frames(10); return window.__rafs - n0; };
  const out = [];
  for (const id of ["band-diagram", "junction-bias"]) {
    window.scrollTo(0, 0);
    const el = document.createElement("div");
    el.style.cssText = "width:360px;position:absolute;top:0;left:0";
    document.body.append(el);
    const { mount } = await import("/src/learn/figures/" + id + ".ts");
    const dispose = mount(el, { still: false });
    const seen = await count();
    window.scrollTo(0, 4000);
    const away = await count();
    window.scrollTo(0, 0);
    const back = await count();
    dispose();
    el.remove();
    out.push({ id, seen, away, back });
  }
  return out;
})()`;

test.skipIf(!hasChrome)("a moving figure stops while scrolled out of view and moves again when back", async () => {
  const tab = await openTab(chrome.cdp, { w: 420, h: 900 }, true);
  try {
    await load(chrome.cdp, tab, new URL("course.html", vite.url).href, 0);
    await waitFor(tab, "the page", "document.readyState === 'complete'", 60_000);
    const seen = await tab.eval<{ id: string; seen: number; away: number; back: number }[]>(OFF_SCREEN);
    expect(seen.map((s) => ({ id: s.id, seen: s.seen > 5, away: s.away, back: s.back > 5 }))).toEqual([
      { id: "band-diagram", seen: true, away: 0, back: true },
      { id: "junction-bias", seen: true, away: 0, back: true },
    ]);
  } finally {
    await tab.close();
  }
});

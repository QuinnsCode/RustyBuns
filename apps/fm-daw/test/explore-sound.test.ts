// Learn's sounds (#7422, #7432): every figure that plays a sound stays under the 0.3 cap at every setting of its
// controls, worked out from the same numbers and code the toy plays (its level times the peak of what it plays into
// `toySound`, which plays at TOY_LOUD), and only one sounds on a page at a time: starting a second toy's sound ends
// the first, whichever kind of toy either is.
import { expect, setDefaultTimeout, test } from "bun:test";
import { load, openTab } from "../../../scripts/chrome.ts";
import { CS, KINDS, noisePeak, RS } from "../src/learn/figures/rc-filter.ts";
import { corner } from "../src/learn/figures/figure-maths.ts";
import { SIZES } from "../src/learn/figures/toy-air.ts";
import { buzzSizes, HI, LEVEL as BUZZ, LO } from "../src/learn/figures/toy-buzz.ts";
import { CORNERS, LEVEL, soundPeak, type Kind } from "../src/learn/figures/toy-filter.ts";
import { CUT } from "../src/learn/figures/toy-gain.ts";
import { GUITAR_SIZE, HUM, HUM_SIZE } from "../src/learn/figures/toy-hum.ts";
import { GUITAR, toneParts, TOY_LOUD } from "../src/learn/figures/toy-kit.ts";
import { gainAt, TOP } from "../src/learn/figures/toy-loud.ts";
import { HI as DRIVE_HI, LO as DRIVE_LO, pluck } from "../src/learn/figures/toy-squash.ts";
import { chrome, hasChrome, useBrowser, vite, waitFor } from "./browser-kit.ts";

setDefaultTimeout(60_000); // slow: the squash toy's every pluck, and a page load on CI
useBrowser();

const RATES = [44100, 48000];
/** The peak of a `toneWave` made from `sizes`, looked for on a grid four times finer than the one that scaled it. */
const tonePeak = (sizes: readonly number[]) => {
  const parts = toneParts(sizes);
  let peak = 0;
  for (let i = 0; i < 8192; i++) {
    let v = 0;
    for (let k = 1; k < parts.length; k++) v += parts[k]! * Math.sin((k * i * 2 * Math.PI) / 8192);
    peak = Math.max(peak, Math.abs(v));
  }
  return peak;
};
const steps = (lo: number, hi: number, step: number) => Array.from({ length: Math.round((hi - lo) / step) + 1 }, (_, i) => lo + i * step);
const peakOf = (d: Float32Array) => d.reduce((m, v) => Math.max(m, Math.abs(v)), 0);

/** Each sound toy's loudest, out of the speakers, over every setting of its controls. */
const worst: Record<string, () => number> = {
  "toy-loud": () => TOY_LOUD * Math.max(...steps(0, TOP, 10).map(gainAt)),
  "toy-buzz": () => TOY_LOUD * BUZZ * Math.max(1, ...steps(LO, HI, 10).map((hz) => tonePeak(buzzSizes(hz)))),
  "toy-squash": () => {
    let m = 0;
    for (const sr of RATES) for (const drive of steps(DRIVE_LO, DRIVE_HI, 0.1)) for (const diodes of [true, false]) m = Math.max(m, peakOf(pluck(sr, drive, diodes)));
    return TOY_LOUD * m;
  },
  "rc-filter": () => {
    let m = 0;
    for (const sr of RATES) for (const kind of KINDS) for (const r of RS) for (const c of CS) m = Math.max(m, noisePeak(kind, corner(r, c), sr));
    return TOY_LOUD * m;
  },
  "toy-filter": () => {
    let m = 0;
    for (const sr of RATES) for (const kind of ["off", "low", "high"] as const satisfies readonly Kind[]) for (const fc of CORNERS) m = Math.max(m, LEVEL * soundPeak(kind, fc, sr));
    return TOY_LOUD * m;
  },
  "toy-air": () => TOY_LOUD * Math.max(...SIZES) * tonePeak([0, 1]),
  "toy-mic": () => TOY_LOUD * Math.max(tonePeak([0, 1]), tonePeak(GUITAR)),
  "toy-gain": () => TOY_LOUD * Math.max(...CUT.map(Math.abs)),
  // the guitar and the hum add, so the worst is both at their peaks at once, the loop joined
  "toy-hum": () => TOY_LOUD * (GUITAR_SIZE * tonePeak(GUITAR) + HUM_SIZE * tonePeak(HUM)),
};

for (const [toy, peak] of Object.entries(worst))
  test(`${toy} never plays louder than 0.3, at any setting`, () => {
    const p = peak();
    expect(p).toBeGreaterThan(0.05);
    // within a hundred-thousandth: `toneParts` scales a wave to 1 on a grid of 2048 points, and between them it can
    // reach a millionth or so past
    expect(p).toBeLessThanOrEqual(0.3 * (1 + 1e-5));
  });

test.skipIf(!hasChrome)("starting a second toy's sound ends the first, whichever kinds they are", async () => {
  const tab = await openTab(chrome.cdp, { w: 1100, h: 900 });
  const page = <T>(expr: string) => tab.eval<T>(`(async () => (${expr}))()`);
  try {
    await load(chrome.cdp, tab, `${vite.url}learn.html?lesson=explore-decibels`, 0);
    // every sound source any context starts, and whether it has been stopped: no sound card needed
    await page(`(() => {
      const live = (window.__live = []);
      const Real = window.AudioContext;
      window.AudioContext = class extends Real {
        createOscillator() { return watch(super.createOscillator(), this); }
        createBufferSource() { return watch(super.createBufferSource(), this); }
      };
      function watch(node, ctx) {
        const start = node.start.bind(node), stop = node.stop.bind(node), me = { toy: "", on: false, until: Infinity };
        node.start = (...a) => { me.on = true; live.push(me); return start(...a); };
        node.stop = (when) => { me.until = Math.min(me.until, when ?? 0); return stop(when); };
        me.ctx = ctx;
        return node;
      }
      return 0;
    })()`);
    // three sound toys on the page: the decibels one the lesson mounts, the air one (Make it loud) and the squash one
    await waitFor(tab, "the decibels toy", `!!document.querySelector('[data-figure-id="toy-loud"] [data-play]')`, 30_000);
    await page(`(async () => {
      for (const id of ["toy-air", "toy-squash"]) {
        const el = document.createElement("div");
        el.dataset.mine = id;
        document.body.append(el);
        (await import("/src/learn/figures/" + id + ".ts")).mount(el, { still: true });
      }
      return 0;
    })()`);
    const host = (id: string) => (id === "toy-loud" ? `document.querySelector('[data-figure-id="toy-loud"]')` : `document.querySelector('[data-mine="${id}"]')`);
    /** How many sources are sounding now: started, and not stopped by their context's time now. */
    const sounding = `window.__live.filter((s) => s.on && s.until > s.ctx.currentTime).length`;
    /** Presses a toy's Play (or Stop), then waits for `n` sources sounding: a sound stopped fades out first. */
    const press = async (id: string, n: number) => {
      await page(`(${host(id)}.querySelector("[data-play]").click(), 0)`);
      await waitFor(tab, `${n} sounding after ${id}`, `${sounding} === ${n}`, 10_000);
    };
    for (const [a, b] of [["toy-loud", "toy-air"], ["toy-air", "toy-squash"], ["toy-squash", "toy-loud"]] as const) {
      await press(a, 1);
      await press(b, 1); // the first one faded out and stopped
      expect(await page<string>(`${host(a)}.dataset.sound ?? ""`)).not.toBe("on");
      expect(await page<string>(`${host(b)}.dataset.sound ?? ""`)).toBe("on");
      await press(b, 0); // Stop
    }
  } finally {
    await tab.close();
  }
});

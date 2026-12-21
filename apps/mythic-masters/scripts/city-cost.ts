// What a city's filled streets cost a frame (#8279): `bun scripts/city-cost.ts [3,8,9]` stands in each city by day and
// at night, and turn about draws it filled and bare (the same page, so a busy machine weighs on both alike). It prints
// the median, the mean and the fastest tenth of each frame's own work (its code and the GPU's), and what the difference is.
// `city-cost.ts 8 workers 11` leaves only the workers out of the bare one, by day: what they cost by themselves.
import { join } from "node:path";
import { launchChrome, load, openTab, startVite, waitFor } from "../../../scripts/chrome.ts";

const only = process.argv[2]?.split(",").map(Number) ?? [3, 8, 9], ROUNDS = 5, drop = process.argv[3]?.split(",") ?? ["spans", "feet", "mids", "afloat", "workers", "reacts"], hours = process.argv[4]?.split(",").map(Number) ?? [11, 23];
const [vite, chrome] = await Promise.all([startVite(join(import.meta.dir, "..")), launchChrome(["--disable-frame-rate-limit", "--disable-gpu-vsync"])]);
const at = (l: number[], q: number) => l.toSorted((a, b) => a - b)[Math.floor(l.length * q)] ?? 0;
try {
  const tab = await openTab(chrome.cdp, { w: 1280, h: 720 }, false);
  await load(chrome.cdp, tab, `${vite.url}?world=1&a=hodag`, 1500);
  await waitFor(tab, "the world", "!!mythicMasters.world.state()", 60_000);
  await tab.eval(`(async () => { mythicMasters.journey.state().party[0].id = 'jersey-devil'; mythicMasters.world.enter(); mythicMasters.director.skip(); const w = mythicMasters.world; w.peace(true); for (let n = 1; n < 9; n++) w.beat(n); w.setWeather({ rain: 0, snow: 0, mist: 0 });
    const { CITIES, lifeOf } = await import("/src/world/cities.ts"), kept = new Map();
    window.cityStand = (n, hour, full) => { const l = lifeOf(CITIES.get(n).plan); if (!kept.has(n)) kept.set(n, { ...l }); const k = kept.get(n); for (const [name, v] of Object.entries(k)) l[name] = full || !Array.isArray(v) || !${JSON.stringify(drop)}.includes(name) ? v : []; w.leaveCity(); w.setHour(hour); w.enterCity(n); w.standCity(0, -2, 0); };
    // each frame's own work: its code, then the GPU made to finish what it was given
    const gl = [...document.querySelectorAll("canvas")].sort((a, b) => b.clientWidth - a.clientWidth)[0].getContext("webgl2"), raf = window.requestAnimationFrame.bind(window), px = new Uint8Array(4); let took = [];
    window.requestAnimationFrame = (cb) => raf((t) => { gl.finish(); const a = performance.now(); cb(t); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); const ms = performance.now() - a; if (ms > 2) took.push(ms); }); // under 2 ms is one of the page's light callbacks, not a drawn frame
    window.cityFrames = async (skip, count) => { took = []; while (took.length < skip + count) await new Promise((r) => setTimeout(r, 20)); return took.slice(skip, skip + count); }; })()`);
  for (const n of only) for (const hour of hours) {
    const got = { full: [] as number[], bare: [] as number[] };
    for (let i = 0; i < ROUNDS; i++) for (const full of i % 2 ? [true, false] : [false, true]) {
      await tab.eval(`cityStand(${n}, ${hour}, ${full})`);
      got[full ? "full" : "bare"].push(...await tab.eval<number[]>("cityFrames(40, 60)")); // the first frames build the people
    }
    const mean = (l: number[]) => { const k = l.toSorted((a, b) => a - b).slice(0, Math.floor(l.length * 0.9)); return k.reduce((a, b) => a + b, 0) / k.length; }; // the slowest tenth is somebody else's work
    const row = (q: number) => `${at(got.bare, q).toFixed(1)} bare, ${at(got.full, q).toFixed(1)} filled, ${(at(got.full, q) - at(got.bare, q)).toFixed(2)} ms more`;
    console.log(`${n} ${hour === 11 ? "day" : "night"}: median ${row(0.5)}; mean ${mean(got.bare).toFixed(2)} bare, ${mean(got.full).toFixed(2)} filled, ${(mean(got.full) - mean(got.bare)).toFixed(2)} ms more; fast tenth ${row(0.1)}`);
  }
} finally { chrome.stop(); vite.stop(); }

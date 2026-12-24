// The frame budget with a titan on screen, and during the two long films in the open world (#8234):
//   bun scripts/titan-budget.ts [--only desktop|phone] [--what blue-ox,megalodon,leviathan,blue-ox-entrance,cedar-works-entrance]
// Serves the build and opens a tab per row, as scripts/walk-budget.ts does. A titan: you stand in its country looking at
// it, from its rise until it takes you or HUNT_S is up, so it comes from far off to filling the screen. A film: the
// whole of it, once its set is built. test/budget.test.ts holds the limits with MM_BUDGET=1.
import { launchChrome, load, openTab, waitFor } from "../../../scripts/chrome.ts";
import { arr, bool, check, num, obj, str } from "@rustybuns/util/guard";
import { serveBuild, VIEWS } from "./walk-budget.ts";

export const TITAN_ROWS = ["blue-ox", "megalodon", "leviathan"] as const, FILM_ROWS = ["blue-ox-entrance", "cedar-works-entrance"] as const;
export type What = (typeof TITAN_ROWS)[number] | (typeof FILM_ROWS)[number];
const isFilm = (w: What) => FILM_ROWS.some((f) => f === w);
const HUNT_S = 40;

export interface TitanRow { what: What; view: "desktop" | "phone"; secs: number; p50: number; p95: number; max: number; /** seconds in, of each frame over 50 ms */ over50: number[]; callsMax: number; trianglesMax: number; real: boolean; near: number; noise: string[] }
const n = () => num(-1e15, 1e15);
const Got = obj({ done: bool(), ms: arr(n(), 1e5, { min: 0 }), calls: n(), triangles: n(), near: n(), real: bool(), last: str(40, { min: 0 }) });

/** Runs in the page: every frame timed while `on` says so, the camera kept on the titan. */
const TIME = (film: boolean) => `(() => {
  const g = mythicMasters, out = window.__got = { done: false, ms: [], calls: 0, triangles: 0, near: 1e9, real: ${film}, last: "" };
  const t0 = performance.now(); let last = t0, i = 0;
  const f = (now) => {
    out.ms.push(now - last); last = now;
    if (i++ % 10 === 0) {
      const p = g.perf(); out.calls = Math.max(out.calls, p.calls); out.triangles = Math.max(out.triangles, p.triangles);
      const h = g.titans.state().hunt, playing = g.films.state().playing;
      if (${film}) { if (!playing) out.done = true; }
      else if (!h || g.titans.state().soul !== null || now - t0 > ${(9 + HUNT_S) * 1000}) out.done = true;
      else { out.near = Math.min(out.near, h.d); out.real = h.real; out.last = h.phase; g.world.face(h.x, h.z); }
    }
    if (!out.done) requestAnimationFrame(f);
  };
  requestAnimationFrame(f);
})()`;

export async function titanBudget({ only, what = [...TITAN_ROWS, ...FILM_ROWS] }: { only?: TitanRow["view"]; what?: readonly What[] } = {}): Promise<TitanRow[]> {
  const { url, stop: unserve } = await serveBuild();
  const { cdp, stop } = await launchChrome();
  const rows: TitanRow[] = [];
  try {
    for (const [view, size, mobile] of VIEWS) for (const w of what) {
      if (only && only !== view) continue;
      const tab = await openTab(cdp, size, mobile);
      await load(cdp, tab, `${url}?world=1&a=jackalope`, 3000);
      await waitFor(tab, "the world", "!!mythicMasters.world.state()?.ground.loaded", 60_000);
      const settled = `(mythicMasters.director.skip(), mythicMasters.book.close(), true) && (() => { const s = mythicMasters.world.state(); return !s.shot && !s.rising.length && s.ground.loaded && !s.ground.patches.dirty.some(Boolean); })()`;
      await tab.eval("mythicMasters.world.peace(true); mythicMasters.journey.clearTo(1, 0); for (const n of [1, 3, 5]) mythicMasters.world.beat(n)");
      await waitFor(tab, "the regions open", settled, 60_000);
      if (isFilm(w)) {
        const id = w.slice(0, -"-entrance".length);
        await tab.eval(`void mythicMasters.films.play("${id}", "entrance")`);
        await waitFor(tab, "the film", "mythicMasters.films.state().playing !== null", 90_000, "mythicMasters.films.state()");
      } else {
        await tab.eval("mythicMasters.world.setHour(11); mythicMasters.world.setWeather({ rain: 0, snow: 0, mist: 0 })");
        for (let i = 0; i < 2; i++) {
          await tab.eval(`(() => { const s = mythicMasters.titans.stage("${w}"); mythicMasters.world.teleport(s.x, s.z); })()`);
          await Bun.sleep(500);
          await waitFor(tab, "its country", settled, 30_000);
        }
        if (!await tab.eval<boolean>(`mythicMasters.titans.summon("${w}")`)) throw new Error(`${w} would not come`);
        // Its film (the first time, alone) is a row of its own: skipped here, so what is timed is the world with it up.
        await waitFor(tab, "its rise", `mythicMasters.director.skip(), mythicMasters.titans.state().hunt?.phase === "rise" || mythicMasters.titans.state().hunt?.phase === "hunt"`, 40_000, "mythicMasters.titans.state()");
        await waitFor(tab, "no film", "(mythicMasters.director.skip(), mythicMasters.films.state().playing === null)", 20_000);
      }
      await tab.eval(TIME(isFilm(w)));
      let got = check(Got, null);
      for (let i = 0; i < 90 && !got?.done; i++) { await Bun.sleep(1000); got = check(Got, await tab.eval<unknown>("window.__got")); }
      if (!got?.done) throw new Error(`${view} ${w}: it never ended`);
      const ms = got.ms.slice(2), sorted = [...ms].sort((a, b) => a - b), r1 = (x: number) => +x.toFixed(1), at = (p: number) => r1(sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))] ?? NaN);
      let t = 0; const over50: number[] = [];
      for (const x of ms) { t += x; if (x > 50) over50.push(r1(t / 1000)); }
      rows.push({ what: w, view, secs: r1(t / 1000), p50: at(0.5), p95: at(0.95), max: at(1), over50, callsMax: got.calls, trianglesMax: got.triangles, real: got.real, near: got.near, noise: tab.noise.slice(0, 3) });
      console.log(JSON.stringify(rows.at(-1)));
      await tab.close();
    }
  } finally { stop(); unserve(); }
  return rows;
}

if (import.meta.main) {
  const argv = process.argv.slice(2), opt = (k: string) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : undefined; };
  const only = opt("--only"), asked = opt("--what")?.split(",");
  await titanBudget({ only: only === "desktop" || only === "phone" ? only : undefined, what: asked && [...TITAN_ROWS, ...FILM_ROWS].filter((w) => asked.includes(w)) });
}

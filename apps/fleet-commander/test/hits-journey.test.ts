// Hits through the running page: a shield hit draws a flare and a hull hit draws sparks, each on the hits the sim
// itself took; a cruiser breaks in stages; the flagship's view shakes when she is hit, and never under reduced motion.
import { afterAll, beforeAll, expect, setDefaultTimeout, test } from "bun:test";
import { join } from "node:path";
import { launchChrome, load, openTab, startVite, waitFor, type Tab } from "../../../scripts/chrome.ts";

setDefaultTimeout(240_000); // slow: boots vite cold, and a runner with no graphics card can take a second over a frame

let chrome: Awaited<ReturnType<typeof launchChrome>>;
let vite: Awaited<ReturnType<typeof startVite>>;
beforeAll(async () => { [chrome, vite] = await Promise.all([launchChrome(), startVite(join(import.meta.dir, ".."))]); });
afterAll(() => { chrome?.stop(); vite?.stop(); });

type Fired = { shieldHit: number; hullHit: number; struck: number; shield: number; drive: number; engine: number };
type Look = { shield: number; hull: number; hurt: number; drained: number; fired: Fired; flares: number; sparks: number; shake: number };

/** The Armada, `skip` seconds in without drawing, then drawn every `step` seconds until `done` (an expression on the
 *  look `l`). Each look says how many ships the sim hit hard on the shield and on the hull, how many lost any of either, and what was drawn. */
async function play(tab: Tab, skip: number, step: number, done: string) {
  await load(chrome.cdp, tab, vite.url, 0);
  await waitFor(tab, "the game", "!!window.fleetCommander?.state().battle", 60_000);
  return tab.eval<Look[]>(`(async () => {
    const f = fleetCommander, frame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    f.scenes(false); f.moments(false); f.armada(1); f.pause(true); f.run(${skip}); await frame();
    const looks = []; let was = f.state();
    for (let i = 0; i < 120; i++) {
      f.run(${step}); await frame();
      const now = f.state(), l = { shield: 0, hull: 0, hurt: 0, drained: 0, fired: {}, ...now.view.blasts.live };
      for (const s of now.battle.ships) {
        const o = was.battle.ships.find((x) => x.id === s.id);
        if (!o || s.dead) continue;
        if (o.hull > s.hull) l.hurt++; if (o.shield > s.shield) l.drained++;
        if (o.hull - s.hull > 20) l.hull++; else if (o.shield - s.shield > 40) l.shield++;
      }
      for (const k of ["shieldHit", "hullHit", "struck", "shield", "drive", "engine"]) l.fired[k] = now.view.blasts.fired[k] - was.view.blasts.fired[k];
      looks.push(l); was = now;
      if (${done}) break;
    }
    return looks; })()`);
}
const sum = (looks: Look[], k: keyof Fired) => looks.reduce((n, l) => n + l.fired[k], 0);

test("a shield hit flares, a hull hit sparks, and a cruiser loses its shields, its drive, then its engines", async () => {
  const looks = await play(await openTab(chrome.cdp, { w: 400, h: 260 }), 72, 0.25, "l.fired.engine > 0");
  const rang = looks.filter((l) => l.shield && !l.hurt), thud = looks.filter((l) => l.hull && !l.drained);
  expect(rang.length).toBeGreaterThan(0);
  expect(thud.length).toBeGreaterThan(0);
  for (const l of rang) { expect(l.fired.shieldHit).toBeGreaterThanOrEqual(l.shield); expect(l.fired.hullHit).toBe(0); expect(l.flares).toBeGreaterThan(0); }
  for (const l of thud) { expect(l.fired.hullHit).toBeGreaterThanOrEqual(l.hull); expect(l.fired.shieldHit).toBe(0); expect(l.sparks).toBeGreaterThan(0); }
  const first = (k: keyof Fired) => looks.findIndex((l) => l.fired[k] > 0);
  expect(first("shield")).toBeGreaterThanOrEqual(0);
  expect(first("drive")).toBeGreaterThan(first("shield"));
  expect(first("engine")).toBeGreaterThan(first("drive"));
});

test("the flagship's view shakes when she is hit, and holds still under reduced motion", async () => {
  const struck = async (calm: boolean) => {
    const tab = await openTab(chrome.cdp, { w: 400, h: 260 });
    if (calm) await tab.call("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
    return play(tab, 108, 1, "looks.length >= 8");
  };
  const loud = await struck(false), still = await struck(true);
  expect(sum(loud, "struck")).toBeGreaterThan(0);
  expect(Math.max(...loud.map((l) => l.shake))).toBeGreaterThan(0);
  expect(sum(still, "struck")).toBe(0);
  expect(Math.max(...still.map((l) => l.shake))).toBe(0);
  expect(sum(still, "hullHit")).toBe(sum(loud, "hullHit")); // the same hits, drawn all the same
});

// Explosions through the running page: the Armada plays on, fighters pop, and the first Liberation capital ship to
// break goes as a set piece (staged blasts, debris, its light on the hulls round it, a shake), all under the frame
// budget; with reduced motion asked for, the same death throws no shake.
import { afterAll, beforeAll, expect, setDefaultTimeout, test } from "bun:test";
import { join } from "node:path";
import { launchChrome, load, openTab, startVite, until, waitFor, type Tab } from "../../../scripts/chrome.ts";

setDefaultTimeout(240_000); // slow: boots vite cold and plays a big battle to its first capital death, twice

let chrome: Awaited<ReturnType<typeof launchChrome>>;
let vite: Awaited<ReturnType<typeof startVite>>;
beforeAll(async () => {
  [chrome, vite] = await Promise.all([launchChrome(), startVite(join(import.meta.dir, ".."))]);
});
afterAll(() => { chrome?.stop(); vite?.stop(); });

type Fired = { pop: number; torp: number; hull: number; capital: number; shakes: number };
type Blasts = { fired: Fired; live: { glows: number; sparks: number; rings: number; debris: number; wrecks: number; light: number; shake: number } };
type View = { blasts: Blasts; drawMs: { p50: number; p95: number; max: number; of: number } };
const CAPITAL = ["destroyer", "cruiser", "carrier", "station", "bulwark", "dreadnought"];

const view = (tab: Tab) => tab.eval<View>("fleetCommander.state().view");

/** Play the Armada a second at a time, the camera over whichever Liberation capital ship has the least hull left,
 *  until one breaks up. Returns the frames' worst sights while its blasts were live. */
async function toFirstCapitalDeath(tab: Tab) {
  await load(chrome.cdp, tab, vite.url, 0);
  await waitFor(tab, "the game", "!!window.fleetCommander?.state().battle", 60_000);
  await tab.eval("(fleetCommander.scenes(false), fleetCommander.armada(1), fleetCommander.pause(true), 0)");
  // Each look steps the sim a second and waits two drawn frames, then asks whether a capital ship has gone.
  await until(tab, `(async () => {
      const b = fleetCommander.state().battle, cap = ${JSON.stringify(CAPITAL)};
      const t = b.ships.filter((x) => x.side === "rim" && !x.dead && cap.includes(x.kind)).sort((a, c) => a.hull - c.hull)[0];
      if (t) fleetCommander.camera(t.x, t.z, 2200);
      fleetCommander.run(1);
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      return fleetCommander.state().view.blasts.fired.capital > 0; })()`, "a Liberation capital ship's death", 180_000, 0);
  // The set piece plays out on the page (paused: the sim holds, the view's blasts run on their clock). Sample every
  // drawn frame until its light has come and gone and the blasts, shards and shake are spent (or 1200 frames).
  const most = await tab.eval<Blasts["live"]>(`new Promise((done) => {
      const most = { light: 0, shake: 0, glows: 0, debris: 0, wrecks: 0, rings: 0, sparks: 0 };
      let frames = 0, lit = false;
      const look = () => {
        const l = fleetCommander.state().view.blasts.live;
        for (const k of Object.keys(most)) most[k] = Math.max(most[k], l[k]);
        lit ||= l.light > 0;
        const spent = lit && l.light === 0 && l.glows === 0 && l.debris === 0 && l.shake === 0;
        if (spent || ++frames >= 1200) done(most); else requestAnimationFrame(look);
      };
      requestAnimationFrame(look);
    })`);
  return { most, after: await view(tab) };
}

test("a big battle's explosions: pops, a capital ship's set piece with light and a shake, under the frame budget", async () => {
  const tab = await openTab(chrome.cdp, { w: 1100, h: 760 });
  const { most, after } = await toFirstCapitalDeath(tab);
  console.log(JSON.stringify({ most, fired: after.blasts.fired, drawMs: after.drawMs }));
  const f = after.blasts.fired;
  expect(f.capital).toBeGreaterThan(0);
  expect(f.pop).toBeGreaterThan(5); // fighters popping through the fight
  expect(f.hull).toBeGreaterThan(f.capital); // the corvettes broke up before it
  expect(f.shakes).toBeGreaterThan(0);
  // Every part of the set piece was on screen: blasts, shards, a shockwave, sparks, light on the hulls, the shake.
  expect(most.glows).toBeGreaterThan(8);
  expect(most.debris).toBeGreaterThan(10);
  expect(most.rings).toBeGreaterThan(0);
  expect(most.sparks).toBeGreaterThan(20);
  expect(most.light).toBeGreaterThan(1);
  expect(most.shake).toBeGreaterThan(0);
  expect(after.blasts.live.wrecks).toBeGreaterThan(9); // the fire is out and the great pieces still drift there
  // The frame budget: the view's whole draw (blasts, ships, craft, fire, render calls) on the main thread, over the
  // last 240 frames, the set piece among them.
  expect(after.drawMs.of).toBeGreaterThan(30);
  expect(after.drawMs.p95).toBeLessThan(16); // a 60 Hz frame
});

test("with reduced motion, a capital ship's death throws no shake", async () => {
  const tab = await openTab(chrome.cdp, { w: 1100, h: 760 });
  await tab.call("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
  const { most, after } = await toFirstCapitalDeath(tab);
  expect(after.blasts.fired.capital).toBeGreaterThan(0);
  expect(after.blasts.fired.shakes).toBe(0);
  expect(most.shake).toBe(0);
  expect(most.light).toBeGreaterThan(1); // the rest of the set piece still plays
});

// How smoothly creatures walk the open world (#8226): one of each family through the same measure scripts/walk-smooth.ts
// prints for all of them, held to limits a little over what they walk at now; and your line-up in the running game.
import { afterAll, describe, expect, setDefaultTimeout, test } from "bun:test";
import { alongTrail, type Crumb } from "../src/world/walker3d.ts";
import { feetDown, lineWalk, serveFiles, wildWalk } from "../scripts/walk-smooth.ts";
import { chromePath, launchChrome, load, openTab, startVite, waitFor } from "./chrome-kit.ts";

setDefaultTimeout(180_000); // slow: vite serves the game cold, then the world builds in headless Chrome

describe("one of each family", () => {
  const stop = serveFiles();
  afterAll(stop);
  // canine, feline, hoofed, heavy, sprawling, two legs, backward feet, a hopper, a hare, wings, no legs, six legs
  test.each(["black-shuck", "wampus-cat", "qilin", "hodag", "tatzelwurm", "oni", "mapinguari", "loveland-frogman", "jackalope", "roc", "imugi", "ushi-oni"])("%s walks, runs, turns, stops and climbs without a jolt", async (id) => {
    for (const r of [await lineWalk(id), await wildWalk(id)]) {
      // before #8226 a place in the line-up jumped from crumb to crumb: hips at a million and more, feet dragged half the way
      expect(r.hips).toBeLessThan(20_000);
      expect(r.head).toBeLessThan(60_000);
      expect(r.feet).toBeLessThan(250_000);
      expect(r.drag).toBeLessThan(0.08);
      expect(r.turn).toBeLessThan(260);
    }
  });

  // legs with no joint of their own (the first four) were dropped and stepped again a frame after they landed: the afanc's
  // feet were down a seventh of the time (#8254)
  test.each(["afanc", "grootslang", "nue", "emela-ntouka", "mokele-mbembe", "black-shuck", "minotaur",
    // legs that stand straight, and a foot set down ahead of its leg (#8277)
    "qilin", "dover-demon", "jersey-devil", "bunyip"])("%s keeps each foot down at a walk about as long as a real animal does", async (id) => {
    expect((await feetDown(id))[0]).toBeGreaterThan(0.5);
  });
});

test("a place in the line-up moves as far as you do, round a corner too, and never jumps", () => {
  const crumbs: Crumb[] = [], me = { x: 0, z: 0 };
  let was = alongTrail(crumbs, 0, 0, 0, 2), worst = 0;
  for (let i = 0; i < 600; i++) {
    const yaw = i < 300 ? 0 : Math.PI / 2, step = 5 / 60;
    me.x += Math.cos(yaw) * step; me.z += Math.sin(yaw) * step;
    const last = crumbs[0];
    if (!last || Math.hypot(last.x - me.x, last.z - me.z) > 0.8) crumbs.unshift({ ...me, yaw });
    const at = alongTrail(crumbs, me.x, me.z, yaw, 2);
    worst = Math.max(worst, Math.hypot(at.x - was.x, at.z - was.z));
    was = at;
  }
  expect(worst).toBeLessThan(0.15);
  expect(Math.hypot(was.x - me.x, was.z - me.z)).toBeCloseTo(4.8, 1);
});

type Walking = { den: string; id: string; loaded: boolean; x: number; z: number; yaw: number; speed: number; off: number };

test.skipIf(!chromePath())("your line-up walks behind you in the running game, turning in arcs, its planted feet on the ground", async () => {
  const [chrome, vite] = await Promise.all([launchChrome(), startVite(new URL("..", import.meta.url).pathname)]);
  try {
    const tab = await openTab(chrome.cdp, { w: 1280, h: 720 }, false, true);
    await load(chrome.cdp, tab, new URL("/?world=1&a=hodag&draw=0&quality=low", vite.url).href, 3000);
    await waitFor(tab, "the world", "!!mythicMasters.world.state()", 60_000);
    expect(await tab.eval<boolean>(`mythicMasters.journey.begin(["hodag", "squonk", "agropelter"])`)).toBe(true);
    await tab.eval("mythicMasters.director.skip(); mythicMasters.world.peace(true)");
    const team = `(mythicMasters.director.skip(), mythicMasters.world.walkers().filter((w) => !w.den))`;
    await waitFor(tab, "the line-up loaded", `${team}.length === 3 && ${team}.every((w) => w.loaded)`, 60_000, team);
    // walk ahead, then square off to the right, reading every frame
    const seen = await tab.eval<Walking[][]>(`(async () => {
      const out = [], frame = () => new Promise((r) => requestAnimationFrame(r));
      for (const key of ["KeyW", "KeyD"]) {
        mythicMasters.hold([key]);
        for (const end = performance.now() + 4000; performance.now() < end;) { await frame(); out.push(${team}); }
      }
      mythicMasters.hold(null);
      return out;
    })()`);
    const lead = seen.map((s) => s[0]!), far = Math.hypot(lead.at(-1)!.x - lead[0]!.x, lead.at(-1)!.z - lead[0]!.z);
    expect(far).toBeGreaterThan(3);
    expect(Math.max(...lead.map((w) => w.speed))).toBeLessThan(6);
    // the old line-up snapped to a crumb's heading in one frame
    const turns = lead.slice(1).map((w, i) => Math.abs(Math.atan2(Math.sin(w.yaw - lead[i]!.yaw), Math.cos(w.yaw - lead[i]!.yaw))));
    expect(Math.max(...turns)).toBeLessThan(0.7);
    expect(Math.max(...lead.slice(30).map((w) => w.off))).toBeLessThan(0.25);
  } finally {
    chrome.stop(); vite.stop();
  }
});

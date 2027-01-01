// A level is made from whatever a page has on it, so the promise is that it can always be finished: play the way
// through that came with it, among its mines and drones.
import { expect, test } from "bun:test";
import { mulberry32 } from "@rustybuns/util";
import { build, DOOR_R, DRONE_R, droneAt, MINE_R, SWITCH_R, touches, type Solid } from "../src/level.ts";
import { body, guesses, step, world } from "../src/sim.ts";

/** A page like a repo's: a bar of tabs, some buttons, and a table of files with a column of links. */
function page(seed: number, w: number, h: number): Solid[] {
  const r = mulberry32(seed), out: Solid[] = [];
  const text = (x: number, y: number, long: number, hook = false) => out.push({ x, y, w: Math.round(long), h: 12, kind: "text", hook });
  for (let x = 20; x < w - 120; x += 110) text(x, 50, 40 + r() * 50, true);
  for (let i = 0; i < 3; i++) out.push({ x: Math.round(r() * (w - 150)), y: 100 + Math.round(r() * 60), w: 110, h: 32, kind: "button", hook: true });
  const gap = 26 + Math.round(r() * 24);
  for (let y = 200; y < h - 40; y += gap) { text(40, y, 60 + r() * 90, true); text(300, y, 150 + r() * 200); if (r() < 0.7) text(w - 200, y, 60 + r() * 80, true); }
  return out;
}

test("every level can be finished on foot, past its mines and drones", () => {
  for (let seed = 1; seed <= 12; seed++) {
    const [w, h] = seed % 3 ? [1280, 720] : [820, 600], level = build(page(seed, w, h), w, h, seed, seed % 5);
    if (!level) throw new Error(`seed ${seed}: no level`);
    const me = body(level.start.x, level.start.y);
    let on = false;
    level.way.forEach((keys, t) => {
      step(level.world, me, keys);
      if (touches(me, level.switch, SWITCH_R)) on = true;
      const hit = me.dead ? "a fall" : level.mines.some((m) => touches(me, m, MINE_R)) ? "a mine" : level.drones.some((d) => touches(me, droneAt(d, t + 1), DRONE_R)) ? "a drone" : "";
      if (hit) throw new Error(`seed ${seed}, step ${t}: ${hit}`);
    });
    expect({ seed, on, out: touches(me, level.door, DOOR_R), mines: level.mines.length > 2, gold: level.gold.length > 8 }).toEqual({ seed, on: true, out: true, mines: true, gold: true });
  }
}, 60_000); // slow: twelve whole searches

test("a bare page is no level", () => expect(build([], 300, 200, 1, 0)).toBeNull());

test("the rope swings the ninja under its anchor and throws it on when let go", () => {
  const air = world([], 1280, 720), me = { ...body(500, 300), ground: false }, hook = { x: 600, y: 200 };
  let far = 0;
  for (let i = 0; i < 200 && me.x < 605; i++) { step(air, me, 0, hook); far = Math.max(far, Math.hypot(me.x - hook.x, me.y - hook.y)); }
  expect(far).toBeLessThan(145);
  expect(me.x).toBeGreaterThan(600);
  const { vx } = me;
  for (let i = 0; i < 10; i++) step(air, me, 0);
  expect(vx).toBeGreaterThan(2);
  expect(me.vx).toBe(vx);
});

test("a rope tied to something under the floor holds him there, and does not slam him", () => {
  const floor = world([{ x: 0, y: 300, w: 1280, h: 12 }], 1280, 720), me = body(600, 291);
  for (let i = 0; i < 240; i++) step(floor, me, 0, { x: 600, y: 500 });
  expect({ dead: me.dead, y: me.y }).toEqual({ dead: false, y: 291 });
});

test("the rope's first guess is what the cursor points at, never what is under his feet", () => {
  const at = (x: number, y: number) => ({ x, y, w: 60, h: 20 }), me = { x: 400, y: 300 };
  const under = at(380, 380), near = at(500, 200), far = at(650, 120);
  const first = (x: number, y: number) => guesses([under, near, far], me, { x, y })[0]?.box;
  expect([first(660, 130), first(510, 260), first(400, 390)]).toEqual([far, near, near]);
});

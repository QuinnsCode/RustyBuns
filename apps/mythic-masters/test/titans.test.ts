// The titans' rules (src/world/titans.ts, #8223), headless: stand still and each one takes you; keep moving and you live;
// a fire keeps you safe; and the clock brings one up a region about every third day, the same for a whole party.
import { expect, test } from "bun:test";
import { DAY } from "../src/world/day.ts";
import { dueAt, EVERY, follow, LASTS, leads, newChase, newHunt, payOf, refugeFor, riseAt, sideOf, stepChase, stepHunt, tellOf, TITANS, unheard, yields, type Ground, type Prey, type Titan } from "../src/world/titans.ts";

const RUN = 5; // metres a second on foot (net/party.ts PACE.run)
/** A straight coast: the sea where x < 0, land where x > 0; for the ox, land everywhere. */
const coast: Ground = (x) => (x < 0 ? Math.max(-3, x * 0.05) : Math.min(8, x * 0.05));
const land: Ground = () => 5;

/** Plays a whole visit against `move`, who starts by the water's edge (or in a field). True when it took them. */
function visit(titan: Titan, move: (me: Prey, h: ReturnType<typeof newHunt>, dt: number) => void, seed = 1): boolean {
  const ground = titan.swims ? coast : land, me: Prey = { id: "you", x: 6, z: 0, hidden: false, safe: false };
  const at = riseAt(titan, me, ground, seed);
  if (!at) throw new Error(`${titan.id} has nowhere to rise`);
  const h = newHunt(titan, at, me), dt = 1 / 60;
  for (let t = 0; t < LASTS + 1; t += dt) {
    if (h.phase === "hunt") move(me, h, dt);
    for (const e of stepHunt(h, dt, [me], ground)) { if (e.kind === "took") return true; if (e.kind === "gone") return false; }
  }
  throw new Error("it never left");
}

for (const titan of TITANS) {
  test(`${titan.id}: stand still and it takes you, wherever it comes up`, () => {
    for (let seed = 1; seed <= 8; seed++) expect({ seed, took: visit(titan, () => {}, seed) }).toEqual({ seed, took: true });
  });
  test(`${titan.id}: run and you live`, () => {
    for (let seed = 1; seed <= 8; seed++) {
      // off a coast, inland; from the ox, across its path
      const took = visit(titan, (me, h, dt) => {
        const a = titan.swims ? 0 : h.yaw + Math.PI / 2;
        me.x += Math.cos(a) * RUN * dt; me.z += Math.sin(a) * RUN * dt;
      }, seed);
      expect({ seed, took }).toEqual({ seed, took: false });
    }
  });
  test(`${titan.id}: by a fire it can't touch you`, () => expect(visit(titan, (me) => { me.safe = true; })).toBe(false));
}

test("trees hide you: it goes to where it last saw you, not to where you are", () => {
  const ox = TITANS.find((t) => t.id === "blue-ox")!;
  expect(visit(ox, (me, _h, dt) => { me.hidden = true; if (me.z < 60) me.z += RUN * dt; })).toBe(false);
});

/** Runs from the ox on open ground, going where `way` says; the run, or null when it took you. */
function flee(way: (me: Prey, h: ReturnType<typeof newHunt>) => number, seed: number, step: (me: Prey) => void = () => {}) {
  const ox = TITANS.find((t) => t.id === "blue-ox")!, me: Prey = { id: "you", x: 0, z: 0, hidden: false, safe: false }, h = newHunt(ox, riseAt(ox, me, land, seed)!, me), c = newChase(), dt = 1 / 60;
  for (let t = 0; t < LASTS; t += dt) {
    if (h.phase === "hunt") { const a = way(me, h); me.x += Math.cos(a) * RUN * dt; me.z += Math.sin(a) * RUN * dt; }
    step(me);
    const events = stepHunt(h, dt, [me], land);
    if (events.some((e) => e.kind === "took")) return null;
    if (stepChase(c, h, dt, me, events)) return { ...c, t: h.t };
  }
  throw new Error("it never ended");
}

test("the ox's chase: running straight off is not enough, a fire or its flank is, and the run is told once", () => {
  for (let seed = 1; seed <= 8; seed++) {
    expect(flee((me, h) => Math.atan2(me.z - h.z, me.x - h.x), seed)).toBeNull(); // it gets faster than you
    const spent = flee((_me, h) => h.yaw + Math.PI / 2, seed), fire = flee((me) => Math.atan2(-me.z, 250 - me.x), seed, (me) => { me.safe = Math.hypot(me.x - 250, me.z) < 5; });
    expect(spent?.how).toBe("spent");
    expect(fire?.how).toBe("safe");
    expect(fire!.t).toBeLessThan(spent!.t); // the fire ends it early
    expect(spent!.m).toBeGreaterThan(300);
    expect(payOf(spent!)).toBeGreaterThan(80);
  }
  // by the fire all along: it ends, and pays nothing
  const sat = flee(() => 0, 1, (me) => { me.x = me.z = 0; me.safe = true; });
  expect([sat?.how, payOf(sat!)]).toEqual(["safe", 0]);
});

test("water bogs the ox down and trees hold it back", () => {
  const ox = TITANS.find((t) => t.id === "blue-ox")!, me: Prey = { id: "you", x: 900, z: 0, hidden: false, safe: false };
  const went = (on: "open" | "trees" | "water") => { const h = newHunt(ox, { x: 0, z: 0 }, me, 30); for (let i = 0; i < 600; i++) stepHunt(h, 1 / 60, [me], land, () => on); return h.x; };
  expect(went("trees")).toBeLessThan(went("open") * 0.85);
  expect(went("water")).toBeLessThan(went("trees") * 0.75);
});

test("the refuge to run for is the nearest, unless the ox stands in the way", () => {
  const near = { x: 200, z: 0, kind: "fire" as const }, other = { x: -300, z: 0, kind: "house" as const };
  expect(refugeFor({ x: 0, z: 0 }, { x: 0, z: 150 }, [near, other], null)).toBe(near);
  expect(refugeFor({ x: 0, z: 0 }, { x: 150, z: 0 }, [near, other], null)).toBe(other);
  expect(refugeFor({ x: 0, z: 0 }, { x: 150, z: 0 }, [], null)).toBeNull();
});

test("with no refuge the way out is off its flank, and never into the sea", () => {
  const h = newHunt(TITANS.find((t) => t.id === "blue-ox")!, { x: -100, z: 0 }, { x: 0, z: 0 }), me = { x: 0, z: 5 }; // it walks east, and you are a little south of its path
  expect(sideOf(h, me, () => true).z).toBeGreaterThan(100);
  expect(sideOf(h, me, (p) => p.z < 20).z).toBeLessThan(-100);
});

test("a region's titan is up once every few days, at its own hour, the same whoever asks", () => {
  for (const titan of TITANS) {
    let up = 0;
    for (let d = 0; d < EVERY * 4; d++) {
      const rose = Array.from({ length: DAY }, (_, s) => dueAt(titan.region, d * DAY + s)).filter((x) => x !== null);
      if (rose.length) { up++; expect(rose.every((r) => r.titan.id === titan.id)).toBe(true); }
    }
    expect(up).toBe(4);
  }
  expect(dueAt(2, 12345)).toBeNull(); // no titan lives there
});

for (const titan of TITANS) test(`${titan.id}: two pages that see their friend late and hiding keep one titan, told once a second`, () => {
  const ground = titan.swims ? coast : land, start = { x: 6, z: 0 }, at = riseAt(titan, start, ground, 1);
  if (!at) throw new Error("nowhere to rise");
  // Ada runs up the coast and Bo down it. Bo's page began the hunt somewhere else, and each sees the other hidden.
  const ada = newHunt(titan, at, start), bo = newHunt(titan, { x: at.x - 150, z: at.z + 200 }, start), dt = 1 / 30;
  let worst = 0;
  for (let i = 0, told = 0; ada.t < LASTS - 1; i++) {
    const z = Math.max(0, ada.t - 15) * RUN, who = (me: "a" | "b"): Prey[] => [{ id: "a", x: 6, z, hidden: me === "b", safe: false }, { id: "b", x: 6, z: -z, hidden: me === "a", safe: false }];
    if (i * dt >= told) { told += 1; follow(bo, tellOf(ada)); }
    stepHunt(ada, dt, who("a"), ground); stepHunt(bo, dt, who("b"), ground);
    if (ada.phase !== "omen") worst = Math.max(worst, Math.hypot(ada.x - bo.x, ada.z - bo.z));
  }
  expect(worst).toBeLessThan(20);
});

test("a friend across the region, whose tellings the room drops, never leaves a slower page behind (#8491)", () => {
  const titan = TITANS.find((t) => t.id === "blue-ox")!, at = { x: 9000, z: 9000 };
  // Ada has the lowest id but is in a lair 5 km off; Bo is by the ox, on a page that plays 6 s of game in every 10.
  const ada = { id: "a", x: at.x + 5250, z: at.z }, bo = { id: "b", x: at.x + 100, z: at.z };
  const page = (me: typeof ada, rate: number) => ({ me, rate, h: newHunt(titan, at, bo, 30), clock: 0, toldAt: -9, heard: null as { told: ReturnType<typeof tellOf>; at: number; news: boolean } | null });
  const a = page(ada, 1), b = page(bo, 0.6);
  let worst = 0;
  // As titan-view.ts does it: tell once a second of your own clock when you lead, and a telling counts for three.
  for (let i = 0; i < 40 * 30; i++) {
    for (const [p, o] of [[a, b], [b, a]] as const) {
      const dt = p.rate / 30, e = p.heard && p.clock - p.heard.at < 3 ? p.heard : null;
      p.clock += dt;
      const led = !!e && yields(p.h, p.me, { id: o.me.id, s: e.told.s + p.clock - e.at });
      if (led && e.news) { e.news = false; follow(p.h, e.told, false, unheard(p.h, p.me)); }
      if (!led && p.clock - p.toldAt >= 1) { p.toldAt = p.clock; if (!unheard(p.h, p.me)) o.heard = { told: tellOf(p.h), at: o.clock, news: true }; }
      stepHunt(p.h, dt, [{ ...bo, hidden: false, safe: true }], land);
    }
    worst = Math.max(worst, Math.abs(a.h.t - b.h.t));
  }
  expect([unheard(a.h, ada), unheard(b.h, bo)]).toEqual([true, false]);
  expect(worst).toBeLessThan(3);
});

test("the party goes by one page's hunt: the lowest id, unless a fight held that page up", () => {
  expect([leads({ id: "a", s: 30 }, { id: "b", s: 30.5 }), leads({ id: "b", s: 30.5 }, { id: "a", s: 30 })]).toEqual([true, false]);
  expect([leads({ id: "a", s: 30 }, { id: "b", s: 50 }), leads({ id: "b", s: 50 }, { id: "a", s: 30 })]).toEqual([false, true]);
});

// The battle's own films: played battles give up their moments, each one becomes a staging and a shot list the
// Director can play, and the sappers that cause one of them can be stopped.
import { expect, test } from "bun:test";
import { Director } from "@rustybuns/util/director";
import { compile, type ShotScene } from "@rustybuns/util/lab/shotlist";
import { putLive } from "../src/cinema/films/index.ts";
import { Watch, type MomentKind } from "../src/cinema/moments.ts";
import { setPiece } from "../src/cinema/setpiece.ts";
import { autoCommander, brains } from "../src/sim/ai.ts";
import { armada, quick } from "../src/sim/scenarios.ts";
import { HULL, addWing, alive, flagship, hitShip, step, type World } from "../src/sim/world.ts";
import { STORY } from "../src/story/anchors.ts";

/** The shot list plays from end to end, its camera always somewhere real and never in the middle of a hull. */
function plays(p: NonNullable<ReturnType<typeof setPiece>>) {
  const c = compile(p.list, STORY.resolve), d = new Director<ShotScene>();
  d.play(c.scene);
  let n = 0;
  for (; n < 1000 && d.scene; n++) {
    const s = d.step(1 / 30).shot;
    if (!s) continue;
    expect([s.from.x, s.from.y, s.from.z, s.at.x, s.at.y, s.at.z].every(Number.isFinite)).toBe(true);
    for (const a of p.staging.actors) expect(Math.hypot(a.at[0] - s.from.x, a.at[1] - s.from.y, a.at[2] - s.from.z)).toBeGreaterThan(HULL[a.kind].r * 0.3);
  }
  expect(Math.abs(n / 30 - c.list.seconds)).toBeLessThan(0.2);
}

test("a played battle has a few moments worth a film, none on top of another, and every one can be shot", () => {
  const got: { t: number; kind: MomentKind }[] = [], w = armada(1), watch = new Watch(w);
  for (let i = 0; i < 6000 && !w.outcome; i++) {
    autoCommander(w);
    step(w, brains);
    const m = watch.see(w), p = m && setPiece(w, m);
    if (!m || !p) continue;
    watch.show(w, m);
    got.push({ t: w.t, kind: m.kind });
    putLive(`live-${m.ship}-${m.kind}`, p.staging);
    // The ship it is about breaks only if it was lost.
    expect(p.staging.actors.find((a) => a.id === "focus")?.breaks !== undefined).toBe(m.kind === "lost");
    plays(p);
  }
  expect(got.length).toBeGreaterThanOrEqual(3);
  expect(got.length).toBeLessThanOrEqual(12);
  expect(got.some((g) => g.kind === "lost")).toBe(true);
  got.slice(1).forEach((g, i) => expect(g.t - got[i]!.t).toBeGreaterThan(7));
});

test("a mine, sappers' charges and a ship cut to a third are moments; one that jumped away is not a loss", () => {
  const w = quick(1), watch = new Watch(w), fl = flagship(w)!, theirs = w.ships.find((s) => s.side === "rim" && s.kind === "carrier")!;
  expect(watch.see(w)).toBeNull();
  hitShip(w, fl, 200, fl.x + 9, fl.z, 1, "rim", "mines");
  const mine = watch.see(w)!;
  expect(mine).toEqual({ kind: "mine", ship: fl.id });
  plays(setPiece(w, mine)!);
  watch.show(w, mine);
  w.t += 100;
  fl.charged = 1;
  expect(watch.see(w)?.kind).toBe("charge");
  fl.hull = fl.hullMax * 0.3;
  expect(watch.see(w)?.kind).toBe("crippled");
  // Four torpedoes in a row are a bad day; the fifth is a film.
  for (let i = 0; i < 4; i++) hitShip(w, theirs, 1, theirs.x + 9, theirs.z, 0, "navy", "torps");
  expect(watch.see(w)).toBeNull();
  w.t += 1;
  hitShip(w, theirs, 1, theirs.x + 9, theirs.z, 0, "navy", "torps");
  const run = watch.see(w)!;
  expect(run).toEqual({ kind: "strike", ship: theirs.id });
  plays(setPiece(w, run)!);
  theirs.dead = true;
  theirs.core!.jumped = true;
  expect(watch.see(w)).toBeNull();
});

/** A quick battle up to the moment a sapper team is on its way. */
function sapped() {
  const w = quick(1);
  while (!w.sappers.length && w.t < 200) step(w, brains);
  return { w, team: w.sappers[0]! };
}
const until = (w: World, done: () => boolean) => { for (let i = 0; i < 900 && !done() && !w.outcome; i++) step(w, []); };

test("sappers left alone blow a hole in an escort and don't sink it; a fighter wing in their way stops them", () => {
  const { w, team } = sapped(), s = w.ships.find((o) => o.id === team.target)!;
  expect(s.id).not.toBe(w.flagship);
  // Nobody shooting, and a hull that is nearly gone: what it loses is the charges'.
  for (const g of w.wings) { g.state = "docked"; g.craft = []; }
  for (const o of w.ships) { o.gunCd = 1e9; o.shieldMax = o.shield = 0; }
  s.hull = s.hullMax * 0.02;
  until(w, () => team.dead);
  expect([s.charged, s.dead]).toEqual([1, false]);

  const b = sapped(), wing = addWing(b.w, flagship(b.w)!, "interceptor", "Home guard", 6, b.w.t), t = b.w.ships.find((o) => o.id === b.team.target)!;
  for (let i = 0; i < 900 && !b.team.dead; i++) { for (const c of alive(wing)) { c.x = b.team.x + 40; c.z = b.team.z; } step(b.w, []); }
  expect([b.team.dead, t.charged ?? 0]).toEqual([true, 0]);
});

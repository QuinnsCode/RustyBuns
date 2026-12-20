import { beforeAll, describe, expect, test } from "bun:test";
import { CLIFF, PARKS, ZONES, loadZoneData, zoneById, zoneLoaded, zonesFor, type Zone } from "../src/zones/zone.ts";
import { MOVE, canSee, clearLine, step, type Body } from "../src/hunt/sim.ts";
import { check } from "@rustybuns/util/guard";
import { HUNT, Hunt, ServerMsg, circleAt, disguiseFor, dropOk, parseMsg } from "../src/hunt/game.ts";
import { fits, radioGrid, toKm } from "../src/clues.ts";
import { cellAt } from "../src/grid.ts";
import { Room, TICK_MS } from "../src/room.ts";

const walk = (z: Zone, b: Body, secs: number, run = false, role: "camper" | "ranger" = "camper") => {
  for (let i = 0; i < secs * 60; i++) step(z, b, role, { fwd: 1, right: 0, run, crouch: false }, 1 / 60);
};

/** A flat, open spot: gentle slope and nothing solid nearby. */
function openSpot(z: Zone, clear = 8): [number, number] {
  for (let r = 0; r < z.R * 0.8; r += 3) for (let a = 0; a < 6.28; a += 0.3) {
    const x = Math.cos(a) * r, y = Math.sin(a) * r;
    if (z.slope(x, y) < 0.08 && z.near(x, y, clear + 4).every((p) => Math.hypot(p.x - x, p.y - y) > clear + p.r) && z.reachable(x, y)) return [x, y];
  }
  throw new Error("no open spot");
}

// Every zone's ground is fetched up front, except Zion's: the pending-round test below brings that one in.
await Promise.all(ZONES.filter((z) => z.id !== "zion").map((z) => loadZoneData(z.id)));

test("a round on ground the host hasn't got yet waits for it, then starts there", async () => {
  expect(zoneLoaded("zion")).toBe(false);
  const g = new Room(7).game;
  let now = 1_000_000;
  g.join("h", "Host", now, { host: true });
  g.join("b", "Bo", now);
  g.handle("h", { t: "settings", zone: "zion" }, now);
  expect(zoneLoaded(g.view("h", now).zone)).toBe(true); // the lobby stands on ground that's here meanwhile
  g.handle("h", { t: "start" }, now);
  g.tick(now += TICK_MS);
  expect(g.phase).toBe("lobby");
  await loadZoneData("zion");
  g.tick(now += TICK_MS);
  expect(g.phase).toBe("drop");
  expect(g.round?.zone).toBe("zion");
  expect(g.view("b", now).zone).toBe("zion");
});

test("every view a full lobby gets, round to results, reads back whole on the page; a broken one is dropped", () => {
  const g = new Room(7).game;
  let now = 1_000_000;
  g.join("h", "Host", now, { host: true });
  g.handle("h", { t: "settings", zone: "el-capitan" }, now);
  for (let i = 0; i < 7; i++) g.handle("h", { t: "bot", level: "normal" }, now);
  g.handle("h", { t: "start" }, now);
  const phases = new Set<string>();
  for (let i = 0; i < 6000; i++) {
    g.tick(now += TICK_MS);
    if (i % 150) continue;
    for (const p of g.view("h", now).players) {
      const sent = JSON.parse(JSON.stringify({ t: "view", view: g.view(p.id, now) }));
      expect(check(ServerMsg, sent)).toEqual(sent);
      phases.add(sent.view.phase);
    }
  }
  expect([...phases]).toEqual(expect.arrayContaining(["drop", "hide", "hunt", "results"]));

  const view = JSON.parse(JSON.stringify(g.view("h", now)));
  for (const broken of [{ ...view, phase: "dance" }, { ...view, players: [{ ...view.players[0], look: null }] }, { ...view, round: { ...view.round, cues: [{ id: 1 }] } }])
    expect(check(ServerMsg, { t: "view", view: broken })).toBeNull();
});

describe.each(ZONES.map((d) => [d.id] as const))("%s", (id) => {
  let z: Zone;
  beforeAll(async () => { await loadZoneData(id); z = zoneById(id); });

  test("the cabin sits on walkable ground, with drops possible round it", () => {
    expect(z.reachable(z.station.x, z.station.y)).toBe(true);
    let ok = 0;
    for (let k = 0; k < 200; k++) { const a = k * 2.4, d = Math.sqrt(k / 200) * z.R; if (dropOk(z, Math.cos(a) * d, Math.sin(a) * d)) ok++; }
    expect(ok).toBeGreaterThan(50);
  });

  test("props: plenty of bushes to hide in, every one inside the zone", () => {
    const bushes = z.props.filter((p) => p.kind === "bush");
    expect(bushes.length).toBeGreaterThan(150);
    expect(z.props.every((p) => z.inside(p.x, p.y))).toBe(true);
  });
});

describe("moving", () => {
  const z = zoneById("el-capitan");

  test("walking and running speeds; rangers outrun campers", () => {
    const [x, y] = openSpot(z, 3);
    const a: Body = { x, y, yaw: 0, stamina: 1, crouch: false, run: false };
    const b: Body = { ...a };
    walk(z, a, 1, true, "camper");
    walk(z, b, 1, true, "ranger");
    expect(Math.hypot(a.x - x, a.y - y)).toBeGreaterThan(MOVE.camper.run * 0.6);
    expect(Math.hypot(b.x - x, b.y - y)).toBeGreaterThan(Math.hypot(a.x - x, a.y - y));
  });

  test("running empties stamina, then you walk", () => {
    const [x, y] = openSpot(z, 3);
    const b: Body = { x, y, yaw: 0, stamina: 1, crouch: false, run: false };
    walk(z, b, MOVE.stamina.camper + 1, true);
    expect(b.stamina).toBeLessThan(0.05);
    expect(b.run).toBe(false);
  });

  test("nobody walks up El Capitan", () => {
    // Find a sample with a cliff above it, and walk straight at it.
    const n = z.n;
    let found: [number, number, number] | null = null;
    for (let i = 0; i < z.h.length && !found; i++) {
      const c = i % n, r = Math.floor(i / n);
      if (c + 1 >= n) continue;
      const x = -z.R + c * z.step, y = -z.R + r * z.step;
      const rise = z.h[i + 1] - z.h[i];
      if (z.inside(x, y, 10) && rise / z.step > CLIFF * 1.5) found = [x, y, rise];
    }
    expect(found).not.toBeNull();
    const [x, y, rise] = found!;
    // Face east, straight at the wall.
    const b: Body = { x, y, yaw: Math.PI / 2, stamina: 1, crouch: false, run: false };
    const h0 = z.height(x, y);
    walk(z, b, 3);
    expect(z.height(b.x, b.y) - h0).toBeLessThan(rise * 0.6);
  });

  test("you can't walk through a tree trunk", () => {
    const tree = z.props.find((p) => p.kind === "pine" && z.slope(p.x, p.y) < 0.3)!;
    const b: Body = { x: tree.x, y: tree.y - 3, yaw: 0, stamina: 1, crouch: false, run: false };
    for (let i = 0; i < 120; i++) {
      step(z, b, "camper", { fwd: 1, right: 0, run: false, crouch: false }, 1 / 60);
      expect(Math.hypot(b.x - tree.x, b.y - tree.y)).toBeGreaterThanOrEqual(tree.r);
    }
  });
});

describe("seeing", () => {
  const z = zoneById("mariposa-grove");
  const bush = z.props.find((p) => p.kind === "bush" && z.slope(p.x, p.y) < 0.2)!;

  test("crouched in a bush, you're invisible a few metres off; a flashlight close up finds you", () => {
    const hidden = { x: bush.x, y: bush.y, crouch: true };
    const facing = { x: bush.x + 6, y: bush.y, yaw: -Math.PI / 2, crouch: false, role: "ranger" as const, light: false };
    expect(canSee(z, "day", facing, hidden)).toBe(false);
    expect(canSee(z, "night", facing, hidden)).toBe(false);
    // The beam on the bush from 6 m reveals you (if nothing's in the way)...
    const lit = canSee(z, "night", { ...facing, light: true }, hidden);
    const clear = clearLine(z, facing.x, facing.y, z.height(facing.x, facing.y) + 1.6, bush.x, bush.y, z.height(bush.x, bush.y) + 0.6);
    expect(lit).toBe(clear);
    // ...but not from 15 m.
    expect(canSee(z, "night", { ...facing, x: bush.x + 15, light: true }, hidden)).toBe(false);
  });

  test("standing in the open in daylight, you're seen; at night only in the flashlight", () => {
    // Somewhere with a clear 12 m sight line, out of any bush, so only the light decides.
    const m = zoneById("el-capitan");
    let spot: [number, number] | null = null;
    for (let r = 0; r < m.R * 0.8 && !spot; r += 2) for (let a = 0; a < 6.28 && !spot; a += 0.2) {
      const x = Math.cos(a) * r, y = Math.sin(a) * r;
      if (m.bushAt(x, y) || !m.inside(x + 12, y, 1)) continue;
      if (clearLine(m, x + 12, y, m.height(x + 12, y) + 1.6, x, y, m.height(x, y) + 1.1)) spot = [x, y];
    }
    const [x, y] = spot!;
    const target = { x, y, crouch: false };
    const ranger = { x: x + 12, y, yaw: -Math.PI / 2, crouch: false, role: "ranger" as const, light: true }; // facing west, at the target
    expect(canSee(m, "day", { ...ranger, yaw: Math.PI / 2 }, target)).toBe(true);
    expect(canSee(m, "night", ranger, target)).toBe(true);
    expect(canSee(m, "night", { ...ranger, light: false }, target)).toBe(false);
    expect(canSee(m, "night", { ...ranger, yaw: Math.PI / 2 }, target)).toBe(false); // looking the other way
  });

  test("a giant sequoia blocks the view", () => {
    const s = z.props.find((p) => p.kind === "sequoia" && z.slope(p.x, p.y) < 0.3)!;
    const h = z.height(s.x, s.y);
    expect(clearLine(z, s.x - s.r - 3, s.y, h + 1.6, s.x + s.r + 3, s.y, h + 1.1)).toBe(false);
  });
});

/** Stand the camper inside where the search area ends up (clear of Bigfoot), so the closing circle never counts them out. */
const inFinal = (g: Hunt) => { const c = g.round!.actors.get("c")!, k = g.round!.circle!; c.x = k.x1 + k.r1 * 0.8; c.y = k.y1; };

/**
 * A two-player hunt on one zone. The first ranger is random, so the players
 * are renamed to match: "r" is this round's ranger, "c" the camper.
 */
function hunt(zone = "el-capitan", tod: "day" | "night" = "night", mode: "classic" | "props" = "classic") {
  const g = new Hunt(3);
  let now = 1_000_000;
  g.join("a", "A", now, { host: true });
  g.join("b", "B", now);
  g.handle("a", { t: "settings", zone, tod, mode }, now);
  g.handle("a", { t: "start" }, now);
  const rid = g.round!.rangers[0], cid = rid === "a" ? "b" : "a";
  const id = (x: string) => (x === "r" ? rid : x === "c" ? cid : x);
  const real = g.handle.bind(g);
  // Tests speak in "r" and "c".
  g.handle = (who: string, m: any, t: number) => real(id(who), m, t);
  const actors = g.round!.actors;
  const get = actors.get.bind(actors);
  (actors as any).get = (k: string) => get(id(k));
  const view = g.view.bind(g);
  g.view = (who: string, t: number) => {
    const v = view(id(who), t);
    const back = (x: string) => (x === rid ? "r" : x === cid ? "c" : x);
    if (v.round) {
      v.round.others = v.round.others.map((o) => ({ ...o, id: back(o.id) }));
      v.round.cues = v.round.cues.map((q) => ({ ...q, by: back(q.by) }));
    }
    return v;
  };
  const tick = (ms: number) => { for (let t = 0; t < ms; t += TICK_MS) { now += TICK_MS; g.tick(now); } };
  return { g, tick, now: () => now, z: zoneById(zone), rid, cid };
}

describe("the hunt", () => {
  test("drop, hide, hunt: the camper lands where they chose, the ranger leaves the cabin", () => {
    const { g, tick, now, z } = hunt();
    expect(g.phase).toBe("drop");
    expect(g.round!.rangers).toHaveLength(1);
    const [x, y] = openSpot(z, 3);
    g.handle("c", { t: "drop", x, y }, now());
    g.handle("r", { t: "drop", x, y }, now()); // rangers don't drop
    expect(g.round!.actors.get("r")!.drop).toBeNull();
    tick(HUNT.dropSecs * 1000);
    expect(g.phase).toBe("hide");
    expect(g.round!.actors.get("c")!.x).toBeCloseTo(x, 6);
    // Rangers can't move while counting.
    const r0 = { ...g.round!.actors.get("r")! };
    g.handle("r", { t: "pos", x: r0.x + 1, y: r0.y, yaw: 0, pitch: 0, crouch: false, run: false, light: true }, now());
    expect(g.round!.actors.get("r")!.x).toBe(r0.x);
    tick(HUNT.hideSecs * 1000);
    expect(g.phase).toBe("hunt");
    expect(g.round!.circle).not.toBeNull();
  });

  test("a drop at the cabin or off the zone is refused", () => {
    const { g, now, z } = hunt();
    g.handle("c", { t: "drop", x: z.station.x, y: z.station.y }, now());
    g.handle("c", { t: "drop", x: z.R * 2, y: 0 }, now());
    expect(g.round!.actors.get("c")!.drop).toBeNull();
  });

  test("a ranger never receives a hidden camper's position", () => {
    const { g, tick, now, z } = hunt("mariposa-grove", "night");
    const bush = z.props.find((p) => p.kind === "bush" && dropOk(z, p.x, p.y) && Math.hypot(p.x - z.station.x, p.y - z.station.y) > 80)!;
    g.handle("c", { t: "drop", x: bush.x, y: bush.y }, now());
    tick((HUNT.dropSecs + HUNT.hideSecs) * 1000);
    const c = g.round!.actors.get("c")!;
    g.handle("c", { t: "pos", x: c.x, y: c.y, yaw: 0, pitch: 0, crouch: true, run: false, light: false }, now());
    expect(g.view("r", now()).round!.others.find((o) => o.id === "c")).toBeUndefined();
    // ...while the camper can see the ranger coming.
    const r = g.round!.actors.get("r")!;
    if (Math.hypot(r.x - c.x, r.y - c.y) < HUNT.rangerVisible) expect(g.view("c", now()).round!.others.find((o) => o.id === "r")).toBeDefined();
  });

  test("outside the closing circle, a camper is seen from anywhere", () => {
    const { g, tick, now } = hunt("el-capitan", "night");
    tick((HUNT.dropSecs + HUNT.hideSecs) * 1000);
    const r = g.round!;
    inFinal(g);
    tick(HUNT.shrinkTo * 1000);
    const k = circleAt(r.circle!, now());
    // Put the camper just outside the circle, far from the ranger.
    const c = r.actors.get("c")!;
    const ang = Math.atan2(c.y - k.y, c.x - k.x);
    c.x = k.x + Math.cos(ang) * (k.r + 5); c.y = k.y + Math.sin(ang) * (k.r + 5);
    expect(g.view("r", now()).round!.others.some((o) => o.id === "c")).toBe(true);
  });

  test("a ranger catches a camper by reaching them, and scores for it", () => {
    const { g, tick, now, rid, cid } = hunt();
    tick((HUNT.dropSecs + HUNT.hideSecs) * 1000);
    const c = g.round!.actors.get("c")!, r = g.round!.actors.get("r")!;
    // Walk the ranger over in legal steps.
    for (let i = 0; i < 2000 && Math.hypot(r.x - c.x, r.y - c.y) > 1; i++) {
      const d = Math.hypot(c.x - r.x, c.y - r.y), s = Math.min(d, 0.3);
      tick(TICK_MS);
      g.handle("r", { t: "pos", x: r.x + ((c.x - r.x) / d) * s, y: r.y + ((c.y - r.y) / d) * s, yaw: 0, pitch: 0, crouch: false, run: true, light: true }, now());
      if (c.caughtAt) break;
    }
    expect(c.caughtAt).not.toBeNull();
    tick(1000);
    expect(g.phase).toBe("results");
    expect(g.round!.results!.find((x) => x.id === rid)!.points).toBe(HUNT.catchPoints);
    expect(g.players.find((p) => p.id === cid)!.score).toBeGreaterThan(0);
  });

  test("teleporting is refused: a move is clamped to what running allows", () => {
    const { g, tick, now } = hunt();
    tick((HUNT.dropSecs + HUNT.hideSecs) * 1000);
    const c = g.round!.actors.get("c")!;
    g.handle("c", { t: "pos", x: c.x, y: c.y, yaw: 0, pitch: 0, crouch: false, run: false, light: false }, now());
    const x0 = c.x, y0 = c.y;
    tick(100);
    g.handle("c", { t: "pos", x: x0 + 100, y: y0, yaw: 0, pitch: 0, crouch: false, run: true, light: false }, now());
    // 0.1 s of running at most, plus the slack for jitter (and a push out of a tree).
    expect(Math.hypot(c.x - x0, c.y - y0)).toBeLessThan(MOVE.camper.run * 1.4 * 0.1 + 0.6 + 1.5);
  });

  test("calling out makes nearby campers rustle, and only rangers hear it", () => {
    const { g, tick, now, cid } = hunt();
    tick((HUNT.dropSecs + HUNT.hideSecs) * 1000);
    const r = g.round!.actors.get("r")!, c = g.round!.actors.get("c")!;
    c.x = r.x + 10; c.y = r.y; // close by
    g.handle("r", { t: "call" }, now());
    g.handle("r", { t: "call" }, now()); // cooling down
    tick(1500);
    const cues = g.round!.cues;
    expect(cues.filter((q) => q.kind === "call")).toHaveLength(1);
    expect(cues.some((q) => q.kind === "rustle" && q.by === cid)).toBe(true);
    expect(g.view("r", now()).round!.cues.some((q) => q.kind === "rustle")).toBe(true);
    expect(g.view("c", now()).round!.cues.some((q) => q.kind === "rustle" && q.by !== "c")).toBe(false);
  });

  test("radio answers fit where the camper is, and campers only hear their own", () => {
    const { g, tick, now, z } = hunt();
    tick((HUNT.dropSecs + HUNT.hideSecs) * 1000);
    g.handle("r", { t: "ask", ask: { kind: "compass", axis: "ns" } }, now());
    const log = g.round!.asks[0];
    expect(log.answers).toHaveLength(1);
    const c = g.round!.actors.get("c")!, grid = radioGrid(z);
    expect(fits(grid, log.answers[0].clue, cellAt(grid, toKm(c.x), toKm(c.y)))).toBe(true);
    g.handle("c", { t: "ask", ask: { kind: "compass", axis: "ew" } }, now()); // campers can't ask
    expect(g.round!.asks).toHaveLength(1);
  });

  test("a camper who lasts the whole hunt camps out successfully", () => {
    const { g, tick, cid } = hunt();
    tick((HUNT.dropSecs + HUNT.hideSecs) * 1000);
    inFinal(g);
    tick(HUNT.huntSecs * 1000 + 200);
    expect(g.phase).toBe("results");
    expect(g.round!.results!.find((x) => x.id === cid)!.points).toBe(HUNT.huntSecs + HUNT.survivalBonus);
  });
});

describe("prop hunt", () => {
  /** Put the camper next to a bush in daylight, the ranger 25 m off with a clear view. */
  function nextToBush(mode: "classic" | "props") {
    const h = hunt("el-capitan", "day", mode);
    h.tick((HUNT.dropSecs + HUNT.hideSecs) * 1000);
    const c = h.g.round!.actors.get("c")!, r = h.g.round!.actors.get("r")!;
    const z = h.z;
    const bush = z.props.find((p) => p.kind === "bush" && z.slope(p.x, p.y) < 0.1 && clearLine(z, p.x + 25, p.y, z.height(p.x + 25, p.y) + 1.6, p.x + 1.5, p.y, z.height(p.x + 1.5, p.y) + 1.1))!;
    c.x = bush.x + 1.5; c.y = bush.y;
    r.x = bush.x + 25; r.y = bush.y;
    return { ...h, c, r };
  }

  test("a camper turns into the bush next to them: the ranger sees a bush, and it's silent", () => {
    const { g, now, c, tick } = nextToBush("props");
    g.handle("c", { t: "disguise" }, now());
    expect(c.disguise?.kind).toBe("bush");
    const seen = g.view("r", now()).round!.others.find((o) => o.id === "c");
    expect(seen?.disguise?.kind).toBe("bush");
    // A prop holding still neither rustles when called nor makes footsteps.
    for (let i = 0; i < 20; i++) { tick(TICK_MS); g.handle("c", { t: "pos", x: c.x, y: c.y, yaw: 0, pitch: 0, crouch: false, run: true, light: false }, now()); }
    g.handle("r", { t: "call" }, now());
    tick(1500);
    expect(c.run).toBe(false);
    expect(g.round!.cues.filter((q) => q.kind === "rustle" || q.kind === "step")).toHaveLength(0);
    // Back out of it.
    g.handle("c", { t: "disguise" }, now());
    expect(c.disguise).toBeNull();
  });

  test("only in prop hunt, and only next to a prop", () => {
    const a = nextToBush("classic");
    a.g.handle("c", { t: "disguise" }, a.now());
    expect(a.c.disguise).toBeNull();
    const b = nextToBush("props");
    [b.c.x, b.c.y] = openSpot(b.z, HUNT.disguiseReach + 2);
    expect(disguiseFor(b.z, b.c.x, b.c.y)).toBeNull();
    b.g.handle("c", { t: "disguise" }, b.now());
    expect(b.c.disguise).toBeNull();
  });

  test("standing still is quiet: footsteps only come from a camper who moves", () => {
    const { g, now, c, r, tick } = nextToBush("classic");
    r.x = c.x + 10;
    for (let i = 0; i < 40; i++) { tick(TICK_MS); g.handle("c", { t: "pos", x: c.x, y: c.y, yaw: 0, pitch: 0, crouch: false, run: false, light: false }, now()); }
    expect(g.round!.cues.filter((q) => q.kind === "step")).toHaveLength(0);
    for (let i = 0; i < 40; i++) { tick(TICK_MS); g.handle("c", { t: "pos", x: c.x, y: c.y + 0.15, yaw: 0, pitch: 0, crouch: false, run: false, light: false }, now()); }
    expect(g.round!.cues.filter((q) => q.kind === "step").length).toBeGreaterThan(0);
  });
});

describe("Bigfoot", () => {
  test("hides in the final circle, and is only seen up close", () => {
    const { g, tick, now, z } = hunt("el-capitan", "day");
    tick((HUNT.dropSecs + HUNT.hideSecs) * 1000);
    const r = g.round!, f = r.bigfoot!, c = r.circle!;
    expect(Math.hypot(f.x - c.x1, f.y - c.y1)).toBeLessThanOrEqual(c.r1 * HUNT.bigfootSpread + 1e-6);
    expect(z.inside(f.x, f.y)).toBe(true);
    const a = r.actors.get("c")!;
    a.x = f.x + 40; a.y = f.y;
    expect(g.view("c", now()).round!.bigfoot).toBeNull();
  });

  test("a camper who finds him ends the round: every camper still out camps out", () => {
    const { g, tick, rid, cid } = hunt();
    tick((HUNT.dropSecs + HUNT.hideSecs) * 1000);
    tick(20_000);
    const r = g.round!, f = r.bigfoot!, a = r.actors.get("c")!;
    a.x = f.x + 0.5; a.y = f.y;
    tick(TICK_MS);
    expect(g.phase).toBe("results");
    expect(r.foundBy).toBe(cid);
    const mine = r.results!.find((x) => x.id === cid)!;
    expect(mine.bigfoot).toBe(true);
    expect(mine.points).toBe(20 + HUNT.survivalBonus + HUNT.bigfootPoints);
    expect(r.results!.find((x) => x.id === rid)!.points).toBe(0);
  });

  test("a ranger who finds him first scores, and the campers don't camp out", () => {
    const { g, tick, rid, cid } = hunt();
    tick((HUNT.dropSecs + HUNT.hideSecs) * 1000);
    tick(30_000);
    const r = g.round!, f = r.bigfoot!, a = r.actors.get("r")!;
    a.x = f.x; a.y = f.y + 0.5;
    tick(TICK_MS);
    expect(g.phase).toBe("results");
    expect(r.results!.find((x) => x.id === rid)!.points).toBe(HUNT.bigfootPoints);
    expect(r.results!.find((x) => x.id === cid)!.points).toBe(30);
  });

  test("everyone hears him howl, roughly where he is", () => {
    const { g, tick, now } = hunt();
    tick((HUNT.dropSecs + HUNT.hideSecs) * 1000);
    inFinal(g);
    tick(HUNT.shrinkFrom * 1000 + HUNT.howlEverySecs * 1000 + 100);
    const f = g.round!.bigfoot!;
    const howl = g.view("c", now()).round!.cues.find((q) => q.kind === "howl");
    expect(howl).toBeDefined();
    expect(g.view("r", now()).round!.cues.some((q) => q.kind === "howl")).toBe(true);
    expect(Math.hypot(howl!.x - f.x, howl!.y - f.y)).toBeLessThan(HUNT.howlJitter * 2.5 + 1e-6);
  });
});

test("bots play a whole match in every zone", () => {
  for (const z of ZONES) {
    const room = new Room(11);
    const g = room.game;
    let now = 1_000_000;
    g.join("h", "Host", now, { host: true });
    g.handle("h", { t: "settings", zone: z.id }, now);
    for (let i = 0; i < 3; i++) g.handle("h", { t: "bot", level: "normal" }, now);
    g.leave("h", now);
    g.hostId = g.players[0].id;
    g.handle(g.hostId, { t: "start" }, now);
    while (g.phase !== "over" && now < 1_000_000 + 3_600_000) { now += TICK_MS; room.tick(now); }
    expect(g.phase).toBe("over");
  }
}, 120_000);

test("bots play prop hunt to the end, and turn into props", () => {
  const room = new Room(12);
  const g = room.game;
  let now = 1_000_000, props = 0;
  g.join("h", "Host", now, { host: true });
  g.handle("h", { t: "settings", zone: "el-capitan", mode: "props" }, now);
  for (let i = 0; i < 3; i++) g.handle("h", { t: "bot", level: "normal" }, now);
  g.leave("h", now);
  g.hostId = g.players[0].id;
  g.handle(g.hostId, { t: "start" }, now);
  while (g.phase !== "over" && now < 1_000_000 + 3_600_000) {
    now += TICK_MS; room.tick(now);
    for (const a of g.round?.actors.values() ?? []) if (a.disguise) props++;
  }
  expect(g.phase).toBe("over");
  expect(props).toBeGreaterThan(0);
}, 60_000);

test("lobby picks: any park, any zone in one park, or one zone", () => {
  for (const p of PARKS) expect(zonesFor(`random:${p.code}`).length).toBeGreaterThan(0);
  expect(zonesFor("random")).toEqual(ZONES);
  expect(zonesFor("random:YELL").every((z) => z.park === "YELL")).toBe(true);
  expect(zonesFor("random:NOPE")).toEqual([]);
  const g = new Room(5).game, now = 1_000_000;
  g.join("h", "Host", now, { host: true });
  g.join("b", "Bo", now);
  g.handle("h", { t: "settings", zone: "random:NOPE" }, now);
  expect(g.zonePick).toBe("random");
  g.handle("h", { t: "settings", zone: "random:YELL" }, now);
  expect(g.zonePick).toBe("random:YELL");
  g.handle("h", { t: "start" }, now);
  expect(zoneById(g.round!.zone).data.park).toBe("YELL");
});

test("Yellowstone's geyser basins have geysers, hot pools and bare ground round them", () => {
  const of = zoneById("old-faithful"), gp = zoneById("grand-prismatic");
  expect(of.props.some((p) => p.kind === "geyser" && p.label === "Old Faithful")).toBe(true);
  expect(gp.props.some((p) => p.kind === "pool")).toBe(true);
  for (const z of [of, gp]) {
    const hot = z.props.filter((p) => p.kind === "geyser" || p.kind === "pool");
    const trees = z.props.filter((p) => p.kind === "pine");
    expect(trees.every((t) => hot.every((h) => Math.hypot(h.x - t.x, h.y - t.y) >= h.r + 10))).toBe(true);
  }
});

test("parseMsg rejects junk from the wire", () => {
  expect(parseMsg(null)).toBeNull();
  expect(parseMsg({ t: "pos", x: 1, y: "2", yaw: 0, pitch: 0 })).toBeNull();
  expect(parseMsg({ t: "pos", x: 1, y: NaN, yaw: 0, pitch: 0 })).toBeNull();
  expect(parseMsg({ t: "ask", ask: { kind: "radar" } })).toBeNull();
  expect(parseMsg({ t: "look", look: { shirt: 99, pants: 0, skin: 0, hat: "cap" } })).toBeNull();
  expect(parseMsg({ t: "look", look: { shirt: 1, pants: 0, skin: 0, hat: "crown" } })).toBeNull();
  expect(parseMsg({ t: "drop", x: 1, y: 2 })).toEqual({ t: "drop", x: 1, y: 2 });
  expect(parseMsg(42)).toBeNull();
  expect(parseMsg({ t: "look", look: null })).toBeNull();
  expect(parseMsg({ t: "ask", ask: 7 })).toBeNull();
  expect(parseMsg({ t: "settings", tod: { evil: 1 }, mode: "chaos" })).toEqual({ t: "settings", zone: undefined, tod: undefined, live: undefined, laps: undefined, mode: undefined });
  expect(parseMsg({ t: "disguise" })).toEqual({ t: "disguise" });
  expect(parseMsg({ t: "settings", tod: "dusk" })).toMatchObject({ tod: "dusk" });
});

describe("prone and tree climbing", () => {
  const camper = () => {
    const g = new Room(11).game;
    let now = 1_000_000;
    g.join("h", "Host", now, { host: true });
    g.join("b", "Bo", now);
    g.handle("h", { t: "start" }, now);
    g.tick(now += TICK_MS);
    while (g.phase !== "hunt") g.tick(now += 500);
    const c = g.round!.actors.get("h")!.role === "camper" ? "h" : "b";
    return { g, c, now, z: zoneById(g.round!.zone) };
  };
  const pos = (g: Hunt, id: string, now: number, x: number, y: number, over: Record<string, boolean> = {}) =>
    g.handle(id, { t: "pos", x, y, yaw: 0, pitch: 0, crouch: false, prone: false, climb: false, run: false, light: false, ...over }, now);

  test("lying flat is seen from a lot less far than crouching in the open", () => {
    const z = zoneById("el-capitan");
    const [x, y] = openSpot(z, 3);
    const ranger = { x: x - 40, y, yaw: Math.PI / 2, crouch: false, role: "ranger" as const, light: false };
    expect(canSee(z, "day", ranger, { x, y, crouch: true })).toBe(true);
    expect(canSee(z, "day", ranger, { x, y, crouch: true, prone: true })).toBe(false);
  });

  test("hold climb by a tree: up for five seconds, a scrape on letting go, a thud if you hold the lot", () => {
    const { g, c, z, now: t0 } = camper();
    const r = g.round!, a = r.actors.get(c)!;
    const tree = z.near(a.x, a.y, 400).find((p) => (p.kind === "pine" || p.kind === "sequoia") && dropOk(z, p.x + p.r + 1, p.y))!;
    let now = t0;
    // Park a ranger in earshot.
    const ranger = r.actors.get(r.rangers[0]!)!;
    const x = tree.x + tree.r + 1;
    ranger.x = x + 5; ranger.y = tree.y;
    a.x = x; a.y = tree.y;
    pos(g, c, now += 100, x, tree.y);
    pos(g, c, now += 100, x, tree.y, { climb: true });
    expect(a.climbAt).not.toBeNull();
    expect(g.view("h", now).round!.you!.climbAt !== undefined).toBe(true);
    // Let go early: down, with a scrape.
    pos(g, c, now += 1000, x, tree.y, { climb: false });
    expect(a.climbAt).toBeNull();
    expect(r.cues.some((q) => q.kind === "step" && q.by === c)).toBe(true);
    // Hold the whole time: the fall.
    pos(g, c, now += 100, x, tree.y, { climb: true });
    expect(a.climbAt).not.toBeNull();
    g.tick(now += HUNT.climbSecs * 1000 + 100);
    expect(a.climbAt).toBeNull();
    expect(r.cues.some((q) => q.kind === "thud" && q.by === c)).toBe(true);
    // Still holding the key after the fall doesn't send you straight back up.
    pos(g, c, now += 100, x, tree.y, { climb: true });
    expect(a.climbAt).toBeNull();
  });

  test("no climbing with 15 seconds left, or away from a tree", () => {
    const { g, c, z, now: t0 } = camper();
    const a = g.round!.actors.get(c)!;
    const [ox, oy] = openSpot(z, 3);
    a.x = ox; a.y = oy;
    pos(g, c, t0 + 100, ox, oy);
    pos(g, c, t0 + 200, ox, oy, { climb: true });
    expect(a.climbAt).toBeNull();
    const tree = z.near(a.x, a.y, 400).find((p) => (p.kind === "pine" || p.kind === "sequoia") && dropOk(z, p.x + p.r + 1, p.y))!;
    const now = g.endsAt - 10_000;
    a.x = tree.x + tree.r + 1; a.y = tree.y;
    pos(g, c, now, a.x, a.y);
    pos(g, c, now + 100, tree.x + tree.r + 1, tree.y, { climb: true });
    expect(a.climbAt).toBeNull();
  });
});

test("a host adding and kicking bots in a loop doesn't grow the room's memory of names forever", () => {
  const g = new Hunt(3);
  const now = 1_000_000;
  g.join("h", "Host", now, { host: true });
  const cycle = () => {
    g.handle("h", { t: "bot", level: "easy" }, now);
    const bot = g.players.find((p) => p.bot)!;
    g.handle("h", { t: "kick", id: bot.id }, now);
    return bot;
  };
  const first = cycle();
  expect(g.nameOf(first.id)).toBe(first.name);
  for (let i = 0; i < 2000; i++) cycle();
  // Long gone from the players and the log: forgotten. The last one kicked is still in the log, so still named.
  expect(g.nameOf(first.id)).toBe("someone");
  const last = cycle();
  expect(g.nameOf(last.id)).toBe(last.name);
  expect(g.view("h", now).log.at(-1)).toBe(`${last.name} left`);
});

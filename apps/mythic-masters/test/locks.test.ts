// The dungeons on the way to each lair (src/world/locks.ts, #8228): each can be finished with any line-up, from any
// state you can get it into, on the real floor with the real devices; and an old save is never shut out.
import { describe, expect, test } from "bun:test";
import { Bad } from "@rustybuns/util/guard";
import { clearSection, hasTrail, loadJourney, newJourney, SECTIONS } from "../src/journey.ts";
import { REGIONS } from "../src/regions.ts";
import { creature } from "../src/roster.ts";
import { landing, type P3 } from "../src/world/caves.ts";
import { beastsOf, dead, deviceAt, isOpen, LOCKS, LockBook, lockStep, newRun, pass, passed, play, reachable, roomAt, solve, STUCK, type Beast, type Lock, type LockEvent, type Move, type Run, type State } from "../src/world/locks.ts";
import WORDS from "../content/locks.json";

const NONE: ReadonlySet<Beast> = new Set(), EVERY: Beast[] = ["swimmer", "flier", "heavy", "quick"];
const all = [...LOCKS.values()], last = (l: Lock) => l.rock.chambers.length - 1;
const PACE = 1.5, DT = 0.05;

/** Walks run `r` in a straight line to within `near` of (x, z) at a walk, until it is through or out. */
function walk(l: Lock, r: Run, to: { x: number; z: number }, log: LockEvent[], near = 0.1) {
  for (let i = 0; i < 1200; i++) {
    const dx = to.x - r.at.x, dz = to.z - r.at.z, d = Math.hypot(dx, dz);
    if (d < near) return;
    const v = Math.min(PACE * DT, d);
    const got = play(l, r, NONE, DT, (dx / d) * v, (dz / d) * v);
    log.push(...got);
    if (got.some((e) => e.kind === "through" || e.kind === "out" || e.kind === "loop")) return;
  }
}
/** Makes one of the solver's moves on foot, always by the room's middle. */
function go(l: Lock, r: Run, m: Move, log: LockEvent[]) {
  const mid = l.rock.chambers[r.room]!;
  if (m.kind === "wait") { const s = r.s; for (let i = 0; i < 1200 && r.s === s; i++) log.push(...play(l, r, NONE, DT, 0, 0)); return; }
  walk(l, r, mid, log, 0.3);
  if (m.kind === "use") { walk(l, r, m.device.at, log, 1); walk(l, r, mid, log, 0.3); return; }
  const pts = m.way.a === r.room ? m.way.tunnel.pts : [...m.way.tunnel.pts].reverse();
  for (const p of [...pts, l.rock.chambers[m.to]!]) walk(l, r, p, log, 0.3);
}
/** Plays dungeon `l` from its mouth to its door by its own shortest way, on foot. */
function finish(l: Lock) {
  const r = newRun(l), log: LockEvent[] = [];
  walk(l, r, l.rock.chambers[0]!, log, 0.3);
  // asks for the way again after each move: a tide moves on while you walk
  for (let i = 0; i < 80 && r.room !== last(l); i++) { const m = solve(l, NONE, r.room, r.s)?.[0]; if (!m) break; go(l, r, m, log); }
  walk(l, r, l.door, log);
  return { r, log };
}
/** Which rooms the floor joins to the mouth's with every way as `s` has it, walking 25 cm steps. */
function rooms(l: Lock, s: State): number[] {
  const start: P3 = { x: 0, z: -0.5, y: 0 }, key = (p: P3) => `${Math.round(p.x * 4)},${Math.round(p.z * 4)}`, seen = new Set([key(start)]), todo = [start], got = new Set<number>();
  while (todo.length) {
    const p = todo.pop()!, k = roomAt(l, p);
    if (k >= 0) got.add(k);
    for (const [dx, dz] of [[0.25, 0], [-0.25, 0], [0, 0.25], [0, -0.25]] as const) {
      const q = lockStep(l, s, NONE, p, dx, dz).at;
      if (q === p || q.z > 1 || seen.has(key(q))) continue;
      seen.add(key(q)); todo.push(q);
    }
  }
  return [...got].sort();
}

describe("the dungeon on the way to each lair (#8228)", () => {
  test("one per playable region, 4 to 7 rooms, each device on the floor and clear of the ways through", () => {
    expect(all.map((l) => l.n)).toEqual(REGIONS.filter(hasTrail).map((g) => g.n));
    const bad: string[] = [];
    for (const l of all) {
      expect(l.rock.chambers.length).toBeGreaterThanOrEqual(4);
      expect(l.rock.chambers.length).toBeLessThanOrEqual(7);
      for (const d of l.devices) {
        if (roomAt(l, d.at) !== d.room || landing(l.rock, d.at.x, d.at.z, d.at.y) === undefined) bad.push(`${l.n} ${d.id} is off its floor`);
        for (const o of l.devices) if (o !== d && Math.hypot(o.at.x - d.at.x, o.at.z - d.at.z) < 1.8) bad.push(`${l.n} ${d.id} is on top of ${o.id}`);
        // none on the line from a way to the room's middle, where you would use it by walking past
        const c = l.rock.chambers[d.room]!;
        const ends = [l.rock.tunnels[0]!.pts[2]!, ...l.ways.flatMap((w) => [w.tunnel.pts[0]!, w.tunnel.pts[2]!])].filter((p) => Math.hypot(p.x - c.x, p.z - c.z) < c.r);
        for (const p of ends) for (let u = 0; u <= 1; u += 0.05) if (deviceAt(l, { x: c.x + (p.x - c.x) * u, z: c.z + (p.z - c.z) * u })?.id === d.id) { bad.push(`${l.n} ${d.id} is in the way at ${u.toFixed(2)}`); break; }
      }
    }
    expect(bad).toEqual([]);
  });

  test("a shut way holds: the floor goes no further than the ways that are open, with nothing round the side", () => {
    for (const l of all) {
      const joined = (s: State) => { const got = new Set([0]); for (let i = 0; i < 9; i++) for (const w of l.ways) if (isOpen(w, s, NONE)) { if (got.has(w.a)) got.add(w.b); if (got.has(w.b)) got.add(w.a); } return [...got].sort(); };
      expect([l.n, rooms(l, l.start)]).toEqual([l.n, [0]]);
      const seen = new Set<string>();
      for (const { s } of reachable(l, NONE)) { const want = joined(s); if (seen.has(want.join())) continue; seen.add(want.join()); expect([l.n, rooms(l, s)]).toEqual([l.n, want]); }
    }
  });

  test("any line-up finishes it, from every state it can be got into: no beast is needed and nothing is lost for good", () => {
    for (const l of all) for (let k = 0; k < 16; k++) {
      const set = new Set(EVERY.filter((_, i) => k & (1 << i)));
      const stuck = dead(l, set);
      expect([l.n, [...set], stuck.slice(0, 2)]).toEqual([l.n, [...set], []]);
    }
  });

  test("it is a puzzle: several devices to work, and a beast that shortens each but never the last way", () => {
    for (const l of all) {
      const way = solve(l, NONE)!, uses = way.filter((m) => m.kind === "use").length;
      expect([l.n, uses, uses >= (l.beat ? 2 : 5)]).toEqual([l.n, uses, true]);
      expect([l.n, EVERY.some((b) => solve(l, new Set([b]))!.length < way.length)]).toEqual([l.n, true]);
      expect(l.ways.at(-1)!.by ?? l.ways.at(-1)!.only).toBeUndefined();
    }
  });

  test("on foot: from the mouth to the lair's door by the real floor and devices, told of the mythic before it is seen", () => {
    for (const l of all) {
      const { r, log } = finish(l);
      expect([l.n, r.room, log.some((e) => e.kind === "through")]).toEqual([l.n, last(l), true]);
      expect([l.n, log.filter((e) => e.kind === "room" && e.omen).length >= 3]).toEqual([l.n, true]);
    }
  });

  test("the knocking hall opens to one conversation only, and a wrong answer costs just the conversation", () => {
    const l = LOCKS.get(4)!, use = (id: string) => l.devices.find((d) => d.id === id)!.use, slab = l.ways.find((w) => w.id === "last")!;
    const opens: string[] = [];
    for (let i = 0; i < 243; i++) {
      const said = [81, 27, 9, 3, 1].map((k) => (Math.floor(i / k) % 3) + 1);
      let s = l.start;
      for (const n of said) { for (let k = 0; k < n; k++) s = use("k3")(s)[0]; s = use("seat")(s)[0]; }
      if (isOpen(slab, s, NONE)) opens.push(said.join());
    }
    expect(opens).toEqual(["2,3,1,2,3"]);
  });

  test("a loop in the dark brings you back out in its room", () => {
    const l = LOCKS.get(4)!, r = newRun(l), log: LockEvent[] = [], w = l.ways.find((x) => x.id === "loop2")!;
    r.s = { ...l.start, k2: 1 }; r.room = 2; r.at = { ...w.tunnel.pts[0]! };
    for (const p of w.tunnel.pts) if (!log.some((e) => e.kind === "loop")) walk(l, r, p, log);
    expect(log.some((e) => e.kind === "loop")).toBe(true);
    expect(roomAt(l, r.at)).toBe(2);
  });

  test("stuck for a minute, the Book hints; a minute later, less kindly", () => {
    const l = LOCKS.get(1)!, r = newRun(l), log: LockEvent[] = [];
    walk(l, r, l.rock.chambers[0]!, log);
    for (let i = 0; i < (STUCK * 2 + 2) / DT; i++) log.push(...play(l, r, NONE, DT, 0, 0));
    const hint = WORDS.locks[0]!.rooms[0]!.hint;
    expect(log.flatMap((e) => (e.kind === "hint" ? [e.text] : []))).toEqual([hint, `${WORDS.rude[1]} ${hint}`]);
  });

  test("beaten once it stays open on the save; an old save keeps the lairs it had walked to; a new one starts shut", () => {
    const j = newJourney(["hodag", "squonk", "jackalope"])!;
    expect(passed(j, 1)).toBe(false);
    pass(j, 1);
    const back = loadJourney(JSON.stringify(j))!;
    expect([passed(back, 1), passed(back, 2)]).toEqual([true, false]);
    // from before the dungeons: region 1 beaten, region 2 walked to its lair, region 3 just begun
    const { locks: _, ...old } = newJourney(["hodag", "squonk", "jackalope"])!;
    for (let k = 0; k < SECTIONS; k++) clearSection(old, 1, k);
    for (let k = 0; k < SECTIONS - 1; k++) clearSection(old, 2, k);
    clearSection(old, 3, 0);
    const o = loadJourney(JSON.stringify(old))!;
    expect([1, 2, 3].map((n) => passed(o, n))).toEqual([true, true, false]);
    pass(o, 3); // and beating a dungeon shuts none of them
    expect([1, 2, 3].map((n) => passed(o, n))).toEqual([true, true, true]);
  });

  test("what a line-up is good for, and a words file that misses a line is refused", () => {
    expect([...beastsOf([creature("mothman"), creature("champ")])].sort()).toEqual(["flier", "heavy", "swimmer"]);
    const bad = structuredClone(WORDS);
    bad.locks[0]!.rooms.pop();
    expect(() => LockBook(bad)).toThrow(Bad);
    const less: { locks: { ways: Record<string, string | undefined> }[] } = structuredClone(WORDS);
    delete less.locks[1]!.ways.perch;
    expect(() => LockBook(less)).toThrow("exactly");
  });
});

// The page's bot at the bell (src/opener.ts): it gives you a person's reaction time, it doesn't open the same way every
// round, and each opening does what it says: a read comes in, a guard covers up, a flying knee leaps in and swings.
import { expect, test } from "bun:test";
import { bot, type Bot } from "../src/bot.ts";
import { atLevel, sections, START_LEVEL, STARTERS } from "../src/journey.ts";
import { closeIn, FEEL, FEELS, goEasy, KIND, kindnessOf, opening, REACT, temper, type Opening } from "../src/opener.ts";
import { beginner, crew, fresh, teamFight } from "../scripts/rival-fights.ts";
import { REGIONS } from "../src/regions.ts";
import { creature } from "../src/roster.ts";
import { IDLE, newMatch, step, type Match } from "../src/sim.ts";

/** You stand still at the bell; the tempered bot plays side 1 for `ticks`. */
function bell(plan: Opening, seed: number, ticks = 240) {
  const m: Match = newMatch(creature("hodag"), creature("jackalope"));
  const b = temper(bot(1, seed), 1, seed, plan);
  const seen = { firstMove: -1, guarded: 0, airborne: false, swungAt: -1, firstHit: -1 };
  for (let t = 0; t < ticks && !m.over; t++) {
    const i = b(m);
    step(m, [IDLE, i]);
    const f = m.f[1];
    if (seen.firstMove < 0 && (i.mx || i.mz || i.dash || i.up || i.heavy || i.light)) seen.firstMove = m.tick;
    if (f.state === "guard") seen.guarded++;
    if (!f.onGround) seen.airborne = true;
    if (seen.swungAt < 0 && f.state === "attack") seen.swungAt = m.tick;
    if (seen.firstHit < 0 && m.events.some((e) => e.kind === "hit" && e.by === 1)) seen.firstHit = m.tick;
  }
  return seen;
}

test.each(["read", "guard", "knee"] as const)("%s: nothing before a person could react, then it plays its opening", (plan) => {
  for (const seed of [1, 2, 3, 4, 5]) {
    const s = bell(plan, seed);
    expect(s.firstMove).toBeGreaterThan(REACT.min);
    expect(s.firstHit === -1 || s.firstHit > REACT.min).toBe(true);
    if (plan === "guard") expect(s.guarded).toBeGreaterThan(30);
    if (plan === "knee") { expect(s.airborne).toBe(true); expect(s.swungAt).toBeGreaterThan(0); expect(s.swungAt).toBeLessThan(150); }
  }
});

test("over many rounds it opens all three ways", () => {
  const seen = new Set<Opening>();
  let r = 7;
  const rnd = () => ((r = (r * 16807) % 2147483647) / 2147483647);
  for (let k = 0; k < 40; k++) seen.add(opening(rnd));
  expect([...seen].sort()).toEqual(["guard", "knee", "read"]);
});

// #6304 round 14: the sim can't walk a guard, so a spell held on the guard planted the bot facing its hitter (judges saw
// the two stand and stare after a hit). Past the bell, a cover's guard lasts one beat, then it steps round, at every feel.
// The bot under it keeps its own guards (a tank taking a wind-up, a dive met on the guard): those are src/bot.ts's, not a
// cover's, so here it never guards and every guard seen is the cover's.
const ownGuardsOff = (b: Bot): Bot => (m) => ({ ...b(m), guard: false });
test.each(FEELS)("feel %s: past the bell, no cover holds its guard longer than a beat", (feel) => {
  let longest = 0, covered = 0;
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    const m: Match = newMatch(creature("rougarou"), creature("sasquatch"));
    const bots = [temper(ownGuardsOff(bot(0, seed)), 0, seed, "read", feel), temper(ownGuardsOff(bot(1, seed * 7 + 1)), 1, seed * 7 + 1, "read", feel)];
    const run = [0, 0];
    while (!m.over) {
      step(m, [bots[0]!(m), bots[1]!(m)]);
      for (const k of [0, 1]) {
        run[k] = m.f[k]!.state === "guard" ? run[k]! + 1 : 0;
        if (m.tick > 300) longest = Math.max(longest, run[k]!);
        if (run[k] === 1) covered++;
      }
    }
  }
  expect(covered).toBeGreaterThan(10);
  expect(longest).toBeLessThanOrEqual(FEEL[feel].guard + 2);
});

// #6973: the owner picked feel b, so a page with no `?feel=` fights like b.
test("with no feel given, the bots fight like feel b", () => {
  const fight = (feel?: "b") => {
    const m: Match = newMatch(creature("rougarou"), creature("sasquatch"));
    const bots = [temper(bot(0, 3), 0, 3, "read", feel), temper(bot(1, 22), 1, 22, "read", feel)];
    const states: string[] = [];
    while (!m.over) { step(m, [bots[0]!(m), bots[1]!(m)]); states.push(m.f[0]!.state + m.f[1]!.state); }
    return states.join();
  };
  expect(fight()).toBe(fight("b"));
});

// Someone new runs at the foe and mashes one button. Before the first fights eased off, that won 1 in 50 of them.
test("a masher wins most of their first fight with any of the five, and the kindness is gone after three keepers", () => {
  const first = sections(REGIONS[0]!)[0]!, foe = atLevel(creature(first.keeper), first.level, true), rounds = 16;
  const wins = STARTERS.map((id) => {
    let won = 0;
    for (let seed = 1; seed <= rounds; seed++) {
      const m = newMatch(atLevel(creature(id), START_LEVEL), foe), hand = closeIn(), b = goEasy(temper(bot(1, seed), 1, seed), 1, seed, KIND[0]);
      while (!m.over) {
        const me = m.f[0], o = m.f[1], dx = o.pos.x - me.pos.x, dz = o.pos.z - me.pos.z, d = Math.hypot(dx, dz) || 1;
        step(m, [hand(m, { ...IDLE, mx: dx / d, mz: dz / d, light: m.tick % 30 < 15 }), b(m)]);
      }
      if (m.winner === 0) won++;
    }
    return won / rounds;
  });
  expect(Math.min(...wins)).toBeGreaterThan(0.4);
  expect(wins.reduce((a, b) => a + b) / wins.length).toBeGreaterThan(0.7);
  const plain: Bot = () => IDLE;
  expect(goEasy(plain, 1, 1, 0)).toBe(plain);
});

// A foe standing off held its gap, and the hodag, under half its pace, walked after it for 93 to 98 s of a 99 s round (#8494).
test("the hodag can walk up to its first foe: the fight ends well inside the clock", () => {
  const first = sections(REGIONS[0]!)[0]!, foe = atLevel(creature(first.keeper), first.level, true), rounds = 16;
  let ticks = 0;
  for (let seed = 1; seed <= rounds; seed++) {
    const m = newMatch(atLevel(creature("hodag"), START_LEVEL), foe), hand = closeIn(), b = goEasy(temper(bot(1, seed), 1, seed), 1, seed, KIND[0]);
    while (!m.over) {
      const me = m.f[0], o = m.f[1], dx = o.pos.x - me.pos.x, dz = o.pos.z - me.pos.z, d = Math.hypot(dx, dz) || 1;
      step(m, [hand(m, { ...IDLE, mx: dx / d, mz: dz / d, light: m.tick % 10 < 5 }), b(m)]);
    }
    ticks += m.tick;
  }
  expect(ticks / rounds / 60).toBeLessThan(75);
});

// Three fights with no rest between, against three that never eased off: a beginner three levels up won 9 in 100 (#8482).
test("a sensible beginner beats the first rivals more often than not, but not every time", () => {
  const kind = kindnessOf({ region: 1, kind: "rival" }, 0), runs = STARTERS.flatMap((a, i) => STARTERS.slice(i + 1).flatMap((b, k) => STARTERS.slice(i + k + 2).flatMap((c) => [1, 2, 3].map((seed) => ({ ids: [a, b, c], seed })))));
  const won = runs.filter(({ ids, seed }) => teamFight(fresh(ids), crew, (s) => beginner(s, 0.5), seed, kind).won).length / runs.length;
  expect(won).toBeGreaterThan(0.6);
  expect(won).toBeLessThan(1);
});

test("only the first region's keepers, wild ones and rivals hold back: a lair's hunt never does", () => {
  const road = { region: 1, kind: "keeper" };
  expect([0, 1, 2, 3].map((beaten) => kindnessOf(road, beaten))).toEqual([...KIND, 0]);
  expect(kindnessOf({ region: 1, kind: "wild" }, 0)).toBe(KIND[0]);
  for (const beaten of [0, 5, 11]) expect(kindnessOf({ region: 1, kind: "rival" }, beaten)).toBeGreaterThan(0);
  // a faction's one or two creatures ease off less than the crew's three (#8544)
  for (const beaten of [0, 5, 11]) expect(kindnessOf({ region: 1, kind: "rival", faction: "lamplighters" }, beaten)).toBe(0.35);
  for (const t of [{ region: 1, kind: "wild", hunt: "rougarou" }, { region: 1, kind: "wild", caught: true }, { region: 2, kind: "rival" }, { region: 2, kind: "rival", faction: "lamplighters" }, { region: 1, kind: "mythic" }, { region: 2, kind: "keeper" }]) expect(kindnessOf(t, 0)).toBe(0);
});

// How often a beginner beats the first region's rivals (the crew, the leaders, the factions' people, the red bog's Bather), and what level they are when they get there. They play a whole
// team fight as the game does: three against three, one at a time, health carried over, the next one stepping in.
//   bun scripts/rival-fights.ts [seeds] [--plain] [--kind 0.7] [--only posts] [--region 2]    --region 2: that region's people instead, against a full line-up of beginners at the level of the stone they stand by; --only: fights with this in their name; --plain: nobody holds back; --kind: every rival by this much
// Two beginners. "masher" runs in and presses attack. "sensible" swings once it is in reach, stops for breath when it is
// tired, and puts its guard up for half the swings it sees coming, a quarter second late. Neither dodges, jumps or uses a special.
import { mulberry32 } from "@rustybuns/util";
import { bot } from "../src/bot.ts";
import { FACTION, postTeam, teamOf as stageTeam } from "../src/factions/engine.ts";
import { asCreature, atLevel, hpOf, newJourney, PARTY_FIRST, PARTY_MAX, SECTIONS, sections, shareXp, START_LEVEL, STARTERS, wound, type Member } from "../src/journey.ts";
import { LADDER, teamOf } from "../src/ladder.ts";
import { closeIn, DEFAULT_FEEL, goEasy, KIND, kindnessOf, temper } from "../src/opener.ts";
import { REGIONS } from "../src/regions.ts";
import { crewOf, penTeam } from "../src/under-roads.ts";
import { crewTeam, OPINION } from "../src/road.ts";
import { creature } from "../src/roster.ts";
import { IDLE, type Input, type Match, newMatch, step, sweep } from "../src/sim.ts";
import { EVENINGS } from "../src/world/evenings.ts";
import { road } from "../src/world/world.ts";
import { help } from "../../../scripts/help.ts";

type Hand = (m: Match) => Input;
/** Presses attack four times a second. `blocks`: the share of swings it guards (0: the masher, who minds nothing). */
export const beginner = (seed: number, blocks: number): Hand => {
  const rnd = mulberry32(seed ^ 0xbe91); let seen = 0, will = false, puffed = false;
  return (m) => {
    const me = m.f[0], o = m.f[1], dx = o.pos.x - me.pos.x, dz = o.pos.z - me.pos.z, d = Math.hypot(dx, dz) || 1;
    if (o.state !== "attack") seen = 0; else if (seen++ === 0) will = rnd() < blocks;
    if (will && seen > 15 && d < 7) return { ...IDLE, guard: true };
    puffed = blocks > 0 && (me.exhausted || me.stamina < me.b.stamina * (puffed ? 0.5 : 0.2));
    const near = d < sweep(me, o, "light").reach;
    if (puffed) return near ? { ...IDLE, guard: !me.exhausted } : IDLE;
    return { ...IDLE, mx: dx / d, mz: dz / d, light: (near || !blocks) && m.tick % 15 < 7 };
  };
};
type Foe = { id: string; level: number };
/** The line-up against `foes`, one after another. True if every foe fell first. */
export function teamFight(party: Member[], foes: Foe[], player: (seed: number) => Hand, seed: number, kind: number) {
  let i = 0, slot = 0, left: number | null = null, ticks = 0;
  for (let round = 0; i < foes.length; round++) {
    while (slot < party.length && hpOf(party[slot]!) <= 0) slot++;
    if (slot >= party.length) return { won: false, beaten: i, secs: ticks / 60 };
    const s = seed * 97 + round, mine = party[slot]!, m = newMatch(asCreature(mine), atLevel(creature(foes[i]!.id), foes[i]!.level));
    m.f[0].hp = m.f[0].b.hp * hpOf(mine); if (left !== null) m.f[1].hp = left;
    const me = player(s), hand = kind > 0 ? closeIn() : (_: Match, x: Input) => x, foe = goEasy(temper(bot(1, s), 1, s, undefined, DEFAULT_FEEL), 1, s, kind);
    while (!m.over) step(m, [hand(m, me(m)), foe(m)]);
    ticks += m.tick;
    if (m.winner === 0) { shareXp(party, mine, foes[i]!.level); wound(mine, m.f[0].hp / m.f[0].b.hp); i++; left = null; slot = 0; } else { wound(mine, 0); left = m.f[1].hp; }
  }
  return { won: true, beaten: foes.length, secs: ticks / 60 };
}
export const fresh = (ids: readonly string[]): Member[] => ids.map((id) => ({ id, level: START_LEVEL, xp: 0 }));
/** The Second Opinion's team as it first finds you, by the first stone. */
export const crew = crewTeam(OPINION.shows.find((s) => s.n === 1)!, 0);

if (import.meta.main) {
  help(import.meta.url);
  const args = process.argv.slice(2), at = args.indexOf("--kind"), forced = args.includes("--plain") ? 0 : at >= 0 ? Number(args[at + 1]) : null;
  const pick = args.indexOf("--only"), only = pick >= 0 ? args[pick + 1]! : "";
  const there = args.indexOf("--region"), region = there >= 0 ? Number(args[there + 1]) : 1;
  const n = Number(args.find((a, i) => /^\d+$/.test(a) && args[i - 1] !== "--kind" && args[i - 1] !== "--region") ?? 12), secs = sections(REGIONS[region - 1]!), rung = LADDER.rungs.find((r) => r.n === region)!;
  const teams = STARTERS.flatMap((a, i) => STARTERS.slice(i + 1).flatMap((b, k) => STARTERS.slice(i + k + 2).map((c) => [a, b, c])));
  const kindAt = (beaten: number, faction?: string) => forced ?? kindnessOf({ region, kind: "rival", faction }, beaten);
  const heal = (p: Member[]) => p.forEach((q) => delete q.hp);
  const show = (l: Member[][]) => [0, 1, 2].map((i) => (l.reduce((t, p) => t + p[i]!.level, 0) / l.length).toFixed(1)).join(" / ");
  const foesOf = (f: Foe[]) => f.map((x) => `${x.id} ${x.level}`).join(", ");
  for (const [name, blocks] of [["masher", 0], ["sensible", 0.5]] as const) {
    const player = (seed: number) => beginner(seed, blocks);
    const runs = teams.flatMap((ids, t) => Array.from({ length: n }, (_, i) => ({ ids, seed: t * 1000 + i + 1 })));
    const stop = (label: string, foes: Foe[], beaten: number, arrive: (r: { ids: string[]; seed: number }) => Member[], faction?: string) => {
      if (!label.includes(only)) return;
      const kind = kindAt(beaten, faction), parties = runs.map(arrive), levels = show(parties), r = parties.map((p, i) => teamFight(p, foes, player, runs[i]!.seed, kind));
      console.log(`${name} v ${label} [${foesOf(foes)}] you ${levels}, holds back ${kind}: wins ${Math.round((100 * r.filter((x) => x.won).length) / r.length)}%, beats ${(r.reduce((t, x) => t + x.beaten, 0) / r.length).toFixed(1)} of ${foes.length}, ${Math.round(r.reduce((t, x) => t + x.secs, 0) / r.length)}s`);
    };
    if (region !== 1) {
      // a slot more for each region won; every one of them at the stone's level
      const size = Math.min(PARTY_MAX, PARTY_FIRST + road().indexOf(region));
      const level = (k: number) => (r: { ids: string[] }): Member[] => [...r.ids, ...STARTERS.filter((id) => !r.ids.includes(id))].slice(0, size).map((id) => ({ id, level: secs[k]!.level, xp: 0 }));
      const j = newJourney(STARTERS.slice(0, 3))!, held = crewOf(region);
      if (held) stop("the pen", penTeam(held), SECTIONS, level(SECTIONS - 1));
      for (const s of rung.sides) if (!s.friend) stop(`leader: ${s.leader}`, teamOf({}, s), rung.k, level(rung.k));
      for (const f of Object.values(FACTION)) {
        for (const s of f.quest) if (s.n === region && s.fight) stop(`story: ${f.short}, stone ${s.k + 1}`, stageTeam(j, f.id, s, { now: 0, n: region, k: s.k }), s.k + 1, level(s.k), f.id);
        for (const post of f.posts) { const rank = f.ranks.find((q) => q.id === post.rank); if (post.n === region && rank) stop(`posts: ${rank.title}, stone ${post.k + 1}`, postTeam(j, { id: `${f.id}:${region}:${post.k}`, faction: f.id, post, rank, resting: false }), post.k + 1, level(post.k), f.id); }
      }
      continue;
    }
    // the crew find you after one win: whatever the first keeper left of you, unhealed
    stop("the crew", crew, 0, (r) => { const p = fresh(r.ids); teamFight(p, [{ id: secs[0]!.keeper, level: secs[0]!.level }], player, r.seed, KIND[0]); return p; });
    // past `k` stones, the crew beaten, slept at a fire; nothing wild fought on the way, so this is the lowest you would be
    const walked = (k: number) => (r: { ids: string[] }) => { const p = fresh(r.ids); for (const f of [...secs.slice(0, k), ...crew]) shareXp(p, p[0]!, f.level); heal(p); return p; };
    // the leaders open at the sixth stone: five keepers and the crew beaten, slept at a fire
    for (const s of rung.sides) stop(s.leader, teamOf({}, s), rung.k, walked(rung.k));
    // the crew at the bottom of the bog-iron mine, its level the last section's: ten keepers beaten first
    stop("the pen under Batsto", penTeam(crewOf(1)!), 10, walked(10));
    // a faction's first step waits at its stone once the stone is lit; its posts, and the Bather, are met from the stone after
    const j = newJourney(STARTERS.slice(0, 3))!;
    for (const f of Object.values(FACTION)) {
      for (const s of f.quest) if (s.n === 1 && s.fight) stop(`story: ${f.short}, stone ${s.k + 1}`, stageTeam(j, f.id, s, { now: 0, n: 1, k: s.k }), s.k + 1, walked(s.k + 1), f.id);
      for (const post of f.posts) { const rank = f.ranks.find((q) => q.id === post.rank); if (post.n === 1 && rank) stop(`posts: ${rank.title}, stone ${post.k + 1}`, postTeam(j, { id: `${f.id}:1:${post.k}`, faction: f.id, post, rank, resting: false }), post.k + 1, walked(post.k + 1), f.id); }
    }
    for (const e of EVENINGS) for (const s of e.steps.flatMap((q) => q.spots)) if (e.n === 1 && s.fight) stop(`evening: ${s.fight.title}, stone ${e.k}`, [{ id: s.fight.id, level: secs[e.k]!.level + s.fight.up }], e.k, walked(e.k));
  }
}

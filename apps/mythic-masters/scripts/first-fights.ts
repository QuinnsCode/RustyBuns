// How often someone new wins each of the first four fights, with each of the Book's five: they run at the foe and mash one
// button, fast (6 a second) or slow (2 a second), and never guard, dodge or bind.
//   bun scripts/first-fights.ts [seeds]          as the game plays it: the foe holds back by KIND (src/opener.ts)
//   bun scripts/first-fights.ts [seeds] --plain  with nobody holding back
import { bot } from "../src/bot.ts";
import { atLevel, sections, START_LEVEL, STARTERS } from "../src/journey.ts";
import { closeIn, DEFAULT_FEEL, goEasy, KIND, temper } from "../src/opener.ts";
import { REGIONS } from "../src/regions.ts";
import { creature, type Creature } from "../src/roster.ts";
import { IDLE, type Input, type Match, newMatch, step } from "../src/sim.ts";
import { help } from "../../../scripts/help.ts";

help(import.meta.url);
const plain = process.argv.includes("--plain"), n = Number(process.argv.slice(2).find((a) => /^\d+$/.test(a)) ?? 60), secs = sections(REGIONS[0]!);
/** Holds the stick at the foe and presses attack once in `every` ticks. */
const masher = (every: number) => (m: Match): Input => {
  const me = m.f[0], o = m.f[1], dx = o.pos.x - me.pos.x, dz = o.pos.z - me.pos.z, d = Math.hypot(dx, dz) || 1;
  return { ...IDLE, mx: dx / d, mz: dz / d, light: m.tick % every < every / 2 };
};
function fight(a: Creature, b: Creature, seed: number, every: number, kind: number) {
  const m = newMatch(a, b), me = masher(every), hand = kind > 0 ? closeIn() : (_: Match, i: Input) => i, foe = goEasy(temper(bot(1, seed), 1, seed, undefined, DEFAULT_FEEL), 1, seed, kind); let how = "";
  while (!m.over) { step(m, [hand(m, me(m)), foe(m)]); for (const e of m.events) if (e.kind === "ko") how ||= e.how; }
  return { won: m.winner === 0, secs: m.tick / 60, how };
}
for (const every of [10, 30]) {
  console.log(`a press every ${every} ticks, level ${START_LEVEL}`);
  for (const s of secs.slice(0, 4)) {
    const foe = atLevel(creature(s.keeper), s.level, true);
    const row = STARTERS.map((id) => { const r = Array.from({ length: n }, (_, i) => fight(atLevel(creature(id), START_LEVEL), foe, i + 1, every, plain ? 0 : KIND[s.k] ?? 0)); return { id, win: r.filter((x) => x.won).length / n, secs: r.reduce((t, x) => t + x.secs, 0) / n, out: r.filter((x) => !x.won && x.how === "ring-out").length / n }; });
    console.log(` ${s.k + 1} ${s.name} ${s.keeper} Lv${s.level}: ${row.map((r) => `${r.id} ${Math.round(r.win * 100)}% ${Math.round(r.secs)}s fell ${Math.round(r.out * 100)}%`).join(" | ")}`);
  }
}

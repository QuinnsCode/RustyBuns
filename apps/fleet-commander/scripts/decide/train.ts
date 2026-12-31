// Trains the tiny network by playing the battle against itself. No library and no graphics card: it tries small random
// changes to the weights in opposite pairs, fights the same battles with each, and moves toward what did better (an
// evolution strategy). Each try flies your wings in half its battles and theirs in the other half, against the network
// as it stands, one from earlier, and today's captains.
//
// Runs on GitHub or the builder, never on the office Mac:
//   bun scripts/decide/train.ts --what net|rules --minutes 30 --seed 1 --out net.json
// `rules` trains only how much each hand-written rule counts.
import { mulberry32 } from "@rustybuns/util";
import { weights } from "./decide.ts";
import { pool, type Bout, type Trained, type Who } from "./pool.ts";
import { READS, RULES, type Fight, type Result } from "./wings.ts";

const arg = (name: string, d: string) => { const i = process.argv.indexOf(`--${name}`); return process.argv[i + 1] && i > 0 ? process.argv[i + 1] ?? d : d; };
const MINUTES = Number(arg("minutes", "30")), SEED = Number(arg("seed", "1")), OUT = arg("out", "net.json");
const NET = arg("what", "net") === "net", as = (w: Int8Array): Trained => (NET ? { net: w } : { rules: w });
const PAIRS = 24, SIGMA = 10, RATE = 2.5;
/** Seeds: training counts up from here; `CHECK` picks which network is kept; the benchmark's own are neither. */
const TRAIN = 1_000_000 * SEED, CHECK = 500_000;
const TEMPERS = ["zealot", "pragmatist", "cagey"] as const;

const dice = mulberry32(SEED * 7919), gauss = () => Math.sqrt(-2 * Math.log(1 - dice())) * Math.cos(2 * Math.PI * dice());
const bytes = (v: Float64Array) => Int8Array.from(v, (x) => Math.round(Math.min(127, Math.max(-127, x))));
const battleAt = (seed: number): Fight => ({ seed, strength: 2 + (seed % 2), temper: TEMPERS[seed % 3] ?? "zealot" });

/** How well your side did, 0 to 1.5: the outcome first, then the carrier crippled, your flagship whole, and time. */
const worth = (r: Result) => (r.outcome === "win" ? 1 + 0.1 * (1 - r.t / 610) : r.outcome === "draw" ? 0.4 : 0) + 0.25 * (1 - r.quarry) + 0.15 * r.flagship;

const n = NET ? weights(READS) : RULES.length, at = Float64Array.from({ length: n }, () => (NET ? gauss() * 14 : 64)), m = new Float64Array(n), v = new Float64Array(n);
const p = pool(), start = performance.now(), log: { round: number; minutes: number; check: number }[] = [];
let earlier = bytes(at), best = bytes(at), bestScore = -1, fought = 0;

/** Wins against today's hands, both sides, on battles it never trains on. */
async function check(who: Who) {
  const bouts = Array.from({ length: 96 }, (_, i): Bout => { const fight = battleAt(CHECK + (i >> 1)); return i % 2 ? { fight, navy: "book", rim: who } : { fight, navy: who, rim: "book" }; });
  const got = await p.run(bouts);
  return got.reduce((a, r, i) => a + (i % 2 ? 1.5 - worth(r) : worth(r)), 0) / bouts.length;
}

let round = 0;
for (; performance.now() - start < MINUTES * 60_000; round++) {
  if (round % 10 === 0) {
    const now = bytes(at), score = await check(as(now)), minutes = (performance.now() - start) / 60_000;
    log.push({ round, minutes: Math.round(minutes * 10) / 10, check: Math.round(score * 1000) / 1000 });
    console.log(`round ${round}: ${score.toFixed(3)} against today's captains, ${fought} battles, ${minutes.toFixed(1)} min`);
    if (score > bestScore) { bestScore = score; best = now; }
    if (round % 20 === 0) earlier = now;
  }
  const self = bytes(at), foes: Who[] = [as(self), as(earlier), "book"];
  const nudges = Array.from({ length: PAIRS }, () => Float64Array.from({ length: n }, gauss));
  const tries = nudges.flatMap((e) => [1, -1].map((s) => bytes(at.map((x, i) => x + s * SIGMA * (e[i] ?? 0)))));
  // The same six battles for every try, so what differs is the try.
  const plan = foes.flatMap((foe, i) => [{ foe, mine: "navy" as const, fight: battleAt(TRAIN + round * 6 + i) }, { foe, mine: "rim" as const, fight: battleAt(TRAIN + round * 6 + 3 + i) }]);
  const got = await p.run(tries.flatMap((t) => plan.map((b): Bout => (b.mine === "navy" ? { fight: b.fight, navy: as(t), rim: b.foe } : { fight: b.fight, navy: b.foe, rim: as(t) }))));
  fought += got.length;
  const score = tries.map((_, k) => plan.reduce((a, b, i) => { const r = got[k * plan.length + i]; return a + (r ? (b.mine === "navy" ? worth(r) : 1.5 - worth(r)) : 0); }, 0));
  // By rank, so one lucky battle can't throw it.
  const rank = new Float64Array(score.length);
  score.map((s, i) => ({ s, i })).sort((a, b) => a.s - b.s).forEach(({ i }, r) => { rank[i] = r / (score.length - 1) - 0.5; });
  for (let i = 0; i < n; i++) {
    const g = nudges.reduce((a, e, k) => a + ((rank[2 * k] ?? 0) - (rank[2 * k + 1] ?? 0)) * (e[i] ?? 0), 0) / PAIRS;
    const a = (m[i] = 0.9 * (m[i] ?? 0) + 0.1 * g), b = (v[i] = 0.99 * (v[i] ?? 0) + 0.01 * g * g);
    at[i] = Math.min(127, Math.max(-127, (at[i] ?? 0) + (RATE * a) / (1 - 0.9 ** (round + 1)) / (Math.sqrt(b / (1 - 0.99 ** (round + 1))) + 1e-8)));
  }
}
const last = bytes(at), score = await check(as(last));
if (score > bestScore) { best = last; bestScore = score; }
p.end();
await Bun.write(OUT, `${JSON.stringify({ what: NET ? "net" : "rules", weights: Buffer.from(best).toString("base64"), rounds: round, battles: fought, check: Math.round(bestScore * 1000) / 1000, seed: SEED })}\n`);
console.log(`kept ${bestScore.toFixed(3)} after ${round} rounds and ${fought} battles`);
console.log(JSON.stringify(log));

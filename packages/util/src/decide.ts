// How a character decides, the same for every game: what it can see, what it can do, what it chose and why. Knows
// nothing of any game. Every fact is 0 to 1. Same inputs give the same choice on every machine: sums and products only,
// and a tie goes to the option listed first.

/** Named facts, each 0 to 1. One left out is 0. */
export type Facts = Readonly<Record<string, number>>;
/** One thing it could do now. `id` says which one, `kind` what sort of thing it is, `facts` how it looks from here. */
export interface Option { id: string; kind: string; facts: Facts }
/** One reason, and how far it pushed: over 0 for the choice, under 0 against it. */
export interface Reason { why: string; by: number }
/** What it chose. `over`: how far ahead of the next best it was. `why()`: the reasons, strongest first. */
export interface Choice { option: Option; score: number; over: number; why: () => Reason[] }
/** A mind: what I can see, and what I can do, into what I chose. Null when there is nothing to do. */
export type Mind = (see: Facts, can: readonly Option[]) => Choice | null;

const strongest = (rs: Reason[]) => rs.filter((r) => r.by !== 0).sort((a, b) => Math.abs(b.by) - Math.abs(a.by));

/** The best-scored option, and why. */
export function choose(can: readonly Option[], score: (o: Option) => number, why: (o: Option) => Reason[]): Choice | null {
  let option: Option | undefined, top = -Infinity, next = -Infinity;
  for (const o of can) {
    const s = score(o);
    if (s > top) { next = top; top = s; option = o; } else if (s > next) next = s;
  }
  if (!option) return null;
  const best = option;
  return { option: best, score: top, over: next === -Infinity ? 0 : top - next, why: () => strongest(why(best)) };
}

// ---- 1. Scored by hand

/** One line of a hand-written mind: for these kinds of thing, this reason counts for this much. */
export interface Rule { for: readonly string[]; why: string; by: (see: (fact: string) => number, it: (fact: string) => number) => number }

/** `strengths`: how much each rule counts, a byte each, 64 as it is written. Trained the same way a network is. */
export function scored(rules: readonly Rule[], strengths?: Int8Array): Mind {
  return (see, can) => {
    const me = (f: string) => see[f] ?? 0;
    const each = (o: Option) => rules.flatMap((r, i) => (r.for.includes(o.kind) ? [{ why: r.why, by: (r.by(me, (f) => o.facts[f] ?? 0) * (strengths?.[i] ?? 64)) / 64 }] : []));
    return choose(can, (o) => each(o).reduce((a, r) => a + r.by, 0), each);
  };
}

// ---- 2. A tiny network

/** What a network reads, in order: facts about itself, the kinds of thing it can do, facts about the thing. */
export interface Reads { see: readonly string[]; kinds: readonly string[]; facts: readonly string[]; hidden: number }
/** A fact is read as a whole number, 0 to this. */
const FULL = 64;
const inputs = (r: Reads) => r.see.length + r.kinds.length + r.facts.length + 1;
/** How many weights it has: a byte each. */
export const weights = (r: Reads) => inputs(r) * r.hidden + r.hidden + 1;

/** The biggest network: `hidden` times (every fact it reads, plus 2) may be this and no more. The 2 are the one kind that
 *  is on and the constant. At worst each of those adds 128 * 64 to a hidden sum, and each hidden sum is multiplied by 128,
 *  so 2047 * 128 * 64 * 128, and 128 * 64 * 64 for the last weight, stays under 2^31. One more passes it. */
const MOST = 2047;

/** One hidden layer over whole numbers, a byte a weight. It scores one option at a time, so it takes any number of
 *  them. No sum in a score passes 2^31, so 32-bit integers in another language give the same scores: a network big
 *  enough to pass it is refused (`MOST`). With 20 facts, that is 93 hidden. */
export function network(r: Reads, w: Int8Array): Mind {
  const size = r.hidden * (r.see.length + r.facts.length + 2);
  if (size > MOST) throw new Error(`This network is too big for 32-bit sums: hidden * (facts + 2) is ${size}, and ${MOST} is the most.`);
  const n = inputs(r), read = [...r.see.map((f) => `me: ${f}`), ...r.kinds.map((k) => `it is: ${k}`), ...r.facts.map((f) => `it: ${f}`)];
  if (w.length !== weights(r)) throw new Error(`This network needs ${weights(r)} weights, not ${w.length}.`);
  const whole = (v: number | undefined) => Math.round(Math.min(1, Math.max(0, v ?? 0)) * FULL);
  const x = new Int32Array(n);
  const fill = (see: Facts, o: Option) => {
    let i = 0;
    for (const f of r.see) x[i++] = whole(see[f]);
    for (const k of r.kinds) x[i++] = k === o.kind ? FULL : 0;
    for (const f of r.facts) x[i++] = whole(o.facts[f]);
    x[i] = FULL;
  };
  const run = () => {
    let out = (w[n * r.hidden + r.hidden] ?? 0) * FULL * FULL;
    for (let h = 0; h < r.hidden; h++) {
      let sum = 0;
      for (let i = 0; i < n; i++) sum += (w[h * n + i] ?? 0) * (x[i] ?? 0);
      if (sum > 0) out += sum * (w[n * r.hidden + h] ?? 0);
    }
    return out;
  };
  // Why: how much of the score goes when it can't see that fact.
  return (see, can) => choose(can, (o) => { fill(see, o); return run(); }, (o) => {
    fill(see, o);
    const all = run();
    return read.map((why, i) => { const was = x[i] ?? 0; x[i] = 0; const by = all - run(); x[i] = was; return { why, by }; });
  });
}

// ---- 3. Learning

/** Is it worth it? In our space battle rules by hand won 41 games of 120, the game's own captains 85, and a network of 481
 *  bytes for a whole squadron 104. Against a stronger enemy the captains stayed ahead, 87 to 72. Start with rules, and teach
 *  a network when the job is fixed, because new game rules mean new lessons.
 *
 *  Learns the bytes of a `network` (or of `scored`'s strengths) by trying. Each round: `tries()` gives versions to play,
 *  you play them and say how well each did, and `learn(scores)` moves toward what did better. Any scale of score will do,
 *  more is better; give every try the same games, so what differs is the try. No graphics card and no library: run it on
 *  a build machine, keep `now()` in a file, and ship that. The learning uses `Math.log` and `Math.cos`, so it may differ
 *  from one machine to the next; the minds it makes don't. */
export class Learner {
  private at: Float64Array;
  private m: Float64Array;
  private v: Float64Array;
  private nudges: Float64Array[] = [];
  private round = 0;
  /** @param start the bytes to begin from, or how many to begin with at random
   *  @param pairs tries come in opposite pairs: twice this many a round
   *  @param reach how far a try strays, in bytes  @param rate how far a round moves, in bytes */
  constructor(start: Int8Array | number, private readonly random: () => number, private readonly pairs = 24, private readonly reach = 10, private readonly rate = 2.5) {
    this.at = typeof start === "number" ? Float64Array.from({ length: start }, () => this.gauss() * 14) : Float64Array.from(start);
    this.m = new Float64Array(this.at.length);
    this.v = new Float64Array(this.at.length);
  }

  private gauss(): number { return Math.sqrt(-2 * Math.log(1 - this.random())) * Math.cos(2 * Math.PI * this.random()); }

  /** What it has learned so far. */
  now(): Int8Array { return bytes(this.at); }

  /** This round's versions to play. */
  tries(): Int8Array[] {
    this.nudges = Array.from({ length: this.pairs }, () => Float64Array.from(this.at, () => this.gauss()));
    return this.nudges.flatMap((e) => [1, -1].map((s) => bytes(this.at.map((x, i) => x + s * this.reach * (e[i] ?? 0)))));
  }

  /** How well each of the last `tries()` did, in the same order. */
  learn(scores: readonly number[]): void {
    if (scores.length !== this.nudges.length * 2) throw new Error(`${this.nudges.length * 2} tries need as many scores, not ${scores.length}.`);
    // By rank, so one lucky game can't throw it. Equal scores rank the same.
    const rank = scores.map((s) => scores.reduce((a, o) => a + Math.sign(s - o), 0) / (2 * Math.max(1, scores.length - 1)));
    this.round++;
    for (let i = 0; i < this.at.length; i++) {
      const g = this.nudges.reduce((a, e, k) => a + ((rank[2 * k] ?? 0) - (rank[2 * k + 1] ?? 0)) * (e[i] ?? 0), 0) / this.nudges.length;
      const m = (this.m[i] = 0.9 * (this.m[i] ?? 0) + 0.1 * g), v = (this.v[i] = 0.99 * (this.v[i] ?? 0) + 0.01 * g * g);
      this.at[i] = byte((this.at[i] ?? 0) + (this.rate * m) / (1 - 0.9 ** this.round) / (Math.sqrt(v / (1 - 0.99 ** this.round)) + 1e-8));
    }
  }
}
const byte = (x: number) => Math.min(127, Math.max(-127, x));
const bytes = (v: Float64Array) => Int8Array.from(v, (x) => Math.round(byte(x)));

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

/** One hidden layer over whole numbers, a byte a weight. It scores one option at a time, so it takes any number of
 *  them. No sum passes 2^31, so 32-bit integers in another language give the same scores. */
export function network(r: Reads, w: Int8Array): Mind {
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

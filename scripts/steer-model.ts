// Steer v2 (#6201, step 3 of #5844): a trained guess at a task's merge chance and expected steers, from the office's own
// history. The spec names gradient-boosted trees (LightGBM); that is a native build, so these are boosted stumps in plain
// TypeScript (one split per tree), trained in seconds on the CPU. Pure: no disk, git or gh; scripts/steer.ts feeds it.
//
// A row is one past task seen as it was asked: the words' level and kind, word count, whether it named an issue, its
// area's merge rate before it, the files steer would have named, and how its nearest older tasks went. Labels are what
// happened (merged, steers), and an owner's override label (`bun run steer --label N closed`) wins over both.
import { arr, int, num, obj, oneOf, str, type Of } from "../packages/util/src/guard.ts";
import { KINDS } from "./steer-score.ts";
import { features, LEVELS } from "./task-specs.ts";

export const FEATURES = ["level", "kind", "words", "issue", "appRate", "files", "spread", "nearRate", "nearKnown", "nearSteers", "nearTop"] as const;

/** What the owner did with a task, logged beside the guesses in ~/.rustybuns/steer.jsonl. */
export const OVERRIDES = ["rescoped", "steered", "closed"] as const;
export const Override = obj({ at: int(0, 1e14), issue: int(1, 1e7), override: oneOf(OVERRIDES) });
export type Override = Of<typeof Override>;

/** The labels after the owner's word: closed or re-scoped means it did not land as asked; steered means 3 steers at least. */
export function relabel(merged: boolean, steers: number | undefined, said: Override["override"][]): { merged: boolean; steers: number | undefined } {
  let m = merged, s = steers;
  for (const o of said) {
    if (o === "closed" || o === "rescoped") m = false;
    if (o === "steered") s = Math.max(s ?? 0, 3);
  }
  return { merged: m, steers: s };
}

/** What steer's v1 call saw for a task: the input to one row. */
export interface Seen { text: string; kind: string; level: string; files: string[]; merged: number; known: number; steers: number | null; top: number; appRate: number }
export interface Row { x: number[]; merged: 0 | 1; steers: number | undefined; created: number; v1: { rate: number; steers: number | null; risky: boolean } }

const areaOf = (f: string) => f.split("/").slice(0, f.startsWith("apps/frameworks/") ? 3 : 2).join("/");

export function featureRow(s: Seen): number[] {
  const f = features(s.text);
  return [LEVELS.indexOf(s.level as (typeof LEVELS)[number]), KINDS.findIndex((k) => k === s.kind), Math.log1p(f.words), /#\d+|\/issues\/\d+/.test(s.text.slice(0, 400)) ? 1 : 0,
    s.appRate, s.files.length, new Set(s.files.map(areaOf)).size, s.known ? s.merged / s.known : -1, s.known, s.steers ?? -1, s.top];
}

const Stump = obj({ f: int(0, 100), t: num(-1e9, 1e9), l: num(-1e6, 1e6), r: num(-1e6, 1e6) });
const Trees = obj({ base: num(-1e6, 1e6), stumps: arr(Stump, 10000) });
type Trees = Of<typeof Trees>;
const Score = obj({ acc: num(0, 1), right: int(0, 1e7), auc: num(0, 1), mae: num(0, 1e6), runs: int(0, 1e7), caught: int(0, 1e7), steered: int(0, 1e7), flagged: int(0, 1e7), flaggedRight: int(0, 1e7) });
export type Score = Of<typeof Score>;
/** The saved model, ~/.rustybuns/steer-model.json: read back through this guard, as anything on disk is. Version 2 adds
 *  `heavy`, the "steered 3+ times" classifier, and `cut`, its flag line (#7052); a version 1 file is turned away. */
export const Model = obj({ version: int(2, 2), seed: int(0, 2 ** 32), dataAt: int(0, 1e14), rows: int(0, 1e7), features: arr(str(40), 100),
  merged: Trees, steers: Trees, heavy: Trees, cut: num(0, 1), eval: obj({ held: int(0, 1e7), v1: Score, v2: Score }), beats: oneOf([0, 1]) });
export type Model = Of<typeof Model>;

/** A seeded random stream (mulberry32): the same seed gives the same subsamples, so the same model file. */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

const predict = (m: Trees, x: number[]) => m.stumps.reduce((a, s) => a + ((x[s.f] ?? 0) <= s.t ? s.l : s.r), m.base);
const sigmoid = (z: number) => 1 / (1 + Math.exp(-z));

/** Boosted stumps: each round fits one split to the loss's gradient (Newton steps), on a seeded 80% of the rows. Steers
 *  use absolute error (most runs take none, so a mean overshoots), merged-or-not the logistic loss. `ws` weighs rows
 *  (logistic only): the 3+ classifier weighs its few positives up so the loss does not just say "never". */
function boost(xs: number[][], ys: number[], kind: "logistic" | "absolute", seed: number, ws?: number[], rounds = 150, rate = 0.1): Trees {
  const n = ys.length, w = (i: number) => ws?.[i] ?? 1, wsum = ys.reduce((a, _, i) => a + w(i), 0);
  const mean = ys.reduce((a, y, i) => a + w(i) * y, 0) / Math.max(1e-9, wsum);
  const base = kind === "logistic" ? Math.log((mean + 1e-3) / (1 - mean + 1e-3)) : ([...ys].sort((a, b) => a - b)[n >> 1] ?? 0);
  const cuts = FEATURES.map((_, f) => [...new Set(xs.map((x) => x[f]!).sort((a, b) => a - b).filter((_, i, all) => i % Math.max(1, Math.floor(all.length / 16)) === 0))]);
  const z = new Array<number>(n).fill(base), stumps: Trees["stumps"] = [], random = rng(seed);
  for (let r = 0; r < rounds && n; r++) {
    const pick = ys.map(() => random() < 0.8);
    const g = z.map((zi, i) => (kind === "logistic" ? w(i) * (sigmoid(zi) - ys[i]!) : Math.sign(zi - ys[i]!)));
    const h = z.map((zi, i) => (kind === "logistic" ? w(i) * Math.max(1e-6, sigmoid(zi) * (1 - sigmoid(zi))) : 1));
    let best: { gain: number; f: number; t: number; l: number; r: number } | null = null;
    for (let f = 0; f < FEATURES.length; f++) for (const t of cuts[f]!) {
      let gl = 0, hl = 0, gr = 0, hr = 0;
      for (let i = 0; i < n; i++) if (pick[i]) { if (xs[i]![f]! <= t) { gl += g[i]!; hl += h[i]!; } else { gr += g[i]!; hr += h[i]!; } }
      const gain = (gl * gl) / (hl + 1) + (gr * gr) / (hr + 1);
      if (!best || gain > best.gain + 1e-12) best = { gain, f, t, l: (-rate * gl) / (hl + 1), r: (-rate * gr) / (hr + 1) };
    }
    if (!best) break;
    const s = { f: best.f, t: best.t, l: best.l, r: best.r };
    stumps.push(s);
    for (let i = 0; i < n; i++) z[i]! += xs[i]![s.f]! <= s.t ? s.l : s.r;
  }
  return { base, stumps };
}

type Fit = { merged: Trees; steers: Trees; heavy: Trees; cut: number };
const HEAVY = 3;

/** The three models on these rows, flag line not yet drawn (cut 1 flags nothing by the 3+ classifier). */
function fit3(rows: Row[], seed: number): Fit {
  const run = rows.filter((r) => r.steers !== undefined), ys = run.map((r) => (r.steers! >= HEAVY ? 1 : 0)), pos = ys.filter(Boolean).length;
  const up = pos ? (run.length - pos) / pos : 1;
  return { merged: boost(rows.map((r) => r.x), rows.map((r) => r.merged), "logistic", seed), steers: boost(run.map((r) => r.x), run.map((r) => r.steers!), "absolute", seed + 1),
    heavy: boost(run.map((r) => r.x), ys, "logistic", seed + 2, ys.map((y) => (y ? up : 1))), cut: 1 };
}

/** v2's call on one row: merge chance, expected steers, the chance it gets steered 3+ times, and risky by v1's bar (under
 *  60%, or 2+ steers) or when that chance is over the flag line. */
export function score(m: Fit, x: number[]) {
  const p = sigmoid(predict(m.merged, x)), steers = Math.max(0, predict(m.steers, x)), heavy = sigmoid(predict(m.heavy, x));
  return { p, steers, heavy, risky: p < 0.6 || steers >= 2 || heavy >= m.cut };
}

/** Fit on these rows and draw the flag line from them alone: fit again on their older four fifths, find on their newest
 *  fifth the lowest line that raises no more false alarms than v1 did there (v1's budget, spent on the likeliest runs), and carry it over as the share of rows it flags
 *  (a probability does not carry between two fits; a share does). Rows past these are never looked at. */
export function fit(rows: Row[], seed: number): Fit {
  const sorted = [...rows].sort((a, b) => a.created - b.created), cut = Math.floor(sorted.length * 0.8), val = sorted.slice(cut);
  const all = fit3(sorted, seed), inner = fit3(sorted.slice(0, cut), seed), runs = val.filter((r) => r.steers !== undefined);
  const budget = runs.filter((r) => r.steers! < HEAVY && r.v1.risky).length;
  const calls = runs.map((r) => ({ r, s: score(inner, r.x) })), lines = [...new Set(calls.map((c) => c.s.heavy))].sort((a, b) => b - a);
  let line = 1;
  for (const t of lines) {
    if (calls.filter((c) => c.r.steers! < HEAVY && (c.s.p < 0.6 || c.s.steers >= 2 || c.s.heavy >= t)).length > budget) break;
    line = t;
  }
  const share = runs.length ? runs.filter((r) => score(inner, r.x).heavy >= line).length / runs.length : 0;
  const mine = sorted.filter((r) => r.steers !== undefined).map((r) => score(all, r.x).heavy).sort((a, b) => b - a);
  return { ...all, cut: share && mine.length ? mine[Math.min(mine.length - 1, Math.max(0, Math.ceil(share * mine.length) - 1))]! : 1 };
}

/** Area under the ROC curve: the chance a merged task scores above one that didn't (ties count half). */
export function auc(scores: number[], ys: number[]): number {
  const pos = scores.filter((_, i) => ys[i]), neg = scores.filter((_, i) => !ys[i]);
  if (!pos.length || !neg.length) return 0.5;
  let w = 0;
  for (const a of pos) for (const b of neg) w += a > b ? 1 : a === b ? 0.5 : 0;
  return w / (pos.length * neg.length);
}

function grade(held: Row[], call: (r: Row) => { p: number; steers: number; risky: boolean }): Score {
  const calls = held.map(call), run = held.map((r, i) => [r, calls[i]!] as const).filter(([r]) => r.steers !== undefined);
  const right = held.filter((r, i) => (calls[i]!.p >= 0.6 ? 1 : 0) === r.merged).length, acc = right / Math.max(1, held.length);
  const mae = run.reduce((a, [r, c]) => a + Math.abs(c.steers - r.steers!), 0) / Math.max(1, run.length);
  const steered = run.filter(([r]) => r.steers! >= HEAVY), flagged = run.filter(([, c]) => c.risky);
  return { acc, right, runs: run.length, auc: auc(calls.map((c) => c.p), held.map((r) => r.merged)), mae, caught: steered.filter(([, c]) => c.risky).length, steered: steered.length,
    flagged: flagged.length, flaggedRight: flagged.filter(([r]) => r.steers! >= HEAVY).length };
}

/** Train on the older four fifths, score the newest fifth against v1's rule, then train the saved model on every row.
 *  `beats` is 1 only when v2's AUC is higher, its accuracy no lower, its steer error no higher, it catches as many runs
 *  steered 3+ times as v1 does (the hit rate the owner hires on) and it raises no more false alarms (else flagging every
 *  run would win): else v1 stays the call. Every flag line is drawn inside the older part (fit); the newest fifth only grades. */
export function train(rows: Row[], seed = 1): Model {
  const sorted = [...rows].sort((a, b) => a.created - b.created), cut = Math.floor(sorted.length * 0.8);
  const old = sorted.slice(0, cut), held = sorted.slice(cut), first = fit(old, seed);
  const runs = old.filter((r) => r.steers !== undefined), avg = runs.reduce((a, r) => a + r.steers!, 0) / Math.max(1, runs.length);
  const v1 = grade(held, (r) => ({ p: r.v1.rate, steers: r.v1.steers ?? avg, risky: r.v1.risky })), v2 = grade(held, (r) => score(first, r.x));
  const all = fit(sorted, seed);
  return { version: 2, seed, dataAt: sorted.at(-1)?.created ?? 0, rows: sorted.length, features: [...FEATURES], ...all, eval: { held: held.length, v1, v2 },
    beats: v2.auc > v1.auc && v2.acc >= v1.acc && v2.mae <= v1.mae && v2.caught >= v1.caught && v2.flagged - v2.flaggedRight <= v1.flagged - v1.flaggedRight ? 1 : 0 };
}

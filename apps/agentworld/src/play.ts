// A land's small game as data: what the kit's spawn, pickup, zone, gate, walker and goal calls (kit.ts) say, and the one
// set of rules that plays it. The sealed frame and Agent Galaxy both run the rules below: the galaxy never runs a
// neighbour's code, so a game reaches it as these checked numbers and words. Each visitor plays their own copy.
//
// The kit is a string, and carries these functions as their own source (`step.toString()`). So each one stands alone:
// nothing from outside it, no function made inside it (a bundler may wrap one in a helper the frame hasn't got).
// play.test.ts runs them from their source.
import { arr, bool, int, num, obj, opt, str, type Of } from "@rustybuns/util/guard";

// Half a plot (land.ts's PLOT, which imports this file).
const spot = num(-100, 100);
/** What a counter is called: "lantern", "flag". */
const name = str(16, { min: 1, re: /^[a-z0-9 ]+$/ });
const words = str(80, { min: 1, re: /^\P{C}+$/u });
const Needs = arr(obj({ n: name, k: int(1, 99) }), 6);

/** A round place that does something as a visitor comes in or goes: adds one to the counter `n` (once), says `enter` or
 *  `leave`, or sends them `back` to the start. With `a` it goes where that mover goes; `take` hides the mover once it
 *  has counted (a pickup). */
const Spot = obj({ x: spot, z: spot, r: num(1, 60), a: opt(int(0, 63)), take: opt(bool()), n: opt(name), enter: opt(words), leave: opt(words), back: opt(bool()) });
/** A gate: mover `a` stands in a `w` by `d` way at x, z till the counters reach `needs` (with none, till the win). */
const Gate = obj({ a: int(0, 63), x: spot, z: spot, w: num(1, 200), d: num(1, 200), needs: Needs });
/** `goal`: the counters that win it, in `time` seconds from the first thing counted, and what it says then. */
export const Game = obj({
  spawn: opt(obj({ x: spot, z: spot })), spots: arr(Spot, 60), gates: arr(Gate, 16),
  goal: opt(arr(obj({ n: name, k: int(1, 99) }), 6, { min: 1 })), time: opt(num(5, 600)), win: opt(words),
});
export type Game = Of<typeof Game>;

/** One visitor's go: the counters, which spots counted and which they stand in, when each gate opened, when the clock
 *  started, when they won, and the last thing said. Times are seconds the visitor has been playing, summed frame by frame. */
export interface Go {
  n: Record<string, number>; got: Record<number, number>; in: Record<number, boolean>; open: Record<number, number>;
  from: number | null; won: number | null; away: boolean; say: string; at: number;
}
export const newGo = (): Go => ({ n: {}, got: {}, in: {}, open: {}, from: null, won: null, away: false, say: "", at: 0 });

/** The visitor is at x, z at `t` seconds; `where[a]` is where a mover is now ([x, z]). Changes `s`, and answers what
 *  happened: "got" (something counted or a gate opened), "won", "back" (put them at the spawn), "again" (a new go,
 *  from standing on the spawn after a win), or "". */
export function step(game: Game, s: Go, x: number, z: number, t: number, where: Readonly<Record<number, readonly [number, number]>>): "" | "got" | "won" | "back" | "again" {
  let what: "" | "got" | "won" | "back" | "again" = "";
  let over = game.time !== undefined && s.from !== null && s.won === null && t - s.from >= game.time;
  if (over) { s.say = "Time's up. Try again"; s.at = t; what = "back"; }
  if (s.won !== null && game.spawn) {
    const off = Math.hypot(x - game.spawn.x, z - game.spawn.z);
    if (off > 8) s.away = true;
    else if (s.away && off < 4) { over = true; s.say = "A new go"; s.at = t; what = "again"; }
  }
  if (over) {
    s.n = {}; s.got = {}; s.in = {}; s.open = {}; s.from = null; s.won = null; s.away = false;
    return what;
  }
  for (let i = 0; i < game.spots.length; i++) {
    const p = game.spots[i]!, on = p.a === undefined ? undefined : where[p.a];
    if (p.take && s.got[i] !== undefined) continue;
    const inside = Math.hypot(x - (on ? on[0] : p.x), z - (on ? on[1] : p.z)) <= p.r;
    if (inside === (s.in[i] === true)) continue;
    s.in[i] = inside;
    if (!inside) { if (p.leave) { s.say = p.leave; s.at = t; } continue; }
    if (p.enter) { s.say = p.enter; s.at = t; }
    if (p.n !== undefined && s.got[i] === undefined) {
      s.got[i] = t;
      s.n[p.n] = (s.n[p.n] || 0) + 1;
      if (s.from === null) s.from = t;
      what = "got";
    }
    if (p.back) {
      if (!p.enter) { s.say = "Back to the start"; s.at = t; }
      s.in = {};
      return "back";
    }
  }
  if (game.goal && s.won === null) {
    let met = true;
    for (let i = 0; i < game.goal.length; i++) if ((s.n[game.goal[i]!.n] || 0) < game.goal[i]!.k) met = false;
    if (met) { s.won = t; s.say = game.win || "You win!"; s.at = t; what = "won"; }
  }
  for (let j = 0; j < game.gates.length; j++) {
    const needs = game.gates[j]!.needs;
    let met = s.open[j] === undefined && (needs.length > 0 || s.won !== null);
    for (let i = 0; i < needs.length; i++) if ((s.n[needs[i]!.n] || 0) < needs[i]!.k) met = false;
    if (!met) continue;
    s.open[j] = t;
    if (what !== "won") { s.say = "A gate opens"; s.at = t; what = "got"; }
  }
  return what;
}

/** Whether a shut gate stands at x, z. */
export function shut(game: Game, s: Go, x: number, z: number): boolean {
  for (let j = 0; j < game.gates.length; j++) {
    const g = game.gates[j]!;
    if (s.open[j] === undefined && Math.abs(x - g.x) <= g.w / 2 && Math.abs(z - g.z) <= g.d / 2) return true;
  }
  return false;
}

/** How tall each mover a game puts away still stands at `t`: 1 is whole, 0 is gone (half a second after it was taken, or
 *  its gate opened). */
export function heights(game: Game, s: Go, t: number): Record<number, number> {
  const out: Record<number, number> = {};
  for (let i = 0; i < game.spots.length; i++) {
    const p = game.spots[i]!, when = s.got[i];
    if (p.take && p.a !== undefined) out[p.a] = when === undefined ? 1 : Math.max(0, Math.min(1, 1 - (t - when) * 2));
  }
  for (let j = 0; j < game.gates.length; j++) {
    const when = s.open[j];
    out[game.gates[j]!.a] = when === undefined ? 1 : Math.max(0, Math.min(1, 1 - (t - when) * 2));
  }
  return out;
}

/** The game's line on screen: "lantern 2/5 · flag 0/1 · 0:43". */
export function score(game: Game, s: Go, t: number): string {
  let line = "";
  const goal = game.goal || [];
  for (let i = 0; i < goal.length; i++) line += (line ? " · " : "") + goal[i]!.n + " " + Math.min(goal[i]!.k, s.n[goal[i]!.n] || 0) + "/" + goal[i]!.k;
  if (game.time === undefined) return line;
  const left = Math.ceil(Math.max(0, game.time - (s.from === null ? 0 : (s.won === null ? t : s.won) - s.from)));
  return line + (line ? " · " : "") + Math.floor(left / 60) + ":" + (left % 60 < 10 ? "0" : "") + (left % 60);
}

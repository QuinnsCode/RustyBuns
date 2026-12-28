// One Alkatra strike, for the balance script (scripts/calls.ts) and its test: `call` into `cover` with `home` wings kept
// back. Answers the share of the Open Hand's strength it took at its lowest, and the share of our carriers' theirs took.
import { BEATS, CALLS, alkatra, makeCall, ready, theirCaptain, type CallId, type CoverId } from "../src/sim/alkatra.ts";
import { DT, step, type World } from "../src/sim/world.ts";

const left = (w: World, side: "navy" | "rim") => w.ships.filter((s) => s.side === side && s.id !== w.flagship).reduce((n, s) => n + (s.dead ? 0 : s.hull + s.shield), 0);

export function strike(call: CallId, cover: CoverId, home: number, seed: number) {
  const w = alkatra(seed), c = w.call!;
  c.cover = cover;
  const run = (s: number, each?: () => void) => { for (let i = 0; i < s / DT && !w.outcome; i++) { step(w, [theirCaptain]); each?.(); } };
  run(6);
  const rim = left(w, "rim"), navy = left(w, "navy");
  let low = rim, ours = navy;
  makeCall(w, call, home);
  run(100, () => { low = Math.min(low, left(w, "rim")); ours = Math.min(ours, left(w, "navy")); c.cover = cover; });
  return { them: 1 - low / rim, us: 1 - ours / navy };
}

/** The commander who reads the cover: always the call that beats it. */
export const reader = (w: World) => CALLS.find((x) => BEATS[x] === w.call!.cover)!;

/** A whole battle: call as soon as the bombers are racked and the cover is read. */
export function fight(pick: (w: World) => CallId, home: number | ((w: World) => number), seed: number) {
  const w = alkatra(seed), c = w.call!;
  while (!w.outcome && w.t < w.limit) {
    step(w, [theirCaptain]);
    if (w.t > c.readAt && c.readAt > c.calledAt && ready(w)) makeCall(w, pick(w), typeof home === "number" ? home : home(w));
  }
  return { win: w.outcome === "win", t: w.t, calls: c.calls };
}

export const mean = (ns: number[]) => ns.reduce((a, b) => a + b, 0) / ns.length;

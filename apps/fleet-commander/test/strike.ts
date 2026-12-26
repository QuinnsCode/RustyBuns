// One Alkatra strike, for the balance script (scripts/calls.ts) and its test: `call` into `cover` with `home` wings kept
// back. Answers the share of the Open Hand's strength it took at its lowest, and the share of our carriers' theirs took.
import { alkatra, makeCall, theirCaptain, type CallId, type CoverId } from "../src/sim/alkatra.ts";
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

export const mean = (ns: number[]) => ns.reduce((a, b) => a + b, 0) / ns.length;

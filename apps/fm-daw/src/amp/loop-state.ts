// The head's knobs and the effects loop's three machines as they are kept: Q Amp's store (main.ts) and the
// pedal rack's presets (../rack/presets.ts) read both.
import { num, obj, oneOf, type Of } from "@rustybuns/util/guard";

export const KnobsGuard = obj({ gain: num(0, 10, 5), bass: num(0, 10, 5), mid: num(0, 10, 5), treble: num(0, 10, 5), master: num(0, 10, 5), noise: num(0, 10, 3), rate: num(0, 10, 5), depth: num(0, 10, 0) });
const on = oneOf([0, 1], 0);
export const LoopGuard = obj({
  spring: obj({ on, dwell: num(0, 10, 5), mix: num(0, 10, 4) }),
  tape: obj({ on, time: num(0, 10, 4), repeats: num(0, 10, 4), mix: num(0, 10, 4) }),
  bbd: obj({ on, mode: oneOf(["chorus", "flanger", "delay"], "chorus"), rate: num(0, 10, 3), depth: num(0, 10, 5) }),
});
export type Loop = Of<typeof LoopGuard>;
export const freshLoop = (): Loop => ({
  spring: { on: 0, dwell: 5, mix: 4 }, tape: { on: 0, time: 4, repeats: 4, mix: 4 }, bbd: { on: 0, mode: "chorus", rate: 3, depth: 5 },
});

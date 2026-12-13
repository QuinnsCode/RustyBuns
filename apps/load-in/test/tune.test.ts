// Tune the system before doors at the show (#7578): the mic refused on the stage and set down out front, pink noise
// on, the subs read late at the crossover (the rack's sub channel came off the last gig at 5 ms), and the sub delay
// stepped down at the desk until the subs and the tops line up; once the band is on, the PA is theirs.
import { expect, test } from "bun:test";
import { newWorld, walkTo } from "../src/sim.ts";
import { SHOW } from "../src/venues/show.ts";
import { LEFTOVER_SUB_MS, SUB_STEP_MS, measure, newTune, placeMic, setNoise, stepSubDelay, tuneState } from "../src/venues/tune.ts";

test("place the mic out front, run pink noise and step the sub delay until the subs meet the tops", () => {
  const w = newWorld(SHOW), t = newTune();
  // Up on the stage the mic would hear the band, not the PA.
  walkTo(w, 1.8, 4.5);
  walkTo(w, 1.8, 3.2);
  expect(w.you.z).toBeLessThan(4);
  expect(placeMic(w, t)).toEqual({ ok: false, why: "out front: on the stage the mic hears the band, not the PA" });
  // On the centre line, where the left and right stacks arrive together and don't comb at the crossover.
  walkTo(w, 0, 7.5);
  expect(placeMic(w, t)).toEqual({ ok: true });
  expect(measure(w, t)).toBeNull();

  // Pink noise through the system: the subs land late at the crossover and the low end is thin.
  expect(setNoise(t, true, false)).toEqual({ ok: true });
  const m = measure(w, t)!;
  expect(m.rta.db.every((v) => Number.isFinite(v))).toBe(true);
  expect(m.all.coherence.length).toBe(m.all.hz.length);
  const before = tuneState(w, t);
  expect(before.subDelayMs).toBe(LEFTOVER_SUB_MS);
  expect(before.subsLateMs).toBeGreaterThan(3);
  expect(before.aligned).toBe(false);
  // The suggestion takes delay off the subs rather than adding it to the tops.
  expect(before.suggest!.band).toBe(0);
  expect(before.suggest!.ms).toBeLessThan(-3);

  // Step the sub delay down a press at a time until the traces meet.
  let presses = 0;
  while (!tuneState(w, t).aligned && presses < 40) { expect(stepSubDelay(t, -SUB_STEP_MS, false)).toEqual({ ok: true }); presses++; }
  const after = tuneState(w, t);
  expect(after.aligned).toBe(true);
  expect(after.subDelayMs).toBeLessThan(2.5);
  expect(Math.abs(after.subsLateMs!)).toBeLessThan(2);
  expect(Math.abs(after.phaseGapDeg!)).toBeLessThan(60);
  expect(after.sumDb! - before.sumDb!).toBeGreaterThan(2);

  // Doors: the band has the PA, and the delay stays where you left it.
  expect(stepSubDelay(t, SUB_STEP_MS, true)).toEqual({ ok: false, why: "the band is on: tune it before doors" });
  expect(setNoise(t, true, true)).toEqual({ ok: false, why: "the band is on: measure before doors" });
});

// amp-hear's worker messages (#7509): the figure and the worker read each other's messages through these guards only,
// so a wrong head, a knob off the dial or samples that aren't samples are turned away at the door.
import { expect, test } from "bun:test";
import { check } from "@rustybuns/util/guard";
import { AmpAsk, AmpReply } from "../src/learn/figures/amp-bake.ts";

const ask = { id: 1, head: "brit" as const, gain: 7, bass: 5, mid: 7, treble: 6, master: 5 };

test("an ask is read when it is a head we have and five knobs on the dial, and turned away otherwise", () => {
  expect(check(AmpAsk, ask)).toEqual(ask);
  expect(check(AmpAsk, { ...ask, head: "lead" })).toBeNull();
  expect(check(AmpAsk, { ...ask, gain: 11 })).toBeNull();
  expect(check(AmpAsk, { ...ask, master: "5" })).toBeNull();
  const { treble: _, ...noTreble } = ask;
  expect(check(AmpAsk, noTreble)).toBeNull();
});

test("a reply needs real samples, not a plain list of numbers", () => {
  expect(check(AmpReply, { id: 1, out: new Float32Array([0, 0.5, -1]), peak: 40 })?.out.length).toBe(3);
  expect(check(AmpReply, { id: 1, out: [0, 0.5, -1], peak: 40 })).toBeNull();
  expect(check(AmpReply, { id: 1, out: new Float32Array(1), peak: -1 })).toBeNull();
});

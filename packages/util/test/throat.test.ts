import { expect, test } from "bun:test";
import { mulberry32 } from "../src/index.ts";
import { calls, type Line, utter, whiteNoise } from "../src/throat.ts";

// A sound card that keeps what was started, when each stops, and which way the sound went.
class Param { value = 0; setValueAtTime() {} linearRampToValueAtTime() {} exponentialRampToValueAtTime() {} }
class Part { gain = new Param(); frequency = new Param(); Q = new Param(); type = ""; until = 0; to: unknown[] = [];
  connect<T>(to: T) { this.to.push(to); return to; } start() {} stop(t: number) { this.until = t; } }
function say(line: Line, at = 0) {
  const sources: Part[] = [], filters: Part[] = [], out = new Part(), keep = (list: Part[]) => () => { const p = new Part(); list.push(p); return p; };
  const card = { currentTime: at, sampleRate: 100, createGain: () => new Part(), createBiquadFilter: keep(filters), createOscillator: keep(sources), createBufferSource: keep(sources),
    createBuffer: (_: number, n: number) => { const d = new Float32Array(n); return { getChannelData: () => d }; } } as unknown as AudioContext;
  const last = utter(card, out as unknown as AudioNode, line, whiteNoise(card));
  return { sources, filters, out, last: last as unknown as Part };
}
const pitch = (l: Line) => l.syllables[0]!.f0[0];
const seconds = (l: Line) => l.syllables.reduce((a, y) => a + y.len + y.gap, 0);

test("the same dice give the same voice, new dice a new one, and half the `size` number is an octave down", () => {
  for (const name of ["hoot", "bark", "howl", "mutter", "scream", "whoop"] as const) {
    expect(calls[name](1, mulberry32(4))).toEqual(calls[name](1, mulberry32(4)));
    expect(calls[name](1, mulberry32(4))).not.toEqual(calls[name](1, mulberry32(5)));
    expect(pitch(calls[name](0.5, mulberry32(4)))).toBeCloseTo(pitch(calls[name](1, mulberry32(4))) / 2);
  }
});

test("a dying soldier's grunt is longer than a hurt one, whatever the dice", () => {
  for (let i = 0; i < 50; i++) expect(seconds(calls.grunt(true, mulberry32(i)))).toBeGreaterThan(seconds(calls.grunt(false, mulberry32(i + 100))));
});

test("everything it starts stops just after the last syllable, and the one handed back is among the last", () => {
  const line = calls.howl(1, mulberry32(1)), { sources, last } = say(line, 12);
  for (const s of sources) expect(s.until).toBeCloseTo(12 + seconds(line) + 0.05);
  expect(sources).toContain(last);
});

test("a clean throat has no buzz or breath in it, and a mask puts one more filter on the way out", () => {
  const line = calls.bark(1, mulberry32(2));
  expect(say({ ...line, grit: 0 }).sources.length).toBeLessThan(say(line).sources.length);
  expect(say({ ...line, mask: true }).filters.length).toBe(say(line).filters.length + 1);
});

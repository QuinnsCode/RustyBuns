// The sampler (#7998): which recording a key plays. Each zone here is a flat level that names it, so what comes out
// says which root, layer and take sounded.
import { test, expect } from "bun:test";
import { samplerCore, type Zone } from "../src/sampler/core.ts";
import { GRAND, parseWav, zones } from "../src/sampler/library.ts";
import { encodeWav } from "../src/engine/wav.ts";

const SR = 48000, TOPS = [0.45, 0.78, 1];
const zone = (root: number, layer: number, take: number): Zone => {
  const a = new Int16Array(SR).fill(100 * (1 + root - 60) + 10 * layer + take);
  return { root, layer, take, rate: SR, left: a, right: a };
};
/** What one key hit plays: the zone's id back, from a frame's level. */
function hit(v: ReturnType<typeof samplerCore>, key: number, vel: number) {
  v.noteOn(key, vel);
  const l = new Float32Array(8), r = new Float32Array(8);
  v.render(l, r, 0, 8);
  v.noteOff(key);
  v.render(new Float32Array(SR), new Float32Array(SR), 0, SR);   // rung out
  return l[4]! * 32768;
}

test("velocity picks the layer, and the same key at the same strength alternates its takes", () => {
  const v = samplerCore(SR, TOPS);
  for (let layer = 0; layer < 3; layer++) for (let take = 0; take < 2; take++) v.add(zone(60, layer, take));
  // at the top of each layer the gain is 1, so the level is the zone's id
  const ids = [0.45, 0.45, 0.78, 0.78, 1, 1, 1].map((vel) => Math.round(hit(v, 60, vel)));
  expect(ids).toEqual([100, 101, 110, 111, 120, 121, 120]);
  // softer inside a layer is quieter, down to 55% at its bottom
  expect(hit(v, 60, 0.46) / hit(v, 60, 0.78)).toBeCloseTo(0.55, 1);
});

test("while files are still coming, a key plays the nearest root and layer there is", () => {
  const v = samplerCore(SR, TOPS);
  expect(hit(v, 60, 1)).toBe(0);                    // nothing yet: silence, not a throw
  v.add(zone(63, 1, 0));
  expect(Math.round(hit(v, 61, 1))).toBe(410);      // two semitones up from the only root, at the only layer
  v.add(zone(60, 2, 0));
  expect(Math.round(hit(v, 61, 1))).toBe(120);      // C4's loud layer has come, and it's nearer
});

test("the grand piano's files: every zone once, middle layer first, and a WAV only as the script writes it", () => {
  const all = zones(GRAND);
  expect(all.length).toBe(GRAND.roots.length * 6);
  expect(new Set(all.map((z) => z.file)).size).toBe(all.length);
  expect(all.slice(0, GRAND.roots.length).every((z) => z.layer === 1 && z.take === 0)).toBe(true);
  expect(all[0]!.file).toBe("A0-1-0.wav");
  expect(all.find((z) => z.root === 63)!.file).toBe("Ds4-1-0.wav");

  const wav = encodeWav(new Float32Array([0.5, -0.5, 0.25, -0.25]), SR);
  const pcm = parseWav(wav.buffer);
  expect([pcm.rate, pcm.left[1], pcm.right[1]]).toEqual([SR, Math.trunc(0.25 * 32767), Math.trunc(-0.25 * 32767)]);
  expect(() => parseWav(new TextEncoder().encode("<html>not found</html>").buffer)).toThrow();
  const float = wav.slice(); new DataView(float.buffer).setUint16(34, 32, true);   // 32-bit, not what the sampler reads
  expect(() => parseWav(float.buffer)).toThrow();
});

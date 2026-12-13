import { test, expect } from "bun:test";
import { Warmth, WARMTH } from "../src/engine/warmth.ts";
import { CEILING, OPS, P } from "../src/engine/params.ts";
import { apply, sanitize, type Project } from "../src/project.ts";
import { demoProject, newProject } from "../src/presets.ts";
import { loadMsg } from "../src/ui/load.ts";
import { processor, run as play, useWorklet } from "./worklet-kit.ts";

useWorklet();

const SR = 48000;
const silence = () => new Float32Array(SR * 4);
const run = (amount: number, buf: Float32Array, send = silence()) => {
  const w = new Warmth(SR);
  w.setAmount(amount);
  for (let f = 0; f < SR * 2; f += 128) w.process(buf.subarray(f * 2), send.subarray(f * 2), 128);
  return buf;
};
const energy = (b: Float32Array, from: number, to: number) => { let s = 0; for (let i = from * 2; i < to * 2; i++) s += b[i] * b[i]; return s; };

test("warmth: off leaves the mix exactly as it was", () => {
  const before = silence();
  for (let f = 0; f < SR * 2; f++) before[f * 2] = before[f * 2 + 1] = 0.7 * Math.sin(f / 9) * Math.sin(f / 4000);
  expect(run(0, before.slice())).toEqual(before);
});

test("warmth: a click on a track's send rings in the room and dies away; no send, no room", () => {
  const send = silence();
  send[SR * 2 * 0.1] = send[SR * 2 * 0.1 + 1] = 0.5;
  const wet = run(1, silence(), send);
  const early = energy(wet, SR * 0.12, SR * 0.4), late = energy(wet, SR * 1.5, SR * 2);
  expect(early).toBeGreaterThan(1e-3);
  expect(late).toBeLessThan(early * 1e-4);
  // stereo: the two sides of the room differ
  let side = 0; for (let f = SR * 0.12; f < SR * 0.4; f++) side += (wet[f * 2] - wet[f * 2 + 1]) ** 2;
  expect(side).toBeGreaterThan(early * 0.05);
  expect(energy(run(1, silence()), 0, SR * 2)).toBe(0);
});

test("warmth: a loud note gains harmonics (even ones too) and stays under the ceiling; a quiet one keeps its level", () => {
  const sine = (amp: number) => { const b = silence(); for (let f = 0; f < SR * 2; f++) b[f * 2] = b[f * 2 + 1] = amp * Math.sin((2 * Math.PI * 200 * f) / SR); return b; };
  // how much of the signal sits at k times 200 Hz, over the last second
  const at = (b: Float32Array, k: number) => {
    let re = 0, im = 0;
    for (let f = SR; f < SR * 2; f++) { const w = (2 * Math.PI * 200 * k * f) / SR; re += b[f * 2] * Math.cos(w); im += b[f * 2] * Math.sin(w); }
    return Math.hypot(re, im) / (SR / 2);
  };
  const loud = run(1, sine(0.9));
  let peak = 0; for (const x of loud) peak = Math.max(peak, Math.abs(x));
  expect(peak).toBeLessThanOrEqual(CEILING);
  expect(at(loud, 2) / at(loud, 1)).toBeGreaterThan(0.005);
  expect(at(loud, 3) / at(loud, 1)).toBeGreaterThan(0.005);
  expect(at(sine(0.9), 2)).toBeLessThan(1e-4);
  const quiet = run(WARMTH, sine(0.01));
  expect(Math.abs(20 * Math.log10(at(quiet, 1) / 0.01))).toBeLessThan(2.5);
});

test("warmth: new projects start warm, saves keep it, older saves and 0 have none", () => {
  expect(newProject().warmth).toBe(WARMTH);
  expect(sanitize(JSON.parse(JSON.stringify(newProject())))!.warmth).toBe(WARMTH);
  expect("warmth" in sanitize(demoProject())!).toBe(false);
  const off = apply(newProject(), { t: "global", warmth: 0 });
  expect("warmth" in off).toBe(false);
  expect(apply(off, { t: "global", warmth: 7 }).warmth).toBe(1);
  expect("warmth" in sanitize({ ...newProject(), warmth: "hot" })!).toBe(false); // the wrong shape reads as off
});

test("live: a new project's click on a sent track rings in the room, and the Warmth knob at 0 takes the room away", async () => {
  // one short blip on track 0, all of it sent, Space shut: whatever rings after it is the room
  const T = 0, base = newProject();
  const params = base.tracks[T].params.slice();
  for (let o = 0; o < OPS; o++) { params[P.attack(o)] = 0.0005; params[P.decay(o)] = 0.01; params[P.sustain(o)] = 0; params[P.release(o)] = 0.005; }
  params[P.MODE] = 0; params[P.NOISE] = 0; params[P.SEND] = 1; params[P.HICUT] = 0; params[P.LOCUT] = 0;
  const p: Project = { ...base, space: 0, tracks: base.tracks.map((t, i) => ({ ...t, notes: [], ...(i === T ? { params } : {}) })) };
  const ring = async (knob?: number) => {
    const { p: proc, say } = processor();
    say(loadMsg(p));
    if (knob !== undefined) say({ t: "warmth", amount: knob });
    say({ t: "master", gain: 1 });
    await play(proc, 0.3); // the track's gain glides up from 0 first
    say({ t: "on", track: T, midi: 72, vel: 1 });
    const out = await play(proc, 0.6);
    let tail = 0;
    for (let i = Math.round(0.1 * SR); i < out.length; i++) tail += out[i] * out[i];
    return tail;
  };
  const warm = await ring(), dry = await ring(0);
  expect(warm).toBeGreaterThan(1e-4);
  expect(warm).toBeGreaterThan(dry * 10);
});

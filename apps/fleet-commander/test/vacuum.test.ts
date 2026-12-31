// A film played as in a real vacuum: drives light only to change speed, and the rocks turn without coming out of place.
import { expect, test } from "bun:test";
import { FILMS } from "../src/cinema/films/index.ts";
import { turned } from "../src/cinema/rocks.ts";
import { minds, poseOf, swung, thrustOf } from "../src/cinema/staging.ts";
import { headOf, HIS, TURNS } from "../src/cinema/watcher.ts";

const film = FILMS["byrne"]!, who = (id: string) => film.actors.find((a) => a.id === id)!, every = (from: number, to: number) => Array.from({ length: Math.round((to - from) / 0.5) }, (_, i) => from + i * 0.5);

test("our line only glows while it holds its speed, burns to gather way, and brakes from the bow", () => {
  const f = who("flagship"), burns = (t: number) => thrustOf(f, t).burn, brakes = (t: number) => thrustOf(f, t).brake;
  expect(Math.max(...every(10, 90).map(burns))).toBeLessThan(0.15);
  expect(Math.max(...every(10, 90).map(brakes))).toBe(0);
  expect(Math.max(...every(98, 114).map(burns))).toBeGreaterThan(0.4);
  expect(Math.max(...every(125, 165).map(brakes))).toBeGreaterThan(0.15);
});

test("the drives never jump, and nobody burns and brakes at once", () => {
  for (const a of film.actors) for (const t of every(0, 188)) {
    const now = thrustOf(a, t), next = thrustOf(a, t + 0.1), end = a.breaks?.at ?? Infinity;
    if (t < end - 1) expect([a.id, t, Math.abs(next.burn - now.burn) < 0.35, Math.abs(next.brake - now.brake) < 0.35]).toEqual([a.id, t, true, true]);
    expect([a.id, t, now.brake > 0.05 && now.burn > 0.2]).toEqual([a.id, t, false]);
  }
});

test("the Anselm never brakes while she runs", () => { for (const t of every(56, 91)) expect([t, thrustOf(who("anselm"), t).brake]).toEqual([t, 0]); });

test("each blow swings the Anselm slowly, her thrusters answer, and she stays on her path", () => {
  const hit = who("anselm"), { shoves = [], ...calm } = hit;
  expect(shoves.length).toBe(9);
  for (const s of shoves) {
    const off = (t: number) => poseOf(hit, t).roll - poseOf(calm, t).roll;
    expect(Math.abs(off(s.at + 0.1) - off(s.at))).toBeLessThan(0.02); // a swing, never a shake
    expect([poseOf(hit, s.at + 2).x, poseOf(hit, s.at + 2).z]).toEqual([poseOf(calm, s.at + 2).x, poseOf(calm, s.at + 2).z]);
  }
  const first = shoves[0]!;
  expect(Math.max(...every(first.at, first.at + 6).map((t) => Math.abs(swung(hit, t)[0])))).toBeGreaterThan(Math.max(...every(first.at, first.at + 6).map((t) => Math.abs(swung(calm, t)[0]))));
});

test("the bridge looks up a beat after something happens, and goes back to work", () => {
  for (const own of [0, 0.5, 0.99]) {
    expect(minds(10, 10.3, own)).toBe(0); // nobody knows before it happens, or in the same instant
    expect(minds(10, 11.8, own)).toBe(1);
    expect(minds(10, 16, own)).toBe(0);
  }
});

test("nothing outside turns a head far enough to show a face, the commander's least of all", () => {
  for (const across of [-3, 0, 3]) for (const side of [-0.82, 0.62, 1.5]) for (const far of [2, 4.5]) for (const i of [0, 1]) for (const [who, most] of [["cast.admiral", TURNS], ["cast.strategist", HIS]] as const) {
    const on = { from: 0, to: 10, tall: 1.35, side, stirs: [{ at: 1, across }] }; // by 2.8 their whole mind is on it
    expect(Math.abs(headOf(on, { who, side, ahead: 0.5 }, i, far, 2.8).seen)).toBeLessThanOrEqual(most + 1e-6);
  }
});

test("the sniper gives herself away with no jet while she lies low", () => {
  for (const t of every(0, 144)) { const { burn, brake } = thrustOf(who("eel"), t); expect([t, burn < 0.06, brake]).toEqual([t, true, 0]); }
});

test("a pebble turns in seconds, a mountain in minutes, and a shelled one is where it was aimed at as the first shell lands", () => {
  const angle = (r: number, on: number) => 2 * Math.acos(Math.min(1, Math.abs(turned({ at: [0, 0, 0], r, seed: 6 }, on).w)));
  expect(angle(0.6, 2)).toBeGreaterThan(0.8);
  expect(angle(300, 60)).toBeLessThan(1);
  expect(angle(300, 60)).toBeGreaterThan(0.1);
  expect(angle(120, 0)).toBe(0);
});

test("the approved film keeps its own engines, fire and rocks", () => {
  expect([FILMS["alkatra"]!.vacuum, FILMS["alkatra"]!.adrift]).toEqual([undefined, undefined]);
});

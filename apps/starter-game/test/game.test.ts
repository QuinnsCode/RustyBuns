// A round of the game as a player plays it: follow the stars and they score; stop and they cost lives until it's over.
import { expect, test } from "bun:test";
import { H, LIVES, STEP, advance, better, newClock, newWorld, start, step } from "../src/game.ts";

test("a round: stars caught under the basket score, missed ones end it", () => {
  const w = newWorld(7);
  start(w);
  // Steer under the lowest star for 20 seconds.
  for (let i = 0; i < 20 * 60; i++) {
    const low = w.stars.reduce((a, s) => (s.y > (a?.y ?? -1) ? s : a), w.stars[0]);
    step(w, 1 / 60, low?.x ?? w.x);
  }
  expect(w.score).toBeGreaterThan(5);
  expect(w.phase).toBe("play");

  // Then park in a corner: misses take the lives and the round ends.
  for (let i = 0; i < 60 * 60 && w.phase === "play"; i++) step(w, 1 / 60, 0);
  expect(w.phase).toBe("over");
  expect(w.lives).toBeLessThanOrEqual(0);
  expect(w.stars.every((s) => s.y <= H)).toBe(true);

  start(w);
  expect([w.phase, w.score, w.lives]).toEqual(["play", 0, LIVES]);
});

test("a slow phone and a fast screen play the same round (#8676)", () => {
  /** Ten seconds of a round drawn at `fps`: every star there was, and how it ended. */
  const round = (fps: number) => {
    const w = newWorld(7), clock = newClock();
    start(w);
    for (let i = 0; i < 10 * fps; i++) advance(w, clock, 1 / fps, i < 6 * fps ? 60 : 340);
    return { stars: w.stars, x: w.x, score: w.score, lives: w.lives, t: w.t, phase: w.phase };
  };
  expect(round(30)).toEqual(round(60));
  expect(round(120)).toEqual(round(60));

  // At 60 a frame is one step, as it always was.
  const [a, b, clock] = [newWorld(7), newWorld(7), newClock()];
  start(a); start(b);
  for (let i = 0; i < 300; i++) { advance(a, clock, 1 / 60, 60); step(b, STEP, 60); }
  expect(a.stars).toEqual(b.stars);
});

test("the best score is the higher one, or the lower where fewer is better, and none yet never wins", () => {
  expect([better(3, 5), better(5, 3), better(0, 5)]).toEqual([5, 5, 5]);
  expect([better(3, 5, true), better(5, 3, true), better(0, 5, true), better(5, 0, true)]).toEqual([3, 3, 5, 5]);
});

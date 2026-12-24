// The rules of a land's small game (src/play.ts), run from their own source as the sealed frame runs them (kit.ts
// carries `step.toString()`): a rule that leaned on anything outside itself would fail here, not in a person's world.
import { expect, test } from "bun:test";
import { landFrom } from "../src/land.ts";
import { type Game, heights, newGo, score, shut, step } from "../src/play.ts";

const alone = <T>(f: T): T => new Function(`return (${String(f)})`)() as T;
const rules = { step: alone(step), shut: alone(shut), heights: alone(heights), score: alone(score), newGo: alone(newGo) };

const game: Game = {
  spawn: { x: 0, z: 80 }, time: 30, win: "Done",
  spots: [
    { x: 0, z: 40, r: 4, a: 0, take: true, n: "gem" }, { x: 20, z: 40, r: 4, a: 1, take: true, n: "gem" },
    { x: 0, z: 0, r: 4, a: 2, back: true }, { x: 0, z: -60, r: 6, n: "flag" },
  ],
  gates: [{ a: 3, x: 0, z: -30, w: 20, d: 4, needs: [{ n: "gem", k: 2 }] }], goal: [{ n: "gem", k: 2 }, { n: "flag", k: 1 }],
};
const far = { 2: [90, 90] } as const;

test("two gems open the gate, the flag wins, and the spawn starts a new go", () => {
  const s = rules.newGo();
  expect(rules.step(game, s, 0, 80, 100, far)).toBe("");
  expect(rules.score(game, s, 100)).toBe("gem 0/2 · flag 0/1 · 0:30");
  expect(rules.step(game, s, 0, 40, 110, far)).toBe("got");
  // Standing on it, or coming back, counts once.
  expect([rules.step(game, s, 0, 41, 111, far), rules.step(game, s, 9, 41, 112, far), rules.step(game, s, 0, 40, 113, far)]).toEqual(["", "", ""]);
  expect(rules.shut(game, s, 5, -30)).toBe(true);
  expect(rules.step(game, s, 20, 40, 115, far)).toBe("got");
  expect([rules.shut(game, s, 5, -30), rules.score(game, s, 115), s.say]).toEqual([false, "gem 2/2 · flag 0/1 · 0:25", "A gate opens"]);
  expect(rules.heights(game, s, 116)).toEqual({ 0: 0, 1: 0, 3: 0 });
  expect(rules.step(game, s, 0, -60, 120, far)).toBe("won");
  expect(s.say).toBe("Done");
  // Won: the clock has stopped, and only the spawn begins again.
  expect([rules.step(game, s, 0, 0, 500, far), rules.score(game, s, 500)]).toEqual(["", "gem 2/2 · flag 1/1 · 0:20"]);
  expect(rules.step(game, s, 0, 80, 501, far)).toBe("again");
  expect([rules.score(game, s, 501), rules.shut(game, s, 5, -30)]).toEqual(["gem 0/2 · flag 0/1 · 0:30", true]);
});

test("a walker that catches you sends you back and keeps your gems; the clock running out does not", () => {
  const s = rules.newGo();
  rules.step(game, s, 0, 40, 10, far);
  expect(rules.step(game, s, 50, 50, 12, { 2: [51, 50] })).toBe("back");
  expect(s.n).toEqual({ gem: 1 });
  expect(rules.step(game, s, 50, 50, 40, far)).toBe("back");
  expect([s.n, s.say]).toEqual([{}, "Time's up. Try again"]);
});

test("the galaxy keeps a game whose movers came with it, and leaves behind one that doesn't check out", () => {
  const part = (a: number) => ({ p: [0, 0, 0, 1, 0, 0, 0, 1, 0], c: "#ffffff", a }), moves = [0, 1, 2, 3].map(() => ({ at: [0, 0, 0] }));
  const said = { parts: [0, 1, 2, 3].map(part), moves, game };
  expect(landFrom(said)?.game).toEqual(game);
  const without = (more: object) => { const land = landFrom({ ...said, ...more }); return [land?.parts.length, land?.game]; };
  expect(without({ parts: [0, 1, 2].map(part) })).toEqual([3, undefined]);
  expect(without({ game: { ...game, win: "x".repeat(81) } })).toEqual([4, undefined]);
  expect(without({ game: { ...game, spots: [{ x: 500, z: 0, r: 4 }] } })).toEqual([4, undefined]);
});

// The rules of a land's small game (src/play.ts), run from their own source as the sealed frame runs them (kit.ts
// carries `step.toString()`): a rule that leaned on anything outside itself would fail here, not in a person's world.
import { expect, test } from "bun:test";
import { KIT } from "../src/kit.ts";
import { landFrom } from "../src/land.ts";
import { answer, carried, type Game, heights, newGo, score, shut, step, talking } from "../src/play.ts";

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

const adventure: Game = {
  spawn: { x: 0, z: 80 }, hearts: 2, gates: [{ a: 1, x: 0, z: -30, w: 20, d: 4, needs: [{ n: "yes", k: 1 }] }],
  spots: [{ x: 50, z: 0, r: 5, hurt: true }],
  items: [{ a: 0, x: -40, z: 0, r: 4, tx: 40, tz: 40, tr: 5, name: "lens", n: "lens" }],
  talks: [{ x: 0, z: 40, r: 6, name: "Nell", lines: ["Hello", "Help?"], choices: [{ say: "No", reply: "Oh" }, { say: "Yes", n: "yes", reply: "Good" }] }],
  doors: [{ to: "cave", x: 0, z: -60, r: 4, needs: [{ n: "lens", k: 1 }] }],
};
const more = { talking: alone(talking), answer: alone(answer), carried: alone(carried) };

test("a talk goes a line at a time; a choice that counts opens the gate, and is remembered", () => {
  const s = rules.newGo();
  rules.step(adventure, s, 0, 40, 1, {});
  expect(more.talking(adventure, s)).toEqual({ name: "Nell", text: "Hello", buttons: ["Next"] });
  more.answer(adventure, s, 0, 2);
  expect(more.talking(adventure, s)).toEqual({ name: "Nell", text: "Help?", buttons: ["No", "Yes"] });
  expect([more.answer(adventure, s, 0, 3), more.talking(adventure, s)?.text]).toEqual(["", "Oh"]);
  more.answer(adventure, s, 0, 3);
  expect(more.talking(adventure, s)).toBeNull();
  // Walk off and come back: the choice that counted nothing can be made again.
  rules.step(adventure, s, 0, 60, 4, {}); rules.step(adventure, s, 0, 40, 5, {});
  more.answer(adventure, s, 0, 5);
  expect([rules.shut(adventure, s, 0, -30), more.answer(adventure, s, 1, 6)]).toEqual([true, "got"]);
  rules.step(adventure, s, 0, 40, 7, {});
  expect(rules.shut(adventure, s, 0, -30)).toBe(false);
  rules.step(adventure, s, 0, 60, 8, {}); rules.step(adventure, s, 0, 40, 9, {});
  expect([more.talking(adventure, s)?.text, s.n]).toEqual(["Good", { yes: 1 }]);
});

test("a hit takes one heart, then a safe moment; standing in it takes the next, and at none you are at the spawn with your counts", () => {
  const s = rules.newGo({ gem: 2 });
  expect(rules.step(adventure, s, 50, 0, 10, {})).toBe("hurt");
  expect([rules.step(adventure, s, 50, 0, 11, {}), s.hp]).toEqual(["", 1]);
  expect(rules.step(adventure, s, 50, 0, 11.6, {})).toBe("back");
  expect([s.hp, s.n, rules.score(adventure, s, 12)]).toEqual([null, { gem: 2 }, "hearts 2/2"]);
});

test("a carried thing goes with you and stays where it is put; then the door opens, once each time you come to it", () => {
  const s = rules.newGo();
  expect([rules.step(adventure, s, 0, -60, 1, {}), s.say]).toEqual(["", "The door is shut: lens 0/1"]);
  expect(rules.step(adventure, s, -40, 0, 2, {})).toBe("got");
  expect(more.carried(adventure, s, 7, 8)).toEqual({ 0: [7, 8, 1] });
  expect(rules.step(adventure, s, 40, 40, 3, {})).toBe("got");
  expect([more.carried(adventure, s, 7, 8), s.n]).toEqual([{ 0: [40, 40, 0] }, { lens: 1 }]);
  expect([rules.step(adventure, s, 0, -60, 4, {}), s.to, rules.step(adventure, s, 0, -60, 5, {})]).toEqual(["level", "cave", ""]);
});

test("a land saved before these calls reads and plays as it did, and a new one that doesn't check out leaves only its game behind", () => {
  const parts = [0, 1, 2, 3].map((a) => ({ p: [0, 0, 0, 1, 0, 0, 0, 1, 0], c: "#ffffff", a })), moves = [0, 1, 2, 3].map(() => ({ at: [0, 0, 0] }));
  const old = landFrom({ parts, moves, game });
  // Nothing is added to it: no hearts, talks, things, doors or tune.
  expect(old?.game).toEqual(game);
  expect(old && "tune" in old).toBe(false);
  const s = rules.newGo();
  rules.step(old!.game!, s, 0, 40, 1, far);
  expect([rules.score(old!.game!, s, 1), more.talking(old!.game!, s), more.carried(old!.game!, s, 0, 40)]).toEqual(["gem 1/2 · flag 0/1 · 0:30", null, {}]);
  expect(landFrom({ parts, moves, game: adventure, tune: { notes: [60, 0], beat: 0.25 } })).toMatchObject({ game: adventure, tune: { notes: [60, 0], beat: 0.25 } });
  const bad = landFrom({ parts, moves, game: { ...adventure, doors: [{ ...adventure.doors![0]!, to: "../secret" }] }, tune: { notes: [900], beat: 0.25 } });
  expect([bad?.parts.length, bad?.game, bad?.tune]).toEqual([4, undefined, undefined]);
});

test("the kit's source, put together from strings and these rules, is a module that parses", () => {
  expect(new Bun.Transpiler({ loader: "js" }).scan(KIT).exports).toEqual(expect.arrayContaining(["talk", "carry", "hearts", "level", "tune", "here"]));
});

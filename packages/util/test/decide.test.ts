import { expect, test } from "bun:test";
import { mulberry32 } from "../src/index.ts";
import { Learner, network, scored, weights, type Option, type Reads, type Rule } from "../src/decide.ts";

const rules: Rule[] = [
  { for: ["run"], why: "it is close", by: (_, it) => it("near") },
  { for: ["run", "hide"], why: "hurt", by: (me) => me("hurt") * 0.5 },
  { for: ["hide"], why: "a bush is near", by: (_, it) => it("near") * 0.8 },
];
const can: Option[] = [
  { id: "run:1", kind: "run", facts: { near: 0.4 } },
  { id: "hide:7", kind: "hide", facts: { near: 0.9 } },
  { id: "hide:8", kind: "hide", facts: { near: 0.9 } },
];

test("the reasons it gives are the score it made, strongest first", () => {
  const c = scored(rules)({ hurt: 0.5 }, can);
  expect(c?.option.id).toBe("hide:7"); // a tie goes to the first listed
  const why = c?.why() ?? [];
  expect(why.map((r) => r.why)).toEqual(["a bush is near", "hurt"]);
  expect(why.reduce((a, r) => a + r.by, 0)).toBeCloseTo(c?.score ?? NaN, 12);
});

test("the biggest network allowed stays whole and inside 32 bits at its largest, and a bigger one is refused", () => {
  const see = Array.from({ length: 20 }, (_, i) => `s${i}`), reads: Reads = { see, kinds: ["run", "hide"], facts: ["near"], hidden: 89 }; // 89 * 23 = 2047
  const all = Object.fromEntries(see.map((s) => [s, 5])), near: Option[] = [{ id: "run", kind: "run", facts: { near: 1 } }];
  const w = new Int8Array(weights(reads)).fill(127);
  const top = network(reads, w)(all, near)?.score ?? NaN;
  const low = network(reads, w.fill(-128, 89 * 24))(all, near)?.score ?? NaN; // the outgoing weights, after 89 rows of 24
  for (const s of [top, low]) { expect(Number.isInteger(s)).toBe(true); expect(Math.abs(s)).toBeLessThan(2 ** 31); expect(Math.abs(s)).toBeGreaterThan(2 ** 30); }
  const over: Reads = { ...reads, hidden: 90 };
  expect(() => network(over, new Int8Array(weights(over)))).toThrow("too big");
});

test("nothing to do is no choice, not a crash", () => {
  expect(scored(rules)({}, [])).toBeNull();
});

test("it learns by trying: run when the danger is high, hide when it is low", () => {
  const reads: Reads = { see: ["danger"], kinds: ["run", "hide"], facts: [], hidden: 8 };
  const both: Option[] = [{ id: "run", kind: "run", facts: {} }, { id: "hide", kind: "hide", facts: {} }];
  const right = (w: Int8Array) => { const mind = network(reads, w); let n = 0; for (let i = 0; i <= 20; i++) if (mind({ danger: i / 20 }, both)?.option.id === (i > 10 ? "run" : "hide")) n++; return n; };
  const learner = new Learner(weights(reads), mulberry32(8639));
  let best = 0;
  for (let round = 0; round < 80; round++) { learner.learn(learner.tries().map(right)); best = Math.max(best, right(learner.now())); }
  expect(best).toBeGreaterThanOrEqual(19); // of 21; always doing one thing gets 11
});

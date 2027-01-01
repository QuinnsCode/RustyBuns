import { expect, test } from "bun:test";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { api } from "../src/disk.ts";
import { shapes, sketch } from "../src/draw.ts";
import { act, decision, read, type Happened } from "../src/muck.ts";
import { along, place, sphere, type Want } from "../src/lay.ts";
import { loadSim, MOST, WIDE } from "../src/sim.ts";

const app = join(import.meta.dir, "..");
const post = (file: string, body: object, headers: Record<string, string> = {}) =>
  api(new Request("http://x/api/muck", { method: "POST", body: JSON.stringify(body), headers: { host: "localhost:4709", "content-type": "application/json", ...headers } }), file);

test("an agent asks, a person makes it a rule, and the agent waiting hears it", async () => {
  const file = join(mkdtempSync(join(tmpdir(), "muck-")), "m.jsonl"), env = { ...process.env, MUCK_FILE: file };
  const cli = (...a: string[]) => Bun.spawn(["bun", "scripts/muck.ts", ...a], { cwd: app, env, stdout: "pipe", stderr: "pipe" });
  const said = async (...a: string[]) => (await new Response(cli(...a).stdout).text()).trim();
  const ask = { short: "Red door?", q: "What colour is the door?", area: "House", level: "detail", pick: "A", options: [{ k: "A", s: "Red" }, { k: "B", s: "Blue" }] };
  expect(await said("add", JSON.stringify(ask))).toBe("red-door");
  const bad = cli("add", JSON.stringify({ ...ask, level: "huge" }));
  expect(await new Response(bad.stderr).text()).toContain("level");
  expect(await bad.exited).toBe(1);

  const waiting = said("wait", "red-door", "--minutes", "1");
  const steer = { do: "steer", id: "red-door", answer: "B", reach: "rule", at: 0 };
  expect((await post(file, steer, { origin: "http://evil.example" }))?.status).toBe(403);
  expect((await post(file, { do: "add", d: ask, at: 0 }))?.status).toBe(400);
  expect((await post(file, steer))?.status).toBe(200);
  expect(await waiting).toContain("Blue");
  expect(await said("rules")).toContain("RULE");
  writeFileSync(file, `${readFileSync(file, "utf8")}{half a li\n`);
  await post(file, { do: "undo", id: "red-door", at: 0 });
  expect(await said("list")).toContain("red-door");
}, 20_000);

const put = (id: string, more: object = {}): Happened => ({ do: "add", at: 0, d: decision({ id, area: "House", level: "approach", short: id, q: id, pick: "A", options: [{ k: "A", s: "a" }, { k: "B", s: "b" }], stuck: 2, ...more }) });
const press = (log: Happened[], id: string) => read(log, 3.6e6).items.find((i) => i.d.id === id)!.press;
const say = (id: string, answer: string) => act({ do: "steer", id, answer, reach: "now", at: 1 });

test("overruling agents lifts what is left there, agreeing lowers it, and undo puts it back", () => {
  const log = [put("one"), put("two"), put("far", { area: "Garden" })], was = press(log, "two");
  expect(press([...log, say("one", "B")], "two")).toBeGreaterThan(was);
  expect(press([...log, say("one", "A")], "two")).toBeLessThan(was);
  expect(press([...log, say("one", "B")], "far")).toBe(press(log, "far"));
  expect(press([...log, say("one", "B"), act({ do: "undo", id: "one", at: 2 })], "two")).toBe(was);
});

test("new words for an answered question ask again, and say what was answered in the old words", () => {
  const was = put("one"), changed = put("one", { options: [{ k: "A", s: "something else" }, { k: "B", s: "b" }] });
  const rule = act({ do: "steer", id: "one", answer: "A", reach: "rule", at: 1 });
  const m = read([was, rule, changed], 2);
  expect([m.items[0]?.state, m.items[0]?.was, m.rules.length]).toEqual(["waiting", "a", 0]);
  expect(read([was, rule, put("one", { stuck: 9 })], 2).rules.length).toBe(1);
});

test("an answer to words that changed while the card was open settles nothing", () => {
  const changed: Happened = { ...put("one", { q: "Something else?" }), at: 5 }, late = (asked: number) => act({ do: "steer", id: "one", answer: "A", reach: "now", at: 6, asked });
  expect([0, 5].map((asked) => read([put("one"), changed, late(asked)], 7).items[0]?.state)).toEqual(["waiting", "steered"]);
});

test("a follow-up waits behind its question, and goes when the answer makes it moot", () => {
  const log = [put("one"), put("two", { after: { id: "one", in: ["A"] } })], state = (l: Happened[]) => read(l, 1).items.find((i) => i.d.id === "two")!.state;
  expect([state(log), state([...log, say("one", "A")]), state([...log, say("one", "B")])]).toEqual(["behind", "waiting", "moot"]);
});

test("a choice much waits on is a fork in the road; a fact, a small choice and one you sank are not", () => {
  const log = [put("big", { level: "direction", stuck: 4 }), put("small"), put("fact", { stuck: 9, options: [], pick: undefined }), put("sunk", { stuck: 9 }), act({ do: "sink", id: "sunk", at: 1 })];
  expect(read(log, 2).items.filter((i) => i.fork).map((i) => i.d.id)).toEqual(["big"]);
});

test("the sphere, on a phone and on a big screen: forks are dead ahead, cards never overlap, and turning finds every one", () => {
  const all = Array.from({ length: 90 }, (_, i): Want => ({ key: `${i}`, half: 54 + (i % 7) * 12, fork: i % 9 === 4, cold: false, press: 1 - i / 90, row: i % 3 ? "Shop" : "Game" }));
  for (const radius of [620, 1400]) {
    const s = sphere(all, ["Game", "Shop"], { radius, tall: 800, line: 74 }), lanes = Map.groupBy([...s.cells], ([, c]) => c.lane);
    expect(s.cells.size).toBe(90);
    expect(s.cells.get("4")?.at).toBeCloseTo(0);
    for (const [, mine] of lanes) for (const [n, [key, a]] of mine.entries()) {
      for (const [, b] of mine.slice(n + 1)) expect(Math.abs(along(a.at - b.at, 0, s.round)) + .01).toBeGreaterThanOrEqual((a.r + b.r) * WIDE);
      const x = along(a.at, -12_345, s.round), to = { yaw: x / radius, pitch: a.y / radius }, eye = { w: 700, h: 300, radius }, seen = place(x, a.y, to, eye, .3), behind = place(x, a.y, { ...to, yaw: to.yaw + Math.PI }, eye, .3);
      // Turned to, it is in the middle at full size. Behind you it is tiny, and still inside the edge.
      expect(Math.hypot(seen.x, seen.y)).toBeLessThan(.5);
      expect(seen.size).toBeCloseTo(1);
      expect(behind.size < .2 && Math.hypot(behind.x / eye.w, behind.y / eye.h) < 1).toBe(true);
    }
  }
});

test("an answer nobody drew gets a plain picture when its words make one", () => {
  expect(["$12", "Ten in the morning", "Wait for 500 people"].map((s) => shapes(sketch(s) ?? "")[0]?.words)).toEqual(["$12", "10", "500"]);
  expect(["Yes, always", "Never", "Only in autumn", "Nobody"].map((s) => shapes(sketch(s) ?? "").length)).toEqual([2, 2, 0, 0]);
});

test("columns: each quest stands by itself, forks on top, nothing overlaps, and too many for the wall lie down as rows", () => {
  const names = ["Game", "Shop", "Town", "Launch"], all = Array.from({ length: 96 }, (_, i): Want => ({ key: `${i}`, half: 54 + (i % 7) * 12, fork: i % 24 < 4 && i % 2 === 1, cold: false, press: 1 - i / 96, row: names[i % 4]! }));
  for (const radius of [620, 1400]) {
    const s = sphere(all, names, { radius, tall: 800, line: 80, columns: true }), cells = [...s.cells.values()];
    expect([s.columns, s.cells.size, s.titles.map((t) => t.name)]).toEqual([true, 96, names]);
    for (const [n, a] of cells.entries()) for (const b of cells.slice(n + 1)) {
      const apart = Math.abs(along(a.at - b.at, 0, s.round)) + .01 >= (a.r + b.r) * WIDE || Math.abs(a.y - b.y) > 50;
      expect(apart).toBe(true);
    }
    for (const w of all.filter((w) => w.fork)) expect(all.filter((o) => o.row === w.row && !o.fork).every((o) => s.cells.get(o.key)!.y > s.cells.get(w.key)!.y - 20)).toBe(true);
  }
  const many = Array.from({ length: 60 }, (_, i) => `q${i}`);
  expect(sphere(many.map((row): Want => ({ key: row, half: 100, fork: false, cold: false, press: 1, row })), many, { radius: 620, tall: 800, line: 80, columns: true }).columns).toBeUndefined();
});

test("a typing slip in a picture costs one shape", () => {
  expect(shapes("rect 1 2 3 4 blood; rct 1 2; dot 5 5 <b> bone; text 1 9 8 bone hi there").map((s) => s.words ?? s.tag)).toEqual(["rect", "hi there"]);
});

test("a full muck born in one heap finds its places: each in its own lane, in order, none on top of another", async () => {
  const sim = await loadSim(readFileSync(join(app, "src/sim.wasm"))), home = (i: number) => ({ x: 60 + (i % 12) * 120, y: 160 + Math.floor(i / 12) * 60, r: 20 });
  // A floor under the last lane: one above a card's home would hold it off its place.
  sim.size(390, 120, home(MOST - 1).y + 60, 1);
  for (let i = 0; i < MOST; i++) { const h = home(i); sim.birth(i, 450, 400); sim.want(i, h.x, h.y, h.r); }
  for (let t = 0; t < 900; t++) sim.step();
  for (let i = 0; i < MOST; i++) {
    const c = sim.at(i), h = home(i), next = i % 12 < 11 ? sim.at(i + 1) : null;
    expect(Math.hypot(c.x - h.x, c.y - h.y)).toBeLessThan(16);
    if (next) expect(next.x - c.x).toBeGreaterThan((next.r + c.r) * WIDE * 0.9);
  }
});

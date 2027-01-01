import { expect, test } from "bun:test";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { api } from "../src/disk.ts";
import { shapes } from "../src/draw.ts";
import { act, decision, read, type Happened } from "../src/muck.ts";
import { loadSim, MOST } from "../src/sim.ts";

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

test("a typing slip in a picture costs one shape", () => {
  expect(shapes("rect 1 2 3 4 blood; rct 1 2; dot 5 5 <b> bone; text 1 9 8 bone hi there").map((s) => s.words ?? s.tag)).toEqual(["rect", "hi there"]);
});

test("a full muck on a phone settles with every bubble inside and none swallowed", async () => {
  const sim = await loadSim(readFileSync(join(app, "src/sim.wasm")));
  sim.size(390, 120, 640, 1);
  for (let i = 0; i < MOST; i++) { sim.birth(i, 195, 600); sim.want(i, 195, 130 + i * 10, i < 4 ? 50 : 16); }
  for (let t = 0; t < 900; t++) sim.step();
  const all = Array.from({ length: MOST }, (_, i) => sim.at(i));
  for (const b of all) { expect(b.x - b.r).toBeGreaterThanOrEqual(0); expect(b.x + b.r).toBeLessThanOrEqual(390); expect(b.y + b.r).toBeLessThanOrEqual(640.01); }
  for (const [i, a] of all.entries()) for (const b of all.slice(i + 1)) expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan((a.r + b.r) * 0.8);
});

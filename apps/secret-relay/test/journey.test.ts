import { expect, setDefaultTimeout, test } from "bun:test";
import { parseJson } from "@rustybuns/util/http";
import { Bad } from "@rustybuns/util/guard";
import { DEMO_MAX_NOTES, makeApp } from "../src/app.ts";
import { Board, BreakReply, KINDS, RotateReply, State } from "../src/board.ts";

setDefaultTimeout(30_000);

test("rotate, and the Worker uses the new value without a redeploy; every card is blocked for its own reason", async () => {
  let now = Date.parse("2026-12-05T12:00:00Z");
  const app = makeApp({}, { now: () => now, every: 1000 });
  const ask = async (method: string, path: string) => {
    const res = await app(new Request(`http://relay.test${path}`, { method }));
    if (!res) throw new Error(`${path}: not a Worker route`);
    return parseJson(await res.text());
  };

  // The demo starts with two notes; the Worker opens the head.
  const before = State(await ask("GET", "/api/state"));
  expect([before.demo, before.seq, before.boardSeq]).toEqual([true, 2, 2]);
  expect(before.fingerprint).toMatch(/^[0-9a-f]{12}$/);

  // Rotate: note 3 lands on the board. Within the poll interval the Worker still holds note 2...
  const rotated = RotateReply(await ask("POST", "/api/rotate"));
  expect(rotated.seq).toBe(3);
  expect(State(await ask("GET", "/api/state")).seq).toBe(2);
  // ...and on its next look it uses the new value, same Worker, nothing redeployed.
  now += 1500;
  const after = State(await ask("GET", "/api/state"));
  expect([after.seq, after.fingerprint]).toEqual([3, rotated.fingerprint]);
  expect(after.fingerprint).not.toBe(before.fingerprint);
  expect(Board(await ask("GET", "/board.json")).notes).toHaveLength(3);

  // The five cards, each through the package's real open().
  for (const kind of KINDS) {
    const r = BreakReply(await ask("POST", `/api/break/${kind}`));
    expect([r.kind, r.refused, r.caught]).toEqual([kind, kind, true]);
  }
  // None of them touched the live board or the Worker's value.
  now += 1500;
  expect(State(await ask("GET", "/api/state"))).toMatchObject({ seq: 3, fingerprint: rotated.fingerprint });
});

test("many visitors rotating at once: no fork, and the demo board starts over at its cap", async () => {
  let now = Date.parse("2026-12-05T12:00:00Z");
  const app = makeApp({}, { now: () => now, every: 1000 });
  const ask = async (method: string, path: string) => parseJson(await (await app(new Request(`http://relay.test${path}`, { method })))!.text());
  // The board starts at 2 notes; 10 more reach the cap, the 11th starts a fresh board (notes 1 and 2).
  const replies = await Promise.all(Array.from({ length: DEMO_MAX_NOTES - 1 }, () => ask("POST", "/api/rotate").then(RotateReply)));
  expect(replies.map((r) => r.seq)).toEqual([...Array.from({ length: DEMO_MAX_NOTES - 2 }, (_, i) => i + 3), 2]);
  now += 1500;
  const s = State(await ask("GET", "/api/state"));
  expect(s).toMatchObject({ seq: 2, boardSeq: 2, notes: 2, fingerprint: replies.at(-1)!.fingerprint });
  expect(s.refused).toBeUndefined();
});

test("a board of the wrong shape is refused by the guard before any crypto, naming the field", () => {
  const ok = { v: 1, notes: [] };
  expect(Board(ok)).toEqual({ v: 1, notes: [] });
  for (const [bad, where] of [
    [null, "an object"],
    [{ v: 2, notes: [] }, "v:"],
    [{ v: 1, notes: {} }, "notes:"],
    [{ v: 1, notes: [{ v: 1, seq: "3", prev: "", exp: 1, kem: "", iv: "", box: "", ed: "", ml: "" }] }, "notes.0.seq"],
    [{ v: 1, notes: [{ v: 1, seq: 1, prev: "not-hex", exp: 1, kem: "", iv: "", box: "", ed: "", ml: "" }] }, "notes.0.prev"],
    [{ v: 1, notes: [{ v: 1, seq: 1, prev: "", exp: 1, kem: "a".repeat(9000), iv: "", box: "", ed: "", ml: "" }] }, "notes.0.kem"],
  ] as const) {
    expect(() => Board(bad)).toThrow(Bad);
    expect(() => Board(bad)).toThrow(where);
  }
});

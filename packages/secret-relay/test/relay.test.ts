import { expect, setDefaultTimeout, test } from "bun:test";
import { keygen, noteHash, open, Refused, seal, sealNote, type Board, type Opened } from "../src/index.ts";

setDefaultTimeout(20_000);

const NOW = Date.parse("2026-12-05T12:00:00Z");
const keys = keygen();
const empty: Board = { v: 1, notes: [] };

/** A board of `n` notes, values "v1".."vn", and what a Worker trusts after reading it. */
async function boardOf(n: number, k = keys) {
  let board = empty;
  for (let i = 1; i <= n; i++) board = (await seal(board, k.sealer, { value: `v${i}`, now: NOW })).board;
  return { board, seen: await open(board, k.worker, { now: NOW }) };
}
const refusal = (p: Promise<Opened>) => p.then(() => "opened", (e: unknown) => (e instanceof Refused ? e.kind : String(e)));

test("rotate: the Worker opens the newest note, and only its own env's Worker can", async () => {
  const { board, seen } = await boardOf(2);
  expect([seen.seq, seen.value]).toEqual([2, "v2"]);
  const next = await seal(board, keys.sealer, { now: NOW });
  expect((await open(next.board, keys.worker, { seen, now: NOW })).value).toBe(next.value);
  // A note is about 6 KB of JSON, most of it the ML-DSA-65 signature.
  expect(JSON.stringify(next.note).length).toBeLessThan(7000);
  expect(await refusal(open(board, keygen().worker, { now: NOW }))).toBe("signature");
});

test("replay: a board rolled back to an older note, or an old note posted again", async () => {
  const { board, seen } = await boardOf(3);
  expect(await refusal(open({ v: 1, notes: board.notes.slice(0, 2) }, keys.worker, { seen, now: NOW }))).toBe("replay");
  expect(await refusal(open({ v: 1, notes: [...board.notes, board.notes[1]!] }, keys.worker, { seen, now: NOW }))).toBe("replay");
});

test("fake signature: one flipped character in the ML-DSA half is enough, even with Ed25519 intact", async () => {
  const { board } = await boardOf(1);
  const next = (await seal(board, keys.sealer, { now: NOW })).note;
  const ml = (next.ml[10] === "A" ? "B" : "A");
  const forged = { ...next, ml: next.ml.slice(0, 10) + ml + next.ml.slice(11) };
  expect(await refusal(open({ v: 1, notes: [...board.notes, forged] }, keys.worker, { now: NOW }))).toBe("signature");
  // And a sealer with the right lock but its own signing keys.
  const other = keygen();
  const mixed = `srs1.${keys.sealer.split(".")[1]}.${other.sealer.split(".").slice(2).join(".")}`;
  expect(await refusal(open((await seal(board, mixed, { now: NOW })).board, keys.worker, { now: NOW }))).toBe("signature");
});

test("fork: two notes on one parent, the first one wins", async () => {
  const { board, seen } = await boardOf(1);
  const a = await seal(board, keys.sealer, { value: "a", now: NOW });
  const b = await seal(board, keys.sealer, { value: "b", now: NOW });
  const first = await open(a.board, keys.worker, { seen, now: NOW });
  expect(first.value).toBe("a");
  // Both on one board, or only the other branch served to a Worker that already took the first.
  expect(await refusal(open({ v: 1, notes: [...a.board.notes, b.note] }, keys.worker, { seen: first, now: NOW }))).toBe("fork");
  expect(await refusal(open(b.board, keys.worker, { seen: first, now: NOW }))).toBe("fork");
});

test("skipped number: a note signed by the real sealer that jumps from 1 to 3", async () => {
  const { board, seen } = await boardOf(1);
  const jump = await sealNote(keys.sealer, { seq: 3, prev: noteHash(board.notes[0]!), exp: NOW + 60_000 }, "x");
  expect(await refusal(open({ v: 1, notes: [...board.notes, jump] }, keys.worker, { seen, now: NOW }))).toBe("skipped");
});

test("expired: a note past its end time", async () => {
  const { board } = await boardOf(1);
  const short = await seal(board, keys.sealer, { ttl: 60_000, now: NOW });
  expect((await open(short.board, keys.worker, { now: NOW + 59_000 })).value).toBe(short.value);
  expect(await refusal(open(short.board, keys.worker, { now: NOW + 61_000 }))).toBe("expired");
});

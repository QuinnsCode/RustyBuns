// The board's shape and the Worker's replies, once, for the Worker, the page, the CLI and the tests. No Bun or DOM here.
// The board is a public file anyone can edit, so it is `unknown` until `Board` reads it; the package's `open()` then
// checks what the shape can't (signatures, chain, numbers, end time).
import { arr, bool, int, nul, num, obj, oneOf, opt, str, type Of } from "@rustybuns/util/guard";
import type { Board as RelayBoard } from "@rustybuns/secret-relay";

const B64 = /^[A-Za-z0-9+/]*={0,2}$/;
const b64 = (max: number) => str(max, { re: B64 });

/** One note: sizes a little over what the hybrid lock and signatures make, so a bloated note is refused before any math. */
export const Note = obj({
  v: oneOf([1]),
  seq: int(1, Number.MAX_SAFE_INTEGER),
  prev: str(64, { min: 0, re: /^(?:[0-9a-f]{64})?$/ }),
  exp: int(0, 8.64e15),
  kem: b64(1600),
  iv: b64(16),
  box: b64(16_000),
  ed: b64(88),
  ml: b64(4500),
});
export const Board = obj({ v: oneOf([1]), notes: arr(Note, 5000) });
export type Board = Of<typeof Board>;
// The guard and the package's type are one shape: this line stops compiling if they drift apart.
export const asRelayBoard = (b: Board): RelayBoard => b;

export const KINDS = ["replay", "signature", "fork", "skipped", "expired"] as const;
export type Kind = (typeof KINDS)[number];

/** What the Worker says about itself: the note it uses, a fingerprint of the value (never the value), and the board. */
export const State = obj({
  demo: bool(),
  seq: int(0, Number.MAX_SAFE_INTEGER),
  fingerprint: str(16, { min: 0 }),
  checkedAt: num(0, 8.64e15),
  boardSeq: int(0, Number.MAX_SAFE_INTEGER),
  notes: int(0, 100_000),
  bytes: int(0, 1e9),
  refused: opt(obj({ kind: str(20), why: str(500) })),
});
export type State = Of<typeof State>;

/** One "try to break it" card's answer: what the attack was, what open() said, and whether that's the right no. */
export const BreakReply = obj({ kind: oneOf(KINDS), refused: nul(str(20)), why: str(500, { min: 0 }), caught: bool() });
export type BreakReply = Of<typeof BreakReply>;

export const RotateReply = obj({ seq: int(1, Number.MAX_SAFE_INTEGER), fingerprint: str(16) });

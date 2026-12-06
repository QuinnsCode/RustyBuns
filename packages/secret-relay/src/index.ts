// Secret relay: change a Worker's secret without a redeploy. You post locked, signed notes to a public board (any
// JSON file served over HTTPS); only your Worker can open them. Every note is post-quantum and hybrid, and both halves
// must hold: the lock is X25519 + ML-KEM-768 (X-Wing, FIPS 203) into AES-256-GCM, the signature Ed25519 + ML-DSA-65
// (FIPS 204). Each note names the one before it (`prev` = SHA-256 of it, `seq` + 1) and an end time (`exp`), so a
// copied, forged, forked, skipped or stale note is refused. The primitives are @noble's; nothing here is home-made.
import { ed25519 } from "@noble/curves/ed25519.js";
import { hkdf } from "@noble/hashes/hkdf.js";
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, randomBytes } from "@noble/hashes/utils.js";
import { ml_kem768_x25519 } from "@noble/post-quantum/hybrid.js";
import { ml_dsa65 } from "@noble/post-quantum/ml-dsa.js";

/** One locked, signed value on the board. Every field is text or a number, so the board is plain JSON. */
export type Note = {
  v: 1;
  /** 1 for the first note, then one more each time. */
  seq: number;
  /** SHA-256 (hex) of the note before; "" on the first. */
  prev: string;
  /** When the note stops being good, in ms since 1970. */
  exp: number;
  /** The hybrid KEM's ciphertext, the AES-GCM nonce and the sealed value (base64). */
  kem: string;
  iv: string;
  box: string;
  /** The Ed25519 and ML-DSA-65 signatures over all of the above (base64). */
  ed: string;
  ml: string;
};
/** The board: every note in order, oldest first. Read it with a guard before handing it here. */
export type Board = { v: 1; notes: Note[] };

/** Why a board was refused. The Worker keeps the last value it trusted. */
export type Refusal = "replay" | "signature" | "fork" | "skipped" | "expired" | "chain" | "empty" | "lock" | "board";
export class Refused extends Error {
  // A plain field, not a parameter property: Node's type stripping (vite.config, plain `node`) can't run those.
  readonly kind: Refusal;
  constructor(kind: Refusal, why: string) { super(`${kind}: ${why}`); this.kind = kind; }
}

/** What a Worker trusts after opening a board: the head note's number, hash and end time, and the value. */
export type Opened = { seq: number; hash: string; exp: number; value: string };

const TAG = "secret-relay/v1";
const CONTEXT = new TextEncoder().encode(TAG);
const enc = (s: string) => new TextEncoder().encode(s);
const b64 = (b: Uint8Array) => btoa(String.fromCharCode(...b));
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

// ---- Keys ---------------------------------------------------------------------------------------------------------
// Each key is one line of text (a Worker secret, a file), parts split by dots: `srw1.<kem secret>.<ed public>.<ml
// public>` for the Worker, `srs1.<kem public>.<ed seed>.<ml seed>` for whoever seals. Seeds stay 32 bytes; the full
// keys come back from them each time.

export type Keys = { worker: string; sealer: string };

/** A new key pair for one env (dev, staging, prod: each its own keys and its own board). */
export function keygen(): Keys {
  const lock = ml_kem768_x25519.keygen();
  const edSeed = randomBytes(32), mlSeed = randomBytes(32);
  const edPub = ed25519.getPublicKey(edSeed), mlPub = ml_dsa65.keygen(mlSeed).publicKey;
  return {
    worker: ["srw1", b64(lock.secretKey), b64(edPub), b64(mlPub)].join("."),
    sealer: ["srs1", b64(lock.publicKey), b64(edSeed), b64(mlSeed)].join("."),
  };
}

const LENGTHS = { srw1: [32, 32, 1952], srs1: [1216, 32, 32] } as const;
function parts(key: string, kind: keyof typeof LENGTHS): [Uint8Array, Uint8Array, Uint8Array] {
  const [head, a, b, c, ...rest] = key.trim().split(".");
  const want = LENGTHS[kind];
  const got = head === kind && rest.length === 0 && a && b && c ? [a, b, c].map((p) => { try { return unb64(p); } catch { return new Uint8Array(); } }) : [];
  if (got.length !== 3 || got.some((p, i) => p.length !== want[i])) throw new Error(`not a ${kind === "srw1" ? "Worker" : "sealer"} key (${kind}.…)`);
  return [got[0]!, got[1]!, got[2]!];
}

// ---- Notes --------------------------------------------------------------------------------------------------------

/** The bytes the AES-GCM tag binds (everything before the box) and the bytes both signatures cover. */
const lockedPart = (n: Pick<Note, "seq" | "prev" | "exp" | "kem">) => `${TAG}\n${n.seq}\n${n.prev}\n${n.exp}\n${n.kem}`;
const signedPart = (n: Omit<Note, "v" | "ed" | "ml">) => `${lockedPart(n)}\n${n.iv}\n${n.box}`;

/** A note's SHA-256 (hex): what the next note names as `prev`. Built from the fields, never from the JSON's order. */
export const noteHash = (n: Note) => bytesToHex(sha256(enc(`${signedPart(n)}\n${n.ed}\n${n.ml}`)));

const aesKey = (shared: Uint8Array, usage: KeyUsage) =>
  crypto.subtle.importKey("raw", hkdf(sha256, shared, undefined, enc(`${TAG} aes-256-gcm`), 32), "AES-GCM", false, [usage]);

/** A random value to rotate to: 32 bytes, base64url. */
export const freshValue = () => b64(randomBytes(32)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

export type SealOptions = {
  /** The new value; a fresh random one when left out. */
  value?: string;
  /** How long the note stays good, in ms (default 30 days). Past it the Worker refuses the note: seal again before. */
  ttl?: number;
  now?: number;
};

/** Lock `value` to the env's Worker, sign it and append it to the board. Hands back the new board and the value. */
export async function seal(board: Board, sealer: string, o: SealOptions = {}): Promise<{ board: Board; value: string; note: Note }> {
  const value = o.value ?? freshValue();
  const last = board.notes.at(-1);
  const note = await sealNote(sealer, { seq: (last?.seq ?? 0) + 1, prev: last ? noteHash(last) : "", exp: (o.now ?? Date.now()) + (o.ttl ?? 30 * 86_400_000) }, value);
  return { board: { v: 1, notes: [...board.notes, note] }, value, note };
}

/** One note with the number, parent and end time you give: `seal` without the board. For tools and tests. */
export async function sealNote(sealer: string, head: Pick<Note, "seq" | "prev" | "exp">, value: string): Promise<Note> {
  const [lockPub, edSeed, mlSeed] = parts(sealer, "srs1");
  const { cipherText, sharedSecret } = ml_kem768_x25519.encapsulate(lockPub);
  const kem = b64(cipherText);
  const iv = randomBytes(12);
  const box = new Uint8Array(await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: enc(lockedPart({ ...head, kem })) }, await aesKey(sharedSecret, "encrypt"), enc(value)));
  const unsigned = { ...head, kem, iv: b64(iv), box: b64(box) };
  const msg = enc(signedPart(unsigned));
  return {
    v: 1, ...unsigned,
    ed: b64(ed25519.sign(msg, edSeed)),
    ml: b64(ml_dsa65.sign(msg, ml_dsa65.keygen(mlSeed).secretKey, { context: CONTEXT })),
  };
}

function signedByUs(n: Note, edPub: Uint8Array, mlPub: Uint8Array): boolean {
  const msg = enc(signedPart(n));
  try {
    // Both halves, always: a break in either one alone gets nobody in.
    const ed = ed25519.verify(unb64(n.ed), msg, edPub);
    const ml = ml_dsa65.verify(unb64(n.ml), msg, mlPub, { context: CONTEXT });
    return ed && ml;
  } catch {
    return false;
  }
}

/**
 * Check the board and unlock its head. `seen` is what this Worker trusted last time: notes up to it are not checked
 * again, and a board that goes back before it (a replay) or splits from it (a fork) is refused. Throws `Refused`.
 */
export async function open(board: Board, worker: string, o: { seen?: Opened; now?: number } = {}): Promise<Opened> {
  const [lockSecret, edPub, mlPub] = parts(worker, "srw1");
  const { seen } = o, now = o.now ?? Date.now();
  if (!board.notes.length) throw new Refused("empty", "the board has no notes");
  const hashes = board.notes.map(noteHash);
  const from = seen ? hashes.indexOf(seen.hash) : -1;
  const trusted = new Set(hashes.slice(0, from + 1));
  let last: Note | undefined = from >= 0 ? board.notes[from] : undefined, lastHash = from >= 0 ? hashes[from]! : "";
  for (let i = from + 1; i < board.notes.length; i++) {
    const n = board.notes[i]!, h = hashes[i]!;
    if (!signedByUs(n, edPub, mlPub)) throw new Refused("signature", `note ${n.seq} is not signed by this env's sealer`);
    if (trusted.has(h)) throw new Refused("replay", `note ${n.seq} is on the board twice`);
    if (n.prev !== lastHash) {
      if (trusted.has(n.prev)) throw new Refused("fork", `note ${n.seq} branches off a note that already has a next one; the first one wins`);
      throw new Refused("chain", `note ${n.seq} names a note that isn't on the board`);
    }
    if (n.seq !== (last?.seq ?? 0) + 1) throw new Refused("skipped", `note ${n.seq} comes after ${last?.seq ?? 0}`);
    trusted.add(h);
    last = n;
    lastHash = h;
  }
  const head = last!, headHash = lastHash;
  if (seen && head.seq < seen.seq) throw new Refused("replay", `the board went back to note ${head.seq}; this Worker already has ${seen.seq}`);
  if (seen && head.seq === seen.seq && headHash !== seen.hash) throw new Refused("fork", `a second note ${head.seq}; the first one wins`);
  if (now > head.exp) throw new Refused("expired", `note ${head.seq} ran out ${new Date(head.exp).toISOString()}`);
  if (seen && headHash === seen.hash) return seen;
  try {
    const shared = ml_kem768_x25519.decapsulate(unb64(head.kem), lockSecret);
    const plain = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: unb64(head.iv), additionalData: enc(lockedPart(head)) }, await aesKey(shared, "decrypt"), unb64(head.box));
    return { seq: head.seq, hash: headHash, exp: head.exp, value: new TextDecoder().decode(plain) };
  } catch {
    throw new Refused("lock", `note ${head.seq} is not locked to this Worker`);
  }
}

export type RelayState = { seq: number; checkedAt: number; refused?: { kind: Refusal; why: string } };

/**
 * For a Worker: `value()` hands back the current secret. It reads the board (your `board()`, which fetches and guards
 * it) at most once every `every` ms (default 30 s) and keeps the value in memory until the board changes. A refused
 * board keeps the last good value and says why in `state()`.
 */
export function relay(o: { board: () => Promise<Board>; worker: string; every?: number; now?: () => number }) {
  const every = o.every ?? 30_000, now = o.now ?? Date.now;
  let seen: Opened | undefined, checkedAt = -Infinity, refused: RelayState["refused"], inflight: Promise<void> | undefined;
  const check = async () => {
    try {
      seen = await open(await o.board(), o.worker, { seen, now: now() });
      refused = undefined;
    } catch (e) {
      // A board that is down or the wrong shape is a refusal too: the Worker keeps serving the last good value.
      refused = e instanceof Refused ? { kind: e.kind, why: e.message } : { kind: "board", why: e instanceof Error ? e.message : String(e) };
    } finally {
      checkedAt = now();
    }
  };
  return {
    async value(): Promise<string> {
      if (now() - checkedAt >= every) await (inflight ??= check().finally(() => { inflight = undefined; }));
      if (!seen) throw new Error(refused ? `secret relay: no good note yet (${refused.why})` : "secret relay: no value yet");
      return seen.value;
    },
    /** Read the board now, not at the next interval. */
    async refresh() { checkedAt = -Infinity; await this.value().catch(() => {}); },
    state: (): RelayState => ({ seq: seen?.seq ?? 0, checkedAt, ...(refused ? { refused } : {}) }),
  };
}

// The Worker: it keeps one secret current from a public board, with no redeploy and no secrets server.
// With RELAY_WORKER_KEY and BOARD_URL set it does only that: reads the board, checks it, and uses the value.
// Without them it is the demo and plays all three parts in one place so you can watch: the sealer (normally your
// laptop running `bun run relay seal`), the board host (normally any HTTPS file) and the Worker. Its keys and board
// live in memory and start over with each isolate. Nothing on screen is ever the value, only its fingerprint.
import { keygen, noteHash, open, Refused, relay, seal, sealNote, type Opened } from "@rustybuns/secret-relay";
import { check, Bad } from "@rustybuns/util/guard";
import { parseJson } from "@rustybuns/util/http";
import { asRelayBoard, Board, KINDS, type BreakReply, type Kind, type State } from "./board.ts";

export type Env = { RELAY_WORKER_KEY?: string; BOARD_URL?: string };

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

/** What the Worker shows for a value: the first 12 hex of its SHA-256. Enough to see it change, useless to an attacker. */
export async function fingerprint(value: string): Promise<string> {
  const d = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)));
  return [...d.slice(0, 6)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** The five "try to break it" boards, each made from the live one the way an attacker (or a bad sealer) would. */
async function attack(kind: Kind, board: Board, sealer: string, now: number): Promise<Board> {
  const notes = board.notes, head = notes.at(-1)!, before = notes.at(-2);
  const next = { seq: head.seq + 1, prev: noteHash(head), exp: now + 3_600_000 };
  switch (kind) {
    // Serve yesterday's board: the Worker already has a newer note.
    case "replay": return { v: 1, notes: notes.slice(0, -1) };
    // A note with the right lock but someone else's signing keys.
    case "signature": {
      const forger = `srs1.${sealer.split(".")[1]}.${keygen().sealer.split(".").slice(2).join(".")}`;
      return { v: 1, notes: [...notes, await sealNote(forger, next, "forged")] };
    }
    // A second note on the same parent as the head: the first one wins.
    case "fork": return { v: 1, notes: [...notes, await sealNote(sealer, { seq: head.seq, prev: before ? noteHash(before) : "", exp: next.exp }, "fork")] };
    // A real signature, but numbered two ahead.
    case "skipped": return { v: 1, notes: [...notes, await sealNote(sealer, { ...next, seq: head.seq + 2 }, "skipped")] };
    // A real note whose end time has passed.
    case "expired": return { v: 1, notes: [...notes, await sealNote(sealer, { ...next, exp: now - 1000 }, "stale")] };
  }
}

/** The public demo's board starts over (new keys, new board) at this many notes, so memory and CPU stay bounded. */
export const DEMO_MAX_NOTES = 12;

export function makeApp(env: Env = {}, o: { now?: () => number; every?: number } = {}) {
  const now = o.now ?? Date.now;
  const demo = !(env.RELAY_WORKER_KEY && env.BOARD_URL);
  const EMPTY = JSON.stringify({ v: 1, notes: [] });
  let keys = demo ? keygen() : { worker: env.RELAY_WORKER_KEY!, sealer: "" };
  let boardText = EMPTY;
  const readBoard = (text: string) => asRelayBoard(Board(parseJson(text)));
  // How the Worker reads the board: a fetch of BOARD_URL, or in the demo the copy this isolate hosts.
  const fetchBoard = async () => readBoard(demo ? boardText : await (await fetch(env.BOARD_URL!)).text());
  const newRelay = () => relay({ board: fetchBoard, worker: keys.worker, every: o.every ?? 1500, now });
  let secret = newRelay();
  // One rotate at a time: two at once would both seal on the same parent, and the Worker would refuse the fork.
  let queue: Promise<unknown> = Promise.resolve();
  const rotate = () => { const r = queue.then(rotateNow); queue = r.catch(() => {}); return r; };
  const ready = demo ? (async () => { for (let i = 0; i < 2; i++) await rotate(); })() : Promise.resolve();

  async function rotateNow() {
    // A real board grows by one note per change. The demo's is rotated by anyone, so it starts over instead.
    if (readBoard(boardText).notes.length >= DEMO_MAX_NOTES) {
      keys = keygen();
      boardText = EMPTY;
      await rotateNow();
      secret = newRelay();
    }
    const sealed = await seal(readBoard(boardText), keys.sealer, { now: now(), ttl: 7 * 86_400_000 });
    boardText = JSON.stringify(sealed.board);
    return { seq: sealed.note.seq, fingerprint: await fingerprint(sealed.value) };
  }

  async function state(): Promise<State> {
    const value = await secret.value().catch(() => "");
    const s = secret.state();
    const board = demo ? check(Board, parseJson(boardText)) : null;
    return {
      demo, seq: s.seq, fingerprint: value ? await fingerprint(value) : "", checkedAt: Math.max(0, s.checkedAt),
      boardSeq: board?.notes.at(-1)?.seq ?? 0, notes: board?.notes.length ?? 0, bytes: demo ? boardText.length : 0,
      ...(s.refused ? { refused: s.refused } : {}),
    };
  }

  async function tryBreak(kind: Kind): Promise<BreakReply> {
    const board = readBoard(boardText);
    const t = now();
    // What a Worker that has read the live board trusts, then the doctored board through the same open().
    const seen: Opened = await open(board, keys.worker, { now: t });
    try {
      await open(await attack(kind, board, keys.sealer, t), keys.worker, { seen, now: t });
      return { kind, refused: null, why: "opened: the check missed it", caught: false };
    } catch (e) {
      if (!(e instanceof Refused)) throw e;
      return { kind, refused: e.kind, why: e.message, caught: e.kind === kind };
    }
  }

  return async function fetch(req: Request): Promise<Response | null> {
    const { pathname } = new URL(req.url);
    await ready;
    try {
      if (pathname === "/board.json" && req.method === "GET") return demo ? new Response(boardText, { headers: { "content-type": "application/json" } }) : json({ error: "the board lives at BOARD_URL" }, 404);
      if (pathname === "/api/state" && req.method === "GET") return json(await state());
      if (!demo && pathname.startsWith("/api/")) return json({ error: "rotate with `bun run relay seal` on your machine; this Worker only reads" }, 403);
      if (pathname === "/api/rotate" && req.method === "POST") return json(await rotate());
      const m = pathname.match(/^\/api\/break\/([a-z]+)$/);
      if (m && req.method === "POST") {
        const kind = KINDS.find((k) => k === m[1]);
        return kind ? json(await tryBreak(kind)) : json({ error: `one of ${KINDS.join(", ")}` }, 404);
      }
    } catch (e) {
      if (e instanceof Bad) return json({ error: `the board is the wrong shape: ${e.message}` }, 502);
      throw e;
    }
    return pathname.startsWith("/api/") ? json({ error: "not found" }, 404) : null;
  };
}

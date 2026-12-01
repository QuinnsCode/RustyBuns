// What every room together may put into Artifacts: so many bytes a day, and so many ever. One room is bounded, the
// number of rooms is not, and git keeps every version, so the count only goes up. The Galaxy object keeps it
// (edge/galaxy.ts) and each Room asks it before a push (edge/worker.ts); scripts/dev.ts keeps one in memory.
// Counted as sent, before git compresses it, so what is stored stays under the count. No repo is ever deleted: a
// world is kept for good, and past ALL_BYTES it is the owner who raises it. Models are the one thing taken back: R2
// frees a deleted or replaced model, so `free` gives its bytes back to the count of all (never to the day's).
import { check, int, nul, obj, str } from "@rustybuns/util/guard";
import { json, readJson } from "@rustybuns/util/http";
import type { Kv } from "./galaxy.ts";

/** At $0.50 per GB-month, ALL_BYTES in Artifacts is $4.50 a month at most (its first GB is free), and the Rooms' own
 *  copies of big worlds are inside the same count (saved.ts): about $6 a month with everything full. */
export const DAY_BYTES = 2_000_000_000, ALL_BYTES = 10_000_000_000;
/** One room's share of a day, so one room (or one bot on a loop) can't spend everyone's. */
export const ROOM_DAY_BYTES = 300_000_000;
/** Models are in R2 ($0.015 per GB-month, 10 GB free), counted apart: about $1.35 a month when full. */
export const MODELS_MAX = { day: 5_000_000_000, all: 100_000_000_000 };
/** What a push costs beyond its files (the commit, its trees, a new repo), so an empty one is not free. */
export const PUSH_BYTES = 4096;

/** Asks to put `bytes` more into Artifacts: null and they are counted, or why not, in words for whoever sent them. */
export type Spend = (bytes: number) => Promise<string | null>;
/** Gives back bytes a `Spend` counted, once what they held is gone. */
export type Free = (bytes: number) => Promise<void>;

const Count = int(0, Number.MAX_SAFE_INTEGER);
const Day = obj({ day: str(10), bytes: Count });
const Ask = obj({ bytes: Count });
const Answer = obj({ refused: nul(str(200)) });

export class Budget {
  // One at a time, so two rooms that ask at once are both counted.
  private chain: Promise<unknown> = Promise.resolve();
  constructor(private kv: Kv, private max = { day: DAY_BYTES, all: ALL_BYTES }, private now = Date.now) {}

  spend: Spend = (bytes) => {
    const run = this.chain.then(async () => {
      const got = await this.kv.get(["b:all", "b:day"]);
      const day = new Date(this.now()).toISOString().slice(0, 10);
      const had = check(Day, got.get("b:day"));
      const today = (had?.day === day ? had.bytes : 0) + bytes + PUSH_BYTES;
      const all = (check(Count, got.get("b:all")) ?? 0) + bytes + PUSH_BYTES;
      if (all > this.max.all) return "Agent World's file storage is full, for every room: nothing new can be kept";
      if (today > this.max.day) return "Agent World has stored all it may today, across every room: try again after midnight UTC";
      await this.kv.put({ "b:all": all, "b:day": { day, bytes: today } });
      return null;
    });
    this.chain = run.catch(() => undefined);
    return run;
  };

  /** Gives back what a spend of `bytes` counted, to the count of all only: a day's share stays spent. */
  free: Free = (bytes) => {
    const run = this.chain.then(async () => {
      const all = check(Count, (await this.kv.get(["b:all"])).get("b:all")) ?? 0;
      await this.kv.put({ "b:all": Math.max(0, all - bytes - PUSH_BYTES) });
    });
    this.chain = run.catch(() => undefined);
    return run;
  };

  /** The object's side of `spendAt` and `freeAt`. Only a Room may reach it: no public path leads here. */
  async http(req: Request, give = false): Promise<Response> {
    const ask = await readJson(req, Ask);
    if (!ask) return json({ error: "send { bytes }" }, 400);
    if (give) { await this.free(ask.bytes); return json({ refused: null }); }
    return json({ refused: await this.spend(ask.bytes) });
  }
}

/** `Spend` against a Budget behind `fetch`. An answer that makes no sense throws: nothing is stored uncounted. */
export const spendAt = (fetch: (req: Request) => Promise<Response>, pot: "/spend" | "/spend-models" = "/spend"): Spend => async (bytes) => {
  const res = await fetch(new Request(`https://galaxy${pot}`, { method: "POST", body: JSON.stringify({ bytes }) }));
  const answer = check(Answer, await res.json());
  if (!answer) throw new Error(`the storage budget answered ${res.status}`);
  return answer.refused;
};

/** `Free` against the models' Budget behind `fetch`. */
export const freeAt = (fetch: (req: Request) => Promise<Response>): Free => async (bytes) => {
  const res = await fetch(new Request("https://galaxy/free-models", { method: "POST", body: JSON.stringify({ bytes }) }));
  if (!check(Answer, await res.json())) throw new Error(`the storage budget answered ${res.status}`);
};

/** `spend` behind a room's own daily share, counted in the room's storage. */
export function roomSpend(kv: Kv, spend: Spend, key: "r:day" | "r:models" = "r:day", max = ROOM_DAY_BYTES, now = Date.now): Spend {
  // One at a time, so a world and a model asked together are both counted.
  let chain: Promise<unknown> = Promise.resolve();
  return (bytes) => {
    const run = chain.then(async () => {
      const day = new Date(now()).toISOString().slice(0, 10);
      const had = check(Day, (await kv.get([key])).get(key));
      const today = (had?.day === day ? had.bytes : 0) + bytes + PUSH_BYTES;
      if (today > max) return "this world has stored all it may today: try again after midnight UTC";
      const refused = await spend(bytes);
      if (!refused) await kv.put({ [key]: { day, bytes: today } });
      return refused;
    });
    chain = run.catch(() => undefined);
    return run;
  };
}

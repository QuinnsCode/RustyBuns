// Your passport: each neighbour's plot you walk onto while signed in is stamped in it. This is what goes over the wire
// and the server's side of it (galaxy.ts routes /api/galaxy/passport here, in the Worker and scripts/dev.ts alike); the
// page's side is galaxyView.ts.
// - A stamp is a plot's public id and the day you first stood on it: nothing else. A second visit keeps the first day.
// - It is a signed-in person's (`eq:<sub>`): GET reads yours, POST { id } stamps one plot, DELETE clears them all.
//   Your own plot, the common town and an empty cell are never stamped. Signed out, the page sends nothing.
import { arr, check, int, obj, type Of, str } from "@rustybuns/util/guard";
import { json, readJson } from "@rustybuns/util/http";
import { TokenBucket } from "@rustybuns/util/limits";
import type { Kv } from "./galaxy.ts";

/** The most stamps one passport keeps. Past it a new stamp is dropped, not swapped in: the oldest ones stay. */
export const STAMPS_MAX = 500;

const Day = str(10, { re: /^\d{4}-\d{2}-\d{2}$/ });
export const Stamp = obj({ id: str(32), at: Day });
export type Stamp = Of<typeof Stamp>;
const Stamps = arr(Stamp, STAMPS_MAX);
/** POST /api/galaxy/passport's body: the public id of the plot you stand on. */
export const StampBody = obj({ id: str(32, { re: /^[a-z0-9]{1,32}$/ }) });
/** Every passport door's answer: your stamps, and how many worlds there are to visit (plots, not counting yours). */
export const PassportReply = obj({ stamps: Stamps, worlds: int(0, 1_000_000_000) });
export type PassportReply = Of<typeof PassportReply>;

const key = (person: string) => `v:${person}`;

/** What the passport needs of the galaxy: whose plot an id is, and how many plots are held. */
export interface Plots {
  /** The public id of this person's plot, or null. */
  mine(person: string): Promise<string | null>;
  /** Whether a plot with this public id holds a world. */
  held(id: string): Promise<boolean>;
  /** How many plots are held, everyone's. */
  count(): Promise<number>;
}

export class Passports {
  // Each person's own: a walk across the map is a few stamps a second at most. In memory, in the one Galaxy object.
  private buckets = new Map<string, TokenBucket>();
  constructor(private kv: Kv, private plots: Plots) {}

  async read(person: string): Promise<Stamp[]> {
    return check(Stamps, (await this.kv.get([key(person)])).get(key(person))) ?? [];
  }

  private allow(person: string) {
    if (this.buckets.size > 10_000) this.buckets.clear();
    const b = this.buckets.get(person) ?? new TokenBucket(2, 20, Date.now());
    this.buckets.set(person, b);
    return b.take(Date.now());
  }

  private async reply(person: string, stamps: Stamp[]): Promise<Response> {
    const [all, mine] = await Promise.all([this.plots.count(), this.plots.mine(person)]);
    return json({ stamps, worlds: Math.max(0, all - (mine ? 1 : 0)) } satisfies PassportReply);
  }

  /** `/api/galaxy/passport` for the signed-in `person`. */
  async http(req: Request, person: string): Promise<Response> {
    if (req.method === "GET") return this.reply(person, await this.read(person));
    if (req.method === "DELETE") {
      await this.serial(() => this.kv.delete([key(person)]));
      return this.reply(person, []);
    }
    if (req.method !== "POST") return new Response(null, { status: 405, headers: { Allow: "GET, POST, DELETE" } });
    const body = await readJson(req, StampBody);
    if (!body) return json({ error: "send { id }: the public id of the plot you stand on" }, 400);
    if (body.id === (await this.plots.mine(person))) return json({ error: "Your own land doesn't go in your passport." }, 403);
    if (!(await this.plots.held(body.id))) return json({ error: "no world on that plot" }, 404);
    if (!this.allow(person)) return json({ error: "stamping too often: wait a moment" }, 429);
    return this.reply(person, await this.stamp(person, body.id));
  }

  // Stamps one at a time, so two tabs stamping at once never write over each other.
  private chain: Promise<unknown> = Promise.resolve();
  private serial<T>(f: () => Promise<T>): Promise<T> {
    const run = this.chain.then(f);
    this.chain = run.catch(() => undefined);
    return run;
  }
  private stamp(person: string, id: string): Promise<Stamp[]> {
    return this.serial(async () => {
      const stamps = await this.read(person);
      // Already stamped: its first day stands. Full: the new one is dropped (STAMPS_MAX).
      if (stamps.some((s) => s.id === id) || stamps.length >= STAMPS_MAX) return stamps;
      const next = [...stamps, { id, at: new Date().toISOString().slice(0, 10) }];
      await this.kv.put({ [key(person)]: next });
      return next;
    });
  }
}

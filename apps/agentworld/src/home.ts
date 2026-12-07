// What a room can do with no page open, kept beside its relay (relay.ts): remember when an agent was last heard from
// (so a page that opens later still says Connected), run a call against the saved world (saved.ts) so a bot can build
// on a schedule, and keep the models beside the world (files.ts). A build made here is flagged until a page takes it.
// The page's own `PUT /files` goes to files.ts too, so the two share one rate limit (`uploads`).
// No platform: the Room Durable Object and scripts/dev.ts hand it storage.
import { sha256 } from "@rustybuns/util/bytes";
import { arr, check, int, obj, oneOf, str, type Of } from "@rustybuns/util/guard";
import { TokenBucket } from "@rustybuns/util/limits";
import type { Steps } from "./connect.ts";
import { fileBucket, listModels, type Models, putModel } from "./files.ts";
import type { Kv } from "./galaxy.ts";
import { type Page, starter } from "./page.ts";
import { answer } from "./run.ts";
import { FRESH, PICTURE_DUE, prefixed, Saved } from "./saved.ts";
import { ARTISTS, BUILD_TOOLS, READ, READ_FILE, STALE_MS, type Upload } from "./tools.ts";

/** When an agent was last heard from, and which. */
export const Heard = obj({ agent: oneOf(ARTISTS), at: int(0, Number.MAX_SAFE_INTEGER) });
export type Heard = Of<typeof Heard>;

/** Said with every answer made here: nothing ran the code, so nothing can say whether it works. */
export const UNCHECKED = "no page is open: saved, but not run, so errors can't be checked";

/** The agents' open streams (stream.ts), each by when it last checked in: the newest HELD_MAX. */
const Holds = arr(obj({ id: str(64), at: int(0, Number.MAX_SAFE_INTEGER) }), 8, { drop: true });
const HELD_MAX = 2;

const HEARD = "h:heard", AFTER = "h:after", HELD = "h:held";
const hashOf = (page: Page) => sha256(JSON.stringify([page.backdrop ?? "", Object.entries(page.files).sort(([a], [b]) => (a < b ? -1 : 1))]));

export type Done = { ok: true; result: unknown } | { ok: false; error: string; status: number };

export class Home {
  // One call at a time, so two builds never start from the same world.
  private chain: Promise<unknown> = Promise.resolve();
  // A bot or a script: a burst of 20 changes, then one every two seconds.
  private bucket: TokenBucket;
  readonly uploads = fileBucket();
  /** The world before the last build made here, for one Undo. */
  private before: Saved;

  constructor(private kv: Kv, private saved: Saved, private room: string, readonly models: Models | null, private now = Date.now) {
    this.before = new Saved(prefixed(kv, "u:"));
    this.bucket = new TokenBucket(0.5, 20, now());
  }

  async heard(): Promise<Heard | null> {
    return check(Heard, (await this.kv.get([HEARD])).get(HEARD)) ?? null;
  }
  /** An agent was heard from. With no name (a ping, a call), whoever was last. */
  async hear(agent?: Heard["agent"]): Promise<Heard> {
    const heard: Heard = { agent: agent ?? (await this.heard())?.agent ?? "Your agent", at: this.now() };
    await this.kv.put({ [HEARD]: heard });
    return heard;
  }

  private async holds() {
    return (check(Holds, (await this.kv.get([HELD])).get(HELD)) ?? []).filter((h) => this.now() - h.at < STALE_MS);
  }
  /** Whether an agent holds a stream open. Kept in storage: the room sleeps while one does. */
  async holding() { return (await this.holds()).length > 0; }
  /** A stream opened, or checked in. Over HELD_MAX the oldest is dropped, so one never closed can't block a new one. */
  async hold(id: string) {
    const others = (await this.holds()).filter((h) => h.id !== id);
    await this.kv.put({ [HELD]: [...others, { id, at: this.now() }].slice(-HELD_MAX) });
  }
  /** A stream closed. True when it was the last one held. */
  async release(id: string) {
    const held = await this.holds(), left = held.filter((h) => h.id !== id);
    if (left.length === held.length) return false;
    await this.kv.put({ [HELD]: left });
    return left.length === 0;
  }

  /** The connect check's steps, each by how long ago (connect.ts). */
  async steps(): Promise<Steps> {
    const heard = await this.heard();
    const ago = (at: number | null | undefined) => (at ? Math.max(0, this.now() - at) : null);
    return { heard: ago(heard?.at), held: await this.holding() };
  }

  /** The agent's stream closed: keep who it was, drop when, so a page that opens later doesn't say it is here. */
  async gone() {
    const heard = await this.heard();
    if (heard) await this.kv.put({ [HEARD]: { ...heard, at: 0 } satisfies Heard });
  }

  /** A world built here that no page has taken yet, handed to the page being greeted: read after the calls already
   *  under way, so it has them, and marked taken in the same step. Left marked until the page saved (#7144), a page
   *  whose socket opened again within that second (a reload, a dropped socket) was handed it a second time, over the
   *  writes the agent had made on the page since: all of them lost. A build made after this marks it again. */
  waiting(): Promise<Page | null> {
    const run = this.chain.then(async () => {
      if ((await this.kv.get([FRESH])).get(FRESH) !== true) return null;
      const page = await this.saved.read();
      await this.kv.delete([FRESH]);
      return page;
    });
    this.chain = run.catch(() => undefined);
    return run;
  }

  /** A call with no page open: the same check and change the page makes, on the saved world. */
  alone(name: string, args: unknown): Promise<Done> {
    const run = this.chain.then(() => this.run(name, args));
    this.chain = run.catch(() => undefined);
    return run;
  }

  private async run(name: string, args: unknown): Promise<Done> {
    const reads = name === READ.name || name === READ_FILE.name;
    if (!reads && name !== "page_status" && !this.bucket.take(this.now())) return { ok: false, status: 429, error: "too many builds with no page open: wait a few seconds" };
    const page = (await this.saved.read()) ?? starter;
    // Only a build made here can be taken back here: a page's own changes since are its own to undo.
    const mine = (await this.kv.get([AFTER])).get(AFTER) === (await hashOf(page));
    const previous = mine ? await this.before.read() : null;
    let a: ReturnType<typeof answer>;
    try { a = answer({ page, past: previous ? [previous] : [] }, name, args, [UNCHECKED]); }
    catch (e) { return { ok: false, status: 422, error: e instanceof Error ? e.message : String(e) }; }
    if (!a.ok) return { ok: false, status: 422, error: a.error ?? "refused" };
    const next = a.model.page;
    if (next !== page) {
      const refused = await this.saved.write(next, this.room);
      if (refused) return { ok: false, status: 507, error: refused };
      await this.before.write(page);
      await this.kv.put({ [FRESH]: true, [PICTURE_DUE]: true, [AFTER]: await hashOf(next) });
    }
    const result = typeof a.result === "object" && a.result !== null ? a.result : {};
    // A world_build or world_edit that couldn't be done says why in its errors: nothing was saved to note.
    const failed = next === page && BUILD_TOOLS.some((t) => t.name === name) && "ok" in result && result.ok === false;
    return { ok: true, result: reads || failed ? result : { ...result, note: name === "page_status" ? "no page is open: nobody sees this" : UNCHECKED } };
  }

  /** `world_files`: the models beside the world. */
  async files(): Promise<Done> {
    if (!this.models) return { ok: false, status: 501, error: "this server keeps no files" };
    return { ok: true, result: { files: await listModels(this.models, this.room) } };
  }

  /** `world_upload`: the same keeping as `PUT /files/<name>`; `data` "" takes the file away. */
  async upload({ name, data }: Upload): Promise<Done> {
    let bytes: Uint8Array<ArrayBuffer> | null;
    try { bytes = data === "" ? null : Uint8Array.from(atob(data), (c) => c.charCodeAt(0)); }
    catch { return { ok: false, status: 400, error: "data: the .glb file's bytes in base64" }; }
    const done = await putModel(this.models, this.uploads, this.room, name, bytes);
    return done.status === 200 ? { ok: true, result: done.body } : { ok: false, status: done.status, error: String(done.body.error) };
  }
}

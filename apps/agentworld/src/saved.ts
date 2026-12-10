// A room's world, kept on the server so someone walking the galaxy onto its plot can run it: the page sends its files
// after each change that lands (`PUT /api/r/<room>/world`) and anyone may read them back (`GET`, 404 when none). The
// body is checked with the same Page Schema and limits as an agent's write. One storage key per file, so no value is
// bigger than a file (1,000,000 characters). No platform here: the Room Durable Object and scripts/dev.ts hand it storage.
// A world that grows past FREE_BYTES takes its growth from the budget before it is stored at all.
// `POST /api/r/<room>/made` saves the same way and marks the world made (an AI wrote it and it loaded clean, lock.ts),
// for good; `GET` there says whether it is. Agent Galaxy hands a plot only to a world that is made.
// With Artifacts (keep.ts), each change is also kept in the room's repo, and a `GET` reads it from there. A push waits
// a few seconds, so an agent writing several files in a row makes one; until it lands, storage is the newer copy. A push
// the app's budget refuses (budget.ts) never lands: the world stays in storage, and the next change asks again.
import { arr, bool, check, int, obj, opt, str, type Of } from "@rustybuns/util/guard";
import { json } from "@rustybuns/util/http";
import { TokenBucket } from "@rustybuns/util/limits";
import { Option, Schema } from "effect";
import type { Spend } from "./budget.ts";
import { keepWorld, keptBefore, keptWorld, type Repos } from "./keep.ts";
import { FILES_MAX, Page, WORLD_MAX } from "./page.ts";
import type { Kv } from "./galaxy.ts";
import { fromPage } from "./relay.ts";

const INDEX = "w:index", MADE = "w:made";
/** How many writes there have been, how many of them the repo has, and the room's name (a timer has no request). */
const REV = "w:rev", KEPT = "w:kept", NAME = "w:room";
/** How long a change waits before it is pushed: the changes in between go in the same commit. */
export const KEEP_AFTER_MS = 10_000;
/** Where a room's world is kept for good: Artifacts, the budget for what goes in it, and a timer that calls `keep()` once, KEEP_AFTER_MS on. */
export interface Keeper { repos: Repos; spend: Spend; later(): unknown }
/** GET /api/r/<room>/made: whether this room's world is made. */
export const Made = obj({ made: bool() });
export type Made = Of<typeof Made>;
/** A world this small is stored without asking the budget (it was the cap once): a push of it is still counted. */
export const FREE_BYTES = 400_000;
/** A build made with no page open (home.ts), which no page has taken yet: the greeting that hands it to a page takes it, and so does a page's save. */
export const FRESH = "h:fresh";
/** A build made with no page open since the room's latest picture: a view link's page may take the next one (share.ts). */
export const PICTURE_DUE = "p:due";
/** How much changed since the last push, which is what a push adds to the repo. */
const DIRTY = "w:dirty";
const fileKey = (path: string) => `w:f:${path}`;
const Count = int(0, Number.MAX_SAFE_INTEGER);
const Index = obj({ paths: arr(str(120), FILES_MAX), backdrop: opt(str(40)), bytes: opt(Count) });
const bytesOf = (text: string) => new TextEncoder().encode(text).length;
/** Durable Object storage takes 128 keys a call. */
const batches = <T>(all: readonly T[]) => Array.from({ length: Math.ceil(all.length / 128) }, (_, i) => all.slice(i * 128, i * 128 + 128));
const getAll = async (kv: Kv, keys: string[]) => new Map((await Promise.all(batches(keys).map((b) => kv.get(b)))).flatMap((m) => [...m]));
/** `kv` with every key under `prefix`: a second world kept beside the first. */
export const prefixed = (kv: Kv, prefix: string): Kv => ({
  get: async (keys) => new Map([...(await kv.get(keys.map((k) => prefix + k)))].map(([k, v]) => [k.slice(prefix.length), v])),
  put: (entries) => kv.put(Object.fromEntries(Object.entries(entries).map(([k, v]) => [prefix + k, v]))),
  delete: (keys) => kv.delete(keys.map((k) => prefix + k)),
});
const decodePage = Schema.decodeUnknownOption(Schema.fromJsonString(Page));
/** A world's JSON: its text, escaped (a quote or a newline is two characters), and the keys around it. */
const BODY_MAX = WORLD_MAX * 2 + 64_000;
const TOO_BIG = `a world is ${FILES_MAX} files and ${WORLD_MAX.toLocaleString("en")} characters at most`;

export class Saved {
  // A page sends after each change, a second or so apart: room for an agent writing several files in a row.
  private bucket = new TokenBucket(0.5, 10, Date.now());
  constructor(private kv: Kv, private keeper: Keeper | null = null) {}

  /** The world as last sent, or null when none was: from the room's repo once it has every change. */
  async read(): Promise<Page | null> {
    if (this.keeper) {
      const s = await this.kv.get([REV, KEPT, NAME]), room = s.get(NAME);
      if (typeof room === "string" && s.get(REV) === s.get(KEPT)) {
        const page = await keptWorld(this.keeper.repos, room).catch((e: unknown) => { console.warn(`agentworld: reading ${room}'s repo: ${e}`); return null; });
        // Checked like a write: someone with a repo's token could have pushed anything.
        const ok = page && Option.getOrNull(Schema.decodeUnknownOption(Page)(page));
        if (ok) return ok;
      }
    }
    return this.stored();
  }

  /** The world before this one, read back from the room's repo (every version is there), with the commit it came
   *  from; from `from` back when given (the commit an Undo already went back to). Null with no repo, or none older. */
  async older(room: string, from: string | null): Promise<{ page: Page; commit: string } | null> {
    if (!this.keeper) return null;
    const s = await this.kv.get([REV, KEPT]);
    const kept = await keptBefore(this.keeper.repos, room, from, from === null && s.get(REV) !== s.get(KEPT))
      .catch((e: unknown) => { console.warn(`agentworld: reading ${room}'s history: ${e}`); return null; });
    // Checked like a write: someone with a repo's token could have pushed anything.
    const page = kept && Option.getOrNull(Schema.decodeUnknownOption(Page)(kept.page));
    return kept && page ? { page, commit: kept.commit } : null;
  }

  private async stored(): Promise<Page | null> {
    const index = check(Index, (await this.kv.get([INDEX])).get(INDEX));
    if (!index) return null;
    const got = await getAll(this.kv, index.paths.map(fileKey));
    const files: Record<string, string> = {};
    for (const p of index.paths) { const t = got.get(fileKey(p)); if (typeof t === "string") files[p] = t; }
    return { files, ...(index.backdrop ? { backdrop: index.backdrop } : {}) };
  }

  /** Push what storage holds to the room's repo. A throw leaves it unpushed, to be tried again. */
  async keep() {
    if (!this.keeper) return;
    const s = await this.kv.get([REV, KEPT, NAME, DIRTY]), rev = s.get(REV), room = s.get(NAME);
    if (typeof room !== "string" || rev === s.get(KEPT)) return;
    const page = await this.stored();
    const dirty = check(Count, s.get(DIRTY)) ?? 0;
    if (page) {
      const refused = await this.keeper.spend(dirty);
      if (refused) return console.warn(`agentworld: ${room} not pushed: ${refused}`);
      await keepWorld(this.keeper.repos, room, page);
    }
    // The counts read before the push: a change that came during it is still unpushed.
    const since = (check(Count, (await this.kv.get([DIRTY])).get(DIRTY)) ?? 0) - dirty;
    await this.kv.put({ [KEPT]: rev, [DIRTY]: Math.max(0, since) });
  }

  /** Keep this world: the files it no longer has go. Null once kept, or why the budget wouldn't take it. */
  async write(page: Page, room?: string): Promise<string | null> {
    const old = check(Index, (await this.kv.get([INDEX])).get(INDEX));
    const paths = Object.keys(page.files);
    const had = await getAll(this.kv, (old?.paths ?? []).map(fileKey));
    const changed = paths.filter((p) => had.get(fileKey(p)) !== page.files[p]);
    const bytes = paths.reduce((n, p) => n + bytesOf(page.files[p]!), 0);
    const grew = bytes - Math.max(FREE_BYTES, old?.bytes ?? 0);
    if (this.keeper && grew > 0) {
      const refused = await this.keeper.spend(grew);
      if (refused) return refused;
    }
    const gone = (old?.paths ?? []).filter((p) => !(p in page.files)).map(fileKey);
    for (const b of batches(gone)) await this.kv.delete(b);
    for (const b of batches(changed)) await this.kv.put(Object.fromEntries(b.map((p) => [fileKey(p), page.files[p]!])));
    await this.kv.put({ [INDEX]: { paths, bytes, ...(page.backdrop ? { backdrop: page.backdrop } : {}) } });
    if (!this.keeper || !room) return null;
    const s = await this.kv.get([REV, DIRTY]), rev = s.get(REV);
    const added = changed.reduce((n, p) => n + bytesOf(page.files[p]!), 0);
    await this.kv.put({ [REV]: typeof rev === "number" ? rev + 1 : 1, [NAME]: room, [DIRTY]: (check(Count, s.get(DIRTY)) ?? 0) + added });
    await this.keeper.later();
    return null;
  }

  /** `/api/r/<room>/world` (PUT saves), or with `made` `/api/r/<room>/made` (POST saves and marks it made). */
  async http(req: Request, made = false): Promise<Response> {
    if (req.method === "GET" && made) return json({ made: (await this.kv.get([MADE])).get(MADE) === true } satisfies Made);
    if (req.method === "GET") {
      const page = await this.read();
      return page ? json(page satisfies Page) : json({ error: "this room hasn't saved its world" }, 404);
    }
    const write = made ? "POST" : "PUT";
    if (req.method !== write) return new Response(null, { status: 405, headers: { Allow: `GET, ${write}` } });
    if (!fromPage(req)) return json({ error: "only this site's page may save the room's world" }, 403);
    if (!this.bucket.take(Date.now())) return json({ error: "saving too often: wait a second" }, 429);
    if (Number(req.headers.get("content-length") ?? 0) > BODY_MAX) return json({ error: TOO_BIG }, 413);
    const text = await req.text();
    if (text.length > BODY_MAX) return json({ error: TOO_BIG }, 413);
    const page = Option.getOrNull(decodePage(text));
    if (!page) return json({ error: "send the world as { files: { path: text } }, each path like world.js" }, 400);
    const files = Object.values(page.files);
    if (files.length > FILES_MAX || files.reduce((n, t) => n + t.length, 0) > WORLD_MAX) return json({ error: TOO_BIG }, 413);
    const refused = await this.write(page, new URL(req.url).pathname.split("/")[3]);
    if (refused) return json({ error: refused }, 507);
    // The page has the world now: nothing built without it is waiting.
    await this.kv.delete([FRESH]);
    if (made) await this.kv.put({ [MADE]: true });
    return json({ ok: true, files: files.length });
  }
}

// The Library's second list (LIBRARY.md): a studio's own game, kept in D1 as a listing, beside APPS, which stays ours and in code.
// A listing has the fields of a row in APPS plus its studio and a state:
//
//   draft --send--> in review --list--> listed --pull--> pulled
//                       \--refuse--> refused (with the reviewer's note; fix and send again)
//
// `appOf(conf, id)` is the one answer to "which app is this": APPS, or a listing that is a draft, in review or listed. A draft or a
// game in review answers only for its own studio's members and the friends they invited (`mayUse`, `letIn`): the maker signs in
// from their real site before anyone else can. A refused or pulled game answers nobody, so its sign-ins and tokens stop at the door. `appsOf` is what shows: APPS and the
// listed games. Listings are read once a minute per isolate (per database, so tests' databases never mix), and dropped at once
// by a change in the same isolate (`forget`).
//
// A studio's game starts experimental with `play` only: `member`, a native scheme and `featured` come only from APPS, in a PR.
import { arr, check, obj, oneOf, opt, str, type Of } from "@rustybuns/util/guard";
import { APPS, GENRES, genreOf, HOME, type QApp } from "./apps.ts";
import { checksOf, check as machineCheck, type Checks } from "./checks.ts";
import type { Env } from "./env.ts";
import { roleIn } from "./studios.ts";
import { closeSockets, gamePulled } from "./members.ts";

export const STATES = ["draft", "in review", "listed", "refused", "pulled"] as const;
export type State = (typeof STATES)[number];
/** How long a pulled game's saves are kept before they are erased. */
export const PULLED_KEEP_MS = 30 * 86_400_000;
/** How long an isolate keeps the listings it read. */
export const FRESH_MS = 60_000;

/** A studio's game as the rest of eqosys sees it: a QApp that says whose it is and where its review stands. */
export interface Listing extends QApp { studio: { id: string; name: string }; state: State; note: string; at: number;
  /** The public codeSplitter repo it plays from before it is deployed, "owner/name" (/play/<id>, play.tsx). */ play?: string }

/** Names a token's `aud` already means something by (eqosys's page, the service calls), and games of ours that aren't in APPS
 * yet: a studio's game under one would be handed tokens meant for them. */
const RESERVED = new Set([HOME, "erase", "qlave", "qlave-admin", "load-in", "fleet-commander"]);

const HTTPS = str(200, { re: /^https:\/\/[^\s/?#]+$/ });
const RETURN = str(500, { re: /^https:\/\/[^\s#]+$/ });
/** What a studio fills in. The id is the game's own slug, unique across the Library (APPS too); first come, first kept. A draft may
 * have no origins yet (Studio's New game saves one before the game is made; its first deploy fills them in), but `send` needs one. */
export const Draft = obj({
  studio: str(64),
  id: str(40, { min: 3, re: /^[a-z0-9]+(-[a-z0-9]+)*$/ }),
  name: str(40, { min: 1 }),
  kind: opt(oneOf(["game", "suite"])),
  genre: oneOf(GENRES),
  origins: arr(HTTPS, 4),
  returns: opt(arr(RETURN, 8, { min: 1 })),
  erase: opt(RETURN),
  blurb: opt(str(120, { min: 0 })),
});
export type Draft = Of<typeof Draft>;

type Row = { id: string; studio_id: string; studio: string; name: string; kind: "game" | "suite"; genre: string; origins: string; returns: string | null; erase: string | null; blurb: string; state: string; note: string; at: number; erased: number; checks: string | null; play: string | null };
const urls = (s: string | null) => { if (!s) return undefined; try { return check(arr(str(500), 8, { drop: true }), JSON.parse(s)) ?? undefined; } catch { return undefined; } };

const listingOf = (r: Row): Listing => ({
  id: r.id, name: r.name, kind: r.kind, genre: genreOf(r.genre) ?? "Games",
  origins: urls(r.origins) ?? [], ...(r.returns ? { returns: urls(r.returns) ?? [] } : {}), ...(r.erase ? { erase: r.erase } : {}),
  starts: ["play"], maturity: "experimental", ...(r.blurb ? { blurb: r.blurb } : {}),
  studio: { id: r.studio_id, name: r.studio }, state: check(oneOf(STATES), r.state) ?? "draft", note: r.note, at: r.at, ...(r.play ? { play: r.play } : {}),
});

const SELECT = `SELECT l.*, COALESCE(s.name, '') AS studio FROM listings l LEFT JOIN studios s ON s.id = l.studio_id`;
const kept = new WeakMap<object, { at: number; rows: Listing[] }>();

/** Drop this isolate's copy, after a change, so the next ask reads D1. */
export const forget = (conf: Env) => { kept.delete(conf.DB); };

/** Every listing that answers someone (draft, in review, listed), read at most once a minute. A pulled game's saves past their
 * 30 days are erased on the way. A database without the table yet (or a read that fails) is no listings: ours keep working. */
async function live(conf: Env, now = Date.now()): Promise<Listing[]> {
  const had = kept.get(conf.DB);
  if (had && now - had.at < FRESH_MS) return had.rows;
  try {
    const { results } = await conf.DB.prepare(`${SELECT} WHERE l.state IN ('draft', 'in review', 'listed') OR (l.state = 'pulled' AND l.erased = 0 AND l.at < ?)`)
      .bind(now - PULLED_KEEP_MS).all<Row>();
    const done = results.filter((r) => r.state === "pulled").map((r) => r.id);
    if (done.length) await conf.DB.batch(done.flatMap((id) => [conf.DB.prepare("DELETE FROM saves WHERE app = ?").bind(id), conf.DB.prepare("UPDATE listings SET erased = 1 WHERE id = ?").bind(id)]));
    const rows = results.filter((r) => r.state !== "pulled" && !RESERVED.has(r.id)).map(listingOf);
    kept.set(conf.DB, { at: now, rows });
    return rows;
  } catch (e) {
    console.error("eqosys listings: couldn't read them", e);
    return [];
  }
}

/** What the Library shows: APPS, then each listed game. */
export async function appsOf(conf: Env): Promise<QApp[]> {
  return [...APPS, ...(await live(conf)).filter((l) => l.state === "listed")];
}

/** The app with this id: one of ours, or a studio's game that is a draft, in review or listed. Whether a person may use a draft is `mayUse`. */
export async function appOf(conf: Env, id: unknown): Promise<QApp | Listing | undefined> {
  if (typeof id !== "string") return undefined;
  return APPS.find((a) => a.id === id) ?? (await live(conf)).find((l) => l.id === id);
}

export const isListing = (app: QApp): app is Listing => "studio" in app && "state" in app;

/** Whether `userId` may sign in to `app` or use its token: anyone for ours and a listed game; a draft or one in review, only its studio's members and the friends they invited. */
export async function mayUse(conf: Env, app: QApp, userId: string) {
  return !isListing(app) || app.state === "listed" || await mayPlay(conf, app, userId);
}

/** Whether `userId` may open a studio's game at /play/<id>, where it runs from its maker's newest lines: its studio and the friends
 * they invited, whatever its state. A listed game's players get the reviewed one, at its own site. */
export async function mayPlay(conf: Env, app: Listing, userId: string) {
  return !!(await roleIn(conf, app.studio.id, userId)) || !!(await conf.DB.prepare("SELECT 1 FROM listing_guests WHERE app = ? AND user_id = ? AND removed IS NULL").bind(app.id, userId).first());
}

/** The most friends one game's studio lets in before it is reviewed. */
export const GUESTS_MAX = 20;
/** Let a friend into a draft, until its studio removes them: they opened a link, made at `link.at`, to a party that `link.host`, one of its studio, holds.
 * False when the host isn't, the game has its `GUESTS_MAX`, or the studio removed them after that link was made. */
export async function letIn(conf: Env, app: Listing, link: { host: string; at: number }, userId: string, now = Date.now()): Promise<boolean> {
  if (!(await roleIn(conf, app.studio.id, link.host))) return false;
  await conf.DB.prepare(`INSERT INTO listing_guests (app, user_id, at) SELECT ?1, ?2, ?3 WHERE (SELECT COUNT(*) FROM listing_guests WHERE app = ?1 AND removed IS NULL) < ?4
    ON CONFLICT (app, user_id) DO UPDATE SET at = excluded.at, removed = NULL WHERE listing_guests.removed < ?5`).bind(app.id, userId, now, GUESTS_MAX, link.at).run();
  return mayPlay(conf, app, userId);
}

/** A friend let into a studio's game, as its owners and admins see them: no email, they joined a party and not the studio. */
export interface Guest { id: string; name: string; at: number }
/** The friends who are in a studio's game now, first in first. */
export async function guestsOf(conf: Env, app: string): Promise<Guest[]> {
  const { results } = await conf.DB.prepare(`SELECT u.id, u.name, g.at FROM listing_guests g JOIN "user" u ON u.id = g.user_id WHERE g.app = ? AND g.removed IS NULL ORDER BY g.at, u.id`).bind(app).all<Guest>();
  return results;
}

/** Take back a friend let into a studio's game (its owner or admin): /play/<id> answers them as a stranger, and what they have open in it closes. */
export async function removeGuest(conf: Env, who: string, id: string, guest: string, now = Date.now()): Promise<Done> {
  const l = await listing(conf, id);
  if (!l || !(await owns(conf, l.studio.id, who))) return no(404, `no game "${id}" in a studio you run`);
  if (!(await conf.DB.prepare("UPDATE listing_guests SET removed = ? WHERE app = ? AND user_id = ? RETURNING user_id").bind(now, id, guest).first())) return no(404, `nobody with that id was let in to "${id}"`);
  await closeSockets(conf, guest, id);
  return { ok: true, listing: l };
}

/** Where a studio's game plays from before it is deployed: codeSplitter says, as its maker (eq_listing_play). */
export async function setPlay(conf: Env, who: string, id: string, repo: string): Promise<Done> {
  const l = await listing(conf, id);
  if (!l || !(await owns(conf, l.studio.id, who))) return no(404, `no game "${id}" in a studio you run`);
  if (l.state === "pulled") return no(409, `"${id}" is pulled`);
  if (l.play !== repo) { await conf.DB.prepare("UPDATE listings SET play = ? WHERE id = ?").bind(repo, id).run(); forget(conf); }
  return { ok: true, listing: { ...l, play: repo } };
}

/** Every origin a page may call eqosys from: ours, and each live listing's (a draft's too, so its maker can test from the real site). */
export async function originsOf(conf: Env): Promise<Set<string>> {
  return new Set([...APPS, ...(await live(conf))].flatMap((a) => a.origins));
}

/** One listing in any state, read fresh. */
export async function listing(conf: Env, id: string): Promise<Listing | null> {
  const r = await conf.DB.prepare(`${SELECT} WHERE l.id = ?`).bind(id).first<Row>();
  return r ? listingOf(r) : null;
}

/** The super admin's review queue: every game in review, oldest first, each with the machine checks it got when it was sent (checks.ts). */
export async function queue(conf: Env): Promise<(Listing & { checks?: Checks })[]> {
  const { results } = await conf.DB.prepare(`${SELECT} WHERE l.state = 'in review' ORDER BY l.at`).all<Row>();
  return results.map((r) => { const c = checksOf(r.checks); return { ...listingOf(r), ...(c ? { checks: c } : {}) }; });
}

/** Runs the machine checks on a game in review and keeps them on it: on the way in (`send`), and when the reviewer asks again. */
export async function recheck(conf: Env, id: string, now = Date.now()): Promise<Checks | null> {
  const l = await listing(conf, id);
  if (!l || l.state !== "in review") return null;
  const c = await machineCheck(conf, l, now);
  await conf.DB.prepare("UPDATE listings SET checks = ? WHERE id = ?").bind(JSON.stringify(c), id).run();
  return c;
}

/** Listings in these states, oldest change first (the review queue), or a studio's own in every state. */
export async function listings(conf: Env, by: { states?: State[]; studio?: string }): Promise<Listing[]> {
  const where: string[] = [], binds: string[] = [];
  if (by.states?.length) { where.push(`l.state IN (${by.states.map(() => "?").join(", ")})`); binds.push(...by.states); }
  if (by.studio) { where.push("l.studio_id = ?"); binds.push(by.studio); }
  const { results } = await conf.DB.prepare(`${SELECT}${where.length ? ` WHERE ${where.join(" AND ")}` : ""} ORDER BY l.at`).bind(...binds).all<Row>();
  return results.map(listingOf);
}

export type Done = { ok: true; listing: Listing } | { ok: false; status: number; error: string };
const no = (status: number, error: string): Done => ({ ok: false, status, error });
const owns = async (conf: Env, studio: string, who: string) => { const r = await roleIn(conf, studio, who); return r === "owner" || r === "admin"; };
const same = (a: string[] | undefined, b: string[] | undefined) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/**
 * Save a studio's game (its owner or admin): new as a draft, or a change. Changing the origins, returns or erase URL of a game in
 * review or listed sends it back to a draft, since those are where codes and accounts go; the name, genre and card text change freely.
 */
export async function save(conf: Env, who: string, d: Draft, now = Date.now()): Promise<Done> {
  if (!(await owns(conf, d.studio, who))) return no(403, "only a studio's owner or admin saves its games");
  if (RESERVED.has(d.id) || APPS.some((a) => a.id === d.id)) return no(409, `"${d.id}" is taken`);
  const was = await listing(conf, d.id);
  if (was && was.studio.id !== d.studio) return no(409, `"${d.id}" is taken`);
  if (!was && await conf.DB.prepare("SELECT 1 FROM studio_apps WHERE app = ?").bind(d.id).first()) return no(409, `"${d.id}" is taken`);
  if (was?.state === "pulled") return no(409, `"${d.id}" was pulled: pick another id`);
  const moved = was && (!same(was.origins, d.origins) || !same(was.returns, d.returns) || (was.erase ?? null) !== (d.erase ?? null));
  const state: State = !was || moved || was.state === "refused" ? "draft" : was.state;
  const kind = d.kind ?? "game", returns = d.returns ? JSON.stringify(d.returns) : null;
  // The write lands only on the row as it was just read: a pull, a verdict or another studio's save in between wins.
  const put = await conf.DB.prepare(`INSERT INTO listings (id, studio_id, name, kind, genre, origins, returns, erase, blurb, state, note, made_at, at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, '', ?11, ?11)
      ON CONFLICT (id) DO UPDATE SET name = ?3, kind = ?4, genre = ?5, origins = ?6, returns = ?7, erase = ?8, blurb = ?9, state = ?10, at = ?11
        WHERE listings.studio_id = ?2 AND listings.at = ?12 RETURNING id`)
    .bind(d.id, d.studio, d.name.trim(), kind, d.genre, JSON.stringify(d.origins), returns, d.erase ?? null, d.blurb ?? "", state, now, was?.at ?? -1).first<string>("id");
  if (!put) return no(409, `"${d.id}" changed while you were saving it: look again`);
  await conf.DB.prepare("INSERT INTO studio_apps (app, studio_id, at) VALUES (?, ?, ?) ON CONFLICT DO NOTHING").bind(d.id, d.studio, now).run();
  forget(conf);
  return { ok: true, listing: (await listing(conf, d.id))! };
}

/**
 * A studio's game went out for real (codeSplitter, for its maker: `eq_listing_ship`): a listing with no origins yet takes the address
 * it went to, through `save` (so only its studio's owner or admin, and a game in review goes back to a draft as any origin change does).
 * One that has origins keeps them: those change on the Studio tab. `repo` is the codeSplitter repo it came from, kept on its shelf row.
 */
export async function ship(conf: Env, who: string, id: string, origin: string, repo?: string, now = Date.now()): Promise<Done> {
  const l = await listing(conf, id);
  if (!l || !(await owns(conf, l.studio.id, who))) return no(404, `no game "${id}" in a studio you run`);
  if (l.state === "pulled") return no(409, `"${id}" is pulled`);
  if (repo) await conf.DB.prepare("UPDATE studio_apps SET repo = ? WHERE app = ? AND studio_id = ?").bind(repo, id, l.studio.id).run();
  if (l.origins.length) return { ok: true, listing: l };
  return save(conf, who, { studio: l.studio.id, id: l.id, name: l.name, kind: l.kind === "suite" ? "suite" : "game", genre: l.genre, origins: [origin],
    ...(l.returns ? { returns: l.returns } : {}), ...(l.erase ? { erase: l.erase } : {}), ...(l.blurb ? { blurb: l.blurb } : {}) }, now);
}

async function move(conf: Env, id: string, to: State, note: string | null, now: number): Promise<Done> {
  await conf.DB.prepare(`UPDATE listings SET state = ?, note = COALESCE(?, note), at = ? WHERE id = ?`).bind(to, note, now, id).run();
  forget(conf);
  return { ok: true, listing: (await listing(conf, id))! };
}

/** A draft (or a refused game, fixed) goes to the review queue: its studio's owner or admin sends it. The machine checks run on the way in. */
export async function send(conf: Env, who: string, id: string, now = Date.now()): Promise<Done> {
  const l = await listing(conf, id);
  if (!l || !(await owns(conf, l.studio.id, who))) return no(404, `no game "${id}" in a studio you run`);
  if (l.state !== "draft" && l.state !== "refused") return no(409, `"${id}" is ${l.state}: only a draft or a refused game is sent`);
  if (!l.origins.length) return no(409, `"${id}" has no site yet: deploy it, or add its address, before sending it`);
  const done = await move(conf, id, "in review", "", now);
  await recheck(conf, id, now);
  return done;
}

/** The super admin's verdict on a game in review: listed, or refused with a note the studio reads. `seen` is the `at` they read:
 * listing takes it, so origins changed and sent again after the read aren't listed unread. */
export async function review(conf: Env, id: string, verdict: "list" | "refuse", note: string, seen?: number, now = Date.now()): Promise<Done> {
  const l = await listing(conf, id);
  if (!l) return no(404, `no game "${id}"`);
  if (l.state !== "in review") return no(409, `"${id}" is ${l.state}, not in review`);
  if (verdict === "refuse" && !note.trim()) return no(400, "a refusal says why, in `note`");
  if (verdict === "list" && seen !== l.at) return no(409, `read the queue again and list \`${id}\` with its \`at\`: it may have changed`);
  return move(conf, id, verdict === "list" ? "listed" : "refused", verdict === "refuse" ? note.trim() : "", now);
}

/** Take a game down: the super admin, or its own studio's owner or admin. Its tile goes, its sign-ins and tokens stop and the sockets they opened close; its saves go in 30 days. */
export async function pull(conf: Env, who: string, admin: boolean, id: string, now = Date.now()): Promise<Done> {
  const l = await listing(conf, id);
  if (!l || (!admin && !(await owns(conf, l.studio.id, who)))) return no(404, `no game "${id}" in a studio you run`);
  if (l.state === "pulled") return no(409, `"${id}" is pulled already`);
  const r = await move(conf, id, "pulled", null, now);
  if (r.ok) await gamePulled(conf, id);
  return r;
}

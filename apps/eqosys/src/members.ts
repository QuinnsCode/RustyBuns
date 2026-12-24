// The user base across apps: where each person came from, which apps they use, what they may do there,
// and the one-minute codes that hand a signed-in person to an app.
import { HOME, ourApp, type QApp } from "./apps.ts";
import { appOf, appsOf } from "./listings.ts";
import { sign, STUDIOS_MAX, type Handoff, type StudioRole } from "@rustybuns/util/token";
import { hubErase, hubOuts, OUT_BATCH } from "./qollab/hub.ts";
import { partyOf } from "./qollab/party.ts";
import { send } from "./qollab/qlave.ts";
import { leaveLists } from "./qollab/rsvp.ts";
import { SPACES_EVER, spaceOf, spacesOfAny } from "./qollab/space.ts";
import { vaultFor } from "./vault.ts";
import { SOLE_OWNED, studioErase } from "./studios.ts";
import { oauthToken } from "./auth.ts";
import type { Region } from "@rustybuns/util/privacy";
import { b64url, digest, sha256, type Env } from "./env.ts";

/** What an app learns about a person at handoff: what its token says (@rustybuns/util/token). */
export type { Handoff };

export interface Member { id: string; email: string; name: string; source: string; created_at: number; apps: { app: string; last_at: number; access: string[] }[] }

const CODE_MS = 60_000;

/** Note that `userId` came in through `app` (or here, with none): the first time sets their source, the region their vault goes in
 * (privacy.ts: from where Cloudflare saw them, never from anything they sent) and grants the app's starts. */
export async function link(conf: Env, userId: string, app: QApp | null, region: Region = null, now = Date.now()) {
  const db = conf.DB;
  const steps = [
    db.prepare("INSERT OR IGNORE INTO members (user_id, source, created_at, region) VALUES (?, ?, ?, ?)").bind(userId, app?.id ?? HOME, now, region),
    // Sessions are kept until they run out, not after (privacy.ts); Better Auth writes their times as ISO text, which sorts.
    db.prepare(`DELETE FROM "session" WHERE "expiresAt" < ?`).bind(new Date(now).toISOString()),
  ];
  if (app) {
    // The starts go in before the link does, so they are granted once: taking one away sticks.
    for (const role of app.starts) steps.push(db.prepare(`INSERT OR IGNORE INTO access (user_id, app, role, granted_at)
      SELECT ?, ?, ?, ? WHERE NOT EXISTS (SELECT 1 FROM links WHERE user_id = ? AND app = ?)`).bind(userId, app.id, role, now, userId, app.id));
    steps.push(db.prepare(`INSERT INTO links (user_id, app, first_at, last_at) VALUES (?, ?, ?, ?)
      ON CONFLICT (user_id, app) DO UPDATE SET last_at = excluded.last_at`).bind(userId, app.id, now, now));
  }
  await db.batch(steps);
}

/** A one-use code for `app`, good for a minute, that only the holder of the PKCE verifier can trade in. */
export async function mint(conf: Env, userId: string, app: QApp, challenge: string, back: URL, nonce?: string, now = Date.now()) {
  const code = "eq_" + b64url(crypto.getRandomValues(new Uint8Array(24)));
  await conf.DB.batch([
    conf.DB.prepare("DELETE FROM codes WHERE expires_at < ?").bind(now),
    conf.DB.prepare("INSERT INTO codes (hash, user_id, app, challenge, expires_at, nonce, back) VALUES (?, ?, ?, ?, ?, ?, ?)")
      .bind(await sha256(code), userId, app.id, challenge, now + CODE_MS, nonce ?? null, back.href),
  ]);
  return code;
}

/** A return URL as a code keeps it: the href, fragment dropped. */
const sameReturn = (url: string) => { try { const u = new URL(url); u.hash = ""; return u.href; } catch { return null; } };

/** The PKCE S256 challenge of a verifier. */
export const challengeOf = async (verifier: string) => b64url(await digest(verifier));

/** Trade a code in: the person behind it and the nonce it was asked with, or null for a code that is used, late, for another app, a wrong
 * verifier, or (when the caller names one, as OAuth's redirect_uri) a return URL other than the one the code was sent to. */
export async function exchange(conf: Env, app: string, code: string, verifier: string, back?: string, now = Date.now()): Promise<{ who: Handoff; nonce: string | null; web: boolean } | null> {
  // Deleted on the first try, right or wrong: a code is never worth a second guess.
  const row = await conf.DB.prepare("DELETE FROM codes WHERE hash = ? RETURNING user_id, app, challenge, expires_at, nonce, back")
    .bind(await sha256(code)).first<{ user_id: string; app: string; challenge: string; expires_at: number; nonce: string | null; back: string | null }>();
  if (!row || row.app !== app || row.expires_at < now || row.challenge !== await challengeOf(verifier)) return null;
  if (back !== undefined && row.back !== null && sameReturn(back) !== row.back) return null;
  const who = await handoff(conf, row.user_id, app);
  // A code that went to a web address is a page's, so what it keeps ends with a sign-out on eqosys; a native app's scheme isn't.
  return who && { who, nonce: row.nonce, web: /^https?:/.test(row.back ?? "") };
}

const REFRESH_MS = 30 * 86_400_000;

/** A refresh token for a native app (OpenID's offline_access) or a game's page (`web`): a month long, one use, kept as its hash.
 * Each use hands out the next. Signing out on the eqosys page ends a page's, not a native app's. */
/** `jkt`: the thumbprint of the page key it is bound to (DPoP), so only a proof from that key spends it. */
export async function mintRefresh(conf: Env, userId: string, app: string, now = Date.now(), web = false, jkt: string | null = null) {
  const token = newRefresh();
  await conf.DB.batch([
    conf.DB.prepare("DELETE FROM refresh WHERE expires_at < ?").bind(now),
    conf.DB.prepare("INSERT INTO refresh (hash, user_id, app, expires_at, web, jkt) VALUES (?, ?, ?, ?, ?, ?)").bind(await sha256(token), userId, app, now + REFRESH_MS, web ? 1 : 0, jkt),
  ]);
  return token;
}
const newRefresh = () => "eqr_" + b64url(crypto.getRandomValues(new Uint8Array(32)));

/**
 * Spend a refresh token: who it was for, now, whether a page held it, and the `next` one (bound to `proved`, a page's if this was), or null
 * for one that is spent, late, revoked or another app's, or bound to a key (`jkt`) that `proved` isn't. A refused one is spent all the same.
 * The next row is written in the same transaction that deletes this one, from it, so a sign-out or a deletion either comes first (no
 * row to copy) or after (its DELETE takes the new row): none lands between them (#6235).
 */
export async function spendRefresh(conf: Env, app: string, token: string, now = Date.now(), proved: string | null = null): Promise<{ who: Handoff; web: boolean; next: string } | null> {
  const next = newRefresh(), [spent, nextHash] = [await sha256(token), await sha256(next)];
  const [, put, gone] = await conf.DB.batch<{ user_id: string; web: number }>([
    conf.DB.prepare("DELETE FROM refresh WHERE expires_at < ?").bind(now),
    conf.DB.prepare(`INSERT INTO refresh (hash, user_id, app, expires_at, web, jkt) SELECT ?1, user_id, app, ?2, web, ?3 FROM refresh
      WHERE hash = ?4 AND app = ?5 AND (jkt IS NULL OR jkt = ?3) RETURNING hash`).bind(nextHash, now + REFRESH_MS, proved, spent, app),
    conf.DB.prepare("DELETE FROM refresh WHERE hash = ? RETURNING user_id, web").bind(spent),
  ]);
  const row = put?.results.length ? gone?.results[0] : undefined;
  const who = row ? await handoff(conf, row.user_id, app) : null;
  if (row && !who) await conf.DB.prepare("DELETE FROM refresh WHERE hash = ?").bind(nextHash).run();
  return who && { who, web: row!.web === 1, next };
}

/** Every token eqosys signed for `userId` and `app` ("*" for every app) up to now stops working here (`standing`). */
const cut = (conf: Env, userId: string, app: string, now: number) =>
  conf.DB.prepare("INSERT INTO token_cuts (user_id, app, before) VALUES (?, ?, ?) ON CONFLICT (user_id, app) DO UPDATE SET before = excluded.before")
    .bind(userId, app, Math.floor(now / 1000));


/**
 * Close the sockets `app`'s tokens ("*": every app's) opened for a person: their hub tabs, their party seats, their spaces. A cut stops a token
 * opening a socket (`standing`), and this ends the ones it already had open. Best effort: a world that doesn't answer keeps a socket until it drops.
 */
export const closeSockets = (conf: Env, userId: string, app: string) => closeMany(conf, [userId], app);

/**
 * closeSockets for many people at once (a company's whole domain, everyone who played a pulled game), OUT_BATCH at a time. Each
 * batch costs the Worker two reads, one fetch to the first person's hub (which passes the order on to the others' hubs, hub.ts
 * `hubOuts`, from its own subrequest budget) and one fetch per party or space any of them sits in, so a large domain fits (#6239).
 */
export async function closeMany(conf: Env, ids: string[], app: string) {
  const people = [...new Set(ids)];
  for (let i = 0; i < people.length; i += OUT_BATCH) {
    const some = people.slice(i, i + OUT_BATCH), marks = some.map((_, n) => `?${n + 1}`).join(", ");
    const q = new URLSearchParams([...some.map((id) => ["id", id]), ["app", app]]);
    const [seats, spaces] = await Promise.all([
      conf.PARTY ? conf.DB.prepare(`SELECT DISTINCT code FROM party_seats WHERE user_id IN (${marks})`).bind(...some).all<{ code: string }>() : null,
      conf.SPACE ? conf.DB.prepare(spacesOfAny(some.length)).bind(...some).all<{ id: string }>() : null,
    ]);
    await Promise.allSettled([
      ...conf.HUB ? [hubOuts(conf.HUB, some, app)] : [],
      ...conf.PARTY ? (seats?.results ?? []).map((s) => partyOf(conf.PARTY!, s.code).fetch(new Request(`https://party/out?${q}`))) : [],
      ...conf.SPACE ? (spaces?.results ?? []).map((s) => spaceOf(conf.SPACE!, s.id).fetch(new Request(`https://space/out?${q}`))) : [],
    ]);
  }
}

/** A studio's game was pulled: the sockets its tokens opened close, for everyone who ever signed in to it. */
export async function gamePulled(conf: Env, app: string) {
  const { results } = await conf.DB.prepare("SELECT user_id FROM links WHERE app = ?").bind(app).all<{ user_id: string }>();
  await closeMany(conf, results.map((r) => r.user_id), app);
}

/** Someone is out of a studio: the sockets they opened with its games that only its members may use (a draft, one in review) close. */
export async function studioLeft(conf: Env, studio: string, userId: string) {
  const { results } = await conf.DB.prepare("SELECT id FROM listings WHERE studio_id = ? AND state IN ('draft', 'in review')").bind(studio).all<{ id: string }>();
  for (const l of results) await closeSockets(conf, userId, l.id);
}

/** Throw a refresh token away (signing out of a native app), and the tokens its app holds for that person with it, and their sockets. Quietly does nothing for one that isn't there. */
export async function revokeRefresh(conf: Env, token: string, now = Date.now()) {
  const row = await conf.DB.prepare("DELETE FROM refresh WHERE hash = ? RETURNING user_id, app").bind(await sha256(token)).first<{ user_id: string; app: string }>();
  if (!row) return;
  await cut(conf, row.user_id, row.app, now).run();
  await closeSockets(conf, row.user_id, row.app);
}

/**
 * Signing out on the eqosys page: every app's token already handed out stops here, and the sockets they opened close, so no game
 * on this or another device stays signed in for its ten minutes, and game pages' refresh tokens go too. Native apps' refresh tokens
 * stay (each signs out on its own, /oauth/revoke), and so do the person's eqosys sessions in other browsers.
 */
export async function signOutApps(conf: Env, userId: string, now = Date.now()) {
  await conf.DB.batch([conf.DB.prepare("DELETE FROM refresh WHERE user_id = ? AND web = 1").bind(userId), cut(conf, userId, "*", now)]);
  await closeSockets(conf, userId, "*");
}

/** Sign someone out everywhere: every eqosys session, every native app's refresh token, every token already handed out, and the sockets those opened. */
export async function signOutEverywhere(conf: Env, userId: string, now = Date.now()) {
  await endSignIns(conf, userId, now);
  await closeSockets(conf, userId, "*");
}

/** The database's half of that: nothing the person holds works from here on; what is already open stays open. */
const endSignIns = (conf: Env, userId: string, now: number) => conf.DB.batch([
  conf.DB.prepare(`DELETE FROM "session" WHERE "userId" = ?`).bind(userId),
  conf.DB.prepare("DELETE FROM refresh WHERE user_id = ?").bind(userId),
  cut(conf, userId, "*", now),
]);

/** Whether eqosys has seen proof the person holds their email (a provider that said so). Email and password sign-ups haven't. */
export const emailVerified = async (conf: Env, userId: string) =>
  !!(await conf.DB.prepare(`SELECT "emailVerified" AS v FROM "user" WHERE id = ?`).bind(userId).first<{ v: number }>())?.v;

async function handoff(conf: Env, userId: string, app: string): Promise<Handoff | null> {
  // Both at once: the person and their roles in the app.
  const [u, roles] = await Promise.all([
    conf.DB.prepare(`SELECT u.id, u.email, u.name, m.source FROM "user" u LEFT JOIN members m ON m.user_id = u.id WHERE u.id = ?`)
      .bind(userId).first<{ id: string; email: string; name: string; source: string | null }>(),
    conf.DB.prepare("SELECT role FROM access WHERE user_id = ? AND app = ? ORDER BY role").bind(userId, app).all<{ role: string }>(),
  ]);
  if (!u) return null;
  const who: Handoff = { user: { id: u.id, email: u.email, name: u.name }, app, source: u.source ?? HOME, access: roles.results.map((r) => r.role) };
  // An app that runs per studio learns which studios the person is in, owners' and admins' first, so a cut drops a maker seat.
  if (ourApp(app)?.studios) {
    who.studios = (await conf.DB.prepare(`SELECT s.id, s.name, m.role FROM studio_members m JOIN studios s ON s.id = m.studio_id WHERE m.user_id = ?
      ORDER BY CASE m.role WHEN 'owner' THEN 0 WHEN 'admin' THEN 1 ELSE 2 END, s.name LIMIT ?`).bind(userId, STUDIOS_MAX).all<StudioRole>()).results;
  }
  return who;
}

/** Everyone, or the one person `userId`, with their apps and access. */
export async function members(conf: Env, userId?: string): Promise<Member[]> {
  const where = userId ? "WHERE u.id = ?" : "";
  const people = await conf.DB.prepare(`SELECT u.id, u.email, u.name, COALESCE(m.source, '${HOME}') AS source, COALESCE(m.created_at, 0) AS created_at
    FROM "user" u LEFT JOIN members m ON m.user_id = u.id ${where} ORDER BY m.created_at DESC LIMIT 500`).bind(...(userId ? [userId] : []))
    .all<Omit<Member, "apps">>();
  const ids = people.results.map((p) => p.id);
  if (!ids.length) return [];
  const marks = ids.map(() => "?").join(", ");
  const links = await conf.DB.prepare(`SELECT user_id, app, last_at FROM links WHERE user_id IN (${marks}) ORDER BY last_at DESC`).bind(...ids)
    .all<{ user_id: string; app: string; last_at: number }>();
  const access = await conf.DB.prepare(`SELECT user_id, app, role FROM access WHERE user_id IN (${marks}) ORDER BY role`).bind(...ids)
    .all<{ user_id: string; app: string; role: string }>();
  return people.results.map((p) => {
    const roles = access.results.filter((a) => a.user_id === p.id);
    const apps = links.results.filter((l) => l.user_id === p.id).map((l) => ({ app: l.app, last_at: l.last_at, access: roles.filter((r) => r.app === l.app).map((r) => r.role) }));
    // Access granted to an app they haven't opened yet still shows.
    for (const r of roles) if (!apps.some((a) => a.app === r.app)) apps.push({ app: r.app, last_at: 0, access: roles.filter((x) => x.app === r.app).map((x) => x.role) });
    return { ...p, apps };
  });
}

/** Give or take away one role in one app. False for an unknown app or person. */
export async function setAccess(conf: Env, email: string, app: string, role: string, on: boolean, by: string, now = Date.now()) {
  if (!(await appOf(conf, app))) return false;
  const u = await conf.DB.prepare(`SELECT id FROM "user" WHERE lower(email) = lower(?)`).bind(email.trim()).first<{ id: string }>();
  if (!u) return false;
  await (on
    ? conf.DB.prepare("INSERT OR IGNORE INTO access (user_id, app, role, granted_at, granted_by) VALUES (?, ?, ?, ?, ?)").bind(u.id, app, role, now, by)
    : conf.DB.prepare("DELETE FROM access WHERE user_id = ? AND app = ? AND role = ?").bind(u.id, app, role)).run();
  return true;
}

/** An erase call's token: `aud: "erase"`, the person as `sub`, good for 60 seconds. Null with no signing key. */
const eraseToken = (conf: Env, iss: string, user: { id: string; email: string }) =>
  sign(conf, iss, { user: { ...user, name: user.email }, app: "erase", source: HOME, access: [] }, Date.now(), {}, 60);

/**
 * Tell every app that keeps account data to erase this person, trying each a few times. True when all of ours answered 200.
 * A studio's own game (a listing) is not ours: it is asked only if they ever opened it (the call carries their email), after
 * ours have all answered (so the token it gets has nothing left to erase in them), and it can't hold the deletion up.
 */
async function eraseInApps(conf: Env, iss: string, user: { id: string; email: string }) {
  const opened = new Set((await conf.DB.prepare("SELECT app FROM links WHERE user_id = ?").bind(user.id).all<{ app: string }>()).results.map((r) => r.app));
  // appsOf names ours first, then the listings.
  for (const app of await appsOf(conf)) {
    const theirs = !ourApp(app.id);
    if (!app.erase || (theirs && !opened.has(app.id))) continue;
    let ok = false;
    for (let i = 0; i < 3 && !ok; i++) {
      const token = await eraseToken(conf, iss, user);
      if (!token) return false;
      ok = await fetch(app.erase, { method: "POST", headers: { authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(10_000) }).then((r) => r.status === 200, () => false);
    }
    if (!ok && !theirs) return false;
    if (!ok) console.error(`eqosys: ${app.id} didn't answer an erase call`);
  }
  return true;
}

/** Tell Apple to forget a Sign in with Apple link (App Store 5.1.1(v) asks for this on account deletion), so the next
 * sign-in asks again and stops the private relay. Best effort: an expired client secret must not keep anyone's account. */
async function revokeApple(conf: Env, userId: string) {
  if (!conf.APPLE_CLIENT_ID || !conf.APPLE_CLIENT_SECRET) return;
  const rows = await conf.DB.prepare(`SELECT "refreshToken" AS refresh, "accessToken" AS access FROM "account" WHERE "userId" = ? AND "providerId" = 'apple'`)
    .bind(userId).all<{ refresh: string | null; access: string | null }>();
  for (const kept of rows.results) {
    const r = { refresh: await oauthToken(conf, kept.refresh), access: await oauthToken(conf, kept.access) };
    const [token, hint] = r.refresh ? [r.refresh, "refresh_token"] : r.access ? [r.access, "access_token"] : [];
    if (!token || !hint) continue;
    const form = new URLSearchParams({ client_id: conf.APPLE_CLIENT_ID, client_secret: conf.APPLE_CLIENT_SECRET, token, token_type_hint: hint });
    await fetch("https://appleid.apple.com/auth/revoke", { method: "POST", body: form, signal: AbortSignal.timeout(10_000) }).catch(() => null);
  }
}

/** Delete a person and everything eqosys holds about them: sessions, sign-in methods, links, access, codes, and their hub (friends hear they are gone).
 * Apps with an `erase` URL are asked first; if one of ours won't answer 200 nothing is deleted and this returns false, so trying again is safe. */
export async function deleteAccount(conf: Env, userId: string, iss: string) {
  const u = await conf.DB.prepare(`SELECT email FROM "user" WHERE id = ?`).bind(userId).first<{ email: string }>();
  if (!u) return false;
  if (!(await eraseInApps(conf, iss, { id: userId, email: u.email }))) return false;
  // The vault first: its key is gone before anything else, so every save sealed with it is unreadable even in D1's history.
  await (await vaultFor(conf, userId))?.shred();
  // Their sessions and tokens end before anything is swept, so a tab or a game still open can't write a row back behind the sweep.
  // (Their sockets close below, as each world forgets them.)
  await endSignIns(conf, userId, Date.now());
  if (conf.HUB) await hubErase(conf.HUB, userId);
  // Every party they sat in forgets them: their sockets close and their ready flag, mute and messages go (and a party they hosted ends).
  const seats = await conf.DB.prepare("SELECT code FROM party_seats WHERE user_id = ?").bind(userId).all<{ code: string }>();
  if (conf.PARTY) for (const s of seats.results) await partyOf(conf.PARTY, s.code).fetch(new Request(`https://party/erase?${new URLSearchParams({ id: userId })}`)).catch(() => null);
  // Spaces they own are deleted for everyone (a studio's space only with a studio that goes with them); in the others their messages go.
  const owned = (await conf.DB.prepare(`SELECT id FROM spaces WHERE (owner = ?1 AND studio_id IS NULL) OR studio_id IN (${SOLE_OWNED})`).bind(userId).all<{ id: string }>()).results.map((r) => r.id);
  const joined = (await conf.DB.prepare(SPACES_EVER).bind(userId).all<{ id: string }>()).results.map((r) => r.id);
  if (conf.SPACE) for (const id of joined) await spaceOf(conf.SPACE, id).fetch(new Request(owned.includes(id) ? `https://space/drop?${new URLSearchParams({ iss })}` : `https://space/erase?${new URLSearchParams({ id: userId, iss })}`)).catch(() => null);
  // And Qlave drops them from every voice room, spaces' and parties' (the spaces they owned end theirs on /drop, the parties
  // they hosted on /erase). Three tries, best effort: a voice room is gone when its last person leaves, so it must not keep an account.
  if (joined.length || seats.results.length) for (let i = 0; i < 3 && await send(conf, iss, { t: "erase", sub: userId }) === "retry"; i++);
  await revokeApple(conf, userId);
  // Every event list they are on forgets them (qollab/rsvp.ts).
  await leaveLists(conf, userId);
  const gone = (table: string, col = "user_id") => conf.DB.prepare(`DELETE FROM ${table} WHERE ${col} = ?`).bind(userId);
  await conf.DB.batch([
    ...studioErase(conf, userId),
    ...owned.flatMap((id) => ["space_members", "space_past"].map((t) => conf.DB.prepare(`DELETE FROM ${t} WHERE space_id = ?`).bind(id))), conf.DB.prepare("DELETE FROM spaces WHERE owner = ? AND studio_id IS NULL").bind(userId), gone("space_members"), gone("space_past"),
    // Their posts go with the reactions others pressed on them, then their own reactions.
    conf.DB.prepare("DELETE FROM reactions WHERE ref IN (SELECT 'post:' || id FROM posts WHERE user_id = ?)").bind(userId), gone("posts"), gone("reactions"),
    // Who they blocked, and anyone's block on them.
    gone("blocks"), gone("blocks", "blocked_id"), gone("host_asks"), gone("listing_guests"),
    // The events they own (QOLLAB.md "Events"), with those events' RSVPs and tickets used; then their own RSVPs elsewhere.
    ...["event_rsvps", "event_scans", "event_pictures", "event_reports"].map((t) => conf.DB.prepare(`DELETE FROM ${t} WHERE event_id IN (SELECT id FROM events WHERE owner_id = ?)`).bind(userId)),
    gone("events", "owner_id"), gone("event_rsvps"), gone("event_scans"), gone("event_reports"),
    conf.DB.prepare("UPDATE event_scans SET by_id = '' WHERE by_id = ?").bind(userId),
    gone("codes"), gone("party_seats"), gone("saves"), gone("unlocks"), gone("refresh"), gone("reports"), gone("access"), gone("links"), gone("members"), gone("token_cuts"), gone("avatars"),
    gone('"session"', '"userId"'), gone('"account"', '"userId"'),
    conf.DB.prepare(`DELETE FROM "verification" WHERE identifier = ?`).bind(u.email),
    gone('"user"', "id"),
  ]);
  // Again, for anything already in flight when they were signed out: nothing can make a new one now their row is gone.
  if (conf.HUB) await hubErase(conf.HUB, userId);
  return true;
}

// A starter game's first real deploy, around the loop (#6833, Full Circle): eqosys's Studio kept the game as a draft with no site
// when its maker pressed New game there; once it ships to `prod` here, codeSplitter, for that maker:
//   1. tells eqosys where it went, what went out and from which repo (`eq_listing_ship`, with the maker's own eqosys token for codeSplitter),
//      which fills in the listing's site while it has none, puts the deploy on the Ship door and points its deploy link at the repo;
//   2. sets SIGN_IN_FROM in the game's src/eqosys.ts to that address, as a commit of the maker's, so people can sign in from it.
// Only a repo whose src/eqosys.ts is still the starter's (empty SIGN_IN_FROM) does either: after that the maker owns both.
// Previews never do: they are torn down, and each gets a new address.
import { symmetricEncrypt } from "better-auth/crypto";
import { check, obj, str } from "@rustybuns/util/guard";
import { eqosysRefresh, ListingPlay, ListingShip, type ListingPlay as Play, type ListingShip as Ship } from "@rustybuns/util/token";
import { fileDoc, materialize, toFile } from "./archive.ts";
import type { Env } from "./env.ts";
import { openToken } from "./github.ts";
import { eqosysOf } from "./identity.ts";
import { text, type Doc } from "./lines.ts";
import { commitMain } from "./pick.ts";
import { EQOSYS_FILE, eqosysApp, signInFrom } from "./starter.ts";
import { diffToOps } from "./sync.ts";

/** The stage a real deploy goes to: the only one whose address is kept. */
export const REAL_STAGE = "prod";
/** An access token this close to running out is refreshed first. */
const SLACK_MS = 60_000;

const seal = (env: Env, t: string) => env.BETTER_AUTH_SECRET ? symmetricEncrypt({ key: env.BETTER_AUTH_SECRET, data: t }) : Promise.resolve(t);
const when = (v: unknown) => typeof v === "number" ? v : typeof v === "string" ? Date.parse(v) : NaN;

/** `user`'s eqosys token for codeSplitter, refreshed (and the new refresh token kept) when it has run out; null when they never signed in with eqosys or it said no. */
export async function eqosysToken(env: Env, user: string): Promise<string | null> {
  const at = eqosysOf(env);
  if (!at) return null;
  const row = await env.DB.prepare(`SELECT a.id, a.accessToken AS access, a.refreshToken AS refresh, a.accessTokenExpiresAt AS until FROM account a JOIN users u ON u.auth_id = a.userId
    WHERE u.name = ? AND a.providerId = 'eqosys' ORDER BY a.updatedAt DESC LIMIT 1`).bind(user).first<{ id: string; access: string | null; refresh: string | null; until: unknown }>();
  if (!row) return null;
  if (row.access && when(row.until) > Date.now() + SLACK_MS) return openToken(env, row.access);
  if (!row.refresh) return null;
  const got = await eqosysRefresh(at, "codesplitter", await openToken(env, row.refresh));
  if (!got) return null;
  await env.DB.prepare("UPDATE account SET accessToken = ?, refreshToken = ?, accessTokenExpiresAt = ?, updatedAt = ? WHERE id = ?")
    .bind(await seal(env, got.accessToken), got.refreshToken ? await seal(env, got.refreshToken) : null, new Date(got.expiresAt).toISOString(), new Date().toISOString(), row.id).run();
  return got.accessToken;
}

const Shipped = obj({ result: obj({ listing: obj({ id: str(40) }) }) });

/** One of eqosys's tools for codeSplitter, run with `user`'s own eqosys token: true when it answered with the listing. */
async function tell(env: Env, user: string, tool: string, args: Ship | Play): Promise<boolean> {
  const at = eqosysOf(env), token = at ? await eqosysToken(env, user) : null;
  if (!at || !token) return false;
  const get = at.get ?? ((url: string, init?: RequestInit) => fetch(url, init));
  const r = await get(`${at.eqosys.replace(/\/+$/, "")}/api/tools/${tool}`, { method: "POST", headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, body: JSON.stringify(args) }).catch(() => null);
  return !!r?.ok && !!check(Shipped, await r.json().catch(() => null));
}

/** Tell eqosys a game shipped, as its maker: true when it took it. */
export async function reportShip(env: Env, user: string, s: Ship): Promise<boolean> {
  return !!check(ListingShip, s) && tell(env, user, "eq_listing_ship", s);
}

/** Tell eqosys which public repo a maker's game plays from before it is deployed (play.ts), as its maker: true when it took it, so /play/<id> there opens it. */
export async function reportPlay(env: Env, user: string, p: Play): Promise<boolean> {
  return !!check(ListingPlay, p) && tell(env, user, "eq_listing_play", p);
}

/** What the deploy panel says when eqosys didn't take a first deploy (#7116): the deploy itself still went. */
export const UNTOLD = "eqosys didn't hear about this deploy, so your game has no address there yet. Sign in to codeSplitter with eqosys and deploy again, or put the address on your Studio's Change it form.";

/**
 * After a deploy finished well: when it was a starter game's first to `prod`, fill in its eqosys listing and its SIGN_IN_FROM.
 * UNTOLD when eqosys didn't take it (the maker never signed in with eqosys, or it said no), else null.
 */
export async function afterRealDeploy(env: Env, owner: string, repo: string, by: string, d: { stage: string; url?: string; commit?: string; dir: string }): Promise<string | null> {
  if (d.stage !== REAL_STAGE || !d.url || !eqosysOf(env)) return null;
  let origin: string;
  try { const u = new URL(d.url); if (u.protocol !== "https:") return null; origin = u.origin; } catch { return null; }
  const path = `${d.dir ? `${d.dir}/` : ""}${EQOSYS_FILE}`;
  if ("error" in await materialize(env, owner, repo, path)) return null;
  const doc: Doc = await fileDoc(env, owner, repo, path, by);
  const was = text(doc), app = eqosysApp(was), next = app && signInFrom(was, origin);
  if (!app || !next) return null;
  const told = await reportShip(env, by, { id: app, origin, stage: d.stage, version: (d.commit ?? "unknown").slice(0, 64), repo: `${owner}/${repo}` });
  const res = await toFile(env, owner, repo, path, by, "ops", { method: "POST", body: JSON.stringify({ ops: diffToOps(doc.lines, next.split("\n")), ifRev: doc.rev }) });
  if (res.ok) await commitMain(env, owner, repo, by, `Sign in from ${origin}`, [path], {}, { added: [], modified: [path], removed: [] });
  return told ? null : UNTOLD;
}

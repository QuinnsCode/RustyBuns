// Layout: accounts (Better Auth) or aliases, and handles
// Who is asking. Two modes:
//   accounts  Better Auth (email and password, plus GitHub and Google when their
//             keys are set, and eqosys when EQOSYS_ISSUER is). On whenever
//             BETTER_AUTH_SECRET is set. After signing in, everyone picks a handle
//             of six or more characters, for good.
//   alias     a name in a cookie, no password. The desktop app (one person on
//             their own machine), tests and demos.
// Either way the rest of the app sees one thing: a handle (users.name) or null.
//
// Email accounts get a verification link at signup and can reset a forgotten
// password when the Worker can send mail (EMAIL and EMAIL_FROM). Verified, an
// email account gets handle grants and ADMIN_EMAIL like GitHub and Google do.

import { betterAuth } from "better-auth";
import { genericOAuth } from "better-auth/plugins/generic-oauth";
import { eqosysAt, eqosysSignIn } from "@rustybuns/util/token";
import { fail, json, NAME, type Env, readBody } from "./env.ts";
import { esc } from "./util.ts";
import { privacyNotice } from "./privacy.ts";
import { turnstileOn } from "./security.ts";
import { tierOf } from "./tiers.ts";

export const accountsOn = (env: Env) => !!env.BETTER_AUTH_SECRET;

/** Running on Cloudflare (workerd says so), not the desktop or the tests under Bun. */
export const onCloudflare = () => globalThis.navigator?.userAgent === "Cloudflare-Workers";

/**
 * Alias mode is for one person on their own machine. On Cloudflare without BETTER_AUTH_SECRET
 * (varlock requires it, but a deploy could still get here) nobody signs in, rather than anyone
 * as anyone, the site's owner included (#647).
 */
export const aliasesClosed = (env: Env) => !accountsOn(env) && onCloudflare();

export function providers(env: Env) {
  const out = ["email"];
  if (env.GITHUB_CLIENT_ID && env.GITHUB_CLIENT_SECRET) out.push("github");
  if (env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET) out.push("google");
  if (env.EQOSYS_ISSUER) out.push("eqosys");
  return out;
}

/** Where the live eqosys is: the EQOSYS binding stands in for it alone. */
const EQOSYS_LIVE = "https://eqosys.qntbr.com";
/** Where this codeSplitter reaches its eqosys (EQOSYS_ISSUER, over the EQOSYS binding when there is one), or null with eqosys sign-in off. */
export const eqosysOf = (env: Env) => env.EQOSYS_ISSUER ? eqosysAt({ EQOSYS_URL: env.EQOSYS_ISSUER, EQOSYS: env.EQOSYS }, EQOSYS_LIVE) : null;

/**
 * eqosys as an OpenID provider (`eqosysSignIn`, codeSplitter's id in its APPS). Its endpoints are written out, so
 * building it per request fetches nothing; the code trade and userinfo go over the EQOSYS binding when eqosys is
 * deployed beside codeSplitter. It asks for a refresh token (offline_access): a starter game's first deploy fills in its
 * eqosys listing for its maker afterwards (eqosys-ship.ts), long after the ten-minute access token ran out.
 */
const eqosys = (env: Env, issuer: string) => genericOAuth({ config: [{
  providerId: "eqosys", clientId: "codesplitter", ...eqosysSignIn(eqosysAt({ EQOSYS_URL: issuer, EQOSYS: env.EQOSYS }, EQOSYS_LIVE), "codesplitter", { offline: true }),
}] });

/** EMAIL and EMAIL_FROM are both set: verification and reset links go out. */
export const mailOn = (env: Env) => !!(env.EMAIL && env.EMAIL_FROM);

/**
 * One account email. A failure is logged, not thrown: a reset request answers the
 * same whether the address has an account or not, so an error mustn't tell them apart.
 */
export async function mail(env: Env, to: string, subject: string, lines: string[], link: string, foot = "If this wasn't you, ignore this email.") {
  const text = [...lines, "", link, "", foot].join("\n");
  const html = `${lines.map((l) => `<p>${esc(l)}</p>`).join("")}<p><a href="${esc(link)}">${esc(link)}</a></p><p style="color:#57606a">${esc(foot)}</p>`;
  try { await env.EMAIL!.send({ from: { email: env.EMAIL_FROM!, name: "codeSplitter" }, to, subject, text, html }); }
  catch (e) { console.error("codeSplitter: account email failed", (e as { code?: string }).code ?? "", String((e as Error)?.message ?? e)); }
}

const make = (env: Env, origin: string) => betterAuth({
  ...(env.EQOSYS_ISSUER ? { plugins: [eqosys(env, env.EQOSYS_ISSUER)] } : {}),
  database: env.DB,
  secret: env.BETTER_AUTH_SECRET,
  baseURL: env.BETTER_AUTH_URL ?? origin,
  basePath: "/api/auth",
  trustedOrigins: [env.BETTER_AUTH_URL ?? origin],
  emailAndPassword: {
    enabled: true,
    ...(mailOn(env) ? {
      sendResetPassword: ({ user, url }: { user: { email: string }; url: string }) =>
        mail(env, user.email, "Reset your codeSplitter password", ["Someone asked to reset the password for this codeSplitter account. To pick a new one, open this link within the hour:"], url),
      // A reset proves the inbox, so it signs every other session out.
      revokeSessionsOnPasswordReset: true,
    } : {}),
  },
  ...(mailOn(env) ? {
    emailVerification: {
      sendOnSignUp: true,
      autoSignInAfterVerification: true,
      sendVerificationEmail: ({ user, url }: { user: { email: string }; url: string }) =>
        mail(env, user.email, "Verify your codeSplitter email", ["Welcome to codeSplitter. To verify this email, open this link within the hour:"], url),
    },
  } : {}),
  // GitHub tokens sit encrypted at rest (with the auth secret), and a person can link
  // more than one GitHub, personal and work, under any email (github.ts picks which digs).
  account: { encryptOAuthTokens: true, accountLinking: {
    enabled: true, allowDifferentEmails: true,
    // Pinned: sign-up needs no verification, so a provider sign-in must never link onto a password account
    // nobody proved the inbox of, or whoever signed up first keeps a working password on it (#2297).
    requireLocalEmailVerified: true,
  } },
  socialProviders: {
    // select_account: GitHub asks which of your accounts, so linking a second one is a click, not a sign-out.
    ...(env.GITHUB_CLIENT_ID && env.GITHUB_CLIENT_SECRET ? { github: { clientId: env.GITHUB_CLIENT_ID, clientSecret: env.GITHUB_CLIENT_SECRET, prompt: "select_account" as const } } : {}),
    ...(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET ? { google: { clientId: env.GOOGLE_CLIENT_ID, clientSecret: env.GOOGLE_CLIENT_SECRET } } : {}),
  },
});
// One instance per request, never per isolate: Better Auth's D1 queries go through one
// Kysely connection mutex (SQLite "supports one connection"), and on Workers a request that
// is cancelled while holding it never lets go, so every later sign-in in that isolate hung (#333).
const auths = new WeakMap<Request, ReturnType<typeof make>>();
function authFor(req: Request, env: Env) {
  let auth = auths.get(req);
  if (!auth) { auth = make(env, new URL(req.url).origin); auths.set(req, auth); }
  return auth;
}

// On Cloudflare, agent- handles are ours to give, so a cookie can't claim one (it would join every repo running that agent).
// Off it (local, tests), the cookie is the only way to be an agent, so it stays.
const aliasOf = (req: Request, env: Env) => {
  const name = aliasesClosed(env) ? null : /(?:^|;\s*)cs_user=([a-z0-9-]+)/.exec(req.headers.get("cookie") ?? "")?.[1] ?? null;
  return name && !(onCloudflare() && isAgentHandle(name)) ? name : null;
};

const retired = async (env: Env, name: string) =>
  String((await env.DB.prepare("SELECT email FROM handle_grants WHERE handle = ?").bind(name).first())?.email ?? "").startsWith("retired:");

/**
 * The alias the page shows as signed in, made a user here on first sight: cookies ignore
 * ports, so a cs_user from another desktop on 127.0.0.1 can name a user this DB never had (#1274).
 * A retired handle stays signed out.
 */
async function aliasSeen(req: Request, env: Env) {
  const name = aliasOf(req, env);
  if (!name || isAgentHandle(name)) return name;
  if (await retired(env, name)) return null;
  await env.DB.prepare("INSERT OR IGNORE INTO users (name, created_at) VALUES (?, ?)").bind(name, Date.now()).run();
  return name;
}

/**
 * agent-<harness> is the collaborator a coding agent edits as (agent-routes.ts),
 * so no person may hold one, or they'd join every repo that runs that agent.
 */
export const isAgentHandle = (name: string) => name.startsWith("agent-");

/** A handle from a display name or email: "Ryan Quinn" -> "ryan-quinn", "Agent Codex" -> "agentcodex". */
export function slug(s: string) {
  const out = s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 30).replace(/-+$/, "").replace(/^agent-/, "agent");
  return NAME.test(out) ? out : "digger";
}

/** Handles this short are an admin's to give out (handle_grants); everyone else picks one of six or more. */
export const SHORT = 5;

type AuthUser = { id: string; name?: string; email?: string; emailVerified?: boolean };

/**
 * The handle linked to this account, or null until its owner picks one. An
 * account whose (verified) email an admin granted a handle, or ADMIN_EMAIL, gets it on first sight.
 */
async function handleFor(env: Env, u: AuthUser) {
  const linked = await env.DB.prepare("SELECT name FROM users WHERE auth_id = ?").bind(u.id).first();
  if (linked) return linked.name as string;
  // Anyone can type an email at signup, so a grant goes to a verified one (GitHub, Google, or a link we mailed).
  if (!u.email || !u.emailVerified) return null;
  const email = u.email.toLowerCase();
  // The site's owner (ADMIN_EMAIL) gets the first ADMINS handle, even a short one.
  const owner = env.ADMIN_EMAIL?.trim().toLowerCase() === email ? env.ADMINS?.split(",")[0]?.trim() : undefined;
  const granted = owner || await env.DB.prepare("SELECT handle FROM handle_grants WHERE email = ?").bind(email).first<string>("handle");
  if (granted) {
    // A grant also takes over a row alias mode left behind (no account), never an owned one.
    const r = await env.DB.prepare("INSERT INTO users (name, auth_id, created_at) VALUES (?, ?, ?) ON CONFLICT (name) DO UPDATE SET auth_id = excluded.auth_id WHERE users.auth_id IS NULL").bind(granted, u.id, Date.now()).run();
    if (r.meta?.changes) return granted;
  }
  return null;
}

/**
 * Handles the app itself owns repos or lines under, so no person may hold one: `github` the wrecking room's copies
 * (WRECK_OWNER in github.ts), `ghost` a scrubbed account's lines (GHOST in privacy.ts), `codesplitters` and `anon`
 * what the Worker reads and writes files as.
 */
export const APP_HANDLES: readonly string[] = ["github", "ghost", "codesplitters", "anon"];

/** Why `name` can't be someone's new handle, or null when it's free. */
async function unclaimable(env: Env, name: string) {
  if (!NAME.test(name)) return "lowercase letters and digits, single dashes between";
  if (APP_HANDLES.includes(name)) return "taken";
  if (name.length <= SHORT) return `at least ${SHORT + 1} characters`;
  if (isAgentHandle(name)) return "agent- handles are for coding agents";
  if (await env.DB.prepare("SELECT 1 FROM users WHERE name = ?").bind(name).first()) return "taken";
  if (await env.DB.prepare("SELECT 1 FROM handle_grants WHERE handle = ?").bind(name).first()) return "taken";
  return null;
}

/** A free handle to offer, from the account's name or email. */
async function suggest(env: Env, u: AuthUser) {
  let base = slug(u.name?.trim() || u.email?.split("@")[0] || "digger");
  if (base.length <= SHORT) base = slug(`${base}-digger`);   // "agent" -> "agentdigger"
  for (let n = 1; n < 50; n++) {
    const name = n === 1 ? base : `${base.slice(0, 35)}-${n}`;
    if (!(await unclaimable(env, name))) return name;
  }
  return "";
}

/** The signed-in account behind a request (accounts mode), with its handle if it has one. */
async function account(req: Request, env: Env) {
  const session = await authFor(req, env).api.getSession({ headers: req.headers });
  return session ? { user: session.user as AuthUser, handle: await handleFor(env, session.user) } : null;
}

/**
 * Requests the Worker makes to itself for a hosted agent, and who each acts as.
 * Only code in this isolate holds the Request objects, so nothing outside can claim one.
 */
export const actingAs = new WeakMap<Request, string>();
/**
 * Self-requests made inside another request, to the request they serve (edit.ts's claim, ops and release). They are signed
 * in as that request was (a token's stay the token's, `via` in audit.ts), so the log and the gates that refuse tokens see who asked.
 */
export const onBehalfOf = new WeakMap<Request, Request>();
/** Self-requests that replay what an API token queued (limits.ts): they still count as the token's, so the gates that refuse tokens refuse them. */
export const queuedByToken = new WeakSet<Request>();

/**
 * Who a session cookie was a moment ago, per isolate (#1313). Looking it up is Better Auth's
 * session and user reads plus our handle's, each a trip to D1's primary, and a file switch
 * makes ~20 calls. Only a handle is kept (no handle yet changes when one is claimed), for
 * SEEN_MS, and signing out, claiming a handle or deleting the account here forgets it at once;
 * a session revoked from another isolate lasts there SEEN_MS at most.
 */
const seen = new WeakMap<object, Map<string, { handle: string; at: number }>>();
export const SEEN_MS = 10_000;
const SEEN_MAX = 2_000;
const sessionOf = (req: Request) => /(?:^|;\s*)(?:__Secure-)?better-auth\.session_token=([^;]+)/.exec(req.headers.get("cookie") ?? "")?.[1] ?? null;

/** Forget the cached handle for this request's session cookie, in this isolate. */
export function forgetSession(req: Request, env: Env) {
  const s = sessionOf(req);
  if (s) seen.get(env.DB)?.delete(s);
}

/** Requests that change who a session cookie is: signing in or out, a handle claimed, the account deleted. */
export const changesSession = (method: string, p: string[]) =>
  method !== "GET" && method !== "HEAD" && (p[1] === "auth" || p[1] === "handle" || (p[1] === "me" && !p[2]));

export async function identify(req: Request, env: Env): Promise<string | null> {
  const inner = actingAs.get(req);
  if (inner !== undefined) return inner;
  const who = await signedIn(req, env);
  // Nobody signs in as one of the app's own handles (a grant or an alias made before they were reserved).
  return who && APP_HANDLES.includes(who) ? null : who;
}

async function signedIn(req: Request, env: Env): Promise<string | null> {
  if (!accountsOn(env)) {
    // A deleted account's handle (and @ghost) is no one, whatever cookie names it.
    const name = aliasOf(req, env);
    return name && !isAgentHandle(name) && await retired(env, name) ? null : name;
  }
  const s = sessionOf(req);
  if (!s) return null;
  let m = seen.get(env.DB);
  if (!m) seen.set(env.DB, m = new Map());
  const hit = m.get(s);
  if (hit && Date.now() - hit.at < SEEN_MS) return hit.handle;
  const handle = (await account(req, env))?.handle ?? null;
  m.delete(s);
  if (handle) {
    // Oldest first, so a full map drops the longest-held.
    if (m.size >= SEEN_MAX) m.delete(m.keys().next().value!);
    m.set(s, { handle, at: Date.now() });
  }
  return handle;
}

/** Admins import levels: ADMINS when set, else anyone in alias mode (your own desktop). */
export function isAdmin(env: Env, user: string | null) {
  if (!user) return false;
  if (env.ADMINS) return env.ADMINS.split(",").map((s) => s.trim()).includes(user);
  return !accountsOn(env);
}

/**
 * GET|POST /api/admin/handles {handle, email}  give a handle (short ones are only
 * given this way) to whoever signs in with that email. Admins only.
 */
async function grantRoutes(req: Request, env: Env, p: string[]): Promise<Response | null> {
  if (p[1] !== "admin" || p[2] !== "handles") return null;
  if (!isAdmin(env, await identify(req, env))) return fail("AdminsOnly", "admins only");
  if (req.method === "GET") return json((await env.DB.prepare("SELECT handle, email FROM handle_grants ORDER BY handle").all()).results);
  if (req.method !== "POST") return null;
  const b = await readBody<"handle" | "email">(req);
  const email = String(b.email ?? "").trim().toLowerCase();
  if (typeof b.handle !== "string" || !NAME.test(b.handle)) return fail("BadInput", "handle: lowercase letters and digits, single dashes between");
  if (isAgentHandle(b.handle)) return fail("BadInput", "agent- handles are for coding agents");
  if (APP_HANDLES.includes(b.handle)) return fail("HandleTaken", `${b.handle} is the app's own`);
  if (!/^[^@\s]+@[^@\s]+$/.test(email)) return fail("BadInput", "give an email");
  if (await env.DB.prepare("SELECT 1 FROM users WHERE name = ?").bind(b.handle).first()) return fail("HandleTaken", `${b.handle} is taken`);
  await env.DB.prepare("INSERT OR REPLACE INTO handle_grants (handle, email) VALUES (?, ?)").bind(b.handle, email).run();
  return json({ handle: b.handle, email }, 201);
}

/**
 * GET  /api/handle?name=  is it free? {name, ok, why}
 * POST /api/handle {name}  claim it: once per account, six or more characters, for good.
 */
async function handleRoutes(req: Request, env: Env, url: URL) {
  if (req.method === "GET") {
    const name = url.searchParams.get("name") ?? "";
    const why = await unclaimable(env, name);
    return json({ name, ok: !why, why });
  }
  if (req.method !== "POST") return null;
  const a = await account(req, env);
  if (!a) return fail("SignInFirst", "sign in first");
  if (a.handle) return fail("HasHandle", `you're already @${a.handle}`);
  const { name = "" } = await readBody<"name">(req);
  if (typeof name !== "string") return fail("BadInput", "name: lowercase letters and digits, single dashes between");
  const why = await unclaimable(env, name);
  if (why) return fail(why === "taken" ? "HandleTaken" : "BadInput", `@${name}: ${why}`);
  const r = await env.DB.prepare("INSERT OR IGNORE INTO users (name, auth_id, created_at) VALUES (?, ?, ?)").bind(name, a.user.id, Date.now()).run();
  if (!r.meta?.changes) return fail("HandleTaken", `@${name}: taken`);
  return json({ name }, 201);
}

/** /api/session, /api/login and /api/logout (alias mode), and /api/auth/* (Better Auth). */
/** `{tier}` for a person on a paid tier (tiers.ts), to spread into the session. */
const tierStamp = async (env: Env, user: string | null) => { const tier = await tierOf(env, user); return tier ? { tier } : {}; };

export async function identityRoutes(req: Request, env: Env, p: string[]): Promise<Response | null> {
  const grants = await grantRoutes(req, env, p);
  if (grants) return grants;
  if (p[1] === "auth") return accountsOn(env) ? authFor(req, env).handler(req) : fail("NoSuchRoute", "accounts are off; this app uses aliases");
  if (p[1] === "session") {
    // privacy: who to write to about your data, on the #/privacy page. notice: a change to it that's coming.
    const notice = privacyNotice(env.PRIVACY_NOTICE);
    const privacy = { ...(env.PRIVACY_EMAIL ? { privacy: env.PRIVACY_EMAIL } : {}), ...(notice ? { notice } : {}) };
    if (!accountsOn(env)) {
      const user = await aliasSeen(req, env);
      return json({ mode: "alias", user, providers: [], ...(isAdmin(env, user) ? { admin: true } : {}), ...(await tierStamp(env, user)),...(aliasesClosed(env) ? { closed: true } : {}), ...privacy });
    }
    // Signed in but no handle yet: the page asks for one, with a free one to start from.
    const a = await account(req, env);
    const user = a?.handle ?? null;
    // mail: the page offers a reset link. unverified: an email account that hasn't opened its link yet.
    const unverified = mailOn(env) && a && a.user.email && !a.user.emailVerified ? { unverified: a.user.email } : {};
    return json({ mode: "accounts", user, providers: providers(env), ...(isAdmin(env, user) ? { admin: true } : {}), ...(await tierStamp(env, user)),
      ...(mailOn(env) ? { mail: true } : {}), ...unverified, ...privacy,
      // turnstile: the site key for the bot check on sign-up, reset and joining a crew (security.ts).
      ...(turnstileOn(env) ? { turnstile: env.TURNSTILE_SITE_KEY } : {}),
      ...(a && !a.handle ? { pick: { suggest: await suggest(env, a.user), email: a.user.email } } : {}) });
  }
  if (accountsOn(env) && p[1] === "handle") return handleRoutes(req, env, new URL(req.url));
  if (accountsOn(env)) return p[1] === "login" ? fail("NoSuchRoute", "sign in with an account") : null;
  if (p[1] === "login" && req.method === "POST") {
    if (aliasesClosed(env)) return fail("SignInOff", "sign-in is off: this site runs on Cloudflare without BETTER_AUTH_SECRET");
    const { name } = await readBody<"name">(req);
    if (typeof name !== "string" || !NAME.test(name)) return fail("BadInput", "name: lowercase letters and digits, single dashes between");
    if (isAgentHandle(name)) return fail("BadInput", "agent- handles are for coding agents");
    // A deleted account's handle, and @ghost that stands in for them (privacy.ts), stay retired here too.
    if (await retired(env, name)) return fail("HandleTaken", `@${name} was retired when its account was deleted`);
    await env.DB.prepare("INSERT OR IGNORE INTO users (name, created_at) VALUES (?, ?)").bind(name, Date.now()).run();
    return json({ name }, 200, { "set-cookie": `cs_user=${name}; Path=/; SameSite=Lax` });
  }
  if (p[1] === "logout" && req.method === "POST") return json({ ok: true }, 200, { "set-cookie": "cs_user=; Path=/; Max-Age=0; SameSite=Lax" });
  return null;
}

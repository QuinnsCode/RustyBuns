// The token eqosys hands an app at sign-in: a JWT signed by eqosys and checked by the app against the JWKS at
// eqosys's /.well-known/jwks.json, so its server or Durable Object knows who someone is without calling eqosys per
// player. Both halves live here: eqosys signs with `sign` and serves `jwksOf`; an app verifies with `TokenChecker`,
// and its test signs its own with `newKey` and `sign` instead of reaching into eqosys.
//
// Post-quantum (#6958, notes/POST_QUANTUM.md): eqosys signs with an EC P-256 key (EQOSYS_SIGNING_KEY, ES256), an
// ML-DSA-44 key (EQOSYS_PQ_SIGNING_KEY, FIPS 204), or both. With both, the token has four parts, `head.claims.es256.mldsa`,
// and its head says `alg: "ES256+ML-DSA-44"`, `kid` the EC key and `pq` the ML-DSA one. The JWKS says which signatures
// every token must carry (`require`), so while eqosys signs with both an app refuses a token missing either; dropping
// ES256 later is unsetting EQOSYS_SIGNING_KEY and moving it to EQOSYS_PREVIOUS_KEYS until its last token expires.
import { b64url, digest, unb64url } from "./bytes.ts";
import { arr, bool, check, field, int, num, obj, oneOf, opt, str, type Guard, type Of } from "./guard.ts";

/** The most studios a token names: a token travels in a query, so it stays a few KB (TOKEN). */
export const STUDIOS_MAX = 8;

/** What an app keeps of a sign-in: who, the token its Worker checks, and the one-use refresh token beside it. */
export const Login = obj({ name: str(200), email: str(320), token: str(8192), refresh: opt(str(100)) });
/** What is kept of a sign-in between visits (a page's vault, a desktop app's OS store): no access token, which lives in memory for its ten minutes. */
export const KeptLogin = obj({ name: str(200), email: str(320), refresh: opt(str(100)) });
export type KeptLogin = Of<typeof KeptLogin>;
/** The request a desktop host signs a DPoP proof for, with the key it keeps for its page (POST /__rb/login/proof). */
export const ProofAsk = obj({ htm: str(10), url: str(2000) });
export type Login = Of<typeof Login>;

/**
 * What a token says: who, for which app, from where they first came, what they may do, and until when (seconds since the epoch).
 * `email` is empty only on eqosys's own tickets and orders to Qlave (apps/eqosys/src/qollab/qlave.ts), which don't need it.
 * `studios` only on a token for an app that runs per studio (eqosys's APPS `studios`, QView3D's shops): the person's studios and role in each.
 */
export const Claims = obj({
  iss: str(200), aud: str(64), sub: str(200), email: str(320, { min: 0 }), name: str(200), source: str(64),
  access: arr(str(32), 100), iat: num(0, 1e11), exp: num(0, 1e11),
  studios: opt(arr(obj({ id: str(64), name: str(60), role: oneOf(["owner", "admin", "maker"]) }), STUDIOS_MAX)),
});
export type Claims = Of<typeof Claims>;
/** One studio a token names, with the person's role in it. */
export type StudioRole = NonNullable<Claims["studios"]>[number];

const B64 = /^[A-Za-z0-9_-]+$/;
const Coord = str(64, { min: 43, re: B64 });
/** An ML-DSA-44 public key: 1312 bytes, base64url. */
const PqPub = str(1750, { min: 1750, re: B64 });
/** An EC P-256 public key, as the JWKS serves it. */
export const EcJwk = obj({ kty: oneOf(["EC"]), crv: oneOf(["P-256"]), x: Coord, y: Coord, kid: str(64), alg: oneOf(["ES256"]), use: oneOf(["sig"]) });
export type EcJwk = Of<typeof EcJwk>;
/** An ML-DSA-44 public key, as the JWKS serves it (the IETF JOSE draft's `AKP` key type). */
export const PqJwk = obj({ kty: oneOf(["AKP"]), alg: oneOf(["ML-DSA-44"]), pub: PqPub, kid: str(64), use: oneOf(["sig"]) });
export type PqJwk = Of<typeof PqJwk>;
export type PublicJwk = EcJwk | PqJwk;
/** Either kind of public key; its `kty` says which shape it must have. */
export const PublicJwk: Guard<PublicJwk> = (v) => field(v, "kty") === "AKP" ? PqJwk(v) : EcJwk(v);
/** The signatures eqosys can put on a token. */
export const ALGS = ["ES256", "ML-DSA-44"] as const;
export type Alg = typeof ALGS[number];
/** Both at once: the head's `alg` on a four-part token. */
export const HYBRID = "ES256+ML-DSA-44";
/** The public keys, and the signatures every token must carry (when left out: one of each kind of key served). */
export const Jwks = obj({ keys: arr(PublicJwk, 8), require: opt(arr(oneOf(ALGS), 2)) });
export type Jwks = Of<typeof Jwks>;

/** A token as it travels: three base64url parts, or four when it carries both signatures; a few KB at most (an ML-DSA-44 signature is 3227 characters). */
export const TOKEN = /^[A-Za-z0-9_-]{1,2048}\.[A-Za-z0-9_-]{1,2048}\.[A-Za-z0-9_-]{1,3300}(\.[A-Za-z0-9_-]{1,3300})?$/;

export const EC = { name: "ECDSA", namedCurve: "P-256" } as const;
export const SIGN = { name: "ECDSA", hash: "SHA-256" } as const;
const text = new TextEncoder();
const decode = (part: string): unknown => JSON.parse(new TextDecoder().decode(unb64url(part)));
const part = (v: unknown) => b64url(text.encode(JSON.stringify(v)));

/** How long a token is good for, in seconds. */
export const TOKEN_S = 600;

/** What an app learns about a person at handoff from eqosys: what `sign` puts in their token. */
export interface Handoff {
  user: { id: string; email: string; name: string };
  app: string;
  /** The app they first came in through, or "eqosys". */
  source: string;
  access: string[];
  /** For an app that runs per studio: the person's studios (at most STUDIOS_MAX) and their role in each. */
  studios?: StudioRole[];
}

const PrivateJwk = obj({ kty: oneOf(["EC"]), crv: oneOf(["P-256"]), x: Coord, y: Coord, d: Coord });
/** An ML-DSA-44 private key as EQOSYS_PQ_SIGNING_KEY holds it: the 32-byte seed (`priv`) and the public key it makes. */
const PqPrivateJwk = obj({ kty: oneOf(["AKP"]), alg: oneOf(["ML-DSA-44"]), pub: PqPub, priv: str(43, { min: 43, re: B64 }) });

/** The only bindings signing reads, so a test or another app's harness can sign with just a key. */
export interface Signer {
  /** An EC P-256 private JWK (newKey): signs ES256. */
  EQOSYS_SIGNING_KEY?: string;
  /** An ML-DSA-44 private JWK (newPqKey): signs ML-DSA-44. With both set, every token carries both signatures. */
  EQOSYS_PQ_SIGNING_KEY?: string;
  /** Rotation: a JSON array of the retired keys' JWKs (public or private, either kind), still served in the JWKS so tokens they signed verify until they expire. */
  EQOSYS_PREVIOUS_KEYS?: string;
}

/** ML-DSA-44, loaded the first time a token is signed or checked with it, so a page that only peeks never downloads it. */
const mlDsa = () => import("@noble/post-quantum/ml-dsa.js").then((m) => m.ml_dsa44);
/** A key's id: its public half's hash, so a new key gets a new kid without anyone picking one. */
const kidOf = async (pub: string) => b64url(await digest(pub)).slice(0, 16);

interface EcKey { priv: CryptoKey; pub: EcJwk }
interface PqKey { secret: Uint8Array; pub: PqJwk }
const ecKeys = new Map<string, Promise<EcKey | null>>(), pqKeys = new Map<string, Promise<PqKey | null>>();
const once = <T>(cache: Map<string, Promise<T | null>>, raw: string | undefined, make: (parsed: unknown) => Promise<T | null>): Promise<T | null> => {
  if (!raw) return Promise.resolve(null);
  let got = cache.get(raw);
  if (!got) {
    got = (async () => { try { return await make(JSON.parse(raw)); } catch { return null; } })();
    cache.set(raw, got);
  }
  return got;
};

/** The EC signing key from EQOSYS_SIGNING_KEY, or null when it is unset or isn't an EC P-256 private JWK. */
const ecKeyOf = (conf: Signer) => once<EcKey>(ecKeys, conf.EQOSYS_SIGNING_KEY, async (parsed) => {
  const jwk = check(PrivateJwk, parsed);
  if (!jwk) return null;
  const priv = await crypto.subtle.importKey("jwk", jwk, EC, false, ["sign"]);
  return { priv, pub: { kty: "EC", crv: "P-256", x: jwk.x, y: jwk.y, kid: await kidOf(`${jwk.x}.${jwk.y}`), alg: "ES256", use: "sig" } };
});

/** The ML-DSA signing key from EQOSYS_PQ_SIGNING_KEY, or null when it is unset, isn't an ML-DSA-44 private JWK, or its seed doesn't make its `pub`. */
const pqKeyOf = (conf: Signer) => once<PqKey>(pqKeys, conf.EQOSYS_PQ_SIGNING_KEY, async (parsed) => {
  const jwk = check(PqPrivateJwk, parsed);
  const seed = jwk && unb64url(jwk.priv);
  if (!jwk || seed?.length !== 32) return null;
  const pair = (await mlDsa()).keygen(seed);
  if (b64url(pair.publicKey) !== jwk.pub) return null;
  return { secret: pair.secretKey, pub: { kty: "AKP", alg: "ML-DSA-44", pub: jwk.pub, kid: await kidOf(jwk.pub), use: "sig" } };
});

/** A fresh EC P-256 private JWK, as EQOSYS_SIGNING_KEY wants it (eqosys's scripts/keygen.ts, its dev server's throwaway, and tests). */
export async function newKey(): Promise<string> {
  const pair = await crypto.subtle.generateKey(EC, true, ["sign", "verify"]);
  const { kty, crv, x, y, d } = await crypto.subtle.exportKey("jwk", pair.privateKey);
  return JSON.stringify({ kty, crv, x, y, d });
}

/** A fresh ML-DSA-44 private JWK, as EQOSYS_PQ_SIGNING_KEY wants it (`keygen.ts --pq`, the dev server, tests). */
export async function newPqKey(): Promise<string> {
  const seed = crypto.getRandomValues(new Uint8Array(32));
  return JSON.stringify({ kty: "AKP", alg: "ML-DSA-44", pub: b64url((await mlDsa()).keygen(seed).publicKey), priv: b64url(seed) });
}

const RetiredEc = obj({ kty: oneOf(["EC"]), crv: oneOf(["P-256"]), x: Coord, y: Coord });
const RetiredPq = obj({ kty: oneOf(["AKP"]), alg: oneOf(["ML-DSA-44"]), pub: PqPub });

/** A retired key's public half; its kid is the public half's hash, so it matches what that key signed with. */
async function retired(raw: unknown): Promise<PublicJwk | null> {
  const pq = check(RetiredPq, raw);
  if (pq) return { kty: "AKP", alg: "ML-DSA-44", pub: pq.pub, kid: await kidOf(pq.pub), use: "sig" };
  const ec = check(RetiredEc, raw);
  return ec && { kty: "EC", crv: "P-256", x: ec.x, y: ec.y, kid: await kidOf(`${ec.x}.${ec.y}`), alg: "ES256", use: "sig" };
}

/** The public halves, for /.well-known/jwks.json: the signing keys first, then the retired ones (at most 8 in all), and the signatures every token must carry. */
export const jwksOf = async (conf: Signer): Promise<Jwks> => {
  const ec = await ecKeyOf(conf), pq = await pqKeyOf(conf);
  const out: PublicJwk[] = [...(ec ? [ec.pub] : []), ...(pq ? [pq.pub] : [])];
  let list: unknown = [];
  try { list = JSON.parse(conf.EQOSYS_PREVIOUS_KEYS ?? "[]"); } catch { /* not JSON: no retired keys */ }
  if (Array.isArray(list)) for (const raw of list) {
    const pub = await retired(raw);
    if (pub && !out.some((o) => o.kid === pub.kid) && out.length < 8) out.push(pub);
  }
  const require: Alg[] = [...(ec ? ["ES256" as const] : []), ...(pq ? ["ML-DSA-44" as const] : [])];
  return require.length ? { keys: out, require } : { keys: out };
};

/** The signing algorithms eqosys's OpenID discovery names: what its id_tokens carry with the keys it has now. */
export async function algsOf(conf: Signer): Promise<string[]> {
  const ec = await ecKeyOf(conf), pq = await pqKeyOf(conf);
  return ec && pq ? [HYBRID] : ec ? ["ES256"] : pq ? ["ML-DSA-44"] : [];
}

/**
 * Extras a token may carry beyond the claims: OpenID's (the client's nonce, whether the email is known to be theirs),
 * a one-use ticket's (a Qlave voice ticket's `room` and its `jti`, apps/eqosys/QLAVE.md), and a party's start ticket's `room` and `seat`.
 */
export interface IdExtras { nonce?: string; email_verified?: boolean; room?: string; jti?: string; seat?: number }

/** `who` as a token for their app, good for TOKEN_S seconds; null with no signing key. `extras` make it an OpenID id_token; `life` is seconds. */
export async function sign(conf: Signer, iss: string, who: Handoff, now = Date.now(), extras: IdExtras = {}, life = TOKEN_S): Promise<string | null> {
  const ec = await ecKeyOf(conf), pq = await pqKeyOf(conf);
  if (!ec && !pq) return null;
  const iat = Math.floor(now / 1000);
  const claims: Claims & IdExtras = { iss, aud: who.app, sub: who.user.id, email: who.user.email, name: who.user.name, source: who.source, access: who.access, iat, exp: iat + life, ...(who.studios ? { studios: who.studios } : {}), ...extras };
  const top = ec && pq ? { alg: HYBRID, typ: "JWT", kid: ec.pub.kid, pq: pq.pub.kid } : ec ? { alg: "ES256", typ: "JWT", kid: ec.pub.kid } : { alg: "ML-DSA-44", typ: "JWT", kid: pq!.pub.kid };
  const head = `${part(top)}.${part(claims)}`, msg = text.encode(head);
  const sigs = [
    ...(ec ? [b64url(new Uint8Array(await crypto.subtle.sign(SIGN, ec.priv, msg)))] : []),
    ...(pq ? [b64url((await mlDsa()).sign(msg, pq.secret))] : []),
  ];
  return [head, ...sigs].join(".");
}

/** What a token says, before anything is checked: for which app, who, until when. A page reads its own token this way. */
export function peek(token: string): Claims | null {
  try { return check(Claims, decode(token.split(".")[1] ?? "")); } catch { return null; }
}

/** The app a token says it is for, before anything is checked: which `aud` to verify it against. */
export const audOf = (token: string): string | null => peek(token)?.aud ?? null;

const Head = obj({ alg: oneOf(["ES256", "ML-DSA-44", HYBRID]), kid: str(64), pq: opt(str(64)) });
type Head = Of<typeof Head>;
/** Which key signed each signature a token's head names, in the order the signatures follow it. */
const signersOf = (head: Head): { alg: Alg; kid: string }[] | null =>
  head.alg === HYBRID ? (head.pq ? [{ alg: "ES256", kid: head.kid }, { alg: "ML-DSA-44", kid: head.pq }] : null) : [{ alg: head.alg, kid: head.kid }];
const headOf = (token: string): Head | null => { try { return check(Head, decode(token.split(".")[0] ?? "")); } catch { return null; } };

/** Whether `jwk` signed `sig` over `msg`. */
async function signedBy(jwk: PublicJwk, sig: Uint8Array<ArrayBuffer>, msg: Uint8Array<ArrayBuffer>): Promise<boolean> {
  if (jwk.kty === "AKP") return (await mlDsa()).verify(sig, msg, unb64url(jwk.pub));
  const pub = await crypto.subtle.importKey("jwk", { kty: jwk.kty, crv: jwk.crv, x: jwk.x, y: jwk.y }, EC, false, ["verify"]);
  return crypto.subtle.verify(SIGN, pub, sig, msg);
}

/**
 * What an app runs on a token: its claims when `jwks`' keys signed it, with every signature `jwks` requires, for `aud`, from
 * `iss`, and not yet expired; else null. Fetch the JWKS once and keep it a few minutes; a kid it doesn't know means fetch again.
 */
export async function verify(token: string, jwks: Jwks, want: { iss: string; aud: string }, now = Date.now()): Promise<Claims | null> {
  const [h, p, ...sigs] = token.split(".");
  if (!h || !p) return null;
  try {
    const head = check(Head, decode(h));
    const signers = head && signersOf(head);
    if (!signers || sigs.length !== signers.length) return null;
    const need = jwks.require ?? ALGS.filter((a) => jwks.keys.some((k) => k.alg === a));
    if (need.some((a) => !signers.some((s) => s.alg === a))) return null;
    const msg = text.encode(`${h}.${p}`);
    for (const [i, s] of signers.entries()) {
      const jwk = jwks.keys.find((k) => k.kid === s.kid && k.alg === s.alg);
      if (!jwk || !await signedBy(jwk, unb64url(sigs[i] ?? ""), msg)) return null;
    }
    const claims = check(Claims, decode(p));
    const at = now / 1000;
    return claims && claims.iss === want.iss && claims.aud === want.aud && claims.exp > at && claims.iat <= at + 60 ? claims : null;
  } catch { return null; }
}

/** How long a fetched JWKS is trusted before it is fetched again, and the least time between two fetches. */
export const JWKS_KEEP_MS = 5 * 60_000, JWKS_RETRY_MS = 30_000;

/**
 * An app's side of eqosys: `check(token)` answers who it says, with the JWKS fetched from eqosys once and kept a
 * few minutes. A key id it doesn't know fetches again (eqosys rotated its key), at most every JWKS_RETRY_MS, so a
 * flood of bad tokens is one request. One per Worker isolate or process; `eqosys` is its origin, `app` the id in APPS.
 */
export class TokenChecker {
  private jwks: Jwks = { keys: [] };
  private fetchedAt = -Infinity;
  private loading: Promise<Jwks> | null = null;

  constructor(readonly eqosys: string, readonly app: string, private readonly get: (url: string) => Promise<Response> = (u) => fetch(u)) {}

  /** The claims when eqosys signed `token` for this app and it hasn't expired; null for anything else. */
  async check(token: string, now = Date.now()): Promise<Claims | null> {
    if (!TOKEN.test(token)) return null;
    const want = { iss: this.eqosys, aud: this.app };
    const head = headOf(token), signers = head && signersOf(head);
    if (!signers) return null;
    const stale = now - this.fetchedAt > JWKS_KEEP_MS, unknown = signers.some((s) => !this.jwks.keys.some((k) => k.kid === s.kid));
    if ((stale || unknown) && now - this.fetchedAt > JWKS_RETRY_MS) await this.load(now);
    return verify(token, this.jwks, want, now);
  }

  private load(now: number): Promise<Jwks> {
    this.loading ??= (async () => {
      try {
        const res = await this.get(`${this.eqosys}/.well-known/jwks.json`);
        const got = res.ok ? check(Jwks, await res.json().catch(() => null)) : null;
        if (got) this.jwks = got;
      } catch { /* keep what we had: an eqosys that is down shouldn't log everyone out at once */ }
      this.fetchedAt = now;
      this.loading = null;
      return this.jwks;
    })();
    return this.loading;
  }
}

/** A guest's id: what their browser made, 8-64 safe characters and never a colon, so nobody can spell an eqosys id ("eq:..."). */
export const UID = /^[A-Za-z0-9_-]{8,64}$/;

/** Who a request is from, as the edge decides it: the id and name the game's World sees. */
export interface Who { uid: string; name: string }

const checkers = new Map<string, TokenChecker>();
/** One checker per isolate for each eqosys origin and app, so the JWKS is fetched once and shared by every request. `get` stands in for fetch in tests. */
export function checkerFor(eqosys: string, app: string, get?: (url: string) => Promise<Response>): TokenChecker {
  const origin = new URL(eqosys).origin, key = `${origin} ${app}`;
  let c = checkers.get(key);
  if (!c) { c = new TokenChecker(origin, app, get); checkers.set(key, c); }
  return c;
}

const clean = (s: string | null, max: number) => (s ?? "").replace(/\p{C}/gu, "").trim().slice(0, max);

/** Where a game's edge checks who someone is: its id in eqosys's APPS, the eqosys origin (EQOSYS_URL, else the live one), and the name for someone who gave none. */
export interface Door { app: string; eqosys: string; fallbackName: string; get?: (url: string) => Promise<Response> }

/** A service binding to eqosys's Worker (`EQOSYS: { type: "service", app: "eqosys", optional: true }`). */
export interface EqosysBinding { fetch(url: string, init?: RequestInit): Promise<Response> }

/**
 * Where a Worker reaches eqosys: its origin (EQOSYS_URL, else `live`), and `get`, which asks over the EQOSYS
 * binding instead of the public internet. `get` is there only for the live origin: the binding is that eqosys,
 * so an EQOSYS_URL naming another one is fetched as written.
 */
export function eqosysAt(env: { EQOSYS_URL?: string; EQOSYS?: EqosysBinding }, live: string): { eqosys: string; get?: EqosysBinding["fetch"] } {
  const eqosys = (env.EQOSYS_URL || live).replace(/\/$/, ""), bound = env.EQOSYS;
  return bound && eqosys === live ? { eqosys, get: (url, init) => bound.fetch(url, init) } : { eqosys };
}

/** What eqosys's /oauth/token answers for a code (apps/eqosys/src/oauth.ts). */
const Traded = obj({ access_token: str(8192), id_token: opt(str(8192)), refresh_token: opt(str(100)), token_type: opt(str(40)), expires_in: opt(num(0, 1e9)), scope: opt(str(1000, { min: 0 })) });
/** What eqosys's /oauth/userinfo answers: who, and whether eqosys has seen them prove the email. */
export const EqosysUser = obj({ sub: str(200), email: str(320), email_verified: opt(bool()), name: opt(str(200, { min: 0 })) });

/**
 * "Sign in with eqosys" for a site with its own accounts (Better Auth's `genericOAuth` config, less `providerId` and
 * `clientId`): eqosys as an OpenID provider, this site a public client (`client` in eqosys's APPS, PKCE, no secret).
 * The endpoints are written out, not discovered, so building it fetches nothing; trading the code and reading
 * userinfo go through `at.get` (`eqosysAt`), over the EQOSYS binding when there is one. Who it is comes from
 * userinfo, which says live whether the email is verified. `offline` asks for a refresh token too (`offline_access`), for a
 * site that acts on eqosys for the person after they leave (codeSplitter filling in a game's listing on its first deploy).
 */
export function eqosysSignIn(at: { eqosys: string; get?: EqosysBinding["fetch"] }, client: string, o: { offline?: boolean } = {}) {
  const base = at.eqosys.replace(/\/+$/, ""), get = at.get ?? ((url: string, init?: RequestInit) => fetch(url, init));
  return {
    authorizationUrl: `${base}/oauth/authorize`,
    tokenUrl: `${base}/oauth/token`,
    userInfoUrl: `${base}/oauth/userinfo`,
    tokenEndpointAuth: { method: "none" as const },
    scopes: ["openid", "email", "profile", ...(o.offline ? ["offline_access"] : [])],
    pkce: true,
    async getToken({ code, redirectURI, codeVerifier }: { code: string; redirectURI: string; codeVerifier?: string | undefined }) {
      const body = new URLSearchParams({ grant_type: "authorization_code", code, redirect_uri: redirectURI, client_id: client, ...(codeVerifier ? { code_verifier: codeVerifier } : {}), ...(o.offline ? { scope: "openid email profile offline_access" } : {}) });
      const r = await get(`${base}/oauth/token`, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded", accept: "application/json" }, body });
      const t = r.ok ? check(Traded, await r.json().catch(() => null)) : null;
      if (!t) throw new Error(`eqosys refused the code (${r.status})`);
      return {
        accessToken: t.access_token, idToken: t.id_token, refreshToken: t.refresh_token, tokenType: t.token_type,
        accessTokenExpiresAt: t.expires_in ? new Date(Date.now() + t.expires_in * 1000) : undefined, scopes: t.scope ? t.scope.split(" ") : [],
      };
    },
    async getUserInfo(tokens: { accessToken?: string | undefined }) {
      const r = await get(`${base}/oauth/userinfo`, { headers: { authorization: `Bearer ${tokens.accessToken ?? ""}` } });
      const u = r.ok ? check(EqosysUser, await r.json().catch(() => null)) : null;
      return u && { id: u.sub, email: u.email, emailVerified: u.email_verified === true, name: u.name || u.email.split("@")[0]! };
    },
  };
}

/** A fresh token for `client` from a refresh token eqosys gave it (one use: keep the new one it answers with), or null when eqosys says no. */
export async function eqosysRefresh(at: { eqosys: string; get?: EqosysBinding["fetch"] }, client: string, refresh: string) {
  const base = at.eqosys.replace(/\/+$/, ""), get = at.get ?? ((url: string, init?: RequestInit) => fetch(url, init));
  const body = new URLSearchParams({ grant_type: "refresh_token", refresh_token: refresh, client_id: client });
  const r = await get(`${base}/oauth/token`, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded", accept: "application/json" }, body }).catch(() => null);
  const t = r?.ok ? check(Traded, await r.json().catch(() => null)) : null;
  return t && { accessToken: t.access_token, refreshToken: t.refresh_token ?? null, expiresAt: Date.now() + (t.expires_in ?? TOKEN_S) * 1000 };
}

/** codeSplitter's id in eqosys's APPS: the one app whose token may fill in a studio's game after its first real deploy. */
export const CODESPLITTER_APP = "codesplitter";
/** A codeSplitter repo as "owner/name". */
const RepoSlug = str(140, { re: /^[\w-]+(\.[\w-]+)*\/[\w-]+(\.[\w-]+)*$/ });
/**
 * A starter game's first real deploy, as codeSplitter reports it to eqosys for its maker (`eq_listing_ship`, with the maker's
 * token for codeSplitter): the listing's id, the address it went out to (its origin, filled in while the listing has none),
 * what went out (the Ship door's row), and the codeSplitter `repo` it came from (left out by a codeSplitter older than it). Both ends
 * read it through this one guard.
 */
export const ListingShip = obj({ id: str(40, { min: 3, re: /^[a-z0-9]+(-[a-z0-9]+)*$/ }), origin: str(200, { re: /^https:\/\/[^\s/?#]+$/ }), stage: str(32, { min: 1 }), version: str(64, { min: 1 }), repo: opt(RepoSlug) });
export type ListingShip = Of<typeof ListingShip>;
/** What codeSplitter tells eqosys of a game that plays from its repo, before any deploy (`POST /api/tools/eq_listing_play`): the listing's id and the public repo. */
export const ListingPlay = obj({ id: str(40, { min: 3, re: /^[a-z0-9]+(-[a-z0-9]+)*$/ }), repo: RepoSlug });
export type ListingPlay = Of<typeof ListingPlay>;

/**
 * A game Worker's door: the player behind `url`'s query. A `token` eqosys signed for this app makes them
 * "eq:" + their eqosys id under the token's name (any name in the query doesn't count); anyone else is a guest
 * with the `uid` their browser made and the name they typed. A token that doesn't check out is a 401, a missing
 * or bad uid a 400. The Worker alone decides the id and name, so a client can't play as someone else.
 */
export async function whoIs(url: URL, door: Door): Promise<Who | Response> {
  const token = url.searchParams.get("token");
  if (token !== null) {
    const claims = await checkerFor(door.eqosys, door.app, door.get).check(token);
    if (!claims) return new Response("sign in again", { status: 401 });
    return { uid: `eq:${claims.sub}`, name: clean(claims.name, 24) || door.fallbackName };
  }
  const uid = url.searchParams.get("uid") ?? "";
  if (!UID.test(uid)) return new Response("bad player id", { status: 400 });
  return { uid, name: clean(url.searchParams.get("name"), 24) || door.fallbackName };
}

/**
 * A Qollab party's start ticket (apps/eqosys/src/qollab/party.ts): handed to each member on start, it says eqosys saw
 * this account in the party that started `room`, in `seat`. Its audience is `start:<app>`, never the app's own, so it is
 * no login for the game and a login is no ticket. A game's Worker checks one with `startTicket`.
 */
export const startAud = (app: string) => `start:${app}`;
/** How long a start ticket is good for, in seconds: the time to go from the lobby to the game's room, with room to spare. */
export const START_S = 600;

const StartExtras = obj({ room: str(64, { min: 1 }), seat: int(0, 1000) });
/** What a start ticket vouches for, once checked. */
export interface StartTicket { sub: string; room: string; seat: number }

/** `ticket`'s room and seat, when eqosys at `eqosys` signed it for a start in `app` and it hasn't run out; else null. */
export async function startTicket(eqosys: string, app: string, ticket: string, get?: (url: string) => Promise<Response>, now = Date.now()): Promise<StartTicket | null> {
  const claims = await checkerFor(eqosys, startAud(app), get).check(ticket, now);
  if (!claims) return null;
  try {
    const extras = check(StartExtras, decode(ticket.split(".")[1] ?? ""));
    return extras && { sub: claims.sub, room: extras.room, seat: extras.seat };
  } catch { return null; }
}

// DPoP (RFC 9449): a page proves it holds the key a refresh token was bound to. The key is made non-extractable, so a
// script that reads the page's storage gets a refresh token it can't spend anywhere else.

/** A DPoP proof's public key: an EC P-256 JWK with only the fields a thumbprint reads. */
const DpopJwk = obj({ kty: oneOf(["EC"]), crv: oneOf(["P-256"]), x: Coord, y: Coord });
const DpopHead = obj({ typ: oneOf(["dpop+jwt"]), alg: oneOf(["ES256"]), jwk: DpopJwk });
const DpopClaims = obj({ jti: str(64, { min: 16 }), htm: str(10), htu: str(2000), iat: num(0, 1e11) });
/** How far a proof's `iat` may sit from the server's clock, in seconds. */
export const DPOP_SKEW_S = 300;

/** The RFC 7638 thumbprint of a public key: what a bound refresh token remembers (`jkt`). */
export const thumbprint = async (jwk: { crv: string; kty: string; x: string; y: string }): Promise<string> =>
  b64url(await digest(JSON.stringify({ crv: jwk.crv, kty: jwk.kty, x: jwk.x, y: jwk.y })));

/** The URL as a proof names it: no query, no fragment. */
const htuOf = (url: string): string => { const u = new URL(url); return `${u.origin}${u.pathname}`; };

/** A proof that the holder of `key` sends this request (`DPoP` header). The private key never needs to be extractable. */
export async function dpopProof(key: CryptoKeyPair, htm: string, url: string, now = Date.now()): Promise<string> {
  const pub = await crypto.subtle.exportKey("jwk", key.publicKey);
  const jwk = DpopJwk({ kty: pub.kty, crv: pub.crv, x: pub.x, y: pub.y });
  const enc = (v: unknown) => b64url(text.encode(JSON.stringify(v)));
  const body = `${enc({ typ: "dpop+jwt", alg: "ES256", jwk })}.${enc({ jti: b64url(crypto.getRandomValues(new Uint8Array(16))), htm, htu: htuOf(url), iat: Math.floor(now / 1000) })}`;
  return `${body}.${b64url(new Uint8Array(await crypto.subtle.sign(SIGN, key.privateKey, text.encode(body))))}`;
}

/** The thumbprint of the key that signed `proof` for this method and URL, or null for a proof that is missing, late, for another request or forged. */
export async function checkDpop(proof: string | null, htm: string, url: string, now = Date.now()): Promise<string | null> {
  const [h, p, s, extra] = (proof ?? "").split(".");
  if (!h || !p || !s || extra !== undefined) return null;
  try {
    const head = check(DpopHead, decode(h)), claims = check(DpopClaims, decode(p));
    if (!head || !claims || claims.htm !== htm || claims.htu !== htuOf(url) || Math.abs(claims.iat - now / 1000) > DPOP_SKEW_S) return null;
    const pub = await crypto.subtle.importKey("jwk", head.jwk, EC, false, ["verify"]);
    return await crypto.subtle.verify(SIGN, pub, unb64url(s), text.encode(`${h}.${p}`)) ? thumbprint(head.jwk) : null;
  } catch { return null; }
}

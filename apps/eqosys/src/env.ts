// The Worker's bindings as the app sees them, and the helpers every route uses.
import type { Hubs } from "./qollab/hub.ts";
import type { Parties } from "./qollab/party.ts";
import type { Spaces } from "./qollab/space.ts";
import type { Vaults } from "./vault.ts";
import type { WorkerLoaderLike } from "./codemode.ts";
import type { Browse, BrowserWorker } from "./browse.ts";
export interface D1Statement {
  bind(...values: unknown[]): D1Statement;
  first<T = unknown>(column?: string): Promise<T | null>;
  all<T = unknown>(): Promise<D1Result<T>>;
  run(): Promise<unknown>;
}
/** What a D1 query hands back: its rows, and what a write changed. */
export type D1Result<T> = { results: T[]; meta: { changes: number; last_row_id: number } };
/** The part of the D1 binding this app calls, and better-auth too (it wants `exec` and `batch`). */
export interface D1 { prepare(sql: string): D1Statement; batch<T = unknown>(stmts: D1Statement[]): Promise<D1Result<T>[]>; exec(sql: string): Promise<unknown> }
/** The part of an R2 bucket a space's files use (qollab/space.ts). */
export interface Bucket {
  put(key: string, value: ArrayBuffer, o?: { httpMetadata?: { contentType?: string } }): Promise<unknown>;
  get(key: string): Promise<{ body: ReadableStream; size: number; httpMetadata?: { contentType?: string } } | null>;
  delete(keys: string | string[]): Promise<void>;
}
/** A service binding to another Worker. */
export interface Fetcher { fetch(req: Request | string, init?: RequestInit): Promise<Response> }

export interface Env {
  DB: D1;
  /** Workers Rate Limiting for sign-in: 20 a minute per IP. Absent locally. */
  AUTH_LIMIT?: { limit(o: { key: string }): Promise<{ success: boolean }> };
  /** Signs sessions. Without it nobody signs in (every sign-in route answers 503). */
  BETTER_AUTH_SECRET?: string;
  BETTER_AUTH_URL?: string;
  /** The one account that sees everyone and grants access. Optional. */
  SUPER_ADMIN_EMAIL?: string;
  /** Social sign-in, on when both halves of a provider are set (auth.ts). */
  GITHUB_CLIENT_ID?: string;
  GITHUB_CLIENT_SECRET?: string;
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  /** Sign in with Apple: the Services ID, the client-secret JWT `bun scripts/apple-secret.ts` makes (good six months), and the app's bundle id for native sign-in. */
  APPLE_CLIENT_ID?: string;
  APPLE_CLIENT_SECRET?: string;
  APPLE_APP_BUNDLE_ID?: string;
  /** Signs the tokens /api/exchange hands apps: one EC P-256 private JWK (`sign` in @rustybuns/util/token). Without it, no token. */
  EQOSYS_SIGNING_KEY?: string;
  /** Signs the tokens with ML-DSA-44 too (post-quantum, #6958): one ML-DSA-44 private JWK (`newPqKey`). With both keys set, every token carries both signatures and apps refuse one missing either. */
  EQOSYS_PQ_SIGNING_KEY?: string;
  /** After a rotation: the retired keys' JWKs as a JSON array, still served in the JWKS until their tokens have expired. */
  EQOSYS_PREVIOUS_KEYS?: string;
  /** "1" lets a registered app's return URL be on localhost, 127.0.0.1 or [::1], for developing it locally. Off in production. */
  LOOPBACK_RETURNS?: string;
  /** Where this eqosys sends a maker to make their game: the codeSplitter New game and Make open. The live one when unset; `bun run dev` reads
   *  VITE_CODESPLITTER_URL, so a codeSplitter on this machine can be the one (notes/FULL_CIRCLE.md, "Walk it on this machine"). */
  CODESPLITTER_URL?: string;
  /** A fine-grained GitHub token that may only write issues on the RustyBuns repo: what reports are filed with (reports.ts). Without it, /api/report answers 503. */
  GITHUB_REPORT_TOKEN?: string;
  /** The owner's ntfy topic URL (https://ntfy.sh/<a long private topic>): an event's first report is pushed there (event-reports.ts). Unset, nothing is. */
  ALERT_NTFY?: string;
  /** Workers Rate Limiting for reports: a few a minute per IP, ahead of the per-account count. Absent locally. */
  REPORT_LIMIT?: { limit(o: { key: string }): Promise<{ success: boolean }> };
  /** Workers Rate Limiting for eq_execute: 10 programs a minute per account. Absent locally. */
  EXEC_LIMIT?: { limit(o: { key: string }): Promise<{ success: boolean }> };
  /** Workers Rate Limiting for the visit beacon: 30 a minute per IP. Absent locally. */
  VISIT_LIMIT?: { limit(o: { key: string }): Promise<{ success: boolean }> };
  /** One Durable Object a person: friends, presence and notifications (hub.ts). */
  HUB?: Hubs;
  /** Dynamic Workers that run an agent's program over the eq_ tools (codemode.ts). Without it eq_execute answers 503. */
  LOADER?: WorkerLoaderLike;
  /** One Durable Object a party: the lobby players meet in, by room code (party.ts). */
  PARTY?: Parties;
  /** One Durable Object a person, in the EU's jurisdiction for Europeans: the key their saves are sealed with, consents, requests (vault.ts). Without it saves are kept unsealed. */
  VAULT?: Vaults;
  /** One Durable Object a space: its channels, their messages and who is online (space.ts). */
  SPACE?: Spaces;
  /** The files posted in spaces' channels (space.ts), Qollab's R2 bucket. Unset, posting a file answers 503. */
  FILES?: Bucket;
  /** eqosys's binding to Qollab's own Worker (apps/qollab): every Qollab path goes there. Unset (tests, the desktop), qollab/ runs in this Worker. */
  QOLLAB?: Fetcher;
  /** The outside web for a studio game's review checks (checks.ts). Unset, the global fetch; tests set it so no check leaves the machine. */
  OUTBOUND?: Fetcher;
  /** Cloudflare Browser Run: runs a game's page for the `runs` and `answers` review checks (browse.ts). Unset, those two are left out. */
  BROWSER?: BrowserWorker;
  /** Stands in for BROWSER in tests: what running a page in a browser saw (browse.ts `Browse`). */
  PAGE_RUN?: Browse;
  /** Qollab's binding back to eqosys: its public keys, so Qollab checks a token without holding a signing key for it (door.ts). */
  EQOSYS?: Fetcher;
  /** Qlave, which carries voice channels' audio (qlave.ts, QLAVE.md). Unset is https://qlave.dev. */
  QLAVE_URL?: string;
  /** Shared with Qlave: the HMAC key on its POST /q/qlave/roster of who is in each voice room. Unset, every roster is 401. */
  QLAVE_ROSTER_SECRET?: string;
  /** Shared with whoever deploys: the HMAC key on POST /api/deploys, the Ship door's reports (deploys.ts). Unset, every report is 503. */
  DEPLOY_REPORT_KEY?: string;
}

/** Loopback returns, for developing an app on this machine (LOOPBACK_RETURNS). */
export const loopbackOn = (conf: { LOOPBACK_RETURNS?: string }) => conf.LOOPBACK_RETURNS === "1";

export const NAME = "eqosys";
export const VERSION = "0.0.1";

/** A JSON reply nobody caches: accounts are one person's. */
export { privateJson as json } from "@rustybuns/util/http";
export { b64url, digest, sha256 } from "@rustybuns/util/bytes";

/** A write from another site while a cookie is riding along: refuse it. */
export function crossSite(req: Request, conf: Env): boolean {
  if (req.method === "GET" || req.method === "HEAD") return false;
  const origin = req.headers.get("origin");
  const ours = new Set([new URL(req.url).origin, ...(conf.BETTER_AUTH_URL ? [new URL(conf.BETTER_AUTH_URL).origin] : [])]);
  return origin ? !ours.has(origin) : req.headers.get("sec-fetch-site") === "cross-site";
}

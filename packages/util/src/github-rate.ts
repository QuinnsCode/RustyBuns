// GitHub's hourly budgets, and gh's rate-limit refusal told apart from other failures (#6999).
//
// The account has 5000 REST calls an hour, shared by every agent, the office and the merge trains. When they run
// out, every REST-backed `gh` call fails with "API rate limit exceeded" until the reset. That is a wait, not a
// failure: a tool reads when the budget comes back (`gh api rate_limit`, which costs nothing) and carries on.
import { check, num, obj, opt, type Of } from "./guard.ts";

const Bucket = obj({ limit: num(0, Infinity), used: num(0, Infinity), remaining: num(0, Infinity), reset: num(0, Infinity) });
const RateLimit = obj({ resources: obj({ core: Bucket, graphql: opt(Bucket), search: opt(Bucket), code_search: opt(Bucket) }) });
export type Bucket = Of<typeof Bucket>;
export interface Rate { core: Bucket; graphql?: Bucket; search?: Bucket }

/** `gh api rate_limit`'s answer as its buckets (`reset` in epoch seconds), or undefined when it is something else. */
export function parseRate(json: string): Rate | undefined {
  let v: unknown;
  try { v = JSON.parse(json); } catch { return undefined; }
  const r = check(RateLimit, v)?.resources;
  return r ? { core: r.core, graphql: r.graphql, search: r.code_search ?? r.search } : undefined;
}

/** gh's words for a rate-limit refusal, REST ("API rate limit exceeded"), GraphQL ("API rate limit already exceeded") or the secondary limit. */
export const rateLimited = (text: string) => /\b(API rate limit (already )?exceeded|secondary rate limit)/i.test(text);

/** How long to wait when the budget can't be read or none is empty (a secondary limit): GitHub asks for a minute. */
export const LIMIT_PAUSE_MS = 60_000;

/** When GitHub takes calls again, in epoch ms: the latest reset of an empty bucket, read with the free `gh api rate_limit`. */
export async function limitedUntil(gh: (args: string[]) => Promise<string>, now = Date.now()): Promise<number> {
  const rate = parseRate(await gh(["api", "rate_limit"]).catch(() => ""));
  const empty = [rate?.core, rate?.graphql, rate?.search].flatMap((b) => (b && b.remaining === 0 ? [b.reset * 1000] : []));
  const at = Math.max(0, ...empty);
  return at > now ? at : now + LIMIT_PAUSE_MS;
}

/** `HH:MM UTC` of an epoch-ms time, for "rate limited until 12:15 UTC". */
export const hhmm = (ms: number) => `${new Date(ms).toISOString().slice(11, 16)} UTC`;

/** gh's words when it never reached GitHub (no network, a dead proxy, DNS, a refused or timed-out connection), told
 * apart from GitHub's own "no" (`HTTP 404`, "Could not resolve to a PullRequest"): that one is an answer (#7067). */
export const unreachable = (text: string) => /error connecting to|could not resolve host|no such host|dial tcp|proxyconnect|connection refused|network is unreachable|i\/o timeout|TLS handshake timeout|context deadline exceeded/i.test(text);

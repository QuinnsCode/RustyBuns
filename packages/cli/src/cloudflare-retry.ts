// Cloudflare takes 1,200 API calls per 5 minutes per user, dashboard and every token together, and past that refuses
// all of them for the next 5 minutes. Its SDK gives a refused call about 20 seconds, so a deploy that met the limit
// died halfway. The generated stack hands the SDK this policy instead: a rate-limited call waits the block out.
// No imports: the stack can't reach the SDK's own (it isn't the app's dependency), so its error marks are read by key.

declare const console: { warn(line: string): void };

const RETRYABLE = "@distilled.cloud/error/retryable";
const CATEGORIES = "@distilled.cloud/error/categories";
const TRANSIENT = ["RetryableError", "ThrottlingError", "ServerError", "NetworkError", "TimeoutError", "LockedError"];

/** How long one call keeps trying while rate limited: Cloudflare's 5 minute block, and a minute over. */
export const RATE_LIMIT_WAIT_MS = 6 * 60_000;
/** The SDK's own count for every other passing error (a 5xx, a dropped connection). */
const OTHER_RETRIES = 8;

const field = (value: unknown, key: string): unknown =>
  typeof value === "object" && value !== null ? Reflect.get(value, key) : undefined;
const inCategory = (error: unknown, names: readonly string[]) => names.some((n) => field(field(error, CATEGORIES), n) === true);

const rateLimited = (error: unknown) => {
  const mark = field(error, RETRYABLE);
  return mark === undefined ? inCategory(error, ["ThrottlingError"]) : field(mark, "throttling") === true;
};
const passing = (error: unknown) =>
  field(error, RETRYABLE) !== undefined || inCategory(error, TRANSIENT) || field(field(error, "reason"), "_tag") === "TransportError";

let said = false;

/** The SDK's retry policy (its `CloudflareRetry` service). It calls this once per failing call, so each has its own clock. */
export function cloudflareRetry(_lastError?: unknown, now: () => number = Date.now, say: (line: string) => void = (line) => console.warn(line)) {
  const start = now();
  let others = 0;
  return {
    while: (error: unknown): boolean => {
      if (!rateLimited(error)) return passing(error) && others++ < OTHER_RETRIES;
      if (now() - start >= RATE_LIMIT_WAIT_MS) return false;
      if (!said) say("Cloudflare is rate limiting this account's API calls (1,200 per 5 minutes). Waiting for it, up to 6 minutes: leave this running.");
      said = true;
      return true;
    },
    // minThrottleMs is for rate limits alone; the rest is the SDK's default backoff.
    backoff: { baseMs: 250, factor: 2, capMs: 5000, jitterMs: 500, minThrottleMs: 5000, serverHint: true },
  };
}

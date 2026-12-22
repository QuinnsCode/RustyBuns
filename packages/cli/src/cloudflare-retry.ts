// Cloudflare takes 1,200 API calls per 5 minutes per user, dashboard and every token together, and past that refuses
// all of them for the next 5 minutes. Its SDK gives a refused call about 20 seconds, so a deploy that met the limit
// died halfway. The generated stack hands the SDK this policy instead: a rate-limited call waits the block out.
// The stack can't reach the SDK's own error checks (it isn't the app's dependency), so its marks are read by key.
import { bool, check, maybe, obj, oneOf } from "@rustybuns/shell-bun/guard";

declare const console: { warn(line: string): void };

const mark = bool(false);
/** What the SDK marks its errors with (on their prototype), and how Effect's HTTP client names a dropped connection. */
const SdkError = obj({
  "@distilled.cloud/error/retryable": maybe(obj({ throttling: mark })),
  "@distilled.cloud/error/categories": maybe(obj({
    RetryableError: mark, ThrottlingError: mark, ServerError: mark, NetworkError: mark, TimeoutError: mark, LockedError: mark,
  })),
  reason: maybe(obj({ _tag: oneOf(["TransportError"]) })),
});

/** How long one call keeps trying while rate limited: Cloudflare's 5 minute block, and a minute over. */
export const RATE_LIMIT_WAIT_MS = 6 * 60_000;
/** The SDK's own count for every other passing error (a 5xx, a dropped connection). */
const OTHER_RETRIES = 8;

/** What a failed call is to the policy: rate limited, another error that passes, or final. */
const kindOf = (error: unknown): "limited" | "passing" | "final" => {
  const e = check(SdkError, error);
  const retryable = e?.["@distilled.cloud/error/retryable"], categories = e?.["@distilled.cloud/error/categories"];
  if (retryable ? retryable.throttling : categories?.ThrottlingError) return "limited";
  return retryable || e?.reason || Object.values(categories ?? {}).includes(true) ? "passing" : "final";
};

let said = false;

/** The SDK's retry policy (its `CloudflareRetry` service). It calls this once per failing call, so each has its own clock. */
export function cloudflareRetry(_lastError?: unknown, now: () => number = Date.now, say: (line: string) => void = (line) => console.warn(line)) {
  const start = now();
  let others = 0;
  return {
    while: (error: unknown): boolean => {
      const kind = kindOf(error);
      if (kind !== "limited") return kind === "passing" && others++ < OTHER_RETRIES;
      if (now() - start >= RATE_LIMIT_WAIT_MS) return false;
      if (!said) say("Cloudflare is rate limiting this account's API calls (1,200 per 5 minutes). Waiting for it, up to 6 minutes: leave this running.");
      said = true;
      return true;
    },
    // minThrottleMs is for rate limits alone; the rest is the SDK's default backoff.
    backoff: { baseMs: 250, factor: 2, capMs: 5000, jitterMs: 500, minThrottleMs: 5000, serverHint: true },
  };
}

// Uploading an app's static files had its own retry policy, which gave up on a rate limit after 20 seconds (#8299).
// Patched in patches/@alchemy.run%2Fcloudflare@2.0.0-beta.87.patch: it now builds on the deploy's own policy.
// The real SDK runs here against a fake API, on a clock that jumps ahead whenever something sleeps.
import { expect, test } from "bun:test";
import { uploadAssets } from "@alchemy.run/cloudflare/Workers";
import { cloudflareRetry } from "@rustybuns/cli/cloudflare-retry";
import * as Clock from "effect/Clock";
import * as Context from "effect/Context";
import * as Duration from "effect/Duration";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as FetchHttpClient from "effect/http/FetchHttpClient";
import * as Layer from "effect/Layer";
import * as Path from "effect/Path";
import * as Redacted from "effect/Redacted";

const BLOCK_MS = 5 * 60_000;

test("a static file upload drops to one at a time on the first 502, then waits out a 5 minute rate limit", async () => {
  let ms = 0;
  const now = () => ms;
  const nanos = () => BigInt(ms) * 1_000_000n;
  const clock: Clock.Clock = {
    currentTimeMillisUnsafe: now,
    currentTimeMillis: Effect.sync(now),
    currentTimeNanosUnsafe: nanos,
    currentTimeNanos: Effect.sync(nanos),
    monotonicTimeNanosUnsafe: nanos,
    monotonicTimeNanos: Effect.sync(nanos),
    sleep: (d) => Effect.sync(() => { ms += Duration.toMillis(d); }),
  };

  const seen: string[] = [];
  let uploads = 0, blockedUntil = 0;
  const reply = (status: number, result: unknown, message = "") =>
    Response.json({ success: status < 400, errors: message ? [{ code: 971, message }] : [], messages: [], result }, { status });
  const api = async (input: RequestInfo | URL) => {
    const url = String(input instanceof Request ? input.url : input);
    if (url.includes("assets-upload-session")) return reply(200, { jwt: "session", buckets: [["hash"]] });
    if (uploads++ === 0) {
      seen.push("502");
      return new Response("<h1>502 Bad Gateway</h1>", { status: 502, headers: { "content-type": "text/html" } });
    }
    blockedUntil ||= ms + BLOCK_MS;
    if (ms < blockedUntil) return reply(429, null, "rate limited");
    seen.push("uploaded");
    return reply(201, { jwt: "done" });
  };

  const context = Layer.mergeAll(
    FetchHttpClient.layer,
    Layer.succeed(FetchHttpClient.Fetch, Object.assign(api, { preconnect: () => {} })),
    Layer.succeed(Clock.Clock, clock),
    Path.layer,
    FileSystem.layerNoop({ readFile: () => Effect.succeed(new TextEncoder().encode("hi")) }),
    // By key, as the generated stack does: the SDK is Alchemy's dependency, not the app's.
    Layer.succeed(Context.Service<unknown, unknown>("CloudflareCredentials"),
      Effect.succeed({ type: "apiToken", apiToken: Redacted.make("fake"), apiBaseUrl: "https://api.test" })),
    Layer.succeed(Context.Service<unknown, unknown>("CloudflareRetry"), () => cloudflareRetry(undefined, now, () => {})),
  );
  const assets = {
    directory: "/site", pathPrefix: "", config: undefined, _headers: undefined, _redirects: undefined, hash: "all",
    manifest: { "/index.html": { hash: "hash", size: 2 } },
  };
  const note = (line: string) => Effect.sync(() => { if (line.includes("one bucket at a time")) seen.push(`one at a time, ${ms} ms in`); });

  const upload = uploadAssets("account", "worker", assets, { note }).pipe(Effect.provide(context)) as Effect.Effect<{ jwt: string }, unknown>;
  expect(await Effect.runPromise(upload)).toEqual({ jwt: "done" });
  expect(seen).toEqual(["502", "one at a time, 0 ms in", "uploaded"]);
  expect(ms).toBeGreaterThanOrEqual(BLOCK_MS);
});

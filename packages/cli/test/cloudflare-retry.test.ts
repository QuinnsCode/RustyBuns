import { expect, test } from "bun:test";
import { cloudflareRetry } from "../src/cloudflare-retry.ts";
import { generateAlchemy } from "../src/gen/alchemy.ts";

const RETRYABLE = "@distilled.cloud/error/retryable";
const CATEGORIES = "@distilled.cloud/error/categories";
// The marks Cloudflare's SDK puts on its errors (@distilled.cloud/core category.ts): on the prototype, so inherited here too.
const limited = Object.create({ _tag: "TooManyRequests", [RETRYABLE]: { throttling: true }, [CATEGORIES]: { ThrottlingError: true } });
const authBlip = { _tag: "Unauthorized", [RETRYABLE]: {}, [CATEGORIES]: { AuthError: true } };
const badGateway = { _tag: "BadGateway", [CATEGORIES]: { ServerError: true } };
const dropped = { _tag: "HttpClientError", reason: { _tag: "TransportError" } };

const at = () => {
  let ms = 0;
  const said: string[] = [];
  return { policy: cloudflareRetry(undefined, () => ms, (l) => said.push(l)), pass: (n: number) => { ms += n; }, said };
};

test("a rate-limited call waits out Cloudflare's 5 minute block, says so once, and gives up a minute later", () => {
  const { policy, pass, said } = at();
  for (let s = 0; s <= 300; s += 5, pass(5000)) expect(policy.while(limited)).toBe(true);
  pass(60_000);
  expect(policy.while(limited)).toBe(false);
  expect(said).toHaveLength(1);
  expect(said[0]).toContain("rate limiting");
});

test.each([["an auth blip", authBlip], ["a 5xx", badGateway], ["a dropped connection", dropped]])("%s keeps the SDK's 8 tries", (_, error) => {
  const { policy } = at();
  expect(Array.from({ length: 9 }, () => policy.while(error))).toEqual([...Array(8).fill(true), false]);
});

test("a refused request is never sent again", () => {
  const { policy } = at();
  for (const error of [{ _tag: "BadRequest", [CATEGORIES]: { BadRequestError: true } }, new Error("no"), undefined, "x"])
    expect(policy.while(error)).toBe(false);
});

test("the edge stack hands the policy to its providers", () => {
  const edge = generateAlchemy({ name: "a", worker: { main: "src/w.ts" }, targets: { edge: { provider: "cloudflare" } } } as never);
  expect(edge).toContain("Cloudflare.providers().pipe(Layer.provideMerge(RateLimitWait))");
});

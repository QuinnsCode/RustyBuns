import { test, expect } from "bun:test";
import { installCloudflareGlobals } from "../src/index.ts";

// The host's Response subclass carries `webSocket`; the Responses Bun makes itself
// (Response.json, Response.redirect, fetch) must still pass `instanceof Response`.
test("installCloudflareGlobals: native Responses are still instanceof Response", () => {
  installCloudflareGlobals();
  expect(Response.json({ ok: true }) instanceof Response).toBe(true);
  expect(Response.redirect("http://x.test/", 302) instanceof Response).toBe(true);
  const ws = {} as any;
  const r = new Response(null, { status: 200, webSocket: ws } as any) as Response & { webSocket?: unknown };
  expect(r instanceof Response).toBe(true);
  expect(r.webSocket).toBe(ws);
  expect({} instanceof Response).toBe(false);
});

// Workers' Cache API as the host installs it (src/bindings/durable-object.ts).
declare const caches: { default: { put(url: string, r: Response): Promise<void>; match(url: string): Promise<Response | undefined>; delete(url: string): Promise<boolean> } };

test("caches.default works as soon as the host is imported (SvelteKit reads it at module load), and keeps nothing", async () => {
  const url = "http://x.test/page";
  await caches.default.put(url, new Response("kept?"));
  expect(await caches.default.match(url)).toBeUndefined();
  expect(await caches.default.delete(url)).toBe(false);
});

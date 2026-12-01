// What a neighbour's plot may make your browser download: its models share NEIGHBOUR_BYTES, and one past what is left
// stays empty in its world instead of coming down (world-frame.ts's hand, used by land3d.ts's landOf).
import { afterAll, expect, test } from "bun:test";
import { hand } from "../src/world-frame.ts";

const sizes: Record<string, number> = { "big.glb": 8_000, "small.glb": 3_000 };
const server = Bun.serve({ port: 0, fetch: (req) => new Response(new Uint8Array(sizes[new URL(req.url).pathname.slice(1)] ?? 0)) });
afterAll(() => server.stop(true));

test("a neighbour's models load until their share is spent, then the rest are turned away", async () => {
  const said: unknown[] = [];
  const to = { postMessage: (m: { bytes?: ArrayBuffer; error?: string }) => { said.push(m.bytes ? m.bytes.byteLength : m.error); } };
  const share = { left: 10_000 };
  await hand(to, `http://127.0.0.1:${server.port}/`, "big.glb", share);
  await hand(to, `http://127.0.0.1:${server.port}/`, "small.glb", share);
  expect(said[0]).toBe(8_000);
  expect(String(said[1])).toContain("more than a neighbour's plot may load");
  expect(share.left).toBe(2_000);
});

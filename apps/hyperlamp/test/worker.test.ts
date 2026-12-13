import { expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { join } from "node:path";
import worker from "../src/worker";
import phrases from "../scripts/og-phrases.json";

const PAGE = "<!DOCTYPE html><html><head><title>hyperlamp</title></head><body></body></html>";
const env = {
  ASSETS: {
    fetch: async (req: Request) => new URL(req.url).pathname === "/" || new URL(req.url).pathname === "/index.html"
      ? new Response(PAGE, { headers: { "content-type": "text/html; charset=utf-8", etag: "\"x\"" } })
      : new Response("body{}", { headers: { "content-type": "text/css" } }),
  },
};

test("the page gets a share card that exists, with its joke as the alt text", async () => {
  const seen = new Set<string>();
  for (let k = 0; k < 40; k++) {
    const res = await worker.fetch(new Request("https://hyperlamp.example/"), env);
    const html = await res.text();
    const [, image] = html.match(/<meta property="og:image" content="([^"]+)">/) ?? [];
    expect(image).toMatch(/^https:\/\/hyperlamp\.example\/og\/\d{3}\.jpg$/);
    const n = Number(image.match(/(\d{3})\.jpg$/)?.[1]);
    expect(existsSync(join(import.meta.dir, "..", "public", "og", `${String(n).padStart(3, "0")}.jpg`))).toBe(true);
    expect(html).toContain('name="twitter:card" content="summary_large_image"');
    const alt = phrases[n - 1].replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
    expect(html).toContain(`<meta property="og:image:alt" content="${alt}">`);
    expect(res.headers.get("etag")).toBeNull();
    seen.add(image);
  }
  // It rotates: 40 fetches over 100 cards land more than one.
  expect(seen.size).toBeGreaterThan(1);
});

test("every joke has its card drawn, so a pick never points at a missing image", () => {
  for (let i = 1; i <= phrases.length; i++) {
    expect(existsSync(join(import.meta.dir, "..", "public", "og", `${String(i).padStart(3, "0")}.jpg`))).toBe(true);
  }
});

test("scripts and styles pass through untouched", async () => {
  const res = await worker.fetch(new Request("https://hyperlamp.example/assets/x.css"), env);
  expect(await res.text()).toBe("body{}");
});

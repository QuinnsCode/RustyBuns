import { afterEach, expect, test } from "bun:test";
import { solve } from "../src/engine.ts";
import { THEMES, parts, sceneSvg, shapeSvg } from "../src/viz.ts";
import { example, group, parseRows, toInput, usableBoxes, verdict } from "../src/model.ts";
import { forgetLease } from "@rustybuns/seal";
import { MAX_BODY, handle } from "../src/worker.ts";
import { parseAsk, run as runRates } from "../scripts/rates.ts";

afterEach(forgetLease);

// The first page a visitor sees: the small shipper takes the gift tin only when the candles ride inside it.
test("the example fits the small box only by packing a box in a box", async () => {
  const s = example();
  const nested = await solve(...(Object.values(toInput(s)) as [never, never, number]));
  expect(nested.boxes.map((b) => b.fits)).toEqual([true, true, true]);
  expect(nested.nested).toBe(3); // two candles and the matchbook, all in the tin
  expect(group(nested.pieces)).toMatchObject([{ name: "Gift tin", count: 1, inside: [{ name: "Candle", count: 2 }, { name: "Matchbook" }] }]);
  expect(verdict(nested)).toMatchObject({ kind: "fits", box: "Small" });

  // What shipping software does: every product solid. The same order needs the medium box.
  const solid = toInput({ ...s, nest: false });
  const flat = await solve(solid.boxes, solid.items, solid.pad);
  expect(flat.boxes.map((b) => b.fits)).toEqual([false, true, true]);
  expect(verdict(flat)).toMatchObject({ kind: "fits", box: "Medium" });
  expect(flat.nested).toBe(0);
});

test("a chain of three boxes nests as a chain, in any order, and nothing is placed twice", async () => {
  const doll = (name: string, d: number) => ({ name, l: d, w: d, h: d, wall: 0.5 });
  const dolls = [doll("small", 3), doll("large", 7), doll("medium", 5), { name: "seed", l: 1, w: 1, h: 1 }];
  const out = await solve([{ name: "carton", l: 7, w: 7, h: 7 }], dolls);
  expect(out.best).toBe(0);
  expect(out.nested).toBe(3);
  expect(group(out.pieces)).toMatchObject([{ name: "large", inside: [{ name: "medium", inside: [{ name: "small", inside: [{ name: "seed" }] }] }] }]);
});

test("a box that is too snug, or a pad that takes the room, does not fit", async () => {
  const cube = { name: "cube", l: 4, w: 4, h: 4 };
  expect((await solve([{ name: "tight", l: 4, w: 4, h: 4 }], [cube])).best).toBe(0);
  // Two 2-cubes fill a 4 x 2 x 2 box exactly; padding between them does not leave the room.
  const pair = { name: "die", l: 2, w: 2, h: 2, qty: 2 };
  expect((await solve([{ name: "slot", l: 4, w: 2, h: 2 }], [pair])).best).toBe(0);
  expect((await solve([{ name: "slot", l: 4, w: 2, h: 2 }], [pair], 0.5)).best).toBeNull();
  // Turned on its side it fits; a 5 does not fit a 4 however it is turned.
  expect((await solve([{ name: "shelf", l: 2, w: 9, h: 3 }], [{ name: "bar", l: 3, w: 2, h: 9 }])).best).toBe(0);
  expect((await solve([{ name: "shelf", l: 4, w: 9, h: 9 }], [{ name: "bar", l: 5, w: 1, h: 1 }])).best).toBe(0);
  expect((await solve([{ name: "shelf", l: 4, w: 4, h: 4 }], [{ name: "bar", l: 5, w: 1, h: 1 }])).best).toBeNull();
});

test("the answer is the smallest box that works, and bad sizes say so", async () => {
  const boxes = [{ name: "big", l: 20, w: 20, h: 20 }, { name: "small", l: 5, w: 5, h: 5 }];
  expect((await solve(boxes, [{ name: "mug", l: 3, w: 3, h: 4 }])).best).toBe(1);
  expect((await solve(boxes, [{ name: "mug", l: 3, w: 3, h: 4, qty: 2 }])).best).toBe(0); // two don't fit the 5-cube
  await expect(solve(boxes, [{ name: "oops", l: 0, w: 3, h: 4 }])).rejects.toThrow("positive");
});

test("pasting rows: headers, sizes in one cell, tabs and rows with no size", () => {
  expect(parseRows("name,length,width,height,qty,holds\nTin,7,5,3.5,1,yes\nCandle,3,3,3.5,2,").rows).toEqual([
    { name: "Tin", l: 7, w: 5, h: 3.5, qty: 1, holds: true, inner: null },
    { name: "Candle", l: 3, w: 3, h: 3.5, qty: 2, holds: false, inner: null },
  ]);
  const odd = parseRows("Mailer\t10 x 8 x 4\nGhost\t\nCrate 12x12x6\n");
  expect(odd.rows.map((r) => [r.name, r.l, r.w, r.h])).toEqual([["Mailer", 10, 8, 4], ["Crate", 12, 12, 6]]);
  expect(odd.skipped).toBe(1);
  // A box row with a blank size is kept out of the engine's list, and out of the verdict's names.
  const s = { ...example(), boxes: [{ name: "half", l: 0, w: 3, h: 3, qty: 1, holds: false, inner: null }, ...example().boxes] };
  expect(toInput(s).boxes).toHaveLength(3);
  expect(usableBoxes(s).map((b) => b.name)).toEqual(["Small", "Medium", "Large"]);
});

test("the Worker keeps the sealed engine's key until the license is paid", async () => {
  const paid = (async () => new Response(JSON.stringify({ ok: true, key: "k", seconds: 60 }))) as unknown as typeof fetch;
  expect((await handle(new Request("http://geoboxq.local/api/engine/key"), {})).status).toBe(402);
  const real = globalThis.fetch;
  globalThis.fetch = paid;
  try {
    const res = await handle(new Request("http://geoboxq.local/api/engine/key"), { ARTSTEW_URL: "https://stew.example", GEOBOXQ_LICENSE: "art_x" });
    expect(await res.json()).toEqual({ key: "k" });
  } finally { globalThis.fetch = real; }
  expect((await handle(new Request("http://geoboxq.local/api/health"), {})).status).toBe(200);
  expect((await handle(new Request("http://geoboxq.local/api/nope"), {})).status).toBe(404);
});

test("what you type is what you get: a dot, a line, a rectangle, a box, then a hollow one", () => {
  const faces = (svg: string) => svg.match(/<polygon/g)?.length ?? 0;
  const t = THEMES[0]!;
  expect(shapeSvg([0, 0, 0], null, t)).toContain("<circle");
  expect(shapeSvg([4, 0, 0], null, t)).toContain("<polyline");
  expect(faces(shapeSvg([4, 3, 0], null, t))).toBe(1);
  expect(faces(shapeSvg([4, 3, 2.123456789], null, t))).toBe(3);
  expect(faces(shapeSvg([4, 3, 2], [3, 2, 1.5], t))).toBe(6); // the cavity adds a floor and two inside walls
});

test("a turned holder turns what rides in it: every drawn piece stays inside the shipping box", async () => {
  const s = example();
  const input = toInput(s);
  // A long, thin shipping box forces the tin on its side.
  const out = await solve([{ name: "slot", l: 4.2, w: 7.2, h: 5.2 }], input.items.filter((i) => i.name !== "Matchbook"));
  expect(out.best).toBe(0);
  const all = parts(out.packed);
  expect(all.map((p) => p.name)).toEqual(["Gift tin", "Candle", "Candle"]);
  for (const p of all) for (let k = 0; k < 3; k++) {
    expect(p.at[k]!).toBeGreaterThanOrEqual(-1e-9);
    expect(p.at[k]! + p.size[k]!).toBeLessThanOrEqual([4.2, 7.2, 5.2][k]! + 1e-9);
  }
  const [tin, ...candles] = all;
  for (const c of candles) for (let k = 0; k < 3; k++) { // inside the tin's walls, as drawn
    expect(c.at[k]!).toBeGreaterThanOrEqual(tin!.at[k]! + 0.5 - 1e-9);
    expect(c.at[k]! + c.size[k]!).toBeLessThanOrEqual(tin!.at[k]! + tin!.size[k]! - 0.5 + 1e-9);
  }
  const svg = sceneSvg([4.2, 7.2, 5.2], all, THEMES[1]!);
  expect(svg.match(/class="part/g)).toHaveLength(3);
});

test("float noise is not a reason to say no", async () => {
  // Three 0.1 cubes in a 0.3 slot: 0.1 + 0.1 + 0.1 is 0.30000000000000004.
  expect((await solve([{ name: "slot", l: 0.3, w: 0.1, h: 0.1 }], [{ name: "d", l: 0.1, w: 0.1, h: 0.1, qty: 3 }])).best).toBe(0);
  expect((await solve([{ name: "slot", l: 0.3, w: 0.1, h: 0.1 }], [{ name: "d", l: 0.1, w: 0.1, h: 0.1, qty: 4 }])).best).toBeNull();
  expect((await solve([{ name: "big", l: 1e6, w: 1e6, h: 1e6 }], [{ name: "d", l: 0.1 + 0.2, w: 1, h: 1, qty: 1 }])).best).toBe(0);
});

test("the API answers a store's wrapper in a small shape, and refuses bad or heavy requests with a 4xx", async () => {
  const call = (body: string, method = "POST") => handle(new Request("http://geoboxq.local/api/solve", { method, body: method === "POST" ? body : undefined }), {});
  const { boxes, items } = toInput(example());
  const ok = await call(JSON.stringify({ boxes, items }));
  expect(ok.status).toBe(200);
  expect(await ok.json()).toMatchObject({ fits: true, box: { name: "Small" }, nested: 3, tree: [{ name: "Gift tin", inside: [{ name: "Candle", count: 2 }, { name: "Matchbook" }] }] });
  expect((await call("{nope")).status).toBe(400);
  expect((await call(JSON.stringify({ boxes, items: [{ name: "z", l: 0, w: 1, h: 1 }] }))).status).toBe(400);
  expect((await call(JSON.stringify({ boxes, items: [{ name: "many", l: 1, w: 1, h: 1, qty: 100000 }] }))).status).toBe(400);
  expect((await call(JSON.stringify({ boxes: Array.from({ length: 31 }, () => boxes[0]), items }))).status).toBe(400);
  expect((await call("x".repeat(MAX_BODY + 1))).status).toBe(413);
  expect((await call("", "GET")).status).toBe(405);
});

// A tiny order the extreme-point heuristic misses (it says no) is settled by the exhaustive search.
test("a tight small order that the heuristic misses still fits", async () => {
  const items = ([[3, 1, 4], [4, 2, 2], [1, 3, 2], [3, 3, 3]] as [number, number, number][]).map(([l, w, h], i) => ({ name: `p${i}`, l, w, h }));
  const out = await solve([{ name: "snug", l: 5, w: 6, h: 3 }], items);
  expect(out.best).toBe(0);
  expect(out.packed).toHaveLength(4);
  // 3 x 3 x 3 + 3 x 1 x 4 + 4 x 2 x 2 + 1 x 3 x 2 = 27 + 12 + 16 + 6 = 61 of 90.
  expect((await solve([{ name: "too small", l: 5, w: 6, h: 2 }], items)).best).toBeNull();
});

test("Baxter learns the shapes packed, and suggests boxes for them once", async () => {
  const { learn, suggest } = await import("../src/baxter.ts");
  const row = (l: number, w: number, h: number, qty = 1) => ({ name: "", l, w, h, qty, holds: false, inner: null });
  const off = learn({ on: false, seen: [] }, [row(1, 2, 3)], "in");
  expect(off.seen).toEqual([]); // opt-in: nothing is kept until he is on
  let mem = learn({ on: true, seen: [] }, [row(3, 2, 1), row(1, 3, 2), row(10, 8, 4), row(20, 15, 10)], "in");
  expect(mem.seen.length).toBe(3); // the first two are one shape, turned
  mem = learn(mem, [row(3, 2, 1)], "in");
  expect(mem.seen.length).toBe(3);
  const tips = suggest(mem.seen, [], "in");
  expect(tips.map((t) => t.size)).toEqual([[3, 2, 1], [10, 8, 4], [20, 15, 10]]);
  // A box that already holds a group without much air quiets that suggestion.
  expect(suggest(mem.seen, [row(20, 15, 10)], "in").map((t) => t.size)).toEqual([[3, 2, 1], [10, 8, 4]]);
  expect(suggest([], [], "in")).toEqual([]);
  // What this browser kept: a shape that doesn't read is dropped, the rest stays; not an object is nothing.
  const { Memory } = await import("../src/baxter.ts");
  expect(Memory({ on: true, seen: [{ d: [3, 2, 1], n: 2 }, { d: [3, 2], n: 1 }, "box", { d: [1, 1, 1], n: "lots" }] }))
    .toEqual({ on: true, seen: [{ d: [3, 2, 1], n: 2 }] });
  expect(Memory({ seen: "x" })).toEqual({ on: false, seen: [] });
  expect(() => Memory([])).toThrow();
});

test("the shipper link: 501 until linked, then rates cheapest first through the Worker", async () => {
  const post = (env: object, body: unknown) => handle(new Request("http://x/api/rates", { method: "POST", headers: { authorization: "Bearer store-a" }, body: JSON.stringify(body) }), { GEOBOXQ_API_KEYS: "store-a", ...env });
  const ask = { box: { l: 8, w: 6, h: 4 }, from: "10001", to: "94103" };
  expect((await post({}, ask)).status).toBe(501);

  const seen: { auth: string | null; body: unknown }[] = [];
  const aggregator = Bun.serve({
    port: 0,
    async fetch(req) {
      seen.push({ auth: req.headers.get("authorization"), body: await req.json() });
      return Response.json({ rates: [
        { carrier: "B", service: "Ground", amount: "9.5", currency: "USD", days: 5 },
        { carrier: "A", service: "Air", amount: 20, currency: "USD" },
        { carrier: "C", service: "", amount: 1, currency: "USD" }, // badly filled: dropped
      ] });
    },
  });
  try {
    const env = { RATES_URL: `http://localhost:${aggregator.port}`, RATES_KEY: "k" };
    const ok = await post(env, { ...ask, weight: 2 });
    expect(ok.status).toBe(200);
    expect((await ok.json() as { rates: { carrier: string }[] }).rates.map((r) => r.carrier)).toEqual(["B", "A"]);
    expect(seen[0]).toEqual({ auth: "Bearer k", body: { parcel: { l: 8, w: 6, h: 4, unit: "in", weight: 2 }, from: "10001", to: "94103" } });
    expect((await post(env, { box: { l: 0, w: 1, h: 1 }, from: "a", to: "b" })).status).toBe(400);
  } finally { aggregator.stop(true); }
  expect((await post({ RATES_URL: "http://localhost:1" }, ask)).status).toBe(502);
});

test("the manual-run rates script: not linked, then the sample parcel reaches the aggregator and prints cheapest first", async () => {
  expect(await runRates({})).toEqual({ ok: false, lines: [expect.stringContaining("RATES_URL is not set")] });
  const seen: unknown[] = [];
  const aggregator = Bun.serve({
    port: 0,
    async fetch(req) {
      seen.push({ auth: req.headers.get("authorization"), body: await req.json() });
      return Response.json({ rates: [{ carrier: "B", service: "Ground", amount: 9.5, currency: "USD", days: 5 }, { carrier: "A", service: "Air", amount: 20, currency: "USD" }] });
    },
  });
  try {
    const env = { RATES_URL: `http://localhost:${aggregator.port}`, RATES_KEY: "k" };
    const out = await runRates(env, parseAsk(["--box", "10x5x2", "--to", "60601"]));
    expect(out).toEqual({ ok: true, lines: ["B Ground: 9.50 USD, 5 days", "A Air: 20.00 USD"] });
    expect(seen[0]).toEqual({ auth: "Bearer k", body: { parcel: { l: 10, w: 5, h: 2, unit: "in", weight: 2 }, from: "10001", to: "60601" } });
  } finally { aggregator.stop(true); }
  expect((await runRates({ RATES_URL: "http://localhost:1" })).lines[0]).toStartWith("502");
});

test("a Shopify product export: quoted cells, variant lines under a product, image lines left alone", () => {
  const csv = [
    'Handle,Title,Body (HTML),Option1 Value,Variant SKU,Length (product.metafields.custom.length),Width (product.metafields.custom.width),Height (product.metafields.custom.height),Image Src',
    'mug,Mug,"<p>Big, blue,\nand round</p>",Blue,MUG-B,4,4,"4.5",',
    'mug,,,Red,MUG-R,4,4,4.5,',
    'mug,,,,,,,,https://cdn.example/mug.png',
    'poster,Poster,,Default Title,POST-1,24,3,3,',
    'gift,Gift card,,Default Title,GC,,,,',
  ].join("\n");
  const { rows, skipped } = parseRows(csv);
  expect(rows.map((r) => [r.name, r.l, r.w, r.h])).toEqual([["Mug (Blue)", 4, 4, 4.5], ["Mug (Red)", 4, 4, 4.5], ["Poster", 24, 3, 3]]);
  expect(skipped).toBe(1); // the gift card has no size; the image line is not counted
});

test("a carrier's box chart: fractions, inch marks and a size written after the name", () => {
  expect(parseRows('Box,Inside dimensions\nFlat Rate Box 1,"11-1/8"" x 13-5/8"" x 3-3/8"""').rows).toMatchObject([{ name: "Flat Rate Box 1", l: 11.125, w: 13.625, h: 3.375 }]);
  expect(parseRows("Medium Box 1: 13 x 11 x 3.5\nSmall mailer - 10 1/2 x 6 x 2\n").rows).toMatchObject([
    { name: "Medium Box 1", l: 13, w: 11, h: 3.5 },
    { name: "Small mailer", l: 10.5, w: 6, h: 2 },
  ]);
  expect(parseRows("Name,Length (in),Width (in),Height (in)\nBox A,12,9,6").rows).toMatchObject([{ name: "Box A", l: 12, w: 9, h: 6 }]);
});

// Failover: the front sends traffic to the first healthy host and falls through to AWS only when the others are down.
test("the front picks the first healthy host and uses the last only when the rest are down", async () => {
  const { front } = await import("../src/front.ts");
  const up = { cf: true, railway: true, aws: true };
  const hosts = Object.fromEntries(Object.keys(up).map((name) => [name, Bun.serve({
    port: 0,
    fetch: (req) => new URL(req.url).pathname === "/api/health" ? (up[name as keyof typeof up] ? Response.json({ ok: true }) : new Response("down", { status: 503 })) : new Response(name),
  })]));
  let clock = 0;
  const go = front(["cf", "railway", "aws"].map((n) => `http://localhost:${hosts[n]!.port}`), () => clock);
  const who = async () => (await go(new Request("http://front/anything"))).text();
  try {
    expect(await who()).toBe("cf");
    up.cf = false; clock += 11_000;
    expect(await who()).toBe("railway");
    up.railway = false; clock += 11_000;
    expect(await who()).toBe("aws");
    up.cf = true; clock += 11_000;
    expect(await who()).toBe("cf"); // back to the primary once it recovers
  } finally {
    for (const s of Object.values(hosts)) s.stop(true);
  }
});

// Security round 24: the engine sums `qty` in a 32-bit word, so two huge ones wrapped under its 400-piece cap and it
// set out to build billions of pieces. The Worker reads the body through a guard and refuses them first.
test("the API refuses a quantity that would wrap the engine's piece count", async () => {
  const call = (body: unknown) => handle(new Request("http://geoboxq.local/api/solve", { method: "POST", body: JSON.stringify(body) }), {});
  const box = { name: "b", l: 9, w: 9, h: 9 }, dot = { name: "a", l: 1, w: 1, h: 1 };
  const res = await call({ boxes: [box], items: [{ ...dot, qty: 4294967295 }, { ...dot, qty: 1 }] });
  expect(res.status).toBe(400);
  expect((await res.json() as { error: string }).error).toContain("qty");
  expect((await call({ boxes: [box], items: [{ ...dot, l: "1" }] })).status).toBe(400);
  expect((await call({ boxes: [box], items: [dot] })).status).toBe(200);
});

// Security round 24: /api/rates spends the owner's aggregator account and the page never calls it, so once
// linked it answers only a store's key, and with no keys set it stays shut.
test("the shipper link answers only a store's key once it is linked", async () => {
  const post = (env: object, auth?: string) => handle(new Request("http://x/api/rates", { method: "POST", headers: auth ? { authorization: auth } : {}, body: JSON.stringify({ box: { l: 8, w: 6, h: 4 }, from: "10001", to: "94103" }) }), env);
  let asked = 0;
  const aggregator = Bun.serve({ port: 0, fetch: () => { asked++; return Response.json({ rates: [] }); } });
  try {
    const linked = { RATES_URL: `http://localhost:${aggregator.port}` };
    expect((await post(linked)).status).toBe(401);
    expect((await post({ ...linked, GEOBOXQ_API_KEYS: "store-a" }, "Bearer nope")).status).toBe(401);
    expect(asked).toBe(0);
    expect((await post({ ...linked, GEOBOXQ_API_KEYS: "store-a" }, "Bearer store-a")).status).toBe(200);
    expect(asked).toBe(1);
  } finally { aggregator.stop(true); }
});

// Security round 24: the front set a request's path by resolving it against the host, so `//elsewhere/x` left the
// host and the front fetched any site with the caller's headers. The path now goes on the host's own URL.
test("the front never sends a request to a host it was not given", async () => {
  const { front } = await import("../src/front.ts");
  const hits: string[] = [];
  const mk = (name: string) => Bun.serve({ port: 0, fetch: (req) => { hits.push(`${name} ${new URL(req.url).pathname}`); return new URL(req.url).pathname === "/api/health" ? Response.json({ ok: true }) : new Response(name); } });
  const mine = mk("mine"), other = mk("other");
  try {
    const go = front([`http://localhost:${mine.port}`]);
    expect(await (await go(new Request(`http://front//localhost:${other.port}/x`))).text()).toBe("mine");
    expect(hits.filter((h) => h.startsWith("other"))).toEqual([]);
  } finally { mine.stop(true); other.stop(true); }
});

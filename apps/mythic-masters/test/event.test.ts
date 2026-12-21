// The one event the whole game shares (#8242), under workerd itself (scripts/edge.ts): who may call a legend up, what is
// refused, and two calls at once. The page's watch (src/net/event.ts) runs on a clock the test moves.
import { afterAll, describe, expect, setDefaultTimeout, test } from "bun:test";
import { check } from "@rustybuns/util/guard";
import { jwksOf, newKey, sign } from "@rustybuns/util/token";
import { serveEdge, wranglerPath } from "../scripts/edge.ts";
import { APP } from "../src/account.ts";
import { EventWatch, HEADS_UP_MS, LATE_MS, Reply, type Called } from "../src/net/event.ts";

setDefaultTimeout(90_000); // slow: wrangler dev starts workerd for the Worker and its objects
const stops: (() => unknown)[] = [];
afterAll(async () => { for (const s of stops.reverse()) await s(); });

describe.skipIf(!wranglerPath() && !process.env.CI)("the edge", () => {
  const boot = async (owners?: string) => {
    const key = await newKey();
    const eqosys = Bun.serve({ port: 0, hostname: "127.0.0.1", fetch: async () => Response.json(await jwksOf({ EQOSYS_SIGNING_KEY: key })) });
    stops.push(() => eqosys.stop(true));
    const iss = `http://127.0.0.1:${eqosys.port}`;
    const token = async (id: string, k = key) => (await sign({ EQOSYS_SIGNING_KEY: k }, iss, { user: { id, email: `${id}@example.com`, name: id.toUpperCase() }, app: APP, source: "eqosys", access: [] }, Date.now()))!;
    // guests are let into the rooms here, as on a dev machine: that must not let one call a legend up
    const edge = await serveEdge(0, { guests: true, eqosys: iss, owners });
    stops.push(() => edge.stop());
    const url = `${edge.url.replace("ws:", "http:")}/event`;
    const get = async (t?: string) => check(Reply, await (await fetch(url, { headers: t ? { authorization: `Bearer ${t}` } : {} })).json());
    const post = (body: unknown, t?: string, query = "") => fetch(url + query, { method: "POST", headers: t ? { authorization: `Bearer ${t}` } : {}, body: JSON.stringify(body) });
    return { token, get, post };
  };
  const ox = { what: "blue-ox", region: 3, at: null };

  test("only an owner calls a legend up, everybody hears it, and of two calls at once one lands", async () => {
    const { token, get, post } = await boot("someone-else, owner1");
    const owner = await token("owner1"), player = await token("player1"), forged = await token("owner1", await newKey());

    // no token, a guest who says they are the owner, a token eqosys didn't sign, a signed-in player who says so too
    expect((await post({ was: null, call: ox })).status).toBe(401);
    expect((await post({ was: null, call: ox, owner: true }, undefined, "?uid=eq:owner1&name=Owner")).status).toBe(401);
    expect((await post({ was: null, call: ox }, forged)).status).toBe(401);
    expect((await post({ was: null, call: ox, owner: true, by: { id: "eq:owner1" } }, player)).status).toBe(403);
    expect(await get()).toMatchObject({ event: null, owner: false, calls: [] });
    expect(await get(player)).toMatchObject({ event: null, owner: false, calls: [] });

    // the owner, but not a call: wrong shapes, a legend and a region there aren't, a time that has gone, one too far off
    for (const bad of [null, [], {}, { call: ox }, { was: null, call: { ...ox, what: "squonk" } }, { was: null, call: { ...ox, region: 9 } }, { was: null, call: { ...ox, at: "tonight" } }, { was: null, call: { ...ox, at: Date.now() - 60_000 } }, { was: null, call: { ...ox, at: Date.now() + 72 * 3600_000 } }])
      expect([JSON.stringify(bad), (await post(bad, owner)).status]).toEqual([JSON.stringify(bad), 400]);

    // two at once, both from a sheet that showed nothing called
    const before = Date.now(), both = await Promise.all([post({ was: null, call: ox }, owner), post({ was: null, call: { ...ox, what: "leviathan", region: 4 } }, owner)]);
    expect(both.map((r) => r.status).sort()).toEqual([200, 409]);
    const [won, lost] = await Promise.all(both.toSorted((a, b) => a.status - b.status).map(async (r) => check(Reply, await r.json())));
    expect(lost!.event).toEqual(won!.event); // the one who lost is shown what is there now
    expect(won!.event!.at).toBeGreaterThanOrEqual(before + HEADS_UP_MS); // "now" leaves every page time to hear
    // everyone hears it; who called it, only an owner
    expect(await get()).toMatchObject({ event: won!.event, owner: false, calls: [] });
    expect(await get(owner)).toMatchObject({ event: won!.event, owner: true, calls: [{ by: { id: "eq:owner1", name: "OWNER1" }, event: won!.event }] });

    // cleared, then tonight's: kept from the players until it is near
    expect((await post({ was: won!.event!.n, call: null }, owner)).status).toBe(200);
    expect((await get())!.event).toBeNull();
    const at = Date.now() + 3 * 3600_000;
    expect((await post({ was: null, call: { ...ox, at } }, owner)).status).toBe(200);
    expect((await get())!.event).toBeNull();
    expect(await get(owner)).toMatchObject({ event: { what: "blue-ox", at }, calls: [{ event: { n: 1 } }, { event: null }, { event: { n: 2 } }] });

    // six in a minute, then no more; a clear still goes through
    let n: number | null = 2;
    for (const status of [200, 200, 200, 200, 429]) {
      const r = await post({ was: n, call: ox }, owner);
      expect(r.status).toBe(status);
      if (r.ok) n = check(Reply, await r.json())!.event!.n;
    }
    expect((await post({ was: n, call: null }, owner)).status).toBe(200);
  });

  test("with no OWNERS set nobody may, whoever they are", async () => {
    const { token, get, post } = await boot();
    for (const id of ["owner1", "undefined", ""]) expect((await post({ was: null, call: ox }, await token(id))).status).toBeGreaterThanOrEqual(401);
    expect(await get(await token("owner1"))).toMatchObject({ owner: false });
  });
});

test("the page's watch: warns in stages, waits while you are busy, brings it up once and on time whatever its own clock says", () => {
  let mine = 1_000_000, busy = false, kept = 0;
  const edge = 9_000_000, heard: string[] = []; // this page's clock is far behind the edge's
  const w = new EventWatch({
    url: "", now: () => mine, kept: { get: () => kept, set: (n) => { kept = n; } },
    onWarn: (stage) => !busy && !!heard.push(stage),
    onEvent: (what, region) => !busy && !!heard.push(`${what} ${region}`),
    onOff: () => !busy && !!heard.push("off"),
  });
  const event: Called = { n: 1, what: "blue-ox", region: 3, at: edge + 10 * 60_000 };
  const to = (left: number) => { mine = 1_000_000 + 10 * 60_000 - left; w.tick(); w.tick(); };
  w.hear({ event, now: edge });
  to(6 * 60_000);
  expect([heard, w.marked()]).toEqual([[], null]);
  to(4 * 60_000);
  expect([heard, w.marked()]).toEqual([["nervous"], event]);
  busy = true;
  to(30_000); to(-20_000);
  expect(heard).toEqual(["nervous"]);
  busy = false; // the fight is over, twenty seconds late
  to(-21_000); to(-30_000);
  expect(heard).toEqual(["nervous", "blue-ox 3"]);
  w.hear({ event, now: edge + 11 * 60_000 }); // a poll after it came up changes nothing
  expect(heard).toHaveLength(2);
  to(-LATE_MS - 1);
  expect(w.next).toBeNull();

  // the next one is called off after a warning, while you are busy: you are told once you can hear it, and only once
  const next = { ...event, n: 2, at: edge + 30 * 60_000 };
  mine = 1_000_000 + 26 * 60_000;
  w.hear({ event: next, now: edge + 26 * 60_000 }); w.tick();
  busy = true;
  w.hear({ event: null, now: edge + 27 * 60_000 }); w.tick();
  expect(heard.slice(2)).toEqual(["nervous"]);
  busy = false; w.tick(); w.tick();
  expect(heard.slice(2)).toEqual(["nervous", "off"]);
});

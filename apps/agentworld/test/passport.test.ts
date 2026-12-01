// Your passport through the galaxy's own doors (src/galaxy.ts, which the Galaxy Durable Object and scripts/dev.ts both
// run), signed in with real tokens from the stand-in eqosys (eqosys-kit.ts): visit a neighbour once or twice, your own
// plot, then clear. Plus a body of the wrong shape.
import { afterAll, expect, setDefaultTimeout, test } from "bun:test";
import { Galaxy, memoryKv } from "../src/galaxy.ts";
import { PassportReply } from "../src/passport.ts";
import { whoSent } from "../src/who.ts";
import { check } from "@rustybuns/util/guard";
import { fakeEqosys } from "./eqosys-kit.ts";

setDefaultTimeout(20_000);

const eqosys = await fakeEqosys();
afterAll(() => eqosys.stop());
const galaxy = new Galaxy(memoryKv(), (req) => whoSent(req, { eqosys: eqosys.url }));
const site = "http://127.0.0.1:4799";
const ann = { id: "u_ann", email: "ann@example.com", name: "ann" };
const bo = { id: "u_bo", email: "bo@example.com", name: "bo" };

const door = async (who: typeof ann, method: string, body?: string) => {
  const req = new Request(`${site}/api/galaxy/passport`, { method, body, headers: { origin: site, authorization: `Bearer ${await eqosys.token(who)}` } });
  const res = await galaxy.http(req, "/passport", async () => new Response(null, { status: 404 }));
  return { status: res.status, reply: check(PassportReply, await res.json()) };
};

test("a neighbour's plot is stamped once, your own never, and clear empties it", async () => {
  const mine = await galaxy.claim("eq:u_ann", "annroom000000001");
  const theirs = await galaxy.claim("eq:u_bo", "boroom0000000001");
  expect((await door(ann, "GET")).reply).toEqual({ stamps: [], worlds: 1 });
  const first = await door(ann, "POST", JSON.stringify({ id: theirs.id }));
  expect(first.reply?.stamps.map((s) => s.id)).toEqual([theirs.id]);
  const again = await door(ann, "POST", JSON.stringify({ id: theirs.id }));
  expect(again.reply?.stamps).toEqual(first.reply!.stamps);
  expect((await door(ann, "POST", JSON.stringify({ id: mine.id }))).status).toBe(403);
  expect((await door(ann, "GET")).reply?.stamps).toHaveLength(1);
  // Someone else's passport is their own.
  expect((await door(bo, "GET")).reply?.stamps).toEqual([]);
  expect((await door(ann, "DELETE")).reply?.stamps).toEqual([]);
  expect((await door(ann, "GET")).reply?.stamps).toEqual([]);
});

test("a stamp of the wrong shape gets a 400", async () => {
  expect((await door(ann, "POST", JSON.stringify({ plot: 7 }))).status).toBe(400);
});

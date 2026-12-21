// The Green Room on your account (its app column, pinned places and landing tab): arranged on one browser, the same on a second one signed in to the same
// account, nobody else's, nothing without a token, and a body that isn't a column refused. Through the real Worker,
// Profile and token check. Their colour scheme (/scheme, src/scheme.ts) is kept the same way.
import { afterAll, expect, test } from "bun:test";
import Profile from "../src/profile.ts";
import worker from "../src/worker.ts";
import { APP } from "../src/account.ts";
import { FRESH, moved, opened, pinned, starred, type Layout } from "../src/green-room-layout.ts";
import { FRESH_SCHEME, type Scheme } from "../src/scheme.ts";
import { jwksOf, newKey, sign } from "@rustybuns/util/token";

const EQ = "https://eqosys.layout.test", HERE = "https://fm-daw.test";
const signer = { EQOSYS_SIGNING_KEY: await newKey() };
const tokenFor = async (id: string) => {
  const t = await sign(signer, EQ, { app: APP, user: { id, email: `${id}@b.test`, name: id }, source: "password", access: [] });
  if (t === null) throw new Error(`no token for ${id}`);
  return t;
};
const ana = await tokenFor("ana"), bo = await tokenFor("bo");

const objects = new Map<string, Profile>();
function object(name: string) {
  let p = objects.get(name);
  if (!p) {
    const kept = new Map<string, unknown>();
    objects.set(name, p = new Profile({ storage: { get: async (k) => kept.get(k), put: async (k, v) => { kept.set(k, structuredClone(v)); } } }));
  }
  return p;
}
const env = { EQOSYS_URL: EQ, PROFILE: { idFromName: (n: string) => n, get: (id: unknown) => object(String(id)) } } as unknown as Parameters<typeof worker.fetch>[1];
const real = globalThis.fetch;
globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
  const req = new Request(input, init);
  return req.url.startsWith(EQ) ? Response.json(await jwksOf(signer)) : worker.fetch(req, env);
}) as typeof fetch;
afterAll(() => { globalThis.fetch = real; });

const at = (t: string | null) => `${HERE}/layout${t ? `?token=${t}` : ""}`;
const get = async (t: string | null) => { const r = await fetch(at(t)); return r.ok ? r.json() : r.status; };
const put = async (t: string | null, body: unknown) => { const r = await fetch(at(t), { method: "PUT", body: typeof body === "string" ? body : JSON.stringify(body) }); return r.ok ? r.json() : r.status; };

test("the column arranged on the laptop is the phone's, and nobody else's", async () => {
  const mine: Layout = { ...moved(starred(opened(FRESH, "daw"), "amps"), "sandbox", { before: "favorites" }), folded: ["learn"], icons: true, land: "build" };
  const placed = pinned(pinned(mine, { kind: "room", id: "moon-fire-abcd", path: "playground", studio: "desert-gathering", name: "Desert night" }), { kind: "app", id: "amps", path: "amps", studio: "", name: "" });
  expect(await put(ana, placed)).toEqual(placed);
  expect((await get(ana)).places.map((p: { id: string }) => p.id)).toEqual(["moon-fire-abcd", "amps"]);
  expect(await put(ana, mine)).toEqual(mine);
  expect(await get(ana)).toEqual(mine); // the phone, signed in as the same person
  expect((await get(ana)).order).toEqual(["sandbox", "favorites", "recent", "learn", "music", "circuits"]);
  expect(await get(bo)).toEqual(FRESH);
  expect(await get(null)).toBe(401);
});

test("a body that isn't an app column is refused, and an unknown app is left out", async () => {
  expect(await put(ana, "not json")).toBe(400);
  expect(await put(ana, ["daw"])).toBe(400);
  expect(await put(ana, { ...FRESH, icons: "yes" })).toBe(400);
  expect(await put(ana, { ...FRESH, land: "lobby" })).toBe(400);
  expect((await put(ana, { ...FRESH, places: [{ kind: "app", id: "../evil", path: "daw" }, { kind: "app", id: "daw", path: "daw" }] })).places.map((p: { id: string }) => p.id)).toEqual(["daw"]); // a place that isn't one is left out
  // a kept layout from before places and tabs reads whole
  const old = await put(ana, { favorites: [], recent: [], order: [], folded: [], icons: false });
  expect([old.places, old.land, old.tours]).toEqual([[], "tours", []]);
  // one that landed on the old Home lands on the tours, with the rest of it kept; an unknown tour is left out
  const home = await put(ana, { ...FRESH, favorites: ["amps"], land: "home", tours: ["daw", "moon"] });
  expect([home.land, home.favorites, home.tours]).toEqual(["tours", ["amps"], ["daw"]]);
  // the old "upload" tour, a circuit and a model in one, is two now: a tick on it is a tick on each
  expect((await put(ana, { ...FRESH, tours: ["daw", "upload"] })).tours).toEqual(["daw", "board", "model"]);
  const kept = await put(ana, { ...FRESH, favorites: ["daw", "kazoo"], order: ["event", "music"] }); // "event" was a section once
  expect(kept.favorites).toEqual(["daw"]);
  expect(kept.order).toEqual(["music", "favorites", "recent", "learn", "sandbox", "circuits"]); // every section once, the missing ones after
});

test("a colour scheme picked on one browser is the next one's, and a body that isn't a scheme is refused", async () => {
  const sAt = (t: string | null) => `${HERE}/scheme${t ? `?token=${t}` : ""}`;
  const sPut = async (t: string, body: unknown) => { const r = await fetch(sAt(t), { method: "PUT", body: typeof body === "string" ? body : JSON.stringify(body) }); return r.ok ? r.json() : r.status; };
  const sGet = async (t: string | null) => { const r = await fetch(sAt(t)); return r.ok ? r.json() : r.status; };
  expect(await sGet(ana)).toEqual(FRESH_SCHEME);
  const mine: Scheme = { preset: "moss-rose", main: "#a07040", tracks: [{ i: 3, c: "#336699" }] };
  expect(await sPut(ana, mine)).toEqual(mine);
  expect(await sGet(ana)).toEqual(mine);
  expect(await sGet(bo)).toEqual(FRESH_SCHEME);
  expect(await sGet(null)).toBe(401);
  expect(await sPut(ana, "not json")).toBe(400);
  expect(await sPut(ana, { ...mine, preset: "rainbow" })).toBe(400);
  expect(await sPut(ana, { ...mine, main: "red" })).toBe(400);
  expect((await sPut(ana, { ...mine, tracks: [{ i: 3, c: "#111111" }, { i: 999, c: "#222222" }, { i: 3, c: "#333333" }] })).tracks).toEqual([{ i: 3, c: "#333333" }]); // one colour a track, the last kept
});

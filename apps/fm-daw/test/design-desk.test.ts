// The Design desk's files (#6623): a design made on one device is on the maker's Profile, pinned to a studio it is
// there for a second player, who changes it live and takes a copy back. Through the real Worker, Profile and World.
import { afterAll, expect, test } from "bun:test";
import Profile from "../src/profile.ts";
import worker from "../src/worker.ts";
import { APP } from "../src/account.ts";
import { newArena } from "../src/studio/stage-build.ts";
import { YOURS } from "../src/studio/builder.ts";
import { copyOf, decodeDesignServer, heardDesigns, newest, type Design, type DesignClient } from "../src/studio/designs.ts";
import { FLOWS, stepHref } from "../src/paths.ts";
import { myDesigns } from "../src/studio/my-designs.ts";
import { jwksOf, newKey, sign } from "@rustybuns/util/token";
import { setup, Sock, useWorld } from "./world-kit.ts";

useWorld();
const EQ = "https://eqosys.desk.test", HERE = "https://fm-daw.test";
const signer = { EQOSYS_SIGNING_KEY: await newKey() };
const tokenFor = (id: string) => sign(signer, EQ, { app: APP, user: { id, email: `${id}@b.test`, name: id }, source: "password", access: [] });
const ana = await tokenFor("ana"), bo = await tokenFor("bo");

const objects = new Map<string, { profile: Profile; kept: Map<string, unknown> }>();
function object(name: string) {
  let o = objects.get(name);
  if (!o) {
    const kept = new Map<string, unknown>();
    objects.set(name, o = { kept, profile: new Profile({ storage: { get: async (k) => kept.get(k), put: async (k, v) => { kept.set(k, structuredClone(v)); } } }) });
  }
  return o;
}
const env = { EQOSYS_URL: EQ, PROFILE: { idFromName: (n: string) => n, get: (id: unknown) => object(String(id)).profile } } as unknown as Parameters<typeof worker.fetch>[1];

const real = globalThis.fetch;
globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
  const req = new Request(input, init);
  return req.url.startsWith(EQ) ? Response.json(await jwksOf(signer)) : worker.fetch(req, env);
}) as typeof fetch;
afterAll(() => { globalThis.fetch = real; });

function browser(token: string | null) {
  const saved = new Map<string, string>();
  const storage = { getItem: (k: string) => saved.get(k) ?? null, setItem: (k: string, v: string) => { saved.set(k, v); } };
  return { saved, mine: myDesigns(HERE, () => token, storage) };
}
const names = async (b: ReturnType<typeof browser>) => (await b.mine.list())?.map((m) => m.design.name);

/** The studio's designs as one player's page has them. */
function page(ws: Sock) {
  return ws.sent.reduce<Design[]>((list, raw) => { const m = decodeDesignServer(raw); return m ? heardDesigns(list, m) : list; }, []);
}

test("make a design, pin it to a studio, a second player changes it live and takes a copy back", async () => {
  // Ana builds a room on /rooms.html: it is one of her designs, on her account, so another device has it too
  const laptop = browser(ana), phone = browser(ana), bos = browser(bo);
  laptop.saved.set(YOURS, JSON.stringify({ ...newArena({ outdoor: true, w: 60, d: 40 }), name: "Barn" }));
  expect(await names(laptop)).toEqual(["Barn"]);
  expect(await names(phone)).toEqual(["Barn"]);
  // the front door's DJ "Layout" step, on her phone, opens the Barn; signed out it opens the planner's first step
  const layout = FLOWS.find((f) => f.id === "dj")!.steps.find((s) => s.say === "Layout")!;
  expect(stepHref(layout, { designs: newest((await phone.mine.list())!.map((m) => m.design))?.id })).toBe("/rooms.html?design=built-room");
  expect(stepHref(layout)).toBe("/rooms.html");

  const { world, store, join } = await setup();
  const say = (ws: Sock, m: DesignClient) => world.webSocketMessage(ws as never, JSON.stringify(m));
  const a = (await join()).ws, b = (await join()).ws;

  const pinned = copyOf((await phone.mine.list())![0]!.design);
  say(a, { t: "design-put", design: pinned });
  expect(page(b).map((d) => d.name)).toEqual(["Barn"]);

  say(b, { t: "design-put", design: { ...page(b)[0]!, name: "Barn, louder" } });
  expect(page(a).map((d) => d.name)).toEqual(["Barn, louder"]);
  // someone who comes in later finds it as it now stands
  expect(page((await join()).ws).map((d) => d.name)).toEqual(["Barn, louder"]);

  expect(await bos.mine.keep(copyOf(page(b)[0]!))).toEqual({ ok: true });
  expect(await names(bos)).toEqual(["Barn, louder"]);
  // a copy each way: Ana's own is as she left it
  expect(await names(laptop)).toEqual(["Barn"]);

  say(a, { t: "design-bin", id: pinned.id });
  expect(page(b)).toEqual([]);
  expect(store.get("designs")).toEqual([]);
});

test("a stored value or a message that isn't a design is left out, and a bad save is refused", async () => {
  const good = { id: "d-1", name: "Kept", at: 1, def: newArena({ outdoor: true, w: 60, d: 40 }) };
  const t = await tokenFor("cy"), cy = browser(t);
  expect(await names(cy)).toEqual([]);
  const kept = [...objects.values()].at(-1)!.kept;
  kept.set("designs", [good, { id: "d-2", name: "No room" }, "junk"]);
  expect(await names(cy)).toEqual(["Kept"]);
  const put = (body: string) => fetch(`${HERE}/designs?token=${t}`, { method: "PUT", body }).then((r) => r.status);
  expect(await put(JSON.stringify({ id: "d-3", name: "x", at: 1, def: {} }))).toBe(400);
  expect(await put("{nope")).toBe(400);
  expect(await names(cy)).toEqual(["Kept"]);
  expect((await fetch(`${HERE}/designs`)).status).toBe(401);

  const { world, join } = await setup();
  const ws = (await join()).ws;
  world.webSocketMessage(ws as never, JSON.stringify({ t: "design-put", design: { ...good, def: "a barn" } }));
  expect(page((await join()).ws)).toEqual([]);
});

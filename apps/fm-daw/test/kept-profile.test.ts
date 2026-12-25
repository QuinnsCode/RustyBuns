// Pedal boards, speaker stacks and sets on your Profile (#6741): kept on one browser, the front door's flow step on a
// second browser signed in to the same account opens them. Through the real Worker, Profile and token check.
import { afterAll, expect, test } from "bun:test";
import Profile from "../src/profile.ts";
import worker from "../src/worker.ts";
import { APP } from "../src/account.ts";
import { FLOWS, savedHref, stepHref, type Newest } from "../src/paths.ts";
import { keptClient } from "../src/kept-client.ts";
import { FACTORY } from "../src/rack/presets.ts";
import { NPARAMS, clampParam } from "../src/engine/params.ts";
import { idOf, InstrumentsReply, KEPT_MAX, newestOf, PedalsReply, SetsReply, SetupsReply, StacksReply } from "../src/kept.ts";
import { jwksOf, newKey, sign } from "@rustybuns/util/token";

const EQ = "https://eqosys.kept.test", HERE = "https://fm-daw.test";
const signer = { EQOSYS_SIGNING_KEY: await newKey() };
const tokenFor = (id: string) => sign(signer, EQ, { app: APP, user: { id, email: `${id}@b.test`, name: id }, source: "password", access: [] });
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

/** One browser's clients, signed in as `token` (null: signed out). */
function browser(token: string | null) {
  const t = () => token;
  return {
    pedals: keptClient("pedals", PedalsReply, HERE, t),
    stacks: keptClient("stacks", StacksReply, HERE, t),
    sets: keptClient("sets", SetsReply, HERE, t),
    setups: keptClient("setups", SetupsReply, HERE, t),
    instruments: keptClient("instruments", InstrumentsReply, HERE, t),
  };
}
const step = (flow: string, say: string) => FLOWS.find((f) => f.id === flow)!.steps.find((s) => s.say === say)!;

const board = { ...FACTORY[1]!, name: "Crunch for Friday" };
const stack = { plan: "sealed", material: "mdf", braces: 2 };
const setup = { id: "b", on: true, kind: "pedals" as const, board: { name: "Dirt", pedals: [], cables: [{ from: "in", to: "out" }] } };
const set = [{ id: "dQw4w9WgXcQ", title: "Opener" }];

test("a stack, a board and a set kept on one browser are what the second browser's flow steps open", async () => {
  const laptop = browser(ana), phone = browser(ana), bos = browser(bo), out = browser(null);
  const at = Date.now();
  expect(await laptop.stacks.keep({ id: "sealed", name: "Sealed box", at, body: stack })).toEqual([{ id: "sealed", name: "Sealed box", at, body: stack }]);
  expect(await laptop.pedals.keep({ id: idOf(board.name), name: board.name, at, body: board })).toHaveLength(1);
  expect(await laptop.sets.keep({ id: "my-set", name: "My set", at, body: set })).toHaveLength(1);

  // the phone's front door aims each step at the newest of its kind
  const newest: Newest = { stacks: newestOf((await phone.stacks.list())!), pedals: newestOf((await phone.pedals.list())!), sets: newestOf((await phone.sets.list())!) };
  const opens = (flow: string, say: string) => stepHref(step(flow, say), newest);
  expect(opens("dj", "Speakers")).toBe("/speakers.html?stack=sealed");
  expect(opens("dj", "Set")).toBe("/decks.html?set=my-set");
  expect(opens("musician", "Tone")).toBe(step("musician", "Tone").href!); // a lesson's own link stays
  expect(stepHref(step("dj", "Speakers"))).toBe("/speakers.html"); // signed out, as before
  expect((await phone.stacks.list())![0]!.body).toEqual(stack);

  // each person's own, and nothing at all without an account
  expect(await bos.stacks.list()).toEqual([]);
  expect(await out.stacks.list()).toBeNull();
  expect(await out.stacks.keep({ id: "x", name: "x", at, body: stack })).toBeNull();

  // binned on the laptop, gone on the phone
  expect(await laptop.stacks.bin("sealed")).toEqual([]);
  expect(await phone.stacks.list()).toEqual([]);
});

test("a pedalboard saved in QDAW on one computer opens on the desk from another", async () => {
  await browser(ana).setups.keep({ id: "pedals-1", name: "Dirt", at: 1, body: setup });
  const [there] = (await browser(ana).setups.list())!;
  expect(there).toEqual({ id: "pedals-1", name: "Dirt", at: 1, body: setup });
  expect(savedHref("daw", there!.id)).toBe("/desk?stack=1&setup=pedals-1");
  expect(await browser(bo).setups.list()).toEqual([]);
});

const harp = { params: Array.from({ length: NPARAMS }, (_, i) => clampParam(i, 0.5)) };
test("an instrument kept before a knob was added still comes back, that knob at its lowest", async () => {
  const { instruments } = browser(ana), old = harp.params.slice(0, -1);
  await instruments.keep({ id: "i-1", name: "Harp", at: 1, body: { params: old } });
  expect((await browser(ana).instruments.list())!.map((i) => i.body.params)).toEqual([[...old, clampParam(NPARAMS - 1, NaN)]]);
  expect(await browser(bo).instruments.list()).toEqual([]);
});

test.each(["pedals", "stacks", "sets", "setups", "instruments"] as const)("%s: only a body of its own shape is kept, and no more than designs keep", async (kind) => {
  const t = await tokenFor(`cy-${kind}`);
  const put = (body: unknown) => fetch(`${HERE}/${kind}?token=${t}`, { method: "PUT", body: JSON.stringify(body) }).then((r) => r.status);
  expect(await put({ id: "a", name: "A", at: 1, body: "a barn" })).toBe(400);
  expect(await put({ id: "A B", name: "A", at: 1, body: [] })).toBe(400);
  expect((await fetch(`${HERE}/${kind}`)).status).toBe(401);
  const good = { pedals: board, stacks: stack, sets: set, setups: setup, instruments: harp }[kind];
  for (let i = 0; i < KEPT_MAX; i++) expect(await put({ id: `k-${i}`, name: `K ${i}`, at: i, body: good })).toBe(200);
  expect(await put({ id: "one-more", name: "More", at: 99, body: good })).toBe(409);
  expect(await put({ id: "k-0", name: "Changed", at: 100, body: good })).toBe(200);
});

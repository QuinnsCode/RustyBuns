// A room's tier online (#6624, src/tiers.ts): the real World and the real Lobby on a fake platform, joined the way the
// Worker sends people in (X-Tier, and a guest's address hash in X-Addr).
import { afterEach, expect, setSystemTime, test } from "bun:test";
import Lobby, { UsageReply } from "../src/lobby.ts";
import { CLOSE_FULL, type WorldEnv } from "../packages/desktop/world.ts";
import { GUEST_ROOMS_A_DAY, TIERS, tier, tierOf } from "../src/tiers.ts";
import { setup, useWorld } from "./world-kit.ts";

useWorld();
afterEach(() => setSystemTime());

const HOUR = 60 * 60 * 1000, T0 = Date.UTC(2026, 10, 28, 12);
const addr = (c: string) => c.repeat(64);
const settle = async () => { for (let i = 0; i < 20; i++) await Promise.resolve(); };

/** The edge's Lobby, shared by every room built with it. */
async function edge(env: ConstructorParameters<typeof Lobby>[1] = {}) {
  const store = new Map<string, unknown>();
  const ctx = {
    storage: {
      get: async (k: string) => store.get(k), put: async (k: string, v: unknown) => { store.set(k, structuredClone(v)); }, delete: async (k: string) => store.delete(k),
      list: async <T,>(o: { prefix: string }) => new Map([...store].filter(([k]) => k.startsWith(o.prefix))) as Map<string, T>,
    },
    gate: Promise.resolve() as Promise<unknown>, blockConcurrencyWhile: (f: () => Promise<unknown>) => (ctx.gate = f()),
  };
  const lobby = new Lobby(ctx, env);
  await ctx.gate;
  const worldEnv: WorldEnv = { LOBBY: { idFromName: () => "lobby", get: () => ({ fetch: (url, init) => lobby.fetch(new Request(url, init)) }) } };
  const usage = async () => UsageReply(await (await lobby.fetch(new Request("https://lobby/usage"))).json()).rooms ?? {};
  return { lobby, worldEnv, usage };
}
const guest = (a = addr("a")) => ({ "X-Tier": "guest", "X-Addr": a });

test("who gets which tier: no token is a guest, an account is an account, and a role on the account names its row", () => {
  expect([tierOf(null), tierOf([]), tierOf(["play"]), tierOf(["play", "alpha"])]).toEqual(["guest", "account", "account", "alpha"]);
  expect(TIERS.map((t) => [t.name, t.people, t.hours])).toEqual([["guest", 4, 1], ["account", 8, 3], ["alpha", 16, 8]]);
});

test("a practice room: four guests walk in, a fifth hears it holds 4, and at the hour everyone is let out and it is counted", async () => {
  setSystemTime(new Date(T0));
  const { worldEnv, usage } = await edge();
  const room = await setup(worldEnv, "my-studio-abcd");
  const four = [];
  for (let i = 0; i < 4; i++) four.push((await room.join({ ...guest(), "X-User-Id": `g${i}` })).ws);
  expect(four.map((ws) => ws.closed)).toEqual([null, null, null, null]);
  // each page is told the room's seats and when it closes, for the clock on its door
  expect(four[3]!.sent).toContainEqual({ t: "session", tier: "guest", people: 4, at: T0, until: T0 + HOUR });
  const fifth = (await room.join({ ...guest(), "X-User-Id": "g4" })).ws;
  expect(fifth.sent).toEqual([{ t: "full", why: "room", n: 4 }]);
  expect(fifth.closed).toBe(CLOSE_FULL);

  // the room's alarm is its closing time
  expect(room.ctx.alarmAt).toBe(T0 + HOUR);
  setSystemTime(new Date(T0 + HOUR));
  await room.world.alarm();
  for (const ws of four) {
    expect(ws.sent.at(-1)).toEqual({ t: "full", why: "time", n: 1 });
    expect(ws.closed).toBe(CLOSE_FULL);
  }
  await settle();
  expect((await usage())["2026-11"]).toEqual({ guest: { rooms: 1, hours: 1, byLimit: 1, turnedAway: 0 } });
});

test("a guest's address: one room at a time and a few a day; another address, or an account, still gets a room", async () => {
  setSystemTime(new Date(T0));
  const { worldEnv, usage } = await edge();
  const open = async (name: string, headers: Record<string, string>) => { const r = await setup(worldEnv, name); return { r, ws: (await r.join(headers)).ws }; };
  const first = await open("room-one", guest());
  expect(first.ws.closed).toBeNull();
  // a second at once from the same address is turned away; from another address it opens
  expect((await open("room-two", guest())).ws.sent).toEqual([{ t: "full", why: "day", n: GUEST_ROOMS_A_DAY }]);
  expect((await open("room-b", guest(addr("b")))).ws.closed).toBeNull();
  // the room given back after 20 minutes counts 20 minutes
  setSystemTime(new Date(T0 + HOUR / 3));
  first.r.leave(first.ws);
  await settle();
  for (let i = 1; i < GUEST_ROOMS_A_DAY; i++) {
    const again = await open(`room-again-${i}`, guest());
    expect(again.ws.closed).toBeNull();
    again.r.leave(again.ws);
    await settle();
  }
  expect((await open("room-over", guest())).ws.sent).toEqual([{ t: "full", why: "day", n: GUEST_ROOMS_A_DAY }]);
  // signed in, the same person gets an account's room: 8 people for 3 hours
  const mine = await open("room-mine", { "X-Tier": "account" });
  expect(mine.ws.sent).toContainEqual({ t: "session", tier: "account", people: tier("account").people, at: T0 + HOUR / 3, until: T0 + HOUR / 3 + 3 * HOUR });
  const month = (await usage())["2026-11"]!;
  expect(month.guest!.rooms).toBe(GUEST_ROOMS_A_DAY + 1);
  expect(month.guest!.turnedAway).toBe(2);
  expect(month.guest!.hours).toBeCloseTo(1 / 3, 5);
  expect(month.account!.rooms).toBe(1);
});

test("an event's room has no tier, and a guest naming an event keeps a guest's", async () => {
  setSystemTime(new Date(T0));
  const { worldEnv } = await edge();
  const key = "k".repeat(32);
  const event = await setup(worldEnv, "the-show-abcd");
  const host = (await event.join({ "X-Tier": "account" }, key, "event=ev_show1")).ws;
  expect(host.sent.some((m) => m.t === "session")).toBe(false);
  const sly = await setup(worldEnv, "sly-room-abcd");
  expect((await sly.join(guest(), key, "event=ev_made_up")).ws.sent).toContainEqual({ t: "session", tier: "guest", people: 4, at: T0, until: T0 + HOUR });
});

test("a tier's totals turn nobody away: past half of its rooms-at-once mark the owner's phone hears once, and past the mark rooms still open", async () => {
  setSystemTime(new Date(T0));
  const pushes: { url: string; body: string }[] = [], real = globalThis.fetch;
  globalThis.fetch = Object.assign(async (url: string | URL | Request, init?: RequestInit) => { pushes.push({ url: String(url), body: String(init?.body) }); return new Response("ok"); }, { preconnect: real.preconnect });
  try {
    const { worldEnv, usage } = await edge({ ALERT_NTFY: "https://ntfy.test/a-private-topic" });
    const mark = tier("guest").open, opened = [];
    for (let i = 0; i < mark + 1; i++) {
      const r = await setup(worldEnv, `room-${i}-abcd`);
      opened.push((await r.join(guest(addr("abcdef0123456789"[i]!)))).ws.closed);
      if (i === mark / 2 - 2) expect(pushes).toEqual([]);
      if (i === mark / 2 - 1) expect(pushes).toEqual([{ url: "https://ntfy.test/a-private-topic", body: `${mark / 2} open at once, the mark is ${mark}. Nobody is turned away.` }]);
    }
    expect(opened).toEqual(opened.map(() => null));
    // half, 80% and all of it: three pushes, none twice
    expect(pushes.length).toBe(3);
    expect((await usage())["2026-11"]!.guest).toMatchObject({ rooms: mark + 1, turnedAway: 0 });
  } finally { globalThis.fetch = real; }
});

test("the Lobby turns away a check-in whose tier it doesn't know", async () => {
  const { lobby } = await edge();
  const r = await lobby.fetch(new Request("https://lobby/admit", { method: "POST", body: JSON.stringify({ room: "x", tier: "gold" }) }));
  expect(r.status).toBe(400);
});

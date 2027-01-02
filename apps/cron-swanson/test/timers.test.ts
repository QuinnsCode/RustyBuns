import { afterAll, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseJson } from "@rustybuns/util/http";
import { Refusal, Timer, TimersReply } from "../src/api.ts";
import { api } from "../src/server.ts";
import { Store } from "../src/store.ts";
import { countdown, left, ringDue, ringWords, seconds, startTimers } from "../src/timers.ts";

const dir = mkdtempSync(join(tmpdir(), "cron-swanson-timers-"));
afterAll(() => rmSync(dir, { recursive: true }));

const at = (iso: string) => Date.parse(iso);

test("25 minutes from 10:00:50 rings at 10:25:50, through a pause, a restart and a nap", async () => {
  const file = join(dir, "timers.sqlite");
  let store = new Store(file), now = at("2026-12-31T10:00:50Z");
  let call = api(store, { now: () => now });
  const ask = async (method: string, path: string, body?: unknown) => {
    const res = await call(new Request(`http://localhost/api/timers${path}`, { method, body: body === undefined ? null : JSON.stringify(body) }));
    return { status: res.status, body: parseJson(await res.text()) };
  };
  const told: string[] = [];
  const ring = async (t: Timer) => { told.push(`${t.name}: ${ringWords(t)}`); return ""; };

  const t = Timer((await ask("POST", "", { name: "Boss fight", seconds: 25 * 60 })).body);
  expect(t.endsAt).toBe(at("2026-12-31T10:25:50Z"));
  expect((await ask("POST", "", { seconds: 0 })).status).toBe(400);

  // Ten minutes in, paused for an hour: the fifteen left are still there, and nothing rings meanwhile.
  now += 10 * 60_000;
  expect(Timer((await ask("POST", `/${t.id}/pause`)).body)).toMatchObject({ endsAt: null, leftMs: 15 * 60_000 });
  now += 60 * 60_000;
  expect(await ringDue(store, now, ring)).toEqual([]);
  const going = Timer((await ask("POST", `/${t.id}/resume`)).body);
  expect(going.endsAt).toBe(now + 15 * 60_000);

  // Quit and reopened five minutes later: ten minutes left.
  now += 5 * 60_000;
  store.db.close();
  store = new Store(file);
  call = api(store, { now: () => now });
  const open = TimersReply((await ask("GET", "")).body);
  expect(open.timers.map((x) => countdown(left(x, open.now)))).toEqual(["10:00"]);

  // A millisecond early it holds; at the end it rings, once.
  now = going.endsAt!;
  expect(await ringDue(store, now - 1, ring)).toEqual([]);
  await ringDue(store, now, ring);
  await ringDue(store, now + 1000, ring);
  expect(told).toEqual(["Boss fight: Time's up"]);
  const over = await ask("POST", `/${t.id}/pause`);
  expect([over.status, Refusal(over.body).error]).toEqual([409, "that timer is over"]);

  // Asleep through the end: one ring, saying how late. A cancelled one never rings.
  await ask("POST", "", { name: "Tea", seconds: 240 });
  const gone = Timer((await ask("POST", "", { name: "Gone", seconds: 60 })).body);
  expect((await ask("DELETE", `/${gone.id}`)).status).toBe(200);
  now += 10 * 60_000;
  await ringDue(store, now, ring);
  expect(told.slice(1)).toEqual(["Tea: Time's up, 6:00 late"]);
  store.db.close();
});

test("on the real clock, a shorter timer added later still rings on time", async () => {
  const store = new Store(), late: number[] = [], all = Promise.withResolvers<void>();
  const clock = startTimers(store, async (t) => { if (late.push(Date.now() - t.endsAt!) === 10) all.resolve(); return ""; });
  for (let i = 10; i >= 1; i--) {
    const t = Date.now();
    store.putTimer({ id: `t${i}`, name: `t${i}`, seconds: 1, startedAt: t, endsAt: t + i * 30, leftMs: 0, rangAt: null });
    clock.poke();
  }
  await all.promise;
  clock.stop();
  expect(Math.min(...late)).toBeGreaterThanOrEqual(0);
  expect(Math.max(...late)).toBeLessThan(2000);
  expect(store.nextTimerEnd()).toBeNull();
});

test("a length as a person types it", () => {
  expect(["25", "25m", "90s", "1h30m"].map(seconds)).toEqual([1500, 1500, 90, 5400]);
  for (const bad of ["", "0", "tea", "25h", "1.5h"]) expect(() => seconds(bad)).toThrow(/isn't a length/);
});

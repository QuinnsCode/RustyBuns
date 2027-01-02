import { expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { parseJson } from "@rustybuns/util/http";
import { Job, Refusal, Run } from "../src/api.ts";
import { GATES, gatesOff, withGates, type Parts } from "../src/gates.ts";
import { api } from "../src/server.ts";
import { Store } from "../src/store.ts";
import { deliver, tick } from "../src/ticker.ts";

const START = Date.parse("2026-12-31T08:59:30Z");
const SEATS = [
  { id: "pr1", kind: "agent", board: "PR agent", task: "Merge the mythic pull requests" },
  { id: "w1", kind: "agent", task: "Draw the mythic masters roads" },
  { id: "w2", kind: "agent", task: "Fix a lamp" },
];

/** A Cron Swanson with gates on, a pretend battery, script and office, and one vitamins job due every 12 hours. */
async function setup(over: Partial<Parts> = {}) {
  const told: [string, string][] = [], kept: string[] = [], log: string[] = [], box = { out: "", power: "95%; charging; 1:00 remaining", ran: 0 };
  const parts: Parts = {
    power: async () => box.power,
    run: async () => { box.ran++; return { code: 0, out: box.out, err: "" }; },
    seats: async () => SEATS,
    tell: async (id, text) => { told.push([id, text]); },
    keep: (n) => { kept.push(n); },
    log: (l) => { log.push(l); },
    ...over,
  };
  const store = new Store(), send = withGates(deliver, parts);
  let now = START;
  const call = api(store, { now: () => now, send, gates: true });
  const ask = async (action: unknown) => {
    const res = await call(new Request("http://localhost/api/jobs", { method: "POST", body: JSON.stringify({ app: "repo", name: "Vitamins", tags: [], cadence: { kind: "every", minutes: 720 }, tz: "UTC", action }) }));
    return { status: res.status, body: parseJson(await res.text()) };
  };
  const made = await ask({ kind: "gate", script: "vitamins" });
  expect(made.status).toBe(201);
  const fire = async () => { now += 720 * 60_000; return (await tick(store, now, send))[0]!; };
  return { told, kept, log, box, ask, fire, job: Job(made.body) };
}

test("a gate whose script prints nothing wakes nobody; one that prints sends one prompt, to the worker on that app", async () => {
  const g = await setup();
  expect((await g.fire()).status).toBe("ok");
  expect([g.told, g.kept]).toEqual([[], ["vitamins"]]);

  g.box.out = "[mythic-masters] tests grew\n[mythic-masters] notes grew\n";
  expect(Run(await g.fire())).toMatchObject({ status: "woke", error: "2 found, 1 told" });
  expect(g.told.map(([to]) => to)).toEqual(["w1"]);
  expect(g.told[0]![1]).toContain("- [mythic-masters] tests grew\n- [mythic-masters] notes grew");
});

test("nobody on the app: the PR agent gets one prompt with the three worst, and how to see the rest", async () => {
  const g = await setup();
  g.box.out = ["qcrm", "two-fronts", "eqosys", "load-in", "repo"].map((a) => `[${a}] off`).join("\n");
  await g.fire();
  expect(g.told.map(([to]) => to)).toEqual(["pr1"]);
  expect(g.told[0]![1]).toContain("- [qcrm] off\n- [two-fronts] off\n- [eqosys] off\n2 more: bun scripts/vitamins.ts --all");
});

test("a prompt nobody could take is not remembered as said", async () => {
  const g = await setup({ tell: async () => { throw new Error("the office is shut"); } });
  g.box.out = "[mythic-masters] tests grew";
  expect(await g.fire()).toMatchObject({ status: "failed", error: "the office is shut" });
  expect(g.kept).toEqual([]);
});

test("not charging: the script doesn't run, and the log says so", async () => {
  const g = await setup();
  for (const power of ["97%; discharging; 2:13 remaining", "80%; AC attached; not charging", ""]) {
    g.box.power = power;
    expect((await g.fire()).status).toBe("skipped");
  }
  expect([g.box.ran, g.told.length, g.log.length]).toEqual([0, 0, 3]);
  expect(g.log[0]).toContain("97%; discharging");
});

test("the API can't add a script that isn't on the list, a command or arguments, and a server with gates off takes no gate", async () => {
  const g = await setup();
  const odd = await g.ask({ kind: "gate", script: "rm-everything" });
  expect([odd.status, Refusal(odd.body).error]).toEqual([400, "action.script: one of vitamins"]);
  for (const script of ["../scripts/kick.ts", "vitamins --all", "constructor"]) expect((await g.ask({ kind: "gate", script })).status).toBe(400);
  expect(Job((await g.ask({ kind: "gate", script: "vitamins", args: ["x"], command: "rm" })).body).action).toEqual({ kind: "gate", script: "vitamins" });

  const store = new Store(), hosted = api(store, { now: () => START });
  const body = { name: "V", tags: [], cadence: { kind: "every", minutes: 720 }, tz: "UTC", action: { kind: "gate", script: "vitamins" } };
  expect((await hosted(new Request("http://localhost/api/jobs", { method: "POST", body: JSON.stringify({ app: "repo", ...body }) }))).status).toBe(403);
  expect((await hosted(new Request("http://localhost/api/apps/repo/jobs", { method: "PUT", body: JSON.stringify({ jobs: [{ key: "v", ...body }] }) }))).status).toBe(403);
  // One that is already in the database doesn't run there either.
  store.put({ ...g.job, nextAt: START });
  expect((await tick(store, START))[0]).toMatchObject({ status: "failed", error: "gates are off on this server" });
});

test("gates are on only with the setting, on this machine only, in an office terminal", () => {
  const env = { CRON_SWANSON_GATES: "1", AGENT_OFFICE_WORKER_ID: "w", AGENT_OFFICE_HOOK_URL: "http://127.0.0.1:1" };
  expect(gatesOff(env, "127.0.0.1")).toBeNull();
  for (const off of [gatesOff({ ...env, CRON_SWANSON_GATES: undefined }, "127.0.0.1"), gatesOff(env, undefined), gatesOff(env, "0.0.0.0"), gatesOff({ CRON_SWANSON_GATES: "1" }, "127.0.0.1")]) expect(off).toBeString();
  for (const g of GATES.values()) expect(existsSync(join(import.meta.dir, "../../..", g.script))).toBe(true);
});

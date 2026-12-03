// #6882: the owner elects a conductor on its card (on the shared password, only from the office's own computer, #6906); home --merged keeps it and sends a plain merged worker home, and an
// agent's `office-workers home <conductor>` is turned away. One journey through the patched office's own code.
import { expect, setDefaultTimeout } from "bun:test";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { Readable } from "node:stream";
import { conductorBin, conductorClicks, conductorHooks, conductorLeave, conductorManager, conductorRow } from "../scripts/conductor.ts";
import { fromHere } from "../live/conductor.ts";
import { beforePinned, pinnedTest, unpackPinned } from "./pinned.ts";

// the first run downloads the pinned release into .cache, as rustybunsify.ts does
setDefaultTimeout(30_000);

type Handler = (ctx: unknown, c: unknown, msg: unknown) => void;
let srv = "", bin = "";
let WorkerManager: { prototype: object };
let workerHandlers: Record<string, Handler>;
beforePinned(async () => {
  const pkg = await unpackPinned();
  srv = path.join(pkg, "dist/server/server");
  bin = path.join(pkg, "bin/office-workers.js");
  writeFileSync(path.join(srv, "rb-conductor.js"), `export * from ${JSON.stringify(path.join(import.meta.dir, "../live/conductor.ts"))};\n`);
  const change = (file: string, f: (js: string) => string) => writeFileSync(file, f(readFileSync(file, "utf8")));
  for (const [rel, f] of [["leave-on-merge.js", conductorLeave], ["hooks/office-workers.js", conductorHooks], ["office-workers.js", conductorRow]] as const)
    change(path.join(srv, rel), f);
  change(bin, conductorBin);
  // the release's node_modules aren't installed here: the manager and the socket handlers keep no imports, and get the few names they use
  const strip = (js: string) => js.replace(/^import (?!.*rb-conductor).*$/gm, "");
  change(path.join(srv, "workers/manager.js"), (js) => strip(conductorManager(js)));
  change(path.join(srv, "ws/handlers/workers.js"), (js) => strip(conductorClicks(js)));
  Object.assign(globalThis, {
    str: (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : ""),
    workerOf: (ctx: { floor: { workers: { get(id: string): unknown } } }, id: string) => ({ floor: ctx.floor, info: ctx.floor.workers.get(id), wid: id }),
  });
  ({ WorkerManager } = await import(path.join(srv, "workers/manager.js")));
  ({ workerHandlers } = await import(path.join(srv, "ws/handlers/workers.js")));
});

pinnedTest("the owner elects Byte conductor; home --merged keeps it and sends Pip home; an agent can't send it home by name", async () => {
  const { officeWorkers } = await import(path.join(srv, "hooks/office-workers.js"));
  const { landedWork } = await import(path.join(srv, "leave-on-merge.js"));
  const { DESKS } = await import(path.join(srv, "../shared/layout.js"));
  const { main } = await import(bin);

  const agent = (id: string, name: string, desk: number, createdBy: string, branch: string) => ({
    id, name, kind: "agent", deskId: DESKS[desk].id, status: "done", viewers: [] as string[], createdBy, createdAt: 1, worktree: { path: `.agent-office/worktrees/${branch}`, branch },
  });
  const byte = agent("w1", "Byte", 0, "Ryan", "byte-1"), pip = agent("w2", "Pip", 1, "Byte", "pip-2"), nova = agent("w3", "Nova", 2, "Byte", "nova-3");
  const pixel = agent("w4", "Pixel", 3, "Ryan", "pixel-4");
  Object.assign(pixel, { status: "working" });
  const pulls = [
    { number: 11, state: "MERGED", headRefName: "byte-1", title: "Byte's own fix", url: "u11" },
    { number: 12, state: "MERGED", headRefName: "pip-2", title: "Pip's task", url: "u12" },
    { number: 13, state: "OPEN", headRefName: "nova-3", title: "Nova's task", url: "u13" },
  ];
  const seated = new Map([byte, pip, nova, pixel].map((info) => [info.id, { info }]));
  const toasts: string[] = [], warned: string[] = [], sent: string[] = [];
  const workers = Object.assign(Object.create(WorkerManager.prototype), {
    workers: seated, emitUpdate: () => {}, persist: () => {},
    list: () => [...seated.values()].map((w) => w.info), get: (id: string) => seated.get(id)?.info,
    authenticate: (id: string, token: string) => (id === "w4" && token === "t" ? pixel : undefined),
    deskOccupied: () => true,
  });
  // a getter on the prototype: assigning it throws, so it is defined on the fake itself
  Object.defineProperty(workers, "officeDefault", { value: {} });
  const floor = {
    id: "f", def: { name: "RustyBuns" }, plan: { wing: 0 }, project: {}, github: { pulls: { items: pulls } }, queue: { state: () => ({ tasks: [] }) }, workers,
    landed: (w: unknown) => landedWork(w, pulls, [], () => []),
    sendHome: async (id: string) => { sent.push(id); seated.delete(id); return {}; },
  };
  const ctx = {
    floor, workerFloor: () => floor, floors: new Map([["f", floor]]), leaveOnMerge: { on: false }, ledger: {}, machine: {},
    // upstream's rule: an admin account, or any guest on the shared password (#6906)
    meOf: (account?: string) => ({ admin: account === "owner" || !account }),
    warn: (_c: unknown, e: string) => e && warned.push(e), toastFloor: (_f: unknown, m: string) => toasts.push(m),
  };

  // on Byte's card: a member's click is turned away, the owner's elects it
  workerHandlers["worker.conduct"]!(ctx, { peer: { name: "Sam" }, accountId: "member" }, { workerId: "w1", on: true });
  expect(warned).toEqual(["Only the owner elects a conductor"]);
  expect("conductor" in byte).toBe(false);
  // on the shared password: a guest through the phone's tunnel is turned away, one at the office's own computer counts
  workerHandlers["worker.conduct"]!(ctx, { peer: { name: "Pat" }, ws: { __rbHere: fromHere("127.0.0.1", { "x-forwarded-for": "100.64.0.7" }) } }, { workerId: "w1", on: true });
  expect(warned.at(-1)).toBe("On the shared password, only the office's own computer elects a conductor (or an admin account): make one with agent-office accounts invite <name> --admin");
  expect("conductor" in byte).toBe(false);
  workerHandlers["worker.conduct"]!(ctx, { peer: { name: "Ryan" }, ws: { __rbHere: fromHere("::ffff:127.0.0.1", {}) } }, { workerId: "w1", on: true });
  expect(byte).toMatchObject({ conductor: { by: "Ryan" } });
  expect(toasts.at(-1)).toBe("⚡ Ryan made Byte a conductor: only the owner sends it home");
  // headers of the wrong shape never pass for the office's own computer
  expect(fromHere("127.0.0.1", "x-forwarded-for: 1.2.3.4")).toBe(false);
  expect(fromHere("127.0.0.1", null)).toBe(false);

  // Pixel, an agent, runs office-workers on its hook token
  const fetch = async (href: string, init: { method: string; headers: Record<string, string>; body?: string }) => {
    let status = 0, body = "";
    const res = { writeHead: (s: number) => void (status = s), end: (j: string) => void (body = j) };
    await officeWorkers(ctx, Object.assign(Readable.from(init.body ? [Buffer.from(init.body)] : []), init), res, new URL(href));
    return new Response(body, { status });
  };
  const run = async (...argv: string[]) => {
    const out: string[] = [], err: string[] = [];
    const env = { AGENT_OFFICE_HOOK_URL: "http://127.0.0.1:1", AGENT_OFFICE_WORKER_ID: "w4", AGENT_OFFICE_HOOK_TOKEN: "t" };
    const code = await main(argv, { env, fetch, out: (s: string) => out.push(s), err: (s: string) => err.push(s) });
    return { code, out: out.join("\n"), err: err.join("\n") };
  };

  // the list labels it and says whom it oversees
  const list = await run("list");
  expect(list.out).toContain("Byte (conductor) · done");
  expect(list.out).toContain("oversees Pip (PR #12 merged), Nova (PR #13 open)");
  expect(JSON.parse((await run("list", "--json")).out).workers[0]).toMatchObject({ name: "Byte", conductor: true, staying: "conducting" });

  // the blanket keeps it, says so, and sends the plain merged worker home
  const merged = await run("home", "--merged");
  expect(merged.out).toContain("– kept Byte: conducting (PR #11 merged)");
  expect(merged.out).toContain("✓ Pip went home");
  expect(sent).toEqual(["w2"]);

  // by name, it's the owner's
  const named = await run("home", "Byte");
  expect(named.out + named.err).toContain("Byte is a conductor, and sending it home is the owner's");
  expect(sent).toEqual(["w2"]);
});

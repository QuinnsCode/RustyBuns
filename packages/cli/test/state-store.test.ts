// Where Alchemy state lives (#2237): the one guard, the stack it generates for each store, the .env.schema line,
// whose lock a deploy takes, and `rustybuns state export|import` moving state between two real stores.
import { expect, setDefaultTimeout, test } from "bun:test";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { Effect } from "effect";
import { Bad } from "@rustybuns/shell-bun/guard";
import { decodeConfig } from "../src/config-schema.ts";
import type { RustyBunsConfig } from "../src/config.ts";
import { generateAlchemy } from "../src/gen/alchemy.ts";
import { generateEnvSchema } from "../src/wheel.ts";
import { STATE_URL_ENV, StateStore, ownLock, stateMoveScript } from "../src/state-store.ts";

setDefaultTimeout(60_000);

const cfg = (state?: unknown) => ({
  name: "shop",
  worker: { main: "src/index.ts", compatibilityDate: "2026-06-01", compatibilityFlags: [] },
  bindings: {},
  targets: { edge: { provider: "cloudflare" } },
  experimental: { wheel: "human" },
  ...(state === undefined ? {} : { state }),
}) as unknown as RustyBunsConfig;

test("the guard: shared by default, project, postgres with or without a 1Password reference; any other shape throws Bad", () => {
  expect(StateStore(undefined)).toEqual({ kind: "shared" });
  expect(StateStore("project")).toEqual({ kind: "project" });
  expect(StateStore("postgres")).toEqual({ kind: "postgres" });
  expect(StateStore({ postgres: {} })).toEqual({ kind: "postgres" });
  expect(StateStore({ postgres: { urlOp: "op://deploy/state-db/url" } })).toEqual({ kind: "postgres", urlOp: "op://deploy/state-db/url" });
  for (const wrong of ["local", "", 5, null, [], { postgres: { urlOp: "postgres://u:p@h/db" } }, { postgres: {}, extra: 1 }, { neon: {} }])
    expect(() => StateStore(wrong)).toThrow(Bad);
});

test("the config reader uses the same guard, and postgres needs the wheel that resolves its URL", async () => {
  const problems = (c: unknown) => Effect.runPromise(decodeConfig(c).pipe(Effect.match({ onFailure: (e) => e.problems, onSuccess: () => [] })));
  expect(await problems(cfg("postgres"))).toEqual([]);
  expect(await problems(cfg({ postgres: { urlOp: "op://deploy/state-db/url" } }))).toEqual([]);
  expect(await problems(cfg({ postgres: { urlOp: "plain" } }))).toEqual([`state: postgres.urlOp: a 1Password reference like "op://vault/item/field"`]);
  expect(await problems({ ...cfg("postgres"), experimental: undefined })).toEqual([expect.stringContaining(`reads its URL from ${STATE_URL_ENV} through .env.schema, which needs experimental.wheel`)]);
});

test("the generated stack: localState for shared and project, postgresState reading the URL by name for postgres", () => {
  for (const s of [undefined, "shared", "project"]) {
    const stack = generateAlchemy(cfg(s));
    expect(stack).toContain("state: Alchemy.localState() },");
    expect(stack).not.toContain("postgresState");
  }
  const pg = generateAlchemy(cfg("postgres"));
  expect(pg).toContain(`import { postgresState } from "@alchemy.run/sql/PostgresState";`);
  expect(pg).toContain(`import * as Config from "effect/Config";`);
  expect(pg).toContain(`state: postgresState({ url: Config.Redacted("${STATE_URL_ENV}") }) },`);
  expect(pg).not.toContain("localState");
  // A box-only stack has no Config import of its own: postgres brings it.
  const box = { name: "hippo", bindings: {}, targets: { box: { provider: "hetzner" } }, state: "postgres", experimental: { wheel: "human" } } as unknown as RustyBunsConfig;
  expect(generateAlchemy(box)).toContain(`import * as Config from "effect/Config";`);
});

test(".env.schema names the state URL for the stack only, never a value; urlOp makes it a 1Password reference", () => {
  expect(generateEnvSchema(cfg())).toBeNull();
  const plain = generateEnvSchema(cfg("postgres"))!;
  expect(plain).toContain(`# For the stack only (Alchemy's postgresState: the postgres:// URL of the database holding this stack's deploy state): from the shell.\n# @sensitive\n${STATE_URL_ENV}=\n`);
  const vaulted = generateEnvSchema(cfg({ postgres: { urlOp: "op://deploy/state-db/url" } }))!;
  expect(vaulted).toContain(`${STATE_URL_ENV}=op(op://deploy/state-db/url)`);
  expect(vaulted).toContain("# @initOp(allowAppAuth=true)");
});

test("our lock is for the shared local store only: postgres takes its own advisory lock per (stack, stage)", () => {
  expect(ownLock(StateStore(undefined))).toBe(true);
  expect(ownLock(StateStore("shared"))).toBe(true);
  expect(ownLock(StateStore("project"))).toBe(false);
  expect(ownLock(StateStore("postgres"))).toBe(false);
});

// Two real local stores: projects beside this package's own Alchemy (its devDependencies), each with its own .alchemy/state.
// Their node_modules is this package's, plus @rustybuns/cli itself (the move script imports it, as an app's would).
const pkg = resolve(import.meta.dir, ".."), deps = join(pkg, "node_modules");
function project() {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), "rb-state-move-")));
  const nm = join(dir, "node_modules");
  mkdirSync(join(nm, "@rustybuns"), { recursive: true });
  for (const name of readdirSync(deps)) if (name !== "@rustybuns") symlinkSync(join(deps, name), join(nm, name), "dir");
  for (const name of readdirSync(join(deps, "@rustybuns"))) symlinkSync(join(deps, "@rustybuns", name), join(nm, "@rustybuns", name), "dir");
  symlinkSync(pkg, join(nm, "@rustybuns", "cli"), "dir");
  mkdirSync(join(dir, ".rustybuns"));
  return dir;
}
function run(dir: string, script: string) {
  writeFileSync(join(dir, ".rustybuns", "run.ts"), script);
  const r = Bun.spawnSync([process.execPath, ".rustybuns/run.ts"], { cwd: dir, stderr: "pipe", stdout: "pipe", env: { ...process.env, DO_NOT_TRACK: "1" } });
  return { code: r.exitCode, out: r.stdout.toString() + r.stderr.toString() };
}
const SEED = `
import * as Alchemy from "alchemy";
import { State } from "alchemy/State";
import * as NodeServices from "@effect/platform-node/NodeServices";
import * as Effect from "effect/Effect";
import * as Redacted from "effect/Redacted";
const record = (fqn: string, props: object) => ({ resourceType: "Test.Thing", namespace: undefined, fqn, logicalId: fqn, instanceId: fqn + "-1",
  providerVersion: 0, status: "created", downstream: [], bindings: [], props, attr: { id: fqn + "-id" } });
await Effect.runPromise(Effect.gen(function* () {
  const s = yield* yield* State;
  yield* s.set({ stack: "shop", stage: "dev", fqn: "Db", value: record("Db", { token: Redacted.make("s3cret") }) });
  yield* s.set({ stack: "shop", stage: "prod", fqn: "Worker", value: record("Worker", { name: "shop" }) });
  yield* s.setOutput({ stack: "shop", stage: "prod", value: { url: "https://shop.example.com" } });
  yield* s.set({ stack: "other", stage: "dev", fqn: "Kv", value: record("Kv", {}) });
}).pipe(Effect.provide(Alchemy.localState()), Effect.provide(NodeServices.layer)));
`;

test("state export then import moves one app's state, secrets and stack outputs included, into another store", () => {
  const from = project(), to = project();
  expect(run(from, SEED).code).toBe(0);
  const local = StateStore("shared");
  const a = join(from, "export.json"), b = join(to, "again.json");

  const exported = run(from, stateMoveScript({ op: "export", store: local, stack: "shop", file: a }));
  expect(exported.out).toContain("exported 2 resources and 1 stack outputs of shop");
  expect(statSync(a).mode & 0o777).toBe(0o600);
  const file = JSON.parse(readFileSync(a, "utf8"));
  expect(file.resources.map((r: { stack: string; stage: string; fqn: string }) => `${r.stack}/${r.stage}/${r.fqn}`)).toEqual(["shop/dev/Db", "shop/prod/Worker"]);
  // Alchemy's own encoding: the secret is kept (a real deploy needs it), not "<redacted>".
  expect(readFileSync(a, "utf8")).toContain(`"__redacted__": "s3cret"`);

  writeFileSync(join(to, "export.json"), readFileSync(a));
  const imported = run(to, stateMoveScript({ op: "import", store: local, stack: "shop", file: join(to, "export.json") }));
  expect(imported.out).toContain("imported 2 resources and 1 stack outputs of shop");
  expect(run(to, stateMoveScript({ op: "export", store: local, stack: "shop", file: b })).code).toBe(0);
  expect(JSON.parse(readFileSync(b, "utf8"))).toEqual(file);

  // Into a store that already holds that stage: refused, nothing written over.
  const again = run(to, stateMoveScript({ op: "import", store: local, stack: "shop", file: join(to, "export.json") }));
  expect(again.code).not.toBe(0);
  expect(again.out).toContain("already has 1 resources in this store");
  // One stage only, and a file of the wrong shape stops before it touches the store.
  const c = join(from, "dev.json");
  expect(run(from, stateMoveScript({ op: "export", store: local, stack: "shop", stage: "dev", file: c })).out).toContain("exported 1 resources and 0 stack outputs");
  writeFileSync(join(to, "bad.json"), JSON.stringify({ resources: [{ stack: "shop", stage: "x" }], outputs: [] }));
  const bad = run(to, stateMoveScript({ op: "import", store: local, stack: "shop", file: join(to, "bad.json") }));
  expect(bad.code).not.toBe(0);
  expect(bad.out).toContain("resources.0.fqn");
});

// Postgres's advisory lock, on a throwaway cluster from the Postgres server binary (ubuntu-latest has one, so CI never skips it).
const initdb = Bun.which("initdb") ?? [...new Bun.Glob("/usr/lib/postgresql/*/bin/initdb").scanSync()].at(-1) ?? null;
test.skipIf(!initdb && !process.env.CI)("two deploys of one (stack, stage) on postgres state cannot both hold it", async () => {
  if (!initdb) throw new Error("no Postgres server binary (initdb) on this runner: CI must have one, or this test never runs");
  const bin = resolve(initdb, "..");
  const data = mkdtempSync(join(tmpdir(), "rb-pg-")), port = 20000 + Math.floor(Math.random() * 20000);
  expect(Bun.spawnSync([join(bin, "initdb"), "-D", data, "-U", "postgres", "--auth=trust"], { stdout: "ignore", stderr: "pipe" }).exitCode).toBe(0);
  expect(Bun.spawnSync([join(bin, "pg_ctl"), "-D", data, "-w", "-o", `-p ${port} -k ${data} -c listen_addresses=127.0.0.1`, "start"], { stdout: "ignore", stderr: "pipe" }).exitCode).toBe(0);
  try {
    const dir = project();
    const script = `
import { State } from "alchemy/State";
import { postgresState } from "@alchemy.run/sql/PostgresState";
import * as Config from "effect/Config";
import * as Effect from "effect/Effect";
import * as Exit from "effect/Exit";
const store = () => postgresState({ url: Config.Redacted("${STATE_URL_ENV}") });
const list = Effect.gen(function* () { const s = yield* yield* State; return yield* s.list({ stack: "shop", stage: "prod" }); });
// The outer store holds (shop, prod) for the whole program; a second store asking for it is refused.
const second = await Effect.runPromise(Effect.gen(function* () {
  yield* list;
  return yield* Effect.exit(list.pipe(Effect.provide(store())));
}).pipe(Effect.provide(store())));
console.log(Exit.isFailure(second) ? "SECOND REFUSED" : "SECOND HELD IT TOO");
`;
    writeFileSync(join(dir, ".rustybuns", "run.ts"), script);
    const r = Bun.spawnSync([process.execPath, ".rustybuns/run.ts"], { cwd: dir, stdout: "pipe", stderr: "pipe",
      env: { ...process.env, DO_NOT_TRACK: "1", [STATE_URL_ENV]: `postgres://postgres@127.0.0.1:${port}/postgres` } });
    expect(r.stdout.toString() + r.stderr.toString()).toContain("SECOND REFUSED");
  } finally {
    Bun.spawnSync([join(bin, "pg_ctl"), "-D", data, "-m", "immediate", "stop"], { stdout: "ignore", stderr: "ignore" });
  }
});

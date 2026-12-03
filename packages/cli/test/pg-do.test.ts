import { expect, test } from "bun:test";
import { Effect } from "effect";
import { decodeConfig } from "../src/config-schema.ts";
import { generateAlchemy } from "../src/gen/alchemy.ts";

// A hyperdrive's edge twin as Postgres in a Durable Object (#6205): previews get the DO, REAL stages their Hyperdrive.
const app = (pg: object, worker: object = {}) => ({
  name: "shop", worker: { main: "src/worker.ts", compatibilityDate: "2026-06-01", compatibilityFlags: ["nodejs_compat"], ...worker },
  bindings: { DATABASE_URL: { type: "secret", optional: true }, HYPERDRIVE: { type: "hyperdrive", urlSecret: "DATABASE_URL", ...pg } },
  targets: { edge: { provider: "cloudflare" } },
});
const problems = (c: unknown) =>
  Effect.runPromise(decodeConfig(c).pipe(Effect.match({ onFailure: (e) => e.problems, onSuccess: () => [] })));
const stack = async (c: unknown, stage?: string) => generateAlchemy(await Effect.runPromise(decodeConfig(c)), [], stage);

test("edge: the wrong shape is refused by the config reader, with the guard the generator reads it with", async () => {
  expect(await problems(app({ edge: "do" }))).toEqual([]);
  expect(await problems(app({ edge: { do: { person: "ryan", worker: "pg-host" } } }))).toEqual([]);
  expect(await problems(app({ edge: "neon" }))).toEqual([`bindings.HYPERDRIVE.edge: "do", or { do: { person?, worker? } }`]);
  expect(await problems(app({ edge: { do: {}, neon: {} } }))).toEqual([`bindings.HYPERDRIVE.edge: "do", or { do: { person?, worker? } }`]);
  expect(await problems(app({ edge: { do: { person: "Ryan Q" } } }))).toEqual([`bindings.HYPERDRIVE.edge: do.person: lowercase letters, digits and dashes, at most 48`]);
  // A DO-only binding needs no URL secret, and a REAL stage of it is refused when the stack is generated.
  const only = { ...app({}), bindings: { HYPERDRIVE: { type: "hyperdrive", edge: "do" } } };
  expect(await problems(only)).toEqual([]);
  await expect(stack(only, "prod")).rejects.toThrow(`HYPERDRIVE: edge: "do" serves ephemeral stages only (previews), and stage prod is REAL`);
});

test("a preview stage binds the person's DO in Hyperdrive's shape: no Hyperdrive, no Neon, no NEON_API_KEY", async () => {
  const a = await stack(app({ origin: { neon: { branch: "dev" } }, edge: "do" }), "pr-12");
  expect(a).not.toContain("Hyperdrive.Connection");
  expect(a).not.toContain("Neon");
  expect(a).toContain(`HYPERDRIVE: {"connectionString":"postgres://postgres@shop.rustybuns-do:5432/pr-12","host":"shop.rustybuns-do","port":5432,"user":"postgres","password":"","database":"pr-12"}`);
  expect(a).toContain(`RB_PG: Cloudflare.DurableObject("RB_PG", { className: "Pg", scriptName: "rustybuns-pg" })`);
  expect(a).toContain(`import { pgDoPlugin } from "@rustybuns/cli/pg-do";`);
  expect(a).toContain(`build: { input: { plugins: [pgDoPlugin("src/worker.ts")] } }`);
  // person and worker from the config; a stage name the DO's env can't take is lowered.
  const b = await stack(app({ edge: { do: { person: "ryan", worker: "pg-host" } } }), "Test_Ryan");
  expect(b).toContain(`postgres://postgres@ryan.rustybuns-do:5432/test-ryan`);
  expect(b).toContain(`scriptName: "pg-host"`);
});

test("REAL stages, rustybuns dev and a plain hyperdrive keep the Hyperdrive they had", async () => {
  const hd = `export const HYPERDRIVE = Cloudflare.Hyperdrive.Connection("HYPERDRIVE", { origin: Config.Redacted("DATABASE_URL").pipe(Config.map(pgOrigin)) });`;
  const plain = await stack(app({}), "pr-12");
  expect(plain).toContain(hd);
  expect(plain).not.toContain("RB_PG");
  for (const stage of ["prod", undefined]) expect(await stack(app({ edge: "do" }), stage)).toBe(await stack(app({}), stage));
  // An adopting stack is REAL whatever its stage is called.
  const adopt = { ...app({ edge: "do" }), targets: { edge: { provider: "cloudflare", adopt: true } } };
  expect(await stack(adopt, "pr-12")).not.toContain("RB_PG");
});

test("the DO twin refuses what it can't serve: a prebuilt bundle, a binding named RB_PG", async () => {
  await expect(stack(app({ edge: "do" }, { builtMain: "dist/worker.js" }), "pr-1")).rejects.toThrow("needs the stack to bundle the Worker");
  const base = app({ edge: "do" });
  const clash = { ...base, bindings: { ...base.bindings, RB_PG: { type: "var", value: "x" } } };
  await expect(stack(clash, "pr-1")).rejects.toThrow("binds the Durable Object as RB_PG");
});

import { describe, expect, test } from "bun:test";
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { closure, refsIn } from "./get.ts";

const apps = new Set(["voxmodel", "splat-spray", "splat-rooms", "eqosys"]);

describe("refsIn", () => {
  test("tells code another app imports from files it only names", () => {
    const text = [
      `import { tile } from "../../splat-spray/src/tile.ts";`,
      `const where = "apps/eqosys/content/";`,
      `import x from "../src/own.ts";`,
      `import y from "../../nope/x.ts";`,
    ].join("\n");
    const r = refsIn("apps/splat-rooms/src/a.ts", text, apps, "splat-rooms");
    expect([...r.imports]).toEqual(["splat-spray"]);
    expect([...r.files]).toEqual(["eqosys"]);
  });

  test("tests and data JSON only list paths; config JSON still counts", () => {
    const named = `const x = "apps/eqosys/content/a.md"; import y from "../../splat-spray/x.ts";`;
    for (const f of ["apps/splat-rooms/test/a.test.ts", "apps/splat-rooms/src/a.spec.ts", "apps/splat-rooms/src/catalog.json"]) {
      const r = refsIn(f, named, apps, "splat-rooms");
      expect(r.imports.size + r.files.size).toBe(0);
    }
    for (const f of ["apps/splat-rooms/tsconfig.json", "apps/splat-rooms/package.json"]) {
      expect([...refsIn(f, `{"extends": "../eqosys/tsconfig.json"}`, apps, "splat-rooms").files]).toEqual(["eqosys"]);
    }
  });

  test("a path that doesn't climb out to apps/ is the app's own", () => {
    const r = refsIn("apps/splat-rooms/src/deep/a.ts", `import z from "../../splat-spray/x.ts";`, apps, "splat-rooms");
    expect(r.imports.size + r.files.size).toBe(0);
  });
});

describe("closure, on this repo", () => {
  const root = join(import.meta.dir, "..");
  const all = new Set(readdirSync(join(root, "apps")).filter((a) => a !== "frameworks"));

  test("VoxModel needs no other app", async () => {
    expect(await closure(root, "voxmodel", all)).toEqual({ all: ["voxmodel"], install: ["voxmodel"] });
  });

  test("an app that imports another gets both, installed", async () => {
    const r = await closure(root, "splat-rooms", all);
    expect(r.all).toContain("splat-spray");
    expect(r.install).toContain("splat-spray");
  });

  test("apps that only list others (git-recon's level, codesplitter's tests) don't pull them in", async () => {
    expect((await closure(root, "git-recon", all)).all).toEqual(["git-recon"]);
    const cs = (await closure(root, "codesplitter", all)).all;
    for (const a of ["eqosys", "mythic-masters", "starter-game", "two-fronts"]) expect(cs).not.toContain(a);
  });
});

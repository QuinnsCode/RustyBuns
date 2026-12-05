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
});

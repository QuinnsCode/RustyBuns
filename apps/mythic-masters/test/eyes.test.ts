import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { loadGlb } from "@rustybuns/rig/model";
import { drawnEyes, eyeLookFor, takeNostrils } from "../src/eyes.ts";

const load = (id: string) => loadGlb(readFileSync(join(import.meta.dir, `../public/models/${id}.glb`)).buffer as ArrayBuffer, id);
const part = (m: Awaited<ReturnType<typeof load>>, name: RegExp) => m.parts.find((p) => !Array.isArray(p.material) && name.test(p.material.name))?.geometry;

test.each(["hodag", "squonk", "agropelter", "jackalope", "tatzelwurm"])("%s: a level pair of eyes, one each side, every point on the bone that carries it", async (id) => {
  const m = await load(id), eye = (part(m, /^white$/) ?? part(m, /^eye$/))!, n = eye.getAttribute("position").count;
  const made = drawnEyes(eye, eyeLookFor(id)!, new Uint16Array(n * 4).fill(3), new Float32Array(n * 4).fill(0.25), part(m, /^(hide|skin|fur)$/)!)!;
  expect(made.sockets).toHaveLength(2);
  const a = made.sockets[0]!, b = made.sockets[1]!;
  // the sheet's balls lost points to the decimator: the pair must not come out crooked or odd-sized for it
  expect(a.z * b.z).toBeLessThan(0);
  expect(Math.abs(a.z + b.z)).toBeLessThan(a.w * 0.2);
  expect(Math.abs(a.y - b.y)).toBeLessThan(a.w * 0.1);
  expect(Math.abs(a.w - b.w)).toBeLessThan(a.w * 0.1);
  for (const g of [made.ball, made.lids]) {
    expect([...g.getAttribute("position").array].every(Number.isFinite)).toBe(true);
    expect([...g.getAttribute("skinIndex").array].every((x) => x === 3)).toBe(true);
  }
});

test("a nostril becomes a hollow in the skin, and the agropelter's bigger dark hollows stay", async () => {
  const dark = part(await load("agropelter"), /^dark$/)!.clone(), before = dark.index!.count;
  dark.computeBoundingBox();
  expect(takeNostrils(dark, 1.4)).toHaveLength(2);
  expect(dark.index!.count).toBeGreaterThan(0);
  expect(dark.index!.count).toBeLessThan(before);
});

test("a far copy of a beast, and a beast with no look of its own, keep the sheet's eyes", () => {
  expect([eyeLookFor("hodag.lod1"), eyeLookFor("kelpie")]).toEqual([null, null]);
});

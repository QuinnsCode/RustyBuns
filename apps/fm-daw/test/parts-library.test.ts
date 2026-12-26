// The parts library (content/parts/*.json): every entry reads, its links point at real entries and lessons, and
// docs/PARTS.md matches what's written.
import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { catalogue, loadParts, upToDate } from "../scripts/parts.ts";
import { Part, partProblems } from "../src/learn/parts/corpus.ts";

test("every entry reads, and docs/PARTS.md is up to date", () => {
  const parts = loadParts();
  expect(parts.length).toBeGreaterThan(0);
  // the text itself first, so a doc that is out of date shows its diff
  expect(readFileSync(join(import.meta.dir, "../docs/PARTS.md"), "utf8").replaceAll("\r\n", "\n")).toBe(catalogue(parts));
  // as a Windows checkout has it: still up to date; with an entry missing, on any OS, not
  const windows = catalogue(parts).replaceAll("\n", "\r\n");
  expect([upToDate(windows, parts), upToDate(windows, parts.slice(1))]).toEqual([true, false]);
});

test("an entry with no nephew line, or a link to nowhere, is refused", () => {
  const good: unknown = JSON.parse(readFileSync(join(import.meta.dir, "../content/parts/capacitor.json"), "utf8"));
  const p = Part(good);
  expect(() => Part({ ...p, nephew: undefined })).toThrow(/nephew/);
  const [, ...rest] = p.sources;
  expect(() => Part({ ...p, sources: [{ title: "a page", href: "http://insecure.example" }, ...rest] })).toThrow(/href/);
  expect(partProblems({ ...p, needs: ["flux-capacitor"] }, "capacitor.json", new Set(["capacitor"]), new Set()))
    .toContain('capacitor.json: needs "flux-capacitor", which isn\'t written or planned');
  expect(partProblems(p, "capacitor.json", new Set(), new Set()).join("\n")).toMatch(/lesson "capacitors-rc"/);
});

import { expect, test } from "bun:test";
import { existsSync } from "node:fs";

import { freshness } from "../public/fresh.js";

type Entry = { name: string; line: string; play?: string; app?: string; download?: string; note?: string; soon?: boolean; credit?: { by: string; links: [string, string][] }; stage: number; best: string[]; store?: string; image?: string; group: string; genre?: string; font?: string };
const apps: Entry[] = await Bun.file(`${import.meta.dir}/../public/apps.json`).json();

// A genre missing from genres.json would quietly leave its boxes in the store's plain face.
test("every app's genre has a face in genres.json", async () => {
  const genres: Record<string, string> = await Bun.file(`${import.meta.dir}/../public/genres.json`).json();
  for (const a of apps) if (a.genre) expect(Object.keys(genres)).toContain(a.genre);
});

test("every entry with a source link names an app folder that exists", () => {
  for (const a of apps) if (a.app) expect(existsSync(`${import.meta.dir}/../../${a.app}`)).toBe(true);
});

test("play and credit links are https and names are unique", () => {
  for (const a of apps) for (const u of [a.play, a.image]) if (u) expect(new URL(u).protocol).toBe("https:");
  for (const a of apps) for (const [, href] of a.credit?.links ?? []) expect(new URL(href).protocol).toBe("https:");
  expect(new Set(apps.map((a) => a.name)).size).toBe(apps.length);
});

test("every app says how far along it is, the systems it plays best on, and its group; codeSplitter and eqosys are the gateway", () => {
  expect(apps.flatMap((a) => a.group === "gateway" ? [a.app] : []).sort()).toEqual(["codesplitter", "eqosys"]);
  for (const a of apps) {
    expect(["gateway", "games", "apps"]).toContain(a.group);
    expect([1, 2, 3, 4]).toContain(a.stage);
    expect(a.best.length).toBeGreaterThan(0);
    for (const d of a.best) expect(["phone", "tablet", "desktop", "gamepad"]).toContain(d);
    if (a.store) expect(new URL(a.store).protocol).toBe("https:");
  }
});

test("every framework example names an app folder that exists", async () => {
  const fw: { frameworks: { app: string }[] } = await Bun.file(`${import.meta.dir}/../public/frameworks.json`).json();
  for (const f of fw.frameworks) expect(existsSync(`${import.meta.dir}/../../${f.app}`)).toBe(true);
});

test.each([
  ["16.4.3", "16.4.3", 4],
  ["1.168.60", "1.168.61", 3],
  ["7.3.5", "7.4.4", 2],
  ["7.18.4", "8.5.1", 1],
  ["2.1.0-beta.1", "2.0.9", 4],
])("%s against latest %s rates %i", (pinned, latest, r) => {
  expect(freshness(pinned, latest)).toBe(r);
});

test("public/shelf.json is the shelf the packages describe, and each part's picture is there", async () => {
  const { shelf } = await import("../scripts/shelf.ts");
  const parts = await shelf();
  expect(await Bun.file(`${import.meta.dir}/../public/shelf.json`).json()).toEqual(parts);
  for (const p of parts) expect(existsSync(`${import.meta.dir}/../public/shots/${p.picture}.jpg`)).toBe(true);
});

// CI checks out this app's folder only, so a guide's file can't be looked for here: the link is checked as a link.
test("public/llms.txt is apps.json retold for an agent, and every product names its guide", async () => {
  const { llms } = await import("../scripts/llms.ts");
  const text = await llms();
  expect(await Bun.file(`${import.meta.dir}/../public/llms.txt`).text()).toBe(text);
  const guides = [...text.matchAll(/^- Agent guide: (\S+)$/gm)].map((m) => m[1] ?? "");
  expect(guides.length).toBe(text.split("\n### ").length - 1);
  for (const g of guides) expect(new URL(g).protocol).toBe("https:");
});

test("public/ui.js is the current packages/ui bundle", async () => {
  const { bundle } = await import("../scripts/ui.ts");
  expect(await Bun.file(`${import.meta.dir}/../public/ui.js`).text()).toBe(await bundle());
});

// Staff picks (the first aisle) is the owner's order of every app: each pick is an app with an entry, once, and the framework
// samples and test apps stay off it.
test("picks.json names apps with entries, each once, and no samples", async () => {
  const picks: string[] = await Bun.file(`${import.meta.dir}/../public/picks.json`).json();
  expect(new Set(picks).size).toBe(picks.length);
  for (const id of picks) expect(apps.map((a) => a.app)).toContain(id);
  for (const id of picks) expect(id).not.toMatch(/example|hello-world|test-|starter-game/);
  expect(picks.slice(0, 2)).toEqual(["fm-daw", "agent-office"]);
});

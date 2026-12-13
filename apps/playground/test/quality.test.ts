// The store's tiers (quality.ts): which devices get which, and PLATFORMS.md carrying the same table.
import { expect, test } from "bun:test";

import { pick, table } from "../quality.ts";

test("PLATFORMS.md carries quality.ts's tiers table (bun run platforms rewrites it)", async () => {
  expect(await Bun.file(`${import.meta.dir}/../PLATFORMS.md`).text()).toContain(`<!-- tiers -->\n${table()}\n<!-- /tiers -->`);
});

test("a phone gets the low tier, a tablet or a 4-core laptop mid, a desktop high, and ?quality= wins", () => {
  expect(pick({ coarse: true, short: 393 }).tier).toBe("low");
  expect(pick({ coarse: true, short: 820 }).tier).toBe("mid");
  expect(pick({ coarse: false, short: 900, cores: 4 }).tier).toBe("mid");
  expect(pick({ coarse: false, short: 900, cores: 12, memory: 16 }).tier).toBe("high");
  expect(pick({ ask: "high", coarse: true, short: 393 }).tier).toBe("high");
  expect(pick({ ask: "bogus", coarse: true, short: 393 }).tier).toBe("low");
});

test("every picture in public/shots has a phone-size copy in public/shots/sm (bun run small-shots)", async () => {
  const { readdirSync } = await import("node:fs");
  const dir = `${import.meta.dir}/../public/shots`;
  const small = new Set(readdirSync(`${dir}/sm`));
  expect(readdirSync(dir).filter((f) => f.endsWith(".jpg") && !small.has(f))).toEqual([]);
});

test("shots.json and the flat wall list exactly the pictures in public/shots, so neither asks for one that 404s (bun run small-shots)", async () => {
  const { readdirSync } = await import("node:fs");
  const there = readdirSync(`${import.meta.dir}/../public/shots`).filter((f) => f.endsWith(".jpg")).sort();
  expect(await Bun.file(`${import.meta.dir}/../shots.json`).json()).toEqual(there);
  expect(await Bun.file(`${import.meta.dir}/../public/index.html`).text()).toContain(`/*shots*/${JSON.stringify(there)}/*/shots*/`);
});

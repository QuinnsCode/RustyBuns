import { afterAll, expect, test } from "bun:test";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { battery } from "../../../scripts/battery.ts";
import { chargeWatch, CLI_PATCHES, tooFlat } from "../live/charge.ts";
import { pinnedTest, read, unpackPinned } from "./pinned.ts";

const dir = mkdtempSync(path.join(tmpdir(), "charge-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

const pmset = (source: string, pct: number, doing: string) => battery(`Now drawing from '${source}'\n -InternalBattery-0 (id=1)\t${pct}%; ${doing}; 1:00 remaining present: true\n`);
const draining = (pct: number) => pmset("Battery Power", pct, "discharging");
const charging = (pct: number) => pmset("AC Power", pct, "charging");

/** An office on a made-up battery: what it told the people in it, and how often it closed. */
function office(note = path.join(dir, "note.txt")) {
  const o = { now: charging(50), someoneIn: true, told: [] as string[], closed: 0 };
  const look = chargeWatch({
    read: async () => o.now,
    tell: (text) => o.someoneIn && o.told.push(text) > 0,
    log: () => {},
    close: () => { o.closed++; },
    note,
    now: () => new Date(2026, 11, 31, 1, 51),
  });
  /** One look at this battery: what was said, and how often it has closed so far. */
  return async (b: typeof o.now, someoneIn = true) => {
    o.now = b;
    o.someoneIn = someoneIn;
    o.told.length = 0;
    await look();
    return { told: [...o.told], closed: o.closed };
  };
}

test("the office closes once at 5% on battery, not at 6% and not at 5% while charging, and the next start says why", async () => {
  const note = path.join(dir, "note.txt");
  const o = office(note);
  expect((await o(draining(6))).closed).toBe(0);
  expect((await o(charging(5))).closed).toBe(0);
  expect(existsSync(note)).toBe(false);

  const end = await o(draining(5));
  expect(end).toEqual({ closed: 1, told: ["🪫 5% left and not charging: the office and every worker are closing now."] });
  expect((await o(draining(4))).closed).toBe(1);

  // the next office: nobody is in at first, then somebody is, and it's said once
  const next = office(note);
  expect((await next(charging(9), false)).told).toEqual([]);
  expect((await next(charging(9))).told).toEqual([expect.stringMatching(/closed itself on Dec 31.*01:51.*at 5% and not charging/)]);
  expect((await next(charging(9))).told).toEqual([]);
  expect(existsSync(note)).toBe(false);
});

test("a charger that drops is said with the charge left, again at 20% and 10%, and again after it came back for a moment", async () => {
  const o = office();
  const said = async (b: ReturnType<typeof battery>, someoneIn = true) => (await o(b, someoneIn)).told.map((t) => t.match(/No power from the charger: (\d+)% left/)?.[1]);
  expect(await said(charging(40))).toEqual([]);
  expect(await said(draining(39), false)).toEqual([]);
  expect(await said(draining(38))).toEqual(["38"]);
  expect(await said(draining(30))).toEqual([]);
  expect(await said(draining(20))).toEqual(["20"]);
  expect(await said(charging(18))).toEqual([]);
  expect(await said(draining(18))).toEqual(["18"]);
  expect(await said(draining(10))).toEqual(["10"]);
});

test("an office isn't opened on a flat battery", async () => {
  expect(await tooFlat(async () => draining(5))).toContain("the battery is at 5%");
  expect(await tooFlat(async () => draining(6))).toBeUndefined();
  expect(await tooFlat(async () => charging(2))).toBeUndefined();
});

pinnedTest("the pinned release still has the places in cli.js the guard goes into", async () => {
  const pkg = await unpackPinned();
  const cli = read(path.join(pkg, "dist/server/server/cli.js"));
  for (const [from] of CLI_PATCHES) expect([from, cli.split(from).length - 1]).toEqual([from, 1]);
  rmSync(path.dirname(pkg), { recursive: true, force: true });
}, 30_000);

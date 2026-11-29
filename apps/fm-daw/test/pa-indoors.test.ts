// The PA indoors: stacks in the scoring hall, the delay between them and the coverage on the 3D floor.
import { expect, setDefaultTimeout } from "bun:test";
import { paJourney, type Pa } from "./pa-kit.ts";

setDefaultTimeout(240_000); // vite serves cold, then redraws a room's coverage map in software GL

paJourney("indoors: stand two stacks in the scoring hall, read the far one landing late at the back, see the coverage on the 3D floor", async (tab) => {
  // a stack in each front corner of the hall's floor: the room's own PA, its power and its gear list
  const placed = await tab.eval<{ ok: boolean[]; pa: Pa; list: string | undefined }>(`(() => {
    qrooms.load("scoring-hall");
    const ok = [qrooms.edit({ t: "stack", at: [-11, -14] }).ok, qrooms.edit({ t: "stack", at: [11, -14] }).ok];
    return { ok, pa: qrooms.pa(), list: qrooms.download("list")?.text };
  })()`);
  expect(placed.ok).toEqual([true, true]);
  expect(placed.pa.stacks.map((s) => s.at)).toEqual([[-11, -14], [11, -14]]);
  expect(placed.pa.coverage!.mean).toBeGreaterThan(80);
  expect(placed.pa.power!.racks).toBeGreaterThan(0);
  expect(placed.list).toContain("2 x stack-mid-high");

  // at the back of the floor on the left, the right-hand stack's sound comes 7.6 m further: 22 ms after the left's, a
  // smear the delay view marks amber there (a delay tower's place)
  const late = await tab.eval<{ at: { ms: number; down: number }[]; cells: { smear: number; echo: number } | null }>(`({ at: qrooms.delay(-11, 14), cells: qrooms.showDelay(true) })`);
  expect(late.at[0]!.ms).toBe(0);
  expect(late.at[1]!.ms).toBeCloseTo(((Math.hypot(22, 28) - 28) / 343) * 1000, 0);
  expect(late.cells!.smear).toBeGreaterThan(0);

  // the coverage map on the 3D view's floor, not a jump to the blueprint
  const seen = await tab.eval<{ view: string; heatOnFloor: boolean }>(`(() => { qrooms.showDelay(false); qrooms.view("3d"); qrooms.showMap(true); return qrooms.view(); })()`);
  expect(seen).toEqual({ view: "3d", heatOnFloor: true });
});

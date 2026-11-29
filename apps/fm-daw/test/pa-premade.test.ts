// The PA panel's premade stacks: pick one, then swap it.
import { expect, setDefaultTimeout } from "bun:test";
import { paJourney } from "./pa-kit.ts";

setDefaultTimeout(240_000); // vite serves cold, then redraws a room's coverage map in software GL

paJourney("pick a premade stack in the PA panel: a cleared ground gets a pair with its boxes, a second pick swaps them and keeps where they stand", async (tab) => {
  const pick = (id: string) => `(() => { const s = document.querySelector("#premade"); s.value = "${id}"; s.dispatchEvent(new Event("change"));
    const pa = qrooms.pa(); return { rig: qrooms.state().def.outdoor.rig, at: pa.stacks.map((s) => s.at), sources: pa.sources.length, mean: pa.coverage?.mean ?? 0, list: qrooms.download("list")?.text ?? "" }; })()`;
  type Picked = { rig: string; at: [number, number][]; sources: number; mean: number; list: string };
  await tab.eval(`(() => { qrooms.load("desert-gathering"); while (qrooms.pa().stacks.length) qrooms.edit({ t: "unstack", index: 0 }); })()`);
  const horn = await tab.eval<Picked>(pick("horn-side"));
  expect(horn.rig).toBe("dance-stack");
  expect(horn.at).toHaveLength(2);
  expect(horn.at[0]![0]).toBe(-horn.at[1]![0]); // a pair, either side
  expect(horn.mean).toBeGreaterThan(90);
  expect(horn.list).toContain("10 x horn-sub-21"); // the field's sub block of six, and two side by side in each stack
  expect(horn.sources).toBe(8); // and each stack plays from two bins, its mid-bass and its mid-high
  const line = await tab.eval<Picked>(pick("line-array"));
  expect(line.rig).toBe("line-array");
  expect(line.at).toEqual(horn.at);
  expect(line.list).toContain("x line-array-10");
  // the bar pair has no rig of its own: the rig stays, the boxes are its
  const bar = await tab.eval<Picked>(pick("bar-pair"));
  expect(bar.rig).toBe("line-array");
  expect(bar.at).toEqual(horn.at);
  expect(bar.list).toContain("2 x top-15-passive");
  expect(bar.list).not.toContain("line-array-10");
});

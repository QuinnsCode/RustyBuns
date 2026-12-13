// Two stages on one grounds (#6622), in headless Chrome over CDP: a field with a main stage at one end and a second at
// the other, two stacks in front of each, walked into with the walk-through's test sets on (each stage plays its own).
// The tune-in symbol steps through them: tuned in to one, its set is at full level and the other stage is silent. Out of
// tune the grounds is one sound field (#7574): the louder stage where you stand wins and the other bleeds under it.
import { expect, setDefaultTimeout, test } from "bun:test";
import { load, openTab, until } from "../../../scripts/chrome.ts";
import { builtLink, edit, problems, type Edit } from "../src/studio/builder.ts";
import { stagePas } from "../src/studio/pa-room.ts";
import type { StudioDef } from "../src/studio/room.ts";
import { newArena } from "../src/studio/stage-build.ts";
import { chrome, hasChrome, noDraws, useBrowser, vite } from "./browser-kit.ts";

setDefaultTimeout(240_000); // vite serves cold, then a field drawn in software GL
useBrowser("--autoplay-policy=no-user-gesture-required");

/** A 60 × 40 m field: the main stage at the back facing the crowd, the second at the front facing back at it. */
function grounds(): StudioDef {
  let def = newArena({ outdoor: true, w: 60, d: 40 });
  const edits: Edit[] = [
    { t: "stage", at: [0, -16], yaw: 0, w: 10, d: 7 },
    { t: "stage", at: [0, 15], yaw: Math.PI, w: 8, d: 6, index: 1 },
    { t: "stack", at: [-8, -11], yaw: 0 }, { t: "stack", at: [8, -11], yaw: 0 },
    { t: "stack", at: [-7, 11], yaw: Math.PI }, { t: "stack", at: [7, 11], yaw: Math.PI },
  ];
  for (const e of edits) {
    const r = edit(def, e);
    if (!r.ok) throw new Error(r.why);
    def = r.def;
  }
  return def;
}

test("a second stage needs a main one, and two stages can't stand on each other", () => {
  const field = newArena({ outdoor: true, w: 60, d: 40 });
  expect(edit(field, { t: "stage", at: [0, 15], yaw: 0, w: 8, d: 6, index: 1 })).toMatchObject({ ok: false, why: "put the main stage down first" });
  const one = edit(field, { t: "stage", at: [0, -16], yaw: 0, w: 10, d: 7 }).def;
  expect(edit(one, { t: "stage", at: [3, -14], yaw: 0, w: 8, d: 6, index: 1 })).toMatchObject({ ok: false, why: "stage 1 and stage 2 overlap" });
  // each stage's PA is the stacks nearest it
  expect(stagePas(grounds()).map((d) => d.outdoor?.stacks.map((s) => s.at))).toEqual([[[-8, -11], [8, -11]], [[-7, 11], [7, 11]]]);
});

type Stage = { muted: boolean; mix: number; heard: { db?: number }[] | null };

test.skipIf(!hasChrome)("tune in to each stage and hear its set, not the other's", async () => {
  const def = grounds();
  expect(problems(def)).toEqual([]);
  const tab = await openTab(chrome.cdp, { w: 1280, h: 720 });
  try {
    // nothing here looks at the picture: a field drawing every frame in software GL is slow
    await noDraws(tab);
    await load(chrome.cdp, tab, `${builtLink(vite.url, def, "two-stages")}&quality=low&walk=1`, 0);
    await until(tab, "!!window.qjam", "the room", 90_000);
    await tab.eval("(qjam.start(), true)");
    await until(tab, "qjam.state().audio && qjam.state().pa.stages.length === 2 && qjam.state().pa.stages.every((s) => s.heard?.[0]?.db !== undefined)", "both PAs", 60_000);
    const stages = () => tab.eval<Stage[]>("qjam.state().pa.stages");
    // a stage's set as heard here, in dB against the floor in front of it
    const level = (i: number) => `10 * Math.log10(qjam.state().pa.stages[${i}].heard.reduce((t, v) => t + 10 ** (v.db / 10), 0))`;
    const click = () => tab.eval("(document.querySelector('#tune-in').click(), true)");

    // out of tune, standing at the main stage's crowd, both play: the far one quieter
    expect((await stages()).map((s) => s.muted)).toEqual([false, false]);
    expect(await tab.eval<string>("document.querySelector('#tune-in').getAttribute('aria-label')")).toBe("Tune in to stage 1");

    // one press: stage 1 at full level, stage 2 silent, wherever you stand
    await click();
    await tab.eval("(qjam.walkTo(25, 18), true)");
    await until(tab, `qjam.state().pa.tuned === 0 && Math.abs(${level(0)}) < 0.5`, "stage 1 at full level", 30_000);
    expect((await stages()).map((s) => s.muted)).toEqual([false, true]);

    // the next: stage 2 at full level, stage 1 silent
    await click();
    await until(tab, `qjam.state().pa.tuned === 1 && Math.abs(${level(1)}) < 0.5`, "stage 2 at full level", 30_000);
    expect((await stages()).map((s) => s.muted)).toEqual([true, false]);

    // and once more: back to hearing both from where you stand
    await click();
    // the press sets `tuned` at once; the next frame (hearGuitars) brings the silent stage back
    await until(tab, "qjam.state().pa.tuned === null && qjam.state().pa.stages.every((s) => !s.muted)", "tuned out, both playing", 30_000);
    expect((await stages()).map((s) => s.muted)).toEqual([false, false]);

    // out of tune the grounds is one sound field (#7574): midway between the stages both play a share of what you
    // hear, neither whole nor past the bleed (this field's two rigs aren't equal there; stage-mix.test.ts has equal ones)...
    const mix = (i: number) => `qjam.state().pa.stages[${i}].mix`;
    type Look = { you: { x: number; z: number }; mix: number[]; gap: number };
    const look = () => tab.eval<Look>(`({ you: qjam.state().you, mix: qjam.state().pa.stages.map((s) => s.mix), gap: (${level(0)} + ${mix(0)}) - (${level(1)} + ${mix(1)}) })`);
    // the reading as words when it's wrong, so a red run says where you stood and what the mix was
    const says = (ok: boolean, l: Look) => (ok ? "ok" : JSON.stringify(l));
    await tab.eval("(qjam.walkTo(0, 0), true)");
    const shared = (i: number) => `${mix(i)} < -1 && ${mix(i)} > -6.5`;
    await until(tab, `${shared(0)} && ${shared(1)}`, "a crossfade midway", 30_000).catch(() => {});
    const mid = await look();
    expect(says(mid.mix.every((m) => m < -1 && m > -6.5), mid)).toBe("ok");
    // ...and walked up to the main stage's right stack, 5 m out on its axis, it wins: the second stage is a bleed 12 dB
    // or more under it (between the main stacks, 58° off both horns, the far stage beams in louder: the gear model's horns)
    await tab.eval("(qjam.walkTo(8, -6), true)");
    // the mix moves at once, the speakers at body rate (pa-room.ts listen): wait for both
    const gap = `(${level(0)} + ${mix(0)}) - (${level(1)} + ${mix(1)})`;
    await until(tab, `${mix(0)} > -1 && ${gap} >= 12`, "the main stage wins", 30_000).catch(() => {});
    const near = await look();
    expect(says(near.mix[0]! > -1 && near.gap >= 12, near)).toBe("ok");
    expect((await stages()).map((s) => s.muted)).toEqual([false, false]);
  } finally { await tab.close(); }
});

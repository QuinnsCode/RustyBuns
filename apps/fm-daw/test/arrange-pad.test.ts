// Arranging an added thing with a gamepad (src/studio/arrange.ts `pad`): which thing you face, then the whole of it in
// headless Chrome with a pretend pad. The mouse and the finger are arrange.test.ts's.
import { expect, setDefaultTimeout, test } from "bun:test";
import { load, openTab, until } from "../../../scripts/chrome.ts";
import { fakePad } from "../../../packages/game-controls/src/fake-pad.ts";
import type { Added } from "../src/studio/addables.ts";
import { faced, pushed } from "../src/studio/arrange-plan.ts";
import { chrome, hasChrome, noDraws, useBrowser, vite } from "./browser-kit.ts";

setDefaultTimeout(240_000); // slow: the jam room is a 3D scene, drawn in software on CI's runners
useBrowser();

const at = (key: string, x: number, z: number): Added => ({ key, id: "kit", form: "3d", at: [x, z], yaw: 0 });

test("the thing you face is the near one ahead, not one behind you, beside you or across the room", () => {
  const me = { x: 1, z: 1, yaw: 0 }; // looking down -z
  const ahead = at("ahead", 1.2, -1), far = at("far", 1, -4), behind = at("behind", 1, 2), beside = at("beside", 2.5, 0.9);
  expect(faced([far, behind, beside, ahead], me)?.key).toBe("ahead");
  expect(faced([behind, beside], me)).toBeNull();
  expect(faced([behind, beside, ahead], { ...me, yaw: Math.PI })?.key).toBe("behind");
  expect(faced([behind, beside, ahead], { ...me, yaw: -Math.PI / 2 })?.key).toBe("beside");
  expect(faced([at("away", 1, -9)], me)).toBeNull();
});

test("a stick pushed up moves a thing away from you, whichever way you look", () => {
  for (const yaw of [0, 0.8, Math.PI / 2, -2.5]) {
    const [x, z] = pushed([0, 0], { x: 0, y: -1 }, yaw, 1), [rx, rz] = pushed([0, 0], { x: 1, y: 0 }, yaw, 1);
    expect(x).toBeCloseTo(-Math.sin(yaw)); expect(z).toBeCloseTo(-Math.cos(yaw));
    expect(rx).toBeCloseTo(Math.cos(yaw)); expect(rz).toBeCloseTo(-Math.sin(yaw));
  }
});

const BEEN = `localStorage.setItem("qs-keystrip-seen", "1"); localStorage.setItem("qs-help-seen", "1")`;
const [A, B, LB, UP, DOWN, LEFT, RIGHT] = [0, 1, 4, 12, 13, 14, 15];
type State = { picked: string | null; undo: boolean; drag: string | null; pad: string | null };

test.skipIf(!hasChrome)("a gamepad picks the thing you face, moves, turns, lifts, copies and removes it, and lets go", async () => {
  const tab = await openTab(chrome.cdp, { w: 1280, h: 800 }), page = <T>(js: string) => tab.eval(js) as Promise<T>;
  await noDraws(tab);
  await tab.call("Page.addScriptToEvaluateOnNewDocument", { source: `${BEEN}; window.__pad = (${fakePad.toString()})();` });
  const added = async () => (await page<{ added: Added[] }>(`qjam.added()`)).added, state = () => page<State>(`qjam.arranging()`), me = () => page<{ x: number; z: number; seat: string | null }>(`qjam.state().you`);
  const tap = (b: number) => page(`__pad.tap(${b})`);
  /** Walk the bar to a button with the d-pad, and press it. */
  const press = async (id: string) => {
    for (let i = 0; i < 5 && (await state()).pad !== id; i++) await tap(RIGHT);
    expect((await state()).pad).toBe(id);
    expect(await page<string>(`document.querySelector(".qs-arr .pad")?.dataset.arr ?? ""`), "and it shows").toBe(id);
    await tap(A);
  };
  try {
    await load(chrome.cdp, tab, `${vite.url}jam.html?start=keys`, 0);
    await until(tab, `new URLSearchParams(location.search).has("room") && !!window.qjam && !!document.getElementById("play")`, "the room's own page", 60_000);
    await page(`document.getElementById("play").click()`);
    await until(tab, `qjam.state().you.seat === "keys"`, "sat at the keys", 60_000);
    await page(`qjam.stand()`);
    await until(tab, `qjam.state().you.seat === null`, "on your feet");
    await page(`window.__commands.run("studio_add", { thing: "drum-machine" })`);
    await until(tab, `qjam.added().drawn === 1`, "the drum machine in the room");
    const [drum] = await added(), key = drum!.key, you = await me(), to = Math.atan2(-(drum!.at[0]! - you.x), -(drum!.at[1]! - you.z));

    // your back to it, there's nothing to pick; facing it, the left bumper has it
    await page(`qjam.look(${to + Math.PI}, -0.2)`);
    await tap(LB);
    expect((await state()).picked).toBeNull();
    await page(`qjam.look(${to}, -0.2)`);
    await tap(LB);
    expect(await state()).toMatchObject({ picked: key, pad: "floor" });

    // Move: the left stick pushes it and you stay put; B puts it back, A sets it down
    const push = async () => { await press("floor"); expect((await state()).drag).toBe("floor"); await page(`__pad.left(0, -1)`); await until(tab, `(({ pose }) => Math.hypot(pose.at[0] - ${drum!.at[0]}, pose.at[1] - ${drum!.at[1]}) > 0.2)(qjam.arranging())`, "it pushed along"); await page(`__pad.left(0, 0)`); };
    const stood = await me();
    await push();
    await tap(B);
    expect(await state()).toMatchObject({ picked: key, drag: null });
    expect((await added())[0]!.at, "put back").toEqual(drum!.at);
    await push();
    await tap(A);
    const moved = (await added())[0]!, now = await me();
    expect(Math.hypot(moved.at[0]! - drum!.at[0]!, moved.at[1]! - drum!.at[1]!)).toBeGreaterThan(0.1);
    expect([now.x, now.z], "you didn't walk with it").toEqual([stood.x, stood.z]);

    await press("turn");
    expect((await added())[0]!.yaw).not.toBe(moved.yaw);
    // A lifts it from the bar; the d-pad does it from any button, and brings it down again
    await press("lift");
    expect((await added())[0]!.y).toBe(0.25);
    await tap(UP);
    await until(tab, `qjam.added().added[0].y === 0.5`, "up again");
    await tap(DOWN); await tap(DOWN);
    await until(tab, `!qjam.added().added[0].y`, "on the floor");

    await press("copy");
    await until(tab, `qjam.added().added.length === 2 && qjam.arranging().picked !== ${JSON.stringify(key)}`, "the copy in hand");
    await tap(LEFT);
    expect((await state()).pad, "left goes back along the bar").toBe("lift");
    await press("remove");
    await until(tab, `qjam.added().added.length === 1`, "the copy gone");
    expect(await state()).toMatchObject({ picked: null, undo: true, pad: "undo" });
    await tap(A);
    await until(tab, `qjam.added().added.length === 2 && !!qjam.arranging().picked`, "it back");

    // B lets go, and none of those presses of A sat you down
    expect((await me()).seat).toBeNull();
    await tap(B);
    expect(await state()).toMatchObject({ picked: null, pad: null });
    expect(await page<string>(`qjam.state().phase`)).toBe("play");
    // let go, the left stick is your feet again
    await page(`__pad.left(0, 1)`);
    await until(tab, `Math.hypot(qjam.state().you.x - ${stood.x}, qjam.state().you.z - ${stood.z}) > 0.2`, "walking");
  } finally { await tab.close(); }
});

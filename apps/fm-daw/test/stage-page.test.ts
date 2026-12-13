// The Stage Builder (#6053) in headless Chrome over CDP (scripts/chrome.ts), by real presses on /rooms.html: + New,
// open ground and a 10 × 7 m stage, a three box stack, place two, Test it and listen from the crowd; move a stack and
// roll History back a save; Files: export GLB and STL, bring in a CAD file and place it; Lock in, find the order under Old, and open it as The Event, whose jam room plays that PA.
import { expect, setDefaultTimeout, test } from "bun:test";
import { load, openTab, until as pageUntil } from "../../../scripts/chrome.ts";
import { chrome, hasChrome, noDraws, useBrowser, vite } from "./browser-kit.ts";
import * as THREE from "three";
import { toStl } from "@rustybuns/models/glb";

setDefaultTimeout(240_000); // vite serves cold, software GL, then a jam room
useBrowser("--autoplay-policy=no-user-gesture-required");

type State = {
  on: boolean; why: string; placing: { kind: string; at: [number, number]; yaw: number; guides: number } | null;
  build: { size: { w: number; d: number }; outdoor: boolean; stage: { w: number; d: number } | null; saves: string[]; stacks: { at: [number, number]; rows: { box: string }[] }[]; models: { name: string; at: [number, number]; size: { w: number; d: number; h: number } }[] } | null;
  crowd: { m2: number; cap: number } | null;
  test: {
    ref: number; spot: [number, number] | null; listening: boolean; heard: unknown[] | null;
    measure: { mic: { x: number; z: number } | null; noise: boolean; view: string; subMs: number; aligned?: boolean; sumDb?: number; suggest?: { band: number; ms: number } } | null;
  } | null;
  orders: { name: string; stacks: number }[];
};

test.skipIf(!hasChrome)("build a show: field, stage, two stacks, test it, move one and roll back, lock in and play it", async () => {
  const tab = await openTab(chrome.cdp, { w: 1280, h: 720 });
  const state = () => tab.eval<State>("qstage.state()");
  const until = (ready: string) => pageUntil(tab, ready, ready, 30_000, 50);
  const mouse = async (x: number, y: number) => {
    await tab.call("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
    for (const type of ["mousePressed", "mouseReleased"]) await tab.call("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: 1 });
  };
  // a press where the control is, so one that is covered or off the screen fails
  const press = async (sel: string) => {
    await until(`!!document.querySelector(${JSON.stringify(sel)})?.getClientRects().length`);
    const [x, y] = await tab.eval<[number, number]>(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); e.scrollIntoView({ block: "nearest" }); const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()`);
    await mouse(x, y);
  };
  const floor = async (x: number, z: number) => { const [px, py] = await tab.eval<[number, number]>(`qstage.screen(${x}, ${z})`); await mouse(px, py); };
  // a press at one floor point, carried to another and let go there
  const drag = async (from: [number, number], to: [number, number]) => {
    const [a, b] = await tab.eval<[number, number][]>(`[qstage.screen(${from}), qstage.screen(${to})]`);
    await tab.call("Input.dispatchMouseEvent", { type: "mouseMoved", x: a![0], y: a![1] });
    await tab.call("Input.dispatchMouseEvent", { type: "mousePressed", x: a![0], y: a![1], button: "left", clickCount: 1 });
    for (const k of [0.5, 1]) await tab.call("Input.dispatchMouseEvent", { type: "mouseMoved", x: a![0] + (b![0] - a![0]) * k, y: a![1] + (b![1] - a![1]) * k, button: "left", buttons: 1 });
    await tab.call("Input.dispatchMouseEvent", { type: "mouseReleased", x: b![0], y: b![1], button: "left", clickCount: 1 });
  };
  try {
    // the planner and the event's room are 3D scenes in software GL: each press waits on a frame, and nothing here reads
    // pixels (a press on the floor is qstage.screen's sum), so the frames skip the drawing
    await noDraws(tab);
    await load(chrome.cdp, tab, `${vite.url}rooms.html`, 0);
    await until("!!window.qstage");
    await press("#stage-plus");
    await press('#sb-menu [data-act="new"]');
    for (const sel of ['[data-outdoor="1"]', '[data-arena="1"]', '[data-act="next"]', '[data-stage="2"]', '[data-act="next"]', '[data-box="horn-sub-21"]', '[data-box="stack-mid-bass"]', '[data-box="stack-mid-high"]', '[data-act="place"]'])
      await press(`#sb-dialog ${sel}`);

    // the stage goes where it's pressed, then two stacks either side of it
    expect((await state()).placing?.kind).toBe("stage");
    await floor(0, -16);
    expect((await state()).placing?.kind).toBe("stack");
    await floor(-8, -11);
    await floor(8, -11);
    await press('.sb-place [data-act="done"]');
    const built = await state();
    expect(built.why).toBe("");
    expect(built.build).toMatchObject({ outdoor: true, size: { w: 60, d: 40 }, stage: { w: 10, d: 7 } });
    expect(built.build!.stacks.map((s) => s.at)).toEqual([[-8, -11], [8, -11]]);
    expect(built.build!.stacks[1]!.rows.map((r) => r.box)).toEqual(["horn-sub-21", "stack-mid-bass", "stack-mid-high"]);
    expect(built.crowd!.cap).toBe(built.crowd!.m2 * 2);

    // Files: bring in, then GLB, STL and OBJ out. The GLB is a real one, meshes for the floor, stage and stacks and none
    // of the builder's lines; the STL is in millimetres for CAD tools, so the 60 m field reaches 30 000 mm either side
    await press('.sb-bar [data-act="files"]');
    await until(`document.querySelectorAll('#sb-dialog [data-act^="file-"]').length === 3 && !!document.querySelector('#sb-dialog input[type=file]')`);
    await press('#sb-dialog [data-act="shut"]');
    const file = await tab.eval<{ name: string; magic: string; meshes: number; lines: number } | null>("qstage.glb()");
    expect(file).toMatchObject({ magic: "glTF", lines: 0 });
    expect(file!.name.endsWith(".glb")).toBe(true);
    expect(file!.meshes).toBeGreaterThan(5);
    const stl = await tab.eval<{ name: string; tris: number; halfWidthMm: number } | null>("qstage.stl()");
    expect(stl!.name.endsWith(".stl")).toBe(true);
    expect(stl!.tris).toBeGreaterThan(100);
    expect(stl!.halfWidthMm).toBeGreaterThanOrEqual(29_000);
    expect(stl!.halfWidthMm).toBeLessThan(32_000);

    // bring in a file from CAD: a cabinet 0.6 m wide, 1.2 m tall and 0.5 m deep as SolidCraft writes it (STL, mm, Z up).
    // It comes in standing, at its real size, in hand to place; set down, it is in the build; Undo takes it away again
    const cab = new THREE.Group().add(new THREE.Mesh(new THREE.BoxGeometry(0.6, 1.2, 0.5)));
    const b64 = Buffer.from(toStl(cab)).toString("base64");
    expect(await tab.eval<string>(`qstage.bringIn("cabinet.stl", Uint8Array.from(atob("${b64}"), (c) => c.charCodeAt(0)).buffer)`)).toBe("");
    expect((await state()).placing?.kind).toBe("model");
    await floor(0, 2);
    const brought = (await state()).build!;
    expect(brought.models).toHaveLength(1);
    expect(brought.models[0]).toMatchObject({ name: "cabinet", at: [0, 2] });
    expect(brought.models[0]!.size.w).toBeCloseTo(0.6, 3);
    expect(brought.models[0]!.size.h).toBeCloseTo(1.2, 3);
    expect(brought.models[0]!.size.d).toBeCloseTo(0.5, 3);
    expect(brought.saves.at(-1)).toBe("cabinet brought in");
    // a file that isn't a model is turned away in words
    expect(await tab.eval<string>(`qstage.bringIn("notes.txt", new ArrayBuffer(8))`)).toContain(".glb");
    await press('.sb-bar [data-act="undo"]');
    expect((await state()).build!.models).toHaveLength(0);

    // test it: the map's level on the floor, and a listen from the crowd through the six boxes
    await press('.sb-bar [data-act="test"]');
    expect((await state()).test!.ref).toBeGreaterThan(90);
    await floor(3, -2);
    const heard = (await state()).test!;
    expect(heard.spot).toEqual([3, -2]);
    expect(heard.listening).toBe(true);
    expect(heard.heard!.length).toBe(2);

    // measure (#7586): drag the mic out front, pink noise, then step the sub delay until the subs meet the tops
    await press('.sb-test [data-act="measure"]');
    await drag([3, -2], [2, -4]);
    await press('.sb-test [data-act="m-noise"]');
    const placed = (await state()).test!.measure!;
    expect(placed).toMatchObject({ mic: { x: 2, z: -4 }, noise: true, view: "align", subMs: 0, aligned: false });
    expect(await tab.eval<number>(`document.querySelectorAll(".sb-test .sm-subs, .sb-test .sm-tops").length`)).toBe(2);
    // the subs on 0 ms against the preset's horns: the suggestion is a later sub, a step at a time
    const steps = Math.round((placed.suggest!.band === 0 ? placed.suggest!.ms : -placed.suggest!.ms) / 0.25);
    expect(steps).toBeGreaterThan(4);
    for (let i = 0; i < steps; i++) await press('.sb-test [data-act="m-later"]');
    const lined = (await state()).test!.measure!;
    expect(lined.aligned).toBe(true);
    expect(lined.sumDb!).toBeGreaterThan(placed.sumDb! + 1);
    // the transfer function's coherence trace draws inside the plot, not along its edge where it is cut off
    await press('.sb-test [data-act="m-view"][data-view="transfer"]');
    const cohY = await tab.eval<number[]>(`[...(document.querySelector(".sb-test .sm-coh")?.getAttribute("d") ?? "").matchAll(/[ML][\\d.-]+ ([\\d.-]+)/g)].map((p) => +p[1])`);
    expect(cohY.filter((y) => y >= 1 && y <= 119).length).toBeGreaterThan(cohY.length / 2);
    await press('.sb-test [data-act="m-view"][data-view="rta"]');
    expect(await tab.eval<number>(`document.querySelectorAll(".sb-test .sm-bar").length`)).toBe(30);
    await press('.sb-bar [data-act="test"]');

    // pick the left stack up and set it down elsewhere, then roll History back one save
    await floor(-8, -11);
    expect((await state()).placing?.kind).toBe("stack");
    await floor(-14, -6);
    expect((await state()).build!.stacks[0]!.at).toEqual([-14, -6]);
    await press('.sb-bar [data-act="history"]');
    await press("#sb-dialog [data-roll]"); // the newest first, "now" has no button: this is the save before the move
    const back = await state();
    expect(back.build!.stacks.map((s) => s.at)).toEqual([[-8, -11], [8, -11]]);
    expect(back.build!.saves.at(-1)).toBe("back to: stack 2 placed");

    // the keys: press the left stack to pick it up, D twice carries it a metre right on the screen, Enter sets it
    const key = async (k: string, code: string, vk: number) => { for (const type of ["keyDown", "keyUp"]) await tab.call("Input.dispatchKeyEvent", { type, key: k, code, windowsVirtualKeyCode: vk }); };
    await floor(-8, -11);
    for (let i = 0; i < 2; i++) await key("d", "KeyD", 68);
    const carried = (await state()).placing!.at;
    const [was, now] = await tab.eval<[number, number][]>(`[qstage.screen(-8, -11), qstage.screen(${carried})]`);
    expect(now![0]).toBeGreaterThan(was![0] + 5);
    await key("Enter", "Enter", 13);
    const keyed = await state();
    expect(keyed.placing).toBeNull();
    expect(keyed.build!.stacks[0]!.at).toEqual(carried);
    expect(keyed.build!.saves.at(-1)).toBe("stack 1 moved");
    // right-click the other stack while still holding this one: its menu's Remove takes that one, and Undo brings it back
    await floor(...carried);
    expect((await state()).placing?.kind).toBe("stack");
    const [rx, ry] = await tab.eval<[number, number]>("qstage.screen(8, -11)");
    await tab.call("Input.dispatchMouseEvent", { type: "mouseMoved", x: rx, y: ry });
    for (const type of ["mousePressed", "mouseReleased"]) await tab.call("Input.dispatchMouseEvent", { type, x: rx, y: ry, button: "right", clickCount: 1 });
    await press('#sb-menu [data-act="remove"]');
    expect((await state()).build!.stacks.map((s) => s.at)).toEqual([carried]);
    await press('.sb-bar [data-act="undo"]');
    expect((await state()).build!.stacks).toHaveLength(2);

    // line it up (#7954): turned to an odd angle, F squares it to the stage; carried half a metre off the other
    // stack's line it snaps onto it with a guide, and with Alt held it stays where the mouse is
    await floor(8, -11);
    await key("e", "KeyE", 69);
    expect(Math.round(((await state()).placing!.yaw * 180) / Math.PI)).toBe(-15);
    await key("f", "KeyF", 70);
    expect(Math.round(((await state()).placing!.yaw * 180) / Math.PI)).toBe(0);
    const hover = async (x: number, z: number, modifiers = 0) => { const [px, py] = await tab.eval<[number, number]>(`qstage.screen(${x}, ${z})`); await tab.call("Input.dispatchMouseEvent", { type: "mouseMoved", x: px, y: py, modifiers }); };
    await hover(5, carried[1] + 0.5);
    const snapped = (await state()).placing!;
    expect(snapped.at).toEqual([5, carried[1]]);
    expect(snapped.guides).toBeGreaterThan(0);
    await hover(5, carried[1] + 0.5, 1); // Alt
    expect((await state()).placing).toMatchObject({ at: [5, carried[1] + 0.5], guides: 0 });
    await key("Escape", "Escape", 27);
    expect((await state()).build!.stacks[1]!.at).toEqual([8, -11]);

    // Cmd+K has the bar's buttons too: Test it from the palette shows the loudness map, End the test hides it
    const palette = async (words: string) => {
      for (const type of ["keyDown", "keyUp"]) await tab.call("Input.dispatchKeyEvent", { type, key: "k", code: "KeyK", windowsVirtualKeyCode: 75, modifiers: 4 });
      await until(`document.activeElement?.closest(".rb-pal") != null`);
      await tab.call("Input.insertText", { text: words });
      await key("Enter", "Enter", 13);
    };
    await palette("test it");
    await until(`document.querySelector(".sb-test")?.hidden === false`);
    await palette("end the test");
    await until(`document.querySelector(".sb-test")?.hidden === true`);

    // lock in: the order is under Old, and stays with this browser
    await press('.sb-bar [data-act="lock"]');
    await tab.eval(`document.querySelector("#sb-dialog input").value = "Friday field"`);
    await press('#sb-dialog [data-act="locked"]');
    await press('#sb-dialog .sb-foot [data-act="shut"]');
    await load(chrome.cdp, tab, `${vite.url}rooms.html`, 0);
    await until("window.qstage?.state().build?.stacks.length === 2"); // a build left up comes back up
    await press('.sb-bar [data-act="menu"]');
    await press('#sb-menu [data-act="old"]');
    expect(await tab.eval<string>(`document.querySelector("#sb-dialog .sb-list").textContent`)).toContain("Friday field");
    expect((await state()).orders).toEqual([{ name: "Friday field", stacks: 2 }]);

    // The Event: its jam room plays the PA that was placed
    await tab.eval(`window.open = () => null`);
    await press('#sb-dialog [data-order="0"] [data-act="event"]');
    const link = await tab.eval<string>(`document.querySelector("#sb-dialog a").href`);
    expect(tab.noise.filter((n) => n.startsWith("uncaught"))).toEqual([]);
    await load(chrome.cdp, tab, `${link}&quality=low`, 0);
    await pageUntil(tab, "!!window.qjam && !!window.qjam.state().me.wearing", "the room", 60_000);
    expect(await tab.eval<number>(`qjam.state().pa.sources.length`)).toBe(6);
    expect(tab.noise.filter((n) => n.startsWith("uncaught"))).toEqual([]);
  } finally { await tab.close(); }
});

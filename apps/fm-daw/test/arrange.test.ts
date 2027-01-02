// Arranging what's added to a studio room (src/studio/arrange.ts). The sums first (arrange-plan.ts), then the whole thing
// in headless Chrome: a laptop's right-click and mouse, and a phone's held finger.
import { expect, setDefaultTimeout, test } from "bun:test";
import { load, openTab, until } from "../../../scripts/chrome.ts";
import { apply, decodeOp } from "../src/project.ts";
import { demoProject } from "../src/presets.ts";
import { MAX_ADDED, type Added } from "../src/studio/addables.ts";
import { addedSolids } from "../src/studio/added-solids.ts";
import { copied, nextTurn, posed, poseOf, settle, stepsOf, undone } from "../src/studio/arrange-plan.ts";
import { chrome, hasChrome, noDraws, useBrowser, vite } from "./browser-kit.ts";

setDefaultTimeout(240_000); // slow: the jam room is a 3D scene, drawn in software on CI's runners
useBrowser();

const ROOM = { w: 10, d: 8, up: 3 };
const kit: Added = { key: "kit-1", id: "kit", form: "3d", at: [0, 0], yaw: 0 };

test("a thing pushed through a wall stops at it, and one turned for ever still fits what the edit takes", () => {
  const p = settle({ at: [99, -99], yaw: 40, y: 99 }, ROOM);
  expect(p.at).toEqual([4.7, -3.7]);
  expect(p.y).toBe(3);
  const added = posed([kit], "kit-1", p);
  expect(decodeOp({ t: "added", added })).toEqual({ t: "added", added });
  // set down again it carries no height, and an eighth of a turn at a time comes all the way round
  expect(posed(added, "kit-1", settle({ ...p, y: 0.02 }, ROOM))[0]).not.toHaveProperty("y");
  let yaw = 0;
  for (let i = 0; i < 8; i++) yaw = settle({ at: [0, 0], yaw: nextTurn(yaw), y: 0 }, ROOM).yaw;
  expect(yaw).toBeCloseTo(0, 2);
});

test("copies make a row that stays in the room, off each other, until the room is full", () => {
  let list = [kit], key = kit.key;
  for (let i = 0; i < 4; i++) {
    const r = copied(list, key, `kit-c${i}`, ROOM);
    if ("why" in r) throw new Error(r.why);
    list = r.list; key = r.copy.key;
  }
  expect(list).toHaveLength(5);
  for (const a of list) expect(Math.abs(a.at[0]!)).toBeLessThanOrEqual(4.7);
  for (const [i, a] of list.entries()) for (const b of list.slice(i + 1)) expect(Math.hypot(a.at[0]! - b.at[0]!, a.at[1]! - b.at[1]!)).toBeGreaterThan(1.1);
  const full = Array.from({ length: MAX_ADDED }, (_, i) => ({ ...kit, key: `k${i}` }));
  expect(copied(full, "k0", "one-more", ROOM)).toEqual({ why: `The room is full (${MAX_ADDED} things): take one out first` });
});

test("undo goes back through your own edits one at a time, and leaves alone what someone else has changed since", () => {
  const chair: Added = { ...kit, key: "chair", at: [2, 1] }, moved = (a: Added, x: number): Added => ({ ...a, at: [x, 1] });
  const lists = [[kit], [kit, chair], [kit, moved(chair, 3)], [kit]], steps = lists.slice(1).map((l, i) => stepsOf(lists[i]!, l));
  let room: Added[] = lists[3]!;
  for (const want of [lists[2]!, lists[1]!, lists[0]!]) { room = undone(room, steps.pop()!)!; expect(room).toEqual(want); }
  // a friend moved your chair after you did, and added a drum: your undo touches neither
  const drum: Added = { ...kit, key: "drum" }, theirs = [kit, moved(chair, 4), drum];
  expect(undone(theirs, stepsOf(lists[1]!, lists[2]!))).toBeNull();
  // you took the kit out: undo puts it back beside what they did
  expect(undone([moved(chair, 4), drum], stepsOf([kit, chair], [chair]))).toEqual([moved(chair, 4), drum, kit]);
  expect(stepsOf([kit], [{ yaw: 0, at: [0, 0], form: "3d", id: "kit", key: "kit-1" }])).toEqual([]);
});

test("a thing lifted over your head is one you walk under", () => {
  expect(addedSolids([{ ...kit, y: 0.5 }])).toHaveLength(1);
  expect(addedSolids([{ ...kit, y: 2.4 }])).toHaveLength(0);
  const p = apply(demoProject(), { t: "added", added: [{ ...kit, y: 2.4 }] });
  expect(poseOf(p.added![0]!).y).toBe(2.4);
});

const BEEN = `localStorage.setItem("qs-keystrip-seen", "1"); localStorage.setItem("qs-help-seen", "1")`;
type At = [number, number];
type Arranging = { picked: string | null; spot: At | null; undo: boolean; drag: string | null };

for (const [name, w, h] of [["laptop", 1280, 800], ["phone", 390, 844]] as const) {
  test.skipIf(!hasChrome)(`at a ${name}'s size: pick an added thing, drag it, turn it, lift it, copy it, remove it and undo`, async () => {
    const phone = name === "phone", tab = await openTab(chrome.cdp, { w, h }, phone);
    const page = <T>(js: string) => tab.eval(js) as Promise<T>;
    await noDraws(tab);
    await tab.call("Page.addScriptToEvaluateOnNewDocument", { source: BEEN });
    const added = async () => (await page<{ added: Added[] }>(`qjam.added()`)).added;
    const state = () => page<Arranging>(`qjam.arranging()`);
    const middle = (sel: string) => page<At>(`(() => { const r = document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()`);
    const settled = () => page(`new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))`);
    const mouse = (type: string, [x, y]: At, button = "left") => tab.call("Input.dispatchMouseEvent", { type, x, y, button, buttons: type === "mouseReleased" ? 0 : button === "right" ? 2 : 1, clickCount: 1 });
    const touch = (type: string, ...at: At[]) => tab.call("Input.dispatchTouchEvent", { type, touchPoints: at.map(([x, y]) => ({ x, y, id: 1 })) });
    const down = (at: At) => (phone ? touch("touchStart", at) : mouse("mousePressed", at)), up = (at: At) => (phone ? touch("touchEnd") : mouse("mouseReleased", at));
    const drag = async (from: At, to: At) => {
      await down(from);
      for (let i = 1; i <= 5; i++) { const at: At = [from[0] + ((to[0] - from[0]) * i) / 5, from[1] + ((to[1] - from[1]) * i) / 5]; await (phone ? touch("touchMove", at) : mouse("mouseMoved", at)); }
      await up(to);
    };
    const press = async (id: string) => { await settled(); const at = await middle(`.qs-arr [data-arr="${id}"]`); await down(at); await up(at); };
    try {
      await load(chrome.cdp, tab, `${vite.url}jam.html?start=keys`, 0);
      await until(tab, `new URLSearchParams(location.search).has("room") && !!window.qjam && !!document.getElementById("play")`, "the room's own page", 60_000);
      await page(`document.getElementById("play").click()`);
      await until(tab, `qjam.state().you.seat === "keys"`, "sat at the keys", 60_000);
      await page(`qjam.stand()`);
      await until(tab, `qjam.state().you.seat === null`, "on your feet");
      await page(`window.__commands.run("studio_add", { thing: "drum-machine" })`);
      await until(tab, `qjam.added().drawn === 1`, "the drum machine in the room");

      // look at it, and pick it: a right-click, or a finger held on it
      const [drum] = await added(), key = JSON.stringify(drum!.key);
      const me = await page<{ x: number; z: number }>(`qjam.state().you`);
      await page(`qjam.look(${Math.atan2(-(drum!.at[0]! - me.x), -(drum!.at[1]! - me.z))}, -0.2)`);
      await until(tab, `!!qjam.addedOnPage(${key})`, "it in view");
      // the camera swings round behind you as you stand up: press once it's still
      await until(tab, "qjam.cameraStill()", "the camera still");
      let at = await page<At>(`qjam.addedOnPage(${key})`);
      if (phone) { await touch("touchStart", at); await until(tab, `!!qjam.arranging().picked`, "it picked by a held finger"); await touch("touchEnd"); }
      else { await mouse("mousePressed", at, "right"); await mouse("mouseReleased", at, "right"); await until(tab, `!!qjam.arranging().picked`, "it picked by a right-click"); }
      await settled();
      const bar = await page<{ left: number; right: number }>(`(({ left, right }) => ({ left, right }))(document.querySelector(".qs-arr").getBoundingClientRect())`);
      expect(bar.left).toBeGreaterThanOrEqual(0);
      expect(bar.right).toBeLessThanOrEqual(w);

      // it drags across the floor, and the room has it where it was let go
      at = await page<At>(`qjam.addedOnPage(${key})`);
      await drag(at, [at[0] - 60, at[1]]);
      const moved = (await added())[0]!;
      expect(Math.hypot(moved.at[0]! - drum!.at[0]!, moved.at[1]! - drum!.at[1]!)).toBeGreaterThan(0.1);
      expect(await page<number>(`qjam.added().drawn`), "moved, not doubled").toBe(1);

      await press("turn");
      const turned = (await added())[0]!;
      expect(turned.yaw).not.toBe(moved.yaw);
      expect(turned.at).toEqual(moved.at);
      await press("lift");
      expect((await added())[0]!.y).toBe(0.25);

      // a copy beside it, and the copy is the one in hand
      await press("copy");
      await until(tab, `qjam.added().added.length === 2 && qjam.arranging().picked !== ${key}`, "the copy in hand");
      await press("remove");
      await until(tab, `qjam.added().added.length === 1`, "the copy gone");
      expect((await state()).undo).toBe(true);
      await press("undo");
      await until(tab, `qjam.added().added.length === 2 && !!qjam.arranging().picked`, "it back");

      // Esc lets go of it, and you're still in the room
      await page(`document.body.dispatchEvent(new KeyboardEvent("keydown", { code: "Escape", bubbles: true }))`);
      expect(await state()).toMatchObject({ picked: null, spot: null });
      expect(await page<string>(`qjam.state().phase`)).toBe("play");
      if (!phone) {
        // with nothing in hand, Ctrl Z still goes back one edit at a time: the copy, the lift, the turn, the drag
        const back = (what: string, done: string) => page(`document.body.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyZ", ctrlKey: true, bubbles: true }))`).then(() => until(tab, done, what));
        await back("the copy undone", `qjam.added().added.length === 1`);
        await back("the lift undone", `!qjam.added().added[0].y`);
        await back("the turn undone", `qjam.added().added[0].yaw === ${moved.yaw}`);
        await back("the drag undone", `qjam.added().added[0].at.join() === ${JSON.stringify(drum!.at.join())}`);
        return;
      }

      // a slow page hears of a drag or a tap only after its hold timer ran: by the events' own stamps neither was a hold
      const heardLate = async (from: At, ms: number, to?: At) => {
        const timestamp = Date.now() / 1000, send = (type: string, after: number, ...on: At[]) => tab.call("Input.dispatchTouchEvent", { type, touchPoints: on.map(([x, y]) => ({ x, y, id: 1 })), timestamp: timestamp + after / 1000 });
        await send("touchStart", 0, from);
        await until(tab, `!!(qjam.arranging().picked || qjam.arranging().spot)`, "the hold timer first");
        if (to) await send("touchMove", ms / 2, to);
        await send("touchEnd", ms);
      };
      const face = async ([x, z]: At) => { await page(`(({ x, z }) => qjam.look(Math.atan2(x - ${x}, z - ${z}), -0.2))(qjam.state().you)`); await settled(); await until(tab, "qjam.cameraStill()", "the camera still"); };
      const stood = await added();
      await face([stood[0]!.at[0]!, stood[0]!.at[1]!]);
      at = await page<At>(`qjam.addedOnPage(${key})`);
      await heardLate(at, 200, [at[0] - 80, at[1]]);
      expect(await state(), "a drag opens nothing").toMatchObject({ picked: null, spot: null, drag: null });
      expect(await added(), "and moves nothing").toEqual(stood);
      await face(await page<At>(`qjam.state().spots.find((s) => s.id === "keys").at`));
      await heardLate(await page<At>(`qjam.onScreen("keys")`), 80);
      await until(tab, `qjam.state().you.seat === "keys"`, "the tap sat you down", 20_000);
      expect(await state()).toMatchObject({ picked: null, spot: null });
    } finally { await tab.close(); }
  });
}

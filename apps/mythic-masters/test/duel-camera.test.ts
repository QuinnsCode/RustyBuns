// The close fight camera (#8261): the shot holds both bodies whatever the roster and the screen, circling leans it and
// Reduce motion doesn't, and one journey through the running app: Settings > Display picks close or wide and keeps it.
import { expect, setDefaultTimeout, test } from "bun:test";
import { aimFrom, DuelCamera, frameDuel, type Seat, standAt } from "../src/duel-camera.ts";
import { fightView } from "../src/display.ts";
import { body, ROSTER } from "../src/roster.ts";
import { chromePath, launchChrome, load, openTab, startVite, waitFor } from "./chrome-kit.ts";

setDefaultTimeout(300_000); // slow: vite serves the game cold in headless Chrome, on software GL in CI

const sizes = ROSTER.map((c) => body(c)).sort((a, b) => a.height - b.height);
const small = sizes[0]!, middling = sizes[sizes.length >> 1]!, tall = sizes[sizes.length - 1]!;

test.each([["a desk", 16 / 9], ["a phone", 390 / 844]] as const)("both bodies are in the frame, near or parted, small or tall, or one overhead: %s", (_n, aspect) => {
  const me = { x: 0, y: 0, z: 0 };
  for (const [a, b] of [[small, tall], [tall, small], [middling, middling]] as const) for (const d of [2, 5, 10]) for (const up of [0, 4]) {
    const them = { x: d, y: up, z: 0 }, s = frameDuel(me, them, a, b, aspect);
    expect(aimFrom(standAt(me, 0, s), me, them, a, b, aspect).fits).toBe(true);
  }
});

// #8494: with only its middle held in, your own beast ran off the right of a phone.
test.each([small, middling, tall])("on a phone, all but the edge of your own body is in the frame", (b) => {
  const me = { x: 0, y: 0, z: 0 }, aspect = 390 / 844, side = Math.atan(Math.tan((55 * Math.PI) / 360) * aspect);
  for (const d of [3, 6, 10]) {
    const them = { x: d, y: 0, z: 0 }, cam = standAt(me, 0, frameDuel(me, them, b, middling, aspect)), { yaw } = aimFrom(cam, me, them, b, middling, aspect);
    const off = Math.atan2(-cam.z, -cam.x) - yaw, half = Math.asin(b.radius / Math.hypot(cam.x, cam.z));
    expect((side - (Math.abs(off) - half)) / (2 * half)).toBeGreaterThan(0.8);
  }
});

test("near, it stands closer than when they part, and lower than your own head", () => {
  const me = { x: 0, y: 0, z: 0 }, near = frameDuel(me, { x: 2, y: 0, z: 0 }, middling, middling, 16 / 9), far = frameDuel(me, { x: 9, y: 0, z: 0 }, middling, middling, 16 / 9);
  expect(near.back).toBeLessThan(far.back);
  expect(near.eye).toBeLessThan(middling.height);
});

test("circling leads and leans the camera and it settles after; Reduce motion holds it level through that and a blow", () => {
  const seat = (z: number, vz: number): Seat => ({ pos: { x: 0, y: 0, z }, vel: { x: 0, y: 0, z: vz }, b: middling });
  const run = (still: boolean) => {
    const cam = new DuelCamera(), them: Seat = { ...seat(0, 0), pos: { x: 5, y: 0, z: 0 } };
    let shot = cam.step(seat(0, 0), them, 1.6, 1 / 60, still);
    for (let i = 0; i < 60; i++) shot = cam.step(seat(0, middling.topSpeed), them, 1.6, 1 / 60, still);
    const leant = shot.roll;
    cam.kick("hurt", 1);
    const struck = cam.step(seat(0, 0), them, 1.6, 1 / 60, still).roll - leant;
    for (let i = 0; i < 180; i++) shot = cam.step(seat(0, 0), them, 1.6, 1 / 60, still);
    return { leant, struck, after: shot.roll };
  };
  const moved = run(false), held = run(true);
  expect(Math.abs(moved.leant)).toBeGreaterThan(0.015); // about a degree
  expect(Math.abs(moved.leant)).toBeLessThan(0.05);
  expect(moved.struck).not.toBeCloseTo(0, 4);
  expect(moved.after).toBeCloseTo(0, 3);
  expect(held).toEqual({ leant: 0, struck: 0, after: 0 });
});

test("a saved pick in the wrong shape reads as close", () => {
  expect(["wide", "close", "sideways", null].map((v) => fightView({ getItem: () => v }))).toEqual(["wide", "close", "close", "close"]);
});

test.skipIf(!chromePath())("in the running app: a fight in the wild is shot close and dark; Settings picks wide, and a reload keeps it", async () => {
  const [chrome, vite] = await Promise.all([launchChrome(["--disable-audio-output"]), startVite(new URL("..", import.meta.url).pathname)]);
  try {
    const tab = await openTab(chrome.cdp, { w: 640, h: 360 }, false, true);
    const open = async () => { await load(chrome.cdp, tab, vite.url, 1500); await waitFor(tab, "the game", "!!window.mythicMasters?.shoot", 60_000); };
    type Box = { left: number; right: number; top: number; bottom: number };
    type Shot = { camera: string; light: string; you: Box; foe: Box };
    const idle = () => tab.eval<Shot>(`mythicMasters.shoot({ moment: "idle" })`);
    const tall = (b: Box) => b.bottom - b.top;
    await open();
    const close = await idle();
    expect(close).toMatchObject({ camera: "close", light: "duel" });
    for (const b of [close.you, close.foe]) { expect(b.left).toBeGreaterThan(0); expect(b.right).toBeLessThan(1); expect(b.top).toBeGreaterThan(0); expect(b.bottom).toBeLessThan(1); }
    expect(tall(close.you)).toBeGreaterThan(0.33);
    expect(Math.abs((close.foe.left + close.foe.right) / 2 - 0.5)).toBeLessThan(0.1);
    // the panel's own button, as a hand would press it
    await tab.eval("mythicMasters.settings(true)");
    await tab.eval(`document.querySelector('.gc-dialog button[name="fightCamera-wide"]').click()`);
    await open();
    const wide = await idle();
    expect(wide.camera).toBe("wide");
    expect(tall(wide.you)).toBeLessThan(tall(close.you));
    expect(tab.noise.filter((n) => n.startsWith("uncaught"))).toEqual([]);
  } finally { chrome.stop(); vite.stop(); }
});

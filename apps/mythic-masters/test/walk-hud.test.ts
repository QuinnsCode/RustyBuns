// What is on screen while you walk, through the running app: one scrap with the place, the goal and the ground near you,
// which a press makes bigger and the next fills the page with; and the Book's dial, up only while its key is held.
import { expect, setDefaultTimeout, test } from "bun:test";
import { chromePath, launchChrome, load, openTab, startVite, waitFor } from "./chrome-kit.ts";
import { fakePad } from "@rustybuns/game-controls";
import { HOLD_MS, toward } from "../src/dial.ts";
import { CASES } from "../src/cases.ts";
import { leavesFor, letGo } from "../src/book3d.ts";

setDefaultTimeout(90_000); // slow: vite serves the game cold, then the world builds in headless Chrome (6 s on the builder, about 4 times that on CI)

test("a push points at the chapter it leans to, the first at the top and round to the right; a rest points at none", () => {
  expect([[0, -50], [50, -15], [30, 40], [-30, 40], [-50, -15], [3, 3]].map(([x, y]) => toward(x!, y!, 5))).toEqual([0, 1, 2, 3, 4, null]);
});

test("the further the chapter, the more leaves go by, and they all let go in order inside the flip", () => {
  const near = leavesFor(70), far = leavesFor(-580);
  expect([near < far / 3, far <= 46, leavesFor(3) >= 5]).toEqual([true, true, true]);
  for (const n of [1, near, far]) { const t = letGo(n); expect([t[0], t.every((v, i) => v >= 0 && v <= 1 && (!i || v >= t[i - 1]!))]).toEqual([0, true]); }
});

test.skipIf(!chromePath())("walking: the map in three sizes, and the Book's dial on its key", async () => {
  const [chrome, vite] = await Promise.all([launchChrome(), startVite(new URL("..", import.meta.url).pathname)]);
  try {
    const tab = await openTab(chrome.cdp, { w: 1280, h: 800 }, false, true);
    await load(chrome.cdp, tab, `${vite.url.replace(/\/$/, "")}/?world=1&a=hodag`, 2500);
    const sees = (what: string, expr: string) => waitFor(tab, what, expr, 40_000);
    await sees("the walk", "(mythicMasters.director.cut(), !!mythicMasters.journey.state() && !document.querySelector('#worldHud').hidden && document.querySelector('#cine').hidden)");
    const at = (sel: string) => tab.eval<{ x: number; y: number }>(`(() => { const r = document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
    const mouse = (type: string, p: { x: number; y: number }) => tab.call("Input.dispatchMouseEvent", { type, ...p, ...(type === "mouseMoved" ? {} : { button: "left", clickCount: 1 }) });
    const click = async (p: { x: number; y: number }) => { await mouse("mouseMoved", p); await mouse("mousePressed", p); await mouse("mouseReleased", p); };
    const key = (type: "keyDown" | "keyUp", code: string, vk: number, timestamp?: number) => tab.call("Input.dispatchKeyEvent", { type, key: code, code, windowsVirtualKeyCode: vk, timestamp });
    /** Down and up sent together: waiting for the down to be answered would make a busy page's tap a real hold. */
    const tap = (code: string, vk: number) => Promise.all([key("keyDown", code, vk), key("keyUp", code, vk)]);
    const size = "(document.querySelector('#worldHud').className.match(/mid-map|big-map/) ?? ['small'])[0]";

    // the place's name, the goal and the map share one scrap, and the corner keys are gone
    expect(await tab.eval<unknown>("({ name: document.querySelector('#worldHud .where b').textContent, keys: document.querySelector('#moveKeys').hidden, one: !!document.querySelector('.place .where') && !!document.querySelector('.place .map') })")).toEqual({ name: "Pine Barrens", keys: true, one: true });
    await click(await at("#worldHud .map"));
    expect(await tab.eval<string>(size)).toBe("mid-map");
    await click(await at("#worldHud .map"));
    expect(await tab.eval<string>(size)).toBe("big-map");
    // a drag moves the page and is not a press on a region
    await mouse("mousePressed", { x: 700, y: 400 }); await mouse("mouseMoved", { x: 600, y: 380 }); await mouse("mouseReleased", { x: 600, y: 380 });
    expect(await tab.eval<string>(size)).toBe("big-map");
    await click(await at('[data-map="x"]'));
    expect(await tab.eval<string>(size)).toBe("small");
    // off the bigger map puts it away
    await click(await at("#worldHud .map")); await click({ x: 640, y: 300 });
    expect(await tab.eval<string>(size)).toBe("small");

    // hold the Book's key, push the mouse right, let go: the Book opens at the Bestiary
    await mouse("mouseMoved", { x: 640, y: 400 });
    await key("keyDown", "Tab", 9);
    await sees("the dial", "!document.querySelector('#bookDial').hidden");
    await mouse("mouseMoved", { x: 710, y: 400 });
    await sees("the Bestiary lit", "document.querySelector('#bookDial button.on')?.dataset.i === '2'");
    await key("keyUp", "Tab", 9);
    await sees("the Book at the Bestiary", "document.querySelector('#bookDial').hidden && !document.querySelector('#journal').hidden && document.querySelector('#runningHead').textContent === 'Bestiary'");
    // a tap shuts it, and a tap opens it at the front, on what you owe, with no dial
    const shut = async () => { await tap("Tab", 9); await sees("the walk again", "document.querySelector('#journal').hidden"); };
    const atJournal = (after: string) => sees(`the Book at its Journal after ${after}`, "document.querySelector('#bookDial').hidden && !document.querySelector('#journal').hidden && document.querySelector('#runningHead').textContent === 'Journal' && !!document.querySelector('#journalBody .owed') && !!document.querySelector('#journalBody .living li')");
    await shut();
    // a slow frame can bring the dial up before a tap's key up is heard (#8357): the keys' own times still say tap, so the
    // Book opens at its Journal and stays there, not on the Bestiary it was last open at
    const down = Date.now() / 1000;
    await key("keyDown", "Tab", 9, down);
    await sees("the dial before the key up", "!document.querySelector('#bookDial').hidden");
    await key("keyUp", "Tab", 9, down + 0.05);
    await atJournal("a key up heard late");
    await Bun.sleep(1500); // sleep: proves nothing comes: a Book asked for another chapter also opens at its Journal, and only flips on 0.64 s later
    await atJournal("a key up heard late, still");
    await shut();
    await tap("Tab", 9);
    await atJournal("a tap");
    await shut();
    // the page busy for longer than a hold between the key going down and up
    const busy = `{ const end = performance.now() + ${HOLD_MS * 2}; while (performance.now() < end); }`;
    await tab.eval(`addEventListener("keydown", () => ${busy}, { once: true })`);
    await tap("Tab", 9);
    await atJournal("a tap on a busy page");
    await shut();
    // Esc while it is held puts the dial away, and letting go opens nothing
    await key("keyDown", "Tab", 9);
    await sees("the dial to put away", "!document.querySelector('#bookDial').hidden");
    await tap("Escape", 27);
    await sees("the dial put away", "document.querySelector('#bookDial').hidden");
    await key("keyUp", "Tab", 9);
    expect(await tab.eval<boolean>("document.querySelector('#journal').hidden")).toBe(true);

    // Start on a gamepad: let go in the same long frame that heard it go down (the game's frame runs before this one), it is a tap
    await tab.eval(`window.__pad = (${fakePad.toString()})(), 1`);
    await tab.eval(`new Promise((ok) => { __pad.hold(9); requestAnimationFrame(() => { ${busy} __pad.release(9); ok(1); }); })`);
    await atJournal("Start on a busy page");
    await shut();
    // held, it brings up the dial, and the stick chooses
    await tab.eval("__pad.hold(9)");
    await sees("the dial on Start", "!document.querySelector('#bookDial').hidden");
    await tab.eval("__pad.left(1, 0)");
    await sees("the Bestiary lit by the stick", "document.querySelector('#bookDial button.on')?.dataset.i === '2'");
    await tab.eval("(__pad.release(9), __pad.left(0, 0))");
    await sees("the Book at the Bestiary by Start", "document.querySelector('#bookDial').hidden && !document.querySelector('#journal').hidden && document.querySelector('#runningHead').textContent === 'Bestiary'");
    await tab.eval("(__pad.hold(9), 1)"); // Start shuts it again
    await sees("the walk after Start", "document.querySelector('#journal').hidden");
    await tab.eval("(__pad.release(9), 1)");

    // what the Book remarks on is written in its pages, not over the walk: a clue heard throbs its wheel, and a tap opens it there
    const [region, { clues: [clue] }] = [...CASES][0]!;
    await tab.eval(`mythicMasters.cases.hear(${region}, ${JSON.stringify(clue!.id)})`);
    await sees("the Book calling", "document.querySelector('#openJournal').dataset.buzz === 'word' && document.querySelector('#journal').hidden");
    await tap("Tab", 9);
    await sees("its remark in the Journal", `!document.querySelector('#journal').hidden && [...document.querySelectorAll('#journalBody .living .says:not(.fresh)')].at(-1)?.textContent === ${JSON.stringify(clue!.note)}`);
  } finally {
    chrome.stop(); vite.stop();
  }
});

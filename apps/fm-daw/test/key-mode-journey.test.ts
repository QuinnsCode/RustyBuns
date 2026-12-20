// What the letter keys do, said the same way in QDAW, the Eurorack builder and the gear room (src/key-mode.ts), in
// headless Chrome with real key presses: on Piano a letter sounds and picks no tool, on Shortcuts it picks the tool and
// sounds nothing, wherever the pointer is. Piano brings up the on-screen keys.
import { expect, setDefaultTimeout, test } from "bun:test";
import { load, openTab } from "../../../scripts/chrome.ts";
import { chrome, hasChrome, useBrowser, vite, waitFor } from "./browser-kit.ts";

setDefaultTimeout(120_000); // slow: vite serves three pages cold, two of them with a three.js room or the whole desk
useBrowser("--autoplay-policy=no-user-gesture-required");

test.skipIf(!hasChrome)("the switch says whether letters play notes or pick tools, and they do that", async () => {
  const tab = await openTab(chrome.cdp, { w: 1280, h: 800 });
  try {
    const page = <T>(expr: string) => tab.eval<T>(`(async () => (${expr}))()`);
    const until = (what: string, expr: string) => waitFor(tab, what, expr, 45_000);
    const key = async (type: "keyDown" | "keyUp", letter: string, modifiers = 0) => void await tab.call("Input.dispatchKeyEvent", { type, code: `Key${letter}`, key: letter.toLowerCase(), modifiers });
    const on = () => page<string | null>(`document.querySelector('#key-mode [aria-pressed="true"]')?.dataset.keys ?? null`);
    const press = (id: string) => page(`document.querySelector('#key-mode [data-keys="${id}"]').click()`);
    const tool = () => page<string>(`document.querySelector('.roll-tools [aria-pressed="true"]').dataset.tool`);
    const lit = () => page<number>(`document.querySelectorAll("#km-keys .on").length`);

    await load(chrome.cdp, tab, `${vite.url}desk`, 0);
    await until("the start card", `!!window.fmdaw && !!document.querySelector(".gate .play")`);
    await page(`document.querySelector(".gate .play").click()`);
    await until("the desk", `!document.querySelector(".gate") && !!document.querySelectorAll(".track-name")[6]`);
    await page(`document.querySelectorAll(".track-name")[6].click()`);
    await until("the roll", `!!document.querySelector(".roll-area")`);

    // Piano first: E is a note, though the pointer is over the roll, and the on-screen keys light it
    expect(await on()).toBe("notes");
    await press("notes");
    expect(await page<boolean>(`document.querySelector("#km-keys").hidden`)).toBe(false);
    // as many octaves as the screen has room for (five here), the letters on an octave and a half of them, X an octave up
    const letterAt = () => page<number>(`[...document.querySelectorAll("#km-keys button")].findIndex((b) => b.querySelector("b").textContent === "A")`);
    expect(await page<number>(`document.querySelectorAll("#km-keys button").length`)).toBe(61);
    expect(await page<number>(`[...document.querySelectorAll("#km-keys b")].filter((b) => b.textContent).length`)).toBe(18);
    const a = await letterAt();
    await key("keyDown", "X");
    await key("keyUp", "X");
    await until("the letters an octave up", `[...document.querySelectorAll("#km-keys button")].findIndex((b) => b.querySelector("b").textContent === "A") === ${a + 12}`);
    const roll = await page<{ x: number; y: number }>(`(() => { const r = document.querySelector(".roll-area").getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + 20 }; })()`);
    await tab.call("Input.dispatchMouseEvent", { type: "mouseMoved", ...roll });
    await key("keyDown", "E");
    await until("E's key lit", `document.querySelectorAll("#km-keys .on").length === 1`);
    expect(await tool()).toBe("pencil");
    await key("keyUp", "E");
    await until("E let go", `document.querySelectorAll("#km-keys .on").length === 0`);

    // Shortcuts (Alt+K): E is the eraser, with the pointer far from the roll, and nothing sounds
    await tab.call("Input.dispatchMouseEvent", { type: "mouseMoved", x: 4, y: 4 });
    await key("keyDown", "K", 1);
    await key("keyUp", "K", 1);
    expect(await on()).toBe("shortcuts");
    expect(await page<boolean>(`document.querySelector("#km-keys").hidden`)).toBe(true);
    await until("each tool's key shown on it", `document.querySelectorAll(".roll-tools kbd").length === 4`);
    await key("keyDown", "E");
    await until("the eraser", `document.querySelector('.roll-tools [aria-pressed="true"]').dataset.tool === "eraser"`);
    expect(await lit()).toBe(0);
    await key("keyUp", "E");

    // the Eurorack builder has the same switch, as you left it; on Piano a letter lights its key
    await load(chrome.cdp, tab, `${vite.url}eurorack.html`, 0);
    await until("the builder's switch", `!!document.querySelector("#key-mode")`);
    expect(await on()).toBe("shortcuts");
    await press("notes");
    await key("keyDown", "A");
    await until("A's key lit", `document.querySelectorAll("#km-keys .on").length === 1`);
    await key("keyUp", "A");
    expect(await lit()).toBe(0);

    // the gear room's other side is Walk, where it starts
    await load(chrome.cdp, tab, `${vite.url}studio.html`, 0);
    await until("the gear room's switch", `!!document.querySelector("#key-mode")`);
    expect(await on()).toBe("walk");
    await press("notes");
    expect(await on()).toBe("notes");
  } finally { await tab.close(); }
});

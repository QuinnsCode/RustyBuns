// One move of a machine knob is one undo step (#7993): on the 808's kick, Tune moves all four operators' ratios. Dragged,
// with a stop in the middle, or turned with the arrow keys, one Cmd+Z puts every one back. In headless Chrome over CDP.
import { expect, setDefaultTimeout, test } from "bun:test";
import { load, openTab } from "../../../scripts/chrome.ts";
import { chrome, hasChrome, useBrowser, vite, waitFor } from "./browser-kit.ts";

setDefaultTimeout(30_000);
useBrowser();

test.skipIf(!hasChrome)("Tune on the 808 kick, dragged or turned with the keys, goes back whole on one undo", async () => {
  const tab = await openTab(chrome.cdp, { w: 1280, h: 800 });
  try {
    await load(chrome.cdp, tab, `${vite.url}desk`, 0);
    const page = <T>(expr: string) => tab.eval<T>(`(async () => (${expr}))()`);
    const until = (what: string, expr: string) => waitFor(tab, what, expr, 20_000);
    const mouse = (type: string, x: number, y: number) => tab.call("Input.dispatchMouseEvent", { type, x, y, button: "left", buttons: type === "mouseReleased" ? 0 : 1, clickCount: 1 });
    const key = async (code: string, k: string, vk: number, modifiers = 0) => { for (const type of ["rawKeyDown", "keyUp"]) await tab.call("Input.dispatchKeyEvent", { type, code, key: k, windowsVirtualKeyCode: vk, modifiers }); };

    await until("the start card", `!!window.fmdaw && !!document.querySelector(".gate .play")`);
    const start = await page<{ x: number; y: number }>(`(() => { const b = document.querySelector(".gate .play").getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; })()`);
    await mouse("mousePressed", start.x, start.y);
    await mouse("mouseReleased", start.x, start.y);
    await until("the desk", `!document.querySelector(".gate")`);

    // the 808 kit, and its kick's sound
    await page(`document.querySelector('.track-name[data-track="0"]').click()`);
    const panel = (d: string) => page(`[...document.querySelectorAll("button")].find((b) => b.textContent.trim() === ${JSON.stringify(d)}).click()`);
    await panel("Groove");
    const kit = `[...document.querySelectorAll(".machine select")].find((s) => s.options[0].textContent.startsWith("Swap the kit"))`;
    await until("the kits", `!!${kit}`);
    await page(`(() => { const s = ${kit}; s.value = [...s.options].find((o) => o.textContent === "808").value; s.dispatchEvent(new Event("change", { bubbles: true })); })()`);
    await panel("Sound");
    const tune = `document.querySelector('.machine-knobs input[aria-label="808 kick Tune"]')`;
    await until("the kick's own knobs", `!!${tune}`);
    /** What the patch under the knobs says for each operator's ratio. */
    const ratios = () => page<string[]>(`[...document.querySelectorAll(".patch .ops .fader")].filter((f) => f.querySelector(".silk").textContent === "Ratio").map((f) => f.querySelector("input").value)`);
    const was = await ratios();
    expect(was).toHaveLength(4);
    /** Every ratio has moved; then one undo, and every one is back. */
    const undone = async (how: string) => {
      const now = await ratios(), turned = await page<string>(`${tune}.value`);
      expect(now.filter((v, i) => v === was[i]), `${how}: ratios Tune left alone`).toEqual([]);
      await key("KeyZ", "z", 90, 4);
      await until("the undo to show", `${tune}.value !== ${JSON.stringify(turned)}`);
      expect(await ratios(), `${how}, and one undo`).toEqual(was);
    };

    const at = await page<{ x: number; y: number; w: number }>(`(() => { const t = ${tune}; t.scrollIntoView({ block: "center" }); const r = t.getBoundingClientRect(); return { x: r.x + r.width * (0.02 + 0.96 * t.value / t.max), y: r.y + r.height / 2, w: r.width }; })()`);
    await mouse("mousePressed", at.x, at.y);
    for (const k of [0.05, 0.1]) await mouse("mouseMoved", at.x + at.w * k, at.y);
    await Bun.sleep(1_000); // sleep: a hand that stops mid-drag, past the 0.8 s that ends a run of separate edits
    for (const k of [0.15, 0.2]) await mouse("mouseMoved", at.x + at.w * k, at.y);
    await mouse("mouseReleased", at.x + at.w * 0.2, at.y);
    await undone("a drag with a stop in it");

    await page(`${tune}.focus()`);
    for (let i = 0; i < 8; i++) await key("ArrowRight", "ArrowRight", 39);
    await undone("eight presses of an arrow key");
  } finally { await tab.close(); }
});

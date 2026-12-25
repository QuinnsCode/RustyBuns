// Add a track in the running studio: MIDI gives a piano that plays from the letter keys at once; changing its instrument
// keeps the notes; one kept as mine is there after a reload. In headless Chrome over CDP (scripts/chrome.ts).
import { expect, setDefaultTimeout, test } from "bun:test";
import { load, openTab } from "../../../scripts/chrome.ts";
import { chrome, hasChrome, useBrowser, vite, waitFor } from "./browser-kit.ts";

setDefaultTimeout(30_000);
useBrowser();

test.skipIf(!hasChrome)("add a MIDI track, play it, change its instrument and keep it: the notes stay and the sound is yours", async () => {
  const tab = await openTab(chrome.cdp, { w: 1280, h: 900 });
  try {
    const page = <T>(expr: string) => tab.eval<T>(`(async () => (${expr}))()`);
    const until = (what: string, expr: string) => waitFor(tab, what, expr, 20_000);
    const press = async (pick: string) => {
      const at = await page<{ x: number; y: number }>(`(() => { const b = (${pick}); b.scrollIntoView({ block: "nearest" }); const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
      for (const type of ["mousePressed", "mouseReleased"]) await tab.call("Input.dispatchMouseEvent", { type, ...at, button: "left", clickCount: 1 });
    };
    const named = (sel: string, text: string) => `[...document.querySelectorAll(${JSON.stringify(sel)})].find((b) => b.textContent.trim() === ${JSON.stringify(text)})`;
    const start = async () => {
      await load(chrome.cdp, tab, `${vite.url}desk`, 0);
      await until("the start card", `!!window.fmdaw && !!document.querySelector(".gate .play")`);
      await press(`document.querySelector(".gate .play")`);
      await until("the desk", `!document.querySelector(".gate")`);
    };
    const tracks = () => page<{ name: string; notes: number }[]>(`fmdaw.state().tracks`);

    await start();
    const before = await tracks();
    await press(`document.querySelector(".add-track")`);
    await until("the question", `!!document.querySelector('.add-kind[data-kind="midi"]')`);
    await press(`document.querySelector('.add-kind[data-kind="midi"]')`);
    await until("the instruments", `document.querySelectorAll(".add-pick").length > 20`);
    const track = (await tracks()).findIndex((t) => t.name === "Piano");
    expect(before[track].notes).toBe(0); // it took a track holding nothing
    expect((await tracks()).filter((_, i) => i !== track)).toEqual(before.filter((_, i) => i !== track));

    // the letters play it, with no other press first
    await tab.call("Input.dispatchKeyEvent", { type: "keyDown", code: "KeyA", key: "a", text: "a" });
    await until("the note held", `!!document.querySelector(".key.down, .km-docked .on")`);
    await tab.call("Input.dispatchKeyEvent", { type: "keyUp", code: "KeyA", key: "a" });

    const part = [{ s: 0, l: 1, m: 60, v: 0.8 }, { s: 2, l: 1, m: 63, v: 0.7 }];
    await page(`fmdaw.notes(${track}, ${JSON.stringify(part)})`);
    await press(named(".add-pick > .ghost", "Harp"));
    await until("the harp", `fmdaw.state().tracks[${track}].name === "Harp"`);
    expect(await page<unknown>(`fmdaw.notes(${track})`)).toEqual(part);

    // the recorded grand is in the same list, and picking a bank sound after it takes it off again
    const plays = () => page<string>(`document.querySelector(".track.sel .kind").textContent`);
    await press(named(".add-pick > .ghost", "Grand piano (sampled)"));
    await until("the grand", `document.querySelector(".track.sel .kind").textContent === "plugin"`);
    expect(await page<unknown>(`fmdaw.notes(${track})`)).toEqual(part);
    await press(named(".add-pick > .ghost", "Harp"));
    await until("the harp again", `document.querySelector(".track.sel .kind").textContent === "synth"`);
    expect(await plays()).toBe("synth");

    await press(named(".add-tools .ghost", "Keep this one"));
    await start();
    await page(`document.querySelector('.track-name[data-track="${track}"]').click()`);
    await press(named(".toolbar .ghost", "Instrument"));
    await until("the list", `!!document.querySelector(".add-tools")`);
    await press(named(".add-tools .seg button", "Mine"));
    await until("the harp in Mine", `!!(${named(".add-pick > .ghost", "Harp")})`);
  } finally { await tab.close(); }
});

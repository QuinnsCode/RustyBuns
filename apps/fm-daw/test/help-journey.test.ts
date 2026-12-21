// The ? card one level at a time (src/studio/help.ts), in headless Chrome over CDP: it opens on a text box and two rows,
// a row opens on a little more, a typed word finds the rest without the room hearing the keys, and Add opens the Add panel.
import { expect, setDefaultTimeout, test } from "bun:test";
import { load, openTab, until } from "../../../scripts/chrome.ts";
import { chrome, hasChrome, useBrowser, vite } from "./browser-kit.ts";

setDefaultTimeout(240_000); // slow: a jam room in software GL on CI's runners
useBrowser();

test.skipIf(!hasChrome)("the ? card opens on two rows, goes deeper a press at a time, and finds things by word", async () => {
  const tab = await openTab(chrome.cdp, { w: 1280, h: 720 });
  try {
    await load(chrome.cdp, tab, `${vite.url}jam.html?room=helpcard&quality=low`, 0);
    const page = <T>(expr: string) => tab.eval<T>(`(async () => (${expr}))()`);
    const rows = () => page<string[]>(`[...document.querySelectorAll("#help .help-row b")].map((b) => b.textContent)`);
    const press = (topic: string) => page(`void document.querySelector('#help [data-topic="${topic}"]').click()`);
    const type = (words: string) => page(`(() => { const i = document.querySelector("#help .help-find"); i.value = ${JSON.stringify(words)}; i.dispatchEvent(new Event("input")); })()`);
    await until(tab, "!!window.qjam", "the room", 60_000);
    await page("(qjam.start(), qjam.help(true))");
    expect(await rows()).toEqual(["Move around", "Place sound equipment"]);

    await press("gear"); await press("speakers");
    expect(await rows()).toEqual(["Set up a PA for a small room", "Know your plugs: XLR", "Bigger speaker rigs"]);
    await page(`void document.querySelector('#help [aria-label="Back"]').click()`);
    expect(await rows()).toContain("Add to this room");

    // a found topic opens where it lives, so Back goes up a level
    await type("crossover");
    expect(await rows()).toContain("Set a tri-amp stack's crossover");
    await type("subs"); await type("speakers"); await press("speakers");
    expect(await page<string[]>("qjam.help().path")).toEqual(["gear", "speakers"]);

    // W typed in the box walks nobody; the same key on the page does
    const at = () => page<string>("JSON.stringify([qjam.state().you.x, qjam.state().you.z])");
    const box = `document.querySelector("#help .help-find")`;
    const key = (on: string, t: "keydown" | "keyup") => page(`void ${on}.dispatchEvent(new KeyboardEvent("${t}", { code: "KeyW", key: "w", bubbles: true }))`);
    const before = await at();
    await key(box, "keydown");
    await Bun.sleep(600); // sleep: nobody walking has no event to wait for, so W is held long enough to have walked
    await key(box, "keyup");
    expect(await at()).toBe(before);
    await key("document", "keydown");
    await until(tab, `JSON.stringify([qjam.state().you.x, qjam.state().you.z]) !== ${JSON.stringify(before)}`, "a walk");
    await key("document", "keyup");

    await type("drum kit"); await press("add");
    expect(await page<boolean>("qjam.added().panel && !qjam.help().open")).toBe(true);
  } finally { await tab.close(); }
});

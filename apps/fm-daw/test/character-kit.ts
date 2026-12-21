// Your character as a dialog over the jam room (#5819), in headless Chrome over CDP (scripts/chrome.ts): You >
// Character's How you look opens the picker over the room, a new hair and Save close it, and the figure in the room wears the new
// hair with no page load; Cancel leaves the look as it was. On a laptop and at phone width, where it fills the screen.
// One screen size a file (character-*.test.ts), so CI's lanes can run them side by side (#5922).
import { expect, test } from "bun:test";
import { load, openTab, until as pageUntil } from "../../../scripts/chrome.ts";
import { chrome, hasChrome, useBrowser, vite } from "./browser-kit.ts";

/** The Character dialog's journey on a `w` x `h` screen, as this file's one test. */
export function characterOn(screen: string, w: number, h: number) {
  useBrowser();
  test.skipIf(!hasChrome)(`on ${screen}: Character opens over the room, new hair and Save put it on you there`, () => dialog(w, h));
}

async function dialog(w: number, h: number) {
  const tab = await openTab(chrome.cdp, { w, h });
  try {
    await load(chrome.cdp, tab, `${vite.url}jam.html?room=look-dialog&studio=desert-gathering&quality=low`, 0);
    const page = <T>(expr: string) => tab.eval<T>(`(async () => (${expr}))()`);
    const until = (what: string, expr: string) => pageUntil(tab, expr, what, 60_000);
    await until("the room", "!!window.qjam && !!window.qjam.state().me.wearing");
    // a mark on this page: a page load would lose it
    await page("(window.__same = true)");
    const before = await page<{ hair: string }>("qjam.state().me.avatar");

    // How you look opens the dialog over the room, with the picker in it
    await page(`[...document.querySelectorAll('#qs-you-panel [data-section="character"] button.act')].find((b) => b.textContent.includes("How you look")).click()`);
    await until("the picker", "typeof qjam.state().character === 'object' && qjam.state().character !== null");
    const box = await page<{ w: number; h: number; open: boolean }>(`(() => { const d = document.getElementById("character"), r = d.getBoundingClientRect(); return { w: r.width, h: r.height, open: d.open }; })()`);
    expect(box.open).toBe(true);
    if (w < 640) { expect(box.w).toBe(w); expect(box.h).toBe(h); } else expect(box.w).toBeLessThan(w);

    // Cancel: closed, and the look as it was
    await page(`document.querySelector('#character [data-part="hair"]:not([aria-pressed="true"])').click()`);
    await page(`document.querySelector('#character [data-do="cancel"]').click()`);
    expect(await page<boolean>(`document.getElementById("character").open`)).toBe(false);
    expect((await page<{ hair: string }>("qjam.state().me.avatar")).hair).toBe(before.hair);

    // again: the Hair tab, another hair, Save
    await page(`[...document.querySelectorAll('#qs-you-panel [data-section="character"] button.act')].find((b) => b.textContent.includes("How you look")).click()`);
    await until("the picker again", "typeof qjam.state().character === 'object' && qjam.state().character !== null");
    await page(`document.querySelector('#character .ch-tab[data-value="hair"]').click()`);
    const hair = await page<string>(`(() => { const b = document.querySelector('#character [data-part="hair"]:not([aria-pressed="true"])'); b.click(); return b.dataset.value; })()`);
    expect(hair).not.toBe(before.hair);
    await page(`document.querySelector('#character [data-do="save"]').click()`);
    await until("the dialog to close", `!document.getElementById("character").open`);

    // the figure in the room wears it, on the same page
    await until("the new hair on the room's figure", `qjam.state().me.wearing?.hair === ${JSON.stringify(hair)}`);
    expect(await page<boolean>("window.__same === true")).toBe(true);
    expect(await page<number>("document.documentElement.scrollWidth")).toBe(w);
  } finally { await tab.close(); }
}

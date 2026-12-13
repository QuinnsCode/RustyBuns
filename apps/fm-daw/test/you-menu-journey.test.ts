// The You menu (src/you-menu.ts, #7385), in headless Chrome over CDP (scripts/chrome.ts): someone who picked a font
// before this menu keeps it (the old key is read once and deleted); the chip beside the room pill opens on Sound, the
// music level moved there is still set after a reload, and a long name typed as your show name is cut to 8 letters; Battery on Saver caps the room, Full power uncaps it.
import { expect, setDefaultTimeout, test } from "bun:test";
import { load, openTab, until as pageUntil } from "../../../scripts/chrome.ts";
import { chrome, hasChrome, useBrowser, vite } from "./browser-kit.ts";

setDefaultTimeout(240_000); // slow: a jam room in software GL on CI's runners, loaded three times
useBrowser();

test.skipIf(!hasChrome)("You: open it, change the music, reload, still set", async () => {
  const tab = await openTab(chrome.cdp, { w: 1280, h: 720 });
  try {
    const url = `${vite.url}jam.html?room=you-menu&studio=desert-gathering&quality=low`;
    const page = <T>(expr: string) => tab.eval<T>(`(async () => (${expr}))()`);
    const ready = () => pageUntil(tab, "!!window.qjam && !!document.getElementById('qs-you')", "the room and its You chip", 60_000);
    await load(chrome.cdp, tab, url, 0);
    await ready();

    // a font picked before the You menu, under its old key: still worn, and the old key gone
    await page(`(localStorage.removeItem("qollab-studio:you"), localStorage.setItem("qollab-studio:font", "Oswald"), 1)`);
    await load(chrome.cdp, tab, url, 0);
    await ready();
    expect(await page<string>("qjam.you().font")).toBe("Oswald");
    expect(await page<string | null>(`localStorage.getItem("qollab-studio:font")`)).toBeNull();

    // the chip opens on Sound, with the room's levels in it
    await page(`(document.getElementById("qs-you").click(), 1)`);
    expect(await page<{ open: boolean; section: string }>("qjam.you()")).toMatchObject({ open: true, section: "sound" });
    expect(await page<string>(`document.querySelector("#qs-you-panel h3").textContent`)).toBe("Sound");
    expect(await page<boolean>(`!!document.querySelector("#qs-you-panel #level-music")?.getClientRects().length`)).toBe(true);
    await page(`(() => { const el = document.getElementById("level-music"); el.value = "0.3"; el.dispatchEvent(new Event("input", { bubbles: true })); return 1; })()`);
    expect(await page<number>("qjam.you().music")).toBe(0.3);

    // reload: still set, in the slider and in what you hear
    await load(chrome.cdp, tab, url, 0);
    await ready();
    await page(`(document.getElementById("qs-you").click(), 1)`);
    expect(await page<string>(`document.getElementById("level-music").value`)).toBe("0.3");
    expect(await page<number>("qjam.you().music")).toBe(0.3);

    // a long name as your show name: cut to 8, and the chip shows it
    await page(`(document.getElementById("qs-you-character").click(), 1)`);
    await page(`(() => { const i = document.querySelector("#qs-you-panel input.show"); i.value = "Bartholomew"; i.dispatchEvent(new Event("input", { bubbles: true })); return 1; })()`);
    expect(await page<string>(`document.querySelector("#qs-you .nm").textContent`)).toBe("Bartholo");

    // (a script click is no pointer: the pointerdown says someone is here, so the room is not idle)
    // Look > Battery: Saver caps the room at 60 a second and 1.25 pixels a point; Full power takes the caps off
    await page(`(document.getElementById("qs-you-look").click(), document.querySelector('#qs-you-panel [data-power="saver"]').click(), document.body.dispatchEvent(new PointerEvent("pointerdown")), 1)`);
    expect(await page<{ power: string; cap: number; scale: number }>("qjam.power()")).toMatchObject({ power: "saver", cap: 60, scale: 1.25 });
    await page(`(document.querySelector('#qs-you-panel [data-power="full"]').click(), 1)`);
    expect(await page<{ power: string; cap: number; scale: number }>("qjam.power()")).toMatchObject({ power: "full", cap: 0, scale: 0 });
  } finally { await tab.close(); }
});

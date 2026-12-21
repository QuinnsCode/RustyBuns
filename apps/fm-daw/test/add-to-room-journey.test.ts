// Add anything to a room (#7529, src/studio/addables.ts), in headless Chrome at a phone's, a tablet's and a laptop's
// size: the logo menu's Add opens the shop, a drum machine goes in off its shelf and stands in the room, the decks go in
// as their app's screen and come out again by their slot, a QDAW screen goes in, and a click on it opens QDAW's full page.
import { expect, setDefaultTimeout, test } from "bun:test";
import { load, openTab, until } from "../../../scripts/chrome.ts";
import { chrome, hasChrome, noDraws, useBrowser, vite } from "./browser-kit.ts";

setDefaultTimeout(240_000); // slow: the jam room is a 3D scene, drawn in software on CI's runners, three times
useBrowser();

// a return visit: the key strip and the first-time card have had theirs (help.ts)
const BEEN = `localStorage.setItem("qs-keystrip-seen", "1"); localStorage.setItem("qs-help-seen", "1")`;
type Added = { key: string; id: string; form: string; at: [number, number] };

for (const [name, w, h] of [["phone", 390, 844], ["tablet", 820, 1180], ["laptop", 1280, 800]] as const) {
  test.skipIf(!hasChrome)(`at a ${name}'s size: Add a drum machine, the decks' screen in and out, a QDAW screen, and it opens QDAW`, async () => {
    const tab = await openTab(chrome.cdp, { w, h });
    const page = <T>(js: string) => tab.eval(js) as Promise<T>;
    await noDraws(tab); // nothing here reads pixels
    await tab.call("Page.addScriptToEvaluateOnNewDocument", { source: BEEN });
    try {
      await load(chrome.cdp, tab, `${vite.url}jam.html?start=keys`, 0);
      // ?start=keys makes a room of your own and replaces the page with its link (main.ts): press Enter on that page, not the one going away
      await until(tab, `new URLSearchParams(location.search).has("room") && !!window.qjam && !!document.getElementById("play")`, "the room's own page", 60_000);
      await page(`document.getElementById("play").click()`);
      await until(tab, `qjam.state().you.seat === "keys"`, "sat at the keys", 60_000);
      await page(`qjam.stand()`);
      await until(tab, `qjam.state().you.seat === null`, "on your feet");

      // the logo menu's Add opens the catalog
      await page(`document.querySelector(".qs-logo-menu").click()`);
      await until(tab, `qjam.screen().menu`, "the menu open");
      await page(`document.querySelector('.qs-tile[data-tile="add"]').click()`);
      await until(tab, `qjam.added().panel && !qjam.screen().menu`, "the Add panel");
      expect(await page<boolean>(`document.getElementById("qs-add").getBoundingClientRect().right <= innerWidth`)).toBe(true);
      // the panel follows the look (#7616): paper in the light, graphite in the dark
      const panelIn = (theme: string) => page<string>(`(() => { document.documentElement.dataset.theme = "${theme}"; return getComputedStyle(document.getElementById("qs-add")).backgroundColor; })()`);
      expect(await panelIn("light")).toBe("rgb(251, 250, 248)");
      expect(await panelIn("dark")).toBe("rgb(25, 28, 31)");

      // the + on a drum machine's card: it stands in the room
      await page(`document.querySelector('[data-add="drum-machine"] .qs-shop-plus').click()`);
      await until(tab, `qjam.added().added.some((a) => a.id === "drum-machine" && a.form === "3d") && qjam.added().drawn === 1`, "the drum machine in the room");

      // the decks, picked, as their app's screen, with the button in view; then out again by their slot
      await page(`document.querySelector('[data-add="decks"] .qs-shop-face').click()`);
      await page(`document.querySelector('.qs-shop-form[data-form="app"]').click()`);
      expect(await page<boolean>(`(() => { const b = document.querySelector(".qs-shop-buy"), r = b.getBoundingClientRect(); return b.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)); })()`), "the Add button in view").toBe(true);
      await page(`document.querySelector(".qs-shop-buy").click()`);
      await until(tab, `qjam.added().added.some((a) => a.id === "decks" && a.form === "app") && qjam.added().drawn === 2`, "the decks' screen in the room");
      await page(`document.querySelector('.qs-shop-slot[data-key^="decks"]').click()`);
      await page(`document.querySelector(".qs-shop-out").click()`);
      await until(tab, `!qjam.added().added.some((a) => a.id === "decks") && qjam.added().drawn === 1`, "the decks' screen out again");

      // QDAW as a screen
      await page(`document.querySelector('[data-add="qdaw-screen"] .qs-shop-plus').click()`);
      await until(tab, `qjam.added().drawn === 2`, "the QDAW screen in the room");
      const scr = (await page<{ added: Added[] }>(`qjam.added()`)).added.find((a) => a.id === "qdaw-screen");
      expect(scr?.form).toBe("app");
      await page(`document.querySelector("#qs-add .qs-add-close").click()`);
      await until(tab, `!qjam.added().panel`, "the panel shut");

      // face the screen and click it: QDAW's full page opens
      const me = await page<{ x: number; z: number }>(`qjam.state().you`);
      await page(`qjam.look(${Math.atan2(-(scr!.at[0] - me.x), -(scr!.at[1] - me.z))}, 0)`);
      await until(tab, `!!qjam.addedOnScreen(${JSON.stringify(scr!.key)})`, "the screen in view");
      const [x, y] = await page<[number, number]>(`qjam.addedOnScreen(${JSON.stringify(scr!.key)})`);
      expect(await page<string>(`document.elementFromPoint(${x}, ${y})?.tagName ?? ""`), "nothing over the screen").toBe("CANVAS");
      for (const type of ["mousePressed", "mouseReleased"]) await tab.call("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: 1 });
      await until(tab, `location.pathname === "/desk"`, "QDAW open", 60_000);
    } finally { await tab.close(); }
  });
}

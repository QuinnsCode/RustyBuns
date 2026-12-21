// The studio builder (/rooms.html) is its view, full window: Add piece opens a shop of pieces whose picked one goes in hand, and the
// panels (Event, Sound, Size, Room) open full page with a tab each and a sub-tab per section, at a laptop and a phone.
import { expect, setDefaultTimeout, test } from "bun:test";
import { load, openTab, until as pageUntil } from "../../../scripts/chrome.ts";
import { chrome, hasChrome, useBrowser, vite } from "./browser-kit.ts";

setDefaultTimeout(120_000); // slow: vite serves the builder and its 3D cold
useBrowser();

for (const size of [{ w: 1440, h: 900 }, { w: 390, h: 844 }]) {
  test.skipIf(!hasChrome)(`the view fills the window, Add piece and the panels open over it (${size.w}×${size.h})`, async () => {
    const tab = await openTab(chrome.cdp, size);
    try {
      // the tabs share one browser's storage: start each size with no party made
      await load(chrome.cdp, tab, `${vite.url}rooms.html`, 0);
      await tab.eval("localStorage.clear()");
      await load(chrome.cdp, tab, `${vite.url}rooms.html`, 0);
      await pageUntil(tab, "!!window.qrooms", "!!window.qrooms", 30_000, 50);
      // every press redraws the page before it returns, so each look follows its press at once
      const seen = await tab.eval<Record<string, unknown>>(`(() => {
        const $ = (s) => document.querySelector(s);
        const v = $("#view").getBoundingClientRect(), bar = $("#stage").getBoundingClientRect().top;
        const fills = Math.round(v.width) === innerWidth && Math.round(v.bottom) === innerHeight && v.top === bar;
        $("#open-build").click();
        const menuOpen = $("#build-menu").open;
        const shelves = [...document.querySelectorAll("#build-menu h4")].map((h) => h.textContent);
        $('#build-menu [data-piece="decor-lamp"] .qs-shop-face').click();
        const picked = $("#build-menu h3").textContent;
        $("#build-menu .qs-shop-buy").click();
        const held = $("[data-drop-tool]")?.textContent ?? "", menuShut = !$("#build-menu").open;
        $("[data-drop-tool]").click();
        const putDown = !$("[data-drop-tool]");
        $('[data-panel="party"]').click();
        const sheet = $("#side").getBoundingClientRect();
        $("#party-name").value = "Saturday"; $("#party-make").click();
        const subs = [...document.querySelectorAll("#side-subs button")].map((b) => b.textContent);
        $('#side-subs [data-sub="Versions"]').click();
        const shows = [...document.querySelectorAll("#party > section")].filter((s) => !s.hidden).map((s) => s.dataset.name);
        $("#side-shut").click();
        return { fills, menuOpen, shelves, picked, held, menuShut, putDown, big: sheet.width >= innerWidth * 0.7 && sheet.height >= innerHeight * 0.9, subs, shows, shut: !$("#side").open };
      })()`);
      expect(seen).toEqual({ fills: true, menuOpen: true, shelves: ["Build", "Instruments", "Furniture", "Speakers", "Materials"], picked: "Lamp", held: "Lamp", menuShut: true, putDown: true, big: true,
        subs: ["Party", "Scenes", "Who comes in", "Venue", "Versions"], shows: ["Versions"], shut: true });
    } finally { await tab.close(); }
  });
}

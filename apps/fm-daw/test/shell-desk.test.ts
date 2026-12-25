// QDAW (the desk, /desk) has the full command of the screen, in headless Chrome: its bar is one 52px row with the logo
// menu, the transport, the level, All off and your badge; the desk starts right under it; search, the other
// apps and Master are in the logo's panel. A phone's transport is a row under the bar.
import { expect, setDefaultTimeout, test } from "bun:test";
import { load, openTab } from "../../../scripts/chrome.ts";
import { chrome, hasChrome, useBrowser, vite, waitFor, SHELL_BOXES } from "./browser-kit.ts";
import { DOOR } from "../src/paths.ts";

setDefaultTimeout(180_000); // slow: vite serves both pages cold
useBrowser();

const LOGIN = JSON.stringify({ name: "Ada", email: "ada@b.test", token: "x" });
const SIGN_IN = `localStorage.setItem("qollab-studio.eqosys", "http://127.0.0.1:9"); localStorage.setItem("qollab-studio.login", ${JSON.stringify(LOGIN)})`;
const SIGNED_IN = "!!document.querySelector('.qs-account .eq-who')";

test.skipIf(!hasChrome)("the desk's bar is one slim row with the transport in it, and the rest is in the logo menu", async () => {
  const tab = await openTab(chrome.cdp, { w: 1280, h: 800 }, false);
  try {
    await load(chrome.cdp, tab, `${vite.url}${DOOR.slice(1)}`, 0);
    await tab.eval(SIGN_IN);
    await load(chrome.cdp, tab, `${vite.url}${DOOR.slice(1)}`, 0);
    await waitFor(tab, "the Green Room", `!!window.qgreen && !!document.querySelector('.qs-shell #qs-you') && ${SIGNED_IN}`, 60_000);

    await tab.eval(SIGN_IN); // the sign-in moves into IndexedDB in the background: hand it to the next page again
    await load(chrome.cdp, tab, `${vite.url}desk`, 0);
    await waitFor(tab, "the desk", `!!window.fmdaw && !!document.querySelector('.qs-shell #qs-you') && !!document.querySelector('.transport') && ${SIGNED_IN}`, 60_000);
    const desk = await tab.eval<number[][]>(SHELL_BOXES);
    // the You chip names you here too, not "You": the room pill made it before the shell that holds the sign-in (#7606)
    expect(await tab.eval<string>(`document.querySelector("#qs-you .nm").textContent`)).toBe("Ada");
    expect(desk[2]![3]).toBe(52);

    // the transport is in the bar and ends before All off; the tracks, editor and rail start at the bar's foot
    const at = await tab.eval<{ inBar: boolean; clear: number; tops: number[] }>(`(() => {
      const t = document.querySelector(".transport"), box = (q) => document.querySelector(q).getBoundingClientRect();
      return { inBar: !!t.closest(".qs-shell"), clear: box(".qs-right").left - t.lastElementChild.getBoundingClientRect().right, tops: [".tracks", ".center", ".rail"].map((q) => Math.round(box(q).top)) };
    })()`);
    expect(at.inBar).toBe(true);
    expect(at.clear).toBeGreaterThanOrEqual(0);
    expect(at.tops).toEqual([52, 52, 52]);

    // All off is one press away; Master, search and the apps tab are out of sight until the logo's menu opens
    const seen = () => tab.eval<boolean[]>(`[".panic", "[aria-controls=qs-pm-apps]", ".qs-pm-find", "input[aria-label=Master]"].map((q) => !!document.querySelector(q)?.getClientRects().length)`);
    expect(await seen()).toEqual([true, false, false, false]);
    await tab.eval(`document.querySelector(".qs-logo-menu").click()`);
    expect(await seen()).toEqual([true, true, true, true]);
    await tab.eval(`document.querySelector(".qs-logo-menu").click()`);

    // the menu's last line names the build; the desktop's asks the live site as it opens, and again if it was offline
    expect(await tab.eval<string>(`document.querySelector(".qs-pm-build").textContent`)).toMatch(/^Web \d+\.\d+\.\d+ \([0-9a-f]{7}/);
    await tab.eval(`(async () => {
      const { buildLine } = await import("/src/build.ts");
      const live = { version: "0.2.0", commit: "bbbbbbbbbbbb", at: 200, on: "web" }, b = window.desktopLine = { said: [] };
      // the first ask finds the site offline; \`said\` is the line as each ask went out
      b.line = buildLine((f) => { b.toggle = f; }, { version: "0.1.0", commit: "aaaaaaaaaaaa", at: 100, on: "desktop" }, async () => b.said.push(b.line.textContent) === 1 ? null : live);
    })()`);
    await waitFor(tab, "the menu opened again after an offline ask asks again", `(desktopLine.toggle(true), desktopLine.said.length === 2)`, 10_000);
    await waitFor(tab, "the desktop's line links to the downloads", `!!desktopLine.line.querySelector("a")`, 10_000);
    // answered, so opening the menu once more asks nothing (an ask goes out as it opens)
    expect(await tab.eval<unknown[]>(`(desktopLine.toggle(true), [desktopLine.said, desktopLine.line.textContent, desktopLine.line.querySelector("a").getAttribute("href")])`)).toEqual([
      ["Desktop 0.1.0 (aaaaaaa)", "Desktop 0.1.0 (aaaaaaa)"], "Desktop 0.1.0 (aaaaaaa) · The web is newer", "https://github.com/QuinnsCode/RustyBuns/releases?q=fm-daw-v&expanded=true"]);

    // You opens the desk's set-up pop-ups
    await tab.eval(`document.querySelector(".qs-shell #qs-you").click(); [...document.querySelectorAll("#qs-you-panel .act")].find((e) => e.firstChild.textContent === "Keys and MIDI").click()`);
    await waitFor(tab, "the Keys pop-up", `!!document.querySelector(".pop-keys")`, 10_000);
  } finally { await tab.close(); }
});

test.skipIf(!hasChrome)("at a phone's width All off is clear of the You chip, and Master's row stays inside the menu", async () => {
  const tab = await openTab(chrome.cdp, { w: 390, h: 844 }, false);
  try {
    await load(chrome.cdp, tab, `${vite.url}desk`, 0);
    await waitFor(tab, "the desk", `!!window.fmdaw && !!document.querySelector('.qs-shell #qs-you') && !!document.querySelector('.desk-live .panic')`, 60_000);
    await tab.eval(`document.querySelector(".qs-logo-menu").click()`);
    const room = await tab.eval<{ chip: number; menu: number }>(`(() => {
      const box = (q) => document.querySelector(q).getBoundingClientRect();
      const row = [...document.querySelectorAll(".desk-sound, .desk-sound *")].map((e) => e.getBoundingClientRect().right);
      return { chip: box("#qs-you").left - box(".desk-live .panic").right, menu: box(".qs-panel").right - Math.max(...row) };
    })()`);
    expect(room.chip).toBeGreaterThanOrEqual(0);
    expect(room.menu).toBeGreaterThanOrEqual(8);
  } finally { await tab.close(); }
});

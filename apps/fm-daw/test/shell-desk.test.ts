// QDAW (the desk, /desk) wears the app shell (src/shell.ts) in headless Chrome: signed in, from the Green Room to the
// desk, the logo, settings and the account keep the same box within 1px, the bar is 64px, the desk's tracks, editor
// and rail start under it, and its transport never runs under the search (in the bar while it fits, else under it).
import { expect, setDefaultTimeout, test } from "bun:test";
import { load, openTab } from "../../../scripts/chrome.ts";
import { chrome, hasChrome, useBrowser, vite, waitFor } from "./browser-kit.ts";
import { DOOR } from "../src/paths.ts";

setDefaultTimeout(180_000); // slow: vite serves both pages cold
useBrowser();

const LOGIN = JSON.stringify({ name: "Ada", email: "ada@b.test", token: "x" });
const SIGN_IN = `localStorage.setItem("qollab-studio.eqosys", "http://127.0.0.1:9"); localStorage.setItem("qollab-studio.login", ${JSON.stringify(LOGIN)})`;
// The account chip is as wide as its name in the heading font: wait for that font, or a fallback draws it 4 px wider (#7502).
const BOXES = `(async () => { const who = document.querySelector(".qs-account .eq-who"); if (who) await document.fonts.load(getComputedStyle(who).font); await document.fonts.ready; return [".qs-logo", ".qs-settings", ".qs-account", ".qs-shell"].map((q) => { const r = document.querySelector(q).getBoundingClientRect(); return [r.left, r.top, r.width, r.height].map(Math.round); }); })()`;
const SIGNED_IN = "!!document.querySelector('.qs-account .eq-who')";

test.skipIf(!hasChrome)("Green Room to the desk: the logo, settings and account stay in the same place", async () => {
  const tab = await openTab(chrome.cdp, { w: 1280, h: 800 }, false);
  try {
    await load(chrome.cdp, tab, `${vite.url}${DOOR.slice(1)}`, 0);
    await tab.eval(SIGN_IN);
    await load(chrome.cdp, tab, `${vite.url}${DOOR.slice(1)}`, 0);
    await waitFor(tab, "the Green Room", `!!window.qgreen && !!document.querySelector('.qs-settings .qs-cog') && ${SIGNED_IN}`, 60_000);
    const green = await tab.eval<number[][]>(BOXES);

    await tab.eval(SIGN_IN); // the sign-in moves into IndexedDB in the background: hand it to the next page again
    await load(chrome.cdp, tab, `${vite.url}desk`, 0);
    await waitFor(tab, "the desk", `!!window.fmdaw && !!document.querySelector('.qs-settings .qs-cog') && !!document.querySelector('.transport') && ${SIGNED_IN}`, 60_000);
    const desk = await tab.eval<number[][]>(BOXES);
    const off = green.map((b, i) => Math.max(...b.map((v, j) => Math.abs(v - desk[i]![j]!))));
    expect(Math.max(...off), JSON.stringify({ green, desk })).toBeLessThanOrEqual(1);
    expect(desk[3]![3]).toBe(64);

    // in the bar, the transport's last part ends before the search; under it, the tracks, editor and rail start
    // under its row, and either way at the bar's bottom or lower
    const at = await tab.eval<{ inBar: boolean; clear: number; tops: number[]; row: number }>(`(() => {
      const t = document.querySelector(".transport"), top = (q) => Math.round(document.querySelector(q).getBoundingClientRect().top);
      return { inBar: !!t.closest(".qs-shell"), clear: document.querySelector(".qs-search").getBoundingClientRect().left - t.lastElementChild.getBoundingClientRect().right,
        tops: [".tracks", ".center", ".rail"].map(top), row: document.querySelector(".phone-bar") ? Math.round(document.querySelector(".phone-bar").getBoundingClientRect().bottom) : 64 };
    })()`);
    if (at.inBar) expect(at.clear).toBeGreaterThanOrEqual(0);
    expect(at.tops).toEqual([at.row, at.row, at.row]);

    // settings opens the desk's set-up pop-ups
    await tab.eval(`document.querySelector(".qs-cog").click(); [...document.querySelectorAll(".qs-menu > *")].find((e) => e.textContent === "Keys and MIDI").click()`);
    await waitFor(tab, "the Keys pop-up", `!!document.querySelector(".pop-keys")`, 10_000);
  } finally { await tab.close(); }
});

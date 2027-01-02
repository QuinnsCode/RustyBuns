// The app shell (src/shell.ts) in headless Chrome: signed in, from the Green Room into the gear room (/studio.html,
// where its Lessons go), the logo and the You chip keep the same box, within 1px, and both pages start
// their content under the same 64px bar.
import { expect, setDefaultTimeout, test } from "bun:test";
import { load, openTab } from "../../../scripts/chrome.ts";
import { chrome, hasChrome, noDraws, useBrowser, vite, waitFor, NAMES_SHIPPED, SHELL_BOXES } from "./browser-kit.ts";
import { DOOR } from "../src/paths.ts";

setDefaultTimeout(180_000); // slow: vite serves both pages cold
useBrowser();

const LOGIN = JSON.stringify({ name: "Ada", email: "ada@b.test", token: "x" });
const SIGN_IN = `localStorage.setItem("qollab-studio.eqosys", "http://127.0.0.1:9"); localStorage.setItem("qollab-studio.login", ${JSON.stringify(LOGIN)})`;
const SIGNED_IN = "!!document.querySelector('.qs-account .eq-who')";

test.skipIf(!hasChrome)("Green Room to the gear room: the logo and the You chip stay in the same place, and the bar is the logo menu", async () => {
  const tab = await openTab(chrome.cdp, { w: 1280, h: 800 }, false);
  await noDraws(tab); // the gear room's boxes, not its pictures
  try {
    await load(chrome.cdp, tab, `${vite.url}${DOOR.slice(1)}`, 0);
    await tab.eval(SIGN_IN);
    await load(chrome.cdp, tab, `${vite.url}${DOOR.slice(1)}`, 0);
    await waitFor(tab, "the Green Room", `!!window.qgreen && !!document.querySelector('.qs-shell #qs-you') && ${SIGNED_IN}`, 60_000);
    const green = await tab.eval<number[][]>(SHELL_BOXES);
    // the names in the corner are in a font the app ships, so they are one width on any machine (#7606)
    expect(await tab.eval<boolean>(NAMES_SHIPPED)).toBe(true);
    // the column (its slider first) and the row of tabs both start 8px under the bar
    const tops = await tab.eval<number[]>(`[".gr-view", ".gr-tabs"].map((q) => Math.round(document.querySelector(q).getBoundingClientRect().top))`);
    expect(tops).toEqual([72, 72]);
    // the logo is the Q Builder chip, drawn (not a broken picture), and the tab's icon is its favicon
    await waitFor(tab, "the logo drawn", "document.querySelector('.qs-logo img')?.naturalWidth > 0", 30_000);
    const icon = await tab.eval<string>(`(async () => { const r = await fetch(document.querySelector("link[rel=icon]").href); return r.status + " " + r.headers.get("content-type"); })()`);
    expect(icon).toMatch(/^200 image\/svg\+xml/);

    await tab.eval(SIGN_IN); // the sign-in moves into IndexedDB in the background: hand it to the next page again
    await load(chrome.cdp, tab, `${vite.url}studio.html?lesson=guitar`, 0);
    await waitFor(tab, "the gear room", `!!window.qstudio && !!document.querySelector('.qs-settings .gc-cog') && ${SIGNED_IN}`, 60_000);
    const gear = await tab.eval<number[][]>(SHELL_BOXES);
    expect(await tab.eval<boolean>(NAMES_SHIPPED)).toBe(true);
    const off = green.map((b, i) => Math.max(...b.map((v, j) => Math.abs(v - gear[i]![j]!))));
    expect(Math.max(...off), JSON.stringify({ green, gear })).toBeLessThanOrEqual(1);
    expect(gear[2]![3]).toBe(64);
    // a 3D world keeps the screen: the apps (Home's plates), this room's row, search and Controls wait in the logo's panel, and the scope in Cmd+K
    const seen = () => tab.eval<boolean[]>(`["#qs-pm-apps [data-app=amps]", "[data-tile=add]", "[data-tile=mixer]", ".qs-pm-find", ".gc-cog", "#q-scope"].map((q) => !!document.querySelector(".qs-shell " + q)?.getClientRects().length)`);
    expect(await seen()).toEqual([false, false, false, false, false, false]);
    await tab.eval(`document.querySelector(".qs-logo-menu").click()`);
    expect(await seen()).toEqual([true, true, true, true, true, false]);
  } finally { await tab.close(); }
});

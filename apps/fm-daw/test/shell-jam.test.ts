// The app shell (src/shell.ts) on the studio's lobby (/jam.html) in headless Chrome: signed in, from the Green Room to
// the lobby, the logo keeps its box, within 1px, under the same 64px bar. The studio's logo is its menu (#7512): the
// room pill sits in the panel's name slot, the room mute in its sound slot, and the account in You. In the gear room
// the name slot's first control stands one 8px gap right of the logo, and the tools slot is the scope's 44px button
// alone: a hidden busy chip takes no room (#7295).
import { expect, setDefaultTimeout, test } from "bun:test";
import { load } from "../../../scripts/chrome.ts";
import { chrome, hasChrome, noDraws, openTab, useBrowser, vite, waitFor } from "./browser-kit.ts";
import { DOOR } from "../src/paths.ts";

setDefaultTimeout(180_000); // slow: vite serves both pages cold
useBrowser();

const LOGIN = JSON.stringify({ name: "Ada", email: "ada@b.test", token: "x" });
const SIGN_IN = `localStorage.setItem("qollab-studio.eqosys", "http://127.0.0.1:9"); localStorage.setItem("qollab-studio.login", ${JSON.stringify(LOGIN)})`;
const BOXES = `[".qs-logo", ".qs-shell"].map((q) => { const r = document.querySelector(q).getBoundingClientRect(); return [r.left, r.top, r.width, r.height].map(Math.round); })`;
// from the logo's right edge to the first control seen in the name slot, and the tools slot's width
const SLOTS = `(() => { const logo = document.querySelector(".qs-logo").getBoundingClientRect().right; const first = [...document.querySelectorAll(".qs-name *")].map((e) => e.getBoundingClientRect()).find((r) => r.width > 0); return [Math.round(first.left - logo), Math.round(document.querySelector(".qs-tools").getBoundingClientRect().width)]; })()`;
const SIGNED_IN = "!!document.querySelector('.qs-account .eq-who')";

test.skipIf(!hasChrome)("Green Room to the studio lobby: the logo stays in the same place, and the logo menu holds the rest", async () => {
  const tab = await openTab(chrome.cdp, { w: 1280, h: 800 }, false);
  await noDraws(tab);
  await load(chrome.cdp, tab, `${vite.url}${DOOR.slice(1)}`, 0);
  await tab.eval(SIGN_IN);
  await load(chrome.cdp, tab, `${vite.url}${DOOR.slice(1)}`, 0);
  await waitFor(tab, "the Green Room", `!!window.qgreen && !!document.querySelector('.qs-settings .qs-cog') && ${SIGNED_IN}`, 60_000);
  const green = await tab.eval<number[][]>(BOXES);

  await tab.eval(SIGN_IN);
  await load(chrome.cdp, tab, `${vite.url}jam.html`, 0);
  await waitFor(tab, "the lobby", `!!window.qjam && !!document.querySelector('.qs-panel .qs-settings .gc-cog') && !!document.querySelector('.qs-panel .qs-name #qs-way') && !!document.querySelector('#qs-you-panel .qs-account .eq-who')`, 60_000);
  const jam = await tab.eval<number[][]>(BOXES);
  const off = green.map((b, i) => Math.max(...b.map((v, j) => Math.abs(v - jam[i]![j]!))));
  expect(Math.max(...off), JSON.stringify({ green, jam })).toBeLessThanOrEqual(1);
  expect(jam[1]![3]).toBe(64);
  // your name shows once: in the You chip, the account folded into its panel
  expect(await tab.eval<boolean>(`!document.querySelector('.qs-shell .qs-account') && !!document.querySelector('.qs-shell #qs-you')`)).toBe(true);
  // the room mute in the menu's sound slot mutes the room for you, as N does
  await tab.eval(`document.querySelector('.qs-logo-menu').click()`);
  await tab.eval(`document.querySelector('.qs-sound button').click()`);
  expect(await tab.eval<string | null>(`document.querySelector('.qs-sound button').getAttribute('aria-pressed')`)).toBe("true");

  // the gear room docks the scope in the tools slot
  await load(chrome.cdp, tab, `${vite.url}studio.html`, 0);
  await waitFor(tab, "the gear room", `!!document.querySelector('.qs-tools #q-scope') && !!document.querySelector('.qs-name #qs-way')`, 60_000);
  expect(await tab.eval<number[]>(SLOTS), "logo to name, tools width").toEqual([8, 44]);
});

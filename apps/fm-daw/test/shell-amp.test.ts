// The app shell (src/shell.ts) on Q Amp (/amp.html) in headless Chrome: signed in, from the Green Room to Q Amp, the
// logo, settings and the account keep the same box, within 1px, under the same 64px bar; the room pill sits in the name
// slot, the scope in tools, and the mute in sound silences the speakers.
import { expect, setDefaultTimeout, test } from "bun:test";
import { load } from "../../../scripts/chrome.ts";
import { chrome, hasChrome, noDraws, openTab, useBrowser, vite, waitFor } from "./browser-kit.ts";
import { DOOR } from "../src/paths.ts";

setDefaultTimeout(180_000); // slow: vite serves both pages cold
useBrowser();

const LOGIN = JSON.stringify({ name: "Ada", email: "ada@b.test", token: "x" });
const SIGN_IN = `localStorage.setItem("qollab-studio.eqosys", "http://127.0.0.1:9"); localStorage.setItem("qollab-studio.login", ${JSON.stringify(LOGIN)})`;
// The account chip is as wide as its name in the heading font: wait for that font, or a fallback draws it 4 px wider (#7502).
const BOXES = `(async () => { const who = document.querySelector(".qs-account .eq-who"); if (who) await document.fonts.load(getComputedStyle(who).font); await document.fonts.ready; return [".qs-logo", ".qs-settings", ".qs-account", ".qs-shell"].map((q) => { const r = document.querySelector(q).getBoundingClientRect(); return [r.left, r.top, r.width, r.height].map(Math.round); }); })()`;
const SIGNED_IN = "!!document.querySelector('.qs-account .eq-who')";

test.skipIf(!hasChrome)("Green Room to Q Amp: the logo, settings and account stay in the same place", async () => {
  const tab = await openTab(chrome.cdp, { w: 1280, h: 800 }, false);
  await noDraws(tab);
  await load(chrome.cdp, tab, `${vite.url}${DOOR.slice(1)}`, 0);
  await tab.eval(SIGN_IN);
  await load(chrome.cdp, tab, `${vite.url}${DOOR.slice(1)}`, 0);
  await waitFor(tab, "the Green Room", `!!window.qgreen && !!document.querySelector('.qs-settings .qs-cog') && ${SIGNED_IN}`, 60_000);
  const green = await tab.eval<number[][]>(BOXES);

  await tab.eval(SIGN_IN);
  await load(chrome.cdp, tab, `${vite.url}amp.html`, 0);
  await waitFor(tab, "Q Amp", `!!window.qamp && !!document.querySelector('.qs-settings .qs-cog') && !!document.querySelector('.qs-name #qs-way') && !!document.querySelector('.qs-tools #q-scope') && ${SIGNED_IN}`, 60_000);
  const amp = await tab.eval<number[][]>(BOXES);
  const off = green.map((b, i) => Math.max(...b.map((v, j) => Math.abs(v - amp[i]![j]!))));
  expect(Math.max(...off), JSON.stringify({ green, amp })).toBeLessThanOrEqual(1);
  expect(amp[3]![3]).toBe(64);
  // the amp's own bar starts under the shared one
  expect(await tab.eval<number>(`Math.round(document.querySelector('header.bar').getBoundingClientRect().top)`)).toBeGreaterThanOrEqual(64);
  // the mute in the sound slot
  await tab.eval(`document.querySelector('.qs-sound button').click()`);
  expect(await tab.eval<string | null>(`document.querySelector('.qs-sound button').getAttribute('aria-pressed')`)).toBe("true");
});

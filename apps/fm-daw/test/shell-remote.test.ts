// The app shell (src/shell.ts) on the remote (/remote.html) at phone size, in headless Chrome: signed in, the remote and
// the Green Room give the logo, settings and the account the same box, within 1px, under the same 64px bar; the room
// pill and the line's dot sit in the name slot, the page starts under the bar, and settings' "Follow my seat" lets go of
// a track picked by hand.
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

test.skipIf(!hasChrome)("the remote on a phone: the logo, settings and account stand where the Green Room's do", async () => {
  const tab = await openTab(chrome.cdp, { w: 390, h: 844 }, true);
  await noDraws(tab);
  await load(chrome.cdp, tab, `${vite.url}remote.html`, 0);
  await tab.eval(SIGN_IN);
  await load(chrome.cdp, tab, `${vite.url}remote.html`, 0);
  await waitFor(tab, "the remote", `!!window.qremote && !!document.querySelector('.qs-settings .qs-cog') && !!document.querySelector('.qs-name #qs-way') && !!document.querySelector('.qs-name #net') && ${SIGNED_IN}`, 90_000);
  const remote = await tab.eval<number[][]>(BOXES);
  expect(remote[3]![3]).toBe(64);
  // the remote's own controls start under the shared bar
  expect(await tab.eval<number>(`Math.round(document.getElementById('top').getBoundingClientRect().top)`)).toBeGreaterThanOrEqual(64);
  // a track picked by hand comes up on the card; settings' "Follow my seat" lets it go
  await tab.eval(`qremote.pick(0)`);
  expect(await tab.eval<number | null>(`qremote.state().mine`)).toBe(0);
  await tab.eval(`document.querySelector('.qs-settings .qs-cog').click()`);
  await tab.eval(`[...document.querySelectorAll('.qs-settings .qs-menu button')].find((b) => b.textContent === 'Follow my seat').click()`);
  expect(await tab.eval<number | null>(`qremote.state().mine`)).toBe(null);

  await tab.eval(SIGN_IN);
  await load(chrome.cdp, tab, `${vite.url}${DOOR.slice(1)}`, 0);
  await waitFor(tab, "the Green Room", `!!window.qgreen && !!document.querySelector('.qs-settings .qs-cog') && ${SIGNED_IN}`, 60_000);
  const green = await tab.eval<number[][]>(BOXES);
  const off = green.map((b, i) => Math.max(...b.map((v, j) => Math.abs(v - remote[i]![j]!))));
  expect(Math.max(...off), JSON.stringify({ green, remote })).toBeLessThanOrEqual(1);
});

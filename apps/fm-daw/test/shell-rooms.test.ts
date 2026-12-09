// The app shell (src/shell.ts) on the studio builder (/rooms.html) in headless Chrome: signed in, from the Green Room to
// the builder, the logo, settings and the account keep the same box, within 1px, under the same 64px bar; the room you
// start from sits in the name slot, the scope in tools, the page starts under the bar, and the mute in sound goes down.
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
// what the account chip holds, so a width mismatch says why
const CHIP = `[...document.querySelectorAll(".qs-account > *")].map((e) => e.className + ":" + e.textContent + ":" + Math.round(e.getBoundingClientRect().width)).join("|") + " fonts:" + document.fonts.status + " kept login:" + !!localStorage.getItem("qollab-studio.login")`;
// signed in for real (a chip that just signed out still holds a fading copy of the name), in the page's own fonts
const SIGNED_IN = "!!document.querySelector('.qs-account.in > .eq-who[data-part]') && document.fonts.status === 'loaded'";

test.skipIf(!hasChrome)("Green Room to the studio builder: the logo, settings and account stay in the same place", async () => {
  const tab = await openTab(chrome.cdp, { w: 1280, h: 800 }, false);
  await noDraws(tab);
  await load(chrome.cdp, tab, `${vite.url}${DOOR.slice(1)}`, 0);
  await tab.eval(SIGN_IN);
  await load(chrome.cdp, tab, `${vite.url}${DOOR.slice(1)}`, 0);
  await waitFor(tab, "the Green Room", `!!window.qgreen && !!document.querySelector('.qs-settings .qs-cog') && ${SIGNED_IN}`, 60_000);
  const green = await tab.eval<number[][]>(BOXES), greenChip = await tab.eval<string>(CHIP);

  // the Green Room has moved the handed login into its vault (it leaves localStorage only then, #7443): handing one over
  // again before that, the Green Room would take the new copy out as it went, and the builder would open signed out
  await waitFor(tab, "the Green Room keeping the login", `!localStorage.getItem("qollab-studio.login")`, 30_000);
  await tab.eval(SIGN_IN);
  await load(chrome.cdp, tab, `${vite.url}rooms.html`, 0);
  await waitFor(tab, "the studio builder", `!!window.qrooms && !!document.querySelector('.qs-settings .qs-cog') && !!document.querySelector('.qs-name #preset') && !!document.querySelector('.qs-tools #q-scope') && ${SIGNED_IN} && !localStorage.getItem("qollab-studio.login")`, 60_000);
  const rooms = await tab.eval<number[][]>(BOXES), roomsChip = await tab.eval<string>(CHIP);
  const off = green.map((b, i) => Math.max(...b.map((v, j) => Math.abs(v - rooms[i]![j]!))));
  expect(Math.max(...off), JSON.stringify({ green, rooms, greenChip, roomsChip })).toBeLessThanOrEqual(1);
  expect(rooms[3]![3]).toBe(64);
  // the page's own row and the side rail start under the shared bar, the old corner door is gone
  expect(await tab.eval<number>(`Math.round(Math.min(document.querySelector('.top').getBoundingClientRect().top, document.querySelector('#side').getBoundingClientRect().top))`)).toBeGreaterThanOrEqual(64);
  expect(await tab.eval<boolean>(`!document.getElementById('qs-back')`)).toBe(true);
  // the mute in the sound slot
  await tab.eval(`document.querySelector('.qs-sound button').click()`);
  expect(await tab.eval<string | null>(`document.querySelector('.qs-sound button').getAttribute('aria-pressed')`)).toBe("true");
});

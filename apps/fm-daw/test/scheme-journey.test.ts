// A colour scheme is kept: in QDAW (headless Chrome over CDP, scripts/chrome.ts) open the Session pop-up, pick Slate,
// and the tracks turn to shades of slate; reload, and Slate is still picked and still on the tracks.
import { expect, setDefaultTimeout, test } from "bun:test";
import { load } from "../../../scripts/chrome.ts";
import { chrome, hasChrome, openTab, useBrowser, vite, waitFor } from "./browser-kit.ts";

setDefaultTimeout(30_000);
useBrowser();

test.skipIf(!hasChrome)("pick a colour scheme in QDAW, reload, and it's kept", async () => {
  const tab = await openTab(chrome.cdp, { w: 1280, h: 720 });
  await load(chrome.cdp, tab, `${vite.url}desk`, 0);
  const page = <T>(expr: string) => tab.eval<T>(`(async () => (${expr}))()`);
  const until = (what: string, expr: string) => waitFor(tab, what, expr, 20_000);
  const firstTrack = `getComputedStyle(document.querySelector(".track")).getPropertyValue("--track").trim()`;
  const openSession = async () => {
    await until("the rail", `!!document.querySelector('.rail [data-pop="session"]')`);
    await page(`document.querySelector('.rail [data-pop="session"]').click()`);
    await until("the scheme picker", `!!document.querySelector(".pop .qs-preset")`);
  };

  await openSession();
  expect(await page<string>(`document.querySelector('.qs-preset[aria-pressed="true"]').dataset.preset`)).toBe("starberry");
  expect(await page<string>(firstTrack)).toBe("#ffb000");

  await page(`document.querySelector('.qs-preset[data-preset="slate"]').click()`);
  await until("the tracks in slate", `${firstTrack} === "#4e6e8e"`);

  await load(chrome.cdp, tab, `${vite.url}desk`, 0);
  await openSession();
  expect(await page<string>(`document.querySelector('.qs-preset[aria-pressed="true"]').dataset.preset`)).toBe("slate");
  expect(await page<string>(firstTrack)).toBe("#4e6e8e");
  const main = `getComputedStyle(document.documentElement).getPropertyValue("--qs-main").trim()`;
  expect(await page<string>(main)).toBe("#4e6e8e");

  // the other Qollab Studio pages wear it too (#7370): the speakers, the decks, a listen link and the door's map
  for (const at of ["speakers.html", "decks.html", "listen.html", "door.html?map=1"]) {
    await load(chrome.cdp, tab, `${vite.url}${at}`, 0);
    await until(`slate on ${at}`, `${main} === "#4e6e8e"`);
  }
});

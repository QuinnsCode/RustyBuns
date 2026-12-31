// Every address people still have for Qollab Studio (#8293), opened in headless Chrome: each lands on the right page, under
// that page's one name, with its ?query and #hash. Signed out, home is the landing page at /; signed in, the Green Room at
// /green-room. A room's link, an invite code and Live Show's #party open what they always did.
import { expect, setDefaultTimeout, test } from "bun:test";
import { load } from "../../../scripts/chrome.ts";
import { PAGE, titleOf } from "../src/page-names.ts";
import { chrome, hasChrome, noDraws, openTab, useBrowser, vite, waitFor } from "./browser-kit.ts";

setDefaultTimeout(300_000); // slow: vite serves the pages cold
useBrowser();

const LOGIN = JSON.stringify({ name: "Ada", email: "ada@b.test", token: "x" });
const NOBODY = `(localStorage.setItem("qollab-studio.eqosys", "http://127.0.0.1:9"), 1)`;
const SIGN_IN = `(localStorage.setItem("qollab-studio.login", ${JSON.stringify(LOGIN)}), 1)`;
const HOME = ["/", "/door", "/door.html", "/paths", "/home", "/green-room"];

for (const who of ["signed out", "signed in"] as const) {
  test.skipIf(!hasChrome)(`${who}: every address home ever had lands on ${who === "signed in" ? "the Green Room" : "the landing page"}`, async () => {
    const tab = await openTab(chrome.cdp, { w: 1280, h: 800 }, false);
    await noDraws(tab);
    const open = (at: string) => load(chrome.cdp, tab, vite.url + at.slice(1), 0);
    await open("/door.html");
    await tab.eval(NOBODY);
    if (who === "signed in") await tab.eval(SIGN_IN);
    const page = who === "signed in" ? "green" : "landing", ready = who === "signed in" ? "!!window.qgreen" : "!!document.querySelector('.qs-shell') && !window.qgreen";
    for (const [i, at] of HOME.entries()) {
      await open(`${at}?path=mix&visit=${i}#event`);
      await waitFor(tab, at, `document.title === ${JSON.stringify(titleOf(page))} && ${ready}`, 60_000);
      expect(await tab.eval<string>("location.pathname + location.search"), at).toBe(`${PAGE[page].at}?path=mix&visit=${i}`);
      expect(await tab.eval<string>("location.hash"), at).toBe("#event");
      expect(await tab.eval<string>("document.querySelector('.qs-lm-words b').textContent"), at).toBe(page === "green" ? "Green Room" : "");
    }
  });
}

test.skipIf(!hasChrome)("a room's link, an invite code and Live Show open what they always did", async () => {
  const tab = await openTab(chrome.cdp, { w: 1280, h: 800 }, false);
  await noDraws(tab);
  const open = (at: string) => load(chrome.cdp, tab, vite.url + at.slice(1), 0);
  await open("/door.html");
  await tab.eval(NOBODY);
  await tab.eval(SIGN_IN);

  // an event's code is the landing page's to read, signed in or not, and it is still there to read
  await open("/door.html?code=ABC123#event");
  await waitFor(tab, "the landing page", `document.title === ${JSON.stringify(titleOf("landing"))}`, 60_000);
  expect(await tab.eval<string>("location.pathname + location.search")).toBe("/?code=ABC123");

  await open("/jam.html?room=blue-fox&studio=barn&name=Blue%20Fox");
  await waitFor(tab, "the room", "!!window.qjam", 90_000);
  expect(await tab.eval<string>("location.pathname + location.search")).toBe("/jam.html?room=blue-fox&studio=barn&name=Blue%20Fox");
  expect(await tab.eval<string>("document.title")).toBe("Blue Fox · Studio · Qollab Studio");

  await open("/jam.html");
  await waitFor(tab, "the lobby", "!!window.qjam", 90_000);
  expect(await tab.eval<string>("document.title")).toBe("Lobby · Qollab Studio");

  await open("/rooms.html#party");
  await waitFor(tab, "Live Show's panel", "!!window.qrooms && !!document.getElementById('event-open')", 90_000);
  expect(await tab.eval<string>("location.pathname")).toBe("/rooms.html");
});

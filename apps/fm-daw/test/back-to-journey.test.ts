// Coming back to the Green Room (#7532, part of #7527), the way a signed-in account meets it in headless Chrome: the
// first visit has no Back to card (the join asks instead), then a walk into a jam room puts that room on the account,
// and the next visit opens Home on "Back to <room>" with its picture, and under it what's new since you were last there.
// The account's /you is played by the page's own fetch, as in join-journey.test.ts.
import { expect, setDefaultTimeout, test } from "bun:test";
import { load, until as pageUntil } from "../../../scripts/chrome.ts";
import { chrome, hasChrome, noDraws, openTab, useBrowser, vite } from "./browser-kit.ts";
import { DOOR } from "../src/paths.ts";

setDefaultTimeout(240_000); // slow: the jam room's page loads whole (three.js, in software GL on CI's runners)
useBrowser();

// a token the page reads as fresh for a day, so both pages ask the account (see join-journey.test.ts)
const now = Math.floor(Date.now() / 1000);
const claims = { iss: "http://127.0.0.1:9", aud: "qollab-studio", sub: "ada", email: "ada@b.test", name: "Ada", source: "password", access: [], iat: now, exp: now + 86_400 };
const TOKEN = `e30.${Buffer.from(JSON.stringify(claims)).toString("base64url")}.x`;
const LOGIN = JSON.stringify({ name: "Ada", email: "ada@b.test", token: TOKEN });
const ACCOUNT = "test:you-account";
const FAKE = `(() => {
  const real = window.fetch.bind(window);
  window.fetch = (input, init) => {
    const url = String(input instanceof Request ? input.url : input);
    if (!new URL(url, location.href).pathname.startsWith("/you")) return real(input, init);
    if ((init?.method ?? "GET") === "PUT") localStorage.setItem(${JSON.stringify(ACCOUNT)}, String(init.body));
    return Promise.resolve(new Response(localStorage.getItem(${JSON.stringify(ACCOUNT)}) ?? "{}", { headers: { "content-type": "application/json" } }));
  };
})();`;

interface Back { name: string; href: string; picture: boolean; since: string[] }

test.skipIf(!hasChrome)("a returning account opens Home on Back to the last room it was in, and what's new since", async () => {
  const tab = await openTab(chrome.cdp, { w: 1280, h: 860 }, false);
  await noDraws(tab); // nothing here reads pixels
  const door = `${vite.url}${DOOR.slice(1)}`;
  const signIn = () => tab.eval(`localStorage.setItem("qollab-studio.eqosys", "http://127.0.0.1:9"); localStorage.setItem("qollab-studio.login", ${JSON.stringify(LOGIN)}); 1`);
  const back = () => tab.eval<Back | null>("qgreen.state().back");
  /** A Green Room visit, once the page has heard from the account. */
  const greenRoom = async () => {
    await signIn();
    await load(chrome.cdp, tab, door, 0);
    await pageUntil(tab, "!!window.qgreen && qgreen.state().backReady && qjoin.state().decided", "the Green Room heard from the account", 60_000);
  };
  await tab.call("Page.addScriptToEvaluateOnNewDocument", { source: FAKE });
  await load(chrome.cdp, tab, door, 0);
  await tab.eval("localStorage.clear(); 1");

  // the first visit: the join asks, and there's no Back to card
  await greenRoom();
  expect(await tab.eval<boolean>("qjoin.state().open")).toBe(true);
  expect(await back()).toBeNull();
  await tab.eval("(document.querySelector('#qjoin .skip').click(), 1)");

  // into a room: the jam room keeps it on the account
  await signIn();
  await load(chrome.cdp, tab, `${vite.url}jam.html?room=friday-jam&studio=live-room&name=Friday%20jam`, 0);
  await pageUntil(tab, `JSON.parse(localStorage.getItem(${JSON.stringify(ACCOUNT)}) ?? "{}").last?.room === "friday-jam"`, "the room kept on the account", 120_000);

  // back, from a fresh browser on the same account: Home opens on Back to Friday jam, nothing new yet
  await tab.eval(`(() => { const a = localStorage.getItem(${JSON.stringify(ACCOUNT)}); localStorage.clear(); localStorage.setItem(${JSON.stringify(ACCOUNT)}, a); return 1; })()`);
  await greenRoom();
  expect(await tab.eval<boolean>("qjoin.state().open")).toBe(false);
  const b = await back();
  expect(b).toMatchObject({ name: "Friday jam", picture: true, since: [] });
  expect(new URL(b!.href, vite.url).searchParams.get("room")).toBe("friday-jam");
  await tab.eval("(qgreen.tab('news'), 1)");
  expect(await tab.eval<boolean>("document.querySelector('.gr-mine').hidden && document.querySelector('.gr-back').getBoundingClientRect().width > document.querySelector('.gr-list').getBoundingClientRect().width")).toBe(true);

  // last there a week before the mixing room came: it's under the card as new
  await tab.eval(`(() => { const a = JSON.parse(localStorage.getItem(${JSON.stringify(ACCOUNT)})); a.last.at = Date.parse("2026-12-01"); localStorage.clear(); localStorage.setItem(${JSON.stringify(ACCOUNT)}, JSON.stringify(a)); return 1; })()`);
  await greenRoom();
  await pageUntil(tab, "qgreen.state().back?.since.length > 0", "what's new since", 30_000);
  expect((await back())!.since).toEqual(["New ready-made room: The mixing room"]);
});

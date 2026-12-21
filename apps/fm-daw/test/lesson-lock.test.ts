// The lesson lock (src/lesson-lock.ts): anyone may look inside three lessons, half the steps of each, then a card asks
// for an email and what they want to learn; a role in OPEN_ROLES opens every lesson whole. In headless Chrome with the
// dev server's open door shut: a look ends at the card, on a lesson's page and on a tool's own; the fourth lesson is
// only the card; the ask reaches /signup.
import { expect, setDefaultTimeout, test } from "bun:test";
import { newKey, sign } from "@rustybuns/util/token";
import { load, openTab } from "../../../scripts/chrome.ts";
import { chrome, hasChrome, noDraws, useBrowser, vite, waitFor } from "./browser-kit.ts";
import { lessonDoor, lessonHref, LOCK_KEY, rolesFrom, TASTED_KEY } from "../src/lesson-lock.ts";
import { lessonOf } from "../src/paths.ts";

setDefaultTimeout(30_000);
useBrowser();

test("three free looks, then the lock; a role on the account opens every lesson", async () => {
  const conf = { EQOSYS_SIGNING_KEY: await newKey() };
  const as = async (access: string[]) => {
    const token = await sign(conf, "https://eqosys.test", { user: { id: "u1", email: "a@b.c", name: "Ada" }, app: "fm-daw", source: "eqosys", access }, Date.now());
    return rolesFrom({ ready: Promise.resolve(), login: () => (token ? { token } : null) });
  };
  const three = ["guitar", "gain", "ohms-law"];
  expect(lessonDoor("signal", await as(["member"]), three.slice(1))).toBe("taste");
  expect(lessonDoor("signal", await as(["member"]), three)).toBe("locked");
  expect(lessonDoor("gain", null, three)).toBe("taste"); // one you opened stays open to the same depth
  expect(lessonDoor("signal", await as(["member", "learn"]), three)).toBe("open");
  expect(lessonDoor("signal", await as(["alpha"]), three)).toBe("open");
  expect(lessonHref(lessonOf("signal")!, ["learn"])).toBe("/studio.html?lesson=signal");
});

/** A tab with the dev server's open door shut and nothing drawn: these read words and state, not pictures. */
async function shut() {
  const tab = await openTab(chrome.cdp, { w: 1280, h: 800 });
  await noDraws(tab);
  // tabs share one storage, so each test clears it, from a page that takes no free look and asks for no sign-in
  await load(chrome.cdp, tab, `${vite.url}learn.html?lesson=none`, 0);
  await tab.eval(`localStorage.clear(); localStorage.setItem("${LOCK_KEY}", "on"); localStorage.setItem("qollab-studio:learn-view", '{"skipped":true}')`);
  return {
    tab, page: <T>(expr: string) => tab.eval<T>(`(async () => (${expr}))()`),
    until: (what: string, expr: string) => waitFor(tab, what, expr, 20_000, undefined, 100),
  };
}

test.skipIf(!hasChrome)("signed out: a look ends at the card, the fourth lesson is only the card, and the ask is sent", async () => {
  const { tab, page, until } = await shut();
  try {
    await load(chrome.cdp, tab, `${vite.url}learn.html?lesson=ohms-law`, 0);
    await until("the look", "!!window.qlearn?.state().ready");
    expect(await page<{ look: boolean; parts: string[] }>("qlearn.state()")).toMatchObject({ look: true, parts: ["wonder", "steps"] });
    expect(await page<number>(`document.querySelectorAll(".ask-lessons").length`)).toBe(1);
    expect(await page<boolean>(`!!document.querySelector("[data-finish]")`)).toBe(false);
    await tab.eval(`localStorage.setItem("${TASTED_KEY}", '["ohms-law","guitar","plan"]')`);
    // the looks are used: another lesson is only the card, and its ask goes to /signup
    for (const id of ["signal", "electron"]) {
      await load(chrome.cdp, tab, `${vite.url}learn.html?lesson=${id}`, 0);
      await until(`${id} locked`, "!!window.qlearn?.state().locked");
      expect(await page<{ ready: boolean; parts: string[] }>("qlearn.state()")).toMatchObject({ ready: false, parts: [] });
    }
    await tab.eval(`window.fetch = async (url, init) => { window.sent = [url, JSON.parse(init.body)]; return new Response('{"place":1}'); };
      const f = document.querySelector(".ask-lessons form"); f.querySelector('[value="mixing"]').click();
      f.elements.note.value = "Mix my band"; f.elements.email.value = "kid@example.com"; f.requestSubmit();`);
    await until("thanked", `document.querySelector(".ask-done")?.textContent.includes("write back")`);
    expect(await page<unknown>("window.sent")).toEqual(["/signup", { email: "kid@example.com", room: "lesson:electron", list: "learn", ask: { wants: ["physics", "mixing"], note: "Mix my band" } }]);
    // the board: the three looked at stay open, the rest are locked
    await load(chrome.cdp, tab, `${vite.url}door.html?path=setup`, 0);
    await until("the set-up path", "!!document.querySelector('.lb-volume .lb-row')");
    expect(await page<string[]>(`[...document.querySelectorAll(".lb-row:not(.locked)")].map((a) => a.dataset.lesson)`)).toEqual(["guitar", "plan"]);
  } finally { await tab.close(); }
});

test.skipIf(!hasChrome)("signed out, on a tool's own page: half the lesson plays, then the card asks in its place", async () => {
  const { tab, page, until } = await shut();
  try {
    // the third look: its first two steps of four play, then the card asks in its place
    await tab.eval(`localStorage.setItem("${TASTED_KEY}", '["ohms-law","guitar"]')`);
    await load(chrome.cdp, tab, `${vite.url}rooms.html?lesson=plan`, 0);
    await until("the plan lesson counted", `localStorage.getItem("${TASTED_KEY}")?.includes("plan")`);
    expect(await page<boolean>("qrooms.lesson().lesson?.id === 'plan'")).toBe(true);
    await tab.eval(`for (const e of [{ t: "stack", at: [-15, -16] }, { t: "stack", at: [15, -16] }]) qrooms.edit(e)`);
    await until("the card, halfway", `!!document.querySelector("#lesson .ask-lessons")`);
    expect(await page<string | null>("qrooms.lesson().lesson")).toBeNull();
    // without the key the dev server is open, and a gear lesson's address goes on to the gear
    await tab.eval(`localStorage.removeItem("${LOCK_KEY}")`);
    await load(chrome.cdp, tab, `${vite.url}learn.html?lesson=signal`, 0);
    await until("the gear room", `location.pathname === "/studio.html"`);
  } finally { await tab.close(); }
});

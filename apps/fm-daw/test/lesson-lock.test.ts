// The lesson lock (src/lesson-lock.ts): each Learn path's first lesson is free, the rest open to an account whose token
// carries a role in OPEN_ROLES. In headless Chrome with the dev server's open door shut: the board marks the rest locked,
// and a locked lesson's address (one with its own page, and one on the gear) shows the lock and not the lesson.
import { expect, setDefaultTimeout, test } from "bun:test";
import { newKey, sign } from "@rustybuns/util/token";
import { load, openTab } from "../../../scripts/chrome.ts";
import { chrome, hasChrome, useBrowser, vite, waitFor } from "./browser-kit.ts";
import { FREE_LESSONS, lessonHref, lessonOpen, LOCK_KEY, rolesFrom } from "../src/lesson-lock.ts";
import { LEARN_PATHS, lessonOf, pathLessons } from "../src/paths.ts";

setDefaultTimeout(60_000);
useBrowser();

test("the first lesson of each path is free; a role on the account opens the rest", async () => {
  expect(FREE_LESSONS).toHaveLength(LEARN_PATHS.length);
  const locked = LEARN_PATHS.flatMap(pathLessons).filter((l) => !lessonOpen(l.id, null));
  expect(locked.length).toBe(LEARN_PATHS.flatMap(pathLessons).length - LEARN_PATHS.length);
  const conf = { EQOSYS_SIGNING_KEY: await newKey() };
  const as = async (access: string[]) => {
    const token = await sign(conf, "https://eqosys.test", { user: { id: "u1", email: "a@b.c", name: "Ada" }, app: "fm-daw", source: "eqosys", access }, Date.now());
    return rolesFrom({ ready: Promise.resolve(), login: () => (token ? { token } : null) });
  };
  expect(lessonOpen("signal", await as(["member"]))).toBe(false);
  expect(lessonOpen("signal", await as(["member", "learn"]))).toBe(true);
  expect(lessonOpen("signal", await as(["alpha"]))).toBe(true);
  expect(lessonHref(lessonOf("signal")!, ["learn"])).toBe("/studio.html?lesson=signal");
  expect(lessonHref(lessonOf("signal")!, null)).toBe("/learn.html?lesson=signal");
});

test.skipIf(!hasChrome)("signed out, the board and the lesson page show the lock, and a free lesson opens", async () => {
  const tab = await openTab(chrome.cdp, { w: 1280, h: 800 });
  const page = <T>(expr: string) => tab.eval<T>(`(async () => (${expr}))()`);
  const until = (what: string, expr: string) => waitFor(tab, what, expr, 30_000, undefined, 100);
  try {
    await load(chrome.cdp, tab, `${vite.url}learn.html?lesson=electron`, 0);
    await tab.eval(`localStorage.setItem("${LOCK_KEY}", "on"); localStorage.setItem("qollab-studio:learn-view", '{"skipped":true}')`);
    await load(chrome.cdp, tab, `${vite.url}learn.html?lesson=${FREE_LESSONS[1]}`, 0);
    await until("the free lesson", "!!window.qlearn?.state().ready");
    for (const id of ["ohms-law", "signal"]) {
      await load(chrome.cdp, tab, `${vite.url}learn.html?lesson=${id}`, 0);
      await until(`${id} locked`, "!!window.qlearn?.state().locked");
      expect(await page<{ ready: boolean; parts: string[] }>("qlearn.state()")).toMatchObject({ ready: false, parts: [] });
    }
    await load(chrome.cdp, tab, `${vite.url}door.html?path=setup`, 0);
    await until("the set-up path", "!!document.querySelector('.lb-volume .lb-entry')");
    expect(await page<string[]>(`[...document.querySelectorAll(".lb-entry:not(.locked) a")].map((a) => a.dataset.lesson)`)).toEqual(["guitar"]);
    // without the key the dev server is open, and a gear lesson's address goes on to the gear
    await tab.eval(`localStorage.removeItem("${LOCK_KEY}")`);
    await load(chrome.cdp, tab, `${vite.url}learn.html?lesson=signal`, 0);
    await until("the gear room", `location.pathname === "/studio.html"`);
  } finally { await tab.close(); }
});

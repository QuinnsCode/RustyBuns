// Finished lessons on your account, and Learning mode (#8184), on the real Worker and Profile in headless Chrome: Ana
// finishes a lesson signed out, then signs in. The first send fails, and nothing is lost; the next page sends it. On her
// other computer the gear room's Learning mode has it ticked beside the gear, and a lesson finished there is ticked back
// on the first.
import { afterAll, expect, setDefaultTimeout, test } from "bun:test";
import { durableObject, serve } from "@rustybuns/shell-bun";
import { jwksOf, newKey, sign } from "@rustybuns/util/token";
import { load, type Tab } from "../../../scripts/chrome.ts";
import { APP } from "../src/account.ts";
import { LOCK_KEY } from "../src/lesson-lock.ts";
import { IDS_MAX, LessonIds } from "../src/lesson-ids.ts";
import { smallStore } from "../src/layout-store.ts";
import { LESSONS_DONE_KEY, learnDone, withDone } from "../src/lessons-done.ts";
import { claimLessons } from "../src/lessons-keep.ts";
import { LEARN_PATHS, pathLessons } from "../src/paths.ts";
import Profile from "../src/profile.ts";
import worker from "../src/worker.ts";
import { chrome, hasChrome, noDraws, openTab, useBrowser, vite, waitFor } from "./browser-kit.ts";

setDefaultTimeout(180_000); // slow: the gear room is a 3D scene, drawn in software on CI's runners
useBrowser();

const signer = { EQOSYS_SIGNING_KEY: await newKey() };
const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "*" };
let token = "";
/** eqosys: its public keys, and Ana's next token for her refresh token, as each page that asks renews it. */
const eqosys = Bun.serve({ port: 0, hostname: "127.0.0.1", fetch: async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  return Response.json(new URL(req.url).pathname === "/oauth/token" ? { access_token: token, refresh_token: "again" } : await jwksOf(signer), { headers: CORS });
} });
afterAll(() => void eqosys.stop(true));
const EQ = `http://127.0.0.1:${eqosys.port}`;

type Mode = { on: boolean; folded: boolean; lessons: { path: string; lessons: string[] }[]; done: string[] };
type Env = Parameters<typeof worker.fetch>[1];

test.skipIf(!hasChrome)("a lesson finished in one browser is ticked in another signed in to the same account", async () => {
  token = await sign(signer, EQ, { app: APP, user: { id: "ana", email: "ana@b.test", name: "Ana" }, source: "password", access: ["learn"] }) ?? "";
  const login = JSON.stringify({ name: "Ana", email: "ana@b.test", token, refresh: "first" });
  const signIn = `localStorage.setItem("qollab-studio.eqosys", ${JSON.stringify(EQ)}); localStorage.setItem("qollab-studio.login", ${JSON.stringify(login)});`;
  const nothing = { idFromName: (n: string) => n, get: () => ({ fetch: async () => new Response("", { status: 404 }) }) };
  const ASSETS = { fetch: (r: Request) => { const u = new URL(r.url); return fetch(`${vite.url.replace(/\/$/, "")}${u.pathname}${u.search}`, { headers: { accept: r.headers.get("accept") ?? "*/*" } }); } };
  /** What the pages sent to the account, and whether it turns them away. */
  let down = false;
  const sends: string[] = [], tried = Promise.withResolvers<void>();
  const shell = serve<Env>({ headers: {} });
  const door = { fetch: async (req: Request, env: Env) => {
    if (new URL(req.url).pathname === "/lessons" && req.method === "PUT") { sends.push(await req.clone().text()); tried.resolve(); if (down) return new Response("down", { status: 503 }); }
    return worker.fetch(req, env);
  } };
  shell.mount(door, { ASSETS, EQOSYS_URL: EQ, WORLD: nothing, LOBBY: nothing, PROFILE: durableObject(Profile, {}), LISTEN: nothing });
  const browser = async () => { const tab = await openTab(chrome.cdp, { w: 1280, h: 800 }, false, true); await noDraws(tab); return tab; };
  const go = async (tab: Tab, path: string, ready: string) => { await load(chrome.cdp, tab, `${shell.url}${path}`, 0); await waitFor(tab, path, ready, 60_000); };
  const kept = async () => (await fetch(`${shell.url}/lessons?token=${token}`)).json();
  const finish = async (tab: Tab, id: string) => { await go(tab, `/learn.html?lesson=${id}`, "!!window.qlearn?.state().ready"); await tab.eval("qlearn.finish()"); await waitFor(tab, "done", "qlearn.state().done", 10_000); };
  const onAccount = (tab: Tab, ids: string[]) => waitFor(tab, `${ids} on the account`, `fetch("/lessons?token=${token}").then((r) => r.json()).then((l) => JSON.stringify(l) === ${JSON.stringify(JSON.stringify(ids))})`, 20_000);
  try {
    // signed out: finished in this browser, as ever, and nothing sent
    const first = await browser();
    await finish(first, "ohms-law");
    expect(sends).toEqual([]);

    // signed in, but the account turns the first send away: the tick stays here
    down = true;
    await first.eval(signIn);
    await go(first, "/learn.html?lesson=electron", "!!window.qlearn?.state().ready");
    await tried.promise;
    expect(await kept()).toEqual([]);
    expect(await first.eval<string>(`localStorage.getItem("${LESSONS_DONE_KEY}")`)).toBe('["ohms-law"]');
    // the next page moves it over
    down = false;
    await go(first, "/learn.html?lesson=ohms-law", "!!window.qlearn?.state().done");
    await onAccount(first, ["ohms-law"]);

    // her other computer, the lessons locked but for her role: the gear room is live until she flips the switch
    const other = await browser();
    await load(chrome.cdp, other, `${shell.url}/learn.html?lesson=none`, 0);
    await other.eval(`localStorage.setItem("${LOCK_KEY}", "on"); localStorage.setItem("qollab-studio:quality", "low"); ${signIn}`);
    await go(other, "/studio.html", "!!window.qstudio?.learning()?.done.includes('ohms-law')");
    const seen = (sel: string) => other.eval<boolean>(`!!document.querySelector(${JSON.stringify(sel)})?.checkVisibility()`);
    expect([await seen(".learn-panel"), await seen(".lesson-frame")]).toEqual([false, false]);
    await other.eval(`document.querySelector('.learn-switch [aria-label="Learning mode"]').click()`);
    await waitFor(other, "her lessons beside the gear", `qstudio.learning().lessons.length > 5 && !!document.querySelector('.learn-panel [data-lesson="ohms-law"].done')`, 30_000);
    expect([await seen(".learn-panel"), await seen(".lesson-frame")]).toEqual([true, true]);
    expect((await other.eval<Mode>("qstudio.learning()")).lessons[0]).toEqual({ path: "here", lessons: ["guitar", "signal", "gain", "safe", "wall", "split", "loop", "sheet"] });

    // one picked from the list starts where she is, and finished it is ticked there and on the account
    await other.eval(`document.querySelector('.learn-panel [data-lesson="guitar"]').click()`);
    await waitFor(other, "lesson one on", `qstudio.lesson().lesson?.id === "guitar"`, 10_000);
    await other.eval(`qstudio.lead("guitar", "out") && qstudio.plug("drive", "in") && qstudio.lead("drive", "out") && qstudio.plug("lead", "in") && qstudio.lead("lead", "speaker") && qstudio.plug("cab", "in"); qstudio.knob("lead", "gain", 5)`);
    await waitFor(other, "lesson one ticked", `!!document.querySelector('.learn-panel [data-lesson="guitar"].done')`, 30_000);
    await onAccount(other, ["ohms-law", "guitar"]);
    // back to live: the room as it was
    await other.eval(`document.querySelector(".lesson-tab-leave:not(.lesson-tab-list)").click()`);
    expect([await seen(".learn-panel"), await seen(".lesson-frame"), (await other.eval<Mode>("qstudio.learning()")).on]).toEqual([false, false, false]);

    // and the first computer has both
    await go(first, "/course.html", `document.querySelectorAll("li[data-lesson] .tick svg").length === 1`);
    expect(await first.eval<string>(`localStorage.getItem("${LESSONS_DONE_KEY}")`)).toBe('["guitar","ohms-law"]');
  } finally { await shell.stop?.(); }
});

test("two people on one browser: each has their own lessons, and what was finished signed out goes to the first", () => {
  const kept = new Map<string, string>([[LESSONS_DONE_KEY, '["guitar"]']]);
  const store = { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) };
  expect(claimLessons("ana", store)).toBe(true);
  expect(learnDone(store)).toEqual(["guitar"]);
  expect(claimLessons("bo", store)).toBe(true);
  expect(learnDone(store)).toEqual([]);
  store.setItem(LESSONS_DONE_KEY, '["gain"]');
  claimLessons("ana", store);
  expect(learnDone(store)).toEqual(["guitar"]);
  claimLessons("bo", store);
  expect(learnDone(store)).toEqual(["gain"]);
  // a full browser: the list stays whose it was
  const full = { ...store, setItem: () => { throw new Error("full"); } };
  expect(claimLessons("ana", full)).toBe(false);
  expect(learnDone(full)).toEqual(["gain"]);
});

test("the account's list only grows, up to its cap; every real lesson fits it, and the page leaves out an id it doesn't know", async () => {
  const kept = new Map<string, unknown>();
  const storage = { get: async (k: string) => kept.get(k), put: async (k: string, v: unknown) => void kept.set(k, v) };
  const put = async (ids: string[]) => LessonIds(await (await smallStore(storage, new Request("https://profile/lessons", { method: "PUT", body: JSON.stringify(ids) }), "/lessons")).json());
  const real = [...new Set(LEARN_PATHS.flatMap(pathLessons).map((l) => l.id))];
  expect(await put(real)).toEqual(real);
  expect(await put(["guitar", "Not An Id", "x".repeat(41)])).toEqual(real);
  const junk = Array.from({ length: IDS_MAX }, (_, i) => `junk-${i}`), full = await put(junk);
  expect(full.length).toBe(IDS_MAX);
  expect(await put(["one-more"])).toEqual(full);
  expect(withDone([], full).toSorted()).toEqual(real.toSorted());
});

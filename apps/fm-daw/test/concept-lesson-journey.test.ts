// A concept lesson (#7381), walked in headless Chrome over CDP: on the door's Learn board the Solid-state physics path
// lists "What is an electron?", its link opens the lesson page, the page runs wonder, steps, maths, worked example,
// problem set, check and the two closing links in that order, a folded answer opens, the zoom mounts when it is on
// screen, and finishing it ticks it on the board, while the course's "N of 13 done" doesn't count it.
import { expect, setDefaultTimeout, test } from "bun:test";
import { check, obj, str } from "@rustybuns/util/guard";
import { load, openTab } from "../../../scripts/chrome.ts";
import { chrome, hasChrome, useBrowser, vite, waitFor } from "./browser-kit.ts";

setDefaultTimeout(60_000); // slow: three page loads and a three.js scene drawn in software on CI
useBrowser();

test.skipIf(!hasChrome)("open the electron lesson from its path, walk it to the end, and it shows as done", async () => {
  const tab = await openTab(chrome.cdp, { w: 1280, h: 800 });
  const page = <T>(expr: string) => tab.eval<T>(`(async () => (${expr}))()`);
  const until = (what: string, expr: string) => waitFor(tab, what, expr, 30_000, undefined, 100);
  try {
    await load(chrome.cdp, tab, `${vite.url}door.html`, 0);
    await tab.eval(`localStorage.setItem("qollab-studio:quality", "low"); localStorage.removeItem("qollab-studio:lessons-done"); localStorage.removeItem("qollab-studio:learn-view")`);
    await load(chrome.cdp, tab, `${vite.url}door.html`, 0);
    await until("the Learn board's quiz", "!!document.querySelector('.sector[data-sector=learn] .lb-skip')");
    await page(`document.querySelector(".lb-skip").click()`);
    // the physics path is a path with lessons now, not "coming soon", and the electron lesson is a card in it
    await until("the physics path", `!!document.querySelector('.lb-path[data-path="physics"]:not(.soon)')`);
    await page(`document.querySelector('.lb-path[data-path="physics"]').click()`);
    const href = await page<string>(`document.querySelector('.lb-volume[data-path="physics"] a[data-lesson="electron"]').getAttribute("href")`);
    expect(href).toBe("/learn.html?lesson=electron");
    await load(chrome.cdp, tab, `${vite.url}${href.slice(1)}`, 0);
    await until("the lesson page", "!!window.qlearn?.state().ready && window.qlearn.state().lesson === 'electron'");
    expect(await page<string>(`document.querySelector("h1").textContent`)).toBe("What is an electron?");
    expect((await page<{ parts: string[] }>("qlearn.state()")).parts).toEqual(["wonder", "steps", "maths", "worked", "problems", "check", "close", "more"]);
    // the wonder is on screen, so its figure loads (a machine with no WebGL says so instead of breaking the page)
    await until("the zoom", `["on", "no-webgl"].includes(document.querySelector('[data-figure-id="electron-zoom"]').dataset.figure)`);
    // formulas are MathML; answers are folded until asked
    expect(await page<number>(`document.querySelectorAll(".lc-maths math").length`)).toBeGreaterThan(2);
    expect(await page<boolean>(`document.querySelector(".lc-problem details").open`)).toBe(false);
    await page(`document.querySelector(".lc-problem summary").click()`);
    expect(await page<boolean>(`document.querySelector(".lc-problem details").open`)).toBe(true);
    // the bottom of the line: no lesson below it, said plainly; the gear link goes to Q Amp
    expect(await page<string>(`document.querySelector(".lc-why .lc-end").textContent`)).toContain("bottom of the line");
    expect(await page<string>(`document.querySelector(".lc-gear a").getAttribute("href")`)).toBe("/amp.html");
    // walk to the end: the wonder leaves the screen and is freed, the last button marks it done
    await page(`(window.scrollTo(0, document.body.scrollHeight), 0)`);
    await until("the zoom freed off screen", `document.querySelector('[data-figure-id="electron-zoom"]').dataset.figure === "off"`);
    await page(`document.querySelector("[data-finish]").click()`);
    expect((await page<{ done: boolean }>("qlearn.state()")).done).toBe(true);
    // back on the board it wears its tick; the course's count of 13 is untouched
    await load(chrome.cdp, tab, `${vite.url}door.html?path=physics`, 0);
    await until("the physics page", `!!document.querySelector('.lb-volume[data-path="physics"]')`);
    expect(await page<boolean>(`!!document.querySelector('.lb-volume[data-path="physics"] li.done a[data-lesson="electron"]')`)).toBe(true);
    expect(await page<boolean>(`!!document.querySelector("a[data-course]")?.textContent.includes("of 13 done")`)).toBe(false);
  } finally { await tab.close(); }
});

test.skipIf(!hasChrome)("a Physics C wonder on screen reports itself on to qlearn.state, 3D or 2D (#7418)", async () => {
  const tab = await openTab(chrome.cdp, { w: 1280, h: 800 });
  try {
    for (const [lesson, id] of [["bjt", "bjt-flow"], ["soft-hard-clipping", "clip-compare"]] as const) {
      await load(chrome.cdp, tab, `${vite.url}learn.html?lesson=${lesson}`, 0);
      await waitFor(tab, `${id} mounted`, `!!window.qlearn && !!document.querySelector('[data-figure-id="${id}"] > .lf')`, 30_000, undefined, 100);
      const fig = (await tab.eval<{ id: string; state: string }[]>("qlearn.state().figures")).find((f) => f.id === id);
      expect(["on", "no-webgl"]).toContain(fig?.state ?? "missing");
    }
  } finally { await tab.close(); }
});

test.skipIf(!hasChrome)("on a 360 px touch phone the physics path never scrolls sideways, and its controls take a finger (44 px)", async () => {
  const tab = await openTab(chrome.cdp, { w: 360, h: 740 }, true);
  const page = <T>(expr: string) => tab.eval<T>(`(async () => (${expr}))()`);
  try {
    // the path's lessons, as its card on the door lists them
    await load(chrome.cdp, tab, `${vite.url}door.html`, 0);
    await tab.eval(`localStorage.setItem("qollab-studio:quality", "low"); localStorage.removeItem("qollab-studio:learn-view")`);
    await load(chrome.cdp, tab, `${vite.url}door.html`, 0);
    await waitFor(tab, "the Learn board's quiz", "!!document.querySelector('.sector[data-sector=learn] .lb-skip')", 30_000, undefined, 100);
    await page(`document.querySelector(".lb-skip").click()`);
    await page(`document.querySelector('.lb-path[data-path="physics"]').click()`);
    await waitFor(tab, "the physics path", `!!document.querySelector('.lb-volume[data-path="physics"] a[data-lesson]')`, 30_000, undefined, 100);
    const lessons = await page<string[]>(`[...document.querySelectorAll('.lb-volume[data-path="physics"] .lb-lessons a[data-lesson]')].map((a) => a.dataset.lesson)`);
    expect(lessons.length).toBeGreaterThanOrEqual(12);
    const wide: string[] = [];
    for (const id of lessons) {
      await load(chrome.cdp, tab, `${vite.url}learn.html?lesson=${id}`, 0);
      await waitFor(tab, `${id} loaded`, "!!window.qlearn?.state().ready", 30_000, undefined, 100);
      // every answer open: a long one or a formula scrolls in its own box, never the page; measured with the lesson's
      // body on the page, not the frame drawn from its head alone (#7460)
      const { over, parts } = await page<{ over: number; parts: number }>(`(document.querySelectorAll(".lc details").forEach((d) => (d.open = true)), { over: document.documentElement.scrollWidth - innerWidth, parts: qlearn.state().parts.length })`);
      if (!parts) wide.push(`${id} measured with no body`);
      if (over > 0) wide.push(`${id} +${over}px`);
    }
    expect(wide).toEqual([]);
    // atoms has both kinds of control: the element picker's buttons and the levels' sliders, and folded answers
    await load(chrome.cdp, tab, `${vite.url}learn.html?lesson=atoms`, 0);
    // qlearn is up with the lesson's frame; its body (and the figures' hosts) comes after its lesson file loads (#7451)
    await waitFor(tab, "the atoms page", `!!document.querySelector('[data-figure-id="hydrogen-levels"]')`, 30_000, undefined, 100);
    const short: string[] = [];
    for (const id of ["atom-shells", "hydrogen-levels"]) {
      await page(`document.querySelector('[data-figure-id="${id}"]').scrollIntoView({ block: "center" })`);
      await waitFor(tab, `${id} mounted`, `!!document.querySelector('[data-figure-id="${id}"] .lf-ctl')`, 30_000, undefined, 100);
      short.push(...await page<string[]>(`[...document.querySelectorAll('[data-figure-id="${id}"] button, [data-figure-id="${id}"] input')].filter((e) => e.getBoundingClientRect().height < 44).map((e) => "${id} " + (e.textContent || e.type))`));
    }
    short.push(...await page<string[]>(`[...document.querySelectorAll(".lc-problem summary")].filter((e) => e.getBoundingClientRect().height < 44).map(() => "Show the answer")`));
    expect(short).toEqual([]);
  } finally { await tab.close(); }
}, 150_000); // slow: fourteen page loads, the path card and twelve lessons and atoms again

test.skipIf(!hasChrome)("an address that names no lesson says so and links back", async () => {
  const tab = await openTab(chrome.cdp, { w: 360, h: 740 });
  try {
    await load(chrome.cdp, tab, `${vite.url}learn.html?lesson=<b>nope`, 0);
    await waitFor(tab, "the page", "!!document.querySelector('.lc-missing')", 30_000, undefined, 100);
    expect(await tab.eval<boolean>("qlearn.state().ready")).toBe(false);
    expect(await tab.eval<string>(`document.querySelector("h1").textContent`)).toBe("No lesson here");
    expect(await tab.eval<string>(`document.querySelector(".lc-missing a").getAttribute("href")`)).toBe("/door.html");
  } finally { await tab.close(); }
});

/** A request Chrome is about to send, as CDP reports it. */
const Sent = obj({ request: obj({ url: str(4096) }) });

test.skipIf(!hasChrome)("only the lesson page asks for a lesson's text, and only its own (#7441)", async () => {
  const tab = await openTab(chrome.cdp, { w: 1280, h: 800 });
  const asked: string[] = [];
  const stop = chrome.cdp.on((m) => {
    if (m.sessionId !== tab.sessionId || m.method !== "Network.requestWillBeSent") return;
    const file = (check(Sent, m.params)?.request.url.split("?")[0] ?? "").match(/\/src\/learn\/((?:lessons|explore)\/[^/]+\.ts)$/)?.[1];
    if (file) asked.push(file);
  });
  const bodiesOn = async (path: string, ready: string) => {
    asked.length = 0;
    await load(chrome.cdp, tab, `${vite.url}${path}`, 0);
    await waitFor(tab, path, ready, 30_000, undefined, 100);
    return [...new Set(asked)];
  };
  try {
    // the door's Learn board lists every lesson from its head alone; a tool page with the menu, likewise
    expect(await bodiesOn("door.html", "!!document.querySelector('.sector[data-sector=learn]')")).toEqual([]);
    expect(await bodiesOn("builder.html", "document.readyState === 'complete'")).toEqual([]);
    expect(await bodiesOn("learn.html?lesson=ohms-law", "!!window.qlearn?.state().ready && window.qlearn.state().lesson === 'ohms-law'")).toEqual(["lessons/ohms-law.ts"]);
    expect(await bodiesOn("learn.html?lesson=explore-resistor", "!!window.qlearn?.state().ready && window.qlearn.state().lesson === 'explore-resistor'")).toEqual(["explore/resistor.ts"]);
  } finally { stop(); await tab.close(); }
});

test.skipIf(!hasChrome)("a lesson whose text doesn't arrive says so, keeps Cmd+K, and Try again loads it (#7451)", async () => {
  const tab = await openTab(chrome.cdp, { w: 1280, h: 800 });
  const page = <T>(expr: string) => tab.eval<T>(`(async () => (${expr}))()`);
  try {
    await tab.call("Network.setBlockedURLs", { urls: ["*/src/learn/lessons/ohms-law.ts*"] });
    await load(chrome.cdp, tab, `${vite.url}learn.html?lesson=ohms-law`, 0);
    await waitFor(tab, "the didn't-load card", "!!document.querySelector('.lc-failed [data-retry]')", 30_000, undefined, 100);
    // the frame from the lesson's head still names it, and says plainly what went wrong
    expect(await page<string>(`document.querySelector(".lc-failed h1").textContent`)).toBe("Ohm's law and power");
    expect(await page<string>(`document.querySelector(".lc-failed-say").textContent`)).toBe("This lesson didn't load. Try again.");
    expect(await page<string>(`document.querySelector(".lc-failed-row a").getAttribute("href")`)).toBe("/door.html");
    expect(await page<boolean>(`!!document.querySelector(".rb-pal-btn") && qlearn.state().failed`)).toBe(true);
    expect(await page<boolean>("qlearn.state().ready")).toBe(false);
    // the connection is back: Try again loads the lesson
    await tab.call("Network.setBlockedURLs", { urls: [] });
    await page(`document.querySelector("[data-retry]").click()`);
    await waitFor(tab, "the lesson after Try again", "!!window.qlearn?.state().ready && window.qlearn.state().lesson === 'ohms-law'", 30_000, undefined, 100);
    expect((await page<{ parts: string[] }>("qlearn.state()")).parts[0]).toBe("wonder");
  } finally { await tab.close(); }
});

test.skipIf(!hasChrome)("on a phone the Cmd+K button gets off the lesson text while you read down, and comes back going up (#7445)", async () => {
  const tab = await openTab(chrome.cdp, { w: 360, h: 740 }, true);
  const page = <T>(expr: string) => tab.eval<T>(`(async () => (${expr}))()`);
  // a failure says where the page and the button were, not just "false"
  const seen = `(() => { const b = document.querySelector(".rb-pal-btn"); return { y: scrollY, away: b?.classList.contains("away"), left: b && Math.round(b.getBoundingClientRect().left), opacity: b && getComputedStyle(b).opacity }; })()`;
  // A loaded CI tab can skip the frames that fire `scroll` and run the button's 0.2 s slide (#7525, #7533), so each
  // look sends the scroll event the page would have had, and slides are off: the look sees where the button ends up.
  const until = (what: string, expr: string) => waitFor(tab, what, `(dispatchEvent(new Event("scroll")), ${expr})`, 30_000, seen, 100);
  // the button is on screen when nothing under it is hidden: fully past the right edge, or not there to tap
  const clear = `(() => { const b = document.querySelector(".rb-pal-btn"); const r = b.getBoundingClientRect(); return r.left >= innerWidth || getComputedStyle(b).pointerEvents === "none" && getComputedStyle(b).opacity === "0"; })()`;
  const frames = `new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(true))))`;
  try {
    await load(chrome.cdp, tab, `${vite.url}learn.html?lesson=bands`, 0);
    await until("the bands lesson", "!!window.qlearn?.state().ready && window.qlearn.state().lesson === 'bands' && !!document.querySelector('[data-part=problems]') && !!document.querySelector('.rb-pal-btn')");
    await page(`(document.head.append(Object.assign(document.createElement("style"), { textContent: ".rb-pal-btn { transition: none !important; }" })), 0)`);
    expect(await page<boolean>(clear)).toBe(false);
    await page(`document.querySelector('[data-part="problems"]').scrollIntoView()`);
    await until("the button off the problems' text", clear);
    // the page getting shorter above you (a figure freed off screen) pulls scrollY up; that isn't you going up (#7533)
    const y = await page<number>("scrollY");
    await page(`(document.querySelector('[data-part="wonder"]').style.display = "none", 0)`);
    await until("the page shorter above the reader", `scrollY < ${y} - 8`);
    await page(frames);
    expect(await page<boolean>(clear)).toBe(true);
    await page(`scrollBy(0, -200)`);
    await until("the button back on the way up", `!(${clear})`);
  } finally { await tab.close(); }
});

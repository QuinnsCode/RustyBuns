// Learn's paths (#7356), on the front door's Learn shelf in headless Chrome over CDP: a first visit is asked the short
// tune-your-view quiz, one tap per question; "build a pedal", grown up, has set up gear puts Electrical engineering on
// top and leaves some paths hidden. A card never opens in place: it goes to its path's page (page 2, `?path=`) with
// one Start button, and Back is page 1 again. "See everything" shows every path, a reload keeps the view, the map's dots
// go to their paths, a finished path earns its certificate and every path Knowledge Wizard. A wrong shape in the key
// reads as a first visit.
import { expect, setDefaultTimeout, test } from "bun:test";
import { load, openTab } from "../../../scripts/chrome.ts";
import { chrome, hasChrome, useBrowser, vite, waitFor } from "./browser-kit.ts";
import { LEARN_PATHS } from "../src/paths.ts";

setDefaultTimeout(30_000);
useBrowser();

test.skipIf(!hasChrome)("the quiz puts the chosen path first, a card goes to its own page and back, and finished paths earn certificates", async () => {
  const tab = await openTab(chrome.cdp, { w: 1280, h: 800 });
  const page = <T>(expr: string) => tab.eval<T>(`(async () => (${expr}))()`);
  const until = (what: string, expr: string) => waitFor(tab, what, expr, 20_000, undefined, 100);
  const shown = () => page<string[]>(`[...document.querySelectorAll(".lb .lb-path")].map((p) => p.dataset.path)`);
  const tap = (q: string, pick: string) => page(`document.querySelector('.lb-pick[data-q="${q}"][data-pick="${pick}"]').click()`);
  const lessonsOn = (path: string) => page<string[]>(`[...document.querySelectorAll('.lb-course[data-path="${path}"] a[data-lesson]')].map((a) => a.dataset.lesson)`);
  const withLessons = LEARN_PATHS.filter((p) => p.groups.some((g) => g.lessons.length));
  const idsOf = (id: string) => LEARN_PATHS.find((p) => p.id === id)!.groups.flatMap((g) => g.lessons.map((l) => l.id));
  try {
    await load(chrome.cdp, tab, `${vite.url}door.html`, 0);
    await tab.eval(`localStorage.setItem("qollab-studio:quality", "low"); localStorage.setItem("qollab-studio:learn-view", '["ee"]'); localStorage.removeItem("qollab-studio:lessons-done")`);
    await load(chrome.cdp, tab, `${vite.url}door.html`, 0);
    await until("the door's Learn shelf", "!!window.qdoor && !!document.querySelector('.sector[data-sector=learn] .lb')");
    // a first visit (the wrong shape in the key counts as one): the quiz, question one of three
    expect(await page<string>(`document.querySelector(".lb-step").textContent`)).toContain("1 of 3");
    await tap("want", "pedal");
    expect(await page<string>(`document.querySelector(".lb-step").textContent`)).toContain("2 of 3");
    await tap("age", "adult");
    await tap("gear", "yes");
    // the chosen path first, marked; the ones that don't fit are hidden; no card holds its lessons on page 1
    const tuned = await shown();
    expect(tuned[0]).toBe("ee");
    expect(await page<boolean>(`!!document.querySelector('.lb-path[data-path="ee"] .lb-best')`)).toBe(true);
    expect(tuned.length).toBeLessThan(LEARN_PATHS.length);
    expect(tuned).not.toContain("explore-boards");
    expect(await page<number>(`document.querySelectorAll(".lb-paths a[data-lesson]").length`)).toBe(0);

    // page 2: the card goes to its path's page, its lessons from Circuit basics (#7358), one Start, the path in the URL
    await page(`document.querySelector('.lb-path[data-path="ee"]').click()`);
    await until("the ee page", `!!document.querySelector('.lb-course[data-path="ee"]')`);
    expect(await page<string>("location.search")).toBe("?path=ee");
    expect((await lessonsOn("ee"))[0]).toBe("voltage-current");
    expect(await page<{ text: string; id: string }>(`(() => { const a = document.querySelector(".lb-start"); return { text: a.textContent, id: a.dataset.start }; })()`)).toEqual({ text: expect.stringContaining("Start"), id: "voltage-current" });
    expect(await page<boolean>(`!!document.querySelector(".lb-path")`)).toBe(false);
    // Back is page 1
    await page(`(history.back(), 0)`);
    await until("page 1 again", `!!document.querySelector('.lb-path[data-path="ee"]') && !document.querySelector(".lb-course")`);

    // See everything: every path, the chosen one still first
    await page(`document.querySelector(".lb-all").click()`);
    expect(await page<string>(`document.querySelector(".lb-all").getAttribute("aria-checked")`)).toBe("true");
    const all = await shown();
    expect(all[0]).toBe("ee");
    expect([...all].sort()).toEqual(LEARN_PATHS.map((p) => p.id).sort());
    // the map: a dot per path with lessons; a dot goes to its path. Physics from the electron (#7414); All paths is page 1
    expect((await page<string[]>(`[...document.querySelectorAll(".lbm-dot")].map((d) => d.dataset.path)`)).sort()).toEqual(withLessons.map((p) => p.id).sort());
    await page(`document.querySelector('.lbm-dot[data-path="physics"]').click()`);
    expect((await lessonsOn("physics"))[0]).toBe("electron");
    await page(`document.querySelector(".lb-back").click()`);
    // a link opens page 2 straight away: the set-up course with its 13 lessons
    await load(chrome.cdp, tab, `${vite.url}door.html?path=setup`, 0);
    await until("the set-up page", `!!document.querySelector('.lb-course[data-path="setup"]')`);
    expect((await lessonsOn("setup")).length).toBe(13);
    // the view is kept in this browser
    await load(chrome.cdp, tab, `${vite.url}door.html`, 0);
    await until("the board again", "!!document.querySelector('.lb .lb-path')");
    expect(await shown()).toEqual(all);

    // a path read to the end: off the shelf, into Finished, and its certificate earned; Knowledge Wizard not yet
    await tab.eval(`localStorage.setItem("qollab-studio:lessons-done", ${JSON.stringify(JSON.stringify(idsOf("physics")))})`);
    await load(chrome.cdp, tab, `${vite.url}door.html`, 0);
    await until("the shelf", "!!document.querySelector('.lb .lb-spine')");
    expect(await page<string[]>(`[...document.querySelectorAll(".lb-finished .lb-path")].map((p) => p.dataset.path)`)).toEqual(["physics"]);
    expect(await page<boolean>(`!!document.querySelector('.lb-spine[data-spine="physics"]')`)).toBe(false);
    expect(await page<string[]>(`[...document.querySelectorAll(".lbc-tile.got")].map((t) => t.dataset.cert)`)).toEqual(["physics"]);
    await page(`document.querySelector('.lbc-tile[data-cert="physics"]').click()`);
    expect(await page<string>(`document.querySelector(".lbc-dialog[open]").textContent`)).toMatch(/Certified.*Solid-state physics/);
    await page(`document.querySelector(".lbc-close").click()`);
    expect(await page<boolean>(`!!document.querySelector(".lbc-dialog")`)).toBe(false);
    // a spine goes to its path's page
    await page(`document.querySelector('.lb-spine[data-spine="boards"]').click()`);
    expect(await page<boolean>(`!!document.querySelector('.lb-course[data-path="boards"]')`)).toBe(true);
    // every path read: Knowledge Wizard
    await tab.eval(`localStorage.setItem("qollab-studio:lessons-done", ${JSON.stringify(JSON.stringify(withLessons.flatMap((p) => idsOf(p.id))))})`);
    await load(chrome.cdp, tab, `${vite.url}door.html`, 0);
    await until("the wizard", `!!document.querySelector('.lbc-tile.got[data-cert="wizard"]')`);
    await page(`document.querySelector('.lbc-tile[data-cert="wizard"]').click()`);
    expect(await page<string>(`document.querySelector(".lbc-dialog[open] .lbc-title").textContent`)).toBe("Knowledge Wizard");
    await page(`document.querySelector(".lbc-close").click()`);
    // and asked again on request
    await page(`document.querySelector(".lb-tune").click()`);
    expect(await page<string>(`document.querySelector(".lb-step").textContent`)).toContain("1 of 3");
  } finally { await tab.close(); }
});

// Learn's paths (#7356), on the front door's Learn shelf in headless Chrome over CDP: a first visit is asked the short
// tune-your-view quiz, one tap per question; "build a pedal", grown up, has set up gear puts Electrical engineering on
// top, with its Circuit basics lessons, and leaves some paths hidden. "See everything" shows every path, a reload keeps the
// view, and "Tune my view again" asks again. A wrong shape in the key reads as a first visit. A card or a spine goes to its
// path's own page (#7940): its lessons and one Start, ?path= in the URL, and Back comes home to the cards.
import { expect, setDefaultTimeout, test } from "bun:test";
import { load, openTab } from "../../../scripts/chrome.ts";
import { chrome, hasChrome, useBrowser, vite, waitFor } from "./browser-kit.ts";
import { LEARN_PATHS } from "../src/paths.ts";

setDefaultTimeout(30_000);
useBrowser();

test.skipIf(!hasChrome)("the tune-your-view quiz puts the chosen path on top, and See everything shows them all", async () => {
  const tab = await openTab(chrome.cdp, { w: 1280, h: 800 });
  const page = <T>(expr: string) => tab.eval<T>(`(async () => (${expr}))()`);
  const until = (what: string, expr: string) => waitFor(tab, what, expr, 20_000, undefined, 100);
  const shown = () => page<string[]>(`[...document.querySelectorAll(".lb .lb-path")].map((p) => p.dataset.path)`);
  const tap = (q: string, pick: string) => page(`document.querySelector('.lb-pick[data-q="${q}"][data-pick="${pick}"]').click()`);
  try {
    await load(chrome.cdp, tab, `${vite.url}door.html`, 0);
    await tab.eval(`localStorage.setItem("qollab-studio:quality", "low"); localStorage.setItem("qollab-studio:learn-view", '["ee"]')`);
    await load(chrome.cdp, tab, `${vite.url}door.html`, 0);
    await until("the door's Learn shelf", "!!window.qdoor && !!document.querySelector('.sector[data-sector=learn] .lb')");
    // a first visit (the wrong shape in the key counts as one): the quiz, question one of three
    expect(await page<string>(`document.querySelector(".lb-step").textContent`)).toContain("1 of 3");
    await tap("want", "pedal");
    expect(await page<string>(`document.querySelector(".lb-step").textContent`)).toContain("2 of 3");
    await tap("age", "adult");
    await tap("gear", "yes");
    // the chosen path on top, with its first lesson (Circuit basics, #7358); the ones that don't fit are hidden
    const tuned = await shown();
    expect(tuned[0]).toBe("ee");
    // page 1 is only cards: no lessons open in place
    expect(await page<number>(`document.querySelectorAll(".lb a[data-lesson]").length`)).toBe(0);
    // a press on the card is page 2: that path, its Circuit basics lessons, one Start to the first; Back is page 1 again
    await page(`document.querySelector('.lb-path[data-path="ee"]').click()`);
    const ee = LEARN_PATHS.find((p) => p.id === "ee")!.groups.flatMap((g) => g.lessons);
    const two = await page<{ q: string | null; name: string; start: string; lessons: string[]; cards: number }>(`(() => {
      const v = document.querySelector(".lb-volume");
      return { q: new URLSearchParams(location.search).get("path"), name: v.querySelector("h3").textContent, start: v.querySelector(".lb-start").getAttribute("href"),
        lessons: [...v.querySelectorAll(".lb-lessons a[data-lesson]")].map((a) => a.dataset.lesson), cards: document.querySelectorAll(".lb-path").length };
    })()`);
    expect(two).toEqual({ q: "ee", name: LEARN_PATHS.find((p) => p.id === "ee")!.name, start: ee[0]!.href, lessons: ee.map((l) => l.id), cards: 0 });
    expect(two.lessons).toContain("voltage-current");
    expect(await page<string>(`document.querySelector(".lb-start").textContent`)).toStartWith("Start");
    await page(`history.back()`);
    await until("page 1 after Back", "!document.querySelector('.lb-volume') && !!document.querySelector('.lb-path') && !location.search.includes('path=')");
    await page(`document.querySelector('.lb-path[data-path="ee"]').click()`);
    await page(`document.querySelector(".lb-back").click()`);
    expect(await page<boolean>(`!!document.querySelector('.lb-path[data-path="ee"]') && !document.querySelector(".lb-volume")`)).toBe(true);
    expect(tuned.length).toBeLessThan(LEARN_PATHS.length);
    expect(tuned).not.toContain("explore-boards");
    // See everything: every path, the chosen one still first
    await page(`document.querySelector(".lb-all").click()`);
    expect(await page<string>(`document.querySelector(".lb-all").getAttribute("aria-checked")`)).toBe("true");
    const all = await shown();
    expect(all[0]).toBe("ee");
    expect([...all].sort()).toEqual(LEARN_PATHS.map((p) => p.id).sort());
    // kept in this browser
    await load(chrome.cdp, tab, `${vite.url}door.html`, 0);
    await until("the board again", "!!document.querySelector('.lb .lb-path')");
    expect(await shown()).toEqual(all);
    // the book: every lesson of a path finished takes it off the shelf and into Finished; a spine opens its path
    const physics = LEARN_PATHS.find((p) => p.id === "physics")!.groups.flatMap((g) => g.lessons.map((l) => l.id));
    await tab.eval(`localStorage.setItem("qollab-studio:lessons-done", ${JSON.stringify(JSON.stringify(physics))})`);
    await load(chrome.cdp, tab, `${vite.url}door.html`, 0);
    await until("the shelf", "!!document.querySelector('.lb .lb-spine')");
    expect(await page<string[]>(`[...document.querySelectorAll(".lb-finished .lb-path")].map((p) => p.dataset.path)`)).toEqual(["physics"]);
    expect(await page<boolean>(`!!document.querySelector('.lb-spine[data-spine="physics"]')`)).toBe(false);
    // the map: a dot per path with lessons, the finished one marked, and a dot goes to its path's page
    const withLessons = LEARN_PATHS.filter((p) => p.groups.some((g) => g.lessons.length)).map((p) => p.id);
    expect((await page<string[]>(`[...document.querySelectorAll(".lbm-dot")].map((d) => d.dataset.path)`)).sort()).toEqual([...withLessons].sort());
    expect(await page<string[]>(`[...document.querySelectorAll(".lbm-dot.done")].map((d) => d.dataset.path)`)).toEqual(["physics"]);
    await page(`document.querySelector('.lbm-dot[data-path="ee"]').click()`);
    expect(await page<string | undefined>(`document.querySelector(".lb-volume")?.dataset.path`)).toBe("ee");
    await page(`document.querySelector(".lb-back").click()`);
    // the finished path's certificate is earned, the rest and Knowledge Wizard not yet; it opens full size as a card and closes
    expect(await page<string[]>(`[...document.querySelectorAll(".lbc-tile.got")].map((t) => t.dataset.cert)`)).toEqual(["physics"]);
    await page(`document.querySelector('.lbc-tile[data-cert="physics"]').click()`);
    expect(await page<string>(`document.querySelector(".lbc-dialog[open]").textContent`)).toMatch(/Certified.*Solid-state physics/);
    // on screen it is a 3D card to tilt and turn over (learn-cert-3d.ts); the paper under it is what prints
    await until("the 3D card", `!!document.querySelector(".lbc-dialog.has-card canvas.lbc-card-gl") && !document.querySelector(".lbc-turn").hidden`);
    await page(`document.querySelector(".lbc-close").click()`);
    expect(await page<boolean>(`!!document.querySelector(".lbc-dialog")`)).toBe(false);
    // a spine goes to its path's page too, a part-read path says Carry on to the next lesson
    await tab.eval(`localStorage.setItem("qollab-studio:lessons-done", ${JSON.stringify(JSON.stringify([...physics, "schematic-netlist"]))})`);
    await page(`document.querySelector('.lb-spine[data-spine="boards"]').click()`);
    const boards = LEARN_PATHS.find((p) => p.id === "boards")!.groups.flatMap((g) => g.lessons);
    expect(await page<[string | undefined, string, string]>(`[document.querySelector(".lb-volume")?.dataset.path, document.querySelector(".lb-start").textContent, document.querySelector(".lb-start").getAttribute("href")]`))
      .toEqual(["boards", `Carry on${boards[1]!.name}`, boards[1]!.href]);
    await page(`document.querySelector(".lb-back").click()`);
    // every path read: Knowledge Wizard
    const every = LEARN_PATHS.flatMap((p) => p.groups.flatMap((g) => g.lessons.map((l) => l.id)));
    await tab.eval(`localStorage.setItem("qollab-studio:lessons-done", ${JSON.stringify(JSON.stringify(every))})`);
    await load(chrome.cdp, tab, `${vite.url}door.html`, 0);
    await until("Knowledge Wizard", `!!document.querySelector('.lbc-tile.got[data-cert="wizard"]')`);
    await page(`document.querySelector('.lbc-tile[data-cert="wizard"]').click()`);
    expect(await page<string>(`document.querySelector(".lbc-dialog[open] .lbc-title").textContent`)).toBe("Knowledge Wizard");
    await page(`document.querySelector(".lbc-close").click()`);
    // and asked again on request
    await page(`document.querySelector(".lb-tune").click()`);
    expect(await page<string>(`document.querySelector(".lb-step").textContent`)).toContain("1 of 3");
  } finally { await tab.close(); }
});

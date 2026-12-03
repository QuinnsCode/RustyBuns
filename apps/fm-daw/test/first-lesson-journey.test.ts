// The front door's "First lesson" (#6551): it opens the gear room with lesson one already on, and cabling the guitar
// ticks its steps, in headless Chrome over CDP. The start card says in words what is going on and holds the lesson in
// a section that drops open, and the chalkboard over the rack carries the same steps. Finished, the card says what you
// can now do and links lesson two, and back on the door lesson one wears its done mark (lessons-done.ts), even after a
// broken value sat in the key.
import { expect, setDefaultTimeout, test } from "bun:test";
import { load, openTab } from "../../../scripts/chrome.ts";
import { chrome, hasChrome, useBrowser, vite, waitFor } from "./browser-kit.ts";

setDefaultTimeout(240_000); // the gear room is a 3D scene, drawn in software on CI's runners
useBrowser();

type Board = { title: string; lines: { text: string; mark?: string }[] };
type Now = { lesson: { id: string; steps: { done: boolean }[] } | null; marker: number[] | null };

test.skipIf(!hasChrome)("First lesson on the door starts lesson one in the gear room, and finished it is ticked on the door", async () => {
  const tab = await openTab(chrome.cdp, { w: 1280, h: 800 });
  const page = <T>(expr: string) => tab.eval<T>(`(async () => (${expr}))()`);
  const until = (what: string, expr: string) => waitFor(tab, what, expr, 60_000, undefined, 100);
  try {
    await load(chrome.cdp, tab, `${vite.url}door.html`, 0);
    await tab.eval(`localStorage.setItem("qollab-studio:quality", "low"); localStorage.setItem("qollab-studio:lessons-done", '{"guitar":true}')`);
    await load(chrome.cdp, tab, `${vite.url}door.html`, 0);
    await until("the door", "!!window.qdoor");
    // the wrong shape in the key reads as nothing finished
    expect(await page<number>(`document.querySelectorAll(".lane li.done").length`)).toBe(0);
    await page(`document.querySelector('.lane a[data-start="learn"]').click()`);
    await until("the gear room with its card", `!!window.qstudio && !!document.querySelector("#lesson li.next") && !!qstudio.lesson().marker`);
    const start = await page<Now>("qstudio.lesson()");
    expect(start.lesson).toMatchObject({ id: "guitar" });
    expect(start.lesson!.steps.map((s) => s.done)).toEqual([false, false, false, false]);
    // lesson mode, plain to see: the teal frame round the view and its tab, which lesson and which step
    expect(await page<boolean>(`!document.querySelector(".lesson-frame").hidden`)).toBe(true);
    expect(await page<string>(`document.querySelector(".lesson-tab").textContent`)).toContain("Step 1 of 4");
    // the start card, in words: what is going on, and the lesson under its own title
    expect(await page<string>(`document.querySelector("#menu-now").textContent`)).toContain("Step 1 of 4");
    expect(await page<string[]>(`[...document.querySelectorAll("#menu section summary h2")].map((h) => h.textContent)`)).toEqual(["Lesson", "What you can build here", "Keys"]);
    expect(await page<string>(`document.querySelector("#menu-lesson details[open] li.next b").textContent`)).toBe("Plug the guitar into a pedal");
    const board = await page<Board>("qstudio.board()");
    expect(board.title).toBe("Lesson: Plug a guitar into an amp");
    expect(board.lines.map((l) => l.mark ?? null)).toEqual(["next", null, null, null]);
    // the first step as a player does it: the guitar into a pedal
    await page(`qstudio.lead("guitar", "out") && qstudio.plug("drive", "in")`);
    await until("the first step ticked", `qstudio.lesson().lesson.steps[0].done && !!document.querySelector("#lesson li.done")`);
    await until("the board and the start card tick it too", `qstudio.board().lines[0].mark === "done" && !!document.querySelector("#menu-lesson li.done")`);
    expect(await page<string>(`document.querySelector(".lesson-tab").textContent`)).toContain("Step 2 of 4");
    // the rest of lesson one: the pedal into the amp, the amp into the cab, its gain down
    await page(`qstudio.lead("drive", "out") && qstudio.plug("lead", "in")`);
    await page(`qstudio.lead("lead", "speaker") && qstudio.plug("cab", "in")`);
    await page(`qstudio.knob("lead", "gain", 5)`);
    await until("lesson one done, and its card links lesson two", `qstudio.lesson().lesson.done && !!document.querySelector("#lesson .lesson-next")`);
    expect(await page<string>(`document.querySelector("#lesson .lesson-next").getAttribute("href")`)).toBe("/studio.html?lesson=signal");
    // done, the frame and its tab go: it is the open gear room again
    expect(await page<boolean>(`document.querySelector(".lesson-frame").hidden && document.querySelector(".lesson-tab").hidden`)).toBe(true);
    await load(chrome.cdp, tab, `${vite.url}door.html`, 0);
    await until("the door with lesson one ticked", `!!document.querySelector('.lane li.done a[data-lesson="guitar"]')`);
    expect(await page<string[]>(`[...document.querySelectorAll(".lane li.done a")].map((a) => a.dataset.lesson)`)).toEqual(["guitar"]);
    expect(await page<string>(`document.querySelector(".lane a[data-course]").textContent`)).toBe("1 of 13 done · Course plan");
    // lesson two from its link, left from the frame's tab: the lesson is off and the frame goes
    await load(chrome.cdp, tab, `${vite.url}studio.html?lesson=signal`, 0);
    await until("lesson two, framed", `!!window.qstudio && qstudio.lesson().lesson?.id === "signal" && !document.querySelector(".lesson-tab")?.hidden`);
    await page(`document.querySelector(".lesson-tab-leave").click()`);
    await until("the frame gone", `qstudio.lesson().lesson === null && document.querySelector(".lesson-frame").hidden && document.querySelector(".lesson-tab").hidden`);
  } finally { await tab.close(); }
});

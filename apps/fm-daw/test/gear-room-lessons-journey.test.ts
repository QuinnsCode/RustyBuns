// The gear room's lessons past the basics, in headless Chrome over CDP: the start card's Lesson section offers every
// lesson the room's own gear takes, each with its own Start. The A/B split one is started from there and played
// through with the player's moves, ticked on the card and chalked on the board over the rack as it goes; then the
// build sheet one, read tab by tab and its kit downloaded. They check state, not pictures, so WebGL draws nothing.
import { expect, setDefaultTimeout, test } from "bun:test";
import { load } from "../../../scripts/chrome.ts";
import { chrome, hasChrome, noDraws, openTab, useBrowser, vite, waitFor } from "./browser-kit.ts";

setDefaultTimeout(240_000); // slow: the gear room is a 3D scene, built on CI's runners
useBrowser();

type Board = { title: string; lines: { text: string; mark?: string }[]; foot: string };

/** The gear room at `path`, on low quality from its first load and with nothing drawn. */
async function gearRoom(path: string) {
  const tab = await openTab(chrome.cdp, { w: 1280, h: 800 });
  await noDraws(tab);
  await tab.call("Page.addScriptToEvaluateOnNewDocument", { source: `localStorage.setItem("qollab-studio:quality", "low")` });
  await load(chrome.cdp, tab, `${vite.url}${path}`, 0);
  return {
    page: <T>(expr: string) => tab.eval<T>(`(async () => (${expr}))()`),
    until: (what: string, expr: string) => waitFor(tab, what, expr, 60_000, undefined, 100),
  };
}

test.skipIf(!hasChrome)("the start card offers the split lesson; played through, the board and the card tick each step", async () => {
  const { page, until } = await gearRoom("studio.html");
  await until("the gear room's start card", `!!window.qstudio && !!document.querySelector("#menu-lesson [data-lesson]")`);
  const offered = await page<string[]>(`[...document.querySelectorAll("#menu-lesson [data-lesson]")].map((b) => b.dataset.lesson)`);
  expect(offered).toEqual(["guitar", "signal", "gain", "safe", "split", "loop", "wall", "sheet"]);
  await page(`document.querySelector('#menu-lesson [data-lesson="split"]').click()`);
  await until("the split lesson on", `qstudio.lesson().lesson?.id === "split"`);
  expect((await page<Board>("qstudio.board()")).title).toBe("Lesson: Two pedals side by side: an A/B split");
  expect(await page<string>(`document.querySelector("#menu-now").textContent`)).toContain("Step 1 of 5");
  expect(await page<string>(`document.querySelector("#menu-lesson li.next b").textContent`)).toBe("Plug the guitar into Q Split's In");
  // the guitar into Q Split: ticked on the board, and the next step's how-to chalked under it
  await page(`qstudio.lead("guitar", "out") && qstudio.plug("split", "in")`);
  await until("step one ticked on the board", `qstudio.board().lines[0].mark === "done" && qstudio.board().lines[1].mark === "next"`);
  await page(`qstudio.lead("split", "send-a") && qstudio.plug("drive", "in")`);
  await page(`qstudio.lead("drive", "out") && qstudio.plug("split", "return-a")`);
  await page(`qstudio.lead("split", "send-b") && qstudio.plug("fuzz", "in")`);
  await page(`qstudio.lead("fuzz", "out") && qstudio.plug("split", "return-b")`);
  await page(`qstudio.lead("split", "out") && qstudio.plug("brit", "in")`);
  await page(`qstudio.lead("brit", "speaker") && qstudio.plug("cab", "in")`);
  await until("four steps ticked on the board and the card", `qstudio.board().lines.filter((l) => l.mark === "done").length === 4 && document.querySelectorAll("#menu-lesson li.done").length === 4`);
  expect(await page<string>(`document.querySelector("#menu-lesson li.next b").textContent`)).toBe("Turn Q Split's Blend to 7 or more");
  await page(`qstudio.knob("split", "blend", 8)`);
  await until("the split lesson done", `qstudio.lesson().lesson.done && qstudio.board().lines.every((l) => l.mark === "done")`);
  expect(await page<boolean>(`qstudio.state().heard.playing && qstudio.state().heard.chain.includes("split")`)).toBe(true);
});

test.skipIf(!hasChrome)("the build sheet lesson, from its own link: Q Drive's sheet is read, three tabs, and its kit downloaded", async () => {
  const { page, until } = await gearRoom("studio.html?lesson=sheet");
  await until("the sheet lesson on", `!!window.qstudio && qstudio.lesson().lesson?.id === "sheet"`);
  expect((await page<Board>("qstudio.board()")).lines.map((l) => l.mark ?? null)).toEqual(["next", null, null, null, null]);
  await page(`qstudio.sheet("drive")`);
  for (const t of ["pcb", "parts", "files"]) await page(`qstudio.sheetTab("${t}")`);
  expect(await page<{ name: string } | null>(`qstudio.sheetDownload()`)).toMatchObject({ name: expect.stringContaining("kit.zip") });
  await page(`qstudio.sheetClose()`);
  await until("the sheet lesson done", `qstudio.lesson().lesson.done && qstudio.board().lines.every((l) => l.mark === "done")`);
});

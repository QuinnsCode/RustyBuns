// Learn's certificates (#7941) on the front door's Learn board in headless Chrome over CDP: every lesson of a path done
// shows its "Qollab Studio Certified", which opens full size as a picture with your show name and saves as a PNG; every
// path done adds the Knowledge Wizard on top. A wrong shape in the dates key reads as none kept.
import { expect, setDefaultTimeout, test } from "bun:test";
import { load, openTab } from "../../../scripts/chrome.ts";
import { chrome, hasChrome, useBrowser, vite, waitFor } from "./browser-kit.ts";
import { LEARN_PATHS } from "../src/paths.ts";

setDefaultTimeout(30_000);
useBrowser();

const lessonsOf = (id: string) => LEARN_PATHS.find((p) => p.id === id)!.groups.flatMap((g) => g.lessons.map((l) => l.id));
const every = LEARN_PATHS.flatMap((p) => p.groups.flatMap((g) => g.lessons.map((l) => l.id)));

test.skipIf(!hasChrome)("a path read to the end gives its certificate; every path, the Knowledge Wizard", async () => {
  const tab = await openTab(chrome.cdp, { w: 1280, h: 800 });
  const page = <T>(expr: string) => tab.eval<T>(`(async () => (${expr}))()`);
  const until = (what: string, expr: string) => waitFor(tab, what, expr, 20_000, undefined, 100);
  const certs = () => page<string[]>(`[...document.querySelectorAll(".lb .lc-cert")].map((c) => c.dataset.cert)`);
  const done = async (ids: readonly string[]) => {
    await tab.eval(`localStorage.setItem("qollab-studio:lessons-done", ${JSON.stringify(JSON.stringify(ids))})`);
    await load(chrome.cdp, tab, `${vite.url}door.html`, 0);
    await until("the board", "!!document.querySelector('.lb .lb-path')");
  };
  try {
    await load(chrome.cdp, tab, `${vite.url}door.html`, 0);
    await tab.eval(`localStorage.setItem("qollab-studio:quality", "low"); localStorage.setItem("qollab-studio:learn-view", '{"skipped":true}');
      localStorage.setItem("qollab-studio:you", '{"show":"Robin"}'); localStorage.setItem("qollab-studio:certified", '{"not":"a list"}')`);
    // nothing finished: no certificates
    await done([]);
    expect(await certs()).toEqual([]);
    // one path read to the end: its certificate, and no Wizard yet
    await done(lessonsOf("physics"));
    expect(await certs()).toEqual(["physics"]);
    // opened full size: a picture with the path and the show name, to print or save
    await page(`document.querySelector('.lc-cert[data-cert="physics"]').click()`);
    await until("the certificate open", "!!document.querySelector('dialog.lc-dialog[open] img.lc-picture')?.naturalWidth");
    const alt = await page<string>(`document.querySelector(".lc-picture").alt`);
    expect(alt).toContain("Qollab Studio Certified");
    expect(alt).toContain("Robin");
    expect(await page<string>(`document.querySelector(".lc-save").href.slice(0, 22)`)).toBe("data:image/png;base64,");
    expect(await page<boolean>(`!!document.querySelector(".lc-print")`)).toBe(true);
    await page(`document.querySelector(".lc-close").click()`);
    await until("the certificate closed and gone", `!document.querySelector("dialog.lc-dialog")`);
    // every path: the Knowledge Wizard first, then one per path
    await done(every);
    const all = await certs();
    expect(all[0]).toBe("wizard");
    expect(all.slice(1).sort()).toEqual(LEARN_PATHS.filter((p) => p.groups.some((g) => g.lessons.length)).map((p) => p.id).sort());
  } finally { await tab.close(); }
});

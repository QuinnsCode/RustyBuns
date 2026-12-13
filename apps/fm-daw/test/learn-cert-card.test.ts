// A Learn certificate as a 3D card (learn-cert-3d.ts) in headless Chrome over CDP: a path read to the end opens its
// certificate as a card to tilt and turn over, the paper still in the dialog for print; Close takes it all away.
import { expect, setDefaultTimeout, test } from "bun:test";
import { load, openTab } from "../../../scripts/chrome.ts";
import { chrome, hasChrome, useBrowser, vite, waitFor } from "./browser-kit.ts";
import { LEARN_PATHS } from "../src/paths.ts";

setDefaultTimeout(30_000);
useBrowser();

test.skipIf(!hasChrome)("an earned certificate opens as a 3D card over the paper, and closes", async () => {
  const tab = await openTab(chrome.cdp, { w: 1280, h: 800 });
  const page = <T>(expr: string) => tab.eval<T>(`(async () => (${expr}))()`);
  const until = (what: string, expr: string) => waitFor(tab, what, expr, 20_000, undefined, 100);
  const physics = LEARN_PATHS.find((p) => p.id === "physics")!.groups.flatMap((g) => g.lessons.map((l) => l.id));
  try {
    await load(chrome.cdp, tab, `${vite.url}door.html`, 0);
    await tab.eval(`localStorage.setItem("qollab-studio:quality", "low"); localStorage.setItem("qollab-studio:learn-view", '{"skipped":true}');
      localStorage.setItem("qollab-studio:lessons-done", ${JSON.stringify(JSON.stringify(physics))})`);
    await load(chrome.cdp, tab, `${vite.url}door.html`, 0);
    await until("the earned certificate", `!!document.querySelector('.lbc-tile.got[data-cert="physics"]')`);
    await page(`document.querySelector('.lbc-tile[data-cert="physics"]').click()`);
    await until("the 3D card", `!!document.querySelector(".lbc-dialog.has-card canvas.lbc-card-gl") && !document.querySelector(".lbc-turn").hidden`);
    // the paper is still there for print and screen readers
    expect(await page<string>(`document.querySelector(".lbc-dialog .lbc-paper").textContent`)).toMatch(/Certified.*Solid-state physics/);
    await page(`document.querySelector(".lbc-turn").click()`);
    await page(`document.querySelector(".lbc-close").click()`);
    expect(await page<boolean>(`!!document.querySelector(".lbc-dialog, canvas.lbc-card-gl")`)).toBe(false);
    // a phone on its side (#7975): the card shrinks to the height left over the buttons, so nothing scrolls or is cut off
    await tab.call("Emulation.setDeviceMetricsOverride", { width: 844, height: 390, deviceScaleFactor: 2, mobile: true });
    await page(`document.querySelector('.lbc-tile[data-cert="physics"]').click()`);
    await until("the card on a phone on its side", `!!document.querySelector(".lbc-dialog.has-card canvas.lbc-card-gl")`);
    await until("the card sized to the screen", `(() => { const d = document.querySelector(".lbc-dialog"), c = d.querySelector("canvas").getBoundingClientRect();
      return d.scrollHeight <= d.clientHeight && c.top >= 0 && c.bottom <= innerHeight; })()`);
  } finally { await tab.close(); }
});

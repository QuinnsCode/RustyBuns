// You, in each look: `bun scripts/bearer-shots.ts <outdir> [coat trail cursed black] [--night]` lines the figure up standing, walking and running.
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { launchChrome, load, openTab, startVite, waitFor } from "../../../scripts/chrome.ts";
const argv = process.argv.slice(2), ni = argv.indexOf("--near"), near = ni < 0 ? "" : argv.splice(ni, 2)[1]!;
const [dir = "bearer-shots", ...named] = argv.filter((a) => !a.startsWith("--")), night = process.argv.includes("--night"), out = resolve(dir);
mkdirSync(out, { recursive: true });
const [vite, chrome] = await Promise.all([startVite(join(import.meta.dir, "..")), launchChrome()]);
try {
  const tab = await openTab(chrome.cdp, near ? { w: 640, h: 760 } : { w: 1600, h: 560 });
  for (const look of named.length ? named : ["black", "coat", "trail", "cursed"]) {
    await load(chrome.cdp, tab, `${vite.url}scripts/bearer-page.html?bearer=${look}${night ? "&night" : ""}${near && `&near=${near}`}`, 100);
    await waitFor(tab, look, `document.title === "drawn"`, 60_000);
    const s = await tab.call("Page.captureScreenshot", { format: "jpeg", quality: 88 }); writeFileSync(join(out, `${look}${near && `-${near}`}${night ? "-night" : ""}.jpg`), Buffer.from(s.data, "base64"));
    console.log(look, JSON.stringify(await tab.eval("info()")));
  }
  if (tab.noise.length) console.log("noise:", tab.noise.slice(0, 6));
} finally { chrome.stop(); vite.stop(); }

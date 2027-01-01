// The opening film's stills, one PNG a scene: `bun scripts/film-stills.ts <dir>`; ONLY=3,5 shoots those, WORDS=0 leaves
// the lettering off, SIZE=390x844 shoots a phone. One headless Chrome, a tab at a time, so it stays easy on the Mac.
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { launchChrome, load, openTab, startVite, until } from "../../../scripts/chrome.ts";

const out = resolve(process.argv[2] ?? "stills"), only = process.env.ONLY?.split(",").map(Number) ?? [1, 2, 3, 4, 5, 6, 7, 8];
const [w = 1600, h = 900] = (process.env.SIZE ?? "1600x900").split("x").map(Number);
mkdirSync(out, { recursive: true });
const [chrome, vite] = await Promise.all([launchChrome(), startVite(resolve(import.meta.dir, ".."))]);
try {
  for (const n of only) {
    const tab = await openTab(chrome.cdp, { w, h }), t0 = performance.now();
    await load(chrome.cdp, tab, new URL(`/film.html?shot=${n}&fine=${process.env.FINE ?? 1.5}&words=${process.env.WORDS ?? 1}`, vite.url).href, 200);
    await until(tab, "document.documentElement.dataset.ready === '1'", `scene ${n} drawn`, 45_000).catch((e: unknown) => console.log(String(e)));
    const { data } = await tab.call("Page.captureScreenshot", { format: "png" });
    writeFileSync(join(out, `${n}.png`), Buffer.from(data, "base64"));
    console.log(n, `${Math.round(performance.now() - t0)} ms`, tab.noise.join("\n  "));
    await tab.close();
  }
} finally {
  chrome.stop(); vite.stop();
}
process.exit(); // something in the two it stopped can hold the script open for minutes after the last still

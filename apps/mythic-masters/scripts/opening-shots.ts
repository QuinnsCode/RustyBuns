// Tape 1 (src/saucer.ts) held at its moments in the pines, as New game plays it, at desk and phone size.
//   bun scripts/opening-shots.ts <outdir> [--t 3,6,12,18,26,34] [--size desk|phone]     <size>-<t>.jpg
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { launchChrome, load, openTab, startVite } from "../../../scripts/chrome.ts";

const arg = (name: string) => { const i = process.argv.indexOf(name); return i < 0 ? undefined : process.argv[i + 1]; };
const dir = process.argv[2];
if (!dir || dir.startsWith("--")) throw new Error("usage: bun scripts/opening-shots.ts <outdir> [--t 3,6,...] [--size desk|phone]");
const out = resolve(dir), times = (arg("--t") ?? "3,6,12,18,26,34").split(",").map(Number), only = arg("--size");
mkdirSync(out, { recursive: true });
const [{ cdp, stop }, vite] = await Promise.all([launchChrome(), startVite(new URL("..", import.meta.url).pathname)]);
try {
  await Promise.all(([["desk", 1280, 720], ["phone", 390, 844]] as const).filter(([name]) => !only || only === name).map(async ([name, w, h]) => {
    const tab = await openTab(cdp, { w, h }, name === "phone", true);
    await load(cdp, tab, vite.url, 2500);
    await tab.eval(`document.querySelector("#newGame").click()`);
    await Bun.sleep(6000); // the world's first draw waits for its shaders
    for (const t of times) {
      await tab.eval(`window.__scenes.play("abduction", ${t})`);
      await Bun.sleep(1200);
      const shot = await tab.call("Page.captureScreenshot", { format: "jpeg", quality: 85 });
      writeFileSync(join(out, `${name}-${t}.jpg`), Buffer.from(shot.data, "base64"));
    }
    console.log(name, JSON.stringify(await tab.eval("({ perf: mythicMasters.perf(), saucer: mythicMasters.saucer?.state() ?? null })")), ...tab.noise);
  }));
} finally { stop(); vite.stop(); }

// One staged still per moment of what a jab is worth (#8255), the same tick every run, so two builds can be laid side by side:
//   bun scripts/tell-shots.ts <outdir> [prefix] [desk|phone] [moment,moment]      <prefix>-<size>-<moment>.jpg
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { launchChrome, load, openTab, startVite } from "../../../scripts/chrome.ts";

const [dir, prefix = "now", size = "desk", moments = "armoured,stoppable,throwing,opened,spent,idle"] = process.argv.slice(2);
if (!dir) throw new Error("usage: bun scripts/tell-shots.ts <outdir> [prefix] [desk|phone] [moments]");
const out = resolve(dir);
mkdirSync(out, { recursive: true });
const vite = await startVite(resolve(import.meta.dir, ".."));
const { cdp, stop } = await launchChrome();
try {
  const phone = size === "phone", tab = await openTab(cdp, phone ? { w: 390, h: 844 } : { w: 1280, h: 720 }, phone);
  await load(cdp, tab, vite.url, 1500);
  await tab.eval("mythicMasters.world?.peace?.(true)");
  for (const moment of moments.split(",")) {
    const at = await tab.eval(`Promise.race([mythicMasters.shoot({ moment: ${JSON.stringify(moment)} }), new Promise((ok) => setTimeout(ok, 15000, "never came"))]).then((r) => { const s = mythicMasters.state(), f = s.fighters[1]; return [r === "never came" ? r : "held", s.tick, f.state, f.poise, f.open].join(" "); })`);
    await Bun.sleep(300);
    const shot = await tab.call("Page.captureScreenshot", { format: "jpeg", quality: 85 });
    writeFileSync(join(out, `${prefix}-${size}-${moment}.jpg`), Buffer.from(shot.data, "base64"));
    console.log(size, moment, at);
  }
} finally { stop(); vite.stop(); }

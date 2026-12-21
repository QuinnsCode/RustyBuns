// Walks up to everything that reacts to you in each city (#8279) in the running game, by day and at night, and says what
// it did: `bun scripts/city-reacts.ts [outdir]` prints a line each, fails if one stayed put, and with a folder shoots each.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { launchChrome, load, openTab, startVite, waitFor } from "../../../scripts/chrome.ts";

const out = process.argv[2]; if (out) mkdirSync(out, { recursive: true });
interface React { kind: string; what: string; x: number; y: number; z: number; off: boolean }
const [vite, chrome] = await Promise.all([startVite(join(import.meta.dir, "..")), launchChrome()]);
let still = 0;
try {
  const tab = await openTab(chrome.cdp, { w: 960, h: 540 }, false);
  await load(chrome.cdp, tab, `${vite.url}?world=1&a=hodag`, 1500);
  await waitFor(tab, "the world", "!!mythicMasters.world.state()", 60_000);
  await tab.eval("(() => { mythicMasters.journey.state().party[0].id = 'jersey-devil'; mythicMasters.world.enter(); mythicMasters.director.skip(); const w = mythicMasters.world; w.peace(true); for (let n = 1; n < 9; n++) w.beat(n); w.setWeather({ rain: 0, snow: 0, mist: 0 }); })()");
  for (let n = 1; n <= 9; n++) for (const hour of [11, 23]) {
    const reacts = await tab.eval<React[]>(`(() => { mythicMasters.director.cut(); const w = mythicMasters.world; w.setHour(${hour}); if (w.state().city?.n !== ${n}) { w.leaveCity(); w.enterCity(${n}); } w.standCity(0, -2, 0); return w.state().city.street.reacts; })()`);
    for (const [i, t] of reacts.entries()) {
      // birds roost after dark, and a shutter only closes on a lit window
      if ((t.kind === "birds" && hour === 23) || (t.kind === "shutter" && hour === 11)) continue;
      const near = t.kind === "shutter" ? [6.5, 5.5, 4.5, 3.4] : [3, 2.3, 1.8, 1.3];
      await tab.eval(`(() => { const w = mythicMasters.world; for (const d of ${JSON.stringify(near)}) for (let a = 0; a < 16; a++) { const q = a * 0.3927; if (w.standCity(${t.x} - Math.sin(q) * d, ${t.z} + Math.cos(q) * d, ${t.kind === "shutter" ? 0 : t.y})) { w.faceCity(q); return; } } })()`);
      await Bun.sleep(450); // sleep: a frame or two to be noticed, and time enough to be in the air
      const now = await tab.eval<React[]>("mythicMasters.world.state().city.street.reacts");
      if (!now[i]!.off) still++;
      console.log(n, hour === 11 ? "day" : "night", t.kind, t.what, now[i]!.off ? "reacted" : "STAYED PUT");
      if (out) writeFileSync(join(out, `${n}-${hour}-${t.kind}${i}.jpg`), Buffer.from((await tab.call("Page.captureScreenshot", { format: "jpeg", quality: 80 })).data, "base64"));
    }
  }
  if (tab.noise.length) console.log("noise:", tab.noise.slice(0, 5));
} finally { chrome.stop(); vite.stop(); }
if (still) { console.log(`${still} stayed put`); process.exit(1); }

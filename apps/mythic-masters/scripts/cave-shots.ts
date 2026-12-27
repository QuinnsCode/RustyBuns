// Every chamber of the caves (src/world/caves.ts), and what each view costs to draw:
//   bun scripts/cave-shots.ts <outdir> [regions, e.g. 1,6] [--phone] [--hour 0-24] [--url http://...]
// One browser stands in each chamber's way in and looks across it, as you do when you walk in. Shots go to
// <outdir>/cave-<region>-<chamber>.jpg, one sheet a region (cave-<region>.jpg), and the costs to <outdir>/cost.json.
// The dungeons' are scripts/lock-shots.ts.
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { launchChrome, load, openTab, startVite } from "../../../scripts/chrome.ts";
import { num, obj } from "@rustybuns/util/guard";
import { CAVES, type P3 } from "../src/world/caves.ts";

const args = process.argv.slice(2), phone = args.includes("--phone"), after = (k: string) => { const i = args.indexOf(k); return i < 0 ? undefined : args[i + 1]; }, url = after("--url"), hour = after("--hour");
const [dir, only] = args.filter((a, i) => !a.startsWith("--") && args[i - 1] !== "--url" && args[i - 1] !== "--hour");
if (!dir) { console.error("usage: bun scripts/cave-shots.ts <outdir> [regions] [--phone] [--url http://...]"); process.exit(2); }
const out = resolve(dir), regions = only?.split(",").map(Number), caves = [...CAVES.values()].filter((c) => !regions || regions.includes(c.n)).sort((a, b) => a.n - b.n);
const Cost = obj({ calls: num(0, 1e6), triangles: num(0, 1e9), ms: num(0, 1e5) });
mkdirSync(out, { recursive: true });
const vite = url ? null : await startVite(resolve(import.meta.dir, "..")), { cdp, stop } = await launchChrome();
const costs: Record<string, ReturnType<typeof Cost>> = {};
try {
  const size = phone ? { w: 390, h: 844 } : { w: 1280, h: 720 }, tab = await openTab(cdp, size, phone), sheet = await openTab(cdp, { w: 1500, h: phone ? 1080 : 580 }, false);
  await load(cdp, tab, new URL("/?world=1&a=mothman", url ?? vite!.url).href, 2500);
  await tab.eval("(() => { mythicMasters.book.close(); mythicMasters.director.cut(); mythicMasters.world.peace(true); mythicMasters.journey.clearTo(1, 10); })()");
  for (const c of caves) {
    const shots: string[] = [], last = c.chambers.length - 1;
    const went = await tab.eval(`mythicMasters.world.leaveCave(); mythicMasters.world.enterCave(${JSON.stringify(c.id)})`);
    if (hour) await tab.eval(`mythicMasters.world.setHour(${Number(hour)})`);
    if (went !== true) throw new Error(`cave ${c.id}: could not go in`);
    for (const [k, h] of c.chambers.entries()) {
      // where you come in: the mouth's end, or the far end of the way down from the chamber before
      const way = k === 0 ? c.tunnels[0]! : c.tunnels.find((t) => t.kind !== "slope" && t.kind !== "mouth" && near(t.pts.at(-1)!, h) < h.r)!;
      const p = way.pts.at(-1)!;
      const got = await tab.eval(`(async () => {
        for (const b of document.querySelectorAll("button")) if (b.textContent.trim() === "Got it") b.click();
        mythicMasters.director.skip(); const w = mythicMasters.world, ok = w.standCave(${p.x}, ${p.z}); w.faceCave(${h.x}, ${h.z}); await new Promise((r) => setTimeout(r, 700));
        const ms = []; let was = performance.now(); for (let i = 0; i < 21; i++) await new Promise((r) => requestAnimationFrame((t) => { ms.push(t - was); was = t; r(); }));
        const f = mythicMasters.perf(); if (!ok) throw new Error("no floor there");
        return { calls: f.calls, triangles: f.triangles, ms: ms.sort((a, b) => a - b)[10] };
      })()`);
      const cost = Cost(got), shot = await tab.call("Page.captureScreenshot", { format: "jpeg", quality: 84 });
      shots.push(shot.data); writeFileSync(join(out, `cave-${c.n}-${k}.jpg`), Buffer.from(shot.data, "base64"));
      costs[`${c.n}-${k}`] = cost; console.log(c.n, `${k}${k === last ? " (deepest)" : ""}`, `${cost.calls} calls, ${Math.round(cost.triangles / 1000)}k triangles, ${cost.ms.toFixed(1)} ms`);
    }
    await tab.eval("mythicMasters.world.leaveCave()");
    const w = phone ? 245 : 495;
    await sheet.eval(`(async () => { document.body.style.cssText = "margin:0;background:#000;display:flex;flex-wrap:wrap;gap:4px"; document.body.innerHTML = ${JSON.stringify(shots.map((s) => `<img width=${w} src="data:image/jpeg;base64,${s}">`).join(""))}; await Promise.all([...document.images].map((i) => i.decode())); })()`);
    writeFileSync(join(out, `cave-${c.n}.jpg`), Buffer.from((await sheet.call("Page.captureScreenshot", { format: "jpeg", quality: 85 })).data, "base64"));
  }
  writeFileSync(join(out, "cost.json"), JSON.stringify(costs, null, 1));
} finally { stop(); vite?.stop(); }
function near(a: P3, b: { x: number; z: number }) { return Math.hypot(a.x - b.x, a.z - b.z); }

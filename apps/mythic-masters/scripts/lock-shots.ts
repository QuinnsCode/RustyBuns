// Every room of a lair's dungeon (src/world/locks.ts), as you stand in it: `bun scripts/lock-shots.ts <outdir> [regions, e.g. 1,4]
// [--phone] [--url http://...]`. One browser jumps from room to room, each as the shortest way would leave it, and stands
// at the start of the way on, so what shuts it is in the picture. Shots go to <outdir>/lock-<region>-<room>.jpg, with one sheet per region, lock-<region>.jpg.
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { launchChrome, load, openTab, startVite } from "../../../scripts/chrome.ts";
import { LOCKS } from "../src/world/locks.ts";

const args = process.argv.slice(2), phone = args.includes("--phone"), at = args.indexOf("--url"), url = at < 0 ? undefined : args[at + 1];
const [dir, only] = args.filter((a, i) => !a.startsWith("--") && (at < 0 || i !== at + 1));
if (!dir) { console.error("usage: bun scripts/lock-shots.ts <outdir> [regions] [--phone] [--url http://...]"); process.exit(2); }
const out = resolve(dir), regions = only ? only.split(",").map(Number) : [...LOCKS.keys()];
mkdirSync(out, { recursive: true });
const vite = url ? null : await startVite(resolve(import.meta.dir, "..")), { cdp, stop } = await launchChrome();
try {
  const size = phone ? { w: 390, h: 844 } : { w: 1280, h: 720 }, tab = await openTab(cdp, size, phone), sheet = await openTab(cdp, { w: 1500, h: phone ? 1080 : 580 }, false);
  await load(cdp, tab, new URL("/?world=1&a=mothman", url ?? vite!.url).href, 2500);
  await tab.eval("(() => { mythicMasters.book.close(); mythicMasters.director.cut(); mythicMasters.world.peace(true); mythicMasters.journey.clearTo(1, 10); })()");
  for (const n of regions) {
    const l = LOCKS.get(n)!, shots: string[] = [];
    await tab.eval(`mythicMasters.world.enterLock(${n})`);
    for (const [k, room] of l.rock.chambers.entries()) {
      const seen = await tab.eval(`(async () => {
        mythicMasters.director.cut();
        for (const b of document.querySelectorAll("button")) if (b.textContent.trim() === "Got it") b.click();
        const w = mythicMasters.world, ok = w.lockRoom(${k}); await new Promise((r) => setTimeout(r, 1500));
        const s = w.state().lock; if (!s) return "not in it";
        const [near, on] = s.way?.find((m) => m.by)?.by ?? [{ x: ${room.x}, z: ${room.z} }, s.door];
        w.standLock((near.x + ${room.x}) / 2, (near.z + ${room.z}) / 2); w.faceLock(on.x + (on.z - near.z) * 0.22, on.z - (on.x - near.x) * 0.22); await new Promise((r) => setTimeout(r, 1300));
        return JSON.stringify({ ok, room: s.room, state: s.state });
      })()`);
      const shot = await tab.call("Page.captureScreenshot", { format: "jpeg", quality: 82 });
      shots.push(shot.data); writeFileSync(join(out, `lock-${n}-${k}.jpg`), Buffer.from(shot.data, "base64"));
      console.log(n, k, seen);
    }
    await tab.eval("mythicMasters.world.leaveLock()");
    const w = phone ? 245 : 495;
    await sheet.eval(`(async () => { document.body.style.cssText = "margin:0;background:#000;display:flex;flex-wrap:wrap;gap:4px"; document.body.innerHTML = ${JSON.stringify(shots.map((s) => `<img width=${w} src="data:image/jpeg;base64,${s}">`).join(""))}; await Promise.all([...document.images].map((i) => i.decode())); })()`);
    writeFileSync(join(out, `lock-${n}.jpg`), Buffer.from((await sheet.call("Page.captureScreenshot", { format: "jpeg", quality: 85 })).data, "base64"));
  }
} finally { stop(); vite?.stop(); }

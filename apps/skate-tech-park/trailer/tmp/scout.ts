// scout.ts <shots.json>: one still per shot, the board put down there and the camera [right, up, back] of it facing `face` (or absolute `from`/`look`).
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { launchChrome, load, openTab, startVite, waitFor } from "../../../../scripts/chrome.ts";
type Shot = { name: string; park: string; at: { x: number; z: number; yaw: number; speed: number }; face?: number; cam?: number[]; from?: number[]; look?: number[]; fov?: number; wait?: number };
const shots: Shot[] = await Bun.file(process.argv[2]!).json(), dir = join(import.meta.dir, "../out/scout");
rmSync(dir, { recursive: true, force: true }); mkdirSync(dir, { recursive: true });
const site = await startVite(join(import.meta.dir, "../..")), { cdp, stop } = await launchChrome(["--mute-audio", "--window-size=1920,1200"]);
try {
  for (const park of new Set(shots.map((s) => s.park))) {
    const tab = await openTab(cdp, { w: 1280, h: 720 });
    await load(cdp, tab, new URL(`?level=${park}&quality=high&nosweep`, site.url).href, 1500);
    await waitFor(tab, "the game", "!!window.skateTechPark");
    for (let k = 0; k < 60 && tab.pending.size; k++) await Bun.sleep(250);
    await tab.eval(`(() => { const s = document.createElement("style"); s.textContent = "body > *:not(#view) { display: none !important }"; document.head.append(s); window.f = skateTechPark.film(); window.ms = performance.now(); })()`);
    for (const s of shots.filter((q) => q.park === park)) {
      await tab.eval(`(() => { const s = ${JSON.stringify(s)}; f.put(s.at, ms);
        const cam = () => { if (s.from) return { from: s.from, at: s.look, fov: s.fov ?? 55, roll: 0 }; const b = f.state(), [r, u, k] = s.cam, X = Math.sin(s.face), Z = Math.cos(s.face), y = Math.max(b.y, f.level.height(b.x - Z * r - X * k, b.z + X * r - Z * k)); return { from: [b.x - Z * r - X * k, y + u, b.z + X * r - Z * k], at: [b.x + X * 10, b.y + 1.6, b.z + Z * 10], fov: s.fov ?? 58, roll: 0 }; };
        for (let k = 0; k < Math.round((s.wait ?? 0.4) * 30); k++) f.draw(ms += 33.33, cam()); const c = cam(); for (let k = 0; k < 40; k++) f.draw(ms, c); })()`);
      await Bun.sleep(300);
      const { data } = await tab.call("Page.captureScreenshot", { format: "jpeg", quality: 80 });
      writeFileSync(join(dir, `${s.name.replaceAll(" ", "-")}.jpg`), Buffer.from(data, "base64"));
    }
    await tab.close(); console.log("shot", park);
  }
} finally { stop(); site.stop(); }
process.exit(0);

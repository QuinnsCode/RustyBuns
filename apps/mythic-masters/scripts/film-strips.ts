// Film strips of the mythics' films (#8258), one frame every half second, for a judge to read a film on one page:
//   bun scripts/film-strips.ts <outdir> [id ...] [--part entrance|bind|loss] [--every 0.5] [--mobile]
// Writes <outdir>/<id>-<part>.jpg. Every frame is held (`mythicMasters.films.play(id, part, t)`), so a strip is the same
// each time. Films are shot two at a time, a tab each.
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { FILMED, filmed, PARTS, secondsOf } from "../src/films/script.ts";
import { launchChrome, load, openTab, startVite, waitFor } from "../../../scripts/chrome.ts";

const args = process.argv.slice(2), flag = (name: string) => { const i = args.indexOf(name); return i < 0 ? undefined : args.splice(i, 2)[1]; };
const every = Number(flag("--every") ?? 0.5), only = flag("--part"), phone = args.includes("--mobile"), [dir, ...named] = args.filter((a) => !a.startsWith("--"));
if (!dir) { console.error("usage: bun scripts/film-strips.ts <outdir> [id ...] [--part entrance|bind|loss] [--every 0.5] [--mobile]"); process.exit(2); }
const out = resolve(dir), size = phone ? { w: 390, h: 844 } : { w: 960, h: 540 }, across = phone ? 8 : 3, wide = phone ? 128 : 341, parts = PARTS.filter((p) => !only || p === only);
mkdirSync(out, { recursive: true });
const films = named.length ? named.filter(filmed) : FILMED;
const vite = await startVite(resolve(import.meta.dir, "..")), { cdp, stop } = await launchChrome();
try {
  const lane = async () => {
    const tab = await openTab(cdp, size, false), sheet = await openTab(cdp, { w: across * wide, h: 200 }, false);
    await load(cdp, tab, `${vite.url}?a=hodag&b=squonk&watch=1&quality=high`, 1500);
    for (let id = films.shift(); id; id = films.shift()) for (const part of parts) {
      if (!await tab.eval<boolean>(`mythicMasters.films.play("${id}", "${part}", 0)`)) throw new Error(`${id}: its set didn't come up`);
      const frames: string[] = [], n = Math.floor(secondsOf(id, part) / every);
      for (let i = 0; i <= n; i++) {
        const t = Math.min(i * every + 0.02, secondsOf(id, part) - 0.05);
        await tab.eval(`mythicMasters.director.seek(${t})`);
        await waitFor(tab, `${id} ${part} at ${t}`, `Math.abs((mythicMasters.films.state().playing?.t ?? -9) - ${t}) < 0.01`);
        await tab.eval("new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)))");
        const { data } = await tab.call("Page.captureScreenshot", { format: "jpeg", quality: 80 });
        frames.push(`<figure><img src="data:image/jpeg;base64,${data}"><figcaption>${t.toFixed(1)}</figcaption></figure>`);
      }
      const high = Math.ceil(frames.length / across) * Math.round(wide * size.h / size.w);
      await sheet.eval(`document.body.style.cssText = "margin:0;background:#000"; document.body.innerHTML = ${JSON.stringify(`<style>body{display:grid;grid-template-columns:repeat(${across},${wide}px)}figure{margin:0;position:relative;line-height:0}img{width:${wide}px}figcaption{position:absolute;left:4px;top:8px;font:12px monospace;color:#fff}</style>${frames.join("")}`)}; Promise.all([...document.images].map((i) => i.decode())).then(() => 1)`);
      const shot = await sheet.call("Page.captureScreenshot", { format: "jpeg", quality: 82, captureBeyondViewport: true, clip: { x: 0, y: 0, width: across * wide, height: high, scale: 1 } });
      writeFileSync(join(out, `${id}-${part}.jpg`), Buffer.from(shot.data, "base64"));
      console.log(`${id}-${part}.jpg  ${frames.length} frames`);
    }
    await tab.close(); await sheet.close();
  };
  await Promise.all([lane(), lane()]);
} finally { stop(); vite.stop(); }

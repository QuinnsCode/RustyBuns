// Film strips of the mythics' films (#8258), one frame every half second, for a judge to read a film on one page:
//   bun scripts/film-strips.ts <outdir> [id ...] [--part entrance|bind|loss] [--every 0.5] [--mobile]
//   bun scripts/film-strips.ts <outdir> --met [id ...] [--every 0.5] [--mobile] [--stills]
// `--stills` keeps every frame as well, <name>-<seconds>.jpg, for a storyboard.
// `--met` shoots how every other creature comes in (src/entrances.ts), each in a fight of its own.
// Writes <outdir>/<id>-<part>.jpg. Every frame is held (`mythicMasters.films.play(id, part, t)`), so a strip is the same
// each time. Films are shot two at a time, a tab each.
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { ENTRANCES, entranceSeconds } from "../src/entrances.ts";
import { partsOf, secondsOf, STARS, type Part, type Star } from "../src/films/script.ts";
import { creature } from "../src/roster.ts";
import { REGIONS } from "../src/regions.ts";
import { launchChrome, load, openTab, startVite, waitFor } from "../../../scripts/chrome.ts";

const args = process.argv.slice(2), flag = (name: string) => { const i = args.indexOf(name); return i < 0 ? undefined : args.splice(i, 2)[1]; };
const every = Number(flag("--every") ?? 0.5), only = flag("--part"), phone = args.includes("--mobile"), met = args.includes("--met"), stills = args.includes("--stills"), [dir, ...named] = args.filter((a) => !a.startsWith("--"));
if (!dir) { console.error("usage: bun scripts/film-strips.ts <outdir> [id ...] [--part entrance|bind|loss] [--every 0.5] [--mobile]"); process.exit(2); }
const out = resolve(dir), size = phone ? { w: 390, h: 844 } : { w: 960, h: 540 }, across = phone ? 8 : 3, wide = phone ? 128 : 341;
mkdirSync(out, { recursive: true });
/** One strip: its file's name, how long it runs, and what puts it on the page (true once it is up). */
interface Strip { name: string; seconds: number; up: string; at: string }
const ofFilm = (id: Star, part: Part): Strip => ({ name: `${id}-${part}`, seconds: secondsOf(id, part), up: `mythicMasters.films.play("${id}", "${part}", 0)`, at: "mythicMasters.films.state().playing?.t" });
/** A creature's own country when its ring is built, the pines when it isn't. */
const home = (id: string) => { const r = REGIONS[creature(id).region - 1]; return r?.skin ? r.id : "pine-barrens"; };
const ofMeeting = (id: string): Strip => ({ name: `${id}-met`, seconds: entranceSeconds(id), at: "mythicMasters.director.state().enter?.t",
  up: `(async () => { mythicMasters.start("hodag", "${id}", "${home(id)}"); for (let i = 0; i < 300 && !mythicMasters.director.dressed(); i++) await new Promise((ok) => setTimeout(ok, 50)); const up = mythicMasters.director.entrance() > 0; mythicMasters.director.pause(); return up; })()` });
const wanted = (id: string) => !named.length || named.includes(id);
const strips = met ? Object.keys(ENTRANCES).filter(wanted).map(ofMeeting) : STARS.filter(wanted).flatMap((id) => partsOf(id).filter((p) => !only || p === only).map((p) => ofFilm(id, p)));
const vite = await startVite(resolve(import.meta.dir, "..")), { cdp, stop } = await launchChrome();
try {
  const lane = async () => {
    const tab = await openTab(cdp, size, false), sheet = await openTab(cdp, { w: across * wide, h: 200 }, false);
    await load(cdp, tab, `${vite.url}?a=hodag&b=squonk&watch=1&quality=high`, 1500);
    for (let strip = strips.shift(); strip; strip = strips.shift()) {
      const { name, seconds, up, at } = strip;
      if (!await tab.eval<boolean>(up)) throw new Error(`${name}: its set didn't come up`);
      const frames: string[] = [], n = Math.floor(seconds / every);
      for (let i = 0; i <= n; i++) {
        const t = Math.min(i * every + 0.02, seconds - 0.05);
        // a body in the ring is on springs: walk it up to the frame, thirty steps a second, as play would
        if (met && i) await tab.eval(`(async () => { for (let t = ${t - every}; t < ${t}; t += 1 / 30) { mythicMasters.director.seek(t); await new Promise(requestAnimationFrame); } })()`);
        await tab.eval(`mythicMasters.director.seek(${t})`);
        await waitFor(tab, `${name} at ${t}`, `Math.abs((${at} ?? -9) - ${t}) < 0.01`);
        await tab.eval("new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)))");
        const { data } = await tab.call("Page.captureScreenshot", { format: "jpeg", quality: 80 });
        if (stills) writeFileSync(join(out, `${name}-${t.toFixed(1)}.jpg`), Buffer.from(data, "base64"));
        frames.push(`<figure><img src="data:image/jpeg;base64,${data}"><figcaption>${t.toFixed(1)}</figcaption></figure>`);
      }
      const high = Math.ceil(frames.length / across) * Math.round(wide * size.h / size.w);
      await sheet.eval(`document.body.style.cssText = "margin:0;background:#000"; document.body.innerHTML = ${JSON.stringify(`<style>body{display:grid;grid-template-columns:repeat(${across},${wide}px)}figure{margin:0;position:relative;line-height:0}img{width:${wide}px}figcaption{position:absolute;left:4px;top:8px;font:12px monospace;color:#fff}</style>${frames.join("")}`)}; Promise.all([...document.images].map((i) => i.decode())).then(() => 1)`);
      const shot = await sheet.call("Page.captureScreenshot", { format: "jpeg", quality: 82, captureBeyondViewport: true, clip: { x: 0, y: 0, width: across * wide, height: high, scale: 1 } });
      writeFileSync(join(out, `${name}.jpg`), Buffer.from(shot.data, "base64"));
      console.log(`${name}.jpg  ${frames.length} frames`);
    }
    await tab.close(); await sheet.close();
  };
  await Promise.all([lane(), lane()]);
} finally { stop(); vite.stop(); }

// Shoots the trailer: opens the game on its own dev server, hands its world to stage.ts, steps the film one frame at a
// time in headless Chrome, makes the score and puts them together as out/park-hide-seek-trailer.mp4 (1080p, 30 fps).
//   bun apps/park-hide-seek/trailer/shoot.ts                 the whole film
//   bun apps/park-hide-seek/trailer/shoot.ts --stills        the middle of every shot, and out/sheet.jpg of them all
//   bun apps/park-hide-seek/trailer/shoot.ts --at 1,2.5,27   just these seconds
//   bun apps/park-hide-seek/trailer/shoot.ts --frames        every frame into out/frames, joined into nothing (no ffmpeg needed)
//   FILM_FRAMES=<folder> bun .../shoot.ts                    joins frames another Mac shot with --frames, opening no browser
// To put it on eqosys too, run `bun scripts/trailers.ts park-hide-seek/trailer` at the repo root, which runs this first.
import { mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { launchChrome, load, openTab, startVite, waitFor, type Tab } from "../../../scripts/chrome.ts";
import film from "./film.json";
import { score } from "./score.ts";
import { TIMELINE as T } from "./timeline.ts";

const dir = import.meta.dir, out = join(dir, "out"), shot = process.env.FILM_FRAMES, frames = shot ?? join(out, "frames");
const args = process.argv.slice(2), at = args.indexOf("--at");
let sum = 0;
const middles = film.takes.map((t) => (sum += t.seconds) - t.seconds / 2);
const some = at >= 0 ? args[at + 1]!.split(",").map(Number) : args.includes("--stills") ? middles : null;
const times = some ?? Array.from({ length: T.length * T.fps }, (_, i) => i / T.fps);

async function shootFrames(): Promise<void> {
  rmSync(frames, { recursive: true, force: true }); mkdirSync(frames, { recursive: true });
  /** The film in stretches, each starting on a cut (stage.ts settles every shot afresh), so a few tabs of the one Chrome can share it. */
  const TABS = some ? 1 : 4, stretch = (t: number) => { const k = middles.findLastIndex((m, i) => t >= m - film.takes[i]!.seconds / 2 - 1e-6); return Math.floor((k / middles.length) * TABS); };
  const site = await startVite(join(dir, "..")), { cdp, stop } = await launchChrome(["--mute-audio"]);
  try {
    const t0 = performance.now();
    let done = 0;
    const tabs: Tab[] = [];
    // Opened one after another, as each fetches the parks; drawn side by side.
    for (let k = 0; k < TABS; k++) {
      const tab = await openTab(cdp, { w: 1920, h: 1080 });
      await load(cdp, tab, new URL("?quality=high", site.url).href, 1500);
      await waitFor(tab, "the game", "!!window.parkHideSeek");
      await tab.eval(`import("/trailer/stage.ts").then(async (m) => { window.filmFrame = await m.mount(parkHideSeek.film(), parkHideSeek.filmHud); })`);
      tabs.push(tab);
    }
    await Promise.all(tabs.map(async (tab, k) => {
      for (const [i, t] of times.entries()) {
        if (TABS > 1 && stretch(t) !== k) continue;
        await tab.eval(`filmFrame(${t})`);
        const { data } = await tab.call("Page.captureScreenshot", { format: "jpeg", quality: 93 });
        writeFileSync(join(frames, `${String(i).padStart(5, "0")}.jpg`), Buffer.from(data, "base64"));
        if (++done % 150 === 0) console.log(`${done} of ${times.length} frames, ${((performance.now() - t0) / 1000).toFixed(0)} s`);
      }
      if (tab.noise.length) console.log(tab.noise.slice(0, 5).join("\n"));
    }));
  } finally { stop(); site.stop(); }
}
if (!shot) await shootFrames();
else {
  const n = readdirSync(frames).filter((f) => /^\d{5}\.jpg$/.test(f)).length;
  if (n !== times.length) throw new Error(`${frames} has ${n} frames, the film has ${times.length}`);
  mkdirSync(out, { recursive: true });
}
if (args.includes("--frames")) { console.log(`${times.length} frames in ${frames}`); process.exit(0); }
const pics = join(frames, "%05d.jpg");
if (some) {
  await Bun.$`ffmpeg -loglevel error -y -i ${pics} -vf ${`scale=340:-1,tile=3x${Math.ceil(some.length / 3)}`} -frames:v 1 -q:v 3 ${join(out, "sheet.jpg")}`;
  console.log(join(out, "sheet.jpg"));
} else {
  score(join(out, "score.wav"));
  const file = join(out, "park-hide-seek-trailer.mp4");
  await Bun.$`ffmpeg -loglevel error -y -framerate ${T.fps} -i ${pics} -i ${join(out, "score.wav")} -c:v libx264 -preset veryfast -crf 19 -maxrate 10M -bufsize 20M -pix_fmt yuv420p -c:a aac -b:a 192k -shortest -movflags +faststart ${file}`;
  console.log(file);
}

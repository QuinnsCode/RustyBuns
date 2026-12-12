// Shoots the trailer: serves film.html, steps it one frame at a time in headless Chrome, writes the frames, makes the score,
// and puts them together as out/coffee-lamp-trailer.mp4 (1080p, 30 fps).
//   bun apps/coffeelamp/trailer/shoot.ts            the whole film
//   bun apps/coffeelamp/trailer/shoot.ts --stills   six frames across it, to check the look first
import { launchChrome, load, openTab } from "../../../scripts/chrome.ts";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { TIMELINE as T } from "./timeline.ts";

const dir = import.meta.dir, out = `${dir}/out`, frames = `${out}/frames`;
const stills = process.argv.includes("--stills");
const server = Bun.serve({ port: 0, fetch: (req) => {
  const path = new URL(req.url).pathname;
  return path === "/timeline.json" ? Response.json(T) : new Response(Bun.file(`${dir}/film.html`), { headers: { "content-type": "text/html" } });
} });
rmSync(frames, { recursive: true, force: true }); mkdirSync(frames, { recursive: true });
const { cdp, stop } = await launchChrome();
try {
  const tab = await openTab(cdp, { w: 1920, h: 1080 });
  await load(cdp, tab, `http://localhost:${server.port}/?shoot`, 1500);
  await tab.eval("window.ready");
  const times = stills ? [2, 9, 16, 23, 31, 41] : Array.from({ length: T.length * T.fps }, (_, i) => i / T.fps);
  const t0 = performance.now();
  for (const [i, t] of times.entries()) {
    await tab.eval(`frame(${t})`);
    const { data } = await tab.call("Page.captureScreenshot", { format: "jpeg", quality: 93 });
    writeFileSync(`${frames}/${String(i).padStart(5, "0")}.jpg`, Buffer.from(data, "base64"));
    if (i % 150 === 0) console.log(`frame ${i}/${times.length}, ${((performance.now() - t0) / 1000).toFixed(0)}s`);
  }
  if (tab.noise.length) console.log(tab.noise.slice(0, 5).join("\n"));
} finally { stop(); server.stop(); }
if (!stills) {
  await Bun.$`bun ${dir}/score.ts`;
  await Bun.$`ffmpeg -loglevel error -y -framerate ${T.fps} -i ${frames}/%05d.jpg -i ${out}/score.wav -c:v libx264 -preset slow -crf 20 -maxrate 6M -bufsize 12M -pix_fmt yuv420p -c:a aac -b:a 256k -shortest -movflags +faststart ${out}/coffee-lamp-trailer.mp4`;
  console.log(`${out}/coffee-lamp-trailer.mp4`);
}

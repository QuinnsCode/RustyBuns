// The opening film as a picture-only video, lettering and all: `bun scripts/film-clip.ts <out.mp4>`. Needs ffmpeg.
// FROM=0 TO=<its end> are seconds, FPS=24, SIZE=1280x720. Every frame is drawn at its own second, so a slow Mac makes a slow
// render, not a jerky film. SHEET=0.5 writes a JPEG every half second into the folder <out> instead, to look through.
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { launchChrome, load, openTab, startVite, until } from "../../../scripts/chrome.ts";

const out = resolve(process.argv[2] ?? "film.mp4"), env = (k: string, or: number) => Number(process.env[k] ?? or);
const from = env("FROM", 0), every = env("SHEET", 0), fps = env("FPS", 24), step = every || 1 / fps;
const [w = 1280, h = 720] = (process.env.SIZE ?? "1280x720").split("x").map(Number);
if (every) mkdirSync(out, { recursive: true });
const [chrome, vite] = await Promise.all([launchChrome(), startVite(resolve(import.meta.dir, ".."))]);
try {
  const tab = await openTab(chrome.cdp, { w, h });
  await load(chrome.cdp, tab, new URL(`/film.html?play=0&fine=${process.env.FINE ?? 1.5}`, vite.url).href, 200);
  await until(tab, "document.documentElement.dataset.ready === '1'", "the film built", 90_000);
  const to = env("TO", Number(await tab.eval("window.film.total")));
  const mp4 = every ? undefined : Bun.spawn(["ffmpeg", "-v", "error", "-y", "-f", "image2pipe", "-framerate", String(fps), "-c:v", "mjpeg", "-i", "-", "-c:v", "libx264", "-crf", "20", "-pix_fmt", "yuv420p", "-movflags", "+faststart", out], { stdin: "pipe", stderr: "inherit" });
  const t0 = performance.now(), n = Math.round((to - from) / step);
  for (let i = 0; i < n; i++) {
    const t = from + i * step;
    await tab.eval(`(window.film.seek(${t}), 0)`);
    const { data } = await tab.call("Page.captureScreenshot", { format: "jpeg", quality: 92 }), jpg = Buffer.from(data, "base64");
    if (mp4) mp4.stdin.write(jpg), await mp4.stdin.flush();
    else writeFileSync(join(out, `${t.toFixed(2).padStart(5, "0")}.jpg`), jpg);
  }
  if (mp4) { mp4.stdin.end(); if (await mp4.exited) throw new Error("ffmpeg failed"); }
  console.log(`${n} frames, ${Math.round((performance.now() - t0) / n)} ms each`, tab.noise.join("\n  "));
} finally {
  chrome.stop(); vite.stop();
}
// A pipe to ffmpeg can hold the process open after everything has stopped.
process.exit(0);

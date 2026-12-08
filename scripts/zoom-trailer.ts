// The Quantum to stage trailer (#7534): both cuts of one slow zoom, rendered from the scene list in
// apps/fm-daw/src/tour/trailer/scenes.ts. A sibling of scripts/trailers.ts (its ffmpeg helper, its Chrome):
//
//   1. Score: the cut's project (trailer/score.ts) played offline by fm-daw's own TS engine (renderProject), to a WAV.
//   2. Picture: fm-daw's dev server, /trailer.html?cut=<id> in headless Chrome, stepped one frame at a time
//      (window.__trailer.frame(t)) and screenshotted, so a slow machine still gets every frame.
//   3. Joined by ffmpeg into apps/fm-daw/public/tour/trailer/quantum-<id>.mp4 with a poster (.jpg) beside it, and a
//      contact sheet (a frame every 2 s) in ~/.cache/rustybuns-trailers/quantum/<id>-sheet.jpg to check it by eye.
//
//   bun scripts/zoom-trailer.ts              both cuts
//   bun scripts/zoom-trailer.ts out          just the lead cut (out or in)
//   bun scripts/zoom-trailer.ts --audio-only write only the scores, to <cache>/<id>.wav (listen before shooting)
//
// macOS or Linux with ffmpeg (libx264, aac) on the PATH.
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { launchChrome, load, openTab, until } from "./chrome.ts";
import { serve } from "./card-shots.ts";
import { help } from "./help.ts";
import { ff } from "./trailers.ts";
import { TsEngine } from "../apps/fm-daw/src/engine/engine.ts";
import { renderProject } from "../apps/fm-daw/src/engine/offline.ts";
import { encodeWav } from "../apps/fm-daw/src/engine/wav.ts";
import { CUTS, cutSeconds, seconds, type Cut } from "../apps/fm-daw/src/tour/trailer/scenes.ts";
import { score } from "../apps/fm-daw/src/tour/trailer/score.ts";

const root = resolve(import.meta.dir, "..");
const cache = join(homedir(), ".cache/rustybuns-trailers/quantum");
const outDir = join(root, "apps/fm-daw/public/tour/trailer");
const W = 960, H = 540, FPS = 30, SR = 48000;

/** The cut's score as a WAV: the engine's mix, brought up to -1 dB at its loudest, faded out over its last 2 s. */
export function renderScore(cut: Cut, file: string): { secs: number; peak: number } {
  const secs = cutSeconds(cut), out = renderProject(new TsEngine(SR), score(cut), SR, secs, 0.5);
  let peak = 0;
  for (const x of out) peak = Math.max(peak, Math.abs(x));
  const k = peak > 0 ? 0.89 / peak : 1, frames = out.length >> 1, fade = 2 * SR;
  for (let f = 0; f < frames; f++) {
    const g = k * Math.min(1, (frames - f) / fade);
    out[f * 2]! *= g; out[f * 2 + 1]! *= g;
  }
  writeFileSync(file, encodeWav(out, SR));
  return { secs, peak };
}

if (import.meta.main) {
  help(import.meta.path);
  const argv = process.argv.slice(2), audioOnly = argv.includes("--audio-only");
  const want = argv.filter((a) => !a.startsWith("-"));
  const bad = want.filter((a) => !(a in CUTS));
  if (bad.length) { console.error(`no cut ${bad.join(", ")}: the cuts are ${Object.keys(CUTS).join(", ")}`); process.exit(2); }
  const cuts = Object.values(CUTS).filter((c) => !want.length || want.includes(c.id));
  mkdirSync(cache, { recursive: true });
  const report: string[] = [];
  for (const cut of cuts) {
    const wav = join(cache, `${cut.id}.wav`), { secs, peak } = renderScore(cut, wav);
    report.push(`score ${cut.id}: ${secs.toFixed(1)} s, engine peak ${peak.toFixed(2)} → ${wav}`);
  }
  if (!audioOnly) {
    // a long run: keep a Mac from sleeping under it (a sleeping Mac leaves a screenshot unanswered), until this script exits
    if (process.platform === "darwin") Bun.spawn(["caffeinate", "-i", "-w", String(process.pid)], { stdout: "ignore", stderr: "ignore" });
    const server = await serve("fm-daw");
    const { cdp, stop } = await launchChrome(["--mute-audio"]);
    try {
      mkdirSync(outDir, { recursive: true });
      for (const cut of cuts) {
        const tab = await openTab(cdp, { w: W, h: H });
        const dir = join(cache, `${cut.id}.frames`);
        rmSync(dir, { recursive: true, force: true });
        mkdirSync(dir, { recursive: true });
        try {
          await load(cdp, tab, new URL(`trailer.html?cut=${cut.id}`, server.url).href, 1500, 120_000);
          await until(tab, "window.__trailer?.ready === true", "the trailer page", 60_000);
          const n = Math.ceil(cutSeconds(cut) * FPS), t0 = Date.now();
          for (let i = 0; i < n; i++) {
            await tab.eval(`window.__trailer.frame(${(i / FPS).toFixed(4)})`);
            const snap = () => tab.call("Page.captureScreenshot", { format: "jpeg", quality: 92 });
            const shot = await snap().catch(snap); // once more if Chrome missed one
            writeFileSync(join(dir, `${String(i).padStart(5, "0")}.jpg`), Buffer.from(shot.data, "base64"));
            if (i % (FPS * 10) === 0) console.log(`  ${cut.id}: ${(i / FPS).toFixed(0)} s of ${(n / FPS).toFixed(0)}`);
          }
          if (tab.noise.length) report.push(`noise ${cut.id}: ${tab.noise.slice(0, 3).join(" | ")}`);
          const file = join(outDir, `quantum-${cut.id}.mp4`);
          ff(["-framerate", String(FPS), "-i", join(dir, "%05d.jpg"), "-i", join(cache, `${cut.id}.wav`), "-vf", "scale=854:480", "-c:v", "libx264", "-crf", "31", "-preset", "slow",
            "-profile:v", "high", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "96k", "-shortest", "-movflags", "+faststart", file]);
          // the poster: the first layer, once the title card has gone
          ff(["-ss", (seconds(cut.intro) + 2).toFixed(2), "-i", file, "-frames:v", "1", "-q:v", "4", file.replace(/\.mp4$/, ".jpg")]);
          ff(["-i", file, "-vf", `fps=0.5,scale=320:-1,tile=6x${Math.ceil(cutSeconds(cut) / 12)}`, "-frames:v", "1", "-q:v", "4", join(cache, `${cut.id}-sheet.jpg`)]);
          rmSync(dir, { recursive: true, force: true });
          report.push(`ok ${file.replace(root + "/", "")}: ${cutSeconds(cut).toFixed(1)} s, ${(Bun.file(file).size / 1024 / 1024).toFixed(1)} MB, ${n} frames in ${((Date.now() - t0) / 1000).toFixed(0)} s; sheet ${join(cache, `${cut.id}-sheet.jpg`)}`);
        } finally { await tab.close(); }
      }
    } finally { stop(); server.stop(); }
  }
  console.log(report.join("\n"));
}

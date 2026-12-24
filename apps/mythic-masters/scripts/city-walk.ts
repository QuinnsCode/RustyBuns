// A city on film: `bun scripts/city-walk.ts <outdir> [--n 6] [--hours 12,18.4,23] [--seconds 24] [--app <dir>]` runs up the
// middle of the city from its gate with the real keys, once at each hour, and leaves an mp4 of each. `--app` is another
// checkout's game: the before of a before and after. Prints how far it got and the frame rate it kept.
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { launchChrome, load, openTab, startVite, waitFor } from "../../../scripts/chrome.ts";

const argv = process.argv.slice(2), opt = (k: string, or: string) => { const i = argv.indexOf(k); return i < 0 ? or : argv[i + 1] ?? or; };
const out = resolve(argv[0] ?? "city-walk"), app = resolve(opt("--app", join(import.meta.dir, ".."))), n = Number(opt("--n", "6")), seconds = Number(opt("--seconds", "24"));
mkdirSync(out, { recursive: true });
const [vite, chrome] = await Promise.all([startVite(app), launchChrome()]);
try {
  const tab = await openTab(chrome.cdp, { w: 1280, h: 720 }, false);
  await load(chrome.cdp, tab, `${vite.url}?world=1&a=hodag`, 1500);
  await waitFor(tab, "the world", "!!mythicMasters.world.state()", 60_000);
  await tab.eval(`(() => { mythicMasters.journey.state().party[0].id = 'jersey-devil'; mythicMasters.world.enter(); mythicMasters.director.skip(); const w = mythicMasters.world; w.peace(true); for (let k = 1; k < 9; k++) w.beat(k); w.setWeather({ rain: 0, snow: 0, mist: 0 }); })()`);
  for (const hour of opt("--hours", "12,18.4,23").split(",").map(Number)) {
    const film = await tab.eval<{ data: string; z: number; fps: number }>(`(async () => {
      const w = mythicMasters.world, wait = (ms) => new Promise((r) => setTimeout(r, ms)), key = (type, code, k) => window.dispatchEvent(new KeyboardEvent(type, { code, key: k, bubbles: true }));
      mythicMasters.director.cut(); w.leaveCity(); w.setHour(${hour}); w.enterCity(${n}); w.faceCity(0); w.standCity(0, -2, 0); await wait(1500);
      const canvas = [...document.querySelectorAll("canvas")].sort((a, b) => b.clientWidth - a.clientWidth)[0], rec = new MediaRecorder(canvas.captureStream(30), { mimeType: "video/webm;codecs=vp9", videoBitsPerSecond: 9e6 }), parts = [];
      rec.ondataavailable = (e) => parts.push(e.data); let frames = 0, on = true; const count = () => { frames++; if (on) requestAnimationFrame(count); }; requestAnimationFrame(count);
      rec.start(); const t0 = performance.now(); key("keydown", "ShiftLeft", "Shift"); key("keydown", "KeyW", "w");
      await wait(${seconds} * 1000); key("keyup", "KeyW", "w"); key("keyup", "ShiftLeft", "Shift"); on = false; const fps = frames / ((performance.now() - t0) / 1000);
      await new Promise((r) => { rec.onstop = r; rec.stop(); }); const bytes = new Uint8Array(await new Blob(parts).arrayBuffer()); let s = ""; for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode(...bytes.subarray(i, i + 32768));
      return { data: btoa(s), z: w.state().city?.z ?? 0, fps };
    })()`);
    const webm = join(out, `${n}-${hour}.webm`); writeFileSync(webm, Buffer.from(film.data, "base64"));
    const made = Bun.spawnSync(["ffmpeg", "-v", "error", "-y", "-i", webm, "-r", "30", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "24", "-movflags", "+faststart", join(out, `${n}-${hour}.mp4`)]);
    if (made.success) rmSync(webm); else console.log("no mp4, the webm is kept:", made.stderr.toString().slice(0, 200));
    console.log(`${n} at ${hour}: walked to z ${film.z.toFixed(0)}, ${film.fps.toFixed(0)} frames a second`);
  }
  if (tab.noise.length) console.log("noise:", tab.noise.slice(0, 5));
} finally { chrome.stop(); vite.stop(); }

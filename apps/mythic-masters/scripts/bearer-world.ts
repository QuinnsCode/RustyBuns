// You in the running game: `bun scripts/bearer-world.ts <outdir> <look> [--phone] [--clean]` runs down the Pine Barrens trail by day, at night and in
// mist in the look `?bearer=` names, takes a picture from the game's own camera, and says what a frame costs. `--clean`: only the
// world, at twice the pixels, for a picture somebody is asked to choose from.
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { launchChrome, load, openTab, startVite, waitFor } from "../../../scripts/chrome.ts";
import { pointAt, TRAILS } from "../src/world/trail.ts";
const [dir = "bearer-world", look = "coat"] = process.argv.slice(2).filter((a) => !a.startsWith("--")), phone = process.argv.includes("--phone"), clean = process.argv.includes("--clean"), out = resolve(dir);
mkdirSync(out, { recursive: true });
const [vite, chrome] = await Promise.all([startVite(join(import.meta.dir, "..")), launchChrome()]);
try {
  const tab = await openTab(chrome.cdp, phone ? { w: 390, h: 844 } : { w: 1280, h: 800 }, phone), t = TRAILS.get(1)!;
  await load(chrome.cdp, tab, `${vite.url}?world=1&a=hodag&bearer=${look}`, 1500);
  await waitFor(tab, "the world", "!!mythicMasters.world.state()", 60_000);
  await tab.eval(`(() => { mythicMasters.world.enter(); mythicMasters.director.skip(); const w = mythicMasters.world; w.peace(true); w.beat(1); mythicMasters.guides(false); })()`);
  if (clean) {
    await tab.call("Emulation.setDeviceMetricsOverride", { width: 1280, height: 800, deviceScaleFactor: 2, mobile: false });
    await tab.eval(`(() => { const st = document.createElement("style"); st.textContent = "body * { visibility: hidden !important } canvas.shot { visibility: visible !important }"; document.head.append(st); [...document.querySelectorAll("canvas")].sort((a, b) => b.width * b.height - a.width * a.height)[0].classList.add("shot"); })()`);
  }
  // each further on than the last, so your beasts come up behind you and not into the picture
  for (const [name, hour, mist, from] of [["day", 11, 0, 140], ["night", 23, 0, 230], ["mist", 8.5, 1, 320]] as const) {
    const a = pointAt(t, from), b = pointAt(t, from + 60);
    await tab.eval(`(() => { const w = mythicMasters.world; mythicMasters.hold(null); w.setWeather({ rain: 0, snow: 0, mist: ${mist} }); w.setHour(${hour}); mythicMasters.director.cut(); w.teleport(${a.x}, ${a.z}); w.face(${b.x}, ${b.z}); })()`);
    await waitFor(tab, "the ground", "(() => { const s = mythicMasters.world.state(); mythicMasters.director.cut(); return !s.shot && !s.rising.length && !s.ground.patches.dirty.some(Boolean) && s.far > 0 && (!s.props || s.props.ready); })()", 60_000);
    await Bun.sleep(1200); // sleep: the camera eases to its place
    await tab.eval(`mythicMasters.hold(["KeyW"])`); await Bun.sleep(700); // sleep: into their stride
    const s = await tab.call("Page.captureScreenshot", { format: "jpeg", quality: 90 }); writeFileSync(join(out, `${look}-${name}${phone ? "-phone" : ""}.jpg`), Buffer.from(s.data, "base64"));
    const cost = await tab.eval<object>(`new Promise((ok) => { setTimeout(() => ok({ slow: f.length }), 9000); const f = []; let last = 0; const step = (n) => { if (last) f.push(n - last); last = n; if (f.length < 120) requestAnimationFrame(step); else { f.sort((x, y) => x - y); const { calls, triangles } = mythicMasters.perf(); ok({ p50: +f[60].toFixed(1), p95: +f[114].toFixed(1), calls, triangles }); } }; requestAnimationFrame(step); })`);
    console.log(look, name, JSON.stringify(cost));
  }
  if (tab.noise.length) console.log("noise:", tab.noise.slice(0, 5));
} finally { chrome.stop(); vite.stop(); }

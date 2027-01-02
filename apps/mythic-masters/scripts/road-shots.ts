// The Second Opinion in the running game: `bun scripts/road-shots.ts <outdir> [1,2,...] [--phone]` walks up to
// each show on its own road, takes its picture as they start to talk, and says how long the frames took from the moment you came near (median, 95th, and the worst three).
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { launchChrome, load, openTab, startVite, waitFor } from "../../../scripts/chrome.ts";
import { CREW_K, crewSpot, OPINION } from "../src/road.ts";

const [dir = "road-shots", which] = process.argv.slice(2).filter((a) => !a.startsWith("--")), phone = process.argv.includes("--phone"), out = resolve(dir);
mkdirSync(out, { recursive: true });
const [vite, chrome] = await Promise.all([startVite(join(import.meta.dir, "..")), launchChrome()]);
try {
  const tab = await openTab(chrome.cdp, phone ? { w: 390, h: 844 } : { w: 1280, h: 720 }, phone);
  await load(chrome.cdp, tab, `${vite.url}?world=1&a=hodag`, 1500);
  await waitFor(tab, "the world", "!!mythicMasters.world.state()", 60_000);
  await tab.eval(`(() => { mythicMasters.journey.state().party[0].id = "jersey-devil"; mythicMasters.journey.state().party[0].xp = 20; mythicMasters.world.enter(); mythicMasters.director.skip(); const w = mythicMasters.world; w.peace(true); for (let n = 1; n < 9; n++) w.beat(n); w.setHour(10); })()`);
  for (const s of OPINION.shows.filter((o) => !which || which.split(",").map(Number).includes(o.n))) {
    await tab.eval(`mythicMasters.road.fought(8, false)`); // puts away the last page they opened
    const at = crewSpot(s.n, CREW_K); if (!at) { console.log(s.n, "no spot"); continue; }
    const back = 5, x = at.x + Math.sin(at.yaw + 0.25) * back, z = at.z + Math.cos(at.yaw + 0.25) * back;
    const stood = await tab.eval<boolean>(`(mythicMasters.director.cut(), mythicMasters.world.teleport(${x}, ${z}) && (mythicMasters.world.face(${at.x}, ${at.z}), true))`);
    await waitFor(tab, "the show", `mythicMasters.road.state().here.some((h) => h.id === "crew:${s.n}")`, 10_000);
    await waitFor(tab, "the ground", "(() => { const s = mythicMasters.world.state(); return !s.rising.length && !s.ground.patches.dirty.some(Boolean) && s.far > 0 && (!s.props || s.props.ready); })()", 60_000);
    const t = await tab.eval<object>(`new Promise((ok) => { const f = []; let last = 0; const step = (n) => { if (last) f.push(n - last); last = n; if (f.length < 300) requestAnimationFrame(step); else { f.sort((a, b) => a - b); const r = (x) => Math.round(x * 10) / 10; ok({ p50: r(f[150]), p95: r(f[285]), worst: f.slice(-3).map(r) }); } }; requestAnimationFrame(step); })`);
    const shot = await tab.call("Page.captureScreenshot", { format: "jpeg", quality: 86 }); writeFileSync(join(out, `${s.n}-${s.vehicle}${phone ? "-phone" : ""}.jpg`), Buffer.from(shot.data, "base64"));
    console.log(s.n, s.vehicle, stood ? "" : "couldn't stand there", JSON.stringify({ ...t, ...(await tab.eval<object>("(({ calls, triangles }) => ({ calls, triangles }))(mythicMasters.perf())")) }));
  }
  if (tab.noise.length) console.log("noise:", tab.noise.slice(0, 5));
} finally { chrome.stop(); vite.stop(); }

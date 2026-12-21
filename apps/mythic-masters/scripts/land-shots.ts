// The land, region by region: `bun scripts/land-shots.ts <outdir> [--label now] [--only 2,6] [--phone] [--app <dir>] [--extra]`.
// Stands on each playable region's trail and looks at the huge thing far off (landform.ts GIANTS), as <label>-<n>.jpg. The
// spots come from here, so `--app` (another checkout's apps/mythic-masters) shoots the same views of older land. `--extra`
// adds what only this land has: a lookout's view, a waterfall, an arch and a lake.
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { launchChrome, load, openTab, startVite } from "../../../scripts/chrome.ts";
import { TRAILS, WORLD } from "../src/world/trail.ts";
import { ARCHES, fallsOf, GIANTS, LAKES, landscape, LOOKOUTS } from "../src/world/landform.ts";
import { heightAt, ownerAt } from "../src/world/world.ts";

const argv = process.argv.slice(2), opt = (k: string) => { const i = argv.indexOf(k); return i < 0 ? undefined : argv[i + 1]; };
const out = resolve(argv[0] ?? "land-shots"), label = opt("--label") ?? "now", only = opt("--only")?.split(",").map(Number), phone = argv.includes("--phone");
mkdirSync(out, { recursive: true });
landscape(WORLD);
type At = { x: number; z: number };
const off = (p: At, q: At, d: number): At => { const l = Math.hypot(q.x - p.x, q.z - p.z) || 1; return { x: p.x + ((q.x - p.x) / l) * d, z: p.z + ((q.z - p.z) / l) * d }; };
const views: { name: string; n: number; at: At; to: At }[] = [];
for (const [n, t] of TRAILS) {
  if (only && !only.includes(n)) continue;
  const g = GIANTS.get(n)!;
  // The stone with an open view of the giant that it stands highest from.
  const see = (s: At) => [0, 2, 4, 6, 8, 10].some((k) => t.stones[k] === s) ? (heightAt(WORLD, g.x, g.z) - heightAt(WORLD, s.x, s.z)) / Math.hypot(g.x - s.x, g.z - s.z) : -1;
  const s = [...t.stones].sort((a, b) => see(b) - see(a))[0]!;
  views.push({ name: `${n}`, n, at: off(s, g, 30), to: g });
  if (!argv.includes("--extra")) continue;
  const add = (what: string, p: At | undefined, d: number) => { if (p) views.push({ name: `${n}-${what}`, n, at: off(p, s, d), to: p }); };
  const l = LOOKOUTS.find((q) => q.n === n);
  if (l) views.push({ name: `${n}-lookout`, n, at: l, to: g });
  add("hill", l, 170); add("falls", fallsOf(n)[0], 45); add("arch", ARCHES.find((a) => ownerAt(a.x, a.z) === n), 60);
  const lake = LAKES.find((q) => ownerAt(q.x, q.z) === n);
  add("lake", lake, (lake?.r ?? 0) * 1.3);
}
const vite = await startVite(resolve(opt("--app") ?? join(import.meta.dir, "..")));
const { cdp, stop } = await launchChrome();
try {
  const tab = await openTab(cdp, phone ? { w: 390, h: 844 } : { w: 1280, h: 720 }, phone);
  await load(cdp, tab, `${vite.url}?world=1&a=hodag`, 2500);
  await tab.eval(`(() => { mythicMasters.journey.state().party[0].id = 'jersey-devil'; mythicMasters.world.enter(); mythicMasters.director.skip(); const w = mythicMasters.world; w.peace(true); w.eye({ back: 11, up: 5, look: 5.5 }); for (let n = 1; n < 9; n++) w.beat(n); w.setHour(10); w.setWeather({ rain: 0, snow: 0, mist: 0 }); })()`);
  await Bun.sleep(4000);
  await tab.eval(`(() => { const st = document.createElement("style"); st.textContent = "body * { visibility: hidden !important } canvas.land-shot { visibility: visible !important }"; document.head.append(st); [...document.querySelectorAll("canvas")].sort((a, b) => b.clientWidth - a.clientWidth)[0].classList.add("land-shot"); })()`);
  for (const v of views) {
    const ok = await tab.eval<boolean>(`(mythicMasters.director.cut(), mythicMasters.world.teleport(${v.at.x}, ${v.at.z}) && (mythicMasters.world.face(${v.to.x}, ${v.to.z}), true))`);
    for (let i = 0; i < 30; i++) { await Bun.sleep(200); if (await tab.eval<boolean>("(() => { const s = mythicMasters.world.state(); return !s.shot && !s.rising.length && !s.ground.patches.dirty.some(Boolean) && s.far > 0; })()")) break; }
    await tab.eval("mythicMasters.director.cut()"); await Bun.sleep(700);
    const shot = await tab.call("Page.captureScreenshot", { format: "jpeg", quality: 80 });
    writeFileSync(join(out, `${label}-${v.name}.jpg`), Buffer.from(shot.data, "base64"));
    console.log(`${label}-${v.name}.jpg`, ok ? "" : "couldn't stand there", Math.round(v.at.x), Math.round(v.at.z));
  }
  if (tab.noise.length) console.log("noise:", tab.noise.slice(0, 5));
} finally { stop(); vite.stop(); }

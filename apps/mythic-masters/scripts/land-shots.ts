// The land, region by region: `bun scripts/land-shots.ts <outdir> [--label now] [--only 2,6] [--phone] [--app <dir>] [--extra] [--just 7-bank,12]`.
// Stands on each playable region's trail and looks at the huge thing far off (landform.ts GIANTS), as <label>-<n>.jpg. A
// region with no trail yet (10 to 16) is shot from beside its arena, as <n>-near from the foot of the huge thing, and as
// <n>-form at the tallest of its landforms near the arena. The
// spots come from here, so `--app` (another checkout's apps/mythic-masters) shoots the same views of older land. `--extra`
// adds what only this land has: a river bank, a lookout's view, a waterfall, an arch and a lake.
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { launchChrome, load, openTab, startVite } from "../../../scripts/chrome.ts";
import { TRAILS, WORLD } from "../src/world/trail.ts";
import { ARCHES, fallsOf, FORMS, GIANTS, GREATS, LAKES, LANDFORM, landscape, LOOKOUTS } from "../src/world/landform.ts";
import { REGIONS } from "../src/regions.ts";
import { arenaOf, depthAt, dry, heightAt, ownerAt, riverAt, riverLine } from "../src/world/world.ts";

const argv = process.argv.slice(2), opt = (k: string) => { const i = argv.indexOf(k); return i < 0 ? undefined : argv[i + 1]; };
const out = resolve(argv[0] ?? "land-shots"), label = opt("--label") ?? "now", only = opt("--only")?.split(",").map(Number), phone = argv.includes("--phone");
mkdirSync(out, { recursive: true });
landscape(WORLD);
type At = { x: number; z: number };
const off = (p: At, q: At, d: number): At => { const l = Math.hypot(q.x - p.x, q.z - p.z) || 1; return { x: p.x + ((q.x - p.x) / l) * d, z: p.z + ((q.z - p.z) / l) * d }; };
const views: { name: string; n: number; at: At; to: At }[] = [];
/** On the river nearest `s`, looking along it, so both banks are in view. */
const bank = (n: number, s: At): { at: At; to: At } | undefined => {
  for (let d = 60; d < 2600; d += 12) for (let a = 0; a < 48; a++) {
    const x = s.x + Math.cos(a * 0.131) * d, z = s.z + Math.sin(a * 0.131) * d;
    if (ownerAt(x, z) !== n || riverAt(x, z) < 0.9 || depthAt(WORLD, x, z) < 0.3) continue;
    const n0 = riverLine(x, z), gx = riverLine(x + 2, z) - n0, gz = riverLine(x, z + 2) - n0, l = Math.hypot(gx, gz) || 1;
    return { at: { x, z }, to: { x: x - (gz / l) * 60 + (gx / l) * 14, z: z + (gx / l) * 60 + (gz / l) * 14 } };
  }
  return undefined;
};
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
  // From the stones that stand among the most great cypresses, looking at the middle of them.
  const among = (q: At) => GREATS.filter((c) => ownerAt(c.x, c.z) === n && Math.hypot(c.x - q.x, c.z - q.z) > 90 && Math.hypot(c.x - q.x, c.z - q.z) < 380);
  [...t.stones].sort((a, b) => among(b).length - among(a).length).slice(0, 3).forEach((q, i) => { const c = among(q)[0]; if (c) views.push({ name: `${n}-cypress${i}`, n, at: off(q, c, 12), to: c }); });
  const r = bank(n, s);
  if (r) views.push({ name: `${n}-bank`, n, ...r });
  add("hill", l, 170); add("falls", fallsOf(n)[0], 45); add("arch", ARCHES.find((a) => ownerAt(a.x, a.z) === n), 60);
  const lake = LAKES.find((q) => ownerAt(q.x, q.z) === n);
  add("lake", lake, (lake?.r ?? 0) * 1.3);
}
/** Level all round, so neither you nor the camera behind you is in a cliff or up a stack. */
const calm = (x: number, z: number) => { const y = heightAt(WORLD, x, z); return [14, 34].every((d) => [0, 1, 2, 3, 4, 5, 6, 7].every((a) => Math.abs(heightAt(WORLD, x + Math.cos(a * 0.785) * d, z + Math.sin(a * 0.785) * d) - y) < d * 0.35)); };
/** The nearest dry ground to `p` that is region n's and clear of the forms, so the view starts on the valley floor. */
const floor = (n: number, p: At): At => {
  for (let d = 0; d < 900; d += 20) for (let a = 0; a < 16; a++) {
    const q = { x: p.x + Math.cos(a * 0.3927) * d, z: p.z + Math.sin(a * 0.3927) * d };
    if (ownerAt(q.x, q.z) === n && dry(WORLD, q.x, q.z, 1) && LANDFORM.rise(q.x, q.z) < 12 && calm(q.x, q.z)) return q;
  }
  return p;
};
for (const region of REGIONS) {
  const n = region.n, g = GIANTS.get(n);
  if (!FORMS[n] || !g || TRAILS.has(n) || (only && !only.includes(n))) continue;
  const a = arenaOf(region), at = floor(n, off(a, g, 120));
  let top = a, high = 0;
  for (let x = a.x - 1800; x <= a.x + 1800; x += 40) for (let z = a.z - 1800; z <= a.z + 1800; z += 40) { const h = ownerAt(x, z) === n && Math.hypot(x - g.x, z - g.z) > g.r * 1.4 ? LANDFORM.rise(x, z) : 0; if (h > high) { high = h; top = { x, z }; } }
  views.push({ name: `${n}`, n, at, to: g }, { name: `${n}-near`, n, at: floor(n, off(g, a, g.r * 1.7)), to: g }, { name: `${n}-form`, n, at: floor(n, off(top, a, 380)), to: top });
}
const just = opt("--just")?.split(","), shoot = just ? views.filter((v) => just.includes(v.name)) : views;
const vite = await startVite(resolve(opt("--app") ?? join(import.meta.dir, "..")));
const { cdp, stop } = await launchChrome();
try {
  const tab = await openTab(cdp, phone ? { w: 390, h: 844 } : { w: 1280, h: 720 }, phone);
  await load(cdp, tab, `${vite.url}?world=1&a=hodag`, 2500);
  await tab.eval(`(() => { const party = mythicMasters.journey.state().party; party[0].id = 'jersey-devil'; if (party[1]) party[1].id = 'champ'; else party.push({ ...party[0], id: 'champ' }); mythicMasters.world.enter(); mythicMasters.director.skip(); const w = mythicMasters.world; w.peace(true); w.eye({ back: 11, up: 5, look: 5.5 }); for (let n = 1; n <= 16; n++) w.beat(n); w.setHour(10); w.setWeather({ rain: 0, snow: 0, mist: 0 }); })()`);
  await Bun.sleep(4000);
  await tab.eval(`(() => { const st = document.createElement("style"); st.textContent = "body * { visibility: hidden !important } canvas.land-shot { visibility: visible !important }"; document.head.append(st); [...document.querySelectorAll("canvas")].sort((a, b) => b.clientWidth - a.clientWidth)[0].classList.add("land-shot"); })()`);
  for (const v of shoot) {
    const ok = await tab.eval<boolean>(`(mythicMasters.director.cut(), mythicMasters.world.teleport(${v.at.x}, ${v.at.z}) && (mythicMasters.world.face(${v.to.x}, ${v.to.z}), true))`);
    for (let i = 0; i < 30; i++) { await Bun.sleep(200); if (await tab.eval<boolean>("(() => { const s = mythicMasters.world.state(); return !s.shot && !s.rising.length && !s.ground.patches.dirty.some(Boolean) && s.far > 0; })()")) break; }
    await tab.eval("mythicMasters.director.cut()"); await Bun.sleep(700);
    const shot = await tab.call("Page.captureScreenshot", { format: "jpeg", quality: 80 });
    writeFileSync(join(out, `${label}-${v.name}.jpg`), Buffer.from(shot.data, "base64"));
    console.log(`${label}-${v.name}.jpg`, ok ? "" : "couldn't stand there", Math.round(v.at.x), Math.round(v.at.z));
  }
  if (tab.noise.length) console.log("noise:", tab.noise.slice(0, 5));
} finally { stop(); vite.stop(); }

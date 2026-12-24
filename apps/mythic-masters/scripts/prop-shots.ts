// The region props' pictures: `bun scripts/prop-shots.ts <outdir> [--sheet "only=2&size=480"] [--name sheet] [--cols 3] [--wide 254]` draws the contact
// sheet of all 48 (or what the query asks for, scripts/props-page.ts), and `--trail [1,2]` stands on each region's trail in
// the running game and shoots a prop of each kind from the path. `--phone` for 390x844, `--app <dir>` for another
// checkout's game, from the same spots (the before of a before and after).
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { launchChrome, load, openTab, startVite, waitFor } from "../../../scripts/chrome.ts";
import { propsOf } from "../src/world/props.ts";
import { pointAt, TRAILS } from "../src/world/trail.ts";
import { ownerAt } from "../src/world/world.ts";

const argv = process.argv.slice(2), opt = (k: string) => { const i = argv.indexOf(k); return i < 0 ? undefined : argv[i + 1]; };
const out = resolve(argv[0] ?? "prop-shots"), phone = argv.includes("--phone"), W = Number(opt("--wide") ?? 254), app = resolve(opt("--app") ?? join(import.meta.dir, ".."));
mkdirSync(out, { recursive: true });
const [vite, chrome] = await Promise.all([startVite(app), launchChrome()]);
const save = async (tab: Awaited<ReturnType<typeof openTab>>, name: string, clip?: object) => { const s = await tab.call("Page.captureScreenshot", { format: "jpeg", quality: 84, ...(clip && { clip, captureBeyondViewport: true }) }); writeFileSync(join(out, `${name}.jpg`), Buffer.from(s.data, "base64")); console.log(`${name}.jpg`); };
try {
  if (!argv.includes("--trail")) {
    const cols = Number(opt("--cols") ?? 6), tab = await openTab(chrome.cdp, { w: cols * W, h: 900 }, false);
    await load(chrome.cdp, tab, `${vite.url}scripts/props-page.html?${opt("--sheet") ?? ""}`, 200);
    await tab.eval(`document.getElementById("sheet").style.gridTemplateColumns = "repeat(${cols}, 1fr)"`);
    await waitFor(tab, "the sheet", `document.title === "drawn"`, 120_000);
    await Bun.sleep(300); // sleep: the last canvas reaches the screen
    const h = await tab.eval<number>("document.getElementById('sheet').offsetHeight");
    await save(tab, opt("--name") ?? "sheet", { x: 0, y: 0, width: cols * W, height: h, scale: 1 });
    if (tab.noise.length) console.log("noise:", tab.noise.slice(0, 5));
  } else {
    const which = opt("--trail"), regions = which && /^[\d,]+$/.test(which) ? which.split(",").map(Number) : [1, 2, 3, 4, 5, 6, 7, 8];
    const tab = await openTab(chrome.cdp, phone ? { w: 390, h: 844 } : { w: 1280, h: 720 }, phone);
    await load(chrome.cdp, tab, `${vite.url}?world=1&a=hodag`, 1500);
    await waitFor(tab, "the world", "!!mythicMasters.world.state()", 60_000);
    await tab.eval(`(() => { mythicMasters.journey.state().party[0].id = 'jersey-devil'; mythicMasters.world.enter(); mythicMasters.director.skip(); const w = mythicMasters.world; w.peace(true); for (let n = 1; n < 9; n++) w.beat(n); w.setHour(${opt("--hour") ?? 10}); w.setWeather({ rain: 0, snow: 0, mist: 0 }); w.eye({ back: 9, up: 4, look: 3.4 }); })()`);
    if (!argv.includes("--hud")) await tab.eval(`(() => { const st = document.createElement("style"); st.textContent = "body * { visibility: hidden !important } canvas.shot { visibility: visible !important }"; document.head.append(st); [...document.querySelectorAll("canvas")].sort((a, b) => b.clientWidth - a.clientWidth)[0].classList.add("shot"); })()`);
    for (const n of regions) {
      // The bend of the trail with the most to see: near, middle and far in front of you.
      const t = TRAILS.get(n)!, ps = propsOf(n);
      let best = { v: -1, s: 0, to: pointAt(t, 10) };
      for (let s = 60; s < t.length - 60; s += 20) for (const f of [1, -1]) {
        const p = pointAt(t, s), q = pointAt(t, s + f * 30), ux = (q.x - p.x) / 30, uz = (q.z - p.z) / 30, seen = new Map<string, number>(); let ax = ux * 3, az = uz * 3;
        for (const o of ps) { const dx = o.x - p.x, dz = o.z - p.z, d = Math.hypot(dx, dz), c = (dx * ux + dz * uz) / d; if (c > (d < 30 ? 0.86 : 0.84) && d < 380) { const v = o.range === "near" ? (d > 11 && d < 27 ? (o.kind.class === "walk" ? 5 : 1.5) : 0) : o.range === "middle" ? (d > 35 && d < 100 ? 4 : 0) : d < 260 ? 1.5 : 0.5; ax += (dx / d) * v; az += (dz / d) * v; seen.set(o.range + o.kind.id, Math.max(v, seen.get(o.range + o.kind.id) ?? 0)); } }
        const v = ownerAt(p.x, p.z) === n ? [...seen.values()].reduce((a, b) => a + b, 0) : -1;
        if (v > best.v) best = { v, s, to: { x: p.x + ax * 20, z: p.z + az * 20 } };
      }
      const here = pointAt(t, best.s), views = [{ name: `trail-${n}`, at: here, to: best.to }];
      if (argv.includes("--each")) for (const id of [...new Set(ps.map((p) => p.kind.id))]) {
        const p = ps.find((o) => o.kind.id === id && o.range !== "far")!, l = Math.hypot(p.x - p.from.x, p.z - p.from.z), back = p.kind.class === "big" ? l : p.kind.class === "walk" ? 9 : 8;
        views.push({ name: `${n}-${id}`, at: { x: p.x + ((p.from.x - p.x) / l) * back, z: p.z + ((p.from.z - p.z) / l) * back }, to: p });
      }
      for (const v of views) {
        const ok = await tab.eval<boolean>(`(mythicMasters.director.cut(), mythicMasters.world.teleport(${v.at.x}, ${v.at.z}) && (mythicMasters.world.face(${v.to.x}, ${v.to.z}), true))`);
        await waitFor(tab, "the ground", "(() => { const s = mythicMasters.world.state(); mythicMasters.director.cut(); return !s.shot && !s.rising.length && !s.ground.patches.dirty.some(Boolean) && s.far > 0 && (!s.props || s.props.ready); })()", 40_000, "mythicMasters.world.state().props");
        await Bun.sleep(900); // sleep: the camera eases to its place and the far shapes swap for the near ones
        await save(tab, `${opt("--name") ? `${opt("--name")}-` : ""}${v.name}`);
        console.log(ok ? "" : "couldn't stand there", JSON.stringify(await tab.eval("(() => { const p = mythicMasters.world.state().props; return { ...mythicMasters.perf(), props: p && { shown: p.shown, tris: p.triangles, near: p.near.slice(0, 5).map((o) => o.kind + ' ' + o.d + (o.mode ? ' ' + o.mode : '')) } }; })()")));
      }
    }
    if (tab.noise.length) console.log("noise:", tab.noise.slice(0, 5));
  }
} finally { chrome.stop(); vite.stop(); }

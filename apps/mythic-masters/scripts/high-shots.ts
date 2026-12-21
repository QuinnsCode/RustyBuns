// Walks the high roads in the running game and looks: `bun scripts/high-shots.ts <outdir> [--only 3,6] [--phone] [--down] [--jump] [--look]`.
// It holds Forward and turns to each point of the road in turn, as a player would, and prints how high it got, how long it
// took, the nearest the camera came to the ground, and the slowest frames. Shots: from the trail, half way, near the top, the top.
// `--down` then takes the fast way back, and `--jump` only that. `--look` jumps from spot to spot instead of walking: seconds a road, for how it looks and not for how it goes.
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { SITES } from "../src/world/highroad.ts";
import { launchChrome, load, openTab, startVite } from "../../../scripts/chrome.ts";

const argv = process.argv.slice(2), out = resolve(argv[0] ?? "high-shots"), at = argv.indexOf("--only"), only = at < 0 ? [1, 2, 3, 4, 5, 6, 7, 8, 9] : argv[at + 1]!.split(",").map(Number), phone = argv.includes("--phone"), down = argv.includes("--down"), look = argv.includes("--look");
mkdirSync(out, { recursive: true });
interface Walk { up: number; seconds: number; stuck: string | null; near: number; frames: number[]; said: string }
const vite = await startVite(resolve(import.meta.dir, ".."));
const { cdp, stop } = await launchChrome();
try {
  const tab = await openTab(cdp, phone ? { w: 390, h: 844 } : { w: 1280, h: 720 }, phone, true);
  await load(cdp, tab, `${vite.url}?world=1&a=hodag`, 2500);
  await tab.eval(`(() => { mythicMasters.journey.state().party[0].id = 'jersey-devil'; mythicMasters.world.enter(); mythicMasters.director.skip(); const w = mythicMasters.world; w.peace(true); for (let n = 1; n < 9; n++) w.beat(n); w.setHour(10); w.setWeather({ rain: 0, snow: 0, mist: 0 });
    window.key = (k, on) => dispatchEvent(new KeyboardEvent(on ? "keydown" : "keyup", { key: k, code: k === "Shift" ? "ShiftLeft" : "Key" + k.toUpperCase(), bubbles: true }));
    // runs along points until \`till\` of the way (0 to 1), and says how it went
    window.run = async (pts, from, till) => { const w = mythicMasters.world, t0 = performance.now(), y0 = w.highroad().you, frames = []; let i = Math.max(1, Math.round(from * (pts.length - 1))), near = 99, last = t0, still = t0, was = w.highroad(), stuck = null; const end = Math.round(till * (pts.length - 1));
      key("w", true); key("Shift", true);
      while (i <= end) { mythicMasters.director.cut(); const h = w.highroad(), p = pts[i]; if (Math.hypot(p.x - h.x, p.z - h.z) < 1.1) { i++; continue; } w.steer(p.x, p.z); await new Promise((r) => requestAnimationFrame(r)); const now = performance.now(); frames.push(now - last); last = now; near = Math.min(near, w.highroad()?.clear ?? 99); if (Math.hypot(h.x - was.x, h.z - was.z) > 1) { was = h; still = now; } if (now - still > 4000) { stuck = "point " + i + " at " + [h.x, h.z, h.you].join(", ") + document.querySelector("#worldHud .toast").textContent; break; } }
      key("w", false); key("Shift", false); frames.sort((a, b) => b - a);
      return { up: w.highroad().you - y0, seconds: (performance.now() - t0) / 1000, stuck, near, frames: [frames[Math.floor(frames.length / 2)], frames[Math.floor(frames.length / 50)]], said: [...document.querySelectorAll(".world-toast, .toast")].map((e) => e.textContent).join("|") }; }; })()`);
  const shot = async (name: string) => { const s = await tab.call("Page.captureScreenshot", { format: "jpeg", quality: 80 }); writeFileSync(join(out, `${name}.jpg`), Buffer.from(s.data, "base64")); };
  const settle = async () => { for (let i = 0; i < 40; i++) { await Bun.sleep(200); /* sleep: the ground builds over frames */ if (await tab.eval<boolean>("(() => { mythicMasters.director.cut(); const s = mythicMasters.world.state(); return !s.shot && !s.rising.length && !s.ground.patches.dirty.some(Boolean) && s.far > 0; })()")) break; } await Bun.sleep(900); /* sleep: and its trees */ };
  for (const n of only) {
    await tab.eval(`(() => { const w = mythicMasters.world; mythicMasters.journey.state().cleared[${n}] = ${SITES[n]!.k}; window.road = w.highroad(${n}); w.teleport(road.path[0].x, road.path[0].z); const t = road.path.at(-1); w.face(t.x, t.z); })()`);
    await settle(); await shot(`${n}-a-foot`);
    if (look) {
      // from along the trail with the whole hill in view, then on the road looking on up it, and out from the top
      for (const [name, u, to] of [["b-half", 0.5, 0.62], ["c-high", 0.8, 0.95], ["d-top", 1, 0]] as const) {
        await tab.eval(`(() => { const at = (u) => { const f = u * (road.path.length - 1), i = Math.min(road.path.length - 2, Math.floor(f)), a = road.path[i], b = road.path[i + 1]; return { x: a.x + (b.x - a.x) * (f - i), z: a.z + (b.z - a.z) * (f - i) }; }, p = at(${u}), q = ${to} ? at(${to}) : road.seen; mythicMasters.world.teleport(p.x, p.z); mythicMasters.world.face(q.x, q.z); })()`);
        await settle(); await shot(`${n}-${name}`);
      }
      const t = await tab.eval<{ x: number; z: number }>("(() => { const [a, b] = road.path, m = road.path[Math.floor(road.path.length / 2)], l = Math.hypot(m.x - a.x, m.z - a.z), s = 45 / l; return { x: a.x - (m.x - a.x) * s, z: a.z - (m.z - a.z) * s }; })()");
      await tab.eval(`(() => { const w = mythicMasters.world, m = road.path[Math.floor(road.path.length / 2)]; w.teleport(${t.x}, ${t.z}); w.face(m.x, m.z); w.eye({ back: 9, up: 9, look: 14 }); })()`);
      await settle(); await shot(`${n}-e-hill`); await tab.eval("mythicMasters.world.eye(null)");
      console.log(n, "looked", JSON.stringify(await tab.eval("(() => { const { path, slide, leap, ...h } = mythicMasters.world.highroad(), s = mythicMasters.world.state(); return { ...h, shot: s.shot, region: s.region }; })()")));
      continue;
    }
    let up = 0, seconds = 0, near = 99;
    if (!argv.includes("--jump")) for (const [k, a, b] of [["b-third", 0, 0.35], ["c-high", 0.35, 0.75], ["d-top", 0.75, 1]] as const) {
      const w = await tab.eval<Walk>(`run(road.path, ${a}, ${b})`);
      up += w.up; seconds += w.seconds; near = Math.min(near, w.near);
      if (k === "d-top") await tab.eval("mythicMasters.world.face(road.seen.x, road.seen.z)");
      await Bun.sleep(k === "d-top" ? 1800 : 250); /* sleep: the camera settles */ await shot(`${n}-${k}`);
      if (w.stuck) console.log(n, "STUCK", w.stuck);
      if (k === "d-top") console.log(n, `up ${up.toFixed(1)} m, ${seconds.toFixed(0)} s, camera no nearer than ${near.toFixed(2)} m, frames ${w.frames.map((f) => f.toFixed(1)).join("/")} ms`, w.said.slice(0, 260));
    }
    if (!down && !argv.includes("--jump")) continue;
    const way = await tab.eval<"slide" | "leap" | null>("road.leap.length ? 'leap' : road.slide.length ? 'slide' : null");
    if (!way) continue;
    const w = await tab.eval<Walk>(way === "slide" ? "(() => { const [a, b] = road.slide; mythicMasters.world.teleport(a.x, a.z); mythicMasters.world.face(b.x, b.z); return run(road.slide, 0, 1); })()" : "(() => { const a = road.leap[0]; mythicMasters.world.teleport(a.x, a.z); mythicMasters.world.face(road.leap[1].x, road.leap[1].z); const b = road.leap[1], l = Math.hypot(b.x - a.x, b.z - a.z); return run([a, a, { x: b.x + (b.x - a.x) / l * 5, z: b.z + (b.z - a.z) / l * 5 }], 0, 1); })()");
    await shot(`${n}-e-${way}`); await Bun.sleep(1600); /* sleep: you land */ await shot(`${n}-f-landed`);
    console.log(n, way, JSON.stringify(w).slice(0, 300), await tab.eval("(() => { const h = mythicMasters.world.highroad(); return `now ${h.you} m up, falling ${h.falling}, camera ${h.clear.toFixed(1)} m over the ground`; })()"));
  }
  if (tab.noise.length) console.log("noise:", tab.noise.slice(0, 5));
} finally { stop(); vite.stop(); }

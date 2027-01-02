// You beside everybody the road has, in the running game: `bun scripts/story-shots.ts <outdir> [day|night] [bus hiker ...]`.
// The same spot, camera and weather each time, so they can be laid side by side.
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { launchChrome, load, openTab, startVite, waitFor } from "../../../scripts/chrome.ts";
import { MEETINGS, OPINION } from "../src/road.ts";
import { peopled } from "../src/world/road-people.ts";
import { pointAt, TRAILS } from "../src/world/trail.ts";
const [dir = "story-shots", time = "day", ...named] = process.argv.slice(2), out = resolve(dir), at = pointAt(TRAILS.get(1)!, 140);
// a second meeting with somebody (`photo-2`) is the same person again, unless it is the only one
const met = MEETINGS.filter((m) => peopled(m) && (!/-\d$/.test(m.id) || !MEETINGS.some((o) => peopled(o) && o.id === m.id.replace(/-\d$/, ""))));
const SCENES = [...OPINION.shows.map((s, from) => ({ id: s.vehicle, what: "crew", from, side: -3, look: 1.35 })), ...met.map((m) => ({ id: m.id, what: "props", from: MEETINGS.indexOf(m), side: -1.5, look: 0.75 }))].filter((s) => !named.length || named.includes(s.id));
mkdirSync(out, { recursive: true });
const [vite, chrome] = await Promise.all([startVite(join(import.meta.dir, "..")), launchChrome()]);
try {
  const tab = await openTab(chrome.cdp, { w: 1280, h: 800 });
  await tab.call("Emulation.setDeviceMetricsOverride", { width: 1280, height: 800, deviceScaleFactor: 2, mobile: false });
  await load(chrome.cdp, tab, `${vite.url}?world=1&a=hodag`, 1500);
  await waitFor(tab, "the world", "!!mythicMasters.world.state()", 60_000);
  await tab.eval(`(() => { const m = mythicMasters; m.journey.state().party.length = 0; m.world.enter(); m.director.skip(); m.world.peace(true); m.guides(false); m.world.beat(1); const st = document.createElement("style"); st.textContent = "body * { visibility: hidden !important } canvas.shot { visibility: visible !important }"; document.head.append(st); [...document.querySelectorAll("canvas")].sort((a, b) => b.width * b.height - a.width * a.height)[0].classList.add("shot"); })()`);
  for (const { id, what, from, side, look } of SCENES) {
    const x = at.x + side, z = at.z + 0.7;
    await tab.eval(`(() => { const m = mythicMasters, w = m.world; m.director.cut(); m.hold(null); w.setWeather({ rain: 0, snow: 0, mist: 0 }); w.setHour(${time === "night" ? 23 : 11}); w.teleport(${x}, ${z}); w.face(${x + look * 0.7}, ${z - 10}); w.eye({ back: 4.6, up: 1.6, look: 1.1 }); m.road.parade(${JSON.stringify(what)}, ${at.x}, ${at.z}, ${from}, 1, 1); })()`);
    await waitFor(tab, "the ground", "(() => { const s = mythicMasters.world.state(); mythicMasters.director.cut(); return !s.shot && !s.rising.length && !s.ground.patches.dirty.some(Boolean) && s.far > 0 && (!s.props || s.props.ready); })()", 60_000);
    await tab.eval(`mythicMasters.hold(["KeyS"])`); await Bun.sleep(140); await tab.eval("mythicMasters.hold([])"); // sleep: a step back turns you to the camera
    await Bun.sleep(1900); // sleep: they are sculpted, and see you
    const s = await tab.call("Page.captureScreenshot", { format: "jpeg", quality: 90 }); writeFileSync(join(out, `${time}-${id}.jpg`), Buffer.from(s.data, "base64"));
  }
  if (tab.noise.length) console.log(tab.noise.filter((n) => !/favicon/.test(n)).slice(0, 4));
} finally { chrome.stop(); vite.stop(); }
process.exit(0);

// You beside the people drawn in your style, in the running game: `bun scripts/story-shots.ts <outdir> [old,shadow,plain] [day,night]`.
// The same spot and camera for each take on the faces, so they can be laid side by side.
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { launchChrome, load, openTab, startVite, waitFor } from "../../../scripts/chrome.ts";
import { MEETINGS, OPINION } from "../src/road.ts";
import { pointAt, TRAILS } from "../src/world/trail.ts";
const [dir = "story-shots", takes = "old,shadow,plain", times = "day,night"] = process.argv.slice(2), out = resolve(dir), at = pointAt(TRAILS.get(1)!, 140);
const SCENES = [["crew", OPINION.shows.findIndex((s) => s.vehicle === "bus"), -3, 1.35], ["props", MEETINGS.findIndex((m) => m.id.startsWith("photo")), 1.5, -0.75], ["props", MEETINGS.findIndex((m) => m.id.startsWith("pedlar")), -1.6, 0.8]] as const;
mkdirSync(out, { recursive: true });
const [vite, chrome] = await Promise.all([startVite(join(import.meta.dir, "..")), launchChrome()]);
try {
  await Promise.all(takes.split(",").map(async (faces) => {
    const tab = await openTab(chrome.cdp, { w: 1280, h: 800 });
    await tab.call("Emulation.setDeviceMetricsOverride", { width: 1280, height: 800, deviceScaleFactor: 2, mobile: false });
    await load(chrome.cdp, tab, `${vite.url}?world=1&a=hodag&faces=${faces}`, 1500);
    await waitFor(tab, "the world", "!!mythicMasters.world.state()", 60_000);
    await tab.eval(`(() => { const m = mythicMasters; m.journey.state().party.length = 0; m.world.enter(); m.director.skip(); m.world.peace(true); m.guides(false); m.world.beat(1); const st = document.createElement("style"); st.textContent = "body * { visibility: hidden !important } canvas.shot { visibility: visible !important }"; document.head.append(st); [...document.querySelectorAll("canvas")].sort((a, b) => b.width * b.height - a.width * a.height)[0].classList.add("shot"); })()`);
    for (const time of times.split(",")) for (const [what, from, side, look] of SCENES) {
      const x = at.x + side, z = at.z + 0.7;
      await tab.eval(`(() => { const m = mythicMasters, w = m.world; m.director.cut(); m.hold(null); w.setWeather({ rain: 0, snow: 0, mist: 0 }); w.setHour(${time === "night" ? 23 : 11}); w.teleport(${x}, ${z}); w.face(${x + look * 0.7}, ${z - 10}); w.eye({ back: 4.6, up: 1.6, look: 1.1 }); m.road.parade(${JSON.stringify(what)}, ${at.x}, ${at.z}, ${from}, 1, 1); })()`);
      await waitFor(tab, "the ground", "(() => { const s = mythicMasters.world.state(); mythicMasters.director.cut(); return !s.shot && !s.rising.length && !s.ground.patches.dirty.some(Boolean) && s.far > 0 && (!s.props || s.props.ready); })()", 60_000);
      await tab.eval(`mythicMasters.hold(["KeyS"])`); await Bun.sleep(140); await tab.eval("mythicMasters.hold([])"); // sleep: a step back turns you to the camera
      await Bun.sleep(1900); // sleep: they are sculpted, and see you
      const s = await tab.call("Page.captureScreenshot", { format: "jpeg", quality: 90 }); writeFileSync(join(out, `${faces}-${time}-${what}${from}.jpg`), Buffer.from(s.data, "base64"));
    }
    if (tab.noise.length) console.log(faces, tab.noise.filter((n) => !/favicon/.test(n)).slice(0, 4));
  }));
} finally { chrome.stop(); vite.stop(); }
process.exit(0);

// The cities' pictures: `bun scripts/city-shots.ts <outdir> [--only 1,5] [--at gate,middle] [--app <dir>]` walks into each
// city in the running game and shoots it from the gate and from the middle, by day and at night, and prints each
// view's draw calls and triangles. `--views name,n,hour,x,z,y,face;...` shoots those spots instead, `--eye back,up,look` from nearer or further. `--size desk,phone` picks the screens (desk alone unless said; a phone's pictures end in `-phone`). `--time` adds the frame time, with the screen's own rate not holding it back. `--app` is another checkout's game: the before of a before and after.
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { launchChrome, load, openTab, startVite, waitFor } from "../../../scripts/chrome.ts";

const argv = process.argv.slice(2), opt = (k: string) => { const i = argv.indexOf(k); return i < 0 ? undefined : argv[i + 1]; };
const out = resolve(argv[0] ?? "city-shots"), app = resolve(opt("--app") ?? join(import.meta.dir, ".."));
const only = opt("--only")?.split(",").map(Number) ?? [1, 2, 3, 4, 5, 6, 7, 8, 9], which = opt("--at")?.split(",") ?? ["gate", "middle"];
/** Where the middle is: x, z, the floor's height, and which way to look. */
const MIDDLE: Record<number, [number, number, number, number]> = {
  1: [0, -31, 0, 0], 2: [-2, -14, 0, 0], 3: [0, -16, 0, 0], 4: [0, -30, 5, 0], 5: [0, -24, 0, 0], 6: [-10.5, -40, 0, 0], 7: [0, -20, 2, 0], 8: [2.6, -15, 0, 0], 9: [2, -17, 0, 0],
};
mkdirSync(out, { recursive: true });
const [vite, chrome] = await Promise.all([startVite(app), launchChrome(argv.includes("--time") ? ["--disable-frame-rate-limit", "--disable-gpu-vsync"] : [])]);
try {
  for (const phone of (opt("--size") ?? "desk").split(",").map((x) => x === "phone")) {
    const tab = await openTab(chrome.cdp, phone ? { w: 390, h: 844 } : { w: 1280, h: 720 }, phone);
    await load(chrome.cdp, tab, `${vite.url}?world=1&a=hodag`, 1500);
    await waitFor(tab, "the world", "!!mythicMasters.world.state()", 60_000);
    await tab.eval(`(() => { mythicMasters.journey.state().party[0].id = 'jersey-devil'; mythicMasters.world.enter(); mythicMasters.director.skip(); const w = mythicMasters.world; w.peace(true); for (let n = 1; n < 9; n++) w.beat(n); w.setWeather({ rain: 0, snow: 0, mist: 0 }); ${opt("--eye") ? `w.eye({ back: ${opt("--eye")!.split(",")[0]}, up: ${opt("--eye")!.split(",")[1]}, look: ${opt("--eye")!.split(",")[2]} });` : ""} const st = document.createElement("style"); st.textContent = "body * { visibility: hidden !important } canvas.shot { visibility: visible !important }"; document.head.append(st); [...document.querySelectorAll("canvas")].sort((a, b) => b.clientWidth - a.clientWidth)[0].classList.add("shot"); })()`);
    const views = opt("--views")?.split(";").map((v) => { const [name = "view", ...q] = v.split(","), [n = 1, hour = 11, x = 0, z = -2, y = 0, face = 0] = q.map(Number); return { name, n, hour, x, z, y, face }; })
      ?? only.flatMap((n) => ([["day", 11], ["night", 23]] as const).flatMap(([when, hour]) => which.map((at) => { const [x, z, y, face] = at === "gate" ? [0, -2, 0, 0] as const : MIDDLE[n]!; return { name: `${n}-${when}-${at}`, n, hour, x, z, y, face }; })));
    for (const { name, n, hour, x, z, y, face } of views) {
      const inCity = await tab.eval<boolean>(`(() => { mythicMasters.director.cut(); const w = mythicMasters.world; w.setHour(${hour}); if (w.state().city?.n !== ${n}) { w.leaveCity(); w.enterCity(${n}); } w.faceCity(${face}); return w.standCity(${x}, ${z}, ${y}); })()`);
      await Bun.sleep(900); // sleep: the passers-by come out one a frame and the camera settles
      const ms = !argv.includes("--time") ? 0 : await tab.eval<number>("new Promise((done) => { let n = 0, t0 = 0; const f = (t) => { if (!n) t0 = t; if (n++ === 240) done((t - t0) / 240); else requestAnimationFrame(f); }; requestAnimationFrame(f); })");
      const perf = await tab.eval("mythicMasters.perf()");
      const s = await tab.call("Page.captureScreenshot", { format: "jpeg", quality: 84 });
      writeFileSync(join(out, `${name}${phone ? "-phone" : ""}.jpg`), Buffer.from(s.data, "base64"));
      console.log(name, phone ? "phone" : "", inCity ? "" : "COULD NOT STAND THERE", `${ms.toFixed(1)} ms`, JSON.stringify(perf));
    }
    if (tab.noise.length) console.log("noise:", tab.noise.slice(0, 5));
    await tab.close();
  }
} finally { chrome.stop(); vite.stop(); }

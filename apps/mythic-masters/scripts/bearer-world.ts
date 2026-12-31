// You in the running game, from the game's own camera: `bun scripts/bearer-world.ts <outdir> [day,night,mist,canoe,town,city,cave,lodge,friends] [--phone]`.
// One picture each: running down the Pine Barrens trail by day, at night and in the thickest mist and rain there is, kneeling in the canoe, inside a town, a city, a cave
// and a lodge, and with four friends in a room, each in a colour of their own. It says what a frame costs in each.
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { freePort, launchChrome, load, openTab, startVite, waitFor } from "../../../scripts/chrome.ts";
import { Online } from "../src/net/online.ts";
import { newJourney, SAVE_KEY } from "../src/journey.ts";
import { CAVES } from "../src/world/caves.ts";
import { LODGES } from "../src/world/lodges.ts";
import { TOWNS } from "../src/world/towns.ts";
import { pointAt, TRAILS } from "../src/world/trail.ts";
import { serveParty } from "./party.ts";

const PLACES = ["day", "night", "mist", "canoe", "town", "city", "cave", "lodge", "friends"], [dir = "bearer-world", some] = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const phone = process.argv.includes("--phone"), out = resolve(dir), t = TRAILS.get(1)!, j = newJourney(["hodag", "squonk", "agropelter"])!;
j.tools = ["canoe"]; j.lodges = Object.fromEntries([...LODGES.keys()].map((id) => [id, 1]));
mkdirSync(out, { recursive: true });
const port = await freePort(), party = serveParty(port); process.env.MM_PARTY = String(port);
const [vite, chrome] = await Promise.all([startVite(join(import.meta.dir, "..")), launchChrome()]);
const friends = ["Ada", "Bo", "Cy", "Di"].map((name) => new Online("BEARER", { base: party.url, guest: { uid: `${name}-uid-0000`, name }, opened: () => [1, 2] }));
let walking: ReturnType<typeof setInterval> | undefined;
try {
  const tab = await openTab(chrome.cdp, phone ? { w: 390, h: 844 } : { w: 1280, h: 800 }, phone);
  await load(chrome.cdp, tab, `${vite.url}src/world/day.ts`, 100);
  await tab.eval(`localStorage.setItem(${JSON.stringify(SAVE_KEY)}, ${JSON.stringify(JSON.stringify(j))}); localStorage.setItem("mythic-masters.world.beaten", "[1,2]")`);
  let room = "";
  const open = async (r: string) => {
    await load(chrome.cdp, tab, `${vite.url}?world=1&a=hodag${r}`, 1500); room = r;
    await waitFor(tab, "the world", "!!mythicMasters.world.state()", 60_000);
    await tab.eval(`(() => { mythicMasters.book.close(); mythicMasters.director.skip(); mythicMasters.world.peace(true); mythicMasters.guides(false); mythicMasters.journey.clearTo(1, 10); })()`);
  };
  await open("");
  for (const name of some?.split(",") ?? PLACES) {
    const trail = { day: 140, night: 230, mist: 320, friends: 140 }[name], from = trail ?? 140, a = pointAt(t, from), b = pointAt(t, from + 60), way = Math.atan2(b.z - a.z, b.x - a.x);
    if (name === "friends") { await open("&room=BEARER"); await tab.eval("[...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Got it')?.click()"); }
    await tab.eval(`(() => { const w = mythicMasters.world; mythicMasters.hold(null); w.leaveTown(); w.leaveCity(); w.leaveCave(); w.leaveLodge(); w.setWeather({ rain: ${name === "mist" ? 1 : 0}, snow: 0, mist: ${name === "mist" ? 1 : 0} }); w.setHour(${name === "night" ? 23 : 11}); mythicMasters.director.cut(); w.teleport(${a.x}, ${a.z}); w.face(${b.x}, ${b.z}); })()`);
    await waitFor(tab, "the ground", "(() => { const s = mythicMasters.world.state(); mythicMasters.director.cut(); return !s.shot && !s.rising.length && !s.ground.patches.dirty.some(Boolean) && s.far > 0 && (!s.props || s.props.ready); })()", 60_000);
    if (name === "friends") {
      // two a side, ahead of you and going your way, their colours far apart
      const t0 = performance.now(), go = () => { const s = Math.min(18, (performance.now() - t0) / 1000 * 1.5); friends.forEach((o, i) => { const ahead = 5 + (i % 2) * 2.5 + s, off = [-2.6, -1.3, 1.3, 2.6][i]!; o.update(1, a.x + Math.cos(way) * ahead - Math.sin(way) * off, a.z + Math.sin(way) * ahead + Math.cos(way) * off, way, "hodag", performance.now(), [], [4, 24, 11, 1][i]); }); };
      walking = setInterval(go, 60);
      await waitFor(tab, "four friends", "(mythicMasters.director.cut(), mythicMasters.world.online()?.friends.length === 4)", 20_000, "mythicMasters.world.online()");
    }
    const first = (m: ReadonlyMap<string, unknown>) => JSON.stringify([...m.keys()][0]);
    const went = await tab.eval<unknown>(name === "town" ? `mythicMasters.world.enterTown(${first(TOWNS)})` : name === "city" ? "mythicMasters.world.enterCity(1) || mythicMasters.world.enterCity(2)" : name === "cave" ? `mythicMasters.world.enterCave(${first(CAVES)})`
      : name === "lodge" ? `${JSON.stringify([...LODGES.keys()])}.some((id) => mythicMasters.world.enterLodge(id))` : name === "canoe" ? "(() => { mythicMasters.world.teleport(17450, 4640); return true; })()" : "true");
    if (went !== true) { console.log(name, "could not go in"); continue; }
    await Bun.sleep(1200); // sleep: the camera eases to its place
    await tab.eval(`mythicMasters.hold(["KeyW"])`);
    if (name === "canoe") await waitFor(tab, "paddling", `(mythicMasters.director.cut(), mythicMasters.world.state().gait === "paddle")`, 20_000, "mythicMasters.world.state().gait"); else await Bun.sleep(700); // sleep: into their stride
    const s = await tab.call("Page.captureScreenshot", { format: "jpeg", quality: 90 }); writeFileSync(join(out, `${name}${phone ? "-phone" : ""}.jpg`), Buffer.from(s.data, "base64"));
    console.log(name, room, JSON.stringify(await tab.eval<object>(`new Promise((ok) => { setTimeout(() => ok({ slow: f.length }), 6000); const f = []; let last = 0; const step = (n) => { if (last) f.push(n - last); last = n; if (f.length < 90) requestAnimationFrame(step); else { f.sort((x, y) => x - y); const { calls, triangles } = mythicMasters.perf(); ok({ p50: +f[45].toFixed(1), p95: +f[85].toFixed(1), calls, triangles }); } }; requestAnimationFrame(step); })`)));
  }
  if (tab.noise.length) console.log("noise:", tab.noise.slice(0, 5));
} finally { clearInterval(walking); for (const f of friends) f.close(); chrome.stop(); vite.stop(); await party.stop(); }
process.exit(0);

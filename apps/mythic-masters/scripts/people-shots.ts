// Pictures of the road's people: `bun scripts/people-shots.ts <outdir> [bus van ... person:hiker ...] [--phone] [--q "off=2&at=1.6"] [--name x] [--clip 8]`.
// All eight shows and every meeting with somebody in it when none is named. `--clip` films that many seconds as jpegs, 12 a second.
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { launchChrome, load, openTab, startVite, waitFor } from "../../../scripts/chrome.ts";
import { MEETINGS, OPINION } from "../src/road.ts";

const argv = process.argv.slice(2), opt = (k: string) => { const i = argv.indexOf(k); return i < 0 ? undefined : argv.splice(i, 2)[1]; };
const q = opt("--q") ?? "", name = opt("--name"), clip = Number(opt("--clip") ?? 0), app = resolve(opt("--app") ?? join(import.meta.dir, "..")), phone = argv.includes("--phone");
const [dir = "people-shots", ...named] = argv.filter((a) => !a.startsWith("--")), out = resolve(dir);
const all = [...OPINION.shows.map((s) => s.vehicle), ...MEETINGS.filter((m) => ["person", "cart", "scope"].includes(m.prop) || m.id === "band").map((m) => `${m.prop}:${m.id}`)];
mkdirSync(out, { recursive: true });
const [vite, chrome] = await Promise.all([startVite(app), launchChrome()]);
try {
  const tab = await openTab(chrome.cdp, phone ? { w: 390, h: 844 } : { w: 1280, h: 800 }, phone);
  const shoot = async (file: string) => { const s = await tab.call("Page.captureScreenshot", { format: "jpeg", quality: 86 }); writeFileSync(join(out, file), Buffer.from(s.data, "base64")); };
  for (const what of named.length ? named : all) {
    const [prop, id] = what.split(":"), file = `${name ? `${name}-` : ""}${id ?? prop}${phone ? "-phone" : ""}`;
    await load(chrome.cdp, tab, `${vite.url}scripts/people-page.html?${id ? `prop=${prop}&id=${id}` : `crew=${prop}`}&${phone ? "off=11&at=1.2&" : ""}${q}`, 100);
    await waitFor(tab, what, `document.title === "drawn"`, 60_000);
    await shoot(`${file}.jpg`);
    for (let i = 0, t0 = Date.now(); i < clip * 12; i++) { await Bun.sleep(Math.max(0, t0 + (i * 1000) / 12 - Date.now())); await shoot(`${file}-${String(i).padStart(3, "0")}.jpg`); }
  }
  if (tab.noise.length) console.log("noise:", tab.noise.slice(0, 5));
} finally { chrome.stop(); vite.stop(); }

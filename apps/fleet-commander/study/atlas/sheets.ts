// The contact sheets the ranking is judged from. `bun ../fleet-commander/study/atlas/sheets.ts <outdir> beasts|hulls|crew`
// (from apps/mythic-masters, wrapped in `bun scripts/heavy.ts chrome`). Beasts use Mythic Masters' own gallery shooter; hulls and
// crew use Fleet Commander's own turntable and lineup pages.
import { mkdirSync, copyFileSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import { launchChrome, load, openTab, startVite, waitFor } from "../../../../scripts/chrome.ts";
const [dir = "out", what = "beasts"] = process.argv.slice(2), out = resolve(dir), FLEET = resolve(import.meta.dir, "../..");
mkdirSync(out, { recursive: true });
if (what === "beasts") {
  const { shoot } = await import("../../../mythic-masters/scripts/beast-loop.ts");
  for (const f of await shoot("now")) { copyFileSync(f, join(out, basename(f))); console.log(join(out, basename(f))); }
  process.exit(0);
}
const [vite, chrome] = await Promise.all([startVite(FLEET), launchChrome()]);
try {
  if (what === "hulls") {
    const kinds = ["dreadnought", "destroyer", "frigate", "sensor", "tender", "carrier", "cruiser", "corvette", "bulwark", "minelayer", "station"];
    const tab = await openTab(chrome.cdp, { w: 960, h: 600 });
    await load(chrome.cdp, tab, `${vite.url}ships.html?ship=destroyer`, 800);
    for (const view of ["three", "stern"]) for (const k of kinds) {
      await tab.eval(`(fleetShips.show(${JSON.stringify(k)}, ${JSON.stringify(view)}), fleetShips.ready())`);
      await Bun.sleep(250); // sleep: two frames with the hull in
      await Bun.write(join(out, `hull-${k}-${view}.png`), Buffer.from((await tab.call("Page.captureScreenshot", { format: "png" })).data, "base64"));
    }
  } else {
    const tab = await openTab(chrome.cdp, { w: 1920, h: 700 });
    await load(chrome.cdp, tab, `${vite.url}scripts/lineup/index.html`, 1500);
    await waitFor(tab, "the cast", "!!window.__cast", 30_000);
    for (const [name, o] of [["crew", "{side:'all',turn:20,close:false}"], ["crew-close", "{side:'navy',turn:20,close:true}"]] as const) {
      await tab.eval(`__cast.show(${o})`); await Bun.sleep(500); // sleep: the redraw
      await Bun.write(join(out, `${name}.png`), Buffer.from((await tab.call("Page.captureScreenshot", { format: "png" })).data, "base64"));
    }
  }
  console.log("done", what);
} finally { chrome.stop(); vite.stop(); }

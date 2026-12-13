// The places contact sheet (#7599): every prop in src/places.ts in one picture, shot the way the gear turntable
// shoots (headless Chrome on the Mac's GPU, scripts/chrome.ts), from the front three-quarter, the back three-quarter,
// and small, as the game shows them from across a clearing. Prints each prop's triangles against its budget.
//
//   bun packages/models/scripts/places-sheet.ts                      into docs/places-shots/now/
//   bun packages/models/scripts/places-sheet.ts --label round-1 --seed 7
//   bun packages/models/scripts/places-sheet.ts --out /tmp/sheet
//   bun packages/models/scripts/places-sheet.ts --only lava-tube,sea-arch   close-ups of these, front, back and side
import { mkdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { help } from "../../../scripts/help.ts";
import { launchChrome, load, openTab } from "../../../scripts/chrome.ts";
import { PLACE_PROP_IDS, PLACE_PROPS } from "../src/places.ts";
import { triangles } from "../src/shapes.ts";

help(import.meta.path);
const argv = process.argv.slice(2), flag = (f: string) => { const i = argv.indexOf(f); return i >= 0 ? argv[i + 1] : undefined; };
const pkg = resolve(import.meta.dir, ".."), seed = Number(flag("--seed") ?? 1);
const out = resolve(flag("--out") ?? join(pkg, "docs", "places-shots", flag("--label") ?? "now")), only = flag("--only")?.split(",");
const ids = PLACE_PROP_IDS.filter((id) => !only || only.includes(id));

for (const id of ids) {
  const n = triangles(PLACE_PROPS[id].build(seed)), budget = PLACE_PROPS[id].budget;
  console.log(`${id.padEnd(16)} ${String(n).padStart(5)} / ${budget}${n > budget ? "  OVER" : ""}`);
}

const page = await Bun.build({ entrypoints: [join(import.meta.dir, "places-sheet-page.ts")], target: "browser" });
if (!page.success) throw new Error(page.logs.join("\n"));
const js = await page.outputs[0]!.text();
const server = Bun.serve({
  port: 0,
  fetch(req) {
    const path = new URL(req.url).pathname;
    if (path === "/") return new Response(`<!doctype html><meta charset="utf-8"><body><script type="module" src="/page.js"></script>`, { headers: { "content-type": "text/html" } });
    if (path === "/page.js") return new Response(js, { headers: { "content-type": "text/javascript" } });
    return new Response("not found", { status: 404 });
  },
});

const sheets = only
  ? [{ name: "front", angle: "front", cell: 560 }, { name: "back", angle: "back", cell: 560 }, { name: "side", angle: "side", cell: 560 }] as const
  : [{ name: "front", angle: "front", cell: 300 }, { name: "back", angle: "back", cell: 300 }, { name: "far", angle: "front", cell: 110 }] as const;
const chrome = await launchChrome();
try {
  mkdirSync(out, { recursive: true });
  for (const s of sheets) {
    const cols = Math.min(6, ids.length), w = cols * s.cell, h = Math.ceil(ids.length / cols) * s.cell;
    const tab = await openTab(chrome.cdp, { w, h });
    await load(chrome.cdp, tab, `http://127.0.0.1:${server.port}/?cell=${s.cell}&cols=${cols}&seed=${seed}${s.name === "far" ? "&bare=1" : ""}${only ? `&only=${only.join(",")}` : ""}`, 500);
    await tab.eval(`sheet.draw(${JSON.stringify(s.angle)})`);
    const { data } = await tab.call("Page.captureScreenshot", { format: "jpeg", quality: 82 });
    await Bun.write(join(out, `places-${s.name}.jpg`), Buffer.from(data, "base64"));
    if (tab.noise.length) console.warn(tab.noise.join("\n"));
    await tab.close();
  }
  console.log(`sheets in ${out}`);
} finally {
  chrome.stop();
  server.stop(true);
}

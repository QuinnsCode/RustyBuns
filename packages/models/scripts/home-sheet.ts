// The home things' picture sheet (#8640): each one with a person using it, sat, lying or stood where its spots say, in the
// same light, in one picture (headless Chrome, scripts/chrome.ts). Prints each one's triangles, near and far.
//
//   bun packages/models/scripts/home-sheet.ts <outdir>                     all of them: used, alone, from behind, and far
//   bun packages/models/scripts/home-sheet.ts <outdir> --only sofa,bed     close-ups of these
//   bun packages/models/scripts/home-sheet.ts <outdir> --blind 7           for a fresh judge: older models shuffled in, by
//                                                                          number alone; which is which goes to key.txt
import { mkdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { launchChrome, load, openTab } from "../../../scripts/chrome.ts";
import { help } from "../../../scripts/help.ts";
import { mulberry32 } from "@rustybuns/util";
import { home, HOME_IDS, homeChoices } from "../src/home.ts";
import { triangles } from "../src/shapes.ts";

help(import.meta.path);
const argv = process.argv.slice(2), flag = (f: string) => { const i = argv.indexOf(f); return i >= 0 ? argv[i + 1] : undefined; };
const [dir] = argv;
if (!dir || dir.startsWith("--")) { console.error("usage: bun packages/models/scripts/home-sheet.ts <outdir> [--only sofa,bed] [--blind 7]"); process.exit(2); }
const out = resolve(dir), only = flag("--only")?.split(","), blind = flag("--blind"), OLD = ["guitar-combo", "road-case-m", "bar-cooler", "amp-rack-4u"];
const ids: string[] = HOME_IDS.filter((id) => !only || only.includes(id));
if (blind) { const rnd = mulberry32(Number(blind) || 1); ids.push(...OLD); for (let i = ids.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [ids[i], ids[j]] = [ids[j]!, ids[i]!]; } }
else for (const id of HOME_IDS) if (ids.includes(id)) console.log(`${id.padEnd(16)} near ${String(triangles(home(id))).padStart(5)} of ${homeChoices(id).budget[0]}, far ${String(triangles(home(id, { far: true }))).padStart(4)} of ${homeChoices(id).budget[1]}`);

const page = await Bun.build({ entrypoints: [join(import.meta.dir, "home-sheet-page.ts")], target: "browser" });
if (!page.success) throw new Error(page.logs.join("\n"));
const js = await page.outputs[0]!.text();
const server = Bun.serve({
  port: 0,
  fetch(req) {
    const path = new URL(req.url).pathname;
    if (path === "/") return new Response(`<!doctype html><meta charset="utf-8"><body><script type="module" src="/page.js"></script>`, { headers: { "content-type": "text/html" } });
    return path === "/page.js" ? new Response(js, { headers: { "content-type": "text/javascript" } }) : new Response("not found", { status: 404 });
  },
});
const chrome = await launchChrome();
try {
  mkdirSync(out, { recursive: true });
  if (blind) await Bun.write(join(out, "key.txt"), `${ids.map((id, i) => `${i + 1} ${id}${OLD.includes(id) ? " (older)" : ""}`).join("\n")}\n`);
  const cell = only ? 560 : 320, cols = Math.min(blind ? 5 : only ? 3 : 5, ids.length), size = { w: cols * cell, h: Math.ceil(ids.length / cols) * cell };
  const tab = await openTab(chrome.cdp, size);
  await load(chrome.cdp, tab, `http://127.0.0.1:${server.port}/?cell=${cell}&cols=${cols}&ids=${ids.join(",")}${blind ? "&blind=1" : ""}`, 500);
  for (const view of ["used", "alone", "behind", "far"]) {
    await tab.eval(`sheet.draw(${JSON.stringify(view)})`);
    const { data } = await tab.call("Page.captureScreenshot", { format: "jpeg", quality: 88 });
    await Bun.write(join(out, `${view}.jpg`), Buffer.from(data, "base64"));
  }
  if (tab.noise.length) console.warn(tab.noise.join("\n"));
  console.log(`used, alone, behind and far in ${out}`);
} finally { chrome.stop(); server.stop(true); }

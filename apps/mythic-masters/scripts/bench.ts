// The side-on bench (#7352): each beast's walk, heavy strike and a blow taken, ten frames side on over a metre grid, one
// PNG strip each, to put beside a real animal's motion study (Muybridge's plates on Wikimedia Commons) before a gait PR.
//
//   bun scripts/bench.ts oni loveland-frogman:0.8 jackalope:1.2 [--fly] [--out dir]
// `id:pace` walks at that many body heights a second (default 0.8). Needs Chrome (CHROME=/path overrides where it looks).
// Saves <out>/<id>-walk.png, -strike.png and -hit.png (and -fly.png) (default .cache/bench, not committed).
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { launchChrome, load, openTab, startVite } from "../../../scripts/chrome.ts";

const argv = process.argv.slice(2);
const at = argv.indexOf("--out");
const out = resolve(at >= 0 ? argv[at + 1]! : join(import.meta.dir, "../.cache/bench"));
const specs = argv.filter((a, i) => !a.startsWith("--") && (at < 0 || i !== at + 1));
if (!specs.length) { console.log("usage: bun scripts/bench.ts <id>[:pace] ... [--out dir]"); process.exit(1); }
mkdirSync(out, { recursive: true });

const vite = await startVite(resolve(import.meta.dir, ".."));
const { cdp, stop } = await launchChrome();
try {
  const tab = await openTab(cdp, { w: 800, h: 600 });
  await load(cdp, tab, `${vite.url}scripts/bench-page.html`, 500);
  for (const spec of specs) {
    const [id, pace] = spec.split(":");
    const perHeight = Number(pace ?? 0.8);
    if (!id || !Number.isFinite(perHeight)) throw new Error(`bad spec ${spec}`);
    for (const run of argv.includes("--fly") ? (["walk", "strike", "hit", "fly"] as const) : (["walk", "strike", "hit"] as const)) {
      const url = await tab.eval<string>(`window.bench(${JSON.stringify(id)}, "${run}", ${perHeight})`);
      const file = join(out, `${id}-${run}.png`);
      writeFileSync(file, Buffer.from(url.slice(url.indexOf(",") + 1), "base64"));
      console.log(file);
    }
  }
} finally {
  stop();
  vite.stop();
}

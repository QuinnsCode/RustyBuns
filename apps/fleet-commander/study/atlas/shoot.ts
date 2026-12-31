// The before and after pictures, 16:10, and each pair's cost: `bun ../mythic-masters/scripts/heavy.ts chrome bun study/atlas/shoot.ts <outdir>` from apps/fleet-commander.
import { mkdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { launchChrome, load, openTab } from "../../../../scripts/chrome.ts";
const out = resolve(process.argv[2] ?? "out"), here = import.meta.dir; mkdirSync(out, { recursive: true });
const built = await Bun.build({ entrypoints: [`${here}/page.ts`], target: "browser" }); if (!built.success) throw new Error(built.logs.join("\n"));
const js = await built.outputs[0]!.text(), basis = join(dirname(Bun.resolveSync("three", here)), "../examples/jsm/libs/basis");
const server = Bun.serve({ port: 0, hostname: "127.0.0.1", fetch: (q) => { const p = new URL(q.url).pathname; if (p === "/") return new Response(Bun.file(`${here}/index.html`)); if (p === "/page.ts") return new Response(js, { headers: { "content-type": "text/javascript" } }); if (p.startsWith("/basis/")) return new Response(Bun.file(join(basis, p.slice(7)))); if (p.startsWith("/out/")) return new Response(Bun.file(join(here, p))); return new Response(null, { status: 404 }); } });
const chrome = await launchChrome();
try {
  const tab = await openTab(chrome.cdp, { w: 1600, h: 1000 }); await load(chrome.cdp, tab, `http://127.0.0.1:${server.port}/`, 800);
  const costs = [];
  for (const id of ["bulwark", "frigate", "flatwoods-monster"]) for (const view of ["whole", "close"]) {
    const c = await tab.eval<object>(`study(${JSON.stringify(id)}, ${JSON.stringify(view)})`); if (view === "whole") { costs.push(c); console.log(JSON.stringify(c)); }
    await Bun.write(join(out, `pair-${id}-${view}.png`), Buffer.from((await tab.call("Page.captureScreenshot", { format: "png" })).data, "base64"));
  }
  await Bun.write(join(here, "costs.json"), JSON.stringify(costs, null, 1)); if (tab.noise.length) console.log("noise", [...new Set(tab.noise)].slice(0, 6));
} finally { chrome.stop(); server.stop(true); }

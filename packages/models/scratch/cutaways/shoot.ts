// Stills of Learn's cut-away models (cutaways.ts), one PNG per shot, for a PR or the docs:
//   bun packages/models/scratch/cutaways/shoot.ts [--out dir]     (default: packages/models/docs/shots-learn-cutaways/)
import { mkdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { launchChrome, load, openTab } from "../../../../scripts/chrome.ts";

const argv = process.argv.slice(2), i = argv.indexOf("--out");
const out = resolve(i >= 0 ? argv[i + 1]! : join(import.meta.dir, "..", "..", "docs", "shots-learn-cutaways"));
mkdirSync(out, { recursive: true });
const built = await Bun.build({ entrypoints: [join(import.meta.dir, "page.ts")], target: "browser" });
if (!built.success) throw new Error(built.logs.join("\n"));
const js = await built.outputs[0]!.text();
const server = Bun.serve({
  port: 0,
  fetch: (req) => new URL(req.url).pathname === "/page.js"
    ? new Response(js, { headers: { "content-type": "text/javascript" } })
    : new Response(`<!doctype html><meta charset="utf-8"><body><script type="module" src="/page.js"></script>`, { headers: { "content-type": "text/html" } }),
});
const chrome = await launchChrome();
try {
  const tab = await openTab(chrome.cdp, { w: 900, h: 640 });
  await load(chrome.cdp, tab, `http://127.0.0.1:${server.port}/`, 500);
  for (const name of await tab.eval<string[]>("window.stills.names")) {
    await tab.eval(`window.stills.show(${JSON.stringify(name)})`);
    const { data } = await tab.call("Page.captureScreenshot", { format: "png" });
    await Bun.write(join(out, `${name}.png`), Buffer.from(data, "base64"));
    console.log(join(out, `${name}.png`));
  }
  if (tab.noise.length) console.warn(tab.noise.join("\n"));
} finally {
  chrome.stop();
  server.stop(true);
}

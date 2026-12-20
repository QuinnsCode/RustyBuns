// Run each of the galaxy's twelve wonders in headless Chrome, take the land its frame says, and print what the galaxy
// would keep of it (land.ts's landFrom): parts said and kept, movers, triangles, chimes, the ride, and every error.
// `bun scripts/wonder-lands.ts [--url http://127.0.0.1:4799] [slug...]`; without --url it starts the dev server.
import { join } from "node:path";
import { freePort, launchChrome, load, openTab } from "../../../scripts/chrome.ts";
import { arr, check, field, isRecord, obj, raw, str } from "@rustybuns/util/guard";
import { landFrom } from "../src/land.ts";
import { WONDERS } from "../src/wonders.ts";

const args = process.argv.slice(2), at = args.indexOf("--url");
let base = at >= 0 ? args[at + 1]! : "";
const only = args.filter((a, i) => !a.startsWith("--") && args[i - 1] !== "--url");
let server: ReturnType<typeof Bun.spawn> | null = null;
if (!base) {
  const port = await freePort();
  base = `http://127.0.0.1:${port}`;
  server = Bun.spawn(["bun", "scripts/dev.ts", "--port", String(port), "--with-parent"], { cwd: join(import.meta.dir, ".."), stdout: "ignore", stderr: "inherit" });
  for (let i = 0; i < 300; i++) { if (await fetch(base).then((r) => r.ok, () => false)) break; await Bun.sleep(100); }
}
const chrome = await launchChrome();
/** What the page hands back: the land as its frame said it (landFrom reads it) and the frame's errors. */
const Said = obj({ land: raw, errors: arr(str(2000), 100) });
const Parts = arr(raw, 1000);
const ASK = `(async () => {
  const f = document.querySelector("iframe.world");
  const errors = [];
  addEventListener("message", (e) => { if (e.source === f.contentWindow && e.data?.kind === "error") errors.push(String(e.data.message ?? e.data.error ?? JSON.stringify(e.data))); });
  const land = await new Promise((r) => {
    addEventListener("message", (e) => { if (e.source === f.contentWindow && e.data?.kind === "land") r(e.data.land); });
    const t = setInterval(() => f.contentWindow.postMessage({ agentworld: true, ask: "land" }, "*"), 400);
    setTimeout(() => { clearInterval(t); r(null); }, 20000);
  });
  return JSON.stringify({ land, errors });
})()`;
try {
  for (const w of WONDERS.filter((w) => !only.length || only.includes(w.slug))) {
    const tab = await openTab(chrome.cdp, { w: 1024, h: 720 }, false, true);
    await load(chrome.cdp, tab, `${base}/v/wonder-${w.slug}`, 3000);
    const answer = check(Said, JSON.parse(await tab.eval<string>(ASK)));
    const said = answer?.land, errors = answer?.errors ?? ["the page said something else"];
    const kept = landFrom(said), parts = check(Parts, field(said, "parts")) ?? [];
    // Each part the galaxy would leave behind (off its plot, or riding a mover that leaves it), by colour and mover.
    const lost = parts.filter((p) => !landFrom({ ...(isRecord(said) ? said : {}), parts: [p] })).map((p) => `${String(field(p, "c"))}@${String(field(p, "a") ?? "-")}`);
    const tris = kept?.parts.reduce((n, p) => n + ((p.i?.length ?? p.p.length / 3) / 3) * (p.m ? p.m.length / 16 : 1), 0) ?? 0;
    console.log(JSON.stringify({
      wonder: w.slug, said: parts.length, kept: kept?.parts.length ?? null, lost,
      moves: kept?.moves?.length ?? 0, said_moves: check(Parts, field(said, "moves"))?.length ?? 0, riding: kept?.parts.filter((p) => p.a !== undefined).length ?? 0,
      triangles: Math.round(tris), mood: kept?.mood?.weather ?? null, hop: kept?.hop ?? 0, chimes: kept?.chimes?.length ?? 0, ride: kept?.ride ?? null,
      errors: [...errors, ...tab.noise].slice(0, 5),
    }));
    await tab.close();
  }
} finally {
  chrome.stop();
  server?.kill();
}

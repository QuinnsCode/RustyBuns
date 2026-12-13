// The sampled grand piano (#7998) in the real desk, in headless Chrome: `bun scripts/sampler-check.ts <samples dir> [--url http://localhost:5173]`.
// The samples dir is scripts/grand-samples.ts's (holding grand/); it's served here and the page pointed at it
// (src/wam/sampler.ts SAMPLES_AT), so the check needs no bucket. Puts Grand piano (sampled) on the selected track, waits
// for its files, holds a key: it must be heard, and fall quiet once the key is up. Then a bounce:
// heard with the key held. Prints what it measured; exit 1 when any of that fails. Without --url it serves the app on
// its own dev server, which needs .rustybuns/vite.ts (`bunx rustybuns boundary` here writes it).
import { existsSync } from "node:fs";
import { join } from "node:path";
import { help } from "../../../scripts/help.ts";
import { launchChrome, load, openTab, startVite } from "../../../scripts/chrome.ts";
import { GRAND, SAMPLES_AT, zones } from "../src/sampler/library.ts";

help(import.meta.path);
const app = new URL("..", import.meta.url).pathname;
const dir = process.argv[2];
if (!dir || !existsSync(join(dir, GRAND.id, zones(GRAND)[0]!.file))) { console.error("usage: sampler-check.ts <samples dir holding grand/> [--url ...]"); process.exit(1); }
const given = process.argv.includes("--url") ? process.argv[process.argv.indexOf("--url") + 1] : undefined;

const files = Bun.serve({
  port: 0, hostname: "127.0.0.1",
  fetch(req) {
    const m = /^\/samples\/([a-z0-9-]+)\/([A-Za-z0-9-]+\.wav)$/.exec(new URL(req.url).pathname);
    const f = m && Bun.file(join(dir, m[1]!, m[2]!));
    return f ? new Response(f, { headers: { "content-type": "audio/wav", "access-control-allow-origin": "*" } }) : new Response("not found", { status: 404 });
  },
});
const server = given ? { url: given.replace(/\/$/, "") + "/", stop: () => {} } : await startVite(app);

const JOURNEY = `(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const until = async (f, ms = 8000) => { for (let t = 0; t < ms; t += 100) { if (f()) return true; await wait(100); } return false; };
  const T = fmdaw.state().selected;
  const plays = () => fmdaw.state().tracks[T].plays;
  await fmdaw.start();
  await until(() => fmdaw.state().audio === "running");
  const path = "builtin:grand";
  fmdaw.plays(T, { path, index: 0, name: "Grand piano (sampled)", web: true, values: [] });
  const started = await wait(300).then(() => until(() => plays().path === path && plays().starting === false));
  const sliders = plays().sliders, error = plays().error;
  // the files stream in: give them a moment on a local server
  await wait(4000);
  const hit = async (vel) => {
    window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyA", bubbles: true }));
    await wait(400);
    const held = fmdaw.state().out;
    window.dispatchEvent(new KeyboardEvent("keyup", { code: "KeyA", bubbles: true }));
    await wait(900);
    return { held, after: fmdaw.state().out };
  };
  const idle = fmdaw.state().out;
  const one = await hit();
  const bounced = await fmdaw.bounce(T, 1);
  return { audio: fmdaw.state().audio, started, error, sliders, idle, one, bounced };
})()`;

const chrome = await launchChrome(["--disable-audio-output"]);
let ok = false;
try {
  const tab = await openTab(chrome.cdp, { w: 1280, h: 800 });
  await load(chrome.cdp, tab, new URL("index.html", server.url).href, 3000);   // the desk itself (/ is the front door)
  await tab.call("Runtime.evaluate", { expression: `localStorage.setItem(${JSON.stringify(SAMPLES_AT)}, ${JSON.stringify(`http://127.0.0.1:${files.port}/`)})` });
  const res = await tab.call("Runtime.evaluate", { expression: JOURNEY, returnByValue: true, awaitPromise: true, userGesture: true });
  if (res.exceptionDetails) throw new Error(res.exceptionDetails.exception?.description ?? res.exceptionDetails.text);
  const r = res.result.value;
  const noise = tab.noise.filter((n: string) => !n.includes("/__rb/action"));
  const checks: [string, boolean][] = [
    ["the audio runs", r.audio === "running"],
    ["Grand piano (sampled) starts, with its Level slider", r.started && !r.error && r.sliders.some((s: { name: string }) => s.name === "Level")],
    ["silent with no key down", r.idle < 0.001],
    ["a held key is heard on the master", r.one.held > 0.02],
    ["quiet again once the key is up (the damper)", r.one.after < 0.2 * r.one.held],
    ["a bounce has it", !r.bounced.error && r.bounced.held > 0.02],
    ["no page errors", noise.length === 0],
  ];
  console.log(JSON.stringify(r));
  for (const [what, pass] of checks) console.log(`${pass ? "ok  " : "FAIL"} ${what}`);
  if (noise.length) console.log(noise.join("\n"));
  ok = checks.every(([, pass]) => pass);
} finally { chrome.stop(); server.stop(); files.stop(true); }
process.exit(ok ? 0 : 1);

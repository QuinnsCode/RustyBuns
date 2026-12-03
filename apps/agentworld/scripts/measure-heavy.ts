// Walk past a 5 MB world on a phone (#6758): two signed-in people in Agent Galaxy against the dev server, as
// test/galaxy.test.ts runs them. A (desktop) makes the heavy world (heavy-world.ts) and claims its plot, then goes.
// B, a phone (390 by 844, touch, 2x) on a 4x slower processor (Chrome's mid-tier mobile throttling), opens the galaxy
// next door, waits for A's land to stand there, walks onto it, and stands a few seconds. It prints:
//
//   land ms     from B's enter to A's land standing on its plot (A's world fetched, its frame document built, run, asked)
//   walk ms     from B's step onto A's plot until the galaxy says it is a neighbour's land
//   frames      B's frame gaps meanwhile: median, 95th, the longest (a long one is a frozen screen)
//   heap MB     B's JS heap (Performance.getMetrics) before and at its peak; Chrome's renderers' memory, the same
//
//   bun scripts/measure-heavy.ts               the 5 MB world
//   bun scripts/measure-heavy.ts --small       the starter desert, for a baseline
//   bun scripts/measure-heavy.ts --cpu 1       no throttling
//   bun scripts/measure-heavy.ts --in-process  the sealed frames in the page's own process, as on most phones (desktop
//                                              Chrome gives a sandboxed frame its own, which the throttle and heap miss)
//
// Needs Chrome and the network (the kit loads three.js from esm.sh). CHROME=/path overrides which Chrome.
import { join } from "node:path";
import { freePort, launchChrome, load, openTab, type Tab, waitFor } from "../../../scripts/chrome.ts";
import { help } from "../../../scripts/help.ts";
import { STARTER_FILES } from "../src/starter.ts";
import { fakeEqosys, ROAM_OPEN, scrawlOnPad, signIn } from "../test/eqosys-kit.ts";
import { heavyWorld } from "./heavy-world.ts";

if (process.argv.includes("--help")) { help(import.meta.path); process.exit(0); }
const small = process.argv.includes("--small");
const cpuAt = process.argv.indexOf("--cpu");
const cpu = cpuAt > 0 ? Number(process.argv[cpuAt + 1]) : 4;

interface Galaxy { me: { x: number; y: number; id: string } | null; plot: { x: number; y: number } | null; signing?: boolean; shows: Record<string, string>; live: { kind: string } | null; air: { fps: number } | null }

const eqosys = await fakeEqosys();
const port = await freePort(), base = `http://127.0.0.1:${port}`;
const server = Bun.spawn(["bun", "scripts/dev.ts", "--port", String(port), "--with-parent"], { cwd: join(import.meta.dir, ".."), env: { ...process.env, EQOSYS_URL: eqosys.url }, stdout: "ignore", stderr: "inherit" });
const inProcess = process.argv.includes("--in-process");
const chrome = await launchChrome(inProcess ? ["--disable-features=IsolateSandboxedIframes"] : []);
const stop = () => { chrome.stop(); server.kill(); eqosys.stop(); };
const room = (tag: string) => `${tag}${Math.random().toString(36).slice(2, 12).padEnd(10, "0")}`.slice(0, 16);

/** A signed-in room in its own browser with `files` written as its AI would, made, and signed for its land. */
async function person(who: string, files: Record<string, string>, phone: boolean) {
  const tab = await openTab(chrome.cdp, phone ? { w: 390, h: 844 } : { w: 1024, h: 720 }, phone, true);
  const name = room(who);
  await load(chrome.cdp, tab, `${base}/r/${name}`, 0);
  await waitFor(tab, "the galaxy handle", "!!window.agentGalaxy");
  eqosys.as({ id: `u_${who}`, email: `${who}@example.com`, name: who });
  await signIn(tab, eqosys.url);
  for (const [path, text] of Object.entries(files)) {
    const r = await tab.eval<{ ok: boolean }>(`__commands.run("page_write_file", ${JSON.stringify({ path, text })})`);
    if (!r.ok) throw new Error(`${who} couldn't write ${path}: ${JSON.stringify(r).slice(0, 300)}`);
  }
  await waitFor(tab, `${who}'s world made`, ROAM_OPEN, 180_000);
  const first = await tab.eval<Galaxy>("agentGalaxy.enter()");
  if (first.signing) {
    await scrawlOnPad(tab, phone);
    await tab.eval(`document.querySelector(".sign-done").click()`);
    await waitFor(tab, "the pad to go", `!agentGalaxy.state().signing`, 15_000);
  }
  return { tab, room: name };
}

const metric = async (tab: Tab, name: string) => ((await tab.call("Performance.getMetrics")).metrics as { name: string; value: number }[]).find((m) => m.name === name)?.value ?? 0;
/** What this Chrome's renderers hold in memory, in MB: every process carrying its profile dir with --type=renderer. */
const renderers = async () => {
  const out = await new Response(Bun.spawn(["ps", "-axo", "rss=,command="]).stdout).text();
  return out.split("\n").filter((l) => l.includes(chrome.dir) && l.includes("--type=renderer")).reduce((n, l) => n + Number(l.trim().split(/\s+/)[0]) / 1024, 0);
};
const mb = (b: number) => Math.round(b / 1e5) / 10;

try {
  // The starter changed by a line, so it counts as the AI's write and the world is made.
  const heavy = small ? { ...STARTER_FILES, "world.js": `${STARTER_FILES["world.js"]}// a baseline\n` } : heavyWorld();
  const chars = Object.values(heavy).reduce((n, t) => n + t.length, 0);
  const a = await person("ada", heavy, false);
  const meA = (await a.tab.eval<Galaxy>("agentGalaxy.enter()")).me!;
  for (let i = 0; i < 300; i++) {
    const saved = await fetch(`${base}/api/r/${a.room}/world`).then((r) => (r.ok ? r.json() : null), () => null);
    if (saved && Object.keys(heavy).every((p) => saved.files?.[p] === heavy[p])) break;
    if (i === 299) throw new Error("A's world never saved");
    await Bun.sleep(200);
  }
  await a.tab.close();

  const b = await person("bob", { "index.html": "<!doctype html><canvas></canvas>" }, true);
  await b.tab.eval("agentGalaxy.leave().then(() => 1)");
  await b.tab.call("Performance.enable");
  await b.tab.call("Emulation.setCPUThrottlingRate", { rate: cpu });
  await Bun.sleep(1500);
  await b.tab.eval(`(() => { const f = window.__gaps = []; let last = performance.now(); const tick = (t) => { f.push(t - last); last = t; requestAnimationFrame(tick); }; requestAnimationFrame(tick); return 1; })()`);
  const heap0 = await metric(b.tab, "JSHeapUsedSize"), rss0 = await renderers();
  let heapPeak = heap0, rssPeak = rss0, sampling = true;
  const sampler = (async () => { while (sampling) { heapPeak = Math.max(heapPeak, await metric(b.tab, "JSHeapUsedSize").catch(() => 0)); rssPeak = Math.max(rssPeak, await renderers()); await Bun.sleep(250); } })();

  const t0 = performance.now();
  const s = await b.tab.eval<Galaxy>("agentGalaxy.enter()");
  await waitFor(b.tab, "A's land next door", `agentGalaxy.state().shows["${meA.x},${meA.y}"] === "land"`, 120_000, "agentGalaxy.state().shows", 50);
  const landMs = performance.now() - t0;
  const t1 = performance.now();
  await b.tab.eval(`agentGalaxy.walk(${(meA.x - s.plot!.x) * 0.9}, ${(meA.y - s.plot!.y) * 0.9}).then(() => 1)`);
  await waitFor(b.tab, "on A's plot", `agentGalaxy.state().live?.kind === "neighbour"`, 60_000, "agentGalaxy.state().live", 50);
  const walkMs = performance.now() - t1;
  await Bun.sleep(5000);
  sampling = false;
  await sampler;
  const gaps = (await b.tab.eval<number[]>("window.__gaps")).slice(1).sort((x, y) => x - y);
  const at = (q: number) => Math.round(gaps[Math.min(gaps.length - 1, Math.floor(gaps.length * q))] ?? 0);
  const fps = (await b.tab.eval<Galaxy>("agentGalaxy.state()")).air?.fps ?? null;
  const noise = b.tab.noise.filter((n) => !n.startsWith("HTTP "));
  console.log(JSON.stringify({
    world: small ? "starter desert" : "heavy town", chars, cpu: `${cpu}x`, sealed: inProcess ? "in the page's process" : "as desktop Chrome puts them", phone: "390x844 2x touch",
    landMs: Math.round(landMs), walkMs: Math.round(walkMs),
    frames: { n: gaps.length, medianMs: at(0.5), p95Ms: at(0.95), longestMs: Math.round(gaps.at(-1) ?? 0), galaxyFps: fps },
    heapMB: { before: mb(heap0), peak: mb(heapPeak) }, renderersMB: { before: Math.round(rss0), peak: Math.round(rssPeak) },
    errors: noise,
  }, null, 2));
} finally {
  stop();
}

// The open world's frame budget, measured the same way every round of the climb (#3664):
//   bun scripts/walk-budget.ts [--seconds 90] [--json out.json] [--only desktop|phone] [--party 1,6] [--profile dir] [--dev]
// Builds the game, serves the build (`--dev`: the dev server, no build, for a Mac that must not make one; its load numbers mean nothing), and per viewport (desktop 1280x720, phone 390x844 at 2x with touch) opens a cold tab:
// the time and bytes until the first walkable frame (the world shown, its ground loaded, all three patches built), then a
// fixed walk at 11:00 in calm weather from region 1's arena toward region 5's, across the border into region 3, at RUN m/s.
// It prints the mean frame and the main thread's script in one over the walk's second half (everyone loaded), the 95th-percentile and worst frame, the frames over 50 ms (and how far along each came), draw calls and JS heap
// at the start and end of the walk, the most triangles in a frame, and the shader programs compiled before and during it (a compile mid-walk is a hitch). Real GPU numbers: chrome.ts runs headless Chrome on Metal on a Mac.
// test/budget.test.ts holds the limits and runs this with MM_BUDGET=1.
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { freePort, launchChrome, openTab, startVite } from "../../../scripts/chrome.ts";
import { startProfile, stopProfile, type Hot } from "../../../scripts/profile.ts";
import { arr, bool, check, num, nul, obj, str, type Of } from "@rustybuns/util/guard";

// Region 1's arena toward region 5's: the line runs on open ground into region 3 at about 5.7 km, a border that is
// open from the start (beat 1 to 3). The walk starts half its length short of that border.
const AIM = 5, TO = 3;
const RUN = 12; // metres a second: over twice a run (src/net/party.ts PACE, 5) on purpose, the stress case, so 90 s crosses the near patch's 64 m snap ~17 times and the mid's twice
const app = resolve(import.meta.dir, "..");

/** Runs in the page from its first script: marks the first frame the world can be walked in. */
const WATCH = `(() => {
  const tick = () => {
    const s = window.mythicMasters?.world?.state?.();
    const p = s?.ground?.patches;
    if (s && s.ground.loaded && p && !p.dirty.some(Boolean)) { window.__walkable = performance.now(); return; }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
})()`;

/** Runs in the page: the walk itself. Each frame puts you RUN m/s further along the line, and the frame's length is kept. */
const WALK = (secs: number, party: number) => `(() => {
  const w = mythicMasters.world;
  for (const n of [1, 2, 3]) w.beat(n);
  w.setHour(11); w.setWeather({ rain: 0, snow: 0, mist: 0 });
  // the wild ones roam and are drawn, but walking into one starts no fight: the walk measures the world, not an arena
  w.peace(true);
  const at = () => { const s = w.state(); return { x: s.x, z: s.z }; };
  w.travel(${AIM}); const b = at();
  w.travel(1); mythicMasters.director.cut();
  const arena = at();
  if (Math.hypot(b.x - arena.x, b.z - arena.z) < 100) throw new Error('region ${AIM} is not open from region 1');
  const len = Math.hypot(b.x - arena.x, b.z - arena.z), ux = (b.x - arena.x) / len, uz = (b.z - arena.z) / len;
  // the first metre along the line that is region ${TO}'s ground, then start half a walk short of it
  let hi = 0;
  while (hi < len) { hi += 25; w.teleport(arena.x + ux * hi, arena.z + uz * hi); if (w.state().region === ${TO}) break; }
  const back = Math.max(0, hi - ${(RUN * secs) / 2});
  const a = { x: arena.x + ux * back, z: arena.z + uz * back };
  w.teleport(a.x, a.z);
  const PARTY = ${JSON.stringify(FRIENDS.slice(0, Math.max(0, party - 1)))};
  const out = window.__walk = { border: Math.round(hi - back), frames: [], long: [], worst: 0, worstAt: 0, samples: [], regions: [w.state().region], metres: 0, fought: false, done: false };
  const heap = () => performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null;
  let t0 = 0, last = 0, d = 0, waited = 0;
  const step = (now) => {
    // the pieces the beats opened rise first, under their camera shot; the walk starts on settled ground
    if (!t0) { const s = waited++ % 30 === 0 ? w.state() : null; if (s && !s.rising.length && !s.shot && s.ground.patches.dirty.every((x) => !x)) t0 = last = now; else if (waited > 60 * 60) throw new Error('the ground never settled'); requestAnimationFrame(step); return; }
    const dt = now - last; last = now; out.frames.push(dt);
    if (dt > 50 && out.frames.length > 10) out.long.push(Math.round(d));
    if (dt > out.worst && out.frames.length > 10) { out.worst = dt; out.worstAt = Math.round(d); }
    d += ${RUN / 1000} * dt;
    w.teleport(a.x + ux * d, a.z + uz * d);
    // the party's other walkers join together a few frames in (so their arrival is measured) and keep pace in a column behind
    if (${party} > 1 && out.frames.length >= 20) w.friends(PARTY.map((f, i) => ({ ...f, x: a.x + ux * (d - 6 - 5 * (i >> 1)) + uz * (i & 1 ? 3 : -3), z: a.z + uz * (d - 6 - 5 * (i >> 1)) - ux * (i & 1 ? 3 : -3), yaw: Math.atan2(uz, ux) })), dt / 1000);
    if (out.frames.length % 120 === 0) { const r = w.state().region; if (r !== out.regions[out.regions.length - 1]) out.regions.push(r); }
    if (out.frames.length % 30 === 0) out.samples.push({ heap: heap(), ...mythicMasters.perf() });
    if (now - t0 < ${secs * 1000}) requestAnimationFrame(step); else { out.metres = Math.round(d); out.fought = !!mythicMasters.state(); w.peace(false); out.done = true; }
  };
  requestAnimationFrame(step);
  return true;
})()`;

/** The rest of a party of six: five friends, each leading a beast with two following, every one a different beast (the most
 * that can come in at once: a party of friends who all lead the same beast shares its files and shaders). */
const FRIENDS = [
  ["agropelter", "ahuizotl", "black-shuck"], ["boitata", "bunyip", "cadejo"], ["camahueto", "champ", "chimera"],
  ["chupacabra", "curupira", "dokkaebi"], ["dover-demon", "drop-bear", "hodag"],
].map(([lead, ...follow], i) => ({ id: `friend-${i}`, name: `Friend ${i + 1}`, lead, follow }));

const n = () => num(-1e15, 1e15);
const Sample = obj({ heap: nul(n()), calls: n(), triangles: n(), geometries: n(), programs: n() });
const Walk = obj({ border: n(), frames: arr(n(), 1e6), long: arr(n(), 1e5), worstAt: n(), samples: arr(Sample, 1e5), regions: arr(n(), 100), metres: n(), fought: bool(), done: bool() });

const Metrics = obj({ metrics: arr(obj({ name: str(80), value: n() }), 200) });

const pct = (xs: number[], p: number) => { const s = [...xs].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(s.length * p))] ?? NaN; };
const r1 = (x: number) => +x.toFixed(1);

/** One viewport's walk, in numbers. */
export interface Row {
  view: "desktop" | "phone";
  /** Walkers in the party: you, and the friends walking with you (each leads one beast with two following). */
  party: number;
  /** Seconds and MB from navigation to the first walkable frame, cache off. */
  loadS: number; loadMB: number;
  frames: number; metres: number; regions: number[];
  /** ms a frame over the second half of the walk, and how much of it is script */ mean: number; script: number;
  p50: number; p95: number; max: number; /** metres along the walk of the worst frame */ maxAt: number; over50: number; longAt: number[];
  callsMin: number; callsMax: number; trianglesMax: number; programsStart: number; programsEnd: number; /** MB after a collection, before and after the walk; the peak as sampled during it */ heapStart: number; heapEnd: number; heapPeak: number; geometriesStart: number; geometriesEnd: number;
  noise: string[];
  /** With `profile`: the walk's hottest functions by self time (ms) and its biggest allocators (MB), and the files written. */
  hot?: { cpu: Hot[]; heap: Hot[]; files: string[] };
}

/** `parties`: a walk per party size per viewport, e.g. [1, 6]. */
/** `profile`: a directory for a CPU and a heap flame graph of each walk (scripts/profile.ts); it costs a little frame time. */
export async function walkBudget({ seconds = 90, only, parties = [1], profile, dev = false }: { seconds?: number; only?: Row["view"]; parties?: readonly number[]; profile?: string; dev?: boolean } = {}): Promise<Row[]> {
  const { url, stop: unserve } = dev ? await startVite(app) : await serveBuild(!!profile);
  const { cdp, stop } = await launchChrome();
  const rows: Row[] = [];
  try {
    for (const [view, size, mobile] of VIEWS) {
      if (only && only !== view) continue;
      for (const party of parties) {
      const tab = await openTab(cdp, size, mobile);
      await tab.call("Network.setCacheDisabled", { cacheDisabled: true });
      let bytes = 0, walkableAt = 0;
      cdp.on((m) => { if (m.sessionId === tab.sessionId && m.method === "Network.loadingFinished" && !walkableAt) bytes += m.params.encodedDataLength ?? 0; });
      await tab.call("Page.addScriptToEvaluateOnNewDocument", { source: WATCH });
      await tab.call("Page.navigate", { url: `${url}?world=1&a=jackalope` });
      for (let i = 0; i < 120 && !walkableAt; i++) { await Bun.sleep(250); walkableAt = check(n(), await tab.eval<unknown>("window.__walkable ?? null").catch(() => null)) ?? 0; }
      await Bun.sleep(1500);
      // the heap after a collection, so a GC landing mid-walk doesn't read as growth or as a fall
      const settled = async () => { await tab.call("HeapProfiler.collectGarbage"); const u = await tab.call("Runtime.getHeapUsage"); return (check(n(), u?.usedSize) ?? 0) / 1048576; };
      const heapStart = await settled();
      if (profile) await startProfile(tab);
      await tab.call("Performance.enable");
      const spent = async () => { const m = check(Metrics, await tab.call("Performance.getMetrics")); return (m?.metrics.find((x) => x.name === "ScriptDuration")?.value ?? NaN) * 1000; };
      await tab.eval(WALK(seconds, party));
      let walk: Of<typeof Walk> | null = null, half: { at: number; ms: number } | null = null, script = NaN;
      for (let i = 0; i < seconds + 60 && !walk?.done; i++) {
        await Bun.sleep(1000); walk = check(Walk, await tab.eval<unknown>("window.__walk"));
        const ms = await spent(), n = walk?.frames.length ?? 0;
        if (half && !walk?.done) script = (ms - half.ms) / (n - half.at);
        else if (walk && !half && walk.frames.reduce((a, b) => a + b, 0) > seconds * 500) half = { at: n, ms };
      }
      if (!walk?.done) throw new Error(`${view}: the walk didn't finish`);
      if (walk.fought) throw new Error(`${view}: a fight started during the walk, so it measured an arena`);
      const hot = profile ? await stopProfile(tab, profile, `walk-${view}-party${party}`) : undefined;
      const heapEnd = await settled();
      const f = walk.frames.slice(10), late = walk.frames.slice(half?.at ?? 10), first = walk.samples[0]!, end = walk.samples[walk.samples.length - 1]!, calls = walk.samples.map((s) => s.calls);
      const row: Row = {
        view, party, loadS: walkableAt ? +(walkableAt / 1000).toFixed(2) : Infinity, loadMB: r1(bytes / 1048576), frames: f.length, metres: walk.metres, regions: walk.regions,
        mean: r1(late.reduce((a, b) => a + b, 0) / late.length), script: r1(script), p50: r1(pct(f, 0.5)), p95: r1(pct(f, 0.95)), max: r1(Math.max(...f)), maxAt: walk.worstAt, over50: f.filter((x) => x > 50).length, longAt: walk.long,
        callsMin: Math.min(...calls), callsMax: Math.max(...calls), trianglesMax: Math.max(...walk.samples.map((s) => s.triangles)), programsStart: first.programs, programsEnd: end.programs, heapStart: r1(heapStart), heapEnd: r1(heapEnd), heapPeak: Math.max(...walk.samples.map((s) => s.heap ?? 0)), geometriesStart: first.geometries, geometriesEnd: end.geometries,
        noise: tab.noise.slice(0, 3), hot,
      };
      rows.push(row);
      await tab.close();
      }
    }
  } finally { stop(); unserve(); }
  return rows;
}

/** The two sizes every budget is held at. */
export const VIEWS = [["desktop", { w: 1280, h: 720 }, false], ["phone", { w: 390, h: 844 }, true]] as const;
/** Builds the game and serves the build. A profiled one is unminified, so its flame graph names the functions. */
export async function serveBuild(named = false): Promise<{ url: string; stop: () => void }> {
  const dist = mkdtempSync(join(tmpdir(), "mm-budget-"));
  const build = Bun.spawnSync(["bun", "--bun", "x", "vite", "build", "--outDir", dist, "--emptyOutDir", "--logLevel", "error", ...(named ? ["--minify", "false"] : [])], { cwd: app, stderr: "pipe" });
  if (build.exitCode !== 0) throw new Error(build.stderr.toString());
  const port = await freePort();
  const server = Bun.spawn(["bun", "--bun", "x", "vite", "preview", "--outDir", dist, "--port", String(port), "--strictPort", "--host", "127.0.0.1"], { cwd: app, stdout: "ignore", stderr: "ignore" });
  const url = `http://127.0.0.1:${port}/`;
  for (let i = 0; i < 60 && !(await fetch(url).then((r) => r.ok, () => false)); i++) await Bun.sleep(250);
  return { url, stop: () => server.kill() };
}

if (import.meta.main) {
  const argv = process.argv.slice(2), opt = (k: string) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : undefined; };
  const only = opt("--only"), parties = (opt("--party") ?? "1,6").split(",").map(Number).filter((x) => x >= 1 && x <= 6);
  const rows = await walkBudget({ seconds: Number(opt("--seconds") ?? 90), only: only === "desktop" || only === "phone" ? only : undefined, parties, profile: opt("--profile"), dev: argv.includes("--dev") });
  for (const { hot, ...r } of rows) {
    console.log(JSON.stringify(r));
    if (!hot) continue;
    console.log(`  hottest (self ms), then most allocated (MB); flame graphs: ${hot.files.join(", ")}`);
    for (const h of hot.cpu) console.log(`    ${h.value.toFixed(0).padStart(6)} ms ${h.pct.toFixed(1).padStart(5)}%  ${h.fn}  ${h.at}`);
    for (const h of hot.heap) console.log(`    ${h.value.toFixed(1).padStart(6)} MB ${h.pct.toFixed(1).padStart(5)}%  ${h.fn}  ${h.at}`);
  }
  const json = opt("--json");
  if (json) writeFileSync(json, JSON.stringify(rows, null, 2));
}

// The baked beasts (src/baked.ts): every beast's baked copies carry a rig sidecar made from the GLB as it is now, the
// copies fit it, and in the running app a beast loads its baked copy (KTX2 textures through three's transcoder), with
// lower-detail copies for the wild ones roaming far off. The plants grow from their baked copies too, as floats.
import { expect, setDefaultTimeout, test } from "bun:test";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type * as THREE from "three";
import { check } from "@rustybuns/util/guard";
import { f32 } from "@rustybuns/rig";
import { loadGlb } from "@rustybuns/rig/model";
import { shapeLoader } from "@rustybuns/models/glb";
import { BeastRig } from "../src/beasts.ts";
import { bakedPath, DETAILS } from "../src/baked.ts";
import { GROWN, grownGeo } from "../src/world/flora.ts";
import { glbHash } from "../scripts/baked-rigs.ts";
import { chromePath, launchChrome, load, openTab, startVite, waitFor } from "./chrome-kit.ts";

setDefaultTimeout(90_000); // slow: vite serves the game cold, then the walk loads its beasts in headless Chrome (about 20 s warm)

const PUB = join(import.meta.dir, "..", "public");
const buf = (b: Uint8Array): ArrayBuffer => b.slice().buffer;
const sheetAt = (path: string) => check(BeastRig, JSON.parse(readFileSync(join(PUB, path), "utf8")));
const REBAKE = "rebake: bun run bake mythic-masters --go, then bun scripts/baked-rigs.ts in apps/mythic-masters";

test("every beast's baked copies were made from its GLB as it is now", () => {
  const ids = readdirSync(join(PUB, "models")).filter((f) => f.endsWith(".rig.json")).map((f) => f.replace(/\.rig\.json$/, ""));
  expect(ids.length).toBeGreaterThan(70);
  const stale = ids.filter((id) => {
    const from = glbHash(readFileSync(join(PUB, "models", `${id}.glb`)));
    return DETAILS.some((d) => { try { return sheetAt(`${bakedPath(id, d)}.rig.json`)?.from !== from; } catch { return true; } });
  });
  if (stale.length) throw new Error(`${stale.join(", ")}: the baked copies are older than the GLB. ${REBAKE}`);
});

test("a lower-detail copy has a weight for every vertex and stands where the full beast does", async () => {
  const id = "hodag", original = await loadGlb(buf(readFileSync(join(PUB, "models", `${id}.glb`))), id);
  for (const d of DETAILS) {
    const sheet = sheetAt(`${bakedPath(id, d)}.rig.json`)!;
    const copy = await loadGlb(buf(readFileSync(join(PUB, `${bakedPath(id, d)}.glb`))), id, undefined, { loader: shapeLoader(), fitTo: sheet.fitTo });
    const n = copy.positions.length / 3, w = f32(sheet.skinWeight);
    expect(w.length).toBe(n * 4);
    for (let i = 0; i < n; i += 97) expect(w[i * 4]! + w[i * 4 + 1]! + w[i * 4 + 2]! + w[i * 4 + 3]!).toBeCloseTo(1, 2);
    if (d) expect(copy.triangles).toBeLessThan(original.triangles);
    // fitted by the original's box, so its feet are on the same ground and it is no bigger
    const lo = Math.min(...copy.positions.filter((_, k) => k % 3 === 1)), hi = Math.max(...copy.positions.filter((_, k) => k % 3 === 1));
    expect(Math.abs(lo)).toBeLessThan(0.01); // a lower-detail copy may lose the lowest corner of a toe
    expect(hi).toBeLessThanOrEqual(Math.max(...original.positions.filter((_, k) => k % 3 === 1)) + 1e-3);
  }
});

test("a plant's baked copy grows the same shape as its original, nothing clipped by its 16-bit positions", async () => {
  const box = (g: THREE.BufferGeometry) => (g.computeBoundingBox(), [...g.boundingBox!.min.toArray(), ...g.boundingBox!.max.toArray()]);
  const read = (path: string) => shapeLoader().parseAsync(buf(readFileSync(join(PUB, path))), "");
  for (const id of GROWN) {
    const [original, baked] = await Promise.all([read(`models/flora/${id}.glb`), read(`baked/models/flora/${id}.glb`)]);
    const a = grownGeo(original.scene, id)!, b = grownGeo(baked.scene, id)!;
    for (const k of ["near", "far"] as const) {
      const want = box(a[k]), got = box(b[k]);
      want.forEach((v, i) => expect(Math.abs(v - got[i]!), `${id} ${k}`).toBeLessThan(0.02));
      expect(b[k].attributes.position!.array).toBeInstanceOf(Float32Array);
    }
  }
});

test.skipIf(!chromePath())("on the walk, your beast loads its baked copy, and wild ones far off load lower-detail copies", async () => {
  const [chrome, vite] = await Promise.all([launchChrome(), startVite(new URL("..", import.meta.url).pathname)]);
  try {
    const tab = await openTab(chrome.cdp, { w: 1280, h: 720 }, false, true);
    // vite serves the game as hundreds of modules: room in the resource list for the transcoder and the models after them
    await tab.call("Page.addScriptToEvaluateOnNewDocument", { source: "performance.setResourceTimingBufferSize(20000)" });
    await load(chrome.cdp, tab, new URL("/?world=1&a=hodag&draw=0&quality=low", vite.url).href, 3000);
    await waitFor(tab, "the world", "!!mythicMasters.world.state()", 60_000);
    await waitFor(tab, "the hodag from its baked copy", `mythicMasters.beasts().hodag === "baked/models/hodag.glb"`, 60_000, "mythicMasters.beasts()");
    // no fights on this walk. Hop round the open region until a wild one roams near, then stand 50 m off from it
    await tab.eval("mythicMasters.world.peace(true)");
    type Spot = { x: number; z: number };
    // in the page: hop in rings of 120 m round the start, giving each spot 45 frames for a wild one to roam in
    const wild = await tab.eval<Spot | null>(`(async () => {
      const W = mythicMasters.world, s0 = W.state(), frame = () => new Promise((r) => requestAnimationFrame(r));
      for (let ring = 0; ring <= 4; ring++) for (let k = 0, n = Math.max(1, ring * 6); k < n; k++) {
        const a = (k / n) * 2 * Math.PI;
        if (!W.teleport(s0.x + Math.cos(a) * ring * 120, s0.z + Math.sin(a) * ring * 120)) continue;
        for (let f = 0; f < 45; f++) { const w = W.state()?.wilds[0]; if (w) return w; await frame(); }
      }
      return null;
    })()`);
    expect(wild).not.toBeNull();
    const away = await tab.eval<boolean>(`[[50, 0], [-50, 0], [0, 50], [0, -50], [36, 36], [-36, -36]].some(([dx, dz]) => mythicMasters.world.teleport(${wild!.x} + dx, ${wild!.z} + dz))`);
    expect(away).toBe(true);
    await waitFor(tab, "a wild one far off in a lower-detail copy", `Object.keys(mythicMasters.beasts()).some((k) => /\\.lod[12]$/.test(k))`, 60_000, "({ beasts: mythicMasters.beasts(), me: mythicMasters.world.state() && [mythicMasters.world.state().x, mythicMasters.world.state().z], wilds: mythicMasters.world.state()?.wilds })");
    const fetched = await tab.eval<string[]>(`performance.getEntriesByType("resource").map((e) => new URL(e.name).pathname)`);
    expect(fetched).toContain("/basis/basis_transcoder.wasm");
    expect(JSON.stringify(fetched.filter((p) => /^\/models\/[a-z-]+\.glb$/.test(p)))).toBe("[]"); // no beast fell back to its original
    expect(fetched.some((p) => p.startsWith("/baked/models/flora/"))).toBe(true); // the plants grow from their baked copies
    expect(JSON.stringify(fetched.filter((p) => p.startsWith("/models/flora/")))).toBe("[]");
  } finally {
    chrome.stop(); vite.stop();
  }
});

// The dev server answers /basis/ from three's own copy (basis-vite's middleware); a deployed page has only what `vite
// build` wrote, so this one builds, serves the output as the Worker's assets would, and loads a beast whose KTX2
// textures must go through the transcoder the build emitted.
test.skipIf(!chromePath())("from the built site, your beast loads its baked copy and its KTX2 textures transcode, with nothing missing", async () => {
  const app = new URL("..", import.meta.url).pathname, out = mkdtempSync(join(tmpdir(), "mythic-built-"));
  const missing: string[] = [];
  let site: ReturnType<typeof Bun.serve> | undefined, chrome: Awaited<ReturnType<typeof launchChrome>> | undefined;
  try {
    const build = Bun.spawn(["bun", "--bun", "x", "vite", "build", "--outDir", out, "--emptyOutDir", "--logLevel", "error"], { cwd: app, stdout: "ignore", stderr: "pipe" });
    const said = new Response(build.stderr).text();
    [chrome] = await Promise.all([launchChrome(), build.exited]);
    if (build.exitCode) throw new Error(`vite build exited ${build.exitCode}: ${await said}`);
    expect(existsSync(join(out, "basis", "basis_transcoder.wasm"))).toBe(true);
    site = Bun.serve({ port: 0, hostname: "127.0.0.1", fetch: (req) => {
      const path = decodeURIComponent(new URL(req.url).pathname), file = Bun.file(join(out, path.endsWith("/") ? `${path}index.html` : path));
      return file.exists().then((ok) => (ok ? new Response(file) : (missing.push(path), new Response("missing", { status: 404 }))));
    } });
    const tab = await openTab(chrome.cdp, { w: 1280, h: 720 }, false, true);
    // KTX2Loader transcodes in workers: count their answers, a "transcode" for each texture read and an "error" for each that failed
    await tab.call("Page.addScriptToEvaluateOnNewDocument", { source: `(() => {
      const told = (globalThis.__transcoded = { ok: 0, failed: 0 }), Plain = Worker;
      globalThis.Worker = class extends Plain { constructor(...a) { super(...a); this.addEventListener("message", (e) => { const t = e.data?.type; if (t === "transcode") told.ok++; else if (t === "error") told.failed++; }); } };
    })()` });
    await load(chrome.cdp, tab, `http://127.0.0.1:${site.port}/?world=1&a=hodag&draw=0&quality=low`, 3000);
    await waitFor(tab, "the world", "!!mythicMasters.world.state()", 60_000);
    await waitFor(tab, "the hodag from its baked copy", `mythicMasters.beasts().hodag === "baked/models/hodag.glb"`, 60_000, "mythicMasters.beasts()");
    const told = await tab.eval<{ ok: number; failed: number }>("globalThis.__transcoded");
    expect(told.failed).toBe(0);
    expect(told.ok).toBeGreaterThan(0); // the hodag's baked copy carries KTX2 textures (KHR_texture_basisu)
    expect(missing).toEqual([]);
    expect(tab.noise.filter((n) => /texture|basis|ktx2|HTTP 4/i.test(n))).toEqual([]);
  } finally {
    chrome?.stop(); void site?.stop(true); rmSync(out, { recursive: true, force: true });
  }
});

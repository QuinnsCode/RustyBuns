// How smoothly each beast walks the open world, in numbers (#8226): the same `Walker3d` the world drives, sampled at
// 120 Hz with no browser, over ground cut into flat facets.
//
//   bun scripts/walk-smooth.ts [id ...] [--json out.json] [--against before.json] [--part 1/3]
// Two walks a beast: `line` is a place in your line-up (stand, walk, run, up a slope, a square turn at a run, a
// dead stop), `wild` is a den's lap (world.ts `wildsNear`). For each it prints
//   jerk    the 99th percentile of the third derivative of the drawn hips, head and feet, in heights a second cubed
//   slide   how far a planted foot is dragged over the ground: the worst stance, and all of it as a share of the way walked
//   turn    the fastest the body spins, in degrees a second
//   ms      what one update costs
import { join } from "node:path";
import { num, obj, type Of, rec } from "@rustybuns/util/guard";
import * as THREE from "three";
import type { Puppet } from "../src/beasts.ts";
import { PACE } from "../src/net/party.ts";
import { creature, ROSTER } from "../src/roster.ts";
import { alongTrail, Walker3d, type Crumb } from "../src/world/walker3d.ts";

const HZ = 120, DT = 1 / HZ, APP = join(import.meta.dir, "..");

/** The page's files, read off the disk. */
export function serveFiles() {
  const real = globalThis.fetch;
  const local = async (url: string) => { const f = Bun.file(join(APP, "public", new URL(url, "http://x").pathname)); return (await f.exists()) ? new Response(f) : new Response(null, { status: 404 }); };
  globalThis.fetch = Object.assign((url: string | URL | Request) => local(typeof url === "string" ? url : url instanceof URL ? url.href : url.url), { preconnect: real.preconnect });
  return () => { globalThis.fetch = real; };
}

/** Ground as the relief patch draws it: heights on a 1.5 m lattice, straight between them. */
export const facets = () => (x: number, z: number) => {
  const C = 1.5, at = (i: number, j: number) => { const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return (s - Math.floor(s)) * 0.24; };
  const i = Math.floor(x / C), j = Math.floor(z / C), u = x / C - i, v = z / C - j;
  return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v;
};

type Path = (t: number) => { x: number; z: number; yaw: number };
/** You, stepped the way view.ts steps you, and a place in the line-up behind. */
export function linePath(place: number): Path {
  const me = { x: 0, z: 0 }, crumbs: Crumb[] = [];
  let yaw = 0, was = 0;
  return (t) => {
    const dt = t - was, leg = t % 9; was = t;
    const v = leg < 1 ? 0 : leg < 4 ? PACE.walk : leg < 7.5 ? PACE.run : 0;
    if (v) yaw = leg < 6 ? 0 : Math.PI / 2;
    me.x += Math.cos(yaw) * v * dt; me.z += Math.sin(yaw) * v * dt;
    const last = crumbs[0];
    if (!last || Math.hypot(last.x - me.x, last.z - me.z) > 0.8) { crumbs.unshift({ ...me, yaw }); crumbs.length = Math.min(crumbs.length, 40); }
    return alongTrail(crumbs, me.x, me.z, yaw, place);
  };
}
const wildPath: Path = (t) => { const ang = t * 0.05, rr = 14 + 8 * Math.sin(t * 0.11); return { x: Math.cos(ang) * rr, z: Math.sin(ang) * rr, yaw: ang + Math.PI / 2 }; };

const n = num(0, Infinity), smooth = obj({ hips: n, head: n, feet: n, slide: n, drag: n, turn: n, ms: n });
export type Smooth = Of<typeof smooth>;
/** What `--json` writes and `--against` reads: both walks of each beast. */
const walks = rec(obj({ line: smooth, wild: smooth }));

const p99 = (a: number[]) => a.sort((x, y) => x - y)[Math.floor(a.length * 0.99)] ?? 0;

/** Walks one beast `secs` and measures what is drawn. */
export async function measure(id: string, path: Path, secs: number, ground: (x: number, z: number) => number, lod?: [number, number]): Promise<Smooth> {
  const c = creature(id), w = new Walker3d(c, new THREE.Group(), c.archetype === "flyer");
  if (lod) w.lod(...lod);
  for (let i = 0; i < 500 && !w.loaded; i++) await Bun.sleep(2);
  if (!w.loaded) throw new Error(`${id} did not load`);
  // the drawn bones are private to the puppet: this audit is the one reader
  const p: Puppet = w["puppet"]!, bones = p["bones"], feet = p["feet"], heads = p["head"], tall = p.tall;
  const track = [bones[0]!, ...heads.slice(0, 1).map((h) => bones[h.tip]!), ...feet.map((f) => bones[f.tip]!)];
  const hist: THREE.Vector3[][] = track.map(() => []), jerks: number[][] = [[], [], []];
  const held = feet.map(() => ({ at: new THREE.Vector3(), on: false, far: 0 }));
  let slide = 0, drag = 0, way = 0, turn = 0, cost = 0, n = 0, yawWas = NaN;
  const hipWas = new THREE.Vector3();
  for (let t = 0; t < secs; t += DT) {
    const at = path(t), t0 = performance.now();
    w.update(at.x, ground, at.z, at.yaw, DT);
    cost += performance.now() - t0; n++;
    p.group.updateMatrixWorld(true);
    const yaw = p.group.rotation.y;
    if (t > 0.5) turn = Math.max(turn, Math.abs(Math.atan2(Math.sin(yaw - yawWas), Math.cos(yaw - yawWas))) * HZ * 180 / Math.PI);
    yawWas = yaw;
    track.forEach((b, i) => {
      const h = hist[i]!; h.push(b.getWorldPosition(new THREE.Vector3())); if (h.length > 4) h.shift();
      if (t < 0.5 || h.length < 4) return;
      const [a, b1, c1, d] = [h[0]!, h[1]!, h[2]!, h[3]!];
      const j = Math.hypot(d.x - 3 * c1.x + 3 * b1.x - a.x, d.y - 3 * c1.y + 3 * b1.y - a.y, d.z - 3 * c1.z + 3 * b1.z - a.z) / DT ** 3 / tall;
      jerks[i === 0 ? 0 : i <= Math.min(1, heads.length) ? 1 : 2]!.push(j);
    });
    const hip = hist[0]!.at(-1)!;
    if (t > 0.5) way += Math.hypot(hip.x - hipWas.x, hip.z - hipWas.z);
    hipWas.copy(hip);
    if (!p["landed"]) continue;
    const first = track.length - feet.length;
    feet.forEach((f, i) => {
      const q = hist[first + i]!.at(-1)!, s = held[i]!, down = f.t >= 1;
      if (down && s.on && t > 0.5) { const prev = hist[first + i]!.at(-2)!; drag += Math.hypot(q.x - prev.x, q.z - prev.z) / feet.length; s.far = Math.max(s.far, Math.hypot(q.x - s.at.x, q.z - s.at.z)); slide = Math.max(slide, s.far); }
      else if (down) { s.at.copy(q); s.far = 0; }
      s.on = down;
    });
  }
  w.dispose();
  return { hips: p99(jerks[0]!), head: p99(jerks[1]!), feet: p99(jerks[2]!), slide: slide / tall, drag: drag / (way || 1), turn, ms: cost / n };
}

const flat = facets();
/** Flat for 8 m, then one in four up. */
const hill = (x: number, z: number) => flat(x, z) + Math.max(0, x - 8) * 0.25;
/** The line-up's walk on the flat facets and then up a slope, and a den's lap. */
export const lineWalk = (id: string, lod: [number, number] = [1, 3]) => measure(id, linePath(1), 9, hill, lod);
export const wildWalk = (id: string) => measure(id, wildPath, 5, flat);

/** The share of a walk on the flat each foot spends on the ground (#8254): about 0.7 for a walking elephant, dog or man in
 *  Muybridge's plates 733, 704 and 1, half at a trot. Fewest first; empty for a beast with no feet, or one on the wing. */
export async function feetDown(id: string, secs = 5): Promise<number[]> {
  const c = creature(id), w = new Walker3d(c, new THREE.Group());
  for (let i = 0; i < 500 && !w.loaded; i++) await Bun.sleep(2);
  if (!w.loaded) throw new Error(`${id} did not load`);
  const feet = w["puppet"]!["feet"], down = feet.map(() => 0), hz = 60, from = 2 * hz;
  for (let i = 0; i < from + secs * hz; i++) {
    w.update((PACE.walk * i) / hz, () => 0, 0, 0, 1 / hz);
    if (i >= from) feet.forEach((f, k) => { if (f.t >= 1) down[k]! += 1 / (secs * hz); });
  }
  w.dispose();
  return down.sort((a, b) => a - b);
}

if (import.meta.main) {
  const argv = process.argv.slice(2), opt = (k: string) => { const i = argv.indexOf(k); return i < 0 ? undefined : argv.splice(i, 2)[1]; };
  const json = opt("--json"), against = opt("--against");
  serveFiles();
  const was = walks(against ? await Bun.file(against).json() : {});
  const all: Of<typeof walks> = {};
  const cell = (k: keyof Smooth, now: Smooth, old?: Smooth) => {
    const f = (v: number) => (k === "ms" ? v.toFixed(2) : k === "slide" || k === "drag" ? `${(v * 100).toFixed(0)}%` : v.toFixed(0));
    return old ? `${f(old[k])} → ${f(now[k])}` : f(now[k]);
  };
  const cols = ["hips", "head", "feet", "slide", "drag", "turn", "ms"] as const;
  console.log(`| beast | ${cols.map((k) => `line ${k}`).join(" | ")} | ${cols.map((k) => `wild ${k}`).join(" | ")} |\n|---|${"---|".repeat(14)}`);
  const [part, parts] = (opt("--part") ?? "1/1").split("/").map(Number);
  const ids = (argv.length ? argv : ROSTER.map((c) => c.id)).filter((_, i) => i % parts! === part! - 1);
  for (const id of ids) {
    const r = all[id] = { line: await lineWalk(id), wild: await wildWalk(id) };
    console.log(`| ${id} | ${cols.map((k) => cell(k, r.line, was[id]?.line)).join(" | ")} | ${cols.map((k) => cell(k, r.wild, was[id]?.wild)).join(" | ")} |`);
  }
  if (json === "-") console.log(JSON.stringify(all)); else if (json) await Bun.write(json, JSON.stringify(all));
}

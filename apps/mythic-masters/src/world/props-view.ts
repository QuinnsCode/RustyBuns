// The region props (props.ts) drawn. The still ones of a region are one batched mesh: every kind at three details in one
// draw call, each thing culled on its own and swapped to fewer triangles as it gets further off. The living ones are one
// instanced mesh a kind and detail, with their legs, wings and heads moved in the vertex shader, so a flock costs what
// one bird does. Shapes are built in a worker (prop-models/worker.ts) as you come near a region, and put away when you
// have left it. view.ts hands this the ground, the camera's place and the hour, and toasts what the Book says.
import * as THREE from "three";
import { esc } from "@rustybuns/util";
import { icon } from "../icons.ts";
import { plantBudget } from "./flora.ts";
import type { Ask, Built } from "./prop-models/worker.ts";
import { being, KINDS, lineOf, mind, propsNear, propsOf, speaksAt, VALLEY_N, type Being, type Prop, type PropClass, type PropKind } from "./props.ts";

type Detail = 0 | 1 | 2;
const DETAILS: readonly Detail[] = [0, 1, 2];
/** Metres off (off its edge, for a round one 110 m across): nearer than the first drawn whole, than the second across-a-clearing, than the third far; past it, not at all. */
export const REACH: Record<PropClass, readonly [number, number, number]> = { big: [58, 170, 1100], walk: [26, 80, 330], alive: [15, 45, 120] };
const WAKE_R = 1150, SLEEP_R = 1700; // a region's props are built this near one of them, and put away past the other
const WHOLE_LOD = 60;           // flora.ts's own swap on the best picture
const HERD = 24;                     // the most of one living kind near you at once
/** Long low things that lie along the ground's slope; the rest stand up straight. Walk-ups lie too. */
const LIES: ReadonlySet<string> = new Set(["trestle", "shipwreck", "steamer", "nurse-log", "rollway"]);
const SAVE = "mythic-masters.world.props";

const NOISE = `
float pHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float pNoise(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(pHash(i), pHash(i + vec3(1,0,0)), f.x), mix(pHash(i + vec3(0,1,0)), pHash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(pHash(i + vec3(0,0,1)), pHash(i + vec3(1,0,1)), f.x), mix(pHash(i + vec3(0,1,1)), pHash(i + vec3(1,1,1)), f.x), f.y), f.z); }`;

/** What every prop shares: the kit's vertex colours, their glow after dark, and a weathering no two boards share. */
function weathered(m: THREE.MeshStandardMaterial, night: { value: number }, vertex: (s: string) => string, uniforms: Record<string, { value: unknown }>, grain: number, key: string) {
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms, { uNight: night });
    sh.vertexShader = vertex(sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vOwn;"));
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", `#include <common>\nvarying vec3 vOwn;\nuniform float uNight;${NOISE}`)
      .replace("#include <color_fragment>", `#include <color_fragment>
  float worn = pNoise(vOwn * vec3(5.0, 0.9, 5.0)) * 0.6 + pNoise(vOwn * 1.1 + 7.0) * 0.4;
  diffuseColor.rgb *= 1.0 + (worn - 0.5) * ${grain.toFixed(2)} * (1.0 - vColor.a);`)
      .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\n  totalEmissiveRadiance += vColor.rgb * vColor.a * (0.3 + 2.2 * uNight);");
  };
  m.customProgramCacheKey = () => key;
  return m;
}
/** The still props' material: wheels turn on the clock. */
export const propMaterial = (time: { value: number }, night: { value: number }) =>
  weathered(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }), night, (s) => s
    .replace("#include <common>", "#include <common>\nattribute vec3 spin;\nuniform float uTime;\nvec3 spun(vec3 p, vec2 hub) { float a = uTime * spin.z, c = cos(a), n = sin(a); p.xy -= hub; return vec3(p.x * c - p.y * n + hub.x, p.x * n + p.y * c + hub.y, p.z); }")
    .replace("#include <beginnormal_vertex>", "#include <beginnormal_vertex>\n  if (spin.z != 0.0) objectNormal = spun(objectNormal, vec2(0.0));")
    .replace("#include <begin_vertex>", "#include <begin_vertex>\n  vOwn = position;\n  if (spin.z != 0.0) transformed = spun(transformed, spin.xy);"), { uTime: time }, 0.42, "prop");
/** A living one's: `pose` is its phase, stride, wings and tuck (props.ts Being); `limb` which joint a vertex moves about. */
export const critterMaterial = (night: { value: number }) =>
  weathered(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75 }), night, (s) => s
    .replace("#include <common>", "#include <common>\nattribute vec4 limb;\nattribute vec4 pose;\nvec2 bent(vec2 p, float a) { float c = cos(a), n = sin(a); return vec2(p.x * c - p.y * n, p.x * n + p.y * c); }")
    .replace("#include <begin_vertex>", `#include <begin_vertex>
  vOwn = position;
  float part = floor(limb.w), off = fract(limb.w) * 6.2832;
  vec3 q = transformed - limb.xyz;
  if (part == 1.0) { q.xy = bent(q.xy, sin(pose.x + off) * 0.75 * pose.y - pose.z * 1.1); transformed = limb.xyz + q; }
  else if (part == 2.0) {
    float out_ = abs(q.z), side = sign(position.z - limb.z + 0.0001) , fold = 1.0 - pose.z;
    q.z *= mix(1.0, 0.16, fold); q.y -= out_ * 0.42 * fold; q.x -= out_ * 0.55 * fold;
    q.zy = bent(vec2(q.z * side, q.y), (sin(pose.x + off) * 0.85 + 0.15) * pose.z) * vec2(side, 1.0);
    transformed = limb.xyz + q;
  }
  else if (part == 3.0) { q *= 1.0 - 0.88 * pose.w; q.x += sin(pose.x * 2.0) * 0.02 * pose.y; q.xy = bent(q.xy, sin(pose.x * 0.31) * 0.05); transformed = limb.xyz + q; }
  else if (part == 4.0) { q.xy = bent(q.xy, sin(pose.x * 0.5) * 0.1 * (0.4 + pose.y)); transformed = limb.xyz + q; }
  else if (part == 5.0) { q.xy = bent(q.xy, pose.w * 0.62); transformed = limb.xyz + q; }
  transformed.y += abs(sin(pose.x)) * 0.05 * pose.y;`), {}, 0.14, "prop-critter");

/** The worker's numbers as a geometry. */
export function geometryOf(b: Built): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(b.position, 3)); g.setAttribute("normal", new THREE.BufferAttribute(b.normal, 3));
  g.setAttribute("color", new THREE.BufferAttribute(b.color, 4, true)); g.setAttribute(b.living ? "limb" : "spin", new THREE.BufferAttribute(b.aux, b.living ? 4 : 3));
  return g;
}

interface Still { p: Prop; id: number; d: Detail; y: number }
interface Herd { kind: PropKind; meshes: { mesh: THREE.InstancedMesh; pose: THREE.InstancedBufferAttribute }[] }
/** One region's props on the GPU, or on their way there. */
interface Stand { n: number; built: Map<string, Built>; want: number; batch?: THREE.BatchedMesh; geo: Map<string, number>; stills: Still[]; herds: Herd[] }

export function propsView(group: THREE.Group, groundY: (x: number, z: number) => number) {
  const time = { value: 0 }, night = { value: 0 }, still = propMaterial(time, night), fur = critterMaterial(night);
  const stands = new Map<number, Stand>(), beings = new Map<string, Being>();
  let worker: Worker | null = null, read = new Set<string>(), turn = 0, last = { x: NaN, z: NaN }, vel = { x: 0, z: 0 }, shown = 0, triangles = 0, startled = false;
  try { const s: unknown = JSON.parse(localStorage.getItem(SAVE) ?? "[]"); if (Array.isArray(s)) read = new Set(s.filter((v): v is string => typeof v === "string")); } catch { /* none yet */ }
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, "YXZ"), at = new THREE.Vector3(), sc = new THREE.Vector3(), tint = new THREE.Color();

  function wake(n: number): Stand {
    if (!worker) {
      worker = new Worker(new URL("./prop-models/worker.ts", import.meta.url), { type: "module" });
      worker.onmessage = (ev: MessageEvent<Built>) => { const n = KINDS.find((k) => k.id === ev.data.id)?.n; if (n !== undefined) stands.get(n)?.built.set(`${ev.data.id}:${ev.data.d}`, ev.data); };
    }
    const s: Stand = { n, built: new Map(), want: 0, geo: new Map(), stills: [], herds: [] };
    stands.set(n, s);
    for (const k of KINDS) if (k.n === n) for (const d of DETAILS) { s.want++; worker.postMessage({ id: k.id, d, living: k.class === "alive" } satisfies Ask); }
    return s;
  }
  /** Everything built is here: the batch, sized to fit, and the living ones' meshes. Their shapes go in one a frame. */
  function stand(s: Stand) {
    const kinds = KINDS.filter((k) => k.n === s.n), stills = propsOf(s.n).filter((p) => p.kind.class !== "alive");
    let verts = 0;
    for (const k of kinds) if (k.class !== "alive") for (const d of DETAILS) verts += s.built.get(`${k.id}:${d}`)!.position.length / 3;
    const b = new THREE.BatchedMesh(stills.length, verts, 0, still);
    b.sortObjects = false; b.frustumCulled = false; b.castShadow = false; b.receiveShadow = true;
    b.visible = false; // until its first shape is in: an empty one has no colours to compile a shader for
    group.add(b); s.batch = b;
    s.stills = stills.map((p) => ({ p, id: -1, d: 2, y: NaN }));
    for (const kind of kinds) if (kind.class === "alive") s.herds.push({ kind, meshes: DETAILS.map((d) => {
      const g = geometryOf(s.built.get(`${kind.id}:${d}`)!), pose = new THREE.InstancedBufferAttribute(new Float32Array(HERD * 4), 4).setUsage(THREE.DynamicDrawUsage);
      g.setAttribute("pose", pose);
      const mesh = new THREE.InstancedMesh(g, fur, HERD);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); mesh.count = 0; mesh.visible = false; mesh.frustumCulled = false; group.add(mesh);
      s.built.delete(`${kind.id}:${d}`);
      return { mesh, pose };
    }) });
  }
  function drop(s: Stand) {
    stands.delete(s.n);
    if (s.batch) { group.remove(s.batch); s.batch.dispose(); }
    for (const h of s.herds) for (const { mesh } of h.meshes) { group.remove(mesh); mesh.geometry.dispose(); mesh.dispose(); }
  }
  /** How high `p` stands on the ground as drawn now: one that holds water, over the highest of the ground under it; one dug into a hill, on the ground before it. */
  function footOf(p: Prop) {
    const f = p.kind.dug ? p.kind.foot[1] : 0;
    let y = groundY(p.x + Math.sin(p.yaw) * f, p.z + Math.cos(p.yaw) * f);
    if (p.kind.level) { const c = Math.cos(p.yaw), s = Math.sin(p.yaw), [w, d] = p.kind.solid ?? p.kind.foot; for (const u of [-0.9, -0.45, 0, 0.45, 0.9]) for (const v of [-0.7, 0, 0.7]) y = Math.max(y, groundY(p.x + u * w * c + v * d * s, p.z - u * w * s + v * d * c)); }
    return y - 0.06;
  }
  /** Sets a still one on the ground as drawn now, lying along it when that is its way. */
  function settle(s: Stand, o: Still) {
    const { p } = o, y = footOf(p);
    e.set(0, p.yaw, 0); q.setFromEuler(e);
    if ((p.kind.class === "walk" && !p.kind.level) || LIES.has(p.kind.id)) {
      const r = Math.max(1.5, Math.max(...p.kind.foot) * 0.7), up = at.set(groundY(p.x - r, p.z) - groundY(p.x + r, p.z), 2 * r, groundY(p.x, p.z - r) - groundY(p.x, p.z + r)).normalize();
      q.premultiply(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), up));
    }
    o.y = y;
    s.batch!.setMatrixAt(o.id, m4.compose(at.set(p.x, y, p.z), q, sc.setScalar(p.s)));
  }

  return {
    /** One frame, with you at `me`: lays out what is near in the `open` regions, and returns what the Book says of what you
     *  have just walked up to for the first time. `quiet` (a scene playing) keeps the Book out of it. */
    update(dt: number, me: { x: number; z: number }, open: ReadonlySet<number>, dark: number, quiet = false): string[] {
      time.value += dt; night.value = dark; startled = false; shown = triangles = 0;
      const step = Math.hypot(me.x - last.x, me.z - last.z);
      if (dt > 0 && step < 5) { const k = Math.min(1, dt * 6); vel.x += ((me.x - last.x) / dt - vel.x) * k; vel.z += ((me.z - last.z) / dt - vel.z) * k; } else vel = { x: 0, z: 0 };
      last = { x: me.x, z: me.z };
      for (const n of open) if (n <= VALLEY_N && !stands.has(n) && propsOf(n).some((p) => Math.hypot(p.x - me.x, p.z - me.z) < WAKE_R)) wake(n);
      // A phone or a slow machine, whose plants thin out sooner too, sees the lighter shapes from nearer.
      const said: string[] = [], scale = Math.min(1, plantBudget().lod / WHOLE_LOD);
      let put = false; // one shape a frame onto the GPU
      for (const s of [...stands.values()]) {
        if (!open.has(s.n) || propsOf(s.n).every((p) => Math.hypot(p.x - me.x, p.z - me.z) > SLEEP_R)) { drop(s); continue; }
        if (!s.batch) { if (s.built.size === s.want && !put) { stand(s); put = true; } continue; }
        if (!put && s.built.size) {
          // The far shapes first, so the skyline comes before the rivets.
          const next = [...s.built.keys()].sort((a, b) => +b.at(-1)! - +a.at(-1)!)[0]!, g = geometryOf(s.built.get(next)!);
          s.geo.set(next, s.batch.addGeometry(g)); s.built.delete(next); g.dispose(); s.batch.visible = put = true;
        }
        s.stills.forEach((o, i) => {
          const { p } = o, d = Math.hypot(p.x - me.x, p.z - me.z) - (p.kind.round ? p.kind.foot[0] : 0), r = REACH[p.kind.class], want: Detail = d < r[0] * scale ? 0 : d < r[1] * scale ? 1 : 2;
          const ready = [want, 2, 1, 0].find((q) => s.geo.has(`${p.kind.id}:${q}`)) as Detail | undefined, on = ready !== undefined && d < r[2];
          if (ready === undefined) return;
          const geo = s.geo.get(`${p.kind.id}:${ready}`)!;
          if (o.id < 0) { if (!on) return; o.id = s.batch!.addInstance(geo); o.d = ready; settle(s, o); s.batch!.setColorAt(o.id, tint.setScalar(0.93 + 0.14 * ((i * 0.618) % 1))); }
          else if (ready !== o.d) { s.batch!.setGeometryIdAt(o.id, geo); o.d = ready; }
          s.batch!.setVisibleAt(o.id, on);
          if (!on) return;
          // The ground under it sharpens as you come: a few are set down again each frame, all of them within a second.
          if ((i + turn) % 24 === 0) settle(s, o);
          shown++; triangles += s.batch!.getGeometryRangeAt(geo)!.vertexCount / 3;
          if (!quiet && p.kind.class === "walk" && !read.has(p.kind.id) && speaksAt(p, me.x, me.z)) {
            const line = lineOf(p.kind);
            read.add(p.kind.id);
            if (line) said.push(`${icon("book-open")} ${esc(line)}`);
          }
        });
        for (const h of s.herds) for (const { mesh } of h.meshes) mesh.count = 0;
        for (const p of propsOf(s.n)) {
          if (p.kind.class !== "alive") continue;
          const far = Math.hypot(p.x - me.x, p.z - me.z), r = REACH.alive;
          if (far > r[2] + 60) { beings.delete(p.id); continue; }
          let b = beings.get(p.id);
          if (!b) beings.set(p.id, b = being(p));
          if (!quiet && mind(p, b, { ...me, vx: vel.x, vz: vel.z }, Math.min(dt, 0.1))) startled = true;
          const d = Math.hypot(b.x - me.x, b.z - me.z), want: Detail = d < r[0] * scale ? 0 : d < r[1] * scale ? 1 : 2, part = s.herds.find((h) => h.kind === p.kind)!.meshes[want]!, i = part.mesh.count;
          if (b.show <= 0 || d > r[2] || i >= HERD) continue;
          // Nose along the ground's rise, unless it is off it.
          const y = p.home ? footOf(p.home.p) + p.home.up : groundY(b.x, b.z), rise = p.home || b.h > 0.2 ? 0 : (groundY(b.x + Math.cos(b.yaw) * 0.6, b.z + Math.sin(b.yaw) * 0.6) - y) / 0.6;
          q.setFromEuler(e.set(0, -b.yaw, Math.atan(Math.max(-0.7, Math.min(0.7, rise)))));
          part.mesh.setMatrixAt(i, m4.compose(at.set(b.x, y + b.h, b.z), q, sc.setScalar(p.s * b.show)));
          part.pose.setXYZW(i, b.phase, b.stride, b.wing, b.tuck);
          part.mesh.count = i + 1; shown++; triangles += part.mesh.geometry.getAttribute("position").count / 3;
        }
        for (const h of s.herds) for (const { mesh, pose } of h.meshes) { mesh.visible = mesh.count > 0; if (mesh.visible) { mesh.instanceMatrix.needsUpdate = true; pose.needsUpdate = true; } }
      }
      turn++;
      return said;
    },
    /** True on a frame a creature took fright. */
    get startled() { return startled; },
    /** Keeps what the Book has said, unless this run is a scratch one. */
    save() { try { localStorage.setItem(SAVE, JSON.stringify([...read])); } catch { /* nowhere to keep it */ } },
    reset() { read.clear(); beings.clear(); },
    /** What stands near you, for an agent: each one, how far, and what a living one is doing. `ready` once every shape is drawn. */
    state(me: { x: number; z: number }, open: ReadonlySet<number>) {
      const near = propsNear(me.x, me.z, 420, open).map((p) => { const b = beings.get(p.id), x = b?.x ?? p.x, z = b?.z ?? p.z; return { id: p.id, kind: p.kind.id, range: p.range, x: +x.toFixed(1), z: +z.toFixed(1), d: Math.round(Math.hypot(x - me.x, z - me.z)), ...(b && { mode: b.mode }) }; });
      return { ready: stands.size > 0 && [...stands.values()].every((s) => s.batch && !s.built.size), shown, triangles: Math.round(triangles), read: [...read], near: near.sort((a, b) => a.d - b.d) };
    },
  };
}
export type PropsView = ReturnType<typeof propsView>;

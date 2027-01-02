// Asteroids for the war stage: a few lumpy shapes, used many times over.
import * as THREE from "three";
import { mergeVertices, toCreasedNormals } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { NOISE, type Vec } from "./fx.ts";
import { chance, type Rock } from "./staging.ts";

/** Smooth noise, 0 to 1. */
function lump(x: number, y: number, z: number): number {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), e = (v: number) => v * v * (3 - 2 * v), u = e(x - i), v = e(y - j), w = e(z - k);
  const at = (a: number, b: number, c: number) => chance((i + a) * 0.731 + (j + b) * 1.377, (k + c) * 0.913), mix = (a: number, b: number, t: number) => a + (b - a) * t;
  return mix(mix(mix(at(0, 0, 0), at(1, 0, 0), u), mix(at(0, 1, 0), at(1, 1, 0), u), v), mix(mix(at(0, 0, 1), at(1, 0, 1), u), mix(at(0, 1, 1), at(1, 1, 1), u), v), w);
}
/** How far a rock's skin stands out along `d`, about 1: big lumps, smaller lumps, and round bites taken out of it. */
function skin(d: THREE.Vector3, seed: number): { r: number; bite: number } {
  let r = 1, bite = 0;
  for (let i = 0; i < 4; i++) {
    const f = 1.1 + i * 0.9, a = 0.15 / (1 + i * 1.4);
    r += a * Math.sin(d.x * f + chance(seed, i) * 6.3 + d.y * 1.3) * Math.cos(d.y * f * 1.1 + chance(seed, i + 9) * 6.3 - d.z) * Math.cos(d.z * f * 0.9 + chance(seed, i + 19) * 6.3) * 1.6;
  }
  for (let i = 0; i < 15; i++) {
    const u = chance(seed, i + 40) * 2 - 1, w = chance(seed, i + 60) * 6.283, s = Math.sqrt(1 - u * u), size = 0.12 + chance(seed, i + 80) ** 2 * 0.42;
    const k = Math.hypot(d.x - s * Math.cos(w), d.y - u, d.z - s * Math.sin(w)) / size;
    if (k < 1.25) { const dip = k < 1 ? -(1 - k * k) * size * 0.34 : Math.sin((1.25 - k) * 12.5) * size * 0.05; r += dip; bite = Math.max(bite, k < 1 ? 1 - k : 0); }
  }
  // Rough all over, down to small stones, so its edge is never a clean curve.
  for (const [f, a] of [[3.1, 0.09], [7.3, 0.04], [16, 0.018], [34, 0.008]] as const) r += (lump(d.x * f + seed * 9.1, d.y * f, d.z * f) - 0.5) * a * 2;
  return { r, bite };
}
const longOf = (shape: number): Vec => [1, 0.62 + chance(shape, 1) * 0.3, 0.7 + chance(shape, 2) * 0.3];
const SHAPES = 5;
/** How a rock lies. */
export const lies = (r: Rock) => new THREE.Euler(r.seed * 1.7, r.seed * 2.9, r.seed * 0.7);
/** How far round it has turned `on` seconds into its turn, about its own axis. A pebble takes seconds, a mountain many
 *  minutes. The axis is the one its other two sides are most alike round, so a long one rolls and never sweeps out into
 *  a lane that was cleared for a hull or a lens. */
export function turned(r: Rock, on: number, q = new THREE.Quaternion()): THREE.Quaternion {
  const own = longOf(r.seed % SHAPES), [x, y, z] = [0, 1, 2].map((i) => own[i]! * (r.long?.[i] ?? 1)) as [number, number, number], unlike = [Math.abs(Math.log(y / z)), Math.abs(Math.log(z / x)), Math.abs(Math.log(x / y))], least = unlike.indexOf(Math.min(...unlike)), way = chance(r.seed, 51) < 0.5 ? -1 : 1;
  return q.setFromAxisAngle(AXES[least]!, way * on * (0.6 + chance(r.seed, 52) * 0.8) * (0.9 / (1 + r.r * 0.35)));
}
const AXES = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)] as const;
/** How far its surface is from its middle, going `way` (a unit vector of the world). */
export function surface(r: Rock, way: Vec): number {
  const shape = r.seed % SHAPES, own = longOf(shape), l: Vec = r.long ? [own[0] * r.long[0], own[1] * r.long[1], own[2] * r.long[2]] : own, e = new THREE.Vector3(...way).applyQuaternion(new THREE.Quaternion().setFromEuler(lies(r)).invert());
  e.set(e.x / l[0], e.y / l[1], e.z / l[2]);
  const k = e.length();
  return (skin(e.divideScalar(k), shape).r / k) * r.r;
}
/** How finely each level is cut. */
const CUT = [34, 14, 5, 1] as const;
const made: THREE.BufferGeometry[][] = [];
export function rockShapes(level: 0 | 1 | 2 | 3 = 0): readonly THREE.BufferGeometry[] {
  return Array.from({ length: SHAPES }, (_, seed) => shapeOf(level, seed));
}
/** Shapes every rock there is, one at a time with a rest between them, so the page goes on while a film loads. */
export async function carve() {
  for (const level of [0, 1, 2, 3] as const) for (let seed = 0; seed < SHAPES; seed++) if (!made[level]?.[seed]) { shapeOf(level, seed); await new Promise((r) => setTimeout(r)); }
}
function shapeOf(level: 0 | 1 | 2 | 3, seed: number): THREE.BufferGeometry {
  return ((made[level] ??= [])[seed] ??= (() => {
    const g = new THREE.IcosahedronGeometry(1, CUT[level]), at = g.getAttribute("position"), v = new THREE.Vector3(), tint = new Float32Array(at.count * 3), normal = new Float32Array(at.count * 3), c = new THREE.Color();
    const long = longOf(seed), a = new THREE.Vector3(), b = new THREE.Vector3(), p = new THREE.Vector3(), q = new THREE.Vector3(), up = new THREE.Vector3();
    const place = (d: THREE.Vector3, out: THREE.Vector3) => out.copy(d).multiplyScalar(skin(d, seed).r).multiply(up.set(...long));
    const d2 = new THREE.Vector3(), o = new THREE.Vector3(), had = new Map<number, number>();
    for (let i = 0; i < at.count; i++) {
      v.fromBufferAttribute(at, i).normalize();
      // Six triangles meet at a point, and each brings its own copy of it: it is worked out once.
      const key = (Math.round((v.x + 1) * 1e4) * 32768 + Math.round((v.y + 1) * 1e4)) * 32768 + Math.round((v.z + 1) * 1e4), twin = had.get(key);
      if (twin !== undefined) { at.setXYZ(i, at.getX(twin), at.getY(twin), at.getZ(twin)); normal.copyWithin(i * 3, twin * 3, twin * 3 + 3); tint.copyWithin(i * 3, twin * 3, twin * 3 + 3); continue; }
      had.set(key, i);
      // The way its skin faces, from two points a step away, so no seams show.
      a.set(v.y, v.z, -v.x).cross(v).normalize(); b.crossVectors(v, a);
      const { r, bite } = skin(v, seed); o.copy(v).multiplyScalar(r).multiply(up.set(...long));
      place(d2.copy(v).addScaledVector(a, 0.012).normalize(), p).sub(o); place(d2.copy(v).addScaledVector(b, 0.012).normalize(), q).sub(o);
      p.cross(q).normalize(); if (p.dot(v) < 0) p.negate();
      p.toArray(normal, i * 3); at.setXYZ(i, o.x, o.y, o.z);
      c.setHSL(0.06 + chance(seed, 5) * 0.03, 0.12, 0.2 + chance(seed, 6) * 0.06 - bite * 0.07).toArray(tint, i * 3);
    }
    g.setAttribute("normal", new THREE.BufferAttribute(normal, 3)); g.setAttribute("color", new THREE.BufferAttribute(tint, 3));
    return g;
  })());
}

/** Where shells land on it (its own space) and when: molten there, and cracks running out from it. */
function heated(hits: readonly { at: number; where: THREE.Vector3 }[], size: number) {
  const u = { uT: { value: 0 }, uSize: { value: size }, uMelt: { value: 1 }, uHeat: { value: Array.from({ length: 6 }, (_, i) => { const h = hits[i]; return h ? new THREE.Vector4(h.where.x, h.where.y, h.where.z, h.at) : new THREE.Vector4(0, 0, 0, 1e9); }) } };
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.96, metalness: 0.04 });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vRock;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvRock = position;");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", `#include <common>\nvarying vec3 vRock; uniform float uT, uSize, uMelt; uniform vec4 uHeat[6];\n${NOISE}`)
      .replace("#include <normal_fragment_maps>", /* glsl */ `#include <normal_fragment_maps>
        { float rough = fbm(vRock * 21.) * .02 + fbm(vRock * 60.) * .007; vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition), r1 = cross(py, normal), r2 = cross(normal, px); float det = dot(px, r1), k = length(px) + 1e-6; normal = normalize(abs(det) * normal - sign(det) * (dFdx(rough) * r1 + dFdy(rough) * r2) * uSize); }`)
      .replace("#include <emissivemap_fragment>", /* glsl */ `{ float glow = 0., scorch = 0., n = fbm(vRock * 7.), seam = 1. - abs(2. * fbm(vRock * 3.1 + 5.) - 1.);
        for (int i = 0; i < 6; i++) { float age = uT - uHeat[i].w; if (age < 0.) continue; float d = length(vRock - uHeat[i].xyz) + (n - .5) * .16;
          float pool = smoothstep(.24, .03, d) * (.35 + .65 * exp(-age * .16)), run = pow(seam, 34.) * smoothstep(age * .42, age * .42 - .25, d) * exp(-age * .5) * .4;
          glow = max(glow, max(pool, run)); scorch = max(scorch, smoothstep(.42, .1, d)); }
        diffuseColor.rgb *= 1. - scorch * mix(-.25, .6, uMelt); totalEmissiveRadiance += burn(glow * (.5 + n * .55)) * .8 * uMelt; }`);
  };
  return { m, u };
}

type Part = { mesh: THREE.Mesh; mid: THREE.Vector3; /** The big lump it is part of, and when it lets go of that. */ lump: Lump | null; from: number; go: THREE.Vector3; about: THREE.Vector3; turn: number };
/** How sharp a broken piece's edges are: 8 is a pebble, 30 a splinter. */
const ROUND = 12;
type Lump = { at: THREE.Vector3; go: THREE.Vector3; about: THREE.Vector3; turn: number };

/** A rock that heavy shells take apart, the way rock goes. Each shell digs a crater and throws what was in it back out.
 *  At `gone` what is left splits into a few big lumps, which turn away from each other slowly; and over the next
 *  seconds each lump crumbles in its turn. The pieces fitted together, along bent cracks: small by the craters, big at the back. */
export class Breaking {
  readonly group = new THREE.Group();
  private whole: THREE.Mesh;
  private heat: ReturnType<typeof heated>;
  private parts: Part[] = [];
  private rubble: THREE.InstancedMesh;
  private bits: { at: THREE.Vector3; go: THREE.Vector3; size: number; turn: number; from: number }[] = [];
  private d = new THREE.Object3D();
  private first: number;

  constructor(readonly rock: Rock, ice = false, /** It turns until the first shell lands. */ private readonly turns = false, /** Shells raise steam off its ice, and no glow. */ cold = false) {
    const { group: g } = this, shape = rock.seed % SHAPES, l = longOf(shape), shells = rock.shelled ?? [], gone = rock.gone ?? Infinity;
    g.position.set(...rock.at); g.rotation.copy(lies(rock)); g.scale.setScalar(rock.r); if (rock.long) g.scale.multiply(this.d.position.set(...rock.long));
    const thrown = rock.r / (rock.hard ?? 1);
    this.first = Math.min(gone, ...shells.map((s) => s.at));
    const own = (v: Vec) => new THREE.Vector3(...v).applyQuaternion(g.quaternion.clone().invert());
    const hits = shells.map((s) => ({ at: s.at, where: own(s.way).multiplyScalar(surface(rock, s.way) / rock.r).divide(new THREE.Vector3(...(rock.long ?? [1, 1, 1]))) }));
    this.heat = heated(hits, rock.r);
    if (ice) { this.heat.m.color.setRGB(1.05, 1.5, 2.05); this.heat.m.roughness = 0.5; }
    if (cold && !rock.iron) this.heat.u.uMelt.value = 0;
    if (rock.tint) this.heat.m.color.multiply(new THREE.Color(rock.tint));
    if (!hits.length) hits.push({ at: gone, where: new THREE.Vector3(-0.8, 0, 0) });
    const shot = hits.reduce((n, h) => n.sub(h.where), new THREE.Vector3()).normalize();
    const cast = (m: THREE.Mesh) => { m.castShadow = m.receiveShadow = true; m.frustumCulled = false; g.add(m); return m; };
    this.whole = cast(new THREE.Mesh(rockShapes()[shape], this.heat.m));
    // Its skin, looked up instead of worked out: there are a lot of points to ask about.
    const W = 224, H = 112, map = new Float32Array(W * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const th = ((y + 0.5) / H) * Math.PI, a = (x / W) * Math.PI * 2; map[y * W + x] = skin(this.d.position.set(Math.sin(th) * Math.cos(a), Math.cos(th), Math.sin(th) * Math.sin(a)), shape).r; }
    /** How many times further out the skin is than this point: under 1, it is outside. */
    const reach = (x: number, y: number, z: number) => { const X = x / l[0], Y = y / l[1], Z = z / l[2], r = Math.hypot(X, Y, Z) || 1e-6, v = Math.min(H - 1.001, Math.max(0, (Math.acos(Math.max(-1, Math.min(1, Y / r))) / Math.PI) * H - 0.5)), a = Math.atan2(Z, X), w = ((a < 0 ? a + Math.PI * 2 : a) / (Math.PI * 2)) * W, i = Math.floor(v), j = Math.floor(w), e = w - j, q = (y: number) => map[y * W + (j % W)]! * (1 - e) + map[y * W + ((j + 1) % W)]! * e; return (q(i) * (1 - v + i) + q(Math.min(H - 1, i + 1)) * (v - i)) / r; };
    // Where the pieces' middles are: crowded round each crater, far apart behind.
    const mids: THREE.Vector3[] = [], roll = (i: number, k: number) => chance(rock.seed * 7 + i, k), nearest = (p: THREE.Vector3) => hits.reduce((n, h) => { const d = h.where.distanceTo(p); return d < n.d ? { d, h } : n; }, { d: Infinity, h: hits[0]! });
    for (let i = 0; mids.length < 78 && i < 5000; i++) {
      const u = roll(i, 1) * 2 - 1, a = roll(i, 2) * 6.283, s = Math.sqrt(1 - u * u), close = i % 2 === 0, r = roll(i, 3) ** 0.45 * (close ? 0.6 : 0.95), p = new THREE.Vector3(s * Math.cos(a) * r, u * r, s * Math.sin(a) * r);
      if (close) p.add(hits[(i / 2) % hits.length]!.where);
      const gap = 0.12 + 0.34 * Math.min(1, nearest(p).d / 1.15) ** 1.3 * (0.6 + roll(i, 4) * 0.7);
      if (reach(p.x, p.y, p.z) > 1.12 && mids.every((m) => m.distanceTo(p) > gap)) mids.push(p);
    }
    // The few lumps it splits into first: the pieces furthest from each other, and all that are nearest to each.
    const seeds = [mids.reduce((n, m) => (m.dot(shot) > n.dot(shot) ? m : n), mids[0]!)];
    while (seeds.length < 4) seeds.push(mids.reduce((n, m) => { const far = (p: THREE.Vector3) => Math.min(...seeds.map((s) => s.distanceTo(p))); return far(m) > far(n) ? m : n; }, mids[0]!));
    const lumps = seeds.map((at, i): Lump => ({ at, go: at.clone().normalize().multiplyScalar((5 + roll(i, 41) * 4) / thrown).addScaledVector(shot, (1 + roll(i, 42) * 2) / thrown), about: new THREE.Vector3(roll(i, 43) - 0.5, roll(i, 44) - 0.5, roll(i, 45) - 0.5).normalize(), turn: (0.02 + roll(i, 46) * 0.045) * (i % 2 ? -1 : 1) }));
    /** The cracks are bent, and every piece bends the same way at the same place, so they still fit. */
    const bend = (v: THREE.Vector3) => { const f = (k: number, o: number, a: number) => (lump(v.x * k + o, v.y * k + o * 1.7, v.z * k + o * 2.3) - 0.5) * a, x = f(2.2, 3, 0.2) + f(8, 5, 0.05), y = f(2.2, 13, 0.2) + f(8, 15, 0.05), z = f(2.2, 23, 0.2) + f(8, 25, 0.05); v.x += x; v.y += y; v.z += z; };
    const ball = [22, 8].map((n) => mergeVertices(new THREE.IcosahedronGeometry(1, n).deleteAttribute("normal").deleteAttribute("uv"), 1e-5)), v = new THREE.Vector3(), c = new THREE.Color();
    mids.forEach((mid, i) => {
      const { d: off, h: hit } = nearest(mid), geo = ball[off < 0.5 ? 1 : 0]!.clone(), at = geo.getAttribute("position"), tint = new Float32Array(at.count * 3), others = mids.flatMap((m) => { if (m === mid || m.distanceTo(mid) >= 1.6) return []; const q = m.clone().sub(mid); return [{ q, half: q.lengthSq() / 2 }]; });
      let size = 0;
      // Its corners are knocked off: nothing reaches much further out than its nearest faces.
      const most = Math.min(...others.map((o) => Math.sqrt(o.half / 2))) * 2.3;
      for (let n = 0; n < at.count; n++) {
        v.fromBufferAttribute(at, n);
        let far = 2.4, raw = true, near = 0;
        for (const o of others) { const along = v.dot(o.q); if (along <= 1e-4) continue; const to = o.half / along; near += to ** -ROUND; if (to < far) { far = to; raw = false; } }
        if (reach(mid.x + v.x * far, mid.y + v.y * far, mid.z + v.z * far) < 1) {
          let lo = 0, hi = far; for (let k = 0; k < 11; k++) { const m = (lo + hi) / 2; if (reach(mid.x + v.x * m, mid.y + v.y * m, mid.z + v.z * m) > 1) lo = m; else hi = m; }
          far = lo; raw = true; near += lo ** -ROUND;
        }
        // Where two faces meet, the edge is knocked off: the nearer they are to level there, the more of it.
        const worn = Math.min(1, near ** (-1 / ROUND) / far);
        if (far > most) { far = most + (far - most) * 0.4; raw = false; }
        size += far; v.multiplyScalar(far).add(mid); bend(v);
        const k = reach(v.x, v.y, v.z);
        if (raw || k < 1) v.multiplyScalar(k);
        v.lerp(mid, 1 - worn);
        at.setXYZ(n, v.x, v.y, v.z);
        (raw ? c.setHSL(0.06 + chance(shape, 5) * 0.03, 0.12, 0.2 + chance(shape, 6) * 0.06) : c.setHSL(0.07, 0.07, (ice ? 0.2 : 0.115) + lump(v.x * 5, v.y * 5, v.z * 5) * 0.09)).toArray(tint, n * 3);
      }
      size /= at.count;
      geo.setAttribute("color", new THREE.BufferAttribute(tint, 3));
      const mesh = cast(new THREE.Mesh(toCreasedNormals(geo, 0.6), this.heat.m)), any = new THREE.Vector3(roll(i, 13) - 0.5, roll(i, 14) - 0.5, roll(i, 15) - 0.5), light = Math.min(2.4, (0.2 / size) ** 0.9);
      const about = new THREE.Vector3(roll(i, 16) - 0.5, roll(i, 17) - 0.5, roll(i, 18) - 0.5).normalize(), turn = ((roll(i, 19) - 0.5) * 0.34) / Math.max(0.16, size * 1.6);
      if (off < 0.34) {
        // In the crater: out the way the shell came in, the top of it first.
        const out = hit.where.clone().normalize().addScaledVector(any, 1.5).normalize();
        this.parts.push({ mesh, mid, lump: null, from: hit.at + off * 1.1, go: out.multiplyScalar(((7 + roll(i, 12) * 13) * light) / thrown), about, turn });
      } else {
        const lump = lumps.reduce((n, o) => (o.at.distanceTo(mid) < n.at.distanceTo(mid) ? o : n)), core = lump.at === mid;
        this.parts.push({ mesh, mid, lump, from: core ? Infinity : gone + 0.4 + off * 1.3 + roll(i, 11) ** 1.4 * 8, go: mid.clone().sub(lump.at).normalize().addScaledVector(any, 0.9).multiplyScalar(((1.6 + roll(i, 12) * 3.4) * light) / thrown), about, turn: turn * 0.6 });
      }
    });
    // Between the pieces: stones, the smaller the faster. Some out of each crater, the rest out of the cracks as they open.
    const n = 1300, small = rockShapes(2);
    this.rubble = new THREE.InstancedMesh(small[(shape + 1) % small.length]!, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.96, metalness: 0.04 }), n);
    if (ice && this.rubble.material instanceof THREE.MeshStandardMaterial) this.rubble.material.color.copy(this.heat.m.color);
    this.rubble.castShadow = this.rubble.receiveShadow = true; this.rubble.frustumCulled = false; g.add(this.rubble);
    for (let i = 0; i < n; i++) {
      const u = roll(i, 21) * 2 - 1, a = roll(i, 22) * 6.283, s = Math.sqrt(1 - u * u), way = new THREE.Vector3(s * Math.cos(a), u, s * Math.sin(a)), size = 0.005 + 0.06 * roll(i, 23) ** 5, quick = Math.min(1.8, (0.014 / size) ** 0.4), turn = (roll(i, 28) - 0.5) * 1.6;
      if (i % 5 < 2) { const h = hits[i % hits.length]!; this.bits.push({ at: h.where.clone().multiplyScalar(0.96).addScaledVector(way, 0.12), size, turn, from: h.at + roll(i, 24) * 0.3, go: h.where.clone().normalize().multiplyScalar(1.1).add(way).multiplyScalar(((3 + 26 * roll(i, 26) ** 2) * quick) / thrown) }); }
      else { const m = mids[i % mids.length]!, at = m.clone().addScaledVector(way, 0.16), k = reach(at.x, at.y, at.z); if (k < 1.05) at.multiplyScalar(k * 0.94); this.bits.push({ at, size, turn, from: gone + nearest(at).d * 0.8 + roll(i, 24) ** 2 * 7, go: at.clone().normalize().addScaledVector(way, 0.8).multiplyScalar(((1.5 + 13 * roll(i, 26) ** 2) * quick) / thrown) }); }
    }
  }

  at(t: number) {
    const on = t >= this.first, d = this.d, age = Math.max(0, t - (this.rock.gone ?? Infinity)), /* A hard shove, and then a drift. */ shove = age * 0.3 + 5 * (1 - Math.exp(-age / 4)), q = new THREE.Quaternion(), arm = new THREE.Vector3();
    this.heat.u.uT.value = t;
    // It comes round to where the first shell was aimed just as that lands.
    if (this.turns) this.group.quaternion.setFromEuler(lies(this.rock)).multiply(turned(this.rock, Math.min(0, t - this.first), q));
    this.whole.visible = !on; this.rubble.visible = on;
    for (const p of this.parts) {
      const { mesh: m, lump: o } = p, free = Math.max(0, t - p.from);
      m.visible = on;
      m.quaternion.setFromAxisAngle(p.about, p.turn * free);
      m.position.copy(p.mid);
      // While it is part of a lump it goes where the lump goes, and keeps that when it lets go.
      if (o) { q.setFromAxisAngle(o.about, o.turn * age); m.quaternion.premultiply(q); m.position.copy(o.at).addScaledVector(o.go, shove).add(arm.copy(p.mid).sub(o.at).applyQuaternion(q)); }
      m.position.addScaledVector(p.go, free).sub(arm.copy(p.mid).applyQuaternion(m.quaternion));
    }
    if (!on) return;
    this.bits.forEach((b, i) => { const go = Math.max(0, t - b.from); d.position.copy(b.at).addScaledVector(b.go, go); d.rotation.set(i + b.turn * go, i * 2.1, b.turn * go * 0.6); d.scale.setScalar(go > 0 ? b.size : 0); d.updateMatrix(); this.rubble.setMatrixAt(i, d.matrix); });
    this.rubble.instanceMatrix.needsUpdate = true;
  }
  dispose() { this.group.traverse((o) => { if (o instanceof THREE.InstancedMesh) o.dispose(); else if (o instanceof THREE.Mesh && o !== this.whole) o.geometry.dispose(); }); this.heat.m.dispose(); }
}

const WHITE = new THREE.Color(1, 1, 1);
/** Rocks under this drift. A bigger one only turns, so no lane that was cleared fills up. */
const SMALL = 12;
/** How many seconds' worth of drift a small rock has made: none halfway through a film, so it strays as little as it can. */
const drifted = (r: Rock, t: number) => (t - 95) * (0.6 + chance(r.seed, 53) * 0.8);
/** Every rock that stays whole. Each is cut as finely as it looks big in the shot: four hundred at full detail is ten
 *  million triangles, most of them pebbles or behind the camera, and seconds a frame without a graphics card. */
export class Field {
  readonly group = new THREE.Group();
  private stones: { at: THREE.Vector3; r: number; shape: number; m: THREE.Matrix4; tint: THREE.Color | null; blown: Rock["blown"]; rock: Rock }[];
  private tinted: boolean;
  private now = { at: new THREE.Vector3(), m: new THREE.Matrix4(), q: new THREE.Quaternion(), turn: new THREE.Matrix4() };
  private cuts: THREE.InstancedMesh[][];
  private view = new THREE.Matrix4();
  private seen = new THREE.Frustum();
  private ball = new THREE.Sphere();
  private spare = new THREE.Quaternion();
  private size = new THREE.Vector3();
  constructor(rocks: readonly Rock[], ice = false, /** They turn, and the small ones drift this far a second. */ private readonly adrift?: Vec) {
    const skin = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: ice ? 0.5 : 0.96, metalness: 0.04 }), d = new THREE.Object3D();
    if (ice) skin.color.setRGB(1.05, 1.5, 2.05);
    this.stones = rocks.map((r) => { d.position.set(...r.at); d.rotation.copy(lies(r)); d.scale.setScalar(r.r); if (r.long) d.scale.multiply(new THREE.Vector3(...r.long)); d.updateMatrix(); return { at: d.position.clone(), r: r.r * Math.max(1, ...(r.long ?? [])), shape: r.seed % SHAPES, m: d.matrix.clone(), tint: r.tint ? new THREE.Color(r.tint) : null, blown: r.blown, rock: r }; });
    this.tinted = rocks.some((r) => r.tint);
    this.cuts = ([0, 1, 2, 3] as const).map((level) => rockShapes(level).map((geo, k) => {
      const m = new THREE.InstancedMesh(geo, skin, Math.max(1, this.stones.filter((s) => s.shape === k).length));
      m.castShadow = m.receiveShadow = true; m.frustumCulled = false; this.group.add(m); if (this.tinted) m.setColorAt(0, WHITE);
      return m;
    }));
  }
  /** Before each frame: every rock into the cut it needs. One out of sight may still throw a shadow, so it stays, coarse. */
  look(camera: THREE.PerspectiveCamera, t = 0) {
    camera.updateMatrixWorld();
    this.seen.setFromProjectionMatrix(this.view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    const half = Math.tan((camera.fov * Math.PI) / 360), all = this.cuts.flat();
    for (const m of all) m.count = 0;
    const { now } = this;
    for (const s of this.stones) {
      // Blown clear: a hard shove, and then a drift.
      const age = s.blown ? t - s.blown.at : 0, k = age > 0 ? age * 0.35 + 3.5 * (1 - Math.exp(-age / 2.5)) : 0, [gx, gy, gz] = s.blown?.way ?? [0, 0, 0], at = now.at.copy(s.at); now.m.copy(s.m);
      if (this.adrift && s.r < SMALL) { const far = drifted(s.rock, t); at.x += this.adrift[0] * far; at.y += this.adrift[1] * far; at.z += this.adrift[2] * far; now.m.setPosition(at); }
      if (k) { at.x += gx * k; at.y += gy * k; at.z += gz * k; now.m.setPosition(at); }
      const tall = s.r / (Math.max(1, at.distanceTo(camera.position) - s.r) * half), there = this.seen.intersectsSphere(this.ball.set(at, s.r * 1.7));
      if (!there && s.r < 12) continue;
      // Turned in its own space, before it is stretched and laid in place, so its skin keeps its shape.
      if (this.adrift) { const own = longOf(s.shape), [a, b, c] = s.rock.long ?? own.map(() => 1); now.turn.makeRotationFromQuaternion(now.q.setFromEuler(lies(s.rock)).multiply(turned(s.rock, t, this.spare))).scale(this.size.set(a!, b!, c!).multiplyScalar(s.rock.r)).setPosition(at); now.m.copy(now.turn); }
      const m = this.cuts[tall < 0.012 || (!there && s.r < 20) ? 3 : !there || tall < 0.04 ? 2 : tall < 0.16 ? 1 : 0]![s.shape]!;
      if (this.tinted) m.setColorAt(m.count, s.tint ?? WHITE);
      m.setMatrixAt(m.count++, now.m);
    }
    for (const m of all) { m.visible = m.count > 0; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
  }
  dispose() { for (const m of this.cuts.flat()) m.dispose(); }
}

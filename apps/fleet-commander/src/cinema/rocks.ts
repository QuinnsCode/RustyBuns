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
/** How far its surface is from its middle, going `way` (a unit vector of the world). */
export function surface(r: Rock, way: Vec): number {
  const shape = r.seed % SHAPES, l = longOf(shape), e = new THREE.Vector3(...way).applyQuaternion(new THREE.Quaternion().setFromEuler(lies(r)).invert());
  e.set(e.x / l[0], e.y / l[1], e.z / l[2]);
  const k = e.length();
  return (skin(e.divideScalar(k), shape).r / k) * r.r;
}
/** How finely each level is cut. */
const CUT = [34, 14, 5] as const;
const made: THREE.BufferGeometry[][] = [];
export function rockShapes(level: 0 | 1 | 2 = 0): readonly THREE.BufferGeometry[] {
  return (made[level] ??= [0, 1, 2, 3, 4].map((seed) => {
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
  }));
}

/** Where shells land on it (its own space) and when: molten there, and cracks running out from it. */
function heated(hits: readonly { at: number; where: THREE.Vector3 }[], size: number) {
  const u = { uT: { value: 0 }, uSize: { value: size }, uHeat: { value: Array.from({ length: 6 }, (_, i) => { const h = hits[i]; return h ? new THREE.Vector4(h.where.x, h.where.y, h.where.z, h.at) : new THREE.Vector4(0, 0, 0, 1e9); }) } };
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.96, metalness: 0.04 });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vRock;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvRock = position;");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", `#include <common>\nvarying vec3 vRock; uniform float uT, uSize; uniform vec4 uHeat[6];\n${NOISE}`)
      .replace("#include <normal_fragment_maps>", /* glsl */ `#include <normal_fragment_maps>
        { float rough = fbm(vRock * 21.) * .02 + fbm(vRock * 60.) * .007; vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition), r1 = cross(py, normal), r2 = cross(normal, px); float det = dot(px, r1), k = length(px) + 1e-6; normal = normalize(abs(det) * normal - sign(det) * (dFdx(rough) * r1 + dFdy(rough) * r2) * uSize); }`)
      .replace("#include <emissivemap_fragment>", /* glsl */ `{ float glow = 0., scorch = 0., n = fbm(vRock * 7.), seam = 1. - abs(2. * fbm(vRock * 3.1 + 5.) - 1.);
        for (int i = 0; i < 6; i++) { float age = uT - uHeat[i].w; if (age < 0.) continue; float d = length(vRock - uHeat[i].xyz) + (n - .5) * .16;
          float pool = smoothstep(.24, .03, d) * (.35 + .65 * exp(-age * .16)), run = pow(seam, 34.) * smoothstep(age * .42, age * .42 - .25, d) * exp(-age * .5) * .4;
          glow = max(glow, max(pool, run)); scorch = max(scorch, smoothstep(.42, .1, d)); }
        diffuseColor.rgb *= 1. - scorch * .6; totalEmissiveRadiance += burn(glow * (.5 + n * .55)) * .8; }`);
  };
  return { m, u };
}

/** A rock that heavy shells take apart. It is one body until `gone`; then the same body in pieces that fitted together,
 *  the ones by the last shell first, each keeping the push it got for ever: nothing slows it out here. */
export class Breaking {
  readonly group = new THREE.Group();
  private whole: THREE.Mesh;
  private heat: ReturnType<typeof heated>;
  private parts: { mesh: THREE.Mesh; mid: THREE.Vector3; go: THREE.Vector3; about: THREE.Vector3; turn: number; after: number }[] = [];
  private rubble: THREE.InstancedMesh;
  private bits: { at: THREE.Vector3; go: THREE.Vector3; size: number; turn: number; after: number }[] = [];
  private d = new THREE.Object3D();

  constructor(readonly rock: Rock, ice = false) {
    const { group: g } = this, shape = rock.seed % SHAPES, l = longOf(shape), shells = rock.shelled ?? [];
    g.position.set(...rock.at); g.rotation.copy(lies(rock)); g.scale.setScalar(rock.r);
    const own = (v: Vec) => new THREE.Vector3(...v).applyQuaternion(g.quaternion.clone().invert());
    const hits = shells.map((s) => ({ at: s.at, where: own(s.way).multiplyScalar(surface(rock, s.way) / rock.r) }));
    this.heat = heated(hits, rock.r);
    if (ice) { this.heat.m.color.setRGB(1.05, 1.5, 2.05); this.heat.m.roughness = 0.5; }
    const last = hits[hits.length - 1]?.where ?? new THREE.Vector3(-1, 0, 0), shot = last.clone().negate().normalize();
    const cast = (m: THREE.Mesh) => { m.castShadow = m.receiveShadow = true; m.frustumCulled = false; g.add(m); return m; };
    this.whole = cast(new THREE.Mesh(rockShapes()[shape], this.heat.m));
    // Its skin, looked up instead of worked out: there are a lot of points to ask about.
    const W = 112, H = 56, map = new Float32Array(W * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const th = ((y + 0.5) / H) * Math.PI, a = (x / W) * Math.PI * 2; map[y * W + x] = skin(this.d.position.set(Math.sin(th) * Math.cos(a), Math.cos(th), Math.sin(th) * Math.sin(a)), shape).r; }
    const inside = (x: number, y: number, z: number) => { const X = x / l[0], Y = y / l[1], Z = z / l[2], r = Math.hypot(X, Y, Z) || 1e-6, v = Math.min(H - 1.001, Math.max(0, (Math.acos(Y / r) / Math.PI) * H - 0.5)), a = Math.atan2(Z, X), w = ((a < 0 ? a + Math.PI * 2 : a) / (Math.PI * 2)) * W, i = Math.floor(v), j = Math.floor(w), e = w - j, q = (y: number) => map[y * W + (j % W)]! * (1 - e) + map[y * W + ((j + 1) % W)]! * e; return r < q(i) * (1 - v + i) + q(Math.min(H - 1, i + 1)) * (v - i); };
    // Where the pieces' middles are: small ones by the shell, big ones at the back.
    const mids: THREE.Vector3[] = [], roll = (i: number, k: number) => chance(rock.seed * 7 + i, k);
    for (let i = 0; mids.length < 30 && i < 900; i++) {
      const near = i % 2 === 0, u = roll(i, 1) * 2 - 1, a = roll(i, 2) * 6.283, s = Math.sqrt(1 - u * u), r = roll(i, 3) ** 0.4 * (near ? 0.55 : 0.78), p = new THREE.Vector3(s * Math.cos(a) * r, u * r, s * Math.sin(a) * r);
      if (near) p.addScaledVector(last, 0.6);
      if (inside(p.x * 1.25, p.y * 1.25, p.z * 1.25) && mids.every((m) => m.distanceTo(p) > (near ? 0.17 : 0.36))) mids.push(p);
    }
    const ball = mergeVertices(new THREE.IcosahedronGeometry(1, 15).deleteAttribute("normal").deleteAttribute("uv"), 1e-5), dirs = ball.getAttribute("position"), v = new THREE.Vector3(), c = new THREE.Color();
    mids.forEach((mid, i) => {
      const geo = ball.clone(), at = geo.getAttribute("position"), tint = new Float32Array(at.count * 3), others = mids.flatMap((m) => { if (m === mid || m.distanceTo(mid) >= 1.6) return []; const q = m.clone().sub(mid); return [{ q, half: q.lengthSq() / 2 }]; });
      let size = 0;
      for (let n = 0; n < at.count; n++) {
        v.fromBufferAttribute(dirs, n);
        let far = 2.4, raw = true, face: THREE.Vector3 | null = null;
        for (const o of others) { const along = v.dot(o.q); if (along > 1e-4 && o.half / along < far) { far = o.half / along; raw = false; face = o.q; } }
        if (!inside(mid.x + v.x * far, mid.y + v.y * far, mid.z + v.z * far)) {
          let lo = 0, hi = far; for (let k = 0; k < 11; k++) { const m = (lo + hi) / 2; if (inside(mid.x + v.x * m, mid.y + v.y * m, mid.z + v.z * m)) lo = m; else hi = m; }
          far = lo; raw = true; face = null;
        }
        size += far; v.multiplyScalar(far).add(mid);
        // A broken face is rough: steps and hollows, in and out of the face itself.
        if (face) v.addScaledVector(face, ((lump(v.x * 5, v.y * 5, v.z * 5) - 0.5) * 0.085 + (lump(v.x * 15, v.y * 15, v.z * 15) - 0.5) * 0.03) / Math.max(0.15, face.length()));
        at.setXYZ(n, v.x, v.y, v.z);
        (raw ? c.setHSL(0.06 + chance(shape, 5) * 0.03, 0.12, 0.2 + chance(shape, 6) * 0.06) : c.setHSL(0.07, 0.07, 0.125 + lump(v.x * 5, v.y * 5 + i, v.z * 5) * 0.07)).toArray(tint, n * 3);
      }
      size /= at.count;
      geo.setAttribute("color", new THREE.BufferAttribute(tint, 3));
      const mesh = cast(new THREE.Mesh(toCreasedNormals(geo, 0.75), this.heat.m));
      // Pushed on by the shells, and out of their way.
      const out = mid.clone().addScaledVector(shot, -mid.dot(shot)), go = out.normalize().multiplyScalar(0.6 + roll(i, 11) * 0.5).addScaledVector(shot, 0.25 + roll(i, 12) * 0.35).add(this.d.position.set(roll(i, 13) - 0.5, roll(i, 14) - 0.5, roll(i, 15) - 0.5).multiplyScalar(0.5)).multiplyScalar((13 * Math.min(1.7, (0.3 / size) ** 0.7)) / rock.r);
      this.parts.push({ mesh, mid, go, about: new THREE.Vector3(roll(i, 16) - 0.5, roll(i, 17) - 0.5, roll(i, 18) - 0.5).normalize(), turn: ((roll(i, 19) - 0.5) * 0.16) / Math.max(0.3, size * 2), after: mid.distanceTo(last) * 0.55 });
    });
    // What was between the pieces: a great many small stones, the smaller the faster.
    const n = 420, small = rockShapes(2);
    this.rubble = new THREE.InstancedMesh(small[(shape + 1) % small.length]!, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.96, metalness: 0.04 }), n);
    if (ice && this.rubble.material instanceof THREE.MeshStandardMaterial) this.rubble.material.color.copy(this.heat.m.color);
    this.rubble.castShadow = this.rubble.receiveShadow = true; this.rubble.frustumCulled = false; g.add(this.rubble);
    for (let i = 0; i < n; i++) {
      const u = roll(i, 21) * 2 - 1, a = roll(i, 22) * 6.283, s = Math.sqrt(1 - u * u), way = new THREE.Vector3(s * Math.cos(a), u, s * Math.sin(a)), size = 0.006 + 0.075 * roll(i, 23) ** 5, at = way.clone().multiplyScalar(0.6 * roll(i, 24)).addScaledVector(last, 0.45 * roll(i, 25));
      this.bits.push({ at, size, go: way.multiplyScalar(((12 + 30 * roll(i, 26)) * Math.min(1.6, (0.02 / size) ** 0.35)) / rock.r).addScaledVector(shot, (roll(i, 27) * 22 - 9) / rock.r), turn: (roll(i, 28) - 0.5) * 1.1, after: at.distanceTo(last) * 0.5 });
    }
  }

  at(t: number) {
    const age = t - (this.rock.gone ?? Infinity), d = this.d, spun = new THREE.Vector3();
    this.heat.u.uT.value = t;
    this.whole.visible = age < 0; this.rubble.visible = age >= 0;
    for (const p of this.parts) {
      p.mesh.visible = age >= 0;
      const on = Math.max(0, age - p.after), m = p.mesh;
      m.quaternion.setFromAxisAngle(p.about, p.turn * on);
      m.position.copy(p.mid).addScaledVector(p.go, on).sub(spun.copy(p.mid).applyQuaternion(m.quaternion));
    }
    if (age < 0) return;
    this.bits.forEach((b, i) => { const on = Math.max(0, age - b.after); d.position.copy(b.at).addScaledVector(b.go, on); d.rotation.set(i + b.turn * on, i * 2.1, b.turn * on * 0.6); d.scale.setScalar(on > 0 ? b.size : 0); d.updateMatrix(); this.rubble.setMatrixAt(i, d.matrix); });
    this.rubble.instanceMatrix.needsUpdate = true;
  }
  dispose() { this.group.traverse((o) => { if (o instanceof THREE.InstancedMesh) o.dispose(); else if (o instanceof THREE.Mesh && o !== this.whole) o.geometry.dispose(); }); this.heat.m.dispose(); }
}

/** Every rock that stays whole. Each is cut as finely as it looks big in the shot: four hundred at full detail is ten
 *  million triangles, most of them pebbles or behind the camera, and seconds a frame without a graphics card. */
export class Field {
  readonly group = new THREE.Group();
  private stones: { at: THREE.Vector3; r: number; shape: number; m: THREE.Matrix4 }[];
  private cuts: THREE.InstancedMesh[][];
  private view = new THREE.Matrix4();
  private seen = new THREE.Frustum();
  private ball = new THREE.Sphere();
  constructor(rocks: readonly Rock[], ice = false) {
    const skin = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: ice ? 0.5 : 0.96, metalness: 0.04 }), d = new THREE.Object3D();
    if (ice) skin.color.setRGB(1.05, 1.5, 2.05);
    this.stones = rocks.map((r) => { d.position.set(...r.at); d.rotation.copy(lies(r)); d.scale.setScalar(r.r); d.updateMatrix(); return { at: d.position.clone(), r: r.r, shape: r.seed % SHAPES, m: d.matrix.clone() }; });
    this.cuts = ([0, 1, 2] as const).map((level) => rockShapes(level).map((geo, k) => {
      const m = new THREE.InstancedMesh(geo, skin, Math.max(1, this.stones.filter((s) => s.shape === k).length));
      m.castShadow = m.receiveShadow = true; m.frustumCulled = false; this.group.add(m);
      return m;
    }));
  }
  /** Before each frame: every rock into the cut it needs. One out of sight may still throw a shadow, so it stays, coarse. */
  look(camera: THREE.PerspectiveCamera) {
    camera.updateMatrixWorld();
    this.seen.setFromProjectionMatrix(this.view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    const half = Math.tan((camera.fov * Math.PI) / 360), all = this.cuts.flat();
    for (const m of all) m.count = 0;
    for (const s of this.stones) {
      const tall = s.r / (Math.max(1, s.at.distanceTo(camera.position) - s.r) * half), there = this.seen.intersectsSphere(this.ball.set(s.at, s.r * 1.7));
      const m = this.cuts[!there || tall < 0.04 ? 2 : tall < 0.16 ? 1 : 0]![s.shape]!;
      m.setMatrixAt(m.count++, s.m);
    }
    for (const m of all) { m.visible = m.count > 0; m.instanceMatrix.needsUpdate = true; }
  }
  dispose() { for (const m of this.cuts.flat()) m.dispose(); }
}

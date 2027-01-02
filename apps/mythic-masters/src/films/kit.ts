// What the mythics' films are made of (#8258): a set with its own sky, light and air, the plants and the beasts the game
// already ships, you, townspeople, and the Book. A film's set is built once, off the page's frame, and posed from the
// film's second alone, so `?scene=<name>&t=<seconds>` holds any frame of it.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { clone as cloneRig } from "three/examples/jsm/utils/SkeletonUtils.js";
import { clamp01, lerp, mulberry32, span as over } from "@rustybuns/util";
import { BUILDS, human, type Human, type Outfit, type Palette } from "@rustybuns/models/human";
import { tangentNormals } from "../arena.ts";
import { type Beast, hangingLimbs, headAndTail, loadBeast, Puppet } from "../beasts.ts";
import { creature, type Slot } from "../roster.ts";
import { type Fighter, frames, newMatch } from "../sim.ts";
import { bearerModel, BLOOD_HEX } from "../world/bearer.ts";
import { dress } from "../world/bearer-dress.ts";
import { grown, grownMaterial, isGrown, scenery, type Kind } from "../world/flora.ts";
import type { Look } from "../lens.ts";
import { ownShadows } from "./warm.ts";
import type { Part } from "./script.ts";

export { clamp01, lerp, mulberry32, over };

export type P = readonly [x: number, y: number, z: number];
export const mix = (a: P, b: P, k: number): P => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
/** A camera at an instant: `fov` is the lens (vertical degrees), `roll` a tilt in radians, `lens` what it is sharp on (src/lens.ts; none: sharp all through). */
export interface Cam { from: P; at: P; fov?: number; roll?: number; lens?: Look }
/** One shot: where the camera is and who does what, `u` 0 to 1 through it, `s` seconds into it. */
/** `tall`: the screen is taller than it is wide, so a shot can frame itself for a phone. */
export interface Take { cam: (u: number, s: number, tall: boolean) => Cam; act: (u: number, s: number, dt: number) => void }
export type Film = Record<Part, readonly Take[]>;

/** The heading from one spot to another (0 is +x, as the beasts and you face). */
export const toward = (a: P, b: P) => Math.atan2(b[2] - a[2], b[0] - a[0]);

let softTex: THREE.CanvasTexture | null = null;
/** A soft round spot: glows, mist and puffs are all this. */
function soft() {
  if (softTex) return softTex;
  const c = document.createElement("canvas"), x = c.getContext("2d")!;
  c.width = c.height = 128;
  const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (const [at, a] of [[0, 1], [0.25, 0.55], [0.6, 0.12], [1, 0]] as const) g.addColorStop(at, `rgba(255,255,255,${a})`);
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  return softTex = new THREE.CanvasTexture(c);
}

export interface Air {
  /** The sky overhead and at the horizon; the fog is the horizon's colour. */
  top: number; low: number; fog: [near: number, far: number];
  /** The key light: where it shines from, its colour and strength. */
  key: P; keyColor: number; keyPower: number;
  /** The fill from the sky and the ground. */
  fill: number; fillColor?: number; stars?: boolean;
  /** A moon or a low sun, where it hangs and how wide (metres, at that distance). */
  disc?: { at: P; size: number; color: number; glow?: number };
}
export type Layer = "dirt" | "leaves" | "mud" | "needles" | "rock" | "sand" | "snow" | "turf";

/** What `Actor.at` can be told besides where to stand. */
export interface Doing {
  /** On the wing. */
  fly?: boolean;
  /** Throwing a move: which, and how far through it, 0 to 1. */
  throws?: [slot: Slot, u: number];
  /** Rearing or bowing (radians, + is nose up), and a lean to the side. */
  pitch?: number; roll?: number;
  /** Where its head looks. */
  look?: P;
  /** Holding its arms out in front, bent, with something across them: 0 hanging, 1 held. */
  cradle?: number;
  /** Drawn into a point: 0 its own size where it stands, 1 gone into it. */
  into?: { p: P; k: number };
}
type Height = (x: number, z: number) => number;
const FLAT: Height = () => 0;
type Spots = readonly (readonly [x: number, z: number, height: number])[];

export class Kit {
  readonly scene = new THREE.Scene();
  /** Everything still loading: the set is ready when these are done. */
  readonly jobs: Promise<unknown>[] = [];
  private readonly cast: { hide: () => void; dispose?: () => void }[] = [];
  private readonly key = new THREE.DirectionalLight();

  constructor(private readonly air: Air, env: THREE.Texture | null, readonly low: boolean) {
    const { scene, key } = this, a = air;
    scene.environment = env; scene.environmentIntensity = 0.12 * a.fill;
    scene.fog = new THREE.Fog(a.low, a.fog[0], a.fog[1]);
    scene.background = new THREE.Color(a.low);
    scene.add(new THREE.HemisphereLight(a.fillColor ?? a.low, 0x14100c, a.fill));
    key.color.setHex(a.keyColor); key.intensity = a.keyPower;
    key.castShadow = !low; key.shadow.mapSize.set(1536, 1536); key.shadow.bias = -0.0008; key.shadow.normalBias = 0.04;
    scene.add(key, key.target); this.lit([0, 0, 0]);
    // the sky: a dome shaded by height, so it needs no shader of its own (the page keeps a logarithmic depth buffer)
    const dome = new THREE.SphereGeometry(400, 32, 24), pos = dome.getAttribute("position"), col = new Float32Array(pos.count * 3), top = new THREE.Color(a.top), horizon = new THREE.Color(a.low), c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) { c.lerpColors(horizon, top, over(pos.getY(i) / 400, 0, 0.6)); col.set([c.r, c.g, c.b], i * 3); }
    dome.setAttribute("color", new THREE.BufferAttribute(col, 3));
    const sky = new THREE.Mesh(dome, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false })); sky.renderOrder = -10; scene.add(sky);
    if (a.stars) {
      const r = mulberry32(3), p = new Float32Array(900 * 3);
      for (let i = 0; i < 900; i++) { const y = 0.08 + r() * 0.92, h = Math.sqrt(1 - y * y), q = r() * Math.PI * 2; p.set([Math.cos(q) * h * 380, y * 380, Math.sin(q) * h * 380], i * 3); }
      const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(p, 3));
      const s = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xdfe8ff, size: 1.7, sizeAttenuation: false, transparent: true, opacity: 0.75, fog: false, depthWrite: false })); s.renderOrder = -9; scene.add(s);
    }
    if (a.disc) {
      const d = a.disc, face = new THREE.Mesh(new THREE.CircleGeometry(d.size / 2, 48), new THREE.MeshBasicMaterial({ color: d.color, fog: false }));
      face.position.set(...d.at); face.lookAt(0, 0, 0);
      const halo = this.glow(d.color, d.size * 5, d.glow ?? 0.35); halo.position.set(...d.at).multiplyScalar(1.12); halo.material.fog = false;
      scene.add(face, halo);
    }
  }
  /** Points the key light (and its shadow, `r` metres round) at a place. For something the size of a hill the light stands further off. */
  lit(at: P, r = 14, from = this.air.key) {
    const { key } = this, c = key.shadow.camera, k = Math.max(1, r / 20);
    key.target.position.set(...at); key.position.set(at[0] + from[0] * k, at[1] + from[1] * k, at[2] + from[2] * k);
    c.left = c.bottom = -r; c.right = c.top = r; c.near = 1; c.far = 120 * k; c.updateProjectionMatrix(); key.shadow.normalBias = 0.04 * k;
  }
  add<T extends THREE.Object3D>(o: T, at?: P, yaw = 0): T { if (at) o.position.set(...at); if (yaw) o.rotation.y = yaw; this.scene.add(o); return o; }
  glow(color: number, size: number, opacity = 0.8) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: soft(), color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending }));
    s.scale.setScalar(size); return s;
  }
  /** A light you can see: a point light, its glow and its bright middle. `power(k)` turns them all; `power(k, glow)` throws less on what is near than it shows. */
  lamp(color: number, power: number, reach: number, size = 0.9) {
    const g = new THREE.Group(), light = new THREE.PointLight(color, power, reach, 1.8), halo = this.glow(color, size, 0.9), core = new THREE.Mesh(new THREE.SphereGeometry(size * 0.07, 10, 8), new THREE.MeshBasicMaterial({ color }));
    g.add(light, halo, core); this.scene.add(g);
    return Object.assign(g, { power: (k: number, glow = k) => { light.intensity = power * k; halo.material.opacity = 0.9 * clamp01(glow); core.visible = glow > 0.02; } });
  }
  /** The ground: `size` metres across, `h` its height at (x, z), one of the baked layers tinted. */
  ground(layer: Layer, tint: number, h: Height = FLAT, size = 170, tile = 4) {
    const seg = this.low ? 70 : 130, g = new THREE.PlaneGeometry(size, size, seg, seg).rotateX(-Math.PI / 2), p = g.getAttribute("position");
    for (let i = 0; i < p.count; i++) p.setY(i, h(p.getX(i), p.getZ(i)));
    g.computeVertexNormals();
    const o = new THREE.Mesh(g, this.layer(layer, tint, size / tile)); o.receiveShadow = true;
    return this.add(o);
  }
  /** A material in one of the baked ground layers, tinted. */
  layer(layer: Layer, tint: number, repeat: number) {
    const m = new THREE.MeshStandardMaterial({ color: tint, roughness: 1 });
    this.jobs.push(Promise.all([new THREE.TextureLoader().loadAsync(`/ground-tex/${layer}.jpg`), new THREE.ImageLoader().loadAsync(`/ground-tex/${layer}.n.jpg`)]).then(([map, n]) => {
      map.colorSpace = THREE.SRGBColorSpace;
      const lean = new THREE.CanvasTexture(tangentNormals(n));
      for (const t of [map, lean]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.setScalar(repeat); t.anisotropy = 8; }
      // the picture is a detail map (0.5 is the tint), so the colour is doubled
      m.color.multiplyScalar(2); m.map = map; m.normalMap = lean; m.normalScale.set(2, -2); m.needsUpdate = true;
    }).catch(() => { /* the plain tint stands in */ }));
    return m;
  }
  /** Plants of one kind at [x, z, height] spots, standing on `h`. */
  grow(kind: Kind, spots: Spots, h: Height = FLAT, tint = 0xffffff) {
    const o = new THREE.Object3D(), r = mulberry32(spots.length * 31 + kind.length), own = isGrown(kind);
    const put = (g: THREE.BufferGeometry, at: Spots) => {
      if (!at.length) return;
      const m = own ? grownMaterial() : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true });
      m.color.setHex(tint);
      const mesh = new THREE.InstancedMesh(g, m, at.length);
      at.forEach(([x, z, tall], i) => { o.position.set(x, h(x, z) - 0.04, z); o.rotation.y = r() * 6.28; o.scale.set(tall * (0.85 + r() * 0.3), tall, tall * (0.85 + r() * 0.3)); o.updateMatrix(); mesh.setMatrixAt(i, o.matrix); });
      mesh.castShadow = mesh.receiveShadow = true; mesh.computeBoundingSphere(); this.scene.add(mesh);
    };
    this.jobs.push((async () => {
      if (!own) { const g = (await scenery()).get(kind); if (g) put(g, spots); return; }
      const g = (await grown([kind])).get(kind);
      if (!g) return;
      const near = ([x, z]: Spots[number]) => Math.hypot(x, z) < 16;
      put(this.low ? g.far : g.near, spots.filter(near)); put(g.far, spots.filter((s) => !near(s)));
    })());
  }
  /** `n` spots between `near` and `far` metres of the middle that `ok` allows, `lo` to `hi` tall. */
  scatter(n: number, [near, far]: [number, number], [lo, hi]: [number, number], seed: number, ok: (x: number, z: number) => boolean = () => true) {
    const r = mulberry32(seed), out: [number, number, number][] = [];
    for (let i = 0; i < n * 6 && out.length < n; i++) { const a = r() * Math.PI * 2, d = Math.sqrt(lerp(near * near, far * far, r())), x = Math.cos(a) * d, z = Math.sin(a) * d, tall = lerp(lo, hi, r()); if (ok(x, z)) out.push([x, z, tall]); }
    return out;
  }
  /** A line of far country all the way round: `rough` is how it breaks, "trees" (spires), "hills" or "mesas". */
  ridge(far: number, height: number, color: number, rough: "trees" | "hills" | "mesas", seed = 1) {
    const n = rough === "trees" ? 900 : 260, r = mulberry32(seed), pos: number[] = [], idx: number[] = [];
    let mesa = 0.4, left = 0;
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * Math.PI * 2, wave = 0.55 + 0.25 * Math.sin(a * 3 + seed) + 0.2 * Math.sin(a * 7 + seed * 2);
      if (rough === "mesas" && left-- <= 0) { mesa = r() < 0.55 ? 0.12 + r() * 0.1 : 0.5 + r() * 0.5; left = 6 + r() * 18; }
      const top = height * (rough === "trees" ? wave * 0.6 + (i % 2 ? 0.12 + r() * 0.35 : 0) : rough === "mesas" ? mesa : wave + 0.04 * r());
      pos.push(Math.cos(a) * far, -6, Math.sin(a) * far, Math.cos(a) * far, top, Math.sin(a) * far);
      if (i < n) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
    return this.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, fog: false })));
  }
  /** Low mist in sheets; the answer drifts it to second `t`. */
  mist(color: number, opacity: number, spots: readonly P[], size = 16) {
    const all = spots.map((p, i) => { const s = this.glow(color, 1, opacity); s.material.blending = THREE.NormalBlending; s.scale.set(size * (1 + (i % 3) * 0.3), size * 0.24, 1); return this.add(s, p); });
    return (t: number) => all.forEach((s, i) => { s.position.x = spots[i]![0] + Math.sin(t * 0.12 + i * 2) * 1.6 + t * 0.12; });
  }
  /** Bursts (snow, dust, spray): each `[second, where]` throws up a puff that settles; the answer shows second `t`. */
  puffs(color: number, all: readonly (readonly [at: number, p: P])[], size = 0.5, life = 0.8) {
    const bits = all.flatMap(([at, p], i) => Array.from({ length: 6 }, (_, k) => ({ at, p, a: (k / 6) * 6.28 + i, v: 0.6 + ((k * 7 + i) % 5) * 0.14 })));
    // one draw for all of them, not one each: a film's sand was 200 draws, and its sea mirrors them (#8620)
    const g = new THREE.InstancedBufferGeometry(), quad = new THREE.PlaneGeometry(1, 1); g.setIndex(quad.index); for (const n of ["position", "uv"]) g.setAttribute(n, quad.getAttribute(n));
    const spot = new THREE.InstancedBufferAttribute(new Float32Array(bits.length * 4), 4), fade = new THREE.InstancedBufferAttribute(new Float32Array(bits.length), 1); g.setAttribute("aSpot", spot); g.setAttribute("aFade", fade);
    const m = new THREE.MeshBasicMaterial({ map: soft(), color, transparent: true, depthWrite: false });
    m.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute vec4 aSpot; attribute float aFade; varying float vFade;")
        .replace("#include <project_vertex>", "vFade = aFade; vec4 mvPosition = modelViewMatrix * vec4(aSpot.xyz, 1.0); mvPosition.xy += position.xy * aSpot.w; gl_Position = projectionMatrix * mvPosition;");
      s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nvarying float vFade;").replace("#include <map_fragment>", "#include <map_fragment>\ndiffuseColor.a *= vFade;");
    };
    m.customProgramCacheKey = () => "film-puffs";
    const cloud = new THREE.Mesh(g, m), mid = new THREE.Vector3(); cloud.frustumCulled = false; this.scene.add(cloud);
    const show = (t: number) => {
      const up = bits.filter(({ at }) => t > at && t < at + life); cloud.visible = up.length > 0; g.instanceCount = up.length;
      if (!up.length) return;
      mid.set(0, 0, 0); for (const { p } of up) mid.add(cloud.position.set(...p)); cloud.position.copy(mid.divideScalar(up.length)); // where it sorts among what else is see-through
      up.forEach(({ at, p, a, v }, i) => {
        const u = (t - at) / life, d = size * v * (1 - (1 - u) ** 3);
        spot.setXYZW(i, p[0] + Math.cos(a) * d - mid.x, p[1] + size * 1.1 * v * u * (1.6 - u * 1.3) - mid.y, p[2] + Math.sin(a) * d - mid.z, size * (0.5 + u)); fade.setX(i, 0.5 * (1 - u));
      });
      spot.needsUpdate = fade.needsUpdate = true;
    };
    this.cast.push({ hide: () => show(-99) });
    return show;
  }
  private join<T extends { hide: () => void; dispose?: () => void }>(o: T): T { this.cast.push(o); return o; }
  /** The beast the game ships, `size` times its own height. */
  beast(id: string, size = 1): Actor { return this.join(new Actor(this, id, size)); }
  /** You, the bearer, the Book in your hand: the black figure, or with `light` in what you wear in the world when you walk alone, its colours that much as bright. */
  you(light = 0): You { return this.join(new You(this, light)); }
  person(build: keyof typeof BUILDS, outfit: Outfit, palette: Palette, seed: number): Person { return this.join(new Person(this, build, outfit, palette, seed)); }
  book(size = 1): Tome { return this.join(new Tome(this, size)); }
  /** A piece of the set only some shots have: hidden until `on()` in that frame. `dispose` frees what the set can't see is its own. */
  prop<T extends THREE.Object3D>(o: T, dispose?: () => void) {
    this.scene.add(o); this.cast.push({ hide: () => { o.visible = false; }, dispose });
    return Object.assign(o, { on: (at?: P, yaw?: number) => { o.visible = true; if (at) o.position.set(...at); if (yaw !== undefined) o.rotation.y = yaw; } });
  }
  /** Before each frame: everybody off, so a shot only has who it asks for. */
  clear() { for (const c of this.cast) c.hide(); }
  /** Its shadows' own shaders (warm.ts), and one of each kind to compile. */
  shadows() { const s = ownShadows(this.scene); this.cast.push({ hide: () => {}, dispose: s.dispose }); return s.stand; }
  dispose() {
    for (const c of this.cast) c.dispose?.();
    // the plants', the beasts' and your own shapes are the game's, shared: only what this set made is freed
    this.scene.traverse((o) => { if (o instanceof THREE.Mesh && !(o instanceof THREE.InstancedMesh) && !(o instanceof THREE.SkinnedMesh)) { o.geometry.dispose(); for (const m of [o.material].flat()) if (m instanceof THREE.Material) m.dispose(); } });
    this.key.shadow.map?.dispose();
  }
}

/** A solid in one colour, its shadow on. */
export function solid(g: THREE.BufferGeometry, color: number, o: THREE.MeshStandardMaterialParameters = {}) {
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color, roughness: 0.9, ...o })); m.castShadow = m.receiveShadow = true; return m;
}
export const box = (w: number, h: number, d: number, color: number, at: P = [0, 0, 0], o: THREE.MeshStandardMaterialParameters = {}) => { const m = solid(new THREE.BoxGeometry(w, h, d), color, o); m.position.set(...at); return m; };
/** A post standing on `at`, `r` thick at its foot and `r2` at its head. */
export const post = (r: number, h: number, color: number, at: P = [0, 0, 0], r2 = r) => { const m = solid(new THREE.CylinderGeometry(r2, r, h, 9), color); m.position.set(at[0], at[1] + h / 2, at[2]); return m; };
export const group = (...o: THREE.Object3D[]) => new THREE.Group().add(...o);
/** The solids in `g` that differ only in colour become one mesh: for things built of many small parts that never move apart. A part with a look of its own stays itself. */
export function joined(g: THREE.Group) {
  const alike = new Map<string, THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>[]>();
  for (const o of g.children) if (o instanceof THREE.Mesh && o.material instanceof THREE.MeshStandardMaterial) { const m = o.material, k = [m.roughness, m.metalness, m.emissive.getHex(), m.emissiveIntensity, m.opacity].join(); alike.set(k, [...alike.get(k) ?? [], o]); }
  for (const all of alike.values()) {
    if (all.length < 2) continue;
    const one = mergeGeometries(all.map((o) => { const { r, g: green, b } = o.material.color, n = o.geometry.getAttribute("position").count, c = new Float32Array(n * 3); for (let i = 0; i < n; i++) c.set([r, green, b], i * 3); o.updateMatrix(); return o.geometry.setAttribute("color", new THREE.BufferAttribute(c, 3)).applyMatrix4(o.matrix); }));
    const m = all[0]!.material.clone(); m.color.setHex(0xffffff); m.vertexColors = true;
    for (const o of all) { g.remove(o); o.geometry.dispose(); o.material.dispose(); }
    const mesh = new THREE.Mesh(one, m); mesh.castShadow = mesh.receiveShadow = true; g.add(mesh);
  }
  return g;
}
/** A pitched roof along x: `w` long, `d` from eave to eave, `h` high, its eaves at y 0. */
export function gable(w: number, d: number, h: number, color: number) {
  const a = Math.atan2(h, d / 2), l = Math.hypot(h, d / 2) + 0.35;
  return group(...[-1, 1].map((s) => { const m = box(w, 0.18, l, color, [0, h / 2 - 0.05, (s * d) / 4 + s * 0.08]); m.rotation.x = s * a; return m; }));
}

const UP = new THREE.Vector3(0, 1, 0), STILL = new THREE.Quaternion();
/** The corner nearest the middle of the eye on each side of an eye skin. */
function eyesOn(skin: THREE.SkinnedMesh) {
  const at = skin.geometry.getAttribute("position"), v = new THREE.Vector3(), mid = [-1, 1].map(() => ({ p: new THREE.Vector3(), n: 0 })), all = Array.from({ length: at.count }, (_, i) => i);
  const centre = all.reduce((a, i) => a + at.getZ(i), 0) / at.count, side = (i: number) => at.getZ(i) < centre ? 0 : 1;
  for (const i of all) { const m = mid[side(i)]!; m.p.add(v.fromBufferAttribute(at, i)); m.n++; }
  return mid.flatMap(({ p, n }, k) => {
    if (!n) return [];
    p.divideScalar(n); let best = -1, near = Infinity;
    for (const i of all) if (side(i) === k) { const d = v.fromBufferAttribute(at, i).distanceTo(p); if (d < near) { near = d; best = i; } }
    return [{ skin, i: best }];
  });
}
/** Which way each bone of a cradling arm runs, shoulder to hand: ahead, up, and out to its own side. */
const CRADLE: readonly P[] = [[0.35, -1, 0.1], [1, -0.35, -0.15], [0.7, 0.2, -0.75]];
/** Each arm's joints from the shoulder to the hand, and its side (+1 or -1 in z). */
function armsOf({ rig, sheet, model }: Beast) {
  return hangingLimbs(rig, sheet, headAndTail(rig, sheet, model.name).head).map(({ top, tip }) => {
    const joints = [tip]; while (joints[0] !== top) joints.unshift(rig.parents[joints[0]!]!);
    return { joints, side: Math.sign(rig.joints[top * 3 + 2]!) };
  });
}

/** A beast in a film: the game's own puppet, told where to be each frame. */
export class Actor {
  private readonly holder = new THREE.Group();
  private readonly tilt = new THREE.Group();
  private readonly f: Fighter;
  private puppet: Puppet | null = null;
  private placed = false;
  private arms: ReturnType<typeof armsOf> = [];
  private bones: THREE.Bone[] = [];
  /** A point on each eye: the skin it is on and which of its corners. */
  private lights: { skin: THREE.SkinnedMesh; i: number }[] = [];
  readonly tall: number;
  constructor(kit: Kit, id: string, size: number) {
    const c = creature(id);
    this.f = newMatch({ ...c, giant: size }, c).f[0]; this.tall = this.f.b.height;
    this.holder.add(this.tilt); kit.scene.add(this.holder);
    kit.jobs.push(loadBeast(id).then((b) => {
      if (!b) return;
      const p = this.puppet = new Puppet(b, this.f.b, c.archetype);
      p.group.traverse((o) => { if (o instanceof THREE.Mesh) { o.castShadow = true; o.frustumCulled = false; } if (o instanceof THREE.SkinnedMesh) { this.bones = o.skeleton.bones; if (o.material instanceof THREE.Material && o.material.name === "eye") this.lights = eyesOn(o); } });
      this.arms = armsOf(b);
      this.tilt.add(p.group);
    }));
  }
  hide() { this.holder.visible = false; }
  dispose() { this.puppet?.dispose(); }
  /** Lights its hide up by `k` in `color` (0: as it is). */
  flash(color: number, k: number) { this.puppet?.flash(color, k); }
  /** Stands on `p` facing `yaw` (0 is +x) at film second `s`; it walks or flies by how far it came. */
  at(p: P, yaw: number, s: number, dt: number, o: Doing = {}) {
    this.holder.visible = true;
    const [x, y, z] = p, f = this.f, was = f.pos, jumped = !this.placed || Math.hypot(x - was.x, z - was.z) > 1.5 + dt * 30;
    f.vel = jumped || dt <= 0 ? { x: 0, y: 0, z: 0 } : { x: (x - was.x) / dt, y: (y - was.y) / dt, z: (z - was.z) / dt };
    f.pos = { x, y, z }; f.yaw = yaw; f.flying = !!o.fly; f.onGround = !o.fly; this.placed = true;
    if (o.throws) { const move = f.moves[o.throws[0]], n = frames(move); f.state = "attack"; f.act = { move, hit: false, dive: false }; f.t = o.throws[1] * (n.startup + n.active + n.recovery); }
    else { f.state = "free"; f.act = null; }
    const k = o.into?.k ?? 0, q = o.into?.p ?? [0, 0, 0], tilt = this.tilt;
    this.holder.scale.setScalar(Math.max(0.001, 1 - k)); this.holder.position.set(q[0] * k, q[1] * k, q[2] * k);
    tilt.position.set(0, 0, 0); tilt.quaternion.identity();
    this.holder.updateMatrixWorld(true);
    const body = this.puppet;
    if (body) {
      body.ground = o.fly ? -99 : y;
      const look = o.look && { x: o.look[0], y: o.look[1], z: o.look[2] };
      // a frame off the ground puts every foot back under the body after a cut
      if (jumped && !o.fly) { f.onGround = false; body.update(f, 1 / 60, s * 60, look); f.onGround = true; }
      body.update(f, dt, s * 60, look);
      if (o.cradle) this.cradle(yaw, o.cradle);
    }
    // a lean turns the whole body about its feet
    if (o.pitch || o.roll) {
      const e = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -yaw, 0)), lean = new THREE.Quaternion().setFromEuler(new THREE.Euler(o.roll ?? 0, 0, o.pitch ?? 0));
      tilt.quaternion.copy(e).multiply(lean).multiply(e.clone().invert());
      tilt.position.set(x, y, z).sub(new THREE.Vector3(x, y, z).applyQuaternion(tilt.quaternion));
    }
  }
  /** Where its eyes are drawn in this frame, after `at`. */
  eyes(): THREE.Vector3[] {
    this.holder.updateMatrixWorld(true);
    return this.lights.map(({ skin, i }) => skin.getVertexPosition(i, new THREE.Vector3()).applyMatrix4(skin.matrixWorld));
  }
  /** Halfway between its hands in this frame, after `at`. */
  hands(): P {
    this.holder.updateMatrixWorld(true);
    const all = this.arms.map(({ joints }) => this.bones[joints.at(-1)!]!.getWorldPosition(new THREE.Vector3())), mid = all.reduce((a, v) => a.add(v), new THREE.Vector3()).divideScalar(all.length || 1);
    return [mid.x, mid.y, mid.z];
  }
  private cradle(yaw: number, k: number) {
    const here = new THREE.Vector3(), next = new THREE.Vector3(), way = new THREE.Vector3(), turn = new THREE.Quaternion(), up = new THREE.Quaternion(), face = new THREE.Quaternion().setFromAxisAngle(UP, -yaw);
    for (const { joints, side } of this.arms) for (let i = 0; i + 1 < joints.length; i++) {
      const bone = this.bones[joints[i]!]!, [ahead, high, out] = CRADLE[Math.min(i, CRADLE.length - 1)]!;
      this.bones[joints[0]!]!.updateWorldMatrix(true, true);
      this.bones[joints[i + 1]!]!.getWorldPosition(next).sub(bone.getWorldPosition(here)).normalize();
      turn.setFromUnitVectors(next, way.set(ahead, high, out * side).normalize().applyQuaternion(face));
      turn.slerp(STILL, 1 - k); // the turn is the world's: put it in the frame the bone hangs in
      bone.parent!.getWorldQuaternion(up); bone.quaternion.premultiply(up.clone().invert().multiply(turn).multiply(up));
    }
  }
}

export type Clip = "idle" | "look" | "walk" | "run" | "cast";
/** Sat down hard: which way each limb goes, ahead, up and out to its own side. */
const SEAT = [["UpLeg", "Leg", 0.86, 0.5, 0.2], ["Leg", "Foot", 0.72, -0.69, 0.05], ["Arm", "ForeArm", -0.55, -0.78, 0.32], ["ForeArm", "Hand", -0.35, -0.93, 0.12]] as const;
export class You {
  private readonly body = new THREE.Group();
  /** You are dark, and so are most of these places: a light at your back keeps your edge in the picture. */
  private readonly rim = new THREE.PointLight(0xc4d4ff, 0, 3, 1.6);
  private mixer: THREE.AnimationMixer | null = null;
  private readonly acts = new Map<string, THREE.AnimationAction>();
  constructor(kit: Kit, light: number) {
    kit.scene.add(this.body, this.rim);
    kit.jobs.push(bearerModel().then((m) => {
      if (!m) return;
      const fig = cloneRig(m.scene); fig.rotation.y = Math.PI / 2; if (light) dress(m.scene, fig, { hex: BLOOD_HEX, room: false, dim: light }); fig.traverse((o) => { if (o instanceof THREE.Mesh) o.frustumCulled = false; });
      this.body.add(fig); this.mixer = new THREE.AnimationMixer(fig);
      for (const c of m.clips) { const a = this.mixer.clipAction(c); a.play(); this.acts.set(c.name, a); }
    }));
  }
  hide() { this.body.visible = false; this.rim.intensity = 0; }
  dispose() { this.mixer?.stopAllAction(); }
  /** Stands you on a spot facing `yaw` (0 is +x), `clip` at its second `s`; `lie` tips you onto your back, 0 to 1; `sit` puts you on your backside, knees up, propped on your hands. */
  at([x, y, z]: P, yaw: number, clip: Clip, s: number, lie = 0, sit = 0) {
    this.rim.position.set(x + 0.5, y + 2.3, z - 1.1); this.rim.intensity = 4;
    this.body.visible = true; this.body.position.set(x, y + 0.14 * lie, z); this.body.rotation.set(0, -yaw, (lie * Math.PI) / 2, "YXZ");
    for (const [n, a] of this.acts) { a.setEffectiveWeight(n === clip ? 1 : 0); if (n === clip) a.time = s % a.getClip().duration; }
    this.mixer?.update(0);
    if (sit > 0) this.seat(yaw, y, sit);
  }
  private seat(yaw: number, floor: number, k: number) {
    const bone = (n: string) => this.body.getObjectByName(n), hips = bone("Hips"); if (!hips) return;
    for (const [name, out] of [["Left", -1], ["Right", 1]] as const) for (const [from, to, ahead, up, side] of SEAT) {
      const a = bone(name + from), b = bone(name + to); if (!a?.parent || !b) continue;
      this.body.updateMatrixWorld(true);
      const is = b.getWorldPosition(new THREE.Vector3()).sub(a.getWorldPosition(new THREE.Vector3())).normalize(), want = new THREE.Vector3(ahead, up, side * out).normalize().applyAxisAngle(UP, -yaw);
      const turn = new THREE.Quaternion().slerp(new THREE.Quaternion().setFromUnitVectors(is, want), k), frame = a.parent.getWorldQuaternion(new THREE.Quaternion());
      a.quaternion.premultiply(frame.clone().invert().multiply(turn).multiply(frame));
    }
    // whatever is lowest is what it rests on
    this.body.updateMatrixWorld(true); const low = Math.min(...([["Hips", 0.13], ["LeftFoot", 0.1], ["RightFoot", 0.1]] as const).map(([n, r]) => (bone(n)?.getWorldPosition(new THREE.Vector3()).y ?? 9) - r)); this.body.position.y += floor - low;
  }
}

export class Person {
  readonly h: Human;
  constructor(kit: Kit, build: keyof typeof BUILDS, outfit: Outfit, palette: Palette, seed: number) {
    this.h = human(BUILDS[build], outfit, palette, seed); this.h.bones.head.scale.setScalar(1.2); this.h.mesh.castShadow = true; this.h.mesh.frustumCulled = false; kit.scene.add(this.h.root);
  }
  hide() { this.h.root.visible = false; }
  dispose() { this.h.dispose(); }
  at([x, y, z]: P, yaw: number, speed: number, dt: number) { const r = this.h.root; r.visible = true; r.position.set(x, y, z); r.rotation.y = Math.PI / 2 - yaw; this.h.pose({ speed }, dt || 1 / 60); }
}

/** The Book, lying where it was dropped: it opens, it lights what leans over it, and what goes in is drawn on its page. */
export class Tome {
  readonly root = new THREE.Group();
  private readonly left = new THREE.Group(); private readonly right = new THREE.Group();
  private readonly ink: CanvasRenderingContext2D; private readonly tex: THREE.CanvasTexture;
  private readonly light = new THREE.PointLight(0xffc877, 0, 9, 1.6); private readonly halo: THREE.Sprite;
  constructor(kit: Kit, size: number) {
    const c = document.createElement("canvas"); c.width = 1024; c.height = 720; this.ink = c.getContext("2d")!; this.tex = new THREE.CanvasTexture(c); this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.anisotropy = 8;
    const page = new THREE.MeshStandardMaterial({ map: this.tex, emissiveMap: this.tex, emissive: 0xffd9a0, emissiveIntensity: 0.1, roughness: 0.95 });
    for (const [g, s] of [[this.left, -1], [this.right, 1]] as const) {
      const top = new THREE.PlaneGeometry(0.33, 0.46).rotateX(-Math.PI / 2), uv = top.getAttribute("uv"); for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) / 2 + (s > 0 ? 0.5 : 0));
      const leaf = new THREE.Mesh(top, page); leaf.position.set(s * 0.165, 0.067, 0); leaf.receiveShadow = true;
      g.add(box(0.36, 0.035, 0.5, 0x3a1f16, [s * 0.18, 0, 0], { roughness: 0.55 }), box(0.33, 0.05, 0.46, 0xd9c79c, [s * 0.165, 0.04, 0]), leaf);
      for (const z of [-0.22, 0.22]) g.add(box(0.07, 0.045, 0.07, 0xb98a3a, [s * 0.33, 0, z], { metalness: 0.8, roughness: 0.35 }));
      this.root.add(g);
    }
    this.light.position.y = 0.5; this.halo = kit.glow(0xffc877, 1.6, 0); this.halo.position.y = 0.15;
    this.root.add(this.light, this.halo); this.root.scale.setScalar(size); kit.scene.add(this.root); this.draw(null);
  }
  hide() { this.root.visible = false; }
  dispose() { this.tex.dispose(); }
  /** Lying on `p`, `open` 0 (shut) to 1, lit by `glow`. */
  at(p: P, yaw: number, open: number, glow = 0) {
    this.root.visible = true; this.root.position.set(p[0], p[1] + 0.02, p[2]); this.root.rotation.set(0, -yaw, 0);
    this.left.rotation.z = -(1 - open) * Math.PI; this.left.position.y = (1 - open) * 0.13;
    this.light.intensity = glow * 2 * open; this.halo.material.opacity = 0.16 * glow * open;
  }
  /** Draws on its open pages, 1024 by 720, in brown ink. */
  draw(d: ((x: CanvasRenderingContext2D) => void) | null) {
    const x = this.ink; x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1; x.fillStyle = "#e9d9b0"; x.fillRect(0, 0, 1024, 720);
    const g = x.createLinearGradient(430, 0, 594, 0); for (const [at, a] of [[0, 0], [0.5, 0.55], [1, 0]] as const) g.addColorStop(at, `rgba(90,55,20,${a})`); x.fillStyle = g; x.fillRect(430, 0, 164, 720);
    x.strokeStyle = "rgba(120,80,40,0.5)"; x.lineWidth = 3; x.strokeRect(36, 36, 440, 648); x.strokeRect(548, 36, 440, 648);
    x.fillStyle = x.strokeStyle = "#3a1c0c"; x.lineCap = x.lineJoin = "round"; d?.(x); this.tex.needsUpdate = true;
  }
}

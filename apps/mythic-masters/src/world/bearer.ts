// You in the open world (#3774): a shadowy figure carrying the Book, the same for every player, with your line-up of
// cryptids walking behind. What tells friends apart is the ground under them: a pool of poured tiers round each
// figure's feet, like sand on a bowed plate, in the colour its player picked (world/hues.ts: one of 64, no two alike in
// a room), with a figure of its own for each colour. The disc is draped on the ground every step and its crests rise
// off it. Walking alone, yours is blood.
//
// Behind each figure runs a trail of prints in the same colour (#3786): one every stride, fading over two minutes, so
// you can see from a distance where a friend went and follow them to a lair. A long jump (fast travel, landing beside
// a friend, a new region) clears it rather than drawing prints across the gap.
//
// The figure is a lanky shape in black with a shaggy mop, bell-bottoms and big sneakers, the Book in one hand,
// skinned to a humanoid rig: it stands, looks about, walks and runs by its speed. Built in Blender by `bun run
// bearer` (blender/bearer.json is its look). One skinned mesh of three materials, shared by every figure; its disc is
// one small plane whose waves are drawn by its shader, and its trail one mesh of a fixed ring of quads.
import * as THREE from "three";
import { clone as cloneRig } from "three/examples/jsm/utils/SkeletonUtils.js";
import { clamp } from "@rustybuns/util";
import { hum, PALETTE } from "./hues.ts";
import { gltfOf } from "../baked.ts";
import { Eased, wrap } from "./ease.ts";
import { KNELT, Paddler, type Seat } from "./paddler.ts";

/** The figure is this tall (metres), hair to sole: a name tag sits a little over it. */
export const HEIGHT = 1.96;
/** The disc is this wide (metres), and this many quads across: enough for its crests to rise as a surface. */
const PATCH = 3.4;
const SEGS = 20;
/** A trail stone every this many metres walked, this wide, and this many kept (the oldest is laid again). */
const STEP = 1.8, STONE = 1.4, STONES = 96;
/** A stone fades out over this long (ms). */
export const TRAIL_LIFE = 120_000;
/** A move this far in one update is a jump, not a walk: the trail starts again. */
const JUMP = 25;
/** Before you are seated in a room (offline, or before the room's `all`), you are this. */
export const NO_ID = "you";

/** (The renderer keeps a logarithmic depth buffer, main.ts: a shader of our own writes its depth that way too, or the
 * ground hides it.) What you stand in: a fountain of poured tiers, pressed flat. Each tier wells up from the middle, rolls
 * over in a thick lip and runs down onto the next in fingers; `uSym` is how many fingers, `uSwirl` how far they lean and
 * `uFlow` how fast it runs, so two friends' pools differ in shape as well as colour. `p` is the disc's own coordinate,
 * -1..1. `pour` is (height 0..1, how far inside the outermost edge, the shade a lip throws on the tier below). */
const POUR = /* glsl */ `
uniform float uTime; uniform float uSym; uniform float uSwirl; uniform float uFlow;
float lip(int k, float a, float r) {
  float f = float(k), t = uTime * 0.25 * uFlow, b = a + r * uSwirl * 0.3 + f * 0.9, n = uSym + f * 2.0;
  // round fingers, each running a little ahead of or behind its neighbours
  float run = smoothstep(-0.9, 1.0, sin(b * n + 0.5 * sin(b * 2.0 + t))) * (0.6 + 0.4 * sin(b * 3.0 + t * 1.4 + f * 2.1));
  return 0.2 + f * 0.165 + 0.012 * sin(b * 2.0 - t) + (0.03 + 0.022 * f) * run;
}
vec3 pour(vec2 p) {
  float r = length(p), a = r < 1e-3 ? 0.0 : atan(p.y, p.x), h = 0.0, shade = 0.0, inside = 0.0;
  for (int k = 0; k < 4; k++) {
    float d = lip(k, a, r) - r; // inside this tier when positive
    float roll = clamp(d / 0.11, 0.0, 1.0);
    h += 0.25 * sqrt(1.0 - (1.0 - roll) * (1.0 - roll)); // a round, thick edge
    shade = max(shade, smoothstep(-0.06, 0.0, d) * (1.0 - step(0.0, d)));
    inside = d;
  }
  // the sheet runs outward in soft ribs, all the way down
  h += 0.022 * sin(r * 46.0 - uTime * 2.6 * uFlow + sin(a * uSym) * 1.4) * smoothstep(0.02, 0.12, inside);
  return vec3(h, inside, shade);
}`;

/** Seconds, shared by every disc, so a party's grounds hum in step. */
const TIME = { value: 0 };
/** How much light falls on it, 0 to 1: the view sets it by the hour, since the pool is lit by its own shader. */
export const POOL_LIGHT = { value: 1 };
/** What the Book's own bearer stands in when nobody else is there to tell them apart from: blood. */
const BLOOD = -1, BLOOD_HEX = 0x8a0a10;
const hexOf = (i: number) => (i === BLOOD ? BLOOD_HEX : PALETTE[i]!);
const hums = new Map<number, THREE.ShaderMaterial>();
/** Colour `i`'s disc material, made once and shared by every disc that wears it. */
function humMat(i: number) {
  let m = hums.get(i);
  if (!m) {
    const h = i === BLOOD ? { sym: 7, swirl: 0.6, flow: 1 } : hum(i);
    m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      uniforms: { uTime: TIME, uLight: POOL_LIGHT, uColour: { value: new THREE.Color(hexOf(i)) }, uSym: { value: h.sym }, uSwirl: { value: h.swirl }, uFlow: { value: Math.abs(h.flow) } },
      vertexShader: POUR + /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
varying vec2 vP; varying vec3 vAt;
void main() {
  vP = uv * 2.0 - 1.0;
  vec3 at = position; at.y += pour(vP).x * 0.07; // pressed nearly flat: it stands a few fingers deep in the middle
  vAt = (modelMatrix * vec4(at, 1.0)).xyz;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(at, 1.0);
  #include <logdepthbuf_vertex>
}`,
      fragmentShader: POUR + /* glsl */ `
#include <common>
#include <logdepthbuf_pars_fragment>
uniform vec3 uColour; uniform float uLight; varying vec2 vP; varying vec3 vAt;
void main() {
  #include <logdepthbuf_fragment>
  vec3 h = pour(vP);
  if (h.y < 0.0) discard;
  const float E = 0.006;
  vec2 up = vec2(pour(vP + vec2(E, 0.0)).x - h.x, pour(vP + vec2(0.0, E)).x - h.x) / E;
  vec3 n = normalize(vec3(-up.x * 0.3, 1.0, up.y * 0.3)), sun = normalize(vec3(0.45, 0.8, 0.35)), eye = normalize(cameraPosition - vAt), back = reflect(-eye, n);
  float lit = clamp(dot(n, sun), 0.0, 1.0), wet = pow(max(dot(n, normalize(sun + eye)), 0.0), 60.0), glance = 0.04 + 0.96 * pow(1.0 - max(dot(n, eye), 0.0), 5.0);
  vec3 c = uColour * (0.16 + 0.85 * lit) * (1.0 - 0.65 * h.z);
  // thick and wet: it holds the sky on every rolled lip, and the sun as a hard glint
  vec3 sky = mix(vec3(0.16, 0.05, 0.05), vec3(0.82, 0.88, 0.95), smoothstep(0.1, 0.9, back.y));
  c = (mix(c, sky, glance * 0.75) + vec3(1.0, 0.92, 0.88) * wet * 0.9) * uLight;
  gl_FragColor = vec4(c, smoothstep(0.0, 0.012, h.y) * 0.97);
}`,
    });
    hums.set(i, m);
  }
  return m;
}

/** A trail print: a ring with a dot in it, the waves' footprint, soft only at the rim. */
let stoneTex: THREE.Texture | null = null;
function stone() {
  if (stoneTex) return stoneTex;
  const N = 64, cv = document.createElement("canvas");
  cv.width = cv.height = N;
  const g = cv.getContext("2d")!;
  g.fillStyle = "#000"; g.fillRect(0, 0, N, N);
  g.filter = "blur(2px)"; g.fillStyle = "#fff";
  g.strokeStyle = "#fff"; g.lineWidth = 7;
  g.beginPath(); g.arc(N / 2, N / 2, N / 2 - 9, 0, Math.PI * 2); g.stroke();
  g.beginPath(); g.arc(N / 2, N / 2, 7, 0, Math.PI * 2); g.fill();
  stoneTex = new THREE.CanvasTexture(cv);
  stoneTex.channel = 1;
  return stoneTex;
}

/** What blood leaves behind: a few round drops, thrown about one big one. */
let dropTex: THREE.Texture | null = null;
function drops() {
  if (dropTex) return dropTex;
  const N = 64, cv = document.createElement("canvas");
  cv.width = cv.height = N;
  const g = cv.getContext("2d")!;
  g.fillStyle = "#000"; g.fillRect(0, 0, N, N);
  g.filter = "blur(0.6px)"; g.fillStyle = "#fff";
  for (const [x, y, w, h] of [[30, 34, 8, 10], [44, 22, 4, 5], [20, 18, 2.5, 3], [47, 44, 3, 3], [17, 47, 4, 3.5], [36, 54, 2, 2.5]] as const) { g.beginPath(); g.ellipse(x, y, w, h, 0.5, 0, Math.PI * 2); g.fill(); }
  dropTex = new THREE.CanvasTexture(cv);
  dropTex.channel = 1;
  return dropTex;
}

const trails = new Map<number, THREE.MeshBasicMaterial>();
/** Colour `i`'s trail material: prints in that colour, a faint glow so they show at night, each faded by its vertex alpha. */
function trailMat(i: number) {
  let m = trails.get(i);
  if (!m) {
    m = new THREE.MeshBasicMaterial({ color: hexOf(i), alphaMap: i === BLOOD ? drops() : stone(), vertexColors: true, transparent: true, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    trails.set(i, m);
  }
  return m;
}

/** A ring of prints in one player's colour, laid along where they walk, each fading as it ages. */
class Trail {
  readonly mesh: THREE.Mesh;
  private readonly pos: THREE.BufferAttribute;
  private readonly col: THREE.BufferAttribute;
  /** When each stone was laid (ms), and its centre; NaN is not laid. */
  private readonly at = new Float64Array(STONES).fill(NaN);
  private readonly centre = new Float32Array(STONES * 2);
  private next = 0;
  private side = 1;
  private from = { x: NaN, z: NaN };
  private lit = 0;

  constructor(colour: number, private readonly ground: (x: number, z: number) => number) {
    const g = new THREE.BufferGeometry(), index: number[] = [], uv1 = new Float32Array(STONES * 8);
    for (let i = 0; i < STONES; i++) {
      const v = i * 4;
      index.push(v, v + 2, v + 1, v + 1, v + 2, v + 3);
      uv1.set([0, 0, 1, 0, 0, 1, 1, 1], i * 8);
    }
    g.setIndex(index);
    this.pos = new THREE.BufferAttribute(new Float32Array(STONES * 12), 3);
    this.col = new THREE.BufferAttribute(new Float32Array(STONES * 16).fill(1), 4);
    for (let i = 0; i < STONES * 4; i++) this.col.setW(i, 0);
    this.pos.setUsage(THREE.DynamicDrawUsage); this.col.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute("position", this.pos); g.setAttribute("uv1", new THREE.BufferAttribute(uv1, 2)); g.setAttribute("color", this.col);
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 0);
    this.mesh = new THREE.Mesh(g, trailMat(colour));
    this.mesh.visible = false;
  }

  set colour(i: number) { this.mesh.material = trailMat(i); }

  /** Stones still showing. */
  get count() { return this.lit; }

  clear() { this.at.fill(NaN); this.lit = 0; this.from = { x: NaN, z: NaN }; this.mesh.visible = false; }

  /** The figure is at (x, z) facing `yaw` at `now` (ms): lay a stone if it has walked a stride, and fade the rest. */
  update(x: number, z: number, yaw: number, now: number) {
    const d = Math.hypot(x - this.from.x, z - this.from.z);
    if (d > JUMP) this.clear();
    if (Number.isNaN(this.from.x)) this.from = { x, z };
    else if (d >= STEP) { this.lay(x, z, yaw, now); this.from = { x, z }; }
    this.fade(now);
  }

  private lay(x: number, z: number, yaw: number, now: number) {
    const i = this.next, h = STONE / 2;
    this.next = (i + 1) % STONES;
    // footsteps: each stone a little to one side of the line, then the other
    this.side = -this.side;
    const fx = Math.cos(yaw), fz = Math.sin(yaw), rx = -fz, rz = fx, cx = x + rx * this.side * 0.3, cz = z + rz * this.side * 0.3;
    for (let k = 0; k < 4; k++) {
      const a = k & 1 ? h : -h, b = k & 2 ? h : -h, px = cx + fx * a + rx * b, pz = cz + fz * a + rz * b;
      this.pos.setXYZ(i * 4 + k, px, this.ground(px, pz) + 0.03, pz);
    }
    this.at[i] = now; this.centre[i * 2] = cx; this.centre[i * 2 + 1] = cz;
    this.pos.needsUpdate = true;
    // the bounds of the stones laid, so a trail out of view is not drawn
    let sx = 0, sz = 0, n = 0, r = 0;
    for (let j = 0; j < STONES; j++) if (!Number.isNaN(this.at[j]!)) { sx += this.centre[j * 2]!; sz += this.centre[j * 2 + 1]!; n++; }
    sx /= n; sz /= n;
    for (let j = 0; j < STONES; j++) if (!Number.isNaN(this.at[j]!)) r = Math.max(r, Math.hypot(this.centre[j * 2]! - sx, this.centre[j * 2 + 1]! - sz));
    const s = this.mesh.geometry.boundingSphere!;
    s.center.set(sx, this.ground(sx, sz), sz); s.radius = r + STONE + 20;
  }

  private fade(now: number) {
    let lit = 0;
    for (let i = 0; i < STONES; i++) {
      const t = this.at[i]!, a = Number.isNaN(t) ? 0 : 0.85 * (1 - (now - t) / TRAIL_LIFE);
      if (a <= 0 && !Number.isNaN(t)) this.at[i] = NaN;
      if (a > 0) lit++;
      for (let k = 0; k < 4; k++) this.col.setW(i * 4 + k, Math.max(0, a));
    }
    if (lit || this.lit) this.col.needsUpdate = true;
    this.lit = lit;
    this.mesh.visible = lit > 0;
  }

  dispose() { this.mesh.geometry.dispose(); }
}

/** The bearer (public/models/bearer.glb, built by `bun run bearer`): a lanky figure in black, the Book in one hand,
 *  skinned to a humanoid rig with its clips (idle, look, walk, run, cast). Loaded once; every figure is a clone
 *  sharing its geometry and materials. Null when it can't load (no page, no file): the figure is then not drawn. */
export const MODEL = "models/bearer.glb";
type Model = { scene: THREE.Object3D; clips: THREE.AnimationClip[] };
/** The glowing part of the model is the eyes and the Book's pages: the eyes alone, for when the Book is put down. */
let eyes: THREE.BufferGeometry | null = null;
function eyesOf(g: THREE.BufferGeometry) {
  if (eyes) return eyes;
  const p = g.getAttribute("position"), i = g.index, keep: number[] = [];
  for (let k = 0; k < (i?.count ?? 0); k += 3) { const t = [0, 1, 2].map((n) => i!.getX(k + n)); if (t.every((v) => p.getY(v) > 1.4)) keep.push(...t); }
  eyes = g.clone(); eyes.setIndex(keep);
  return eyes;
}
let modelP: Promise<Model | null> | null = null;
export function bearerModel(): Promise<Model | null> {
  return modelP ??= gltfOf(MODEL).then((g) => {
    g.scene.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      o.castShadow = true;
      for (const m of [o.material].flat()) if (m instanceof THREE.MeshStandardMaterial) {
        // black, with a faint violet of its own so a figure still reads at night; the pages and eyes glow warm
        if (m.name === "bearer") { m.emissive.set(0x1a1428); m.emissiveIntensity = 0.4; }
        if (m.name === "glow") m.emissiveIntensity = 1.2;
      }
    });
    return { scene: g.scene, clips: g.animations };
  }).catch(() => null);
}

/** What the figure is doing, by how fast it goes (m/s). */
export type Gait = "idle" | "look" | "walk" | "run";
/** The clips' own speeds (m/s, at time scale 1): a gait plays faster or slower to keep the feet with the ground. */
const WALK_SPEED = 1.5, RUN_SPEED = 4.8;
/** Slower than this is standing; faster than this is a run. */
const STILL = 0.4, RUNNING = 3.2;
/** Standing this long (s), the figure looks round about it once. */
const LOOK_AFTER = 7;
/** The model faces +z; the figure's yaw 0 is +x. */
const FACE = Math.PI / 2;
/** From a boat's heading (+z) to a figure's (+x). */
const ABEAM = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -FACE);

/** One figure's clips, cross-faded by its speed. */
export class Gaits {
  private readonly mixer: THREE.AnimationMixer;
  private readonly acts = new Map<string, THREE.AnimationAction>();
  gait: Gait = "idle";
  private still = 0;
  private speed = 0;

  constructor(root: THREE.Object3D, clips: THREE.AnimationClip[]) {
    this.mixer = new THREE.AnimationMixer(root);
    for (const c of clips) this.acts.set(c.name, this.mixer.clipAction(c));
    const look = this.acts.get("look");
    if (look) { look.setLoop(THREE.LoopOnce, 1); look.clampWhenFinished = false; }
    this.acts.get("idle")?.play();
    // each figure starts its idle at its own point, so a party doesn't breathe in step
    this.mixer.setTime(Math.random() * 3);
  }

  private to(next: Gait) {
    if (next === this.gait) return;
    const from = this.acts.get(this.gait), to = this.acts.get(next);
    if (!to) return;
    to.reset().play();
    if (from) to.crossFadeFrom(from, next === "run" || this.gait === "run" ? 0.18 : 0.3, false);
    this.gait = next;
  }

  /** `moved` metres in `dt` seconds. */
  update(moved: number, dt: number) {
    if (dt <= 0) return;
    // smoothed, so one short frame doesn't flicker the gait
    this.speed += (moved / dt - this.speed) * Math.min(1, dt * 10);
    const v = this.speed;
    this.still = v < STILL ? this.still + dt : 0;
    if (v >= RUNNING) this.to("run");
    else if (v >= STILL) this.to("walk");
    // a look fades back into the idle before it ends: a once-only clip that ends leaves no pose at all for a frame
    else if (this.gait === "look") { const l = this.acts.get("look")!; if (l.time > l.getClip().duration - 0.4) { this.to("idle"); this.still = 0; } }
    else this.to(this.still > LOOK_AFTER && this.acts.has("look") ? "look" : "idle");
    const walk = this.acts.get("walk"), run = this.acts.get("run");
    if (walk) walk.timeScale = clamp(v / WALK_SPEED, 0.6, 1.8);
    if (run) run.timeScale = clamp(v / RUN_SPEED, 0.75, 2.2);
    this.mixer.update(dt);
  }
}

/** How fast (rad/s, src/world/ease.ts) the figure turns to a new heading and follows the ground's height. */
const TURN = 18, LIFT = 26;

/** One player in the world: their figure, the disc of their ground under it, and the trail of prints behind. */
export class Bearer {
  readonly group = new THREE.Group();
  private readonly body = new THREE.Group();
  private readonly patch: THREE.Mesh;
  private readonly pos: THREE.BufferAttribute;
  private readonly trail: Trail;
  private gaits: Gaits | null = null;
  private gone = false;
  private then = NaN;
  private laid = { x: NaN, y: NaN, z: NaN };
  private last = { x: NaN, z: NaN };
  private worn: number;
  private readonly turn = new Eased();
  private readonly lift = new Eased();
  private fig: THREE.Object3D | null = null;
  private paddler: Paddler | null = null;
  /** The model's parts that change when the Book is put down: its cover, and the glow of its pages. */
  private readonly book: { cover?: THREE.Mesh; glow?: THREE.Mesh; whole?: THREE.BufferGeometry } = {};
  private seat: Seat | null = null;
  /** Knelt in a boat (tools-view.ts), paddling: no steps, no prints, no ground of theirs, and the Book is put down. Null is on their feet. */
  sit(s: Seat | null) {
    if (!s === !this.seat && (!s || this.fig?.position.y)) return;
    this.seat = s;
    this.fig?.position.set(s ? KNELT.z : 0, s ? KNELT.y : 0, 0); // the figure's forward is the body's +x
    const { cover, glow, whole } = this.book;
    if (cover) cover.visible = !s;
    if (glow && whole) glow.geometry = s ? eyesOf(whole) : whole;
  }

  /** `ground(x, z)` is the height to stand and lay the disc on; `colour` is one of the 64 (world/hues.ts), or null for a
   *  figure who isn't a player (Gary). */
  constructor(readonly id: string, parent: THREE.Object3D, private readonly ground: (x: number, z: number) => number, colour: number | null) {
    void bearerModel().then((m) => {
      if (!m || this.gone) return;
      const fig = cloneRig(m.scene);
      fig.rotation.y = FACE;
      this.body.add(fig);
      this.fig = fig; this.paddler = Paddler.of(fig);
      fig.traverse((o) => { if (!(o instanceof THREE.Mesh) || Array.isArray(o.material)) return; if (o.material.name === "cover") this.book.cover = o; if (o.material.name === "glow") { this.book.glow = o; this.book.whole = o.geometry; } });
      this.gaits = new Gaits(fig, m.clips);
    });
    const plane = new THREE.PlaneGeometry(PATCH, PATCH, SEGS, SEGS);
    plane.rotateX(-Math.PI / 2);
    this.worn = colour ?? 0;
    this.trail = new Trail(this.poured, ground);
    this.group.add(this.trail.mesh);
    this.patch = new THREE.Mesh(plane, humMat(this.poured));
    this.patch.renderOrder = 1;
    this.pos = plane.getAttribute("position") as THREE.BufferAttribute;
    this.group.add(this.body, this.patch);
    // Not a player (Gary): the figure alone, none of a player's ground (the patch, or anything else laid with it).
    if (colour === null) for (const o of [...this.group.children]) if (o !== this.body) this.group.remove(o);
    parent.add(this.group);
  }

  set visible(v: boolean) { this.group.visible = v; }
  /** The colour this player wears (world/hues.ts), changed in place when they pick another. */
  get colour() { return this.worn; }
  set colour(i: number) { if (i !== this.worn) { this.worn = i; this.patch.material = humMat(this.poured); this.trail.colour = this.poured; } }
  /** What their pool is poured of: blood while you walk alone, your colour once there are others to tell you from. */
  private get poured() { return this.id === NO_ID ? BLOOD : this.worn; }
  /** Trail stones still showing behind them. */
  get stones() { return this.trail.count; }

  /** What the figure is doing: standing, looking about, walking or running (idle until its model is in). */
  get gait(): Gait { return this.gaits?.gait ?? "idle"; }

  /** Stand at (x, z) facing `yaw` (0 is +x), on `y`. The figure walks or runs by how far it came; the disc is laid on the
   *  ground again every step, and whenever the ground under it changes (the patch round you rebuilt after a trip, a piece
   *  rising), so it never floats over the ground or sinks under it; and a print is left every stride (`now` in ms ages them). */
  update(x: number, y: number, z: number, yaw: number, now = performance.now()) {
    const seat = this.seat;
    if (!seat) this.trail.update(x, z, yaw, now);
    this.patch.visible = !seat;
    TIME.value = now / 1000;
    const moved = Number.isNaN(this.last.x) ? 0 : Math.hypot(x - this.last.x, z - this.last.z);
    this.last = { x, z };
    const dt = Number.isNaN(this.then) ? 0 : Math.min(0.1, (now - this.then) / 1000);
    this.then = now;
    // a jump (travel, a new region) is not a sprint
    this.paddler?.free();
    this.gaits?.update(moved < 2 && !seat ? moved : 0, dt);
    // the figure comes round to a new heading and rides over the ground's facets, quickly enough that a key still feels like one
    if (moved < 2 && dt > 0) { this.turn.to(this.turn.x + wrap(yaw - this.turn.x), TURN, dt); this.lift.to(y, LIFT, dt); }
    else { this.turn.put(yaw); this.lift.put(y); }
    this.body.position.set(x, this.lift.x, z);
    this.body.rotation.set(0, -this.turn.x, 0);
    if (seat) {
      // the boat's own place, turn and roll, so nothing of them comes through its side
      this.body.position.copy(seat.boat.position); this.body.quaternion.copy(seat.boat.quaternion).multiply(ABEAM);
      this.paddler?.pose(seat);
      return;
    }
    if (Math.hypot(x - this.laid.x, z - this.laid.z) < 0.1 && Math.abs(y - this.laid.y) < 0.02) return;
    this.laid = { x, y, z };
    const p = this.pos;
    // the plane's vertex at local (lx, lz) sits on the ground at (x + lx, z + lz)
    this.patch.position.set(x, 0, z);
    for (let i = 0; i < p.count; i++) {
      const lx = ((i % (SEGS + 1)) / SEGS - 0.5) * PATCH, lz = (Math.floor(i / (SEGS + 1)) / SEGS - 0.5) * PATCH;
      p.setY(i, this.ground(x + lx, z + lz) + 0.04);
    }
    p.needsUpdate = true;
    this.patch.geometry.computeBoundingSphere();
  }

  dispose() { this.gone = true; this.group.removeFromParent(); this.patch.geometry.dispose(); this.trail.dispose(); }
}

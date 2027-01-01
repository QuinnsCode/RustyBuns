// The war stage: a space battle drawn the way a film would shoot it. Hard sunlight and almost no fill, hulls that
// shadow themselves, fire that lights what is near it, glow in the lens, grain, and a camera somebody is holding. It
// draws whatever it is handed for a second (`draw`): a staged film's actors (`load`, `play`) or the battle's own ships.
//
// Four passes: the solid things (with their depth), the fire (which fades into a hull by that depth), the glow, and the
// grade (exposure, tone, tint, grain).
import * as THREE from "three";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import type { SceneShot } from "@rustybuns/util/director";
import type { Role, Side } from "../names.ts";
import { craftGeometry } from "../view/craft.ts";
import { CRAFT_SIZE } from "../view/launch-gear.ts";
import { Booms, type Boom } from "./boom.ts";
import { bake, landed, meets, placeOn, TINT } from "./bake.ts";
import { flames } from "./ships/firing.ts";
import type { FilmKind } from "./ships/specs.ts";
import { wearsNew, wornBy } from "./fine.ts";
import { Dangers } from "./hazards.ts";
import { Dust } from "./dust.ts";
import { Fire, NOISE, type Vec } from "./fx.ts";
import { Bats } from "./bat.ts";
import { flightOf, type Flown } from "./flock.ts";
import { craftIn, launched, patrolling } from "./launch.ts";
import { Missiles, type Missile } from "./missiles.ts";
import { HullModel, beamOf, heightOf, lengthOf, sideOf } from "./hull.ts";
import { Breaking, Field, carve } from "./rocks.ts";
import { Shield } from "./shield.ts";
import { Veil } from "./veil.ts";
import { Ranks } from "./ranks.ts";
import { measure, software } from "./ships/lean.ts";
import { Watcher } from "./watcher.ts";
import { along, burnOf, chance, diesAt, inWheelhouse, poseOf, present, powerOf, swung, thrustOf, type Pose, type Sky, type Staging, type Strike, type World3 } from "./staging.ts";

/** A ship as it is this frame. `broke`: the second it came apart, along `cuts`. */
export type ShipNow = Pose & { id: string; kind: FilmKind; power: number; drive: number; broke: number; cuts: readonly number[]; apart: number; /** How hard its thrusters are swinging its nose: yaw, pitch. */ swing?: readonly [number, number]; /** How hard the jets at her bow are slowing her, 0 to 1. */ brake?: number };
export type CraftNow = { side: Side; role: Role; x: number; y: number; z: number; /** The way it is going, and its bank. */ dx: number; dy: number; dz: number; bank: number; /** Which way it points, when that isn't just the way it is going, and its drive, 0 to 1. */ set?: Omit<Flown, "at"> };
export type Air = { sky: Sky; world?: World3 | undefined; grade?: Staging["grade"]; hand: number };
const airOf = (s: Staging): Air => ({ sky: s.sky, world: s.world, grade: s.grade, hand: s.hand ?? 0.4 });

const CRAFT_MOST = 260;

const FULL = /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`;
const GRADE = /* glsl */ `
varying vec2 vUv; uniform sampler2D uMain; uniform float uT, uExpose, uGrain, uBleach, uFlare; uniform vec3 uDark, uLight, uSunAt; uniform vec2 uSize;
vec3 film(vec3 x){ return clamp((x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14), 0., 1.); }
float h(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
void main(){
  vec2 c = vUv - .5; float r2 = dot(c, c);
  vec3 col = vec3(texture2D(uMain, vUv + c * r2 * .010).r, texture2D(uMain, vUv).g, texture2D(uMain, vUv - c * r2 * .010).b);
  /* A flare: the lens fills with it, and what it throws goes straight through the camera and leaves specks and dead lines. */
  if (uFlare > 0.) { vec2 s = (vUv - uSunAt.xy) * vec2(uSize.x / uSize.y, 1.); float r = length(s), a = atan(s.y, s.x), rays = pow(.5 + .5 * sin(a * 7. + sin(a * 3.) * 2.), 6.) * .5 + .5;
    col += vec3(1., .82, .58) * uFlare * (uSunAt.z * (exp(-r * 3.2) * 7. * rays + exp(-r * 1.1) * .8) + .13 + uFlare * uFlare * .5);
    vec2 cell = floor(gl_FragCoord.xy / 3.); float hit = step(1. - .014 * uFlare, h(cell + fract(uT * 3.7) * 811.)); col += vec3(.9, .95, 1.) * hit * 2.6;
    float line = step(1. - .05 * uFlare * uFlare, h(vec2(floor(vUv.y * 190.), floor(uT * 15.)))); col = mix(col, col.gbr * 1.5 + .05, line * .6); }
  col = film(col * uExpose); float l = dot(col, vec3(.2126, .7152, .0722));
  col = mix(col, vec3(l), uBleach); col += uDark * (1. - l) * (1. - l) * .055; col *= mix(vec3(1.), uLight, smoothstep(.2, .9, l));
  col = pow(col, vec3(1. / 2.2)); col = mix(col, col * col * (3. - 2. * col), .35);
  col *= 1. - smoothstep(.12, .62, r2) * .5;
  col += (h(gl_FragCoord.xy + fract(uT * 7.13) * 917.) - .5) * uGrain * (1. - l * .6);
  gl_FragColor = vec4(col, 1.);
}`;
const MIX = /* glsl */ `varying vec2 vUv; uniform sampler2D uSolid, uFire; void main(){ vec4 f = texture2D(uFire, vUv); gl_FragColor = vec4(min(texture2D(uSolid, vUv).rgb * (1. - clamp(f.a, 0., 1.)) + f.rgb, vec3(90.)), 1.); }`;

const SKY = /* glsl */ `
varying vec3 vDir; uniform vec3 uDeep, uDust, uGlow, uSun, uSunTint;
${NOISE}
void main(){ vec3 d = normalize(vDir);
  float band = exp(-pow(dot(d, normalize(vec3(.25, .85, .45))) * 2.6, 2.)), n = fbm(d * 3.1 + 4.), m = fbm(d * 7.3 + n * 2.), lane = smoothstep(.42, .72, fbm(d * 5. + 11.));
  vec3 c = uDeep * (.5 + n * .8) + uDust * band * (.25 + m * 1.5) * (1. - lane * .75) + uGlow * smoothstep(.52, .86, fbm(d * 2.2 + 31.)) * .7;
  float s = max(0., dot(d, uSun)); c += uSunTint * (pow(s, 5.) * .035 + pow(s, 40.) * .16 + pow(s, 420.) * .8);
  gl_FragColor = vec4(c, 1.); }`;

const WORLD = /* glsl */ `
varying vec3 vN, vP; uniform vec3 uSun, uLand, uSea, uAir, uEye; uniform float uSeed, uT, uBurning, uShine;
${NOISE}
void main(){ vec3 n = normalize(vN), v = normalize(uEye - vP); vec3 q = n * 2.4 + uSeed;
  float land = smoothstep(.47, .53, fbm(q) * .7 + fbm(q * 4.) * .3), h = fbm(q * 9.);
  float cloud = smoothstep(.5, .78, fbm(q * vec3(2., 3.4, 2.) + vec3(uT * .002, 0., fbm(q * 3.) * 1.4))), day = dot(n, uSun), lit = smoothstep(-.06, .28, day);
  vec3 ground = mix(uSea * (.7 + h * .4), uLand * (.4 + h * 1.1), land); vec3 half_ = normalize(uSun + v);
  vec3 c = ground * lit * 1.15 + vec3(1., .85, .6) * pow(max(0., dot(n, half_)), 90.) * (1. - land) * (1. - cloud) * lit * 1.4 * uShine;
  c = mix(c, vec3(.95, .97, 1.) * lit * .95, cloud * .85);
  c += vec3(1., .42, .12) * smoothstep(.02, -.12, day) * land * step(.63, fbm(q * 24.)) * (1. - cloud) * .35;
  float fires = smoothstep(.6, .8, fbm(q * 6. + 9.)) * smoothstep(.4, .9, fbm(q * 40. + uT * .03)); c += burn(fires) * uBurning * .5;
  float rim = pow(1. - max(0., dot(n, v)), 3.2); c += uAir * rim * smoothstep(-.25, .5, day) * 1.3 + vec3(1., .4, .15) * rim * exp(-pow(day * 7., 2.)) * .8;
  gl_FragColor = vec4(c, 1.); }`;

/** An ice ring from inside it: bands by how far out, nothing close by, where the ice itself is drawn. */
const RING = /* glsl */ `varying vec3 vP; varying float vR; uniform vec3 uTint, uEye, uHoles[4]; uniform vec2 uEnds; uniform float uCover;
${NOISE}
void main(){ float k = (vR - uEnds.x) / (uEnds.y - uEnds.x), band = fbm(vec3(k * 60., 1., 2.)) * .7 + fbm(vec3(k * 420., 5., 2.)) * .5, near = length(vP - uEye);
  float a = smoothstep(0., .02, k) * smoothstep(1., .97, k) * smoothstep(.3, .75, band) * (smoothstep(900., 5200., near) * .75 + smoothstep(40., 900., near) * .2), dust = .6 + .5 * fbm(vP * .002); a = max(a, uCover * smoothstep(20., 90., near) * (1. - smoothstep(7000., 16000., near)) * (.86 + .14 * fbm(vP * .02)));
  float rag = fbm(vP * .016); for (int i = 0; i < 4; i++) if (uHoles[i].z > 1.) a *= smoothstep(.72, 1.1, length(vP.xz - uHoles[i].xy) / uHoles[i].z + (rag - .5) * .7);
  gl_FragColor = vec4(uTint * (.35 + band * .75) * dust, a); }`;

export class WarStage {
  readonly fire = new Fire();
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(45, 16 / 9, 0.6, 140_000);
  private sun = new THREE.DirectionalLight(0xffffff, 5);
  /** A cold edge from the far side, so a dark hull still has an outline. */
  private edge = new THREE.DirectionalLight(0x7fb0ff, 0.9);
  private fill = new THREE.HemisphereLight(0x8fb4ff, 0x20160e, 0.1);
  private far = new THREE.Group();
  private disc: THREE.Mesh<THREE.CircleGeometry, THREE.MeshBasicMaterial>;
  private sky: THREE.ShaderMaterial;
  private skyScene = new THREE.Scene();
  private cube = new THREE.WebGLCubeRenderTarget(512, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  private pmrem: THREE.PMREMGenerator;
  private env: THREE.WebGLRenderTarget | null = null;
  private skyKey = "";
  private planet: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>;
  private solid: THREE.WebGLRenderTarget;
  private over: THREE.WebGLRenderTarget;
  private mixed: THREE.WebGLRenderTarget;
  private bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.34, 0.7, 1.1);
  private quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  private flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private mixer: THREE.ShaderMaterial;
  private grade: THREE.ShaderMaterial;
  private hulls = new Map<string, HullModel>();
  /** The film on stage wears the film ships (fine.ts). */
  private fine = false;
  private crafts = new Map<string, THREE.InstancedMesh | Bats>();
  private missiles: readonly Missile[] = [];
  private rounds: Missiles | null = null;
  private pods: THREE.Group[] = [];
  private field: Field | null = null;
  private breaking: Breaking[] = [];
  private dust: Dust | null = null;
  private ranks: Ranks[] = [];
  private dots: THREE.Points<THREE.BufferGeometry, THREE.PointsMaterial>;
  private ring: THREE.Mesh<THREE.RingGeometry, THREE.ShaderMaterial> | null = null;
  private watcher: Watcher | null = null;
  private shields = new Map<string, Shield>();
  private veils = new Map<string, Veil>();
  /** The scene without whoever is veiled: what is seen where she is. */
  private bare: THREE.WebGLRenderTarget | null = null;
  private back = new THREE.Matrix4();
  /** This frame's beams, laid with its other lines of light. */
  private beams: { at: Vec; back: Vec; k: number; wide: number }[] = [];
  /** How fast the camera is crossing the battle, and which way. */
  private rush: Vec = [0, 0, 0];
  private shafts: { at: Vec; back: Vec; wide: number; tint: string; glow: number }[] = [];
  private dangers: Dangers | null = null;
  private booms: readonly Boom[] = [];
  private waves: Booms | null = null;
  private struck: ReadonlyMap<string, readonly Strike[]> = new Map();
  private staged: { id: string; s: Staging } | null = null;
  private dummy = new THREE.Object3D();
  private frame = new THREE.Matrix4();
  private fore = new THREE.Vector3();
  private canopy = new THREE.Vector3();
  private right = new THREE.Vector3();
  private size = new THREE.Vector2();
  private turn = new THREE.Quaternion();

  constructor(private renderer: THREE.WebGLRenderer) {
    const hdr = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
    this.solid = new THREE.WebGLRenderTarget(4, 4, { ...hdr, samples: 4, depthTexture: new THREE.DepthTexture(4, 4, THREE.FloatType) });
    this.over = new THREE.WebGLRenderTarget(4, 4, { ...hdr, depthBuffer: false });
    this.mixed = new THREE.WebGLRenderTarget(4, 4, { ...hdr, depthBuffer: false });
    this.pmrem = new THREE.PMREMGenerator(renderer);
    this.sun.castShadow = true; this.sun.shadow.mapSize.set(2048, 2048); this.sun.shadow.normalBias = 0.6; this.sun.shadow.bias = -0.0004;
    this.scene.add(this.sun, this.sun.target, this.edge, this.fill, this.far, this.fire.solid);
    this.sky = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { uDeep: { value: new THREE.Color() }, uDust: { value: new THREE.Color() }, uGlow: { value: new THREE.Color() }, uSun: { value: new THREE.Vector3() }, uSunTint: { value: new THREE.Color() } }, vertexShader: "varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }", fragmentShader: SKY });
    this.skyScene.add(new THREE.Mesh(new THREE.SphereGeometry(100, 48, 32), this.sky));
    // Stars ride with the camera, past everything.
    const n = 5200, at = new Float32Array(n * 3), tint = new Float32Array(n * 3), c = new THREE.Color(), rnd = (i: number, k: number) => { const v = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return v - Math.floor(v); };
    for (let i = 0; i < n; i++) {
      const u = rnd(i, 1) * 2 - 1, a = rnd(i, 2) * Math.PI * 2, r = Math.sqrt(1 - u * u), k = 0.12 + rnd(i, 3) ** 9 * 3.4;
      at.set([r * Math.cos(a) * 40_000, u * 40_000, r * Math.sin(a) * 40_000], i * 3);
      c.setHSL(rnd(i, 4) < 0.7 ? 0.6 : 0.08, 0.5 * rnd(i, 5), 0.8).multiplyScalar(k).toArray(tint, i * 3);
    }
    const stars = new THREE.BufferGeometry();
    stars.setAttribute("position", new THREE.BufferAttribute(at, 3)); stars.setAttribute("color", new THREE.BufferAttribute(tint, 3));
    const dots = this.dots = new THREE.Points(stars, new THREE.PointsMaterial({ size: 1.7, sizeAttenuation: false, vertexColors: true, depthWrite: false }));
    dots.frustumCulled = false; dots.renderOrder = -2;
    this.disc = new THREE.Mesh(new THREE.CircleGeometry(1, 48), new THREE.MeshBasicMaterial({ depthWrite: false }));
    this.disc.renderOrder = -1;
    this.far.add(dots, this.disc);
    this.planet = new THREE.Mesh(new THREE.SphereGeometry(1, 96, 64), new THREE.ShaderMaterial({ uniforms: { uSun: { value: new THREE.Vector3() }, uLand: { value: new THREE.Color() }, uSea: { value: new THREE.Color() }, uAir: { value: new THREE.Color() }, uEye: { value: new THREE.Vector3() }, uSeed: { value: 0 }, uT: { value: 0 }, uBurning: { value: 0 }, uShine: { value: 1 } }, vertexShader: "varying vec3 vN, vP; void main(){ vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }", fragmentShader: WORLD }));
    this.planet.visible = false; this.scene.add(this.planet);
    this.mixer = new THREE.ShaderMaterial({ uniforms: { uSolid: { value: this.solid.texture }, uFire: { value: this.over.texture } }, vertexShader: FULL, fragmentShader: MIX, depthTest: false, depthWrite: false });
    this.grade = new THREE.ShaderMaterial({ uniforms: { uMain: { value: this.mixed.texture }, uT: { value: 0 }, uExpose: { value: 1 }, uGrain: { value: 0.05 }, uBleach: { value: 0 }, uDark: { value: new THREE.Color() }, uLight: { value: new THREE.Color(1, 1, 1) }, uSize: { value: this.size }, uFlare: { value: 0 }, uSunAt: { value: new THREE.Vector3() } }, vertexShader: FULL, fragmentShader: GRADE, depthTest: false, depthWrite: false });
    this.quad.frustumCulled = false;
  }

  /** A ship's model, built the first time it is asked for. */
  hull(id: string, kind: FilmKind): HullModel {
    let h = this.hulls.get(id);
    if (h && (h.kind !== kind || h.fine !== this.fine)) { this.scene.remove(h.root); h = undefined; }
    if (!h) { h = new HullModel(kind, this.fine); h.root.visible = false; this.hulls.set(id, h); this.scene.add(h.root); }
    return h;
  }
  /** Half a ship's length, height and beam, in battle units. */
  half(kind: FilmKind): Vec { return [lengthOf(kind) / 2, heightOf(kind, this.fine) / 2, beamOf(kind, this.fine) / 2]; }

  /** Every ship gone, and every spark: before another film or another battle. */
  clear() {
    for (const h of this.hulls.values()) { this.scene.remove(h.root); h.free(); }
    this.hulls.clear(); this.scene.remove(...this.pods);
    if (this.field) { this.scene.remove(this.field.group); this.field.dispose(); this.field = null; }
    if (this.dust) { this.scene.remove(this.dust.group); this.dust.dispose(); this.dust = null; }
    for (const b of this.breaking) { this.scene.remove(b.group); b.dispose(); }
    this.breaking = [];
    for (const r of this.ranks) { this.scene.remove(r.group); r.dispose(); }
    this.ranks = [];
    for (const w of this.shields.values()) { this.fire.scene.remove(w.mesh); w.mesh.material.dispose(); }
    this.shields.clear();
    for (const v of this.veils.values()) { this.fire.scene.remove(v.root); v.dispose(); }
    this.veils.clear();
    if (this.dangers) { this.scene.remove(this.dangers.solid); this.dangers.dispose(); this.dangers = null; }
    this.missiles = []; this.booms = [];
    if (this.watcher) this.watcher.root.visible = false; this.fire.clear(); this.staged = null;
  }

  /** Draws one small hidden frame of everything, so the first real one finds its shaders built. */
  async warm() {
    if (this.staged) return;
    const at = [0, 0, 0] as const;
    await this.load("warm", {
      sky: { deep: "#030509", dust: "#1b2738", glow: "#0d1a2a", sun: [0.4, 0.45, 0.6], sunTint: "#fff0dc" },
      actors: [{ id: "a", kind: "destroyer", at: [...at], breaks: { at: 1, cuts: [0] } }, { id: "b", kind: "cruiser", at: [0, 0, 300] }],
      volleys: [{ from: { on: "a" }, to: { on: "b" }, gun: "bolt", side: "navy", start: 0, end: 2, every: 0.3 }],
    });
    // Two ends of the battle may have started a film while the hulls loaded: that one has the stage.
    if (this.state().film === "warm") this.play(1.5, { from: { x: 0, y: 60, z: -260 }, at: { x: 0, y: 0, z: 0 }, mix: 1 }, 64, 36);
  }

  /** Stages a film: its hulls in, its fire laid down. */
  async load(id: string, film: Staging) {
    let s = film;
    if (this.staged?.id === id) return;
    this.clear(); this.fine = wearsNew(id); if (this.fine) measure(this.renderer.domElement);
    this.ranks = (s.ranks ?? []).map((r) => new Ranks(r, this.fine));
    for (const r of this.ranks) this.scene.add(r.group);
    await Promise.all([...s.actors.map((a) => this.hull(a.id, wornBy(a)).load()), ...this.ranks.map((r) => r.load()), s.rocks?.length ? carve() : null]);
    for (const a of s.actors) this.hulls.get(a.id)?.cut(a.breaks?.cuts ?? []);
    s = landed(s, this.hulls);
    const kinds = new Map(s.actors.map((a) => [a.id, wornBy(a)]));
    ({ struck: this.struck, missiles: this.missiles, booms: this.booms } = bake(this.fire, s, this.hulls, (who) => this.half(kinds.get(who) ?? "destroyer"), this.fine));
    this.strew(s);
    if (s.dust) { this.dust = new Dust(s.dust, s.world?.at ?? [0, 0, 0]); this.scene.add(this.dust.group); }
    if (s.hazards) { this.dangers = new Dangers(s.hazards, this.fire, this.cube.texture); this.scene.add(this.dangers.solid); this.dangers.lay(); }
    this.staged = { id, s };
    const waiting = () => this.staged?.s === s;
    if (s.bridge?.length) { await Watcher.ready(s.bridge, waiting); if (!waiting()) return; }
    await this.kindle(s);
  }
  /** A surface's shader is built for so many lights at once, and building one stops the film. So every number of searchlights
   *  this film has lit together is tried now, before it starts, and the fire's shaders with them. */
  private async kindle(s: Staging) {
    const lamps = s.actors.map((a) => ({ all: this.hulls.get(a.id)?.lamps?.lights ?? [], on: [...(a.seeks ?? []), ...(s.lights ?? []).filter((l) => l.on === a.id).map((l) => ({ from: l.path[0]![0], to: l.path.at(-1)![0] }))], broke: a.breaks?.at ?? Infinity })).filter((l) => l.all.length);
    const count = (t: number) => lamps.reduce((n, l) => n + (t < l.broke && l.on.some((o) => t > o.from && t < o.to) ? l.all.length : 0), 0), turns = lamps.flatMap((l) => [l.broke, ...l.on.flatMap((o) => [o.from, o.to])]).filter(Number.isFinite);
    const lights = lamps.flatMap((l) => l.all), seen = [...this.hulls.values()].map((h) => [h.root, h.root.visible] as const), was = this.renderer.getRenderTarget();
    for (const [root] of seen) root.visible = true;
    // Built under the film's own sky and shadows: a shader without them is another shader, and the first frame would build it all again.
    this.dress(airOf(s), 0); for (const a of s.actors) if (a.shield) this.shieldOf(a, s);
    const r = this.renderer, lit = { tone: r.toneMapping, shadow: r.shadowMap.enabled, type: r.shadowMap.type };
    r.toneMapping = THREE.NoToneMapping; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setRenderTarget(this.solid);
    const built = [...new Set([0, ...turns.map((t) => count(t + 0.01))])].map((n) => { lights.forEach((l, i) => { l.visible = i < n; }); return this.renderer.compileAsync(this.scene, this.camera); });
    this.renderer.setRenderTarget(this.over); built.push(this.renderer.compileAsync(this.fire.scene, this.camera));
    this.renderer.setRenderTarget(was); r.toneMapping = lit.tone; r.shadowMap.enabled = lit.shadow; r.shadowMap.type = lit.type;
    for (const l of lights) l.visible = false;
    for (const [root, on] of seen) root.visible = on;
    await Promise.all(built);
  }

  private shieldOf(a: Staging["actors"][number], s = this.staged?.s): Shield {
    let w = this.shields.get(a.id);
    if (!w) { w = new Shield(this.fire.shared, this.half(wornBy(a)), s?.softShields); this.shields.set(a.id, w); this.fire.scene.add(w.mesh); }
    return w;
  }

  /** The staged film at its world's second `t`. */
  play(t: number, shot: SceneShot | null, w: number, h: number, /** Where the camera was a moment ago, and how long ago that is. */ was: { shot: SceneShot; ago: number } | null = null) {
    const s = this.staged?.s;
    if (!s) return;
    this.rush = shot && was ? [(shot.from.x - was.shot.from.x) / was.ago, (shot.from.y - was.shot.from.y) / was.ago, (shot.from.z - was.shot.from.z) / was.ago] : [0, 0, 0];
    const ships = s.actors.flatMap((a): ShipNow[] => (present(a, t) ? [{ id: a.id, kind: wornBy(a), ...poseOf(a, t), power: powerOf(a, t).lights, ...(s.vacuum && a.path ? (({ burn, brake }) => ({ drive: burn, brake }))(thrustOf(a, t)) : { drive: burnOf(a, t) }), swing: swung(a, t), broke: a.breaks?.at ?? Infinity, cuts: a.breaks?.cuts ?? [], apart: a.breaks?.apart ?? 1 }] : []));
    const crafts = (s.flights ?? []).flatMap((f) => Array.from({ length: f.count }, (_, i): CraftNow | null => {
      if (t >= diesAt(f, i) || t < (f.path[0]?.[0] ?? 0)) return null;
      const c = flightOf(f, i, t);
      return { side: f.side, role: f.role, x: c.at[0], y: c.at[1], z: c.at[2], dx: 0, dy: 0, dz: 0, bank: 0, set: c };
    }).filter((c) => c !== null));
    const put = (side: Side, role: Role, f: Flown) => crafts.push({ side, role, x: f.at[0], y: f.at[1], z: f.at[2], dx: 0, dy: 0, dz: 0, bank: 0, set: f });
    const ship = (id: string) => s.actors.find((a) => a.id === id && present(a, t) && t < (a.breaks?.at ?? Infinity));
    for (const p of s.patrols ?? []) { const a = ship(p.from); if (a) for (let i = 0; i < p.count; i++) put(sideOf(a.kind), p.role, patrolling(p, a, i, t)); }
    for (const l of s.launches ?? []) { const a = ship(l.from); if (a) for (let i = 0, n = craftIn(l, a.kind); i < n; i++) { const f = launched(l, a, i, t); if (f) put(sideOf(a.kind), l.role, f); } }
    s.pods?.forEach((p, i) => { const g = (this.pods[i] ??= this.can()); g.visible = t >= p.from && t < (p.gone ?? Infinity); g.position.set(p.at[0] + p.vel[0] * t, p.at[1] + p.vel[1] * t, p.at[2] + p.vel[2] * t); g.rotation.set(Math.sin(t * 0.16) * 0.3, -0.5 + t * 0.012, 0.35); this.scene.add(g); });
    for (const b of this.breaking) b.at(t);
    for (const v of s.volleys ?? []) {
      const a = "on" in v.to ? s.actors.find((x) => "on" in v.to && x.id === v.to.on) : undefined, g = "on" in v.from ? s.actors.find((x) => "on" in v.from && x.id === v.from.on) : undefined;
      if (v.gun !== "phase" || t < v.start || t > v.end + 0.35 || !a || !g || !("on" in v.to) || !("on" in v.from)) continue;
      const w = v.to.where ?? [0, 0, 0], o = v.from.where ?? [0, 0, 0], k = Math.min(1, (t - v.start) / 0.3) * Math.min(1, (v.end + 0.35 - t) / 0.35) * (0.96 + 0.04 * Math.sin(t * 11)), h = this.half(wornBy(a)), hg = this.half(wornBy(g)), size = (x: Vec) => ({ len: 0, unit: 1, half: x });
      const gun = this.hulls.get(g.id), seat = gun?.mounts?.seat(v, o, () => new THREE.Vector3(1, 0, 0)), own = seat && [0, 1, 2].map((n): Vec => { const p = gun!.mounts!.mouth(seat, t, n); return [(p.x * gun!.unit) / hg[0], (p.y * gun!.unit) / hg[1], (p.z * gun!.unit) / hg[2]]; });
      const mid = placeOn(g, size(hg), own?.[1] ?? o, t), on = (t < (a.shield?.until ?? -Infinity) ? meets(a, h, mid, w, t)?.at : undefined) ?? placeOn(a, size(h), w, t);
      // Each lens throws a short line to one point just ahead of the gun, and from there it is one beam, the same from wherever it is seen.
      const run: Vec = [on[0] - mid[0], on[1] - mid[1], on[2] - mid[2]], far = Math.hypot(...run) || 1, ahead = Math.min(far * 0.3, 60 * (gun?.unit ?? 0.12) * (seat?.size ?? 1)), meet: Vec = [mid[0] + (run[0] / far) * ahead, mid[1] + (run[1] / far) * ahead, mid[2] + (run[2] / far) * ahead];
      for (const spot of own ?? [o]) { const from = placeOn(g, size(hg), spot, t); this.beams.push({ at: meet, back: [from[0] - meet[0], from[1] - meet[1], from[2] - meet[2]], k, wide: 0.45 }); }
      // A trail fades toward its back, so a beam is two of them, one from each end: as bright at the gun as on the mark.
      const back: Vec = [meet[0] - on[0], meet[1] - on[1], meet[2] - on[2]];
      this.beams.push({ at: on, back, k, wide: v.size ?? 1 }, { at: meet, back: [-back[0], -back[1], -back[2]], k, wide: v.size ?? 1 });
    }
    for (const l of s.lights ?? []) {
      const a = s.actors.find((x) => x.id === l.on), first = l.path[0]![0], last = l.path.at(-1)![0], k = Math.min(1, (t - first) / 1.2, (last - t) / 1.2);
      // A ship with a lamp of her own turns that (`search`).
      if (!a || k <= 0 || this.hulls.get(l.on)?.lamps) continue;
      const p = poseOf(a, t), m = along(l.path, t), back: Vec = [p.x - m[0], p.y - m[1], p.z - m[2]];
      // A shaft that thins toward the lamp, and the lamp itself.
      for (const [share, wide, glow] of [[1, 1, 0.05], [1, 0.5, 0.07], [1, 0.16, 0.12]] as const) this.shafts.push({ at: m, back: [back[0] * share, back[1] * share, back[2] * share], wide: l.wide * wide, tint: l.tint, glow: glow * k });
      this.shafts.push({ at: [p.x, p.y, p.z], back: [0.01, 0, 0], wide: 26, tint: l.tint, glow: 3 * k });
    }
    this.draw(t, shot, airOf(s), ships, crafts, w, h);
  }

  draw(t: number, shot: SceneShot | null, air: Air, ships: readonly ShipNow[], crafts: readonly CraftNow[], w: number, h: number) {
    this.fit(w, h);
    this.dress(air, t);
    this.fire.frame();
    for (const b of this.beams) { this.fire.trail(b.at, b.back, 3.6 * b.wide, 0x3f7cff, 1.1 * b.k); this.fire.trail(b.at, b.back, 1.1 * b.wide, 0xa8d0ff, 8 * b.k); }
    this.beams = [];
    for (const l of this.shafts) this.fire.trail(l.at, l.back, l.wide, l.tint, l.glow);
    this.shafts = [];
    for (const r of this.ranks) r.at(t, this.fire);
    const there = new Set(ships.map((s) => s.id));
    for (const [id, model] of this.hulls) model.root.visible = there.has(id);
    for (const s of ships) {
      const m = this.hull(s.id, s.kind);
      m.root.visible = true;
      m.root.position.set(s.x, s.y, s.z); m.root.rotation.set(s.roll, s.yaw, s.pitch, "YZX");
      m.root.updateMatrixWorld(true);
      m.at(t, s.power, s.broke, s.apart, s.drive);
      if (m.lamps) this.search(m, s, t);
      m.mounts?.at(t, this.fire, (p) => p.multiplyScalar(m.unit).applyQuaternion(this.turn.copy(m.root.quaternion)).add(m.root.position), m.unit, t < s.broke);
      if (s.drive > 0.04 && t < s.broke) this.plumes(m, s, t);
    }
    for (const a of this.staged?.s.actors ?? []) {
      const h = this.hulls.get(a.id);
      if (!a.shield || !h) continue;
      this.shieldOf(a).at(h.root, this.struck.get(a.id) ?? [], t, Math.min(1, Math.max(0, 1 - (a.shield.until - t) / (a.shield.failing ?? 5))), t - a.shield.until, a.shield.tuned?.findLast((k) => k.at <= t));
    }
    for (const a of this.staged?.s.actors ?? []) {
      const h = this.hulls.get(a.id);
      if (!a.veil || !h) continue;
      this.bare ??= new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
      let v = this.veils.get(a.id);
      if (!v) { v = new Veil(this.fire.shared, h.root, this.half(wornBy(a)), this.bare.texture); this.veils.set(a.id, v); this.fire.scene.add(v.root); }
      v.at(h.root, this.camera.position, t - a.veil.from, a.veil.over, a.veil.show);
    }
    this.fly(crafts); this.dangers?.lines(t);
    if (this.missiles.length && !this.rounds) { this.rounds = new Missiles(); this.scene.add(this.rounds.mesh); }
    this.rounds?.at(this.staged ? this.missiles : [], t, this.fire);
    if (this.booms.length && !this.waves) { this.waves = new Booms(this.fire.shared); this.fire.scene.add(this.waves.mesh); }
    this.waves?.at(this.staged ? this.booms : [], t);
    this.aim(shot, air.hand, t, w / Math.max(1, h));
    this.streak();
    // In the wheelhouse only while the lens is: over her own keel line. A cut outside in the middle of a speech has no glass round it.
    const helm = this.staged?.s.actors.find((a) => a.id === "flagship"), eye = this.camera.position, inside = helm && inWheelhouse(poseOf(helm, t), eye);
    const on = inside ? this.staged?.s.bridge?.find((b) => t >= b.from && t < b.to) : undefined;
    this.fire.shared.uRoom.value = on ? 9 : 0;
    if (on && !this.watcher) { this.watcher = new Watcher(); this.scene.add(this.watcher.root); }
    this.watcher?.at(this.camera, on, t);
    this.field?.look(this.camera, t); this.dust?.at(t, this.camera, this.fire.shared.uSun.value, this.size.y / 2);
    this.dangers?.at(t, this.camera.position, this.camera.quaternion);
    const flare = this.dangers?.flare(t) ?? 0, at = this.canopy.copy(this.fire.shared.uSun.value).multiplyScalar(1000).add(this.camera.position).project(this.camera);
    this.grade.uniforms["uFlare"]!.value = flare; this.grade.uniforms["uSunAt"]!.value.set(at.x / 2 + 0.5, at.y / 2 + 0.5, at.z < 1 ? 1 : 0);
    this.sun.intensity = 5 * (1 + flare * 2.4);
    this.shadeRound(shot, ships);
    this.render();
  }

  /** Her searchlights this frame: on what the film has her look for, or along the way her light is told to go. Told to look
   *  for the next thing before she is done with this one, she stays on this one to the last, then swings over still lit. */
  private search(m: HullModel, s: ShipNow, t: number) {
    const film = this.staged?.s, [look, next] = film?.actors.find((a) => a.id === s.id)?.seeks?.filter((l) => t >= l.from && t <= l.to) ?? [], sweep = film?.lights?.find((l) => l.on === s.id && t >= l.path[0]![0] && t <= l.path.at(-1)![0]);
    let at: Vec | null = null, k = 0;
    if (look) {
      type Look = typeof look;
      const mark = ({ at }: Look): Vec | null => { const on = "on" in at ? film?.actors.find((a) => a.id === at.on) : undefined; return "on" in at ? on ? placeOn(on, { len: 0, unit: 1, half: this.half(wornBy(on)) }, at.where ?? [0, 0, 0], t) : null : at; };
      const lit = (l: Look) => Math.min(1, (t - l.from) / 0.5, (l.to - t) / 0.3) * (l.bright ?? 1), over = next ? 1 - Math.min(1, (look.to - t) / 0.3) : 0, a = mark(look), b = next && over ? mark(next) : null;
      at = a && b ? [a[0] + (b[0] - a[0]) * over, a[1] + (b[1] - a[1]) * over, a[2] + (b[2] - a[2]) * over] : a;
      k = next ? Math.max(lit(look), lit(next)) : lit(look);
    } else if (sweep) { at = along(sweep.path, t); k = Math.min(1, (t - sweep.path[0]![0]) / 1.2, (sweep.path.at(-1)![0] - t) / 1.2); }
    const p = at && this.canopy.set(...at).applyMatrix4(this.back.copy(m.root.matrixWorld).invert());
    m.lamps!.at(t < s.broke ? k * s.power : 0, p ? [[p.x, p.y, p.z]] : [], sweep && !look && p ? 1.9 * p.length() : look?.reach);
  }

  /** The gas behind each drive: a hard bright root in the nozzle and a bell that thins to nothing, as long as it is pushing.
   *  Coasting, only the nozzle glows. And the thrusters that swing the nose: the bow's on one side, the stern's on the other. */
  private plumes(m: HullModel, s: ShipNow, t: number) {
    const c = TINT[m.side].plume, nose = new THREE.Vector3(1, 0, 0).applyQuaternion(m.root.quaternion), p = new THREE.Vector3();
    m.nozzles.forEach((n, i) => {
      p.set(n.x, n.y, n.z).applyMatrix4(m.root.matrixWorld);
      const r = n.r * m.unit, k = s.drive * (0.97 + 0.03 * Math.sin(t * 9 + i * 2.1)), at: Vec = [p.x + nose.x * r * 0.6, p.y + nose.y * r * 0.6, p.z + nose.z * r * 0.6];
      const own = flames(n, r, k, t + i * 1.7);
      if (own) { for (const o of own) this.fire.jet(at, [-nose.x, -nose.y, -nose.z], o.long, o.root, o.tint, o.glow, o.open); return; }
      this.fire.jet(at, [-nose.x, -nose.y, -nose.z], r * (3 + 26 * k), r, c, 3.4 * k, 3 + 2.4 * k);
      this.fire.trail(at, [-nose.x * r * 0.4, -nose.y * r * 0.4, -nose.z * r * 0.4], r * 0.95, c, 0.5 + 2.2 * k);
    });
    const [yaw, pitch] = s.swing ?? [0, 0], e = m.root.matrixWorld, way = new THREE.Vector3(), h = this.half(s.kind);
    // Losing way: a pair of jets each side of her bow, forward and a little out, so they don't wash back over her.
    if (s.brake) for (const side of [1, -1]) for (const slip of [0, 0.06]) {
      const k = s.brake * (0.9 + 0.1 * Math.sin(t * 7 + side + slip * 40));
      way.set(0.94, 0, side * 0.34).applyQuaternion(m.root.quaternion); p.set(((0.66 - slip) * h[0]) / m.unit, 0, (side * h[2] * 0.34) / m.unit).applyMatrix4(e);
      this.fire.jet([p.x, p.y, p.z], [way.x, way.y, way.z], h[0] * 0.34 * k, h[0] * 0.011, 0xdfeaff, 2.4 * k, 6);
    }
    for (const [hard, across] of [[yaw, 2], [pitch, 1]] as const) {
      const k = Math.min(1, Math.abs(hard) / 0.012);
      if (k < 0.12) continue;
      for (const end of [1, -1]) {
        // Bow to port means the bow's starboard side fires; its stern's port side answers.
        const side = Math.sign(hard) * end * (across === 2 ? 1 : -1), pulse = 0.85 + 0.15 * Math.sin(t * 8 + end);
        way.set(0, across === 1 ? side : 0, across === 2 ? side : 0).applyQuaternion(m.root.quaternion);
        for (const slip of [0, 0.07]) { p.set(((end * (end > 0 ? 0.62 : 0.8) - slip) * h[0]) / m.unit, across === 1 ? (side * h[1] * 0.5) / m.unit : 0, across === 2 ? (side * h[2] * (end > 0 ? 0.34 : 0.8)) / m.unit : 0).applyMatrix4(e); this.fire.jet([p.x, p.y, p.z], [way.x, way.y, way.z], h[0] * 0.3 * k * pulse, h[0] * 0.009, 0xdfeaff, 2.6 * k * pulse, 7); }
      }
    }
  }

  /** The asteroids, a few shapes many times over. */
  private strew({ rocks = [], ice, adrift, vacuum }: Staging) {
    if (!rocks.length) return;
    this.field = new Field(rocks.filter((r) => r.gone === undefined), ice, adrift); this.scene.add(this.field.group);
    for (const rock of rocks) if (rock.gone !== undefined) { const b = new Breaking(rock, ice, Boolean(adrift), vacuum); this.breaking.push(b); this.scene.add(b.group); }
  }
  /** A lifepod: a stubby can with a heat shield, two rings and one lit port. */
  private can() {
    const g = new THREE.Group(), skin = new THREE.MeshStandardMaterial({ color: 0x9aa4ad, roughness: 0.55, metalness: 0.5 }), dark = new THREE.MeshStandardMaterial({ color: 0x24282d, roughness: 0.8 }), red = new THREE.MeshStandardMaterial({ color: 0xa8481c, roughness: 0.6 });
    const put = (geo: THREE.BufferGeometry, m: THREE.Material, x: number) => { const o = new THREE.Mesh(geo.rotateZ(Math.PI / 2), m); o.position.x = x; o.castShadow = o.receiveShadow = true; g.add(o); return o; };
    put(new THREE.CylinderGeometry(1, 1.25, 2.4, 20), skin, 0); put(new THREE.CylinderGeometry(1.3, 1.05, 0.4, 20), dark, -1.4); put(new THREE.CylinderGeometry(0.62, 1, 0.7, 20), skin, 1.55); put(new THREE.CylinderGeometry(0.4, 0.4, 0.3, 12), dark, 2);
    for (const x of [-0.7, 0.75]) put(new THREE.CylinderGeometry(1.24, 1.26, 0.16, 20), x < 0 ? red : dark, x);
    for (const a of [0.3, 1.9, 3.5, 5.1]) { const o = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.12, 0.34), dark); o.position.set(-0.1, Math.cos(a) * 1.16, Math.sin(a) * 1.16); o.rotation.x = a; g.add(o); }
    const port = new THREE.Mesh(new THREE.CircleGeometry(0.34, 18), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffc47a).multiplyScalar(3) })); port.position.set(0.25, 0.25, 1.17); g.add(port);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.07, 8, 20), dark); ring.position.copy(port.position); g.add(ring);
    return g;
  }

  private fly(crafts: readonly CraftNow[]) {
    const count = new Map<string, number>(), d = this.dummy;
    for (const c of crafts) {
      const key = `${c.side}-${c.role}`;
      let m = this.crafts.get(key);
      if (!m && c.side === "navy") { m = new Bats(c.role, CRAFT_MOST); this.crafts.set(key, m); this.scene.add(m.mesh); }
      if (!m) {
        m = new THREE.InstancedMesh(craftGeometry(c.role, c.side), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.45, flatShading: true }), CRAFT_MOST);
        m.frustumCulled = false; m.castShadow = true; this.crafts.set(key, m); this.scene.add(m);
      }
      const n = count.get(key) ?? 0, v = c.set?.speed ?? (Math.hypot(c.dx, c.dy, c.dz) || 1), burn = c.set?.burn ?? 1;
      if (n >= CRAFT_MOST) continue;
      const [nx, ny, nz] = c.set?.nose ?? [c.dx / v, c.dy / v, c.dz / v];
      d.position.set(c.x, c.y, c.z); d.scale.setScalar(m instanceof Bats ? 1 : CRAFT_SIZE);
      if (c.set) d.quaternion.setFromRotationMatrix(this.frame.makeBasis(this.fore.set(nx, ny, nz), this.canopy.set(...c.set.up), this.right.crossVectors(this.fore, this.canopy)));
      else d.rotation.set(c.bank, -Math.atan2(c.dz, c.dx), Math.asin(ny), "YZX");
      d.updateMatrix(); if (m instanceof Bats) m.put(n, d.matrix, c.set?.open ?? 1); else m.setMatrixAt(n, d.matrix); count.set(key, n + 1);
      // Thrusters, away from the push: at the nose and the tail together it slides, and the puffs say so.
      const push = c.set?.push, hard = push ? Math.hypot(...push) : 0;
      if (push && hard > 0.22) for (const at of [2.4, -2.6]) this.fire.jet([c.x + nx * at, c.y + ny * at, c.z + nz * at], [-push[0] / hard, -push[1] / hard, -push[2] / hard], 3.2 * hard + 1, 0.12, 0xdfeaff, 1.6 * hard, 5);
      if (burn < 0.02) continue;
      const back = m instanceof Bats ? 3.9 : 2.6, tail: Vec = [c.x - nx * back, c.y - ny * back, c.z - nz * back];
      this.fire.jet(tail, [-nx, -ny, -nz], (7 + v * 0.05) * burn, 0.5, TINT[c.side].plume, 4.5 * burn, 4);
      this.fire.trail(tail, [-nx * 0.5, -ny * 0.5, -nz * 0.5], 0.5, TINT[c.side].plume, 7 * Math.min(1, burn));
    }
    for (const [key, m] of this.crafts) { const n = count.get(key) ?? 0; if (m instanceof Bats) m.send(n); else { m.count = n; m.instanceMatrix.needsUpdate = true; } }
  }

  private aim(shot: SceneShot | null, hand: number, t: number, aspect: number) {
    const c = this.camera, sway = (k: number) => Math.sin(t * 0.5 * k + k * 5) * 0.7 + Math.sin(t * 1.1 * k + k * 11) * 0.25;
    if (shot) {
      c.position.set(shot.from.x, shot.from.y, shot.from.z);
      c.up.set(0, 1, 0); c.lookAt(shot.at.x, shot.at.y, shot.at.z);
      if (shot.roll) c.rotateZ(shot.roll);
      // A tall screen keeps what a 16:9 one sees across.
      const lens = shot.fov ?? 45;
      c.fov = aspect < 1.3 ? (Math.atan(Math.tan((lens * Math.PI) / 360) * (1.3 / aspect)) * 360) / Math.PI : lens;
    }
    const shook = this.fire.at(t, c.position), shake = this.calm?.matches || this.staged?.s.still ? 0 : shook, k = this.calm?.matches ? 0 : (hand * 0.0065 * c.fov) / 45;
    c.rotateX(sway(1.1) * k + Math.sin(t * 19) * shake * 0.005); c.rotateY(sway(0.83) * k + Math.sin(t * 16 + 1) * shake * 0.006); c.rotateZ(sway(0.6) * k * 0.7 + Math.sin(t * 13) * shake * 0.003);
    c.aspect = aspect; c.updateProjectionMatrix(); c.updateMatrixWorld();
    this.far.position.copy(c.position);
    this.disc.quaternion.copy(c.quaternion);
    this.planet.material.uniforms["uEye"]!.value.copy(c.position);
    const s = this.fire.shared; s.uNear.value = c.near; s.uFar.value = c.far;
  }
  /** Crossing the battle at speed, the dust between goes by in lines. */
  private streak() {
    const v = this.rush, fast = Math.hypot(...v), k = Math.min(1, (fast - 900) / 2600), e = this.camera.position;
    if (k <= 0 || this.calm?.matches) return;
    const n: Vec = [v[0] / fast, v[1] / fast, v[2] / fast], side = new THREE.Vector3(n[2], 0, -n[0]).normalize(), up = new THREE.Vector3(...n).cross(side), long = Math.min(900, fast * 0.03), box = 2400;
    for (let i = 0; i < 260; i++) {
      const a = chance(i, 61) * 6.283, r = 40 + chance(i, 62) ** 0.7 * 620, on = e.x * n[0] + e.y * n[1] + e.z * n[2], d = ((((chance(i, 63) * box - on) % box) + box) % box) + 60, c = Math.cos(a) * r, s = Math.sin(a) * r;
      this.fire.trail([e.x + n[0] * d + side.x * c + up.x * s, e.y + n[1] * d + side.y * c + up.y * s, e.z + n[2] * d + side.z * c + up.z * s], [n[0] * long, n[1] * long, n[2] * long], 0.5 + r * 0.004, 0xa8c4e8, 0.55 * k * Math.min(1, (box - d) / 700));
    }
  }
  /** Reduced motion: the camera is on a tripod. */
  private calm = typeof matchMedia === "function" ? matchMedia("(prefers-reduced-motion: reduce)") : null;

  /** The sun's shadows over what the shot looks at: as wide as the ships near it. */
  private shadeRound(shot: SceneShot | null, ships: readonly ShipNow[]) {
    const eye = this.camera.position, near = ships.map((s) => ({ s, d: Math.hypot(s.x - eye.x, s.y - eye.y, s.z - eye.z) - lengthOf(s.kind) / 2 })).sort((a, b) => a.d - b.d)[0]?.s;
    const at = near ?? shot?.at ?? { x: 0, y: 0, z: 0 }, r = near ? lengthOf(near.kind) * 0.95 : 300, dir = this.fire.shared.uSun.value, cam = this.sun.shadow.camera;
    this.sun.target.position.set(at.x, at.y, at.z); this.sun.position.copy(this.sun.target.position).addScaledVector(dir, r * 4);
    if (cam.right !== r) { cam.left = -r; cam.right = r; cam.top = r; cam.bottom = -r; cam.near = r; cam.far = r * 8; cam.updateProjectionMatrix(); }
  }

  /** The sky, the sun and the world below, baked again only when they change. */
  private dress(air: Air, t: number) {
    const { sky, world, grade } = air, key = JSON.stringify([sky, world]), g = this.grade.uniforms;
    g["uExpose"]!.value = grade?.exposure ?? 1; g["uGrain"]!.value = grade?.grain ?? 0.055; g["uBleach"]!.value = grade?.bleach ?? 0.12;
    g["uDark"]!.value.set(grade?.dark ?? "#2a4a6a"); g["uLight"]!.value.set(grade?.light ?? "#fff4e4"); g["uT"]!.value = t % 100;
    this.planet.material.uniforms["uT"]!.value = t;
    if (world) { const m = world.drift ?? [0, 0, 0]; this.planet.position.set(world.at[0] + m[0] * t, world.at[1] + m[1] * t, world.at[2] + m[2] * t); this.ring?.position.copy(this.planet.position); if (this.ring) this.ring.material.uniforms["uCover"]!.value = this.staged?.s.dust?.cover ?? 0; this.staged?.s.dust?.holes?.forEach((h, i) => { this.ring?.material.uniforms["uHoles"]!.value[i]?.set(...h.at, h.r * (1 - Math.exp(-Math.max(0, t - h.from) / 1.6))); }); }
    if (key === this.skyKey) return;
    this.skyKey = key;
    const sun = new THREE.Vector3(...sky.sun).normalize(), u = this.sky.uniforms, tint = new THREE.Color(sky.sunTint);
    u["uDeep"]!.value.set(sky.deep); u["uDust"]!.value.set(sky.dust); u["uGlow"]!.value.set(sky.glow); u["uSun"]!.value.copy(sun); u["uSunTint"]!.value.copy(tint);
    this.fire.shared.uSun.value.copy(sun); this.fire.shared.uSunTint.value.copy(tint);
    this.sun.color.copy(tint); this.edge.position.set(-sun.x, 0.35, -sun.z); this.edge.color.set(sky.thrown?.tint ?? 0x7fb0ff); this.edge.intensity = sky.thrown?.k ?? 0.9; if (sky.thrown && world) this.edge.position.set(...world.at).normalize(); this.fill.intensity = sky.fill ?? 0.16;
    const size = (sky.sunSize ?? 1) * 420;
    this.disc.position.copy(sun).multiplyScalar(38_000); this.disc.scale.setScalar(size); this.disc.material.color.copy(tint).multiplyScalar(40);
    const cam = new THREE.CubeCamera(1, 1000, this.cube);
    cam.update(this.renderer, this.skyScene);
    this.scene.background = this.cube.texture;
    this.env?.dispose();
    this.env = this.pmrem.fromCubemap(this.cube.texture);
    this.scene.environment = this.env.texture; this.scene.environmentIntensity = sky.around ?? 1.6;
    this.planet.visible = !!world;
    this.dots.material.color.setScalar(sky.stars ?? 1);
    if (this.ring) { this.scene.remove(this.ring); this.ring.geometry.dispose(); this.ring.material.dispose(); this.ring = null; }
    if (world?.ring) {
      const { inner, outer, tint } = world.ring;
      this.ring = new THREE.Mesh(new THREE.RingGeometry(inner, outer, 256, 1), new THREE.ShaderMaterial({ side: THREE.DoubleSide, transparent: true, depthWrite: false, uniforms: { uTint: { value: new THREE.Color(tint) }, uEnds: { value: new THREE.Vector2(inner, outer) }, uEye: this.planet.material.uniforms["uEye"]!, uCover: { value: 0 }, uHoles: { value: Array.from({ length: 4 }, () => new THREE.Vector3()) } }, vertexShader: "varying vec3 vP; varying float vR; void main(){ vR = length(position.xy); vec4 w = modelMatrix * vec4(position, 1.); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }", fragmentShader: RING }));
      this.ring.rotation.x = -Math.PI / 2; this.ring.position.set(...world.at); this.ring.frustumCulled = false; this.scene.add(this.ring);
    }
    if (world) {
      const p = this.planet.material.uniforms;
      this.planet.position.set(...world.at); this.planet.scale.setScalar(world.r);
      p["uSun"]!.value.copy(sun); p["uLand"]!.value.set(world.land); p["uSea"]!.value.set(world.sea); p["uAir"]!.value.set(world.air); p["uSeed"]!.value = world.seed; p["uBurning"]!.value = world.burning ?? 0; p["uShine"]!.value = world.shine ?? 1;
    }
  }

  private fit(w: number, h: number) {
    this.renderer.setSize(w, h, false);
    const small = this.fine && software(), k = Math.min(1.5, this.renderer.getPixelRatio()) * (small ? 0.35 : 1), x = Math.max(2, Math.round(w * k)), y = Math.max(2, Math.round(h * k));
    if (this.size.x === x && this.size.y === y) return;
    this.size.set(x, y); this.solid.samples = small ? 0 : 4;
    for (const r of [this.solid, this.over, this.mixed]) r.setSize(x, y);
    this.bloom.setSize(x, y);
    this.fire.shared.uSize.value.set(x, y);
  }

  private render() {
    const r = this.renderer, was = { tone: r.toneMapping, clear: r.autoClear, shadow: r.shadowMap.enabled, colour: r.getClearColor(new THREE.Color()), alpha: r.getClearAlpha() };
    r.toneMapping = THREE.NoToneMapping; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; r.autoClear = true;
    const gone = [...this.veils].flatMap(([id, v]) => (v.root.visible && v.whole ? [this.hulls.get(id)!.root] : [])).filter((h) => h.visible);
    for (const h of gone) h.visible = false;
    r.setRenderTarget(this.solid); r.setClearColor(0x000000, 1); r.render(this.scene, this.camera);
    for (const h of gone) h.visible = true;
    this.fire.shared.uDepth.value = this.solid.depthTexture; this.fire.shared.uSolid.value = this.solid.texture;
    const hid = [...this.veils].flatMap(([id, v]) => (v.root.visible && !v.whole ? [this.hulls.get(id)!.root] : []));
    if (hid.length && this.bare) { this.bare.setSize(this.solid.width, this.solid.height); for (const h of hid) h.visible = false; r.setRenderTarget(this.bare); r.setClearColor(0x000000, 1); r.render(this.scene, this.camera); for (const h of hid) h.visible = true; }
    r.setRenderTarget(this.over); r.setClearColor(0x000000, 0); r.clear(); r.render(this.fire.scene, this.camera);
    this.quad.material = this.mixer; r.setRenderTarget(this.mixed); r.render(this.quad, this.flat);
    this.bloom.render(r, this.over, this.mixed, 0, false);
    this.quad.material = this.grade; r.setRenderTarget(null); r.render(this.quad, this.flat);
    r.toneMapping = was.tone; r.autoClear = was.clear; r.shadowMap.enabled = was.shadow; r.setClearColor(was.colour, was.alpha);
  }

  /** What is on stage, for the harness. */
  state() { return { ships: [...this.hulls.values()].filter((h) => h.root.visible).length, film: this.staged?.id ?? null, fire: this.fire.stats(), calls: this.renderer.info.render.calls }; }
}

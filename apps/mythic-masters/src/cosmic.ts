// A giant's cosmic moves drawn as sky-scale light (#7206): aurora curtains hung round the ring under the lair's roof,
// stars falling in streaks, and the fog and the sky behind it turning toward the move's colour while it charges (a
// lair is a cave, pockets.ts: its roof is the sky there, and its haze is what changes colour). A view only: it reads
// the match (who is winding up which slot, and the "move" event when it goes off) and never touches it.
// A faint aurora hangs over every giant's fight so the size and the sky read before any move.
import * as THREE from "three";
import { cosmicOf, type Look } from "./giants.ts";
import { ARENA, type Event, type Match } from "./sim.ts";

/** Curtains round the ring (just inside a lair's walls, under its roof), streaks falling onto it. */
const CURTAINS = 8, STREAKS = 60, HANG = ARENA.radius + 1.5, TOP = 14;
/** The aurora's glow when nothing charges, how fast a charge fills and fades (per second), how long a burst lasts (s). */
const CALM = 0.22, FILL = 1.6, FADE = 0.7, BURST = 2.2;

const curtainMaterial = () => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
  uniforms: { t: { value: 0 }, amount: { value: CALM }, seed: { value: 0 } },
  vertexShader: /* glsl */ `
    uniform float t; uniform float seed; varying vec2 vUv;
    void main() {
      vUv = uv; vec3 p = position;
      p.z += sin(p.x * 0.6 + t * 0.6 + seed) * 0.8 + sin(p.x * 0.25 - t * 0.35 + seed * 2.0) * 1.2;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
    }`,
  fragmentShader: /* glsl */ `
    uniform float t; uniform float amount; uniform float seed; varying vec2 vUv;
    void main() {
      float rays = 0.55 + 0.45 * sin(vUv.x * 30.0 + sin(vUv.x * 7.0 + t * 0.8 + seed) * 4.0);
      float foot = smoothstep(0.0, 0.12, vUv.y), top = 1.0 - smoothstep(0.55, 1.0, vUv.y);
      float edge = smoothstep(0.0, 0.08, vUv.x) * smoothstep(1.0, 0.92, vUv.x);
      vec3 green = vec3(0.25, 1.0, 0.55), violet = vec3(0.75, 0.3, 1.0);
      vec3 c = mix(green, violet, smoothstep(0.25, 0.9, vUv.y));
      gl_FragColor = vec4(c * rays * foot * top * edge * amount * 1.6, 1.0);
    }`,
});

export interface CosmicState { giant: boolean; charge: number; look: Look | null; fired: number; last: string | null }

export class CosmicSky {
  readonly group = new THREE.Group();
  private readonly curtains: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>[] = [];
  /** The fight's fog and sky (the arena's own objects: the world brings its own, so it is never touched) and their
   *  colours, put back as the charge fades; the tint the charge pulls them to. */
  private hold: { fog: THREE.Color | null; sky: THREE.Color | null } = { fog: null, sky: null };
  private readonly base = { fog: new THREE.Color(), sky: new THREE.Color() };
  private readonly tint = new THREE.Color();
  private readonly tmp = new THREE.Color();
  private readonly streaks: THREE.LineSegments<THREE.BufferGeometry, THREE.LineBasicMaterial>;
  /** Each streak's start (x, y, z), speed, and phase through its fall. */
  private readonly fall = new Float32Array(STREAKS * 5);
  private giant = -1;
  private charge = 0;
  private burst = 0;
  private look: Look | null = null;
  private fired = 0;
  private last: string | null = null;
  private time = 0;

  constructor(private readonly scene: THREE.Scene) {
    this.group.visible = false;
    this.group.renderOrder = -1;
    for (let i = 0; i < CURTAINS; i++) {
      const c = new THREE.Mesh(new THREE.PlaneGeometry(15, 9, 32, 1), curtainMaterial());
      const a = (i / CURTAINS) * Math.PI * 2;
      c.position.set(Math.cos(a) * HANG, TOP - 4.5 - (i % 3) * 0.8, Math.sin(a) * HANG);
      c.lookAt(0, c.position.y, 0);
      c.material.uniforms.seed!.value = i * 1.7;
      this.curtains.push(c); this.group.add(c);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(STREAKS * 6), 3));
    this.streaks = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xfff4d8, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    this.streaks.frustumCulled = false;
    this.group.add(this.streaks);
    // the streaks' paths are fixed per index, so a replay draws the same sky
    for (let i = 0; i < STREAKS; i++) {
      const h = (k: number) => { const s = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return s - Math.floor(s); };
      const r = Math.sqrt(h(1)) * ARENA.radius, a = h(3) * Math.PI * 2;
      this.fall.set([Math.cos(a) * r - 4, TOP + h(2) * 4, Math.sin(a) * r, 0.6 + h(4) * 0.8, h(5)], i * 5);
    }
    scene.add(this.group);
  }

  /** A new fight: who of its fighters is a giant (none, and the sky stays off). */
  start(m: Match) {
    this.giant = m.f.findIndex((f) => !!f.c.giant);
    this.group.visible = this.giant >= 0;
    this.charge = 0; this.burst = 0; this.look = null; this.fired = 0; this.last = null;
    const sky = this.scene.background;
    this.hold = { fog: this.scene.fog?.color ?? null, sky: sky instanceof THREE.Color ? sky : null };
    if (this.hold.fog) this.base.fog.copy(this.hold.fog);
    if (this.hold.sky) this.base.sky.copy(this.hold.sky);
  }

  stop() {
    if (this.giant >= 0) this.tone(0);
    this.giant = -1; this.group.visible = false;
  }

  /** The fog and the sky `k` of the way to the move's tint. */
  private tone(k: number) {
    this.hold.fog?.copy(this.tmp.copy(this.base.fog).lerp(this.tint, k));
    this.hold.sky?.copy(this.tmp.copy(this.base.sky).lerp(this.tint, k));
  }

  /** The sim's events this tick: a giant's cosmic move going off bursts the sky. */
  events(m: Match, events: Event[]) {
    if (this.giant < 0) return;
    const c = m.f[this.giant]!.c;
    for (const e of events) {
      if (e.kind !== "move" || e.by !== this.giant) continue;
      const k = cosmicOf(c, e.move.slot);
      if (!k) continue;
      this.look = k.look; this.burst = 1; this.fired++; this.last = k.name;
      this.tint.setHex(k.sky);
    }
  }

  /** A frame of `dt` seconds: the charge follows the giant's wind-up, the curtains ripple, the stars fall. */
  update(m: Match, dt: number) {
    if (this.giant < 0) return;
    this.time += dt;
    const f = m.f[this.giant]!, k = f.state === "attack" ? cosmicOf(f.c, f.act?.move.slot) : undefined;
    if (k && !this.burst) { this.look = k.look; this.tint.setHex(k.sky); }
    this.charge = k ? Math.min(1, this.charge + dt * FILL) : Math.max(0, this.charge - dt * FADE);
    this.burst = Math.max(0, this.burst - dt / BURST);
    const lit = Math.max(this.charge, this.burst);
    const aurora = CALM + (this.look === "aurora" ? lit * 1.4 : lit * 0.4);
    for (const c of this.curtains) { c.material.uniforms.t!.value = this.time; c.material.uniforms.amount!.value = aurora; }
    this.tone(lit * 0.75);
    const stars = this.look === "stars" ? lit : 0;
    this.streaks.material.opacity = stars;
    this.streaks.visible = stars > 0.01;
    if (!this.streaks.visible) return;
    const pos = this.streaks.geometry.getAttribute("position") as THREE.BufferAttribute;
    for (let i = 0; i < STREAKS; i++) {
      const o = i * 5, x = this.fall[o]!, y = this.fall[o + 1]!, z = this.fall[o + 2]!, sp = this.fall[o + 3]!;
      const s = (this.fall[o + 4]! + this.time * sp * 0.6) % 1, drop = s * (TOP + 2), len = 2 + sp * 2.5;
      pos.setXYZ(i * 2, x + drop * 0.5, y - drop, z);
      pos.setXYZ(i * 2 + 1, x + drop * 0.5 - len * 0.5, y - drop + len, z);
    }
    pos.needsUpdate = true;
  }

  state(): CosmicState {
    return { giant: this.giant >= 0, charge: +this.charge.toFixed(2), look: this.look, fired: this.fired, last: this.last };
  }
}

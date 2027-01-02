// The bridge as everyone who follows the commander sees it: him from behind, over his right shoulder, dark against the
// window. Never his face. It goes where the camera goes, so he is there in any shot from the ship. Who else stands
// there, and how near the glass he is, is the film's to say (`Staging.bridge`). The people are people.ts; here is the
// room they stand in, and what the light outside does to it.
import * as THREE from "three";
import { dressOf, personOf, wardrobe } from "../story/wardrobe.ts";
import { Clay, GLASS, lights, material, sculpt, seeded, type Figure, type Pose, type Stuff, type V3 } from "./people.ts";
import { type Bridge, minds, type Stood } from "./staging.ts";

const HIM = "cast.strategist", EYE = 1.5;
/** Who sits at the sunken stations, left to right, where, and their screens' colour. */
const CREW = [{ who: "cast.officer.helm", x: -2.3, tint: 0x4fb4e8 }, { who: "cast.officer.tactical", x: -0.72, tint: 0x58c4e0 }, { who: "cast.officer.comms", x: 0.78, tint: 0xe09a48 }, { who: "cast.officer.sensors", x: 2.35, tint: 0x4fd0b4 }] as const;
const PIT = { z: -1.72, drop: -1.03 };

/** Everybody once drawn, for as long as the page is open: a film asks for the same few people again and again. */
const drawn = new Map<string, Figure>();
function figure(who: string, wears: string | undefined, pose: Pose, coarse = 1): Figure {
  const key = `${who} ${wears} ${pose}`, had = drawn.get(key);
  if (had) return had;
  const p = personOf(wardrobe, who), person = p && wears ? { ...p, wears } : p, dress = person && dressOf(wardrobe, person);
  if (!person || !dress) throw new Error(`the bridge: nobody called ${who} in the wardrobe`);
  const f = sculpt({ person, uniform: dress.uniform, band: dress.band, pose, coarse }); drawn.set(key, f);
  return f;
}

const seated = (who: string) => figure(who, undefined, "seated", 2.3);
/** Whoever stands on his deck. The first is always him, his hands behind his back. */
const stood = (s: { who?: string | undefined; wears?: string | undefined }, him: boolean) => figure(s.who ?? HIM, s.wears, him ? "clasped" : s.who === "cast.flagcaptain" ? "slate" : "hang");

/** The room: posts, sill and head of the window, the rail he stands at, and the stations below it. */
function room(): Clay {
  const c = new Clay(), rnd = seeded(77), C = (h: number) => new THREE.Color(h);
  const iron: Stuff = { color: C(0x23272e), metal: 0.35, rough: 0.5 }, dark: Stuff = { color: C(0x101216), metal: 0.2, rough: 0.7, ao: 0.7 }, worn: Stuff = { color: C(0x383d45), metal: 0.6, rough: 0.38 }, rubber: Stuff = { color: C(0x060708), rough: 0.8 };
  const lamp = (h: number, k: number): Stuff => ({ color: C(h), glow: k }), { z, sill, head, post } = GLASS;
  const stud = (p: V3, r = 0.011) => c.turned(p, [p[0], p[1], p[2] + 1], [[0, r * 1.25], [r * 0.5, r * 1.2], [r * 0.9, r * 0.7], [r, 0.0001]], worn, 6);
  // Head and sill: stepped back towards the glass, so the opening has a depth to it.
  for (const [y, s] of [[head, 1], [sill, -1]] as const) {
    for (let i = -5; i < 5; i++) { const w = 1.52, x = (i + 0.5) * w; c.box([x, y + s * 0.31, z + 0.34], [w - 0.012, 0.46, 0.3], iron, 0.018); for (const q of [-0.66, -0.4, -0.13, 0.13, 0.4, 0.66]) stud([x + q, y + s * 0.13, z + 0.49]); if (rnd() < 0.7) c.box([x + 0.2, y + s * 0.34, z + 0.5], [0.5, 0.15, 0.02], worn, 0.006); }
    c.box([0, y + s * 0.34, z + 0.14], [14.4, 0.5, 0.1], dark); c.box([0, y + s * 0.1, z + 0.12], [14.4, 0.13, 0.3], worn, 0.02); c.box([0, y + s * 0.045, z + 0.02], [14.4, 0.08, 0.16], dark, 0.014); c.box([0, y + s * 0.012, z], [14.4, 0.03, 0.05], rubber, 0.01);
  }
  // The posts lean in, the way a bow window's do.
  for (const s of [-1, 1]) for (const [x, lean, w] of [[post, 0.06, 0.2], [6.3, 0.1, 0.3]] as const) {
    const y = (sill + head) / 2, t: V3 = [0, 0, s * lean], h = head - sill + 0.2;
    c.box([s * x, y, z + 0.2], [w * 0.62, h, 0.42], iron, 0.03, t); c.box([s * x, y, z + 0.06], [w, h, 0.16], worn, 0.02, t); c.box([s * x, y, z], [w + 0.05, h, 0.05], rubber, 0.012, t);
    for (let i = 0; i < 9; i++) { const v = (i / 8 - 0.5) * (h - 0.35); stud([s * x - s * v * lean, y + v, z + 0.41], 0.012); }
    for (const e of [-1, 1]) { const v = (e * (h - 0.2)) / 2; c.box([s * x - s * v * lean, y + v, z + 0.24], [w * 1.7, 0.2, 0.46], iron, 0.05, t); }
  }
  // Overhead: beams that run back over the camera, pipes, and a lamp or two nobody has turned up.
  c.box([0, 3.12, -1.4], [14, 0.04, 4], dark);
  for (const x of [-4.4, -2.7, -0.95, 0.95, 2.7, 4.4]) { c.box([x, 3, -1.2], [0.16, 0.2, 3.9], iron, 0.02); c.box([x, 2.885, -1.2], [0.26, 0.03, 3.9], worn, 0.01); }
  for (const [x, y, r] of [[-1.9, 2.96, 0.05], [-1.77, 2.98, 0.032], [1.75, 2.95, 0.045], [1.9, 2.99, 0.03], [3.5, 2.95, 0.06]] as const) { c.turned([x, y, -3.1], [x, y, 0.9], [[0, r], [4, r]], worn, 10); for (const q of [-2.6, -1.8, -1, -0.2]) c.turned([x, y, q], [x, y, 1], [[0, r], [0.001, r * 1.25], [0.05, r * 1.25], [0.051, r]], iron, 10); }
  for (const x of [-1.83, 1.83, 3.55]) { c.box([x, 2.86, -2.3], [0.14, 0.05, 0.7], dark, 0.01); c.box([x, 2.833, -2.3], [0.03, 0.006, 0.56], lamp(0x86b8ff, 0.035), 0.002); }
  // The bay under the window, and the stations in it.
  c.box([0, -0.2, z + 0.46], [14, 1.1, 0.3], dark, 0.03); c.box([0, 0.5, z + 0.56], [14, 0.04, 0.3], iron, 0.014, [0.5, 0, 0]);
  const LED = [0x59c8ff, 0x59c8ff, 0xffa040, 0x6fe0b0, 0xff4a30];
  for (let i = 0; i < 210; i++) { const x = (rnd() - 0.5) * 11, q = Math.floor(rnd() * 4) / 3 - 0.5; c.box([Math.round(x * 28) / 28, 0.521 - q * 0.1, z + 0.57 + q * 0.19], [rnd() < 0.2 ? 0.024 : 0.008, 0.006, 0.007], lamp(LED[Math.floor(rnd() ** 1.6 * LED.length)]!, 0.12 + 0.75 * rnd() ** 4), 0, [0.5, 0, 0]); }
  for (const { x } of CREW) {
    const pit = PIT.z;
    c.box([x, 0.02, pit - 0.62], [1.18, 0.1, 0.52], iron, 0.02, [0.2, 0, 0]); c.box([x, -0.35, pit - 0.72], [1.05, 0.66, 0.4], dark, 0.02);
    for (const s of [-1, 0, 1]) { c.box([x + s * 0.4, 0.3, pit - 0.79 + Math.abs(s) * 0.07], [0.37, 0.27, 0.03], iron, 0.012, [-0.16, -s * 0.38, 0]); c.box([x + s * 0.4, 0.13, pit - 0.8 + Math.abs(s) * 0.07], [0.05, 0.16, 0.04], dark, 0.01); }
    // The chair: a padded back with its wings, seen from behind.
    c.box([x, 0.02, pit + 0.235], [0.44, 0.56, 0.075], { color: C(0x0f1114), rough: 0.5 }, 0.035, [0.1, 0, 0]); c.box([x, 0.02, pit + 0.285], [0.2, 0.46, 0.03], worn, 0.012, [0.1, 0, 0]);
    for (const s of [-1, 1]) c.box([x + s * 0.29, -0.09, pit - 0.03], [0.07, 0.045, 0.34], dark, 0.015);
    for (let i = 0; i < 26; i++) c.box([x + (rnd() - 0.5) * 1.05, 0.078 + rnd() * 0.004, pit - 0.5 - rnd() * 0.3], [0.014, 0.008, 0.008], lamp(LED[Math.floor(rnd() * LED.length)]!, 0.2 + 0.7 * rnd() ** 2), 0, [0.2, 0, 0]);
  }
  // The rail at the edge of his deck: a hand's width of worn metal, its posts, and a thread of light under it.
  const rail: V3 = [-6, 0.985, -0.98], end: V3 = [6, 0.985, -0.98];
  c.turned(rail, end, [[0, 0.021], [12, 0.021]], worn, 14); c.turned([-6, 0.7, -0.98], [6, 0.7, -0.98], [[0, 0.011], [12, 0.011]], iron, 8);
  c.box([0, 0.955, -0.98], [12, 0.012, 0.012], dark, 0.002);
  for (let x = -5.25; x < 6; x += 1.5) { c.box([x, 0.46, -0.98], [0.034, 0.98, 0.05], iron, 0.008); c.box([x, 0.945, -0.98], [0.06, 0.05, 0.062], worn, 0.012); }
  c.box([0, -0.05, 0.3], [12, 0.1, 2.7], dark, 0.02); c.box([0, 0.004, -1.02], [12, 0.01, 0.02], lamp(0x4f8cff, 0.35), 0.002);
  return c;
}

const PANEL = `
varying vec2 vUv; varying vec4 vKind; uniform float uT;
float h(float n){ return fract(sin(n * 91.7) * 43758.5); }
void main(){
  vec2 u = vUv; float s = vKind.w, a = 0.; vec2 e = min(u, 1. - u); float in_ = step(.03, min(e.x, e.y));
  if (s < .34) { vec2 q = (u - .5) * vec2(1.4, 1.); float r = length(q), g = atan(q.y, q.x), w = fract(g / 6.2832 - uT * .13 + s * 9.); a = .5 * smoothstep(.012, .0, abs(fract(r * 6.) - .5) / 6.) * step(r, .46) + .55 * w * w * w * step(r, .42); for (int i = 0; i < 6; i++) { float f = float(i) + s * 40.; vec2 p = vec2(h(f) - .5, h(f + 3.) - .5) * .7; a += 1.6 * smoothstep(.022, .0, length(q - p)); } }
  else if (s < .67) { float row = floor(u.y * 15.), l = h(row + s * 70. + floor(uT * .35 + h(row) * 5.)); a = step(.35, fract(u.y * 15.)) * step(u.x, .12 + l * .75) * step(.08, u.x) * (.35 + .5 * step(.72, h(row + s * 9.))) * step(.25, h(floor(u.x * 42.) + row * 7.)); }
  else { float x = u.x * 3.; for (int i = 0; i < 3; i++) { float f = float(i), y = .22 + f * .27 + .07 * sin(x * (3. + f) + uT * (.5 + f * .2) + s * 20.) + .025 * sin(x * 17. + uT * 1.3 + f); a += .9 * smoothstep(.014, .0, abs(u.y - y)); } a += .1 * step(.93, fract(u.x * 12.)) + .1 * step(.93, fract(u.y * 8.)); }
  gl_FragColor = vec4(mix(vec3(dot(vKind.rgb, vec3(.33))), vKind.rgb, .72) * (.028 + a * .46) * in_ * (.94 + .06 * sin(uT * 3. + s * 50.)), 1.);
}`;
const PANE = `
varying vec3 vP; uniform vec3 uEye, uSun, uSunTint; uniform float uAlarm, uT;
float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n(vec2 x){ vec2 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + 1.), f.x), f.y); }
void main(){
  // What the room throws back off the glass: its screens and lamps, upside down in nothing, and dust where the sun finds it.
  vec3 d = normalize(vP - uEye); vec2 r = vP.xy + vec2(d.x, d.y) / -d.z * 1.5; float smear = n(vP.xy * vec2(1.3, 2.4) + 3.) * n(vP.xy * vec2(17., 13.) + 4. * n(vP.xy * 3.));
  vec3 c = vec3(0.);
  for (int i = 0; i < 4; i++) { float x = -2.3 + float(i) * 1.53; vec2 q = (r - vec2(x * 1.25, .72)) / vec2(.55, .07); c += (i == 2 ? vec3(.9, .5, .2) : vec3(.25, .6, .85)) * exp(-dot(q, q)) * .012; }
  float dust = smoothstep(.93, 1., n(vP.xy * 95.)) * n(vP.xy * 6.), low = smoothstep(1.3, ${GLASS.sill.toFixed(2)}, vP.y) + smoothstep(2.2, ${GLASS.head.toFixed(2)}, vP.y);
  float toward = pow(max(dot(d, uSun), 0.), 6.);
  c += (uSunTint * toward * .05 + vec3(.0025, .0035, .005)) * (smear * .25 + dust * 1.5 + low * .3);
  c += vec3(1., .06, .03) * uAlarm * .004 * (1. + low);
  gl_FragColor = vec4(c, 1.);
}`;

/** The furthest something outside turns a head past its back, in radians as the camera sees it: the back of the head and a sliver of beard, never a face. The commander's hardly goes at all. */
export const TURNS = 0.5, HIS = 0.15;
/** How somebody on the bridge stands (`yaw`) and how far their head is turned on that (`look`), `far` metres from the camera. `seen`: how far past the back of their head the camera sees. The first (`i` 0) is the one we look over the shoulder of. */
export function headOf(on: Bridge, s: Stood, i: number, far: number, t: number) {
  // How far round the camera already sees them: he turns his back into it, and nobody comes past three-quarters.
  const him = i === 0, most = (s.who ?? HIM) === HIM ? HIS : TURNS, round = Math.atan2(-s.side, far + s.ahead), yaw = him ? round * 0.4 : Math.sign(s.side) * 0.05 + round * 0.3;
  const idle = him ? 0.05 * Math.sin(t * 0.17 + 1) + 0.02 * Math.sin(t * 0.61) : 0.12 * Math.sign(s.side) * (0.35 + 0.65 * Math.sin(t * 0.23 + i * 2)) + 0.03 * Math.sin(t * 0.5 + i);
  // Something out there: their heads go to it, as far as they may.
  const look = (on.stirs ?? []).reduce((was, w) => { const to = Math.atan2(s.side - w.across, -GLASS.z - s.ahead) * 0.8; return was + (Math.max(-most, Math.min(most, to - round)) + round - yaw - was) * minds(w.at, t, (i * 0.61) % 1); }, Math.max(-0.95 - yaw + round, Math.min(0.95 - yaw + round, idle)));
  return { yaw, look, seen: yaw + look - round };
}

export class Watcher {
  readonly root = new THREE.Group();
  private light = lights();
  private set: THREE.Mesh[] = [];
  private people = new Map<string, { mesh: THREE.Mesh; own: ReturnType<typeof material>["own"]; height: number }>();
  /** What is lit outside, found once: the stage's sun, its blasts and the world below. */
  private outside: { sun: THREE.DirectionalLight | undefined; blasts: THREE.PointLight[]; world: THREE.Mesh | undefined } | null = null;
  private a = new THREE.Vector3(); private b = new THREE.Vector3(); private q = new THREE.Quaternion(); private m = new THREE.Matrix4();

  constructor() {
    const set = material(this.light, 0.8, 3), walls = new THREE.Mesh(room().geometry(), set.material); set.own.uGlow.value.set(0.02, 0.045, 0.06); set.own.uGlowAt.value.set(0, 0.5, -2.2);
    const at: number[] = [], uv: number[] = [], kind: number[] = [], index: number[] = [], tint = new THREE.Color();
    CREW.forEach(({ x, tint: hue }, i) => [-1, 0, 1].forEach((s, j) => {
      const m = this.m.makeRotationFromEuler(new THREE.Euler(-0.16, -s * 0.38, 0)).setPosition(x + s * 0.4, 0.3, PIT.z - 0.772 + Math.abs(s) * 0.07), n = at.length / 3; tint.set(j === 1 || (i + j) % 3 ? hue : 0xd98a3c);
      for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]] as const) { at.push(...this.a.set((u - 0.5) * 0.34, (v - 0.5) * 0.24, 0).applyMatrix4(m).toArray()); uv.push(u, v); kind.push(tint.r, tint.g, tint.b, ((i * 3 + j) * 0.381) % 1); }
      index.push(n, n + 1, n + 2, n, n + 2, n + 3);
    }));
    const flat = new THREE.BufferGeometry(); flat.setAttribute("position", new THREE.Float32BufferAttribute(at, 3)); flat.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); flat.setAttribute("kind", new THREE.Float32BufferAttribute(kind, 4)); flat.setIndex(index);
    const screens = new THREE.Mesh(flat, new THREE.ShaderMaterial({ uniforms: { uT: this.light.uT }, vertexShader: "attribute vec4 kind; varying vec2 vUv; varying vec4 vKind; void main(){ vUv = uv; vKind = kind; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }", fragmentShader: PANEL }));
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(12, GLASS.head - GLASS.sill).translate(0, (GLASS.head + GLASS.sill) / 2, GLASS.z + 0.01), new THREE.ShaderMaterial({ uniforms: { ...this.light }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: "varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }", fragmentShader: PANE }));
    for (const m of [walls, screens, glass]) { m.frustumCulled = false; this.root.add(m); this.set.push(m); }
    CREW.forEach(({ who, x, tint: hue }, i) => {
      const p = this.person(`crew ${i}`, seated(who), 0.8, 1.6);
      p.own.uGlow.value.set(hue).multiplyScalar(0.12); p.own.uGlowAt.value.set(x, 0.32, PIT.z - 0.6);
    });
  }

  /** Everybody this film's bridge will show, modelled before it starts: at the first look it stopped the film for most of a
   *  second. One at a time, so the page still answers in between, and no more once nobody is `waiting` for them. */
  static async ready(bridges: readonly Bridge[], waiting: () => boolean) {
    const all = [...CREW.map(({ who }) => () => seated(who)), ...bridges.flatMap((b) => [b, ...(b.others ?? [])].map((s, i) => () => stood(s, i === 0)))];
    for (const one of all) { await new Promise((r) => setTimeout(r)); if (!waiting()) return; one(); }
  }

  private person(key: string, f: Figure, shade: number, fill: number) {
    const { own, material: skin } = material(this.light, shade, fill), mesh = new THREE.Mesh(f.geometry, skin), p = { mesh, own, height: f.height };
    mesh.frustumCulled = false; this.root.add(mesh); this.people.set(key, p);
    return p;
  }

  /** In front of `camera` at second `t`. */
  at(camera: THREE.PerspectiveCamera, on: Bridge | undefined, t: number) {
    this.root.visible = !!on;
    if (!on) return;
    const k = (t - on.from) / (on.to - on.from), e = k * k * (3 - 2 * k), tall = typeof on.tall === "number" ? on.tall : on.tall[0] + (on.tall[1] - on.tall[0]) * e, side = typeof on.side === "number" ? on.side : on.side[0] + (on.side[1] - on.side[0]) * e;
    const far = tall / 2 / Math.tan((camera.fov * Math.PI) / 360), drift = 0.02 * Math.sin(t * 0.31);
    this.root.quaternion.copy(camera.quaternion);
    this.root.position.set(0, -EYE + drift, -far).applyQuaternion(camera.quaternion).add(camera.position);
    const u = this.light;
    u.uT.value = t; u.uEye.value.set(0, EYE - drift, far);
    // No lamp of three's own is used: one that comes and goes makes every material on the stage build itself again.
    u.uAlarm.value = on.alarm !== undefined && t > on.alarm ? 1.9 * (0.16 + 0.84 * Math.max(0, Math.sin((t - on.alarm) * 2.1)) ** 2) : 0;
    this.see(camera);
    // A long lens sees less of the wall ahead, so in a tight shot on one the window is lower: its sill and its head stay in the picture.
    const least = typeof on.tall === "number" ? on.tall : Math.min(...on.tall), low = Math.min(1, Math.max(0.55, (least / 2 - GLASS.z * Math.tan((camera.fov * Math.PI) / 360)) / 1.35)), up = (y: number) => EYE + (y - EYE) * low;
    for (const m of this.set) { m.scale.y = low; m.position.y = EYE * (1 - low); }
    u.uGap.value.set(up(GLASS.sill), up(GLASS.head));
    for (const [key, p] of this.people) p.mesh.visible = key.startsWith("crew");
    CREW.forEach(({ x }, i) => { const p = this.people.get(`crew ${i}`); if (p) this.stand(p, x, PIT.drop + (1 - low) * 0.9, PIT.z, 0.05 * Math.sin(t * 0.13 + i * 2), t, i * 5.3 + 2, 0.22 * Math.sin(t * 0.21 + i * 1.9), 0.12 + 0.2 * Math.max(0, ...(on.orders ?? []).map((at) => minds(at, t, (i * 0.37) % 1)))); });
    for (const [i, s] of [{ ...on, side, ahead: on.ahead ?? 0 }, ...(on.others ?? [])].entries()) {
      // The first is always him: his hands behind his back, and in the dark whatever is lit.
      const who = s.who ?? HIM, him = i === 0, key = `${him} ${who} ${s.wears}`, p = this.people.get(key) ?? this.person(key, stood(s, him), him ? 0.42 : 1, him ? 1 : 1.5);
      p.mesh.visible = true;
      p.own.uGlow.value.setRGB(0.012, 0.024, 0.032).multiplyScalar(him ? 1.4 : 1.6); p.own.uGlowAt.value.set(s.side * 0.8, 0.75, -1.3 - s.ahead);
      const { yaw, look } = headOf(on, s, i, far, t);
      this.stand(p, s.side, 0, -s.ahead, yaw, t, i * 3.7, look, him ? 0.03 : 0);
    }
  }

  /** Alive, and the same at the same second: breath, the weight going from foot to foot, a head that turns. */
  private stand(p: { mesh: THREE.Mesh; own: ReturnType<typeof material>["own"] }, x: number, y: number, z: number, yaw: number, t: number, own: number, look: number, nod: number) {
    p.own.uPlace.value.makeRotationY(yaw).setPosition(x, y, z);
    p.own.uBreath.value = Math.sin(t * 1.35 + own) + 0.25 * Math.sin(t * 2.7 + own);
    p.own.uPose.value.set(look, nod + 0.012 * Math.sin(t * 0.7 + own) + 0.006 * Math.sin(t * 1.35 + own), 0.02 * Math.sin(t * 0.29 + own), y < 0 ? 0 : 0.009 * Math.sin(t * 0.27 + own) + 0.004 * Math.sin(t * 0.71 + own * 2));
  }

  /** The light outside, turned into the room's own directions. */
  private see(camera: THREE.PerspectiveCamera) {
    const scene = this.root.parent, u = this.light;
    if (!(scene instanceof THREE.Scene)) return;
    if (!this.outside) {
      const found: { sun: THREE.DirectionalLight | undefined; blasts: THREE.PointLight[]; world: THREE.Mesh | undefined } = { sun: undefined, blasts: [], world: undefined };
      scene.traverse((o) => { if (o instanceof THREE.DirectionalLight && o.castShadow) found.sun = o; else if (o instanceof THREE.PointLight) found.blasts.push(o); else if (o instanceof THREE.Mesh && o.material instanceof THREE.ShaderMaterial && o.material.uniforms["uAir"] && o.material.uniforms["uLand"]) found.world = o; });
      this.outside = found;
    }
    const { sun, blasts, world } = this.outside, back = this.q.copy(camera.quaternion).invert();
    u.uTurn.value.setFromMatrix4(this.m.makeRotationFromQuaternion(camera.quaternion));
    u.uSky.value = scene.background instanceof THREE.CubeTexture ? scene.background : null;
    if (sun) { u.uSun.value.copy(sun.position).sub(sun.target.position).normalize().applyQuaternion(back); u.uSunTint.value.copy(sun.color).multiplyScalar(sun.intensity * 0.3); }
    if (world?.visible && world.material instanceof THREE.ShaderMaterial) {
      const p = this.a.copy(world.position).sub(camera.position).applyQuaternion(back), land: unknown = world.material.uniforms["uLand"]?.value, air: unknown = world.material.uniforms["uAir"]?.value;
      u.uWorld.value.set(p.x, p.y, p.z, world.scale.x); if (land instanceof THREE.Color) u.uLand.value.copy(land); if (air instanceof THREE.Color) u.uAir.value.copy(air);
    } else u.uWorld.value.set(0, 0, 0, 0);
    // Every blast out there, as one: whence most of it comes, and how bright that is from here.
    this.b.set(0, 0, 0); u.uFlash.value.setRGB(0, 0, 0);
    for (const l of blasts) { if (l.intensity <= 0) continue; l.getWorldPosition(this.a).sub(camera.position); const d = this.a.lengthSq(), w = l.intensity / (d + 100); this.b.addScaledVector(this.a.normalize(), w); u.uFlash.value.r += l.color.r * w; u.uFlash.value.g += l.color.g * w; u.uFlash.value.b += l.color.b * w; }
    if (this.b.lengthSq() > 0) u.uFlashAt.value.copy(this.b).normalize().applyQuaternion(back);
    const most = Math.max(u.uFlash.value.r, u.uFlash.value.g, u.uFlash.value.b); if (most > 1.6) u.uFlash.value.multiplyScalar(1.6 / most);
  }
}

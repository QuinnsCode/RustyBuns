// The war stage's fire, all of it on the graphics card: every fireball, tracer, shard and flash is written once with
// its birth second, and the shaders work out where it is and how hot it burns at any second asked for. So a scene can
// be held at second 12.4 and look the same every time, a slow take slows every spark, and a full battle costs a few
// draw calls and nothing on the main thread. A full pool reuses its oldest slot.
//
// Space, near enough: no smoke columns and no shockwave rings on a plane. A blast is a flash, burning gas that thins as
// it spreads, a faint shell racing out, sparks and plate that keep going.
import * as THREE from "three";

export type Vec = readonly [x: number, y: number, z: number];

/** What a puff is: burning gas, a bare flash, a flak burst, the thin shell a big blast throws, venting air, or
 *  ground rock, which only the sun lights. */
export const PUFF = { fire: 0, flash: 1, flak: 2, shell: 3, vent: 4, dust: 5 } as const;
export type Puff = { at: Vec; vel?: Vec; born: number; life: number; from: number; to: number; kind: keyof typeof PUFF; heat?: number; tint?: THREE.ColorRepresentation; seed: number };
/** A line of light: a tracer, a bolt, a torpedo's plume or a spark. `drag` (1/s) slows a spark. */
export type Streak = { at: Vec; vel: Vec; born: number; life: number; len: number; width: number; tint: THREE.ColorRepresentation; glow: number; drag?: number };
/** A piece of plate, tumbling, glowing at its torn edge until it cools. */
export type Shard = { at: Vec; vel: Vec; born: number; life: number; size: Vec; spin: number; heat: number; seed: number; tint: THREE.ColorRepresentation };
/** Light a blast throws on the hulls round it: `peak` is how bright it is `reach` away. */
export type Lamp = { at: Vec; vel?: Vec; born: number; life: number; peak: number; reach: number; tint: THREE.ColorRepresentation };

export const CAP = { puffs: 14_000, streaks: 60_000, shards: 7000, lamps: 1200, lights: 6 } as const;

/** An instanced pool: named attributes of `n` floats, handed out round and round, sent up only where they changed. */
class Pool<K extends string> {
  readonly geo = new THREE.InstancedBufferGeometry();
  private readonly parts: { attr: THREE.InstancedBufferAttribute; n: number; key: K }[];
  private next = 0;
  private from = Infinity;
  private to = -1;
  used = 0;
  constructor(base: THREE.BufferGeometry, readonly cap: number, shape: { readonly [P in K]: number }, keys: readonly K[]) {
    this.geo.index = base.index;
    for (const [name, a] of Object.entries(base.attributes)) this.geo.setAttribute(name, a);
    this.parts = keys.map((key) => {
      const n = shape[key], attr = new THREE.InstancedBufferAttribute(new Float32Array(cap * n), n).setUsage(THREE.DynamicDrawUsage);
      this.geo.setAttribute(key, attr);
      return { attr, n, key };
    });
    this.geo.instanceCount = 0;
  }
  put(values: { readonly [P in K]: readonly number[] }) {
    const i = this.next;
    for (const p of this.parts) p.attr.array.set(values[p.key], i * p.n);
    this.next = (i + 1) % this.cap;
    this.used = Math.max(this.used, i + 1);
    this.from = Math.min(this.from, i); this.to = Math.max(this.to, i);
  }
  /** Sends what changed since the last draw. */
  send() {
    this.geo.instanceCount = this.used;
    if (this.to < 0) return;
    for (const { attr, n } of this.parts) { attr.clearUpdateRanges(); attr.addUpdateRange(this.from * n, (this.to - this.from + 1) * n); attr.needsUpdate = true; }
    this.from = Infinity; this.to = -1;
  }
  clear() { this.next = 0; this.used = 0; this.from = Infinity; this.to = -1; }
}

export const NOISE = /* glsl */ `
float h13(vec3 p){ p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float vnoise(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(mix(h13(i),h13(i+vec3(1,0,0)),f.x),mix(h13(i+vec3(0,1,0)),h13(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(h13(i+vec3(0,0,1)),h13(i+vec3(1,0,1)),f.x),mix(h13(i+vec3(0,1,1)),h13(i+vec3(1,1,1)),f.x),f.y),f.z); }
float fbm(vec3 p){ float a = .5, s = 0.; for (int i = 0; i < 4; i++) { s += a * vnoise(p); p = p * 2.03 + 17.1; a *= .5; } return s; }
/* Hot gas by temperature, 0 (out) to 1 (white hot). */
vec3 burn(float t){ t = clamp(t, 0., 1.); return vec3(1.,.13,.02)*smoothstep(.02,.35,t)*1.6 + vec3(1.,.5,.12)*smoothstep(.25,.7,t)*4. + vec3(1.,.86,.62)*smoothstep(.6,1.,t)*11.; }
`;

/** What every effect's shader reads: the second, the lens, and the hulls' depth so gas fades into a hull instead of
 *  being cut by it. */
export type Shared = { uT: { value: number }; /** No smoke nearer than this: there is a room round the camera. */ uRoom: { value: number }; uDepth: { value: THREE.Texture | null }; /** The solid things as drawn, for what bends the light of them. */ uSolid: { value: THREE.Texture | null }; uNear: { value: number }; uFar: { value: number }; uSize: { value: THREE.Vector2 }; uSun: { value: THREE.Vector3 } };
export const shared = (): Shared => ({ uT: { value: 0 }, uDepth: { value: null }, uSolid: { value: null }, uNear: { value: 1 }, uFar: { value: 1e5 }, uSize: { value: new THREE.Vector2(1, 1) }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uRoom: { value: 0 } });

const DEPTH = /* glsl */ `
uniform sampler2D uDepth; uniform float uNear, uFar, uRoom; uniform vec2 uSize;
float behind(){ float d = texture2D(uDepth, gl_FragCoord.xy / uSize).x * 2. - 1.; return 2. * uNear * uFar / (uFar + uNear - d * (uFar - uNear)); }
`;
// Light in front of what is there, `a` hiding what is behind it: colour adds, alpha covers.
const OVER = { side: THREE.DoubleSide, transparent: true, depthWrite: false, depthTest: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor } as const;

const rgb = (c: THREE.ColorRepresentation, k = 1): [number, number, number] => { const v = new THREE.Color(c); return [v.r * k, v.g * k, v.b * k]; };

export class Fire {
  readonly shared = shared();
  /** Drawn over the hulls, by the stage's second pass. */
  readonly scene = new THREE.Scene();
  /** Drawn with the hulls: plate is solid, and lit. */
  readonly solid = new THREE.Group();
  readonly lights: THREE.PointLight[] = [];
  private puffs: Pool<"aAt" | "aVel" | "aTime" | "aSize" | "aTint">;
  private streaks: Pool<"aAt" | "aVel" | "aTime" | "aTint">;
  private shards: Pool<"aAt" | "aVel" | "aTime" | "aSize" | "aTint">;
  /** Trails and plumes of what is flying now, laid afresh each frame. */
  private live: Pool<"aAt" | "aVel" | "aTime" | "aTint">;
  /** Drives and thrusters burning now, laid afresh each frame. */
  private jets: Pool<"aAt" | "aVel" | "aTime" | "aTint">;
  private lamps: Lamp[] = [];
  private lampAt = 0;

  constructor() {
    const quad = new THREE.PlaneGeometry(2, 2);
    this.puffs = new Pool(quad, CAP.puffs, { aAt: 4, aVel: 4, aTime: 4, aSize: 2, aTint: 3 }, ["aAt", "aVel", "aTime", "aSize", "aTint"]);
    this.scene.add(this.mesh(this.puffs.geo, new THREE.ShaderMaterial({ ...OVER, uniforms: this.shared, vertexShader: PUFF_VERT, fragmentShader: PUFF_FRAG }), 1));
    const streak = new THREE.ShaderMaterial({ ...OVER, uniforms: this.shared, vertexShader: STREAK_VERT, fragmentShader: STREAK_FRAG });
    this.streaks = new Pool(quad, CAP.streaks, { aAt: 4, aVel: 4, aTime: 4, aTint: 3 }, ["aAt", "aVel", "aTime", "aTint"]);
    this.live = new Pool(quad, 2400, { aAt: 4, aVel: 4, aTime: 4, aTint: 3 }, ["aAt", "aVel", "aTime", "aTint"]);
    this.scene.add(this.mesh(this.streaks.geo, streak, 2), this.mesh(this.live.geo, streak, 2));
    this.jets = new Pool(quad, 1600, { aAt: 4, aVel: 4, aTime: 4, aTint: 3 }, ["aAt", "aVel", "aTime", "aTint"]);
    this.scene.add(this.mesh(this.jets.geo, new THREE.ShaderMaterial({ ...OVER, uniforms: this.shared, vertexShader: JET_VERT, fragmentShader: JET_FRAG }), 1));
    this.shards = new Pool(new THREE.BoxGeometry(1, 1, 1), CAP.shards, { aAt: 4, aVel: 4, aTime: 4, aSize: 3, aTint: 3 }, ["aAt", "aVel", "aTime", "aSize", "aTint"]);
    this.solid.add(this.mesh(this.shards.geo, plate(this.shared), 0));
    for (let i = 0; i < CAP.lights; i++) { const l = new THREE.PointLight(0xffffff, 0, 0, 2); this.lights.push(l); this.solid.add(l); }
  }

  private mesh(geo: THREE.BufferGeometry, m: THREE.Material, order: number) {
    const out = new THREE.Mesh(geo, m);
    out.frustumCulled = false; out.renderOrder = order;
    return out;
  }

  puff(p: Puff) {
    const v = p.vel ?? [0, 0, 0];
    this.puffs.put({ aAt: [...p.at, p.seed], aVel: [...v, PUFF[p.kind]], aTime: [p.born, p.life, p.heat ?? 1, 0], aSize: [p.from, p.to], aTint: rgb(p.tint ?? 0xffffff) });
  }
  streak(s: Streak) { this.streaks.put({ aAt: [...s.at, s.len], aVel: [...s.vel, s.width], aTime: [s.born, s.life, s.drag ?? 0, 0], aTint: rgb(s.tint, s.glow) }); }
  /** One line of light for this frame alone, from `at` back along `back` (its length is the line's). */
  trail(at: Vec, back: Vec, width: number, tint: THREE.ColorRepresentation, glow: number) {
    const len = Math.hypot(...back) || 1;
    this.live.put({ aAt: [...at, len], aVel: [-back[0] / len, -back[1] / len, -back[2] / len, width], aTime: [0, -1, 0, 0], aTint: rgb(tint, glow) });
  }
  /** A drive burning this frame, from a nozzle `r` across at `at`, thrown along `way` for `len`. In a vacuum it opens like
   *  a bell (`open` nozzles wide by its end) and thins to nothing; the hard bright part is all at the mouth. */
  jet(at: Vec, way: Vec, len: number, r: number, tint: THREE.ColorRepresentation, glow: number, open = 5) { this.jets.put({ aAt: [...at, len], aVel: [...way, r], aTime: [open, (at[0] * 0.37 + at[2] * 0.11 + r * 9) % 7, 0, 0], aTint: rgb(tint, glow) }); }
  shard(s: Shard) { this.shards.put({ aAt: [...s.at, s.seed], aVel: [...s.vel, s.spin], aTime: [s.born, s.life, s.heat, 0], aSize: [...s.size], aTint: rgb(s.tint) }); }
  lamp(l: Lamp) {
    if (this.lamps.length < CAP.lamps) this.lamps.push(l);
    else { this.lamps[this.lampAt] = l; this.lampAt = (this.lampAt + 1) % CAP.lamps; }
  }

  /** Every pool emptied: another scene, or another battle. */
  clear() { for (const p of [this.puffs, this.streaks, this.shards, this.live, this.jets]) p.clear(); this.lamps = []; this.lampAt = 0; }
  /** The frame's own lines gone, before this frame's are laid. */
  frame() { this.live.clear(); this.jets.clear(); }

  /** Everything as it is at second `t`: the pools sent up, the brightest lamps lit. Answers how hard it shakes a camera
   *  at `eye` (0 to 1). */
  at(t: number, eye: THREE.Vector3): number {
    this.shared.uT.value = t;
    for (const p of [this.puffs, this.streaks, this.shards, this.live, this.jets]) p.send();
    let shake = 0;
    const on = this.lamps.flatMap((l) => {
      const k = (t - l.born) / l.life;
      if (k < 0 || k >= 1) return [];
      const v = l.vel ?? [0, 0, 0], dt = t - l.born, x = l.at[0] + v[0] * dt, y = l.at[1] + v[1] * dt, z = l.at[2] + v[2] * dt;
      const bright = l.peak * (1 - k) * (1 - k) * (0.85 + 0.15 * Math.sin(t * 47 + l.born * 9)), d = Math.hypot(x - eye.x, y - eye.y, z - eye.z);
      if (l.peak > 3) shake += (1 - k) ** 3 * Math.min(1, (l.reach * 3) / Math.max(1, d)) ** 2;
      return [{ x, y, z, bright, l, near: (bright * l.reach) / Math.max(l.reach, d) }];
    }).sort((a, b) => b.near - a.near);
    this.lights.forEach((light, i) => {
      const o = on[i];
      light.intensity = o ? o.bright * o.l.reach * o.l.reach : 0;
      if (o) { light.position.set(o.x, o.y, o.z); light.color.set(o.l.tint); }
    });
    return Math.min(1, shake);
  }
  stats() { return { puffs: this.puffs.used, streaks: this.streaks.used, shards: this.shards.used, lamps: this.lamps.length }; }
}

const PUFF_VERT = /* glsl */ `
attribute vec4 aAt, aVel, aTime; attribute vec2 aSize; attribute vec3 aTint;
uniform float uT; uniform vec3 uSun;
varying vec2 vP; varying float vK, vSeed, vKind, vHeat, vZ, vR, vAge; varying vec3 vTint, vSun;
void main(){
  float age = uT - aTime.x; vK = age / max(aTime.y, 1e-4); vAge = age;
  vP = position.xy; vSeed = aAt.w; vKind = aVel.w; vHeat = aTime.z; vTint = aTint; vSun = normalize((viewMatrix * vec4(uSun, 0.)).xyz);
  if (age < 0. || vK >= 1.) { gl_Position = vec4(2., 2., 2., 1.); return; }
  float grow = 1. - pow(1. - vK, 3.);
  vR = mix(aSize.x, aSize.y, grow);
  float a = vSeed * 6.283 + age * .15 * (vSeed - .5), c = cos(a), s = sin(a);
  vec4 mv = viewMatrix * vec4(aAt.xyz + aVel.xyz * age, 1.);
  mv.xy += (vP * mat2(c, -s, s, c)) * vR; vZ = -mv.z;
  gl_Position = projectionMatrix * mv;
}`;
const PUFF_FRAG = /* glsl */ `
varying vec2 vP; varying float vK, vSeed, vKind, vHeat, vZ, vR, vAge; varying vec3 vTint, vSun;
${NOISE}${DEPTH}
void main(){
  float r = length(vP); if (r > 1.) discard;
  float soft = clamp((behind() - vZ) / (vR * .45) + .35, 0., 1.);
  float close = smoothstep(vR * .05, vR * .7, vZ) * smoothstep(uRoom, uRoom * 2. + .001, vZ);
  vec3 col = vec3(0.); float a = 0.;
  if (vKind < .5) {
    float bulge = sqrt(max(0., 1. - r * r));
    vec3 q = vec3(vP * 1.7, bulge * 1.1 + vSeed * 41.) ;
    float n = fbm(q * 1.35 + vec3(0., 0., vAge * .35)), fine = fbm(q * 4.1 - vec3(vAge * .2));
    float body = smoothstep(.0, .5, bulge * 1.15 - .42 + (n - .5) * 1.7 + (fine - .5) * .5 - vK * .75);
    float t = body * vHeat * pow(1. - vK, 1.25) * (.55 + n * .8) + body * vHeat * .55 * exp(-vK * 9.);
    col = burn(t) * vTint * body;
    vec3 nrm = normalize(vec3(vP + (vec2(n, fine) - .5) * .9, bulge + .15));
    float lit = max(0., dot(nrm, vSun)) * .8 + .05;
    float soot = body * smoothstep(.02, .3, vK) * (1. - vK) * .55 * (1. - smoothstep(.1, .5, t));
    col += vec3(.09, .08, .075) * lit * soot; a = body * (1. - vK) * .72 * smoothstep(1., .75, r);
    col *= smoothstep(1., .8, r);
  } else if (vKind < 1.5) {
    float ang = atan(vP.y, vP.x), rays = pow(abs(sin(ang * 3. + vSeed * 9.)), 18.) * .5 + pow(abs(sin(ang * 5. + vSeed * 31.)), 30.) * .35;
    float f = exp(-r * 7.) * 9. + exp(-r * 3.4) * .3 + rays * exp(-r * 4.) * 1.1;
    col = vTint * f * vHeat * pow(1. - vK, 2.2) * smoothstep(1., .7, r); soft = max(soft, .5);
  } else if (vKind < 2.5) {
    float bulge = sqrt(max(0., 1. - r * r)), n = fbm(vec3(vP * 2.6, vSeed * 53.));
    float body = smoothstep(.1, .75, bulge - .3 + (n - .5) * 1.5 - vK * .35), hot = exp(-vK * 16.);
    col = burn(body * hot * 1.2) * vTint * 1.4 + vTint * exp(-r * 6.) * hot * 8.;
    vec3 nrm = normalize(vec3(vP + (n - .5), bulge + .1));
    a = body * pow(1. - vK, 1.6) * .42; col += vec3(.2, .185, .17) * (max(0., dot(nrm, vSun)) * .75 + .07) * a;
  } else if (vKind < 3.5) {
    float n = fbm(vec3(vP * 4.6, vSeed * 23. + vK)), wisps = smoothstep(.45, .8, n), ring = smoothstep(.35, .97, r + (n - .5) * .3) * smoothstep(1., .9, r);
    col = vTint * ring * wisps * pow(1. - vK, 3.) * vHeat * .35; soft = 1.;
  } else if (vKind > 4.5) {
    float bulge = sqrt(max(0., 1. - r * r)), n = fbm(vec3(vP * 2.3, vSeed * 61. + vAge * .02)), fine = fbm(vec3(vP * 7., vSeed * 19.));
    float body = smoothstep(.12, .95, bulge * 1.1 - .28 + (n - .5) * 1.7 + (fine - .5) * .5 - vK * .3) * smoothstep(1., .7, r);
    a = body * pow(1. - vK, 1.5) * smoothstep(0., .03, vK) * .5; vec3 nrm = normalize(vec3(vP + (vec2(n, fine) - .5) * 1.2, bulge + .1));
    col = vTint * vHeat * (max(0., dot(nrm, vSun) * .75 + .25) + .04) * a;
  } else {
    float n = fbm(vec3(vP * 2.1 + vAge * .3, vSeed * 71.));
    float body = smoothstep(.35, 1., (1. - r) + (n - .5) * 1.1);
    a = body * (1. - vK) * smoothstep(0., .08, vK) * .3; col = vec3(.5, .56, .62) * vTint * a * .55 * vHeat;
  }
  gl_FragColor = vec4(col, a) * soft * close;
}`;

const STREAK_VERT = /* glsl */ `
attribute vec4 aAt, aVel, aTime; attribute vec3 aTint;
uniform float uT; uniform vec2 uSize;
varying vec2 vP; varying vec3 vTint; varying float vZ, vFade;
void main(){
  bool now = aTime.y < 0.; float age = now ? 0. : uT - aTime.x, k = now ? 0. : age / max(aTime.y, 1e-4);
  vP = position.xy; vTint = aTint;
  if (age < 0. || k >= 1.) { gl_Position = vec4(2., 2., 2., 1.); return; }
  float go = aTime.z > 0. ? (1. - exp(-aTime.z * age)) / aTime.z : age, slow = aTime.z > 0. ? exp(-aTime.z * age) : 1.;
  vec3 v = aVel.xyz, dir = normalize(v + vec3(1e-6)), head = aAt.xyz + (now ? vec3(0.) : v * go);
  float len = now ? aAt.w : min(aAt.w * slow, length(v) * age + .01);
  vec4 A = viewMatrix * vec4(head, 1.), B = viewMatrix * vec4(head - dir * len, 1.);
  float nz = -.5 ; if (A.z > nz && B.z > nz) { gl_Position = vec4(2., 2., 2., 1.); return; }
  if (A.z > nz) A = mix(B, A, (nz - B.z) / (A.z - B.z)); if (B.z > nz) B = mix(A, B, (nz - A.z) / (B.z - A.z));
  vec4 a = projectionMatrix * A, b = projectionMatrix * B, m = vP.y > 0. ? a : b;
  vec2 asp = vec2(uSize.x / uSize.y, 1.), d = (a.xy / a.w - b.xy / b.w) * asp; float L = length(d); d = L > 1e-5 ? d / L : vec2(1., 0.);
  float w = aVel.w * projectionMatrix[1][1] / m.w, px = 2.2 / uSize.y, wide = max(w, px); vFade = min(1., w / px + .12) * (now ? 1. : pow(1. - k, aTime.z > 0. ? 1.2 : .25));
  vec2 off = (vec2(-d.y, d.x) * vP.x + d * vP.y * .7) * wide / asp;
  m.xy += off * m.w; vZ = m.w; gl_Position = m;
}`;
const STREAK_FRAG = /* glsl */ `
varying vec2 vP; varying vec3 vTint; varying float vZ, vFade;
${DEPTH}
void main(){
  if (behind() < vZ) discard;
  float x = abs(vP.x), core = exp(-x * x * 26.) * 2.2 + exp(-x * x * 5.) * .42, along = smoothstep(-1., .8, vP.y) * smoothstep(1., .93, vP.y);
  gl_FragColor = vec4(vTint * core * along * vFade * smoothstep(1., .7, x), 0.);
}`;

const JET_VERT = /* glsl */ `
attribute vec4 aAt, aVel, aTime; attribute vec3 aTint;
varying vec2 vP; varying vec3 vTint; varying float vZ, vOpen, vSeed, vEnd;
void main(){
  vP = vec2(position.x, position.y * .5 + .5); vTint = aTint; vOpen = aTime.x; vSeed = aTime.y;
  vec3 A = (viewMatrix * vec4(aAt.xyz, 1.)).xyz, d = (viewMatrix * vec4(aVel.xyz, 0.)).xyz, eye = normalize(-(A + d * aAt.w * .3));
  vec3 side = cross(d, eye); float s = length(side); vEnd = s; side = s > 1e-4 ? side / s : vec3(1., 0., 0.);
  /* Looked at end on it is a disc: the sheet leans over to face the lens. */
  vec3 run = d * aAt.w, flat_ = cross(eye, side); float wide = aVel.w * aTime.x;
  vec3 p = A + run * vP.y + side * vP.x * wide + flat_ * (vP.y - .12) * wide * (1. - s) * -1.2;
  vZ = -p.z; gl_Position = projectionMatrix * vec4(p, 1.);
}`;
const JET_FRAG = /* glsl */ `
varying vec2 vP; varying vec3 vTint; varying float vZ, vOpen, vSeed, vEnd; uniform float uT;
${NOISE}${DEPTH}
void main(){
  if (behind() < vZ - .4) discard;
  float x = vP.y, w = (1. + (vOpen - 1.) * pow(x, .62)) / vOpen, y = abs(vP.x) / w, thin = 1. / (1. + 26. * x * x + 5. * x);
  float stir = .8 + .4 * vnoise(vec3(x * 9. - uT * 26., vP.x * 3., vSeed));
  float bell = exp(-y * y * 2.6) * smoothstep(1., .75, abs(vP.x)) * thin * stir;
  float core = exp(-pow(vP.x * vOpen * 1.5, 2.)) * exp(-x * 9.), cells = exp(-pow(vP.x * vOpen * 2.6, 2.)) * pow(abs(cos(x * 34.)), 10.) * exp(-x * 7.);
  vec3 col = vTint * bell * .55 + mix(vTint, vec3(dot(vTint, vec3(.4))), .6) * (core * 1.5 + cells * .9);
  gl_FragColor = vec4(col * smoothstep(1., .7, x) * smoothstep(0., .015, x), 0.);
}`;

/** Torn plate: three.js's own lit material, moved and turned in the vertex shader. */
function plate(s: Shared) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.55, metalness: 0.65, flatShading: true });
  m.onBeforeCompile = (sh) => {
    sh.uniforms["uT"] = s.uT;
    sh.vertexShader = sh.vertexShader.replace("#include <common>", /* glsl */ `#include <common>
      attribute vec4 aAt, aVel, aTime; attribute vec3 aSize, aTint; uniform float uT; varying float vHot; varying vec3 vTintS, vBox;
      vec3 turn(vec3 v, vec3 ax, float a){ return v * cos(a) + cross(ax, v) * sin(a) + ax * dot(ax, v) * (1. - cos(a)); }`)
      .replace("#include <begin_vertex>", /* glsl */ `float age = uT - aTime.x, k = age / max(aTime.y, 1e-4);
      vec3 ax = normalize(vec3(sin(aAt.w * 91.), cos(aAt.w * 57.), sin(aAt.w * 23. + 1.)));
      vec3 bent = position; float corner = position.x * 3.1 + position.z * 7.7;
      bent.xz *= .35 + 1.1 * fract(sin(corner + aAt.w * 51.) * 91.7); bent.x += .3 * (fract(sin(corner * 1.7 + aAt.w * 17.) * 57.3) - .5); bent.y *= .5 + fract(aAt.w * 13.7 + corner);
      bent.y += (fract(sin(corner * 2.3 + aAt.w * 29.) * 33.1) - .5) * 2.;
      float show = age < 0. || k >= 1. ? 0. : smoothstep(1., .85, k);
      vec3 transformed = turn(bent * aSize, ax, aAt.w * 6.28 + age * aVel.w) * show + aAt.xyz + aVel.xyz * age;
      vHot = aTime.z * exp(-age * .55); vTintS = aTint; vBox = position;`);
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying float vHot; varying vec3 vTintS, vBox;")
      .replace("#include <color_fragment>", "#include <color_fragment>\nfloat grain = fract(sin(dot(floor(vBox * 3.), vec3(12.9, 78.2, 37.7))) * 43758.5); diffuseColor.rgb *= vTintS * (.5 + .3 * grain);")
      .replace("#include <emissivemap_fragment>", "float rim = smoothstep(.22, .5, max(abs(vBox.x), abs(vBox.z))); totalEmissiveRadiance += vec3(1., .3, .06) * vHot * rim * 5. + vec3(1., .75, .4) * pow(vHot, 3.) * rim * 6.;");
  };
  return m;
}

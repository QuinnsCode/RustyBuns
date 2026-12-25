// What a battlefield has in it besides the enemy: a black hole that bends the light of whatever is behind it, clouds
// with lightning walking about inside them, the sun flaring until nobody can see, and mines somebody else left. The
// same places the game's table calls wells, storms and minefields (sim/ground.ts), as a lens would find them.
import * as THREE from "three";
import { rod, V, merge } from "../view/piece.ts";
import { along, chance, type Hazards as Set3, type Mine } from "./staging.ts";
import { NOISE, type Fire, type Shared, type Vec } from "./fx.ts";

/** Each pixel's ray is walked through the hole's pull a step at a time, so the far side of its disc is seen lifted over the
 *  top and folded up from below, and the stars round it are smeared into arcs. Lengths are in shadow radii over 2.6. */
const HOLE_FRAG = /* glsl */ `
varying vec3 vAt; uniform vec3 uEye, uMid, uNorm; uniform float uR, uT; uniform samplerCube uSky;
${NOISE}
vec3 stars(vec3 d){ vec3 q = d * 210., c = floor(q); float h = h13(c); vec3 o = fract(q) - .5 - (vec3(h13(c + 3.), h13(c + 7.), h13(c + 11.)) - .5) * .7; return vec3(.85, .92, 1.) * step(.988, h) * smoothstep(.16, .0, length(o)) * (1. + 5. * pow(fract(h * 977.), 8.)); }
void main(){
  float rs = uR / 2.6; vec3 p = (uEye - uMid) / rs, v = normalize(vAt - uEye); float far = 17.;
  float b = dot(p, v), c = dot(p, p) - far * far, k = b * b - c; if (k < 0.) discard;
  float into = -b - sqrt(k); if (into > 0.) p += v * into;
  vec3 first = v; float h2 = dot(cross(p, v), cross(p, v)); vec3 col = vec3(0.); float clear = 1., least = 1e3; bool fell = false;
  vec3 ax = normalize(cross(uNorm, vec3(.3, .2, .9))), ay = cross(uNorm, ax);
  for (int i = 0; i < 170; i++) {
    float r2 = dot(p, p), r = sqrt(r2); least = min(least, r); if (r < 1.) { fell = true; break; } if (r > far + .5) break;
    float dt = clamp(r * .085, .035, .8); vec3 was = p; v += -1.5 * h2 * p / (r2 * r2 * r) * dt; p += v * dt;
    float s0 = dot(was, uNorm), s1 = dot(p, uNorm);
    if (s0 * s1 < 0.) { vec3 q = mix(was, p, s0 / (s0 - s1)); float d = length(q);
      if (d > 2.7 && d < 12.) { float a = atan(dot(q, ay), dot(q, ax)), turn = a + uT * 5. / pow(d, 1.5);
        float lanes = .55 + .75 * fbm(vec3(d * 3.4, 3., 1.)) , knots = fbm(vec3(cos(turn) * d * .9, sin(turn) * d * .9, d * .7)), fine = fbm(vec3(cos(turn) * d * 2.4, d * 6., sin(turn) * d * 2.4));
        float body = smoothstep(2.7, 3.3, d) * smoothstep(12., 6., d) * lanes * (.25 + knots * 1.25) * (.6 + fine * .8);
        /* The side coming at us is brighter and bluer, the side going away dim and red. */
        vec3 way = normalize(cross(uNorm, q)); float beam = pow(1. / (1. + .62 * dot(way, normalize(v)) / sqrt(d * .33)), 3.);
        float heat = pow(3. / d, 1.1) * beam; vec3 tone = mix(vec3(1., .32, .08), vec3(1., .78, .52), clamp(heat * .9, 0., 1.)); tone = mix(tone, vec3(.86, .93, 1.), clamp(heat - 1., 0., .8));
        float a2 = clamp(body * 1.05, 0., .96); col += clear * tone * heat * body * 3.6; clear *= 1. - a2; } }
  }
  vec3 out_ = normalize(v); float edge = smoothstep(far, far * .62, length(cross((uEye - uMid) / rs, first)));
  vec3 sky = textureCube(uSky, vec3(out_.x, out_.y, out_.z)).rgb + stars(out_);
  if (!fell) { col += clear * sky; col += vec3(1., .86, .66) * smoothstep(.16, .0, abs(least - 1.56)) * clear * .7; } else clear = 0.;
  gl_FragColor = vec4(col, max(edge, 1. - clear) * step(.001, edge + (1. - clear)));
  /* Whatever is behind the disc or the dark is behind it. */
  gl_FragDepth = 1. - clear > .3 ? gl_FragCoord.z : 1.;
}`;

const LIT = 6;
const CLOUD_VERT = /* glsl */ `attribute vec4 aAt; attribute float aSeed; varying vec2 vP; varying vec3 vW; varying float vSeed, vZ, vR;
void main(){ vP = position.xy; vSeed = aSeed; vR = aAt.w; vec4 mv = viewMatrix * vec4(aAt.xyz, 1.); float a = aSeed * 6.283; mv.xy += mat2(cos(a), sin(a), -sin(a), cos(a)) * position.xy * aAt.w; vZ = -mv.z; vW = (inverse(viewMatrix) * mv).xyz; gl_Position = projectionMatrix * mv; }`;
const CLOUD_FRAG = /* glsl */ `varying vec2 vP; varying vec3 vW; varying float vSeed, vZ, vR; uniform vec3 uTint, uBolt, uSun; uniform vec4 uLit[${LIT}]; uniform float uT, uReach; uniform sampler2D uDepth; uniform float uNear, uFar; uniform vec2 uSize;
${NOISE}
float behind(){ float d = texture2D(uDepth, gl_FragCoord.xy / uSize).x * 2. - 1.; return 2. * uNear * uFar / (uFar + uNear - d * (uFar - uNear)); }
void main(){ float r = length(vP); if (r > 1.) discard;
  vec3 q = vW / uReach * 1.5 + vSeed * .3 + uT * .004; float n = fbm(q), m = fbm(q * 3.1 + n * 1.6 + 5.), bulge = sqrt(1. - r * r);
  float body = smoothstep(.34, .95, bulge * .75 + (n - .5) * 1.5 + (m - .5) * .7) * smoothstep(1., .55, r), a = body * .5 * clamp((behind() - vZ) / (vR * .4), 0., 1.) * smoothstep(vR * .3, vR * 1.2, vZ);
  vec3 col = uTint * (.03 + .34 * m * m * m + .16 * max(0., dot(normalize(vec3(vP, bulge)), normalize((viewMatrix * vec4(uSun, 0.)).xyz))));
  for (int i = 0; i < ${LIT}; i++) { vec3 d = vW - uLit[i].xyz; float k = uLit[i].w; if (k > 0.) col += mix(uTint, uBolt, .75) * k * exp(-dot(d, d) / (uReach * uReach * .11)) * (.1 + m * m * 2.6); }
  gl_FragColor = vec4(col * a, a); }`;

type Strike3 = { at: number; from: Vec; to: Vec; k: number; seed: number };
type Storm = NonNullable<Set3["storms"]>[number];
/** When a cloud strikes and where, over a film's length: in threes and fours, then a wait. */
export function strikesOf(s: Storm, seconds = 400): Strike3[] {
  const out: Strike3[] = [], bolt = (at: number, i: number, k: number) => { const p = (n: number): Vec => [s.at[0] + (chance(s.seed * 7 + i, n) - 0.5) * 1.5 * s.spread[0], s.at[1] + (chance(s.seed * 7 + i, n + 1) - 0.5) * 1.5 * s.spread[1], s.at[2] + (chance(s.seed * 7 + i, n + 2) - 0.5) * 1.5 * s.spread[2]]; out.push({ at, from: p(1), to: p(4), k, seed: s.seed * 100 + i }); };
  let t = chance(s.seed, 90) * 2, i = 0;
  while (t < seconds) { for (let n = 1 + Math.floor(chance(s.seed + i, 91) * 3); n > 0; n--, i++) bolt(t + n * 0.16, i, 0.5 + chance(i, 92) * 0.7); t += (1.1 + chance(s.seed + i, 93) * 3.4) * (s.calm ?? 1); }
  for (const [n, b] of (s.strikes ?? []).entries()) for (const again of [0, 0.15, 0.42]) out.push({ ...b, at: b.at + again, k: 1.5 - again, seed: s.seed * 100 + 5000 + n * 3 + Math.round(again * 9) });
  return out.sort((a, b) => a.at - b.at);
}
const flash = (age: number) => (age < 0 || age > 0.55 ? 0 : Math.exp(-age * 7) * (0.55 + 0.45 * Math.abs(Math.sin(age * 61))));

class Cloud {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  readonly strikes: Strike3[];
  private lit = Array.from({ length: LIT }, () => new THREE.Vector4());
  private puffs: { at: Vec; r: number; seed: number }[];
  private place: THREE.InstancedBufferAttribute;
  private seeds: THREE.InstancedBufferAttribute;
  constructor(readonly storm: Storm, shared: Shared) {
    const { at, spread, count, size, seed } = storm, geo = new THREE.InstancedBufferGeometry(), quad = new THREE.PlaneGeometry(2, 2);
    this.strikes = strikesOf(storm);
    this.puffs = Array.from({ length: count }, (_, i) => { const u = chance(seed + i, 1) * 2 - 1, a = chance(seed + i, 2) * 6.283, r = Math.cbrt(chance(seed + i, 3)), c = Math.sqrt(1 - u * u) * r; return { at: [at[0] + Math.cos(a) * c * spread[0], at[1] + u * r * spread[1], at[2] + Math.sin(a) * c * spread[2]], r: size * (0.6 + chance(seed + i, 4) * 0.9), seed: chance(seed + i, 5) }; });
    geo.index = quad.index; geo.setAttribute("position", quad.getAttribute("position"));
    geo.setAttribute("aAt", this.place = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4)); geo.setAttribute("aSeed", this.seeds = new THREE.InstancedBufferAttribute(new Float32Array(count), 1)); geo.instanceCount = count;
    this.mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { ...shared, uTint: { value: new THREE.Color(storm.tint) }, uBolt: { value: new THREE.Color(storm.bolt).multiplyScalar(3) }, uLit: { value: this.lit }, uReach: { value: Math.max(...spread) } }, vertexShader: CLOUD_VERT, fragmentShader: CLOUD_FRAG }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = -1;
  }
  at(t: number, eye: THREE.Vector3) {
    // Far ones first, or they show through near ones.
    const far = (p: Vec) => (p[0] - eye.x) ** 2 + (p[1] - eye.y) ** 2 + (p[2] - eye.z) ** 2;
    this.puffs.sort((a, b) => far(b.at) - far(a.at)).forEach((p, i) => { this.place.setXYZW(i, ...p.at, p.r); this.seeds.setX(i, p.seed); });
    this.place.needsUpdate = true; this.seeds.needsUpdate = true;
    const on = this.strikes.filter((s) => t >= s.at && t < s.at + 0.55).slice(-LIT);
    this.lit.forEach((l, i) => { const s = on[i]; l.set(...(s ? [(s.from[0] + s.to[0]) / 2, (s.from[1] + s.to[1]) / 2, (s.from[2] + s.to[2]) / 2] as const : [0, 0, 0] as const), s ? s.k * flash(t - s.at) * 1.7 : 0); });
  }
  bolts(t: number, fire: Fire) { for (const s of this.strikes) if (t >= s.at && t < s.at + 0.55) this.bolt(s, t, fire); }
  /** A bolt: a line broken in half and shoved aside, over and over, with a few limbs. It is only there while it is struck. */
  private bolt(s: Strike3, t: number, fire: Fire) {
    const k = flash(t - s.at) * s.k;
    if (k < 0.06) return;
    let n = s.seed + Math.floor((t - s.at) * 24) * 0.37;
    const size = Math.max(...this.storm.spread), run = (a: Vec, b: Vec, deep: number, wide: number, glow: number) => {
      if (!deep) { fire.trail(b, [a[0] - b[0], a[1] - b[1], a[2] - b[2]], wide * size * 0.0024, this.storm.bolt, glow * 7 * k); return; }
      const off = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) * 0.17, r = (q: number) => (chance((n += 1.7), q) - 0.5) * 2 * off, m: Vec = [(a[0] + b[0]) / 2 + r(1), (a[1] + b[1]) / 2 + r(2), (a[2] + b[2]) / 2 + r(3)];
      run(a, m, deep - 1, wide, glow); run(m, b, deep - 1, wide, glow);
      if (deep > 2 && chance(n, 5) < 0.55) run(m, [m[0] + r(6) * 2.4, m[1] + r(7) * 2.4, m[2] + r(8) * 2.4], deep - 2, wide * 0.5, glow * 0.45);
    };
    run(s.from, s.to, 6, 1, 1);
  }
}

const mineAt = (m: Mine, t: number): Vec => (m.path ? along(m.path, t) : [m.at[0] + (m.vel?.[0] ?? 0) * t, m.at[1] + (m.vel?.[1] ?? 0) * t, m.at[2] + (m.vel?.[2] ?? 0) * t]);

/** Everything dangerous on one stage. */
export class Dangers {
  readonly solid = new THREE.Group();
  private hole: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial> | null = null;
  private clouds: Cloud[];
  private mines: THREE.InstancedMesh | null = null;
  private d = new THREE.Object3D();
  constructor(readonly set: Set3, private fire: Fire, sky: THREE.CubeTexture) {
    this.clouds = (set.storms ?? []).map((s) => new Cloud(s, fire.shared));
    for (const c of this.clouds) fire.scene.add(c.mesh);
    if (set.hole) {
      const { at, r, tilt = [0.32, 0, 0.12] } = set.hole;
      this.hole = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ transparent: true, uniforms: { uEye: { value: new THREE.Vector3() }, uMid: { value: new THREE.Vector3(...at) }, uNorm: { value: new THREE.Vector3(0, 1, 0).applyEuler(new THREE.Euler(...tilt)) }, uR: { value: r }, uT: fire.shared.uT, uSky: { value: sky } }, vertexShader: "varying vec3 vAt; void main(){ vec4 w = modelMatrix * vec4(position, 1.); vAt = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }", fragmentShader: HOLE_FRAG }));
      this.hole.position.set(...at); this.hole.scale.setScalar(r * 14.5); this.hole.frustumCulled = false; this.hole.renderOrder = -1; this.solid.add(this.hole);
    }
    if (set.mines?.length) {
      const horns = Array.from({ length: 14 }, (_, i) => { const u = 1 - ((i + 0.5) / 14) * 2, a = i * 2.4, s = Math.sqrt(1 - u * u), w = V(Math.cos(a) * s, u, Math.sin(a) * s); return rod(w.clone().multiplyScalar(1.9), w.clone().multiplyScalar(2.9), 0.16, 7); });
      const geo = merge([new THREE.IcosahedronGeometry(2, 3), new THREE.TorusGeometry(2.04, 0.13, 6, 40).rotateX(Math.PI / 2), new THREE.CylinderGeometry(0.62, 0.62, 0.5, 14).translate(0, 2.05, 0), ...horns]);
      const m = this.mines = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ color: 0x4a4038, roughness: 0.75, metalness: 0.55, flatShading: true }), set.mines.length);
      m.castShadow = m.receiveShadow = true; m.frustumCulled = false; this.solid.add(m);
    }
  }
  at(t: number, eye: THREE.Vector3, face: THREE.Quaternion) {
    if (this.hole) { this.hole.quaternion.copy(face); this.hole.material.uniforms["uEye"]!.value.copy(eye); }
    for (const c of this.clouds) c.at(t, eye);
  }
  /** Its lamps and its bolts, which are lines of fire: drawn before the frame's fire is sent. */
  lines(t: number) {
    for (const c of this.clouds) c.bolts(t, this.fire);
    this.set.mines?.forEach((m, i) => {
      const [x, y, z] = mineAt(m, t), there = t < (m.gone ?? Infinity), awake = t - (m.wakes ?? Infinity);
      this.d.position.set(x, y, z); this.d.rotation.set(t * 0.05 + i, t * 0.11 + i * 2, 0); this.d.scale.setScalar(there ? 1 : 0); this.d.updateMatrix(); this.mines!.setMatrixAt(i, this.d.matrix);
      if (!there) return;
      // Asleep, a lamp every three seconds. Awake it is quick, and quicker.
      const every = awake > 0 ? Math.max(0.24, 1.1 - awake * 0.05) : 3 + chance(i, 7), k = ((t + chance(i, 8) * 3) % every) / every, on = k < (awake > 0 ? 0.35 : 0.08) ? 1 : 0;
      if (on) { const up = V(0, 2.5, 0).applyEuler(this.d.rotation); this.fire.trail([x + up.x, y + up.y, z + up.z], [0.01, 0, 0], 0.7, 0xff2414, 26); this.fire.trail([x + up.x, y + up.y, z + up.z], [0.01, 0, 0], 2.1, 0xff2414, 0.7); }
    });
    if (this.mines) this.mines.instanceMatrix.needsUpdate = true;
  }
  /** How hard the sun is flaring, 0 to 1 and over. */
  flare(t: number) { let k = 0; for (const f of this.set.flares ?? []) { const on = t - f.at; if (on > 0) k = Math.max(k, f.k * Math.min(1, on / f.rise) ** 2 * (on < f.rise + f.hold ? 1 : Math.exp(-(on - f.rise - f.hold) * 0.6)) * (0.93 + 0.07 * Math.sin(t * 13) * Math.sin(t * 5.1))); } return k; }
  /** Its lightning as light on the hulls: laid down with the rest of the fire. */
  lay() { for (const c of this.clouds) for (const s of c.strikes) this.fire.lamp({ at: [(s.from[0] + s.to[0]) / 2, (s.from[1] + s.to[1]) / 2, (s.from[2] + s.to[2]) / 2], born: s.at, life: 0.5, peak: 1.6 * s.k, reach: Math.max(...c.storm.spread) * 0.5, tint: c.storm.bolt }); }
  dispose() { for (const c of this.clouds) { this.fire.scene.remove(c.mesh); c.mesh.geometry.dispose(); c.mesh.material.dispose(); } this.hole?.material.dispose(); this.mines?.dispose(); }
}

// A ship's shield: a soft skin standing well off the hull. Nobody sees it until something pushes on it. Then it gives,
// deep and slow, and the blow goes round it as a long wave, bending the light of whatever is behind.
import * as THREE from "three";
import { NOISE, type Shared, type Vec } from "./fx.ts";
import type { Strike } from "./staging.ts";

const MOST = 10;
/** How far out it stands, along, up and across, for half a ship's size. */
export const standsOff = (half: Vec): Vec => { const off = Math.min(100, half[0] * 0.8); return [half[0] + off, half[1] + off, half[2] + off]; };

/** Where the skin is, for a way out from the middle. Both shaders ask: the mesh for its place, each pixel for its slope. */
const SKIN = /* glsl */ `
#ifdef SOFT
#define PICK(soft, firm) (soft)
#else
#define PICK(soft, firm) (firm)
#endif
uniform float uT, uLoad, uFell, uDeep; uniform vec3 uR; uniform vec4 uHit[${MOST}]; uniform vec3 uWhen[${MOST}];
/* A place pushed in for a while and let go: it gives, comes back too far, and swings itself still. */
float give(float a, float hold){ if (a < 0.) return 0.; float held = 1. - exp(-min(a, hold) * 1.5); if (a < hold) return held * (1. + .09 * sin(a * 5.)); a -= hold; return held * exp(-a * .5) * cos(a * 2.3); }
/* Rings running out from the place for as long as it is pressed, like water under a hose, and dying away after. */
float rings(float a, float hold, float far){ float here = a - far / (uDeep * 2.6); if (here < 0.) return 0.; return (sin(here * 13.) + .4 * sin(here * 21. + 1.)) * smoothstep(0., .5, here) * exp(-max(0., here - hold) * .8) * exp(-far / (uDeep * 4.2)) * smoothstep(0., uDeep * .5, far); }
/* Something narrow went through it: a dimple no wider than a hand, and then the skin leaps back out after it in a spike and drops. */
float spike(float a, float far){ if (a < 0.) return 0.; float w = uDeep * .2; return uDeep * (1.1 * exp(-a * 7.) * exp(-far * far / (2. * w * w)) - 1.7 * smoothstep(.12, .4, a) * exp(-max(0., a - .4) * 2.6) * exp(-far * far / (w * w * .8))) + uDeep * .05 * sin(far / (uDeep * .16) - a * 9.) * exp(-a * 1.5) * exp(-far / (uDeep * .9)) * smoothstep(0., .1, a); }
float push(vec3 d){
  float h = 0., fine = 0.; vec3 p = d * uR;
  for (int i = 0; i < ${MOST}; i++) { float k = uHit[i].w; if (k <= 0.) continue; float far = length(p - uHit[i].xyz * uR); if (uWhen[i].z > .5) { fine += k * spike(uT - uWhen[i].x, far); continue; } h += k * uDeep * give(uT - uWhen[i].x - far / (uDeep * 1.9), uWhen[i].y) * exp(-far / (uDeep * 3.1)); fine += PICK(0., 1.) * min(k, 1.) * uDeep * .035 * rings(uT - uWhen[i].x, uWhen[i].y, far); }
  /* Each blow gives as deep as it is strong; many at once can't fold her skin through the hull,
     nor, letting go together, throw it out into a second bubble. */
  float most = uDeep * (h > 0. ? 1.7 : .7); h = PICK(h, most * tanh(h / most)) + fine;
  if (uFell > 0.) h += uDeep * .3 * sin(d.x * 5. + d.y * 2. - uFell * 2.2) * (1. - exp(-uFell * 2.)) + uFell * uDeep * .5;
  return h + uLoad * uDeep * .16 * sin(d.x * 3.4 + uT * 1.9) * sin(d.z * 2.6 - uT * 1.3);
}
vec3 out3(vec3 d){ return d * uR - normalize(d / uR) * push(d); }`;
const VERT = /* glsl */ `${SKIN}
uniform vec2 uTuned; varying vec3 vD, vRest, vEye; varying float vZ, vShown, vTouch, vIn;
void main(){
  vec3 d = normalize(position), p = out3(d), rest = normalize(d / uR);
  float stirred = 0., touch = 0.;
  for (int i = 0; i < ${MOST}; i++) { float k = uHit[i].w; if (k <= 0.) continue; float age = uT - uWhen[i].x, far = length(d * uR - uHit[i].xyz * uR), here = age - far / (uDeep * 1.9); if (here < 0.) continue;
    if (uWhen[i].z > .5) { float near = exp(-far * far / (uDeep * uDeep * 1.4)) * exp(-age * .9); stirred += k * near; touch += k * exp(-far * far / (uDeep * uDeep * .05)) * exp(-age * 5.); continue; }
    float after = max(0., here - uWhen[i].y); stirred += min(1., k) * smoothstep(0., .5, here) * exp(-after * .55) * exp(-far * far / (uDeep * uDeep * PICK(9., 20.))); touch += min(1.2, k) * PICK(smoothstep(0., .1, age), smoothstep(0., .45, here)) * exp(-max(0., age - uWhen[i].y) * 2.6) * exp(-far * far / (uDeep * uDeep * .5)); }
  float side = exp(-pow((d.z * uTuned.y + 1. - uTuned.x * .5) * 2.2, 2.)) * step(uTuned.x, 6.);
  vShown = clamp(stirred + side * .1, 0., 1.); vTouch = touch;
  if (uFell > 0.) { vShown = max(vShown * .6, .26 * smoothstep(.0, .3, uFell)) * exp(-uFell * 1.1); vTouch *= exp(-uFell * 3.); }
  vD = d; vRest = normalMatrix * rest;
  vec3 lens = (inverse(modelViewMatrix) * vec4(0., 0., 0., 1.)).xyz / uR; vIn = step(dot(lens, lens), 1.);
  vec4 mv = modelViewMatrix * vec4(p, 1.); vEye = -mv.xyz; vZ = -mv.z; gl_Position = projectionMatrix * mv;
}`;
const FRAG = /* glsl */ `${SKIN}
uniform sampler2D uDepth, uSolid; uniform float uNear, uFar; uniform vec2 uSize; uniform vec3 uSun; uniform mat3 normalMatrix;
varying vec3 vD, vRest, vEye; varying float vZ, vShown, vTouch, vIn;
${NOISE}
float behind(vec2 uv){ float d = texture2D(uDepth, uv).x * 2. - 1.; return 2. * uNear * uFar / (uFar + uNear - d * (uFar - uNear)); }
void main(){
  vec2 uv = gl_FragCoord.xy / uSize; float deep = behind(uv);
  if (deep < vZ || vShown < .004) discard;
  vec3 d = normalize(vD), across = normalize(abs(d.y) < .9 ? cross(d, vec3(0., 1., 0.)) : cross(d, vec3(1., 0., 0.))), along = cross(d, across), p = out3(d);
  vec3 n = normalize(normalMatrix * cross(out3(normalize(d + across * .03)) - p, out3(normalize(d + along * .03)) - p)); if (dot(n, vRest) < 0.) n = -n;
  vec3 eye = normalize(vEye); bool front = vIn > .5 || dot(normalize(vRest), eye) > 0.;
  vec3 bent = n - normalize(vRest); float tilt = length(bent), seen = vShown * smoothstep(0., 12., deep - vZ);
  float rim = pow(1. - abs(dot(n, eye)), 2.6), sun = pow(max(0., dot(n, normalize(normalize((viewMatrix * vec4(uSun, 0.)).xyz) + eye))), 22.);
  vec3 cool = mix(vec3(PICK(.3, .25), .55, 1.), vec3(1., .5, .22), uLoad * PICK(.6, .35));
  vec3 col = cool * seen * (rim * .3 * seen + smoothstep(.02, .5, tilt) * PICK(.16, .12) + .012) + vec3(.8, .9, 1.) * sun * seen * smoothstep(.02, .3, tilt) * PICK(.16, .5) + mix(cool, vec3(1.), .45) * vTouch * vTouch * .5;
  float a = 0.;
  /* What is behind it, seen through a bent pane. */
  if (front) { vec2 off = bent.xy * .075 * seen; vec2 to = uv + off; if (behind(to) < vZ) to = uv; a = smoothstep(.0, .1, tilt * seen); col += min(texture2D(uSolid, to).rgb, vec3(PICK(30., 4.))) * a; }
  else col *= .55;
  gl_FragColor = vec4(col, a);
}`;

let ball: THREE.BufferGeometry | null = null;
export class Shield {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private hits = Array.from({ length: MOST }, () => new THREE.Vector4());
  private when = Array.from({ length: MOST }, () => new THREE.Vector3(1e9, 0, 0));
  /** `soft`: one wide dent and no rings (Staging.softShields). */
  constructor(shared: Shared, half: Vec, private soft = false) {
    const r = standsOff(half);
    this.mesh = new THREE.Mesh((ball ??= new THREE.SphereGeometry(1, 144, 96)), new THREE.ShaderMaterial({
      defines: soft ? { SOFT: "" } : {},
      side: THREE.DoubleSide, transparent: true, depthWrite: false, depthTest: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      uniforms: { ...shared, uR: { value: new THREE.Vector3(...r) }, uDeep: { value: Math.min(r[1] * 0.32, 34) }, uHit: { value: this.hits }, uWhen: { value: this.when }, uLoad: { value: 0 }, uFell: { value: 0 }, uTuned: { value: new THREE.Vector2(1e9, 1) } }, vertexShader: VERT, fragmentShader: FRAG,
    }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 0;
  }
  /** As it is at second `t` round a ship at `root`: what has struck it, how near its end it is (0 to 1), and for how long it has been down. */
  at(root: THREE.Object3D, strikes: readonly Strike[], t: number, load: number, fell: number, tuned?: { at: number; to: 1 | -1 }) {
    this.mesh.visible = root.visible && fell < 5;
    this.mesh.position.copy(root.position); this.mesh.quaternion.copy(root.quaternion);
    const on = strikes.filter((k) => !(this.soft && k.through) && k.at <= t && t - k.at - (k.hold ?? 0) < 9).slice(-MOST), u = this.mesh.material.uniforms;
    this.hits.forEach((h, i) => { const k = on[i]; h.set(...((this.soft ? undefined : k?.now?.(t)) ?? k?.where ?? [0, 0, 0]), k?.size ?? 0); this.when[i]!.set(k?.at ?? 1e9, k?.hold ?? 0, k?.through ? 1 : 0); });
    u["uLoad"]!.value = load; u["uFell"]!.value = Math.max(0, fell); u["uTuned"]!.value.set(tuned ? t - tuned.at : 1e9, tuned?.to ?? 1);
  }
}

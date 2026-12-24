// Asteroids and shields for the war stage: a few lumpy shapes, used many times over, and a skin of light.
import * as THREE from "three";
import { NOISE } from "./fx.ts";
import { chance } from "./staging.ts";

/** How far a rock's skin stands out along `d`, about 1: big lumps, smaller lumps, and round bites taken out of it. */
function skin(d: THREE.Vector3, seed: number): { r: number; bite: number } {
  let r = 1, bite = 0;
  for (let i = 0; i < 7; i++) {
    const f = 1.1 + i * 0.9, a = 0.17 / (1 + i * 0.75);
    r += a * Math.sin(d.x * f + chance(seed, i) * 6.3 + d.y * 1.3) * Math.cos(d.y * f * 1.1 + chance(seed, i + 9) * 6.3 - d.z) * Math.cos(d.z * f * 0.9 + chance(seed, i + 19) * 6.3) * 1.6;
  }
  for (let i = 0; i < 15; i++) {
    const u = chance(seed, i + 40) * 2 - 1, w = chance(seed, i + 60) * 6.283, s = Math.sqrt(1 - u * u), size = 0.12 + chance(seed, i + 80) ** 2 * 0.42;
    const k = Math.hypot(d.x - s * Math.cos(w), d.y - u, d.z - s * Math.sin(w)) / size;
    if (k < 1.25) { const dip = k < 1 ? -(1 - k * k) * size * 0.34 : Math.sin((1.25 - k) * 12.5) * size * 0.05; r += dip; bite = Math.max(bite, k < 1 ? 1 - k : 0); }
  }
  // Fine grit, so its edge is never a clean curve.
  for (let i = 0; i < 4; i++) { const f = 13 + i * 9; r += (0.012 / (1 + i * 0.5)) * Math.sin(d.x * f + i) * Math.sin(d.y * f * 1.2 + i * 2) * Math.sin(d.z * f * 0.9 + i * 3); }
  return { r, bite };
}
let made: THREE.BufferGeometry[] | null = null;
export function rockShapes(): readonly THREE.BufferGeometry[] {
  return (made ??= [0, 1, 2, 3, 4].map((seed) => {
    const g = new THREE.IcosahedronGeometry(1, 34), at = g.getAttribute("position"), v = new THREE.Vector3(), tint = new Float32Array(at.count * 3), normal = new Float32Array(at.count * 3), c = new THREE.Color();
    const long = [1, 0.62 + chance(seed, 1) * 0.3, 0.7 + chance(seed, 2) * 0.3] as const, a = new THREE.Vector3(), b = new THREE.Vector3(), p = new THREE.Vector3(), q = new THREE.Vector3(), up = new THREE.Vector3();
    const place = (d: THREE.Vector3, out: THREE.Vector3) => out.copy(d).multiplyScalar(skin(d, seed).r).multiply(up.set(...long));
    const d2 = new THREE.Vector3(), o = new THREE.Vector3();
    for (let i = 0; i < at.count; i++) {
      v.fromBufferAttribute(at, i).normalize();
      // The way its skin faces, from two points a step away, so no seams show.
      a.set(v.y, v.z, -v.x).cross(v).normalize(); b.crossVectors(v, a);
      const { bite } = skin(v, seed); place(v, o);
      place(d2.copy(v).addScaledVector(a, 0.012).normalize(), p).sub(o); place(d2.copy(v).addScaledVector(b, 0.012).normalize(), q).sub(o);
      p.cross(q).normalize(); if (p.dot(v) < 0) p.negate();
      p.toArray(normal, i * 3); at.setXYZ(i, o.x, o.y, o.z);
      c.setHSL(0.06 + chance(seed, 5) * 0.03, 0.12, 0.2 + chance(seed, 6) * 0.06 - bite * 0.07).toArray(tint, i * 3);
    }
    g.setAttribute("normal", new THREE.BufferAttribute(normal, 3)); g.setAttribute("color", new THREE.BufferAttribute(tint, 3));
    return g;
  }));
}

export const shieldMaterial = () => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  uniforms: { uT: { value: 0 }, uLeft: { value: 9 }, uFailing: { value: 5 } },
  vertexShader: "varying vec3 vN, vV, vO; void main(){ vO = position; vec4 p = modelViewMatrix * vec4(position, 1.); vN = normalize(normalMatrix * normal); vV = normalize(-p.xyz); gl_Position = projectionMatrix * p; }",
  fragmentShader: /* glsl */ `
varying vec3 vN, vV, vO; uniform float uT, uLeft, uFailing;
${NOISE}
void main(){
  float rim = pow(1. - abs(dot(normalize(vN), normalize(vV))), 2.6), bad = 1. - clamp(uLeft / uFailing, 0., 1.), gone = clamp(-uLeft / .5, 0., 1.);
  float cloud = fbm(vO * 3.2 + vec3(uT * .35, 0., 0.)), cells = smoothstep(.35, .7, fbm(vO * 9. - uT * .2));
  float cut = mix(1., step(.38 + bad * .3, fract(sin(floor(uT * 13.) * 12.9) * 4375.5)) * .8 + .25, bad);
  float torn = smoothstep(bad * .75 - .15, bad * .75 + .12, cloud);
  vec3 c = mix(vec3(.25, .6, 1.), vec3(1., .42, .16), bad) * (rim * .26 + rim * rim * cells * .7 + bad * torn * cells * .1);
  gl_FragColor = vec4(c * cut * torn * (1. - gone) * (1. + bad * .8), 1.); }`,
});

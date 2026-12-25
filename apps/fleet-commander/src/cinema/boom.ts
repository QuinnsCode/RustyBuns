// A shot you see only by what it does to the light: a knot of pressure thrown out of a long gun, wobbling like jelly, with
// rings running after it and rings left hanging where it has been. Nothing in it burns. It bends whatever is behind it.
import * as THREE from "three";
import type { Shared, Vec } from "./fx.ts";

/** One on its way: from the gun's mouth to what it strikes. */
export type Boom = { from: Vec; to: Vec; born: number; ends: number; size: number; /** A shield took it, and does its own rippling. */ held?: boolean };
const MOST = 160;
const VERT = /* glsl */ `
uniform float uT; attribute vec4 aRing; varying vec3 vN, vEye; varying float vZ, vK;
/* aRing: how wide, how thick, how strong, and its own number. Round the ring by a, round its thickness by b. */
vec3 skin(float a, float b){
  float s = aRing.w * 2.4, wide = aRing.x * (1. + .06 * sin(a * 3. + uT * 7. + s) + .025 * sin(a * 5. - uT * 11. + s * 2.)), thick = aRing.y * (1. + .2 * sin(a * 4. + uT * 13. - s));
  float r = wide + thick * cos(b); return vec3(thick * sin(b) + aRing.x * .08 * sin(a * 2. - uT * 8. + s), r * cos(a), r * sin(a));
}
void main(){
  float a = uv.x * 6.28318, b = uv.y * 6.28318, e = .02; vec3 p = skin(a, b), n = cross(skin(a, b + e) - p, skin(a + e, b) - p), out1 = p - vec3(0., cos(a), sin(a)) * aRing.x;
  if (dot(n, out1) < 0.) n = -n;
  mat4 m = modelViewMatrix * instanceMatrix; vec4 at = m * vec4(p, 1.);
  vN = mat3(m) * n; vEye = -at.xyz; vZ = -at.z; vK = aRing.z; gl_Position = projectionMatrix * at;
}`;
const FRAG = /* glsl */ `
uniform sampler2D uDepth, uSolid; uniform float uNear, uFar, uRoom; uniform vec2 uSize; varying vec3 vN, vEye; varying float vZ, vK;
float behind(vec2 uv){ float d = texture2D(uDepth, uv).x * 2. - 1.; return 2. * uNear * uFar / (uFar + uNear - d * (uFar - uNear)); }
void main(){
  vec2 uv = gl_FragCoord.xy / uSize; if (vK < .004 || vZ < uRoom || behind(uv) < vZ) discard;
  vec3 n = normalize(vN), eye = normalize(vEye); float face = abs(dot(n, eye)), rim = pow(1. - min(1., face), 2.2), soft = smoothstep(.02, .75, face);
  vec2 to = uv + n.xy * .11 * vK; if (behind(to) < vZ) to = uv;
  float a = soft * min(1., vK * 1.6);
  gl_FragColor = vec4(min(texture2D(uSolid, to).rgb, vec3(4.)) * a * (1. + .3 * soft * vK) + mix(vec3(.62, .8, 1.), vec3(1., .74, .46), .35) * rim * soft * .55 * vK, a);
}`;

/** Every one in the air at a second, as rings. */
export class Booms {
  readonly mesh: THREE.InstancedMesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private ring = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 4), 4);
  private d = new THREE.Object3D();
  private n = 0;
  constructor(shared: Shared) {
    const geo = new THREE.TorusGeometry(1, 0.2, 14, 84); geo.setAttribute("aRing", this.ring);
    this.mesh = new THREE.InstancedMesh(geo, new THREE.ShaderMaterial({ side: THREE.DoubleSide, transparent: true, depthWrite: false, depthTest: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { ...shared }, vertexShader: VERT, fragmentShader: FRAG }), MOST);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 1;
  }
  private put(at: THREE.Vector3, wide: number, thick: number, k: number, own: number) {
    if (this.n >= MOST || k <= 0.004) return;
    this.d.position.copy(at); this.d.updateMatrix(); this.mesh.setMatrixAt(this.n, this.d.matrix); this.ring.setXYZW(this.n++, wide, thick, k, own);
  }
  at(all: readonly Boom[], t: number) {
    this.n = 0;
    const from = new THREE.Vector3(), way = new THREE.Vector3(), p = new THREE.Vector3(), x = new THREE.Vector3(1, 0, 0);
    for (const [i, b] of all.entries()) {
      const age = t - b.born, long = b.ends - b.born;
      if (age < 0 || age > long + 3) continue;
      from.set(...b.from); way.set(...b.to).sub(from); const far = way.length() || 1; way.divideScalar(far); this.d.quaternion.setFromUnitVectors(x, way);
      const R = 13 * b.size, spot = (s: number) => p.copy(from).addScaledVector(way, s), head = (age / long) * far;
      if (age < long) {
        const up = Math.min(1, age / 0.25);
        this.put(spot(head), R * 0.2, R * 0.62, 0.8 * up, i);
        for (let k = 1; k < 5; k++) { const s = head - k * R * (1.5 + k * 0.5); if (s > 0) this.put(spot(s), R * (0.55 + k * 0.5), R * (0.2 + k * 0.03), (0.62 - k * 0.11) * up, i + k * 0.37); }
      }
      // Left hanging where it went by, spreading and thinning.
      for (let s = Math.max(1, Math.ceil((age - 1.3) / 0.07)); s * 0.07 < Math.min(age, long); s++) { const old = age - s * 0.07, k = 1 - old / 1.3; if (k > 0) this.put(spot((s * 0.07 / long) * far), R * (2.6 + old * 2.4), R * 0.24 * (0.3 + k), 0.16 * k * k, i + s * 0.2); }
      // Off the mouth of the gun, and round what it hits.
      for (let k = 0; k < 4; k++) { const old = age - k * 0.12, fade = 1 - old / 1.5; if (old > 0 && fade > 0) this.put(spot(3 + k * 5), R * (0.5 + old * (3.4 - k * 0.6)), R * 0.42, fade * 0.9, k); }
      if (!b.held) for (let k = 0; k < 4; k++) { const old = age - long - k * 0.22, fade = 1 - old / 2; if (old > 0 && fade > 0) this.put(spot(far - 2), R * (0.5 + old * 6), R * (0.12 + old * 0.55), 0.8 * fade * fade, k + 5); }
    }
    this.mesh.count = this.n; this.mesh.visible = this.n > 0; this.mesh.instanceMatrix.needsUpdate = true; this.ring.needsUpdate = true;
  }
  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.mesh.dispose(); }
}

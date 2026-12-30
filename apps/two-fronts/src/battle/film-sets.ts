// The flames of the opening film's fire. The rest of what its cast stands on is in ../film/sets.ts.
import * as THREE from "three";

/** A fire's flames: tongues that taper from white-hot to red and lick upwards. `userData.lick(t)` moves them. */
export function flames() {
  const g = new THREE.Group(), tongues: { m: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>; h: number; i: number }[] = [];
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { t: { value: 0 } },
    vertexShader: `uniform float t; varying vec2 vU; varying float vS; void main() { vU = uv; vec4 o = modelMatrix * vec4(0.0, 0.0, 0.0, 1.0); vS = o.x * 9.0 + o.z * 5.0; vec3 p = position; float k = uv.y * uv.y; p.x += k * 0.13 * sin(t * 7.0 + vS + uv.y * 4.0); p.z += k * 0.1 * cos(t * 6.0 + vS * 1.7); gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }`,
    fragmentShader: `uniform float t; varying vec2 vU; varying float vS; void main() { float y = vU.y, w = 0.5 * pow(1.0 - y, 0.75) * smoothstep(-0.12, 0.2, y); float x = abs(vU.x - 0.5 + 0.05 * sin(y * 11.0 - t * 9.0 + vS)); float a = 1.0 - smoothstep(w * 0.35, w, x); float hot = clamp(1.25 - y * 1.25 - x * 2.2, 0.0, 1.0); vec3 c = mix(vec3(0.85, 0.1, 0.01), vec3(1.0, 0.42, 0.06), smoothstep(0.0, 0.45, hot)); c = mix(c, vec3(1.0, 0.85, 0.45), smoothstep(0.45, 1.0, hot)); gl_FragColor = vec4(c * a * 0.85, 1.0); }`,
  });
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4, d = i ? 0.1 + (i % 3) * 0.09 : 0, h = i ? 0.75 + ((i * 7) % 5) * 0.12 : 1.35;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(i ? 0.42 : 0.62, 1, 1, 12).translate(0, 0.5, 0), mat);
    m.position.set(Math.cos(a) * d, 0, Math.sin(a) * d), m.rotation.y = i ? Math.sin(i * 5) * 0.7 : 0;
    g.add(m), tongues.push({ m, h, i });
  }
  g.userData.lick = (t: number) => {
    mat.uniforms.t!.value = t;
    for (const { m, h, i } of tongues) m.scale.y = h * (1 + 0.16 * Math.sin(t * 11 + i * 2.1));
  };
  return g;
}

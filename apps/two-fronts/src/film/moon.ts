// Doren from orbit for a close lens: forest, rivers and bare ridges worked out per pixel, weather over it that throws its
// shade on the ground, one storm wound up on its face, and night coming round the edge.
import * as THREE from "three";
import { NOISE } from "./surface.ts";

/** Dresses a globe. `eye` is where the storm sits, as a direction in the globe's own frame; both directions are unit. */
export function moon(sun: THREE.Vector3, eye: THREE.Vector3) {
  return new THREE.ShaderMaterial({
    uniforms: { t: { value: 0 }, sun: { value: sun }, eye: { value: eye } },
    vertexShader: `varying vec3 vP; varying vec3 vW; varying vec3 vV; void main() { vP = normalize(position); vW = normalize(mat3(modelMatrix) * position); vec4 w = modelMatrix * vec4(position, 1.0); vV = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform float t; uniform vec3 sun; uniform vec3 eye; varying vec3 vP; varying vec3 vW; varying vec3 vV; ${NOISE}
      vec3 spin(vec3 p, vec3 k, float a) { return p * cos(a) + cross(k, p) * sin(a) + k * dot(k, p) * (1.0 - cos(a)); }
      float cloud(vec3 p) {
        float d = acos(clamp(dot(p, eye), -1.0, 1.0)), near = smoothstep(0.62, 0.05, d);
        vec3 q = spin(p, eye, near * near * 5.2 / (d * 3.0 + 0.32) + t * 0.05 * near);
        vec3 w = q * 3.2 + vec3(fbm(q * 4.0 + t * 0.012), fbm(q * 4.0 + 5.0), fbm(q * 4.0 + 9.0)) * 1.3;
        float c = smoothstep(0.43, 0.74, fbm(w) * 0.66 + fbm(w * 5.0) * 0.26 + fbm(w * 19.0) * 0.1);
        // The storm: bands that wind in to a clear eye.
        vec3 u = normalize(cross(eye, vec3(0.0, 1.0, 0.1))), v = cross(eye, u);
        float a = atan(dot(p, v), dot(p, u)), arm = 0.5 + 0.5 * sin(a * 3.0 + log(d + 0.02) * 6.5 + t * 0.12 + fbm(q * 9.0) * 2.2);
        float s = smoothstep(0.44, 0.08, d + 0.10 * (fbm(q * 12.0) - 0.5)) * (0.35 + 0.8 * smoothstep(0.15, 1.05, arm * 0.75 + 0.55 * fbm(q * 26.0) + 0.25 * fbm(p * 70.0) - 0.15) + 0.5 * smoothstep(0.12, 0.03, d));
        return clamp(max(c * (1.0 - 0.75 * smoothstep(0.45, 0.2, d)), s) * smoothstep(0.008, 0.02, d), 0.0, 1.0); }
      void main() {
        vec3 N = normalize(vW), p = normalize(vP); float day = dot(N, sun);
        float h = fbm(p * 5.0) * 0.6 + fbm(p * 17.0) * 0.3, fine = fbm(p * 60.0), wood = fbm(p * 28.0 + 3.0);
        float river = 1.0 - smoothstep(0.0, 0.018, abs(fbm(p * 6.5 + 20.0) - 0.47)), lake = smoothstep(0.335, 0.32, h), sea = max(lake, river * smoothstep(0.52, 0.42, h));
        vec3 ground = mix(vec3(0.012, 0.030, 0.018), vec3(0.036, 0.060, 0.026), smoothstep(0.35, 0.65, wood));
        ground = mix(ground, vec3(0.115, 0.098, 0.066), smoothstep(0.54, 0.62, h) * smoothstep(0.4, 0.6, fine)); ground *= 0.65 + 0.7 * fine;
        ground = mix(ground, vec3(0.75, 0.8, 0.85), smoothstep(0.88, 0.97, abs(p.y) + 0.1 * (fine - 0.5)));
        ground = mix(ground, vec3(0.004, 0.016, 0.026), sea);
        float c = cloud(p), shade = cloud(normalize(p + (sun - N * day) * 0.012));
        float light = max(day, 0.0), dusk = smoothstep(-0.08, 0.25, day);
        vec3 col = ground * light * 2.6 * (1.0 - 0.65 * shade);
        col += vec3(1.0, 0.85, 0.6) * pow(max(dot(reflect(-sun, N), vV), 0.0), 60.0) * sea * (1.0 - c) * 1.3;
        float relief = clamp(0.75 + (c - shade) * 1.6, 0.35, 1.4);
        col = mix(col, vec3(0.92, 0.95, 1.0) * (light * 1.15 * relief + 0.004), c * 0.95);
        col = mix(col * vec3(1.35, 0.8, 0.5), col, dusk);
        float rim = pow(1.0 - max(dot(N, vV), 0.0), 3.2);
        col += vec3(0.14, 0.38, 0.85) * rim * (0.04 + light * 1.5);
        gl_FragColor = vec4(col, 1.0); }`,
  });
}

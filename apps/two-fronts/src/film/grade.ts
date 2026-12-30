// How the film is photographed: the picture is drawn with all its light kept, shaded where things nearly touch, thrown out
// of focus away from the subject, given a glow where it is brighter than paper, and graded. A scene says what is sharp by
// setting `camera.userData.lens` ({ focus, open }, in metres and in how fast it goes soft).
import * as THREE from "three";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";

export interface Lens { focus: number; open: number }
const VERT = `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const DEPTH = `float h12(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  uniform sampler2D tDepth; uniform float near; uniform float far;
  float zAt(vec2 u) { float d = texture2D(tDepth, u).x; return near * far / (far - d * (far - near)); }`;

export function camera35(renderer: THREE.WebGLRenderer, scale = 1) {
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), flat = new THREE.Scene().add(quad), eye = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  quad.frustumCulled = false;
  const target = (depth = false, samples = 0) => { const t = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples }); if (depth) t.depthTexture = new THREE.DepthTexture(4, 4, THREE.FloatType); return t; };
  const raw = target(true, 4), shade = target(), soft = target(), lens = target();
  const u = { tDepth: { value: raw.depthTexture }, near: { value: 0.1 }, far: { value: 100 }, size: { value: new THREE.Vector2() }, px: { value: 1 } };
  const mat = (uniforms: Record<string, THREE.IUniform>, fragmentShader: string) => new THREE.ShaderMaterial({ uniforms: { ...u, ...uniforms }, vertexShader: VERT, fragmentShader: `varying vec2 vUv; uniform vec2 size; uniform float px; ${DEPTH}\n${fragmentShader}`, depthTest: false, depthWrite: false, toneMapped: false });
  const ao = mat({ tan: { value: 1 }, reach: { value: 0.35 } }, `uniform float tan; uniform float reach;
    vec3 P(vec2 u) { float z = zAt(u); return vec3((u * 2.0 - 1.0) * vec2(size.x / size.y, 1.0) * tan * z, -z); }
    void main() {
      vec3 p = P(vUv), r = P(vUv + vec2(1.0, 0.0) / size) - p, l = p - P(vUv - vec2(1.0, 0.0) / size), t = P(vUv + vec2(0.0, 1.0) / size) - p, b = p - P(vUv - vec2(0.0, 1.0) / size);
      vec3 N = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(t.z) < abs(b.z) ? t : b));
      float R = min(reach, -p.z * 0.12), spin = 6.283 * h12(gl_FragCoord.xy), sum = 0.0, wide = R / (-p.z * tan * 2.0);
      for (int i = 0; i < 20; i++) {
        float k = (float(i) + 0.5) / 20.0, a = spin + float(i) * 2.39996;
        vec3 v = P(vUv + vec2(cos(a) * size.y / size.x, sin(a)) * wide * k) - p; float d = length(v);
        sum += max(0.0, dot(v / max(d, 1e-5), N) - 0.12) * smoothstep(R * 1.6, R * 0.3, d);
      }
      float fade = smoothstep(far * 0.5, far * 0.2, -p.z);
      gl_FragColor = vec4(vec3(1.0 - clamp(sum / 20.0 * 2.6, 0.0, 0.85) * fade), 1.0); }`);
  const blur = mat({ tAo: { value: shade.texture }, tMap: { value: raw.texture } }, `uniform sampler2D tAo; uniform sampler2D tMap;
    void main() { float z = zAt(vUv), s = 0.0, w = 0.0;
      for (int x = -3; x <= 3; x++) for (int y = -3; y <= 3; y++) { vec2 o = vUv + vec2(x, y) * 1.3 / size; float k = exp(-abs(zAt(o) - z) / (z * 0.02 + 0.01)); s += texture2D(tAo, o).x * k; w += k; }
      vec4 c = texture2D(tMap, vUv); float a = s / w, lum = dot(c.rgb, vec3(0.3, 0.6, 0.1));
      gl_FragColor = vec4(min(c.rgb, vec3(60.0)) * mix(a, 1.0, smoothstep(0.6, 2.0, lum)), 1.0); }`);
  const dof = mat({ tMap: { value: soft.texture }, focus: { value: 3 }, open: { value: 0 } }, `uniform sampler2D tMap; uniform float focus; uniform float open;
    float coc(float z) { return clamp(open * (z - focus) / z, -1.0, 1.0) * size.y * 0.011; }
    void main() { float z = zAt(vUv), c = abs(coc(z)); vec3 s = texture2D(tMap, vUv).rgb; float w = 1.0, most = size.y * 0.011 * min(1.0, open);
      for (int i = 0; i < 72; i++) { float k = sqrt((float(i) + 0.5) / 72.0) * most, a = float(i) * 2.39996; vec2 o = vUv + vec2(cos(a), sin(a)) * k / size;
        float zz = zAt(o), cc = abs(coc(zz)); if (zz > z) cc = min(cc, c * 1.5); float m = smoothstep(k - 1.0, k + 1.0, cc); vec3 t = texture2D(tMap, o).rgb; s += t * m; w += m; }
      gl_FragColor = vec4(s / w, 1.0); }`);
  const out = mat({ tMap: { value: lens.texture }, seed: { value: 0 }, expo: { value: 1 }, grade: { value: new THREE.Vector3(1, 1, 1) } }, `uniform sampler2D tMap; uniform float seed; uniform float expo;
    vec3 film(vec3 x) { x *= 0.60; return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
    void main() { vec2 q = vUv - 0.5; float r2 = dot(q, q);
      vec3 c = vec3(texture2D(tMap, vUv - q * r2 * 0.006).r, texture2D(tMap, vUv).g, texture2D(tMap, vUv + q * r2 * 0.006).b) * expo;
      c *= 1.0 - smoothstep(0.16, 0.62, r2) * 0.55;
      c = film(c); float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c = mix(vec3(l), c, 1.1); c = c * c * (3.0 - 2.0 * c) * 0.35 + c * 0.65; c *= mix(vec3(0.93, 1.0, 1.08), vec3(1.03, 1.0, 0.95), smoothstep(0.0, 0.5, l));
      c = pow(max(c, 0.0), vec3(1.0 / 2.2));
      float g = h12(gl_FragCoord.xy + seed * 61.7) - 0.5;
      gl_FragColor = vec4(c + g * 0.022 * (1.0 - 0.6 * l), 1.0); }`);
  const bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.42, 0.7, 0.95);
  const pass = (m: THREE.Material, to: THREE.WebGLRenderTarget | null) => { quad.material = m, renderer.setRenderTarget(to), renderer.render(flat, eye); };
  return {
    size(w: number, h: number) {
      const W = Math.round(w * scale), H = Math.round(h * scale);
      for (const t of [raw, shade, soft, lens]) t.setSize(W, H);
      bloom.setSize(W, H), u.size.value.set(W, H);
    },
    shoot(scene: THREE.Scene, camera: THREE.PerspectiveCamera, t: number, exposure: number) {
      const l = camera.userData.lens as Lens | undefined, was = renderer.toneMapping;
      renderer.toneMapping = THREE.NoToneMapping;
      u.near.value = camera.near, u.far.value = camera.far, ao.uniforms.tan!.value = Math.tan(camera.fov * Math.PI / 360);
      dof.uniforms.focus!.value = l?.focus ?? 5, dof.uniforms.open!.value = l?.open ?? 0, out.uniforms.seed!.value = Math.floor(t * 24) % 97, out.uniforms.expo!.value = exposure;
      renderer.setRenderTarget(raw), renderer.clear(), renderer.render(scene, camera);
      pass(ao, shade), pass(blur, soft), pass(dof, lens);
      bloom.render(renderer, lens, lens, 0, false);
      pass(out, null);
      renderer.toneMapping = was;
    },
  };
}

// A planet's ring from inside it: not a field of boulders but grains. A sheet a few ships thick, combed into bands with
// gaps between them, close enough together to be a ring and no closer. The grains go on for ever, because the ones that
// drift out behind the lens come in again ahead of it.
import * as THREE from "three";
import type { Vec } from "./fx.ts";
import { chance, type Staging } from "./staging.ts";

type Sheet = NonNullable<Staging["dust"]>;
/** Three sorts: [how many, the box they fill, metres across, how bright]. Smoke by the lens, sand, and the far shimmer. */
const SORTS = [[70_000, 420, 0.16, 0.5], [110_000, 1100, 0.26, 0.75], [110_000, 4200, 1.05, 0.7]] as const;
const VERT = /* glsl */ `uniform vec3 uEye, uMid, uSun; uniform float uBox, uGrain, uTall, uThick, uT; varying float vK;
float bands(float r){ return .5 + .5 * sin(r * .0021 + 1.) * sin(r * .0093) + .32 * sin(r * .031 + 2.) + .2 * sin(r * .083); }
void main(){
  vec3 p = position; float own = fract(p.x * 91.7 + p.z * 37.3);
  // Round the planet they all go, the inner ones a little faster.
  vec2 at = (fract(p.xz - uEye.xz / uBox + vec2(uT * .0006 * (.6 + own), 0.) + .5) - .5) * uBox;
  vec3 w = vec3(uEye.x + at.x, uMid.y + p.y * uThick * (.5 + .5 * own), uEye.z + at.y);
  float keep = smoothstep(.12, .75, bands(length(w.xz - uMid.xz))), edge = 1. - smoothstep(.36, .5, max(abs(at.x), abs(at.y)) / uBox);
  vec4 m = viewMatrix * vec4(w, 1.); float px = uGrain * (.35 + 2.2 * own * own * own) * uTall / max(1., -m.z);
  vec3 look = normalize(w - uEye); float to = max(0., dot(look, normalize(uSun)));
  // Lit from behind it blazes, as dust does.
  vK = step(own * .9 + .05, keep) * edge * min(1., px) * (.42 + 2.6 * pow(to, 10.)) * smoothstep(2., 9., -m.z);
  gl_Position = projectionMatrix * m; gl_PointSize = clamp(px, 1., 4.5);
}`;
const FRAG = /* glsl */ `uniform vec3 uTint; uniform float uGlow; varying float vK; void main(){ vec2 c = gl_PointCoord - .5; float a = vK * uGlow * smoothstep(.5, .2, length(c)); if (a < .004) discard; gl_FragColor = vec4(uTint * a, a * .7); }`;

export class Dust {
  readonly group = new THREE.Group();
  private skins: THREE.ShaderMaterial[] = [];
  constructor(readonly set: Sheet, mid: Vec) {
    SORTS.forEach(([count, size, grain, glow], k) => {
      const at = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) { const a = chance(i, 91 + k), b = chance(i, 95 + k); at.set([chance(i, 97 + k), Math.sqrt(-2 * Math.log(a + 1e-6)) * Math.cos(b * 6.283) * 0.5, chance(i, 99 + k)], i * 3); }
      const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.BufferAttribute(at, 3));
      const skin = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { uEye: { value: new THREE.Vector3() }, uMid: { value: new THREE.Vector3(mid[0], set.y, mid[2]) }, uSun: { value: new THREE.Vector3(1, 0, 0) }, uBox: { value: size }, uGrain: { value: grain }, uTall: { value: 1000 }, uThick: { value: set.thick * (k ? 1 : 0.8) }, uT: { value: 0 }, uTint: { value: new THREE.Color(set.tint) }, uGlow: { value: glow } }, vertexShader: VERT, fragmentShader: FRAG });
      const dots = new THREE.Points(geo, skin); dots.frustumCulled = false; dots.renderOrder = 1;
      this.skins.push(skin); this.group.add(dots);
    });
  }
  at(t: number, camera: THREE.PerspectiveCamera, sun: THREE.Vector3, tall: number) {
    for (const { uniforms: u } of this.skins) { u["uEye"]!.value.copy(camera.position); u["uSun"]!.value.copy(sun); u["uT"]!.value = t; u["uTall"]!.value = tall / Math.tan((camera.fov * Math.PI) / 360); }
  }
  dispose() { this.group.traverse((o) => { if (o instanceof THREE.Points) o.geometry.dispose(); }); for (const s of this.skins) s.dispose(); }
}

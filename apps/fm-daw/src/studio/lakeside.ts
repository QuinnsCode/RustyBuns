// The Lakeside Gathering's place: the dry meadow the canopy stands on, the shore and the lake to the north, hills on
// the far side, and a summer sky. The weather is the canopy's own wind (canopy.ts `gust`): the same fronts that fill
// the kites roll dark cat's paws across the water and push the clouds along, and the afternoon sun throws the
// canopy's shadow on the grass, moving as the cloth does. Everything is a function of place and the clock, so a
// trailer frame comes out the same every time.
import * as THREE from "three";
import { mulberry32, span } from "@rustybuns/util";

/** The lake's surface, metres: the canopy's floor is y = 0. */
export const WATER = -0.6;
/** Where the near shore is (z, metres) along x: the lake lies on the -z side. */
export const shore = (x: number) => -40 + 5 * Math.sin(x / 23) + 3 * Math.sin(x / 9 + 1);
/** The far shore's z, where the hills start rising out of the water. */
const FAR = -280;

/** The ground's height at (x, z) metres: flat under the canopy, a beach sloping into the lake, rolling meadow
 *  behind, and hills across the water. */
export function ground(x: number, z: number): number {
  const d = z - shore(x), r = Math.hypot(x, z);
  let h = Math.max(WATER - 2.4, Math.min(0, WATER + 0.12 * d));
  // the meadow rolls, but never dips below the lake: no ponds in it
  h += span(r, 30, 70) * span(d, 5, 25) * (0.6 + 0.6 * Math.sin(x / 31 + 0.4) * Math.sin(z / 27) + 0.3 * Math.sin(x / 13) * Math.sin(z / 11 + 2));
  h += span(z, 60, 400) * 22 * (0.6 + 0.4 * Math.sin(x / 61));
  h += span(z, FAR, FAR - 70) * (20 + 12 * Math.sin(x / 47 + 1) + 6 * Math.sin(x / 19 + 2));
  return h;
}

const SKY_TOP = new THREE.Color(0x5d93c9), HAZE = new THREE.Color(0xcfe2ee);
const FOG_NEAR = 120, FOG_FAR = 520;

/** The canopy's gust (canopy.ts) and the shore, in GLSL: the water's ripples and foam follow them. */
const GLSL = /* glsl */ `
float gust(vec2 p, float t) {
  float front = sin(0.11 * p.x + 0.07 * p.y - 0.9 * t), cross = sin(-0.05 * p.x + 0.13 * p.y - 0.53 * t + 1.7);
  return clamp(0.35 + 0.3 * (0.5 + 0.5 * sin(0.21 * t)) + 0.25 * front + 0.2 * cross, 0.0, 1.0);
}
float shore(float x) { return -40.0 + 5.0 * sin(x / 23.0) + 3.0 * sin(x / 9.0 + 1.0); }
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
}
float fbm(vec2 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { s += a * noise(p); p *= 2.03; a *= 0.5; } return s; }
vec3 sky(vec3 dir, vec3 top, vec3 haze, vec3 sun) {
  float up = clamp(dir.y, 0.0, 1.0);
  vec3 c = mix(haze, top, pow(up, 0.55));
  float s = max(dot(dir, sun), 0.0);
  return c + vec3(1.0, 0.92, 0.75) * (pow(s, 900.0) * 6.0 + pow(s, 12.0) * 0.25);
}
`;
// the wind's way, the direction the gust fronts move (canopy.ts): clouds drift along it
const WIND = /* glsl */ `vec2(0.11, 0.07)`;

/** The sky dome: haze at the horizon (the fog's colour, so the far hills melt into it), blue overhead, the sun, and
 *  clouds drifting with the wind. */
function skyDome(sunDir: THREE.Vector3, time: { value: number }): THREE.Mesh {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { uTime: time, uTop: { value: SKY_TOP }, uHaze: { value: HAZE }, uSun: { value: sunDir } },
    vertexShader: /* glsl */ `varying vec3 vDir; void main() { vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      uniform float uTime; uniform vec3 uTop, uHaze, uSun; varying vec3 vDir;
      ${GLSL}
      void main() {
        vec3 dir = normalize(vDir);
        vec3 c = sky(dir, uTop, uHaze, uSun);
        if (dir.y > 0.0) {
          vec2 p = dir.xz / (dir.y + 0.12) * 1.4 + ${WIND} * uTime * 0.06;
          float n = fbm(p), cover = smoothstep(0.52, 0.78, n) * smoothstep(0.0, 0.18, dir.y);
          vec3 cloud = mix(vec3(0.78, 0.8, 0.84), vec3(1.0), smoothstep(0.55, 0.9, fbm(p + vec2(0.07, 0.11))));
          c = mix(c, cloud, cover * 0.92);
        }
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(560, 48, 24), mat);
  dome.renderOrder = -1;
  dome.frustumCulled = false;
  return dome;
}

/** The lake: the sky in it by Fresnel, the sun's glitter, ripples that roughen where a gust is on the water, and a
 *  pale lip of foam and shallows at the shore. */
function lake(sunDir: THREE.Vector3, time: { value: number }): THREE.Mesh {
  const mat = new THREE.ShaderMaterial({
    fog: false,
    uniforms: {
      uTime: time, uTop: { value: SKY_TOP }, uHaze: { value: HAZE }, uSun: { value: sunDir },
      uDeep: { value: new THREE.Color(0x1f3d47) }, uShallow: { value: new THREE.Color(0x5f7f6a) },
      uFog: { value: new THREE.Vector2(FOG_NEAR, FOG_FAR) },
    },
    vertexShader: /* glsl */ `varying vec3 vWorld; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vWorld = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */ `
      uniform float uTime; uniform vec3 uTop, uHaze, uSun, uDeep, uShallow; uniform vec2 uFog; varying vec3 vWorld;
      ${GLSL}
      void main() {
        vec2 p = vWorld.xz;
        float dist = length(cameraPosition - vWorld), g = gust(p, uTime);
        // ripples: short waves fanned round the wind's way, taller where the gust is and in drifting patches (cat's
        // paws); each fades out with distance before it is too fine to draw, so the far water lies flat, not in rings
        float patchy = 0.35 + 0.9 * fbm(p * 0.045 - ${WIND} * uTime * 0.35);
        vec2 grad = vec2(0.0);
        for (int i = 0; i < 8; i++) {
          float fi = float(i), a = 0.567 + sin(fi * 2.399) * 1.1;
          float kk = 0.9 * pow(1.38, fi), w = sqrt(9.8 * kk);
          vec2 k = vec2(cos(a), sin(a)) * kk;
          float amp = (0.015 + 0.06 * g * patchy) / kk * exp(-kk * dist * 0.012);
          grad += k * amp * cos(dot(k, p) - w * uTime + fi * 1.9 + noise(p * 0.11 + fi) * 3.0);
        }
        vec3 n = normalize(vec3(-grad.x, 1.0, -grad.y));
        vec3 v = normalize(cameraPosition - vWorld), r = reflect(-v, n);
        r.y = abs(r.y);
        float fres = 0.04 + 0.96 * pow(1.0 - max(dot(n, v), 0.0), 5.0);
        float d = vWorld.z - shore(vWorld.x);
        vec3 body = mix(uDeep, uShallow, smoothstep(-14.0, 0.0, d)) * (0.85 + 0.25 * (1.0 - g));
        vec3 c = mix(body, sky(r, uTop, uHaze, uSun), fres);
        c += vec3(1.0, 0.9, 0.7) * pow(max(dot(r, uSun), 0.0), 220.0) * 2.5;
        float lip = smoothstep(-2.2, 0.0, d) * (0.55 + 0.45 * noise(p * 1.7 + uTime * 0.6));
        c = mix(c, vec3(0.86, 0.88, 0.84), lip * 0.6);
        c = mix(c, uHaze, smoothstep(uFog.x, uFog.y, dist));
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const water = new THREE.Mesh(new THREE.PlaneGeometry(1200, 1200).rotateX(-Math.PI / 2), mat);
  water.position.y = WATER;
  return water;
}

/** The ground as one mesh, `ground` sampled every ~4 m, coloured by where it is: sun-dried grass, sand at the shore,
 *  wet mud under the water, darker scrub on the far hills. */
function land(): THREE.Mesh {
  const g = new THREE.PlaneGeometry(1000, 1000, 256, 256).rotateX(-Math.PI / 2);
  const pos = g.getAttribute("position"), col = new Float32Array(pos.count * 3), r = mulberry32(7);
  const grass = new THREE.Color(0xb79a4e), green = new THREE.Color(0x8e8a4a), sand = new THREE.Color(0xcdb98a);
  const mud = new THREE.Color(0x6b5a3e), hill = new THREE.Color(0x5d6b45), c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i), h = ground(x, z), d = z - shore(x);
    pos.setY(i, h);
    c.copy(grass).lerp(green, 0.6 * (0.5 + 0.5 * Math.sin(x / 17 + Math.sin(z / 13) * 2)) * (0.5 + 0.5 * Math.sin(z / 29 - x / 41)) + 0.15 * r());
    c.lerp(sand, span(d, 9, 3));
    if (h < WATER + 0.15) c.copy(mud);
    if (z < FAR + 10 && h > WATER) c.copy(sand).lerp(hill, span(h, WATER + 0.5, WATER + 4));
    col.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  g.computeVertexNormals();
  const mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }));
  mesh.receiveShadow = true;
  return mesh;
}

export interface Lakeside {
  /** The afternoon sun; it casts the canopy's shadow over the floor. */
  sun: THREE.DirectionalLight;
  /** Move the weather (clouds, ripples) to `t` seconds. */
  frame(t: number): void;
}

/** Put the place into `scene`: sky, lake, ground, light and haze. Turns on `renderer`'s shadows: set `castShadow` on
 *  whatever should throw one (the canopy, people). */
export function addLakeside(scene: THREE.Scene, renderer: THREE.WebGLRenderer): Lakeside {
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  scene.fog = new THREE.Fog(HAZE, FOG_NEAR, FOG_FAR);
  scene.background = HAZE;
  const sun = new THREE.DirectionalLight(0xfff0d0, 2.8);
  // mid-afternoon, from the south-west over the meadow, so the shadow falls toward the water
  sun.position.set(-38, 52, 30);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -40, right: 40, top: 40, bottom: -40, near: 1, far: 160 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.04;
  // lycra lets some sun through: its shade is soft, not black
  sun.shadow.intensity = 0.72;
  const sunDir = sun.position.clone().normalize(), time = { value: 0 };
  scene.add(new THREE.HemisphereLight(0xcfe6ff, 0x9a8448, 1.3), sun, sun.target, skyDome(sunDir, time), lake(sunDir, time), land());
  return { sun, frame: (t) => { time.value = t; } };
}

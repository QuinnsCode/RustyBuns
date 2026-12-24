// The desert strip's own look (#8289): only Last Chance (city 6) uses this, so the other eight cities draw as they did.
// Its surfaces are worn by one shader that reads what each point is made of (`Bag.wear`), with one small noise texture
// made in code. After dark every sign's colour is baked into a map of the town seen from above, so the road, the sand and
// the walls all take it for one texture read; the glow round a sign and its streak on the road are one draw each.
import * as THREE from "three";
import { clamp, mulberry32 } from "@rustybuns/util";
import type { Bag } from "./city-view.ts";
import type { P3 } from "./cities.ts";
import { WEAR } from "./desert-props.ts";

/** A sign or lamp that throws light: where it stands, how high it burns, its colour. */
export interface Lit { x: number; y: number; z: number; up: number; tint: THREE.Color; neon: boolean }
const TAU = Math.PI * 2, ROAD = { half: 7, end: -92 };

// --- the noise ------------------------------------------------------------------------------------------------------------
let grain: THREE.DataTexture | null = null;
/** A tile that repeats: r slow blotches, g fine grain, b how far the nearest crack is, a something between the two. */
function noise(): THREE.DataTexture {
  if (grain) return grain;
  const N = 256, px = new Uint8Array(N * N * 4), r = mulberry32(8289), table = Float32Array.from({ length: 4096 }, r);
  const at = (x: number, y: number, p: number, k: number) => table[(((y % p) + p) % p * 61 + (((x % p) + p) % p) * 17 + k * 911) % 4096]!;
  const value = (u: number, v: number, p: number, k: number) => { const x = u * p, y = v * p, i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, s = a * a * (3 - 2 * a), t = b * b * (3 - 2 * b); return (at(i, j, p, k) * (1 - s) + at(i + 1, j, p, k) * s) * (1 - t) + (at(i, j + 1, p, k) * (1 - s) + at(i + 1, j + 1, p, k) * s) * t; };
  const layers = (u: number, v: number, p: number, n: number, k: number) => { let s = 0, w = 0.5, sum = 0; for (let i = 0; i < n; i++) { s += value(u, v, p << i, k + i) * w; sum += w; w *= 0.55; } return s / sum; };
  const C = 9, seeds = Array.from({ length: C * C }, () => [r(), r()] as const);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const u = i / N, v = j / N, big = layers(u, v, 4, 5, 0), mid = layers(u, v, 13, 4, 20), x = (u + (mid - 0.5) * 0.05) * C, y = (v + (big - 0.5) * 0.06) * C;
    let a = 9, b = 9;
    for (let m = -1; m <= 1; m++) for (let n = -1; n <= 1; n++) { const cx = Math.floor(x) + n, cy = Math.floor(y) + m, q = seeds[((cy + C) % C) * C + ((cx + C) % C)]!, d = Math.hypot(cx + q[0] - x, cy + q[1] - y); if (d < a) { b = a; a = d; } else if (d < b) b = d; }
    const o = (j * N + i) * 4;
    px[o] = clamp((big - 0.5) * 1.7 + 0.5, 0, 1) * 255; px[o + 1] = layers(u, v, 64, 2, 40) * 255; px[o + 2] = clamp((b - a) * 3, 0, 1) * 255; px[o + 3] = clamp((mid - 0.5) * 1.6 + 0.5, 0, 1) * 255;
  }
  grain = new THREE.DataTexture(px, N, N);
  grain.wrapS = grain.wrapT = THREE.RepeatWrapping; grain.magFilter = THREE.LinearFilter; grain.minFilter = THREE.LinearMipmapLinearFilter; grain.generateMipmaps = true; grain.anisotropy = 4; grain.needsUpdate = true;
  return grain;
}

// --- the light of the signs, seen from above ----------------------------------------------------------------------------------
const MAP = { x0: -52, z0: -132, w: 104, d: 148 }, LOUD = 4; // metres; how bright a full texel is
function lightMap(lits: readonly Lit[]): THREE.DataTexture {
  const px = new Uint8Array(MAP.w * MAP.d * 4).fill(255);
  for (let j = 0; j < MAP.d; j++) for (let i = 0; i < MAP.w; i++) {
    const x = MAP.x0 + i + 0.5, z = MAP.z0 + j + 0.5; let r = 0, g = 0, b = 0;
    for (const l of lits) { const d2 = (l.x - x) ** 2 + (l.z - z) ** 2, k = l.neon ? 2.1 / (1 + d2 / 15) : 1.15 / (1 + d2 / 6); r += l.tint.r * k; g += l.tint.g * k; b += l.tint.b * k; }
    const o = (j * MAP.w + i) * 4; px[o] = Math.min(255, (r / LOUD) * 255); px[o + 1] = Math.min(255, (g / LOUD) * 255); px[o + 2] = Math.min(255, (b / LOUD) * 255);
  }
  const t = new THREE.DataTexture(px, MAP.w, MAP.d); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
  return t;
}

// --- the worn surfaces ------------------------------------------------------------------------------------------------------------
const PARS = `
flat varying float vWear; varying vec3 vTown; varying vec3 vTownN;
uniform sampler2D uGrain; uniform sampler2D uSigns; uniform float uWind; uniform float uNight;
float dRough = -1.0; float dMetal = 0.0; float dHigh = 0.0; vec3 dGlow = vec3(0.0);
const vec3 SAND = vec3(0.56, 0.35, 0.18);
`;
const COLOUR = `
{
  int kind = int(vWear + 0.5);
  vec3 up = abs(vTownN); bool flatOn = up.y > 0.6;
  vec2 q = flatOn ? vTown.xz : up.x > up.z ? vTown.zy : vTown.xy;
  float away = length(vViewPosition);
  vec4 big = texture2D(uGrain, q * 0.037), mid = texture2D(uGrain, q * 0.19 + 0.31), fine = texture2D(uGrain, q * 0.83);
  float runs = texture2D(uGrain, vec2(q.x * 0.42, q.y * 0.035)).a; // long marks down a wall, or down the road
  vec3 c = diffuseColor.rgb; float low = 1.0 - smoothstep(0.0, 1.0, vTown.y);
  if (kind == ${WEAR.asphalt}) {
    float x = abs(vTown.x), wheel = exp(-pow((x - 2.4) * 1.5, 2.0)) + exp(-pow((x - 4.9) * 1.5, 2.0));
    c = mix(c, vec3(dot(c, vec3(0.33))) * vec3(1.12, 1.02, 0.9), 0.35) * (0.78 + 0.55 * big.r) * (0.72 + 0.56 * fine.g);
    c *= 1.0 - 0.22 * wheel * (0.4 + runs);
    float crack = 1.0 - smoothstep(0.03, 0.12, mid.b), tar = 1.0 - smoothstep(0.02, 0.075, big.b);
    c *= 1.0 - 0.62 * crack * smoothstep(0.35, 0.6, big.a); c = mix(c, vec3(0.012), 0.8 * tar);
    // sand over the edge, and long wisps of it snaking down the road on the wind
    float over = smoothstep(4.9, 7.3, x + (big.a - 0.5) * 4.2 + (mid.r - 0.5) * 1.6) + smoothstep(${ROAD.end}.0 + 16.0, ${ROAD.end}.0 - 4.0, vTown.z + (mid.r - 0.5) * 14.0) * 0.62;
    float snake = texture2D(uGrain, vec2(vTown.x * 0.11 + sin(vTown.z * 0.16 - uWind * 0.8) * 0.05, vTown.z * 0.018 - uWind * 0.045)).a;
    float gust = texture2D(uGrain, vec2(vTown.x * 0.013, vTown.z * 0.011 - uWind * 0.02)).r;
    float wisp = smoothstep(0.56, 0.86, snake) * smoothstep(0.34, 0.66, gust);
    c = mix(c, SAND * (0.74 + 0.5 * fine.g), clamp(over * 0.92 + wisp * 0.6, 0.0, 0.96));
    dRough = mix(0.86, 0.62, clamp(wheel, 0.0, 1.0)); dHigh = (fine.g - 0.5) * 0.012 - crack * 0.01;
    #ifdef USE_FOG
      // far off by day the road looks wet with sky
      float hot = smoothstep(34.0, 78.0, away) * (1.0 - uNight) * smoothstep(0.42, 0.62, texture2D(uGrain, vec2(vTown.x * 0.02, vTown.z * 0.05 + uWind * 0.06)).a + 0.12) * (1.0 - smoothstep(4.6, 6.4, x));
      c *= 1.0 - 0.7 * hot; dGlow += fogColor * 0.62 * hot;
    #endif
  } else if (kind == ${WEAR.plaster}) {
    float chip = smoothstep(0.7, 0.735, mid.r + (big.a - 0.5) * 0.55 + low * 0.1), edge = smoothstep(0.66, 0.7, mid.r + (big.a - 0.5) * 0.55 + low * 0.1) - chip;
    c = mix(c, vec3(dot(c, vec3(0.33))) + 0.05, 0.16 + 0.2 * big.r); // bleached
    c *= (0.84 + 0.3 * big.r) * (0.88 + 0.24 * fine.g);
    c *= 1.0 - 0.42 * smoothstep(0.5, 0.82, runs) * smoothstep(0.4, 3.6, vTown.y) * (flatOn ? 0.0 : 1.0);
    float crack = 1.0 - smoothstep(0.015, 0.06, big.b); c *= 1.0 - 0.55 * crack;
    c = mix(c, vec3(0.3, 0.155, 0.08) * (0.65 + 0.7 * fine.g), chip); c *= 1.0 - 0.45 * edge;
    c = mix(c, SAND * 0.86, clamp(low * 0.75 + (flatOn ? 0.45 : 0.0) + (mid.a - 0.5) * low, 0.0, 0.85));
    dRough = 0.96; dHigh = (fine.g - 0.5) * 0.014 - chip * 0.03 - crack * 0.012;
  } else if (kind == ${WEAR.sand}) {
    float comb = sin((vTown.z * 0.92 + vTown.x * 0.34) * 9.0 + big.r * 15.0 + mid.a * 5.0), near = 1.0 - smoothstep(9.0, 34.0, away), lie = smoothstep(0.34, 0.68, big.a);
    c *= (0.76 + 0.46 * big.r) * (0.86 + 0.28 * fine.g) * (1.0 + 0.085 * comb * near * lie);
    c = mix(c, c * vec3(0.8, 0.66, 0.56), smoothstep(0.55, 0.85, mid.r) * 0.5); c *= 1.0 - 0.4 * smoothstep(0.68, 0.8, fine.g) * near;
    dRough = 1.0; dHigh = comb * 0.011 * near * lie + (fine.g - 0.5) * 0.02;
  } else if (kind == ${WEAR.stone}) {
    c *= (0.76 + 0.46 * big.r) * (0.8 + 0.4 * fine.g); c = mix(c, SAND * 0.9, clamp((flatOn ? 0.3 : 0.0) + smoothstep(0.5, 0.75, big.a) * 0.55, 0.0, 0.8)); dRough = 0.96; dHigh = (fine.g - 0.5) * 0.014;
  } else if (kind == ${WEAR.sign}) {
    float rust = smoothstep(0.56, 0.68, mid.r + (runs - 0.5) * 0.5); c *= 0.8 + 0.4 * fine.g; c = mix(c, vec3(0.2, 0.062, 0.02) * (0.5 + fine.g), rust * 0.85);
    dRough = mix(0.42, 0.95, rust); dMetal = mix(0.5, 0.0, rust); dHigh = -rust * 0.01;
  } else if (kind == ${WEAR.paint}) {
    float dust = clamp(smoothstep(0.98, 0.34, vTown.y + (mid.a - 0.5) * 0.5) * 0.7 + smoothstep(0.55, 1.0, vTownN.y) * (0.2 + 0.4 * big.a), 0.0, 0.8), rust = smoothstep(0.74, 0.8, mid.r + low * 0.09);
    c = mix(c * (0.92 + 0.16 * mid.r), vec3(0.2, 0.062, 0.02) * (0.5 + fine.g), rust * 0.85); c = mix(c, SAND * 0.95, dust);
    dRough = mix(0.24, 0.92, max(dust, rust)); dMetal = 0.12 * (1.0 - dust);
  } else if (kind == ${WEAR.chrome}) {
    float dust = 0.12 + 0.34 * smoothstep(0.45, 0.8, mid.a); c = mix(c, SAND * 0.8, dust); dRough = 0.14 + 0.5 * dust; dMetal = 1.0 - dust;
  } else if (kind == ${WEAR.rock}) {
    float bed = texture2D(uGrain, vec2(big.r * 0.06, vTown.y * 0.021)).a, cut = texture2D(uGrain, vec2((vTown.x + vTown.z) * 0.016, vTown.y * 0.0035)).r;
    c *= (0.62 + 0.72 * bed) * (0.7 + 0.56 * cut); dRough = 1.0;
  } else {
    c *= (0.84 + 0.3 * mid.r) * (0.92 + 0.16 * fine.g); c = mix(c, SAND * 0.85, clamp(low * 0.3 + (vTownN.y > 0.8 ? 0.22 : 0.0), 0.0, 0.5));
  }
  diffuseColor.rgb = c;
  if (uNight > 0.01) {
    // a wall takes the light of the street in front of it, a floor of what is over it; less of it the higher up
    vec2 from = vTown.xz + vTownN.xz * 2.4;
    vec3 thrown = texture2D(uSigns, (from - vec2(${MAP.x0}.0, ${MAP.z0}.0)) / vec2(${MAP.w}.0, ${MAP.d}.0)).rgb * ${LOUD}.0;
    vec2 off = abs((from - vec2(${MAP.x0}.0, ${MAP.z0}.0)) / vec2(${MAP.w}.0, ${MAP.d}.0) - 0.5);
    thrown *= smoothstep(0.5, 0.42, max(off.x, off.y)) / (1.0 + 0.035 * vTown.y * vTown.y);
    dGlow += (c * (1.0 - 0.8 * dMetal) + 0.012) * thrown * uNight * (vTownN.y < -0.5 ? 0.35 : 1.0);
  }
}`;
function worn(u: Record<string, THREE.IUniform>): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute float wear; flat varying float vWear; varying vec3 vTown; varying vec3 vTownN;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvWear = wear; vTown = position; vTownN = normal;");
    // the fog's own uniforms are declared before ours, so the mirage can take the colour of the sky at the ground
    s.fragmentShader = s.fragmentShader.replace("#include <clipping_planes_pars_fragment>", `#include <clipping_planes_pars_fragment>${PARS}`).replace("#include <color_fragment>", `#include <color_fragment>${COLOUR}`)
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nif (dRough >= 0.0) roughnessFactor = dRough;").replace("#include <metalnessmap_fragment>", "#include <metalnessmap_fragment>\nmetalnessFactor = dMetal;")
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
      { float k = 1.0 - smoothstep(6.0, 26.0, length(vViewPosition)); if (k > 0.0) { vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition), r1 = cross(py, normal), r2 = cross(normal, px); float det = dot(px, r1); vec3 g = sign(det) * (dFdx(dHigh) * r1 + dFdy(dHigh) * r2); normal = normalize(max(abs(det), 1e-9) * normal - g * k); } }`)
      .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance += dGlow;");
  };
  m.customProgramCacheKey = () => "desert-worn";
  return m;
}

// --- glow, streaks and dust ----------------------------------------------------------------------------------------------------------
const soft = (uniforms: Record<string, THREE.IUniform>, vert: string, frag: string, add = true) => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, uniforms,
  vertexShader: `#include <common>\n#include <logdepthbuf_pars_vertex>\nvarying vec2 vP; varying vec3 vC; varying vec3 vTown;\n${vert}`,
  fragmentShader: `#include <common>\n#include <logdepthbuf_pars_fragment>\nvarying vec2 vP; varying vec3 vC; varying vec3 vTown;\n${frag}`,
});

/** What moves and glows in the strip. `lits`: every sign and lamp there. */
export function desertLook(lits: readonly Lit[], bag: (seed: number) => Bag) {
  const u = { uGrain: { value: noise() }, uSigns: { value: lightMap(lits) }, uWind: { value: 0 }, uNight: { value: 0 } }, solid = worn(u), group = new THREE.Group();
  const glass = new THREE.MeshStandardMaterial({ color: 0x9cb4b0, transparent: true, opacity: 0.3, roughness: 0.06, metalness: 0.35, side: THREE.DoubleSide, depthWrite: false });
  const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), e3 = new THREE.Euler(), v = new THREE.Vector3(), s3 = new THREE.Vector3(), still = new THREE.Quaternion();
  // the air round each tube
  const haloMat = soft({ uPower: { value: 0 } }, "void main() { vP = position.xy * 2.0; vC = instanceColor; vTown = vec3(0.0); vec4 mv = modelViewMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0); mv.xy += position.xy * instanceMatrix[0][0]; mv.z += 0.5; gl_Position = projectionMatrix * mv;\n#include <logdepthbuf_vertex>\n}",
    "uniform float uPower; void main() {\n#include <logdepthbuf_fragment>\nfloat a = max(0.0, 1.0 - length(vP)); gl_FragColor = vec4(vC, (a * a * 0.55 + pow(a, 6.0) * 0.5) * uPower); }");
  const halos = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), haloMat, lits.length);
  // the long shine under each on the worn road, always between it and you
  const shineMat = soft({ uPower: { value: 0 }, uGrain: u.uGrain }, "void main() { vP = uv * 2.0 - 1.0; vC = instanceColor; vec4 at = instanceMatrix * vec4(position, 1.0); vTown = at.xyz; gl_Position = projectionMatrix * modelViewMatrix * at;\n#include <logdepthbuf_vertex>\n}",
    `uniform float uPower; uniform sampler2D uGrain; void main() {\n#include <logdepthbuf_fragment>\nfloat rub = texture2D(uGrain, vTown.xz * 0.19 + 0.31).r, a = pow(max(0.0, 1.0 - vP.x * vP.x), 2.0) * pow(max(0.0, 1.0 - vP.y * vP.y), 1.5) * smoothstep(${ROAD.half}.0, ${ROAD.half}.0 - 1.6, abs(vTown.x)) * smoothstep(${ROAD.end}.0, ${ROAD.end}.0 + 9.0, vTown.z); gl_FragColor = vec4(vC, a * uPower * smoothstep(0.25, 0.8, rub) * 1.3); }`);
  shineMat.polygonOffset = true; shineMat.polygonOffsetFactor = shineMat.polygonOffsetUnits = -2;
  const shines = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), shineMat, lits.length);
  lits.forEach((l, i) => { const w = l.neon ? 7.5 : 2.6; halos.setMatrixAt(i, m4.compose(v.set(l.x, l.y + l.up, l.z), still, s3.set(w, w, w))); halos.setColorAt(i, l.tint); shines.setColorAt(i, l.tint); });
  // sand in the air: motes that streak past, and here and there a soft veil of it
  const N = 420, r = mulberry32(66), at = new Float32Array(N * 3).map(() => r()), size = new Float32Array(N).map((_, i) => i % 14 ? 0.022 + r() * 0.03 : 2.6 + r() * 2.6), air = new THREE.BufferGeometry();
  air.setAttribute("position", new THREE.BufferAttribute(at, 3)); air.setAttribute("size", new THREE.BufferAttribute(size, 1));
  const airMat = soft({ uWind: u.uWind, uEye: { value: new THREE.Vector3() }, uTall: { value: 700 }, uTint: { value: new THREE.Color() } }, `attribute float size; uniform float uWind; uniform vec3 uEye; uniform float uTall; void main() {
    vec3 box = vec3(36.0, 4.5, 60.0), go = vec3(0.9, 0.0, 4.4) * (0.7 + position.y * 0.7) * uWind; vec3 p = mod(position * box + go - uEye, box) - box * 0.5 + uEye;
    p.y = 0.08 + position.y * position.y * 4.2 + 0.18 * sin(uWind * 1.7 + position.x * 40.0); vP = vec2(size > 1.0 ? 1.0 : 0.0, 0.0); vTown = p; vec4 mv = modelViewMatrix * vec4(p, 1.0);
    vC = vec3(smoothstep(0.9, size > 1.0 ? 9.0 : 2.5, -mv.z) * (1.0 - smoothstep(20.0, 29.0, -mv.z))); gl_Position = projectionMatrix * mv; gl_PointSize = clamp(size * uTall / max(0.3, -mv.z), 1.5, 260.0);\n#include <logdepthbuf_vertex>\n}`,
    "uniform vec3 uTint; void main() {\n#include <logdepthbuf_fragment>\nfloat a = max(0.0, 1.0 - 2.0 * length(gl_PointCoord - 0.5)); gl_FragColor = vec4(uTint, vC.x * (vP.x > 0.5 ? a * a * 0.12 : a * 0.75)); }", false);
  const dust = new THREE.Points(air, airMat);
  // tumbleweeds, in from the desert and up the road
  const b = bag(61); for (let i = 0; i < 20; i++) b.add(new THREE.TorusGeometry(0.2 + r() * 0.17, 0.011, 3, 11, 3 + r() * 3).rotateX(r() * TAU).rotateY(r() * TAU).translate((r() - 0.5) * 0.16, (r() - 0.5) * 0.16, (r() - 0.5) * 0.16), [0x9a7a48, 0x7c5e36, 0xb0905a][i % 3]!);
  const ball = b.mesh(solid).geometry; if (!ball.getAttribute("wear")) ball.setAttribute("wear", new THREE.BufferAttribute(new Float32Array(ball.getAttribute("position").count), 1));
  // the shader reads a point's own place for its wear and light, which a rolling thing does not keep: it has a plain coat
  const weedMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }), rolls = Array.from({ length: 5 }, (_, i) => ({ x: (i % 2 ? -1 : 1) * (2.2 + r() * 2.8), v: 2 + r() * 1.7, at: r() * 124, s: 0.8 + r() * 0.6, f: r() * 9 })), weeds = new THREE.InstancedMesh(ball, weedMat, rolls.length);
  weeds.castShadow = true;
  for (const o of [halos, shines, weeds, dust]) o.frustumCulled = false;
  group.add(halos, shines, weeds, dust);

  return {
    group, solid, glass,
    /** One frame: `you` and the camera in the town's metres. `rims` are two lights to stand behind you, so you are never a black shape on a dark road. */
    update(clock: number, night: number, you: P3, cam: P3, rims: readonly THREE.PointLight[]) {
      u.uWind.value = clock; u.uNight.value = night; haloMat.uniforms.uPower!.value = 0.62 * night; shineMat.uniforms.uPower!.value = 0.36 * night; halos.visible = shines.visible = night > 0.02;
      airMat.uniforms.uEye!.value.set(cam.x, 0, cam.z); airMat.uniforms.uTint!.value.setRGB(0.86, 0.62, 0.38).multiplyScalar(1 - 0.9 * night);
      if (halos.visible) {
        lits.forEach((l, i) => {
          // a flat mirror would show it here; a worn one draws it out toward you
          const h = cam.y, t = h / (h + l.up), dx = l.x - cam.x, dz = l.z - cam.z, d = Math.hypot(dx, dz), long = clamp(d * 0.62, 3, 30);
          shines.setMatrixAt(i, m4.compose(v.set(cam.x + dx * t, 0.05, cam.z + dz * t), q4.setFromEuler(e3.set(0, Math.atan2(dx, dz), 0)), s3.set((l.neon ? 1.25 : 0.5) + d * 0.014, 1, long)));
        });
        shines.instanceMatrix.needsUpdate = true;
      }
      rolls.forEach((q, i) => {
        const gone = q.at + clock * q.v + Math.sin(clock * 0.5 + q.f) * 1.4, z = -121 + (gone % 124), hop = Math.abs(Math.sin(gone * 0.9 + q.f)) * 0.22; let x = q.x + Math.sin(z * 0.11 + q.f) * 1.3;
        const near = Math.hypot(x - you.x, z - you.z); if (near < 1.3 && you.y < 1) x += (x < you.x ? -1 : 1) * (1.3 - near); // round you, not through you
        weeds.setMatrixAt(i, m4.compose(v.set(x, 0.36 * q.s + hop, z), q4.setFromEuler(e3.set(gone / (0.36 * q.s), q.f, 0)), s3.setScalar(q.s * clamp(Math.min(z + 121, 3 - z) / 5, 0.001, 1))));
      });
      weeds.instanceMatrix.needsUpdate = true;
      const dx = you.x - cam.x, dz = you.z - cam.z, d = Math.hypot(dx, dz) || 1, fx = dx / d, fz = dz / d;
      rims.forEach((l, k) => {
        // each side takes the colour of the strongest sign on that side of you
        const side = k ? 1 : -1; let best = 0, tint: THREE.Color | null = null;
        for (const q of lits) { const ex = q.x - you.x, ez = q.z - you.z, w = (q.neon ? 2.2 : 1) / (6 + ex * ex + ez * ez); if ((ex * -fz + ez * fx) * side > 0 && w > best) { best = w; tint = q.tint; } }
        l.position.set(you.x + fx * 0.75 - fz * side * 0.95, you.y + 1.9, you.z + fz * 0.75 + fx * side * 0.95); l.distance = 3.4; l.intensity = tint ? 36 * night : 0; if (tint) l.color.copy(tint);
      });
    },
    dispose() { u.uSigns.value.dispose(); air.dispose(); for (const m of [solid, glass, haloMat, shineMat, airMat, weedMat]) m.dispose(); },
  };
}

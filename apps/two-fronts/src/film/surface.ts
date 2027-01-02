// What the film's hard things are made of. Paint that has worn to bare metal along its edges, scratched, dusty and
// streaked, worked out in each part's own space so no part needs a texture laid on it. How sharp an edge is comes from how
// fast the surface turns under the pixel, so every bevel wears by itself. `size` is how big the marks are, in metres.
import * as THREE from "three";

export const NOISE = /* glsl */`
  float n31(vec3 p) { p = fract(p * vec3(0.1031, 0.11369, 0.13787)); p += dot(p, p.yzx + 19.19); return fract((p.x + p.y) * p.z); }
  float vn(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(n31(i), n31(i + vec3(1,0,0)), f.x), mix(n31(i + vec3(0,1,0)), n31(i + vec3(1,1,0)), f.x), f.y), mix(mix(n31(i + vec3(0,0,1)), n31(i + vec3(1,0,1)), f.x), mix(n31(i + vec3(0,1,1)), n31(i + vec3(1,1,1)), f.x), f.y), f.z); }
  float fbm(vec3 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++) { s += a * vn(p); p = p * 2.03 + 7.1; a *= 0.5; } return s; }`;

export interface Finish {
  color: number; rough?: number; metal?: number; size?: number;
  /** What shows where the paint is gone, and how much of it is gone, 0 to 1. */ under?: number; wear?: number;
  /** Dust and mud, 0 to 1, and its colour. */ dirt?: number; mud?: number;
  /** Seams every so many metres, 0 for none. */ seams?: number;
  /** How deep the grain is: cast metal, leather, cloth. */ grain?: number; weave?: boolean; clear?: number;
}
const made = new Map<string, THREE.MeshPhysicalMaterial>();
export function surface(f: Finish): THREE.MeshPhysicalMaterial {
  const id = JSON.stringify(f), had = made.get(id);
  if (had) return had;
  const { color, rough = 0.5, metal = 0.1, size = 0.05, under = 0x9ba0a6, wear = 0.4, dirt = 0.3, mud = 0x3a2f24, seams = 0, grain = 0.3, weave = false, clear = 0 } = f;
  const m = new THREE.MeshPhysicalMaterial({ color, roughness: rough, metalness: metal, clearcoat: clear, clearcoatRoughness: 0.25 });
  const n = (x: number) => x.toFixed(4), c = (h: number) => { const k = new THREE.Color(h); return `vec3(${n(k.r)}, ${n(k.g)}, ${n(k.b)})`; };
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vP; varying vec3 vO; varying float vUp;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvP = position, vO = normal, vUp = normalize(mat3(modelMatrix) * normal).y;");
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", `#include <common>
        varying vec3 vP; varying vec3 vO; varying float vUp; ${NOISE}
        float bare = 0.0, filth = 0.0, seam = 0.0, high = 0.0;
        vec3 knock(vec3 N, float h) { vec3 p = -vViewPosition, sx = dFdx(p), sy = dFdy(p), a = cross(sy, N), b = cross(N, sx); float det = dot(sx, a); return normalize(abs(det) * N - sign(det) * (dFdx(h) * a + dFdy(h) * b)); }`)
      .replace("#include <color_fragment>", `#include <color_fragment>
        vec3 q = vP / ${n(size)};
        float turn = length(fwidth(normalize(vNormal))) / max(1e-5, length(fwidth(vViewPosition))) * ${n(size)};
        float big = fbm(q * 0.35), fine = fbm(q * 2.3 + 11.0);
        float scratch = smoothstep(0.80, 0.86, vn(vec3(q.x * 0.35 + q.y * 2.2, q.y * 0.3 - q.z * 0.2, q.z * 5.0) * 2.1)) * smoothstep(0.5, 0.7, big);
        bare = clamp(smoothstep(0.35, 1.0, turn * 1.1 + fine * 0.9 - 0.45) + scratch * 0.6 + smoothstep(0.70, 0.76, fine * 0.55 + big * 0.5), 0.0, 1.0) * ${n(wear)};
        ${seams ? `vec3 an = abs(vO); vec2 sq = (an.x > an.y && an.x > an.z ? vP.zy : an.y > an.z ? vP.xz : vP.xy) / ${n(seams)};
        float row = floor(sq.y); vec2 cell = vec2(sq.x * 0.6 + n31(vec3(row, 3.0, 1.0)), sq.y), e = abs(fract(cell) - 0.5);
        vec2 fe = fwidth(cell); seam = max(smoothstep(0.5 - 0.014 - fe.x, 0.5 - 0.008, e.x), smoothstep(0.5 - 0.02 - fe.y, 0.5 - 0.012, e.y)) * (1.0 - smoothstep(0.1, 0.4, max(fe.x, fe.y)));
        diffuseColor.rgb *= 0.78 + 0.44 * n31(vec3(floor(cell), 7.0));` : ""}
        filth = clamp(smoothstep(0.35, 0.75, big + 0.18 * vUp + 0.25 * (fine - 0.5)), 0.0, 1.0) * ${n(dirt)};
        diffuseColor.rgb *= 0.86 + 0.28 * fine;
        diffuseColor.rgb = mix(diffuseColor.rgb, ${c(under)} * (0.7 + 0.5 * fine), bare);
        diffuseColor.rgb = mix(diffuseColor.rgb, ${c(mud)} * (0.6 + 0.8 * fine), filth);
        diffuseColor.rgb *= 1.0 - 0.8 * seam;
        high = ${weave ? `(sin(q.x * 40.0) * sin(q.y * 40.0 + q.z * 40.0)) * 0.05 + fine * 0.3` : `fine * 0.25 + vn(q * 9.0) * 0.12`} - bare * 0.25 - seam * 0.8;`)
      .replace("#include <roughnessmap_fragment>", `float roughnessFactor = clamp(mix(mix(roughness * (0.75 + 0.5 * big), 0.34 + 0.2 * fine, bare), 0.95, filth), 0.06, 1.0);`)
      .replace("#include <metalnessmap_fragment>", `float metalnessFactor = mix(mix(metalness, ${under === 0x9ba0a6 ? "1.0" : "0.0"}, bare), 0.0, filth);`)
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>\nnormal = knock(normal, high * ${n(size * grain)});`);
  };
  m.customProgramCacheKey = () => id;
  made.set(id, m);
  return m;
}
/** Something that shines by itself, `k` times as bright as the paper white. */
export const lamp = (color: number, k = 4) => new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k) });

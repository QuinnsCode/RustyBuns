// The rock and the floor of the caves and the dungeons: one material patched so its colour, its lean and its shine come
// from a noise read at the spot in the world, not from a picture. So a wall and the floor under it share their beds and
// their cracks, nothing is stretched over a tall boulder, and there is no file to load.
import * as THREE from "three";
import { mulberry32 } from "@rustybuns/util";

/** The stone's noise in GLSL: `sNoise` 0 to 1 at a spot in space, `sHigh` how far the rock stands out there. */
export const STONE_GLSL = `
float sHash(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float sNoise(vec3 p) {
  vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(sHash(i), sHash(i + vec3(1, 0, 0)), f.x), mix(sHash(i + vec3(0, 1, 0)), sHash(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(sHash(i + vec3(0, 0, 1)), sHash(i + vec3(1, 0, 1)), f.x), mix(sHash(i + vec3(0, 1, 1)), sHash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
// lumps, then grit; the beds lie flat, so a wall is cut in shelves
float sHigh(vec3 p) { return 0.55 * sNoise(p * vec3(1.1, 2.6, 1.1)) + 0.3 * sNoise(p * vec3(3.4, 6.0, 3.4)) + 0.15 * sNoise(p * 13.0); }
`;
/** Dresses `mat` as rock, on top of whatever it already does; `floor` packs it into trodden earth with grit and damp in the hollows. */
export function stony(mat: THREE.MeshStandardMaterial, floor = false): THREE.MeshStandardMaterial {
  const was = mat.onBeforeCompile, key = mat.customProgramCacheKey.call(mat);
  mat.onBeforeCompile = (sh, r) => {
    was.call(mat, sh, r);
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vStone;").replace("#include <project_vertex>", `#include <project_vertex>
  vec4 sAt = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
  sAt = instanceMatrix * sAt;
  #endif
  vStone = (modelMatrix * sAt).xyz;`);
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vStone;" + STONE_GLSL)
      .replace("#include <map_fragment>", `#include <map_fragment>
  float sFar = 1.0 - smoothstep(10.0, 26.0, distance(vStone, cameraPosition));
  float sH = sHigh(vStone), sBig = sNoise(vStone * 0.35 + 7.0);
  float sSplit = abs(sNoise(vStone * vec3(0.9, 0.5, 0.9) + 0.5 * sNoise(vStone * 3.7) + 0.24 * sNoise(vStone * 11.0)) - 0.5);
  float sCrack = (1.0 - smoothstep(0.0, ${floor ? "0.012" : "0.02"}, sSplit)) * smoothstep(0.42, 0.62, sNoise(vStone * 0.8 + 31.0)) * ${floor ? "0.6" : "0.85"};
  float sBed = ${floor ? "0.5" : "0.5 + 0.5 * sin(vStone.y * 5.2 + 5.0 * sBig + 1.6 * sH)"}, sDamp = smoothstep(0.52, 0.72, sNoise(vStone * 0.28 + 19.0)) * (1.0 - smoothstep(0.3, 0.6, sH));
  diffuseColor.rgb *= (0.5 + 0.85 * sH) * mix(0.8, 1.14, sBed) * mix(0.82, 1.12, sBig) * (1.0 - 0.75 * sCrack) * (1.0 - 0.42 * sDamp);
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.86, 0.98, 1.1), sBig * 0.5);`)
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\n  roughnessFactor = mix(roughnessFactor, 0.32, sDamp);")
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
  if (sFar > 0.0) {
    const float E = 0.035;
    vec3 sG = vec3(sHigh(vStone + vec3(E, 0, 0)), sHigh(vStone + vec3(0, E, 0)), sHigh(vStone + vec3(0, 0, E))) - sH;
    sG = (viewMatrix * vec4(sG / E, 0.0)).xyz;
    normal = normalize(normal - (sG - normal * dot(sG, normal)) * ${floor ? "0.2" : "0.26"} * sFar * (1.0 - 0.7 * sDamp));
  }`);
  };
  mat.customProgramCacheKey = () => `stony-${floor}-${key}`;
  return mat;
}

/** A craggy boulder, about 1 in every direction: a ball broken into faces, its corners pushed in and out. */
export function crag(seed: number, detail = 1): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(1, detail), p = g.getAttribute("position"), rnd = mulberry32(seed), push = new Map<string, number>();
  for (let i = 0; i < p.count; i++) {
    const key = `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`, k = push.get(key) ?? 0.8 + rnd() * 0.36;
    push.set(key, k); p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k);
  }
  g.computeVertexNormals();
  return g;
}

/** Metres up a holed stone its hole is. */
export const HOLE_UP = 2.5;
/** The trail's standing stone, on its foot and half a metre into the ground: a slab a person and a half tall, rough all
 * round, with a hole worn through it near the top. It faces along z. */
export function holedStone(): THREE.BufferGeometry {
  const rnd = mulberry32(77), edge: [number, number][] = [[-0.72, -0.5], [-0.78, 0.4], [-0.66, 1.2], [-0.7, 1.9], [-0.6, 2.6], [-0.42, 3.1], [-0.1, 3.38], [0.26, 3.26], [0.5, 2.9], [0.62, 2.3], [0.58, 1.6], [0.7, 0.9], [0.76, 0.2], [0.7, -0.5]];
  const slab = new THREE.Shape(edge.map(([x, y]) => new THREE.Vector2(x, y))), hole = new THREE.Path();
  for (let i = 0; i <= 12; i++) { const a = -(i / 12) * Math.PI * 2, r = 0.31 + (i % 12 ? 0.05 * rnd() : 0); if (i) hole.lineTo(Math.cos(a) * r, HOLE_UP + Math.sin(a) * r); else hole.moveTo(r, HOLE_UP); }
  slab.holes.push(hole);
  const g = new THREE.ExtrudeGeometry(slab, { depth: 0.34, bevelEnabled: true, bevelThickness: 0.13, bevelSize: 0.1, bevelOffset: -0.1, bevelSegments: 2 }).translate(0, 0, -0.17);
  g.computeVertexNormals();
  return g;
}

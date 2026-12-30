// The forest up close. The battle's own trees and ground stand where they stand; here their bark gets furrows and moss,
// the floor gets litter, moss and wet, and small things grow where the lens is: blades, leaves, pebbles, roots, mist.
import * as THREE from "three";
import { NOISE } from "./surface.ts";

const seeded = (s: number) => () => ((s = (Math.imul(s, 1103515245) + 12345) >>> 0) / 4294967296);
const BUMP = `vec3 knock(vec3 N, float h) { vec3 p = -vViewPosition, sx = dFdx(p), sy = dFdy(p), a = cross(sy, N), b = cross(N, sx); float det = dot(sx, a); return normalize(abs(det) * N - sign(det) * (dFdx(h) * a + dFdy(h) * b)); }`;
function patch(m: THREE.MeshStandardMaterial, id: string, color: string, rough: string) {
  m.map = null;
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vW; varying vec3 vG;").replace("#include <project_vertex>", `#include <project_vertex>
      vec4 at = vec4(transformed, 1.0); vec3 gn = normal;
      #ifdef USE_INSTANCING
        at = instanceMatrix * at; gn = mat3(instanceMatrix) * gn;
      #endif
      vW = (modelMatrix * at).xyz, vG = normalize(mat3(modelMatrix) * gn);`);
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", `#include <common>\nvarying vec3 vW; varying vec3 vG; ${NOISE} ${BUMP} float high = 0.0, wet = 0.0;`)
      .replace("#include <color_fragment>", `#include <color_fragment>\n${color}`)
      .replace("#include <roughnessmap_fragment>", `float roughnessFactor = ${rough};`)
      .replace("#include <normal_fragment_maps>", "#include <normal_fragment_maps>\nfloat far_ = length(vViewPosition); normal = normalize(mix(knock(normal, high), normal, smoothstep(14.0, 40.0, far_)));");
  };
  m.customProgramCacheKey = () => id, m.needsUpdate = true;
}
const BARK = `float a = atan(vG.z, vG.x); vec3 q = vec3(vW.x * 2.6, vW.y * 0.32, vW.z * 2.6) + vec3(fbm(vW * 0.7)) * 1.1;
  float ridge = 1.0 - abs(2.0 * vn(q * 1.6) - 1.0), fibre = vn(vec3(vW.x * 26.0, vW.y * 1.6, vW.z * 26.0)), crack = smoothstep(0.62, 0.95, ridge);
  float mossy = smoothstep(0.50, 0.68, fbm(vW * 0.9 + 4.0) + 0.16 * vG.x + 0.30 * smoothstep(3.5, 0.0, vW.y)) * (1.0 - crack * 0.6), tuft = fbm(vW * 21.0);
  diffuseColor.rgb = mix(vec3(0.115, 0.062, 0.036), vec3(0.21, 0.125, 0.075), fibre * 0.7 + 0.3 * vn(q * 3.0)) * mix(1.0, 0.16, crack);
  diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.018, 0.045, 0.012), vec3(0.085, 0.14, 0.03), tuft), mossy);
  high = (-crack * 0.075 + fibre * 0.012) * (1.0 - mossy * 0.6) + mossy * tuft * 0.05;`;
const FLOOR = `float big = fbm(vW * 0.55), mid = fbm(vW * 3.1 + 7.0), fine = fbm(vW * 17.0), bits = 0.0;
  for (int i = 0; i < 4; i++) { float a = float(i) * 0.83 + 0.4, ca = cos(a), sa = sin(a); vec2 u = mat2(ca, sa, -sa, ca) * (vW.xz + 0.09 * vec2(vn(vW * 6.0 + float(i)), vn(vW * 6.0 + 9.0))); bits = max(bits, smoothstep(0.66, 0.86, vn(vec3(u.x * 9.0, float(i) * 5.0, u.y * 58.0)))); }
  float mossy = smoothstep(0.44, 0.60, big * 0.6 + mid * 0.45);
  wet = smoothstep(0.42, 0.33, big * 0.75 + mid * 0.25);
  vec3 litter = mix(vec3(0.045, 0.027, 0.016), vec3(0.17, 0.10, 0.05), bits * 0.85) * (0.6 + 0.8 * fine);
  diffuseColor.rgb = mix(litter, mix(vec3(0.014, 0.034, 0.010), vec3(0.075, 0.125, 0.028), fine), mossy) * (1.0 - 0.55 * wet);
  high = (fine * 0.045 + mossy * mid * 0.07 + bits * 0.012) * (1.0 - wet * 0.85);`;
/** Goes over a built battle world and gives its bark and floor their close-up selves. */
export function dress(scene: THREE.Scene) {
  const trunks: THREE.InstancedMesh[] = [], bark = new Set<THREE.Material>();
  let frond: THREE.Texture | undefined;
  scene.traverse((o) => {
    // The sun's dapples are flat squares: up close, at night, they read as paper on the floor.
    if (o instanceof THREE.Mesh && o.material instanceof THREE.MeshBasicMaterial && o.material.blending === THREE.AdditiveBlending && o.geometry instanceof THREE.PlaneGeometry && (o.material.map?.image as { height: number } | undefined)?.height === 64) o.visible = false;
    if (!(o instanceof THREE.Mesh) || !(o.material instanceof THREE.MeshStandardMaterial)) return;
    // The trees come in tiles that share one bark, which loses its picture the first time it is met.
    if ((o.material.map?.image as { height: number } | undefined)?.height === 512) bark.add(o.material);
    if (bark.has(o.material) && o instanceof THREE.InstancedMesh && o.geometry instanceof THREE.LatheGeometry && o.castShadow && o.count) trunks.push(o);
    if (!o.material.map) return;
    const img = o.material.map.image as { width: number; height: number } | undefined;
    if (img?.width === 64 && img.height === 256) frond ??= o.material.map;
    if (img?.width === 128 && img.height === 512) patch(o.material, "film.bark", BARK, "mix(0.95, 0.75, crack)");
    else if (img?.width === 256 && img.height === 256 && o.material.vertexColors) patch(o.material, "film.floor", FLOOR, "mix(0.97, 0.34, wet)");
  });
  for (const t of trunks) crown(scene, t, frond);
}
/** The battle's trees stop flat, out of its camera's sight. The film flies past the tops, so they taper and carry boughs. */
function crown(scene: THREE.Scene, trunk: THREE.InstancedMesh, frond?: THREE.Texture) {
  const like = (g: THREE.BufferGeometry, m: THREE.Material) => { const i = new THREE.InstancedMesh(g, m, trunk.count); i.instanceMatrix = trunk.instanceMatrix, i.frustumCulled = false, i.castShadow = true, i.receiveShadow = true, scene.add(i); };
  like(new THREE.LatheGeometry([[0.5, 0.995], [0.36, 1.02], [0.2, 1.05], [0.02, 1.1]].map(([x, y]) => new THREE.Vector2(x, y)), 16), trunk.material as THREE.Material);
  if (!frond) return;
  const r = seeded(19), pos: number[] = [], uv: number[] = [], nor: number[] = [], idx: number[] = [];
  for (let tier = 0; tier < 11; tier++) for (let i = 0; i < 9; i++) {
    const a = i * 0.698 + tier * 0.9 + r() * 0.4, y = 0.93 + tier * 0.0145, len = (1.55 - tier * 0.12) * (0.75 + r() * 0.5), wide = 0.3 * (1 - tier * 0.05), ca = Math.cos(a), sa = Math.sin(a), n = pos.length / 3;
    for (let j = 0; j <= 5; j++) { const v = j / 5, d = 0.1 + v * len, up = y + 0.008 * Math.sin(v * 2.4) - 0.028 * v * v; for (const s of [-1, 1]) pos.push(ca * d - sa * s * wide, up - 0.006, sa * d + ca * s * wide), uv.push((s + 1) / 2, v), nor.push(ca * 0.3, 0.9, sa * 0.3); if (j < 5) { const q = n + j * 2; idx.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); } }
  }
  const g = new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)).setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)).setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setIndex(idx), like(g, new THREE.MeshStandardMaterial({ map: frond, alphaTest: 0.4, side: THREE.DoubleSide, color: 0x4d6b38, roughness: 0.85 }));
}

/** What grows and lies about in the clearing. `bare` says where nothing should. */
export function undergrowth(on: THREE.Object3D, y: (x: number, z: number) => number, bare: (x: number, z: number) => boolean, reach = 11) {
  const r = seeded(77), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3(), c = new THREE.Color();
  const scatter = (g: THREE.BufferGeometry, m: THREE.Material, n: number, at: (i: number) => { x: number; z: number; up?: number; rx?: number; ry: number; rz?: number; s: number; tint?: number } | undefined, shadow = false) => {
    const i = new THREE.InstancedMesh(g, m, n); let k = 0;
    for (let j = 0; j < n; j++) { const o = at(j); if (!o || bare(o.x, o.z)) continue; m4.compose(p.set(o.x, y(o.x, o.z) + (o.up ?? 0), o.z), q.setFromEuler(e.set(o.rx ?? 0, o.ry, o.rz ?? 0)), s.setScalar(o.s)), i.setMatrixAt(k, m4), i.setColorAt(k, c.set(o.tint ?? 0xffffff)), k++; }
    i.count = k, i.castShadow = shadow, i.receiveShadow = true, i.frustumCulled = false, on.add(i);
  };
  // Grass and sedge, in tussocks.
  const tuft: number[] = [], nor: number[] = [];
  for (let b = 0; b < 16; b++) {
    const a = r() * 6.28, d = r() * 0.07, h = 0.12 + r() * 0.2, lean = 0.05 + r() * 0.16, w = 0.0055, ca = Math.cos(a), sa = Math.sin(a);
    for (let j = 0; j < 4; j++) { const f = (v: number, side: number) => { const l = lean * v * v, x = ca * (d + l) - sa * side * w * (1 - v), z = sa * (d + l) + ca * side * w * (1 - v); return [x, h * v * (1 - 0.18 * v), z]; }, v0 = j / 4, v1 = (j + 1) / 4; tuft.push(...f(v0, -1), ...f(v0, 1), ...f(v1, 1), ...f(v0, -1), ...f(v1, 1), ...f(v1, -1)); for (let n = 0; n < 6; n++) nor.push(ca * 0.3, 0.9, sa * 0.3); }
  }
  const grass = new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(tuft, 3)).setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  const beds = Array.from({ length: 34 }, () => { const a = r() * 6.28, d = 2.2 + r() * reach; return [Math.cos(a) * d, Math.sin(a) * d - 1.5, 0.5 + r() * 1.1] as const; });
  scatter(grass, new THREE.MeshStandardMaterial({ roughness: 0.75, side: THREE.DoubleSide }), 2600, (i) => { const [x, z, w] = beds[i % beds.length]!, a = r() * 6.28, d = Math.sqrt(r()) * w; return { x: x + Math.cos(a) * d, z: z + Math.sin(a) * d, ry: r() * 6.28, s: 0.6 + r() * 0.9, tint: [0x35521f, 0x46662a, 0x2a4620, 0x5d6a30][Math.floor(r() * 4)]! }; });
  // Fallen leaves, curled.
  const leaf = new THREE.PlaneGeometry(0.1, 0.055, 6, 3), lp = leaf.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < lp.count; i++) { const u = lp.getX(i) / 0.05; lp.setY(i, lp.getY(i) * Math.sqrt(Math.max(0.02, 1 - u * u))), lp.setZ(i, u * u * 0.02 + Math.abs(lp.getY(i)) * 0.35); }
  leaf.rotateX(-Math.PI / 2), leaf.computeVertexNormals();
  scatter(leaf, new THREE.MeshStandardMaterial({ roughness: 0.6, side: THREE.DoubleSide }), 1500, () => { const a = r() * 6.28, d = 0.6 + Math.sqrt(r()) * reach; return { x: Math.cos(a) * d, z: Math.sin(a) * d - 1, up: 0.012, ry: r() * 6.28, rx: (r() - 0.5) * 0.5, s: 0.5 + r(), tint: [0x7a4a1e, 0x5a3416, 0x8e6a2c, 0x46401e, 0x6e2c14][Math.floor(r() * 5)]! }; }, true);
  const pebble = new THREE.IcosahedronGeometry(0.05, 2), pp = pebble.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pp.count; i++) { const x = pp.getX(i), py = pp.getY(i), z = pp.getZ(i), k = 1 + 0.22 * Math.sin(x * 70 + py * 50) * Math.sin(z * 60); pp.setXYZ(i, x * k, py * k * 0.6, z * k); }
  pebble.computeVertexNormals();
  scatter(pebble, new THREE.MeshStandardMaterial({ roughness: 0.7 }), 500, () => { const a = r() * 6.28, d = 0.8 + r() * reach; return { x: Math.cos(a) * d, z: Math.sin(a) * d - 1, up: 0.01, ry: r() * 6.28, s: 0.3 + r() ** 3 * 2.6, tint: [0x5b5750, 0x474540, 0x6a6254][Math.floor(r() * 3)]! }; }, true);
}
/** Low mist: soft sheets that drift. Hands back what moves them. */
export function mist(on: THREE.Object3D, map: THREE.Texture, color: number, thick: number, spots: readonly (readonly [number, number, number, number])[]) {
  const all = spots.map(([x, y, z, s], i) => { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map, color, transparent: true, opacity: thick, depthWrite: false, fog: false })); m.position.set(x, y, z), m.scale.set(s, s * 0.32, 1), on.add(m); return { m, x, i }; });
  return (t: number) => { for (const { m, x, i } of all) m.position.x = x + Math.sin(t * 0.13 + i * 1.7) * 0.6 + t * 0.05; };
}

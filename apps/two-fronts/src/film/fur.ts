// Fur for a close lens: a pelt is drawn as a stack of thin shells, each one a slice through every hair, so it has a real
// edge against the light, casts shade into itself and lies the way it was combed. Film only: it is far too heavy for a
// battle. A pelt is gathered part by part, like a Kit, each part with its own colour and hair length.
import * as THREE from "three";
import { mergeGeometries, mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";

type V3 = readonly [number, number, number];
export interface Lie { x?: number; y?: number; z?: number; rx?: number; ry?: number; rz?: number; s?: number | V3 }
/** Hair length in metres and colour, for the whole part or worked out from where on it (in the part's own space). */
export interface Coat { tint: number | ((p: THREE.Vector3) => THREE.Color); long: number | ((p: THREE.Vector3) => number) }

/** A smooth lump: a ball of radius `r` pushed about by `shape`, which says how far out it goes along each direction. */
export function blob(r: number, shape: (d: THREE.Vector3) => number = () => 1, detail = 20) {
  const g = new THREE.IcosahedronGeometry(1, detail);
  g.deleteAttribute("uv"), g.deleteAttribute("normal");
  const m = mergeVertices(g), p = m.attributes.position as THREE.BufferAttribute, d = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) d.fromBufferAttribute(p, i).normalize(), d.multiplyScalar(r * shape(d)), p.setXYZ(i, d.x, d.y, d.z);
  m.computeVertexNormals();
  return m;
}
/** A bump on a blob: `k` high, falling off over `wide` radians round the direction (x, y, z). */
export const bump = (d: THREE.Vector3, x: number, y: number, z: number, wide: number, k: number) => {
  const l = Math.hypot(x, y, z), a = Math.acos(Math.min(1, Math.max(-1, (d.x * x + d.y * y + d.z * z) / l))) / wide;
  return k * Math.exp(-a * a);
};
/** A limb: thick `a` at its top, `b` at the end, hanging `len` down from its joint, rounded both ends. */
export function limb(a: number, b: number, len: number) {
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i <= 8; i++) { const q = (i / 8) * Math.PI / 2; pts.push(new THREE.Vector2(Math.sin(q) * b, -len + b - Math.cos(q) * b)); }
  for (let i = 1; i < 6; i++) pts.push(new THREE.Vector2(b + (a - b) * (i / 6) ** 0.8, -len + b + (len - b) * (i / 6)));
  for (let i = 0; i <= 8; i++) { const q = (i / 8) * Math.PI / 2; pts.push(new THREE.Vector2(Math.max(1e-4, Math.cos(q) * a), Math.sin(q) * a)); }
  const g = new THREE.LatheGeometry(pts, 24);
  g.deleteAttribute("uv"), g.deleteAttribute("normal");
  const m = mergeVertices(g, 1e-4);
  m.computeVertexNormals();
  return m;
}

const HASH = /* glsl */`
  float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  vec2 h22(vec2 p) { float n = h21(p); return vec2(n, h21(p + n + 17.17)); }`;
/** Shells: hairs `density` to the metre, `clump` how much they mat together at the tips. */
function hair(density: number, clump: number) {
  const m = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.62, metalness: 0, sheen: 0.7, sheenRoughness: 0.45, sheenColor: new THREE.Color(0x8a6a48), envMapIntensity: 0.8 });
  m.alphaToCoverage = true;
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", `#include <common>
        attribute float hairLen; attribute float shell; varying vec3 vP; varying vec3 vO; varying float vH;`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        vP = position, vO = normal, vH = shell;
        vec3 swirl = vec3(sin(position.y * 13.0 + position.z * 9.0), -1.6, sin(position.x * 12.0 - position.y * 8.0)) * vec3(0.7, 1.0, 0.7);
        vec3 comb = swirl - normal * dot(swirl, normal);
        transformed += normal * hairLen * shell * (1.0 - 0.25 * shell) + comb * hairLen * 0.42 * shell * shell;`);
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", `#include <common>
        varying vec3 vP; varying vec3 vO; varying float vH; ${HASH}`)
      .replace("#include <color_fragment>", `#include <color_fragment>
        vec3 an = abs(vO);
        vec2 uv = (an.x > an.y && an.x > an.z ? vP.zy : an.y > an.z ? vP.xz : vP.xy) * ${density.toFixed(1)};
        vec2 tuft = floor(uv / 7.0), mid = (tuft + 0.2 + 0.6 * h22(tuft)) * 7.0;
        uv = mix(uv, mid + (uv - mid) * 0.35, vH * vH * ${clump.toFixed(2)} * h21(tuft + 3.0));
        vec2 id = floor(uv), of = fract(uv) - 0.5 - (h22(id) - 0.5) * 0.55;
        float tall = 0.45 + 0.55 * h21(id + 9.0), thick = mix(0.62, 0.1, pow(vH / tall, 0.8)), d = length(of), fw = fwidth(d) + 1e-4;
        float cover = vH <= 0.001 ? 1.0 : (vH > tall ? 0.0 : 1.0 - smoothstep(thick - fw, thick + fw, d));
        // Far off, where a hair is thinner than a pixel, the coat closes up to a soft edge.
        cover = mix(cover, step(vH, 0.72), smoothstep(0.7, 1.6, fw));
        if (cover < 0.08) discard;
        diffuseColor.a = cover;
        diffuseColor.rgb *= mix(0.16, 1.18, pow(vH, 0.75)) * (0.72 + 0.56 * h21(id + 31.0)) * (0.82 + 0.36 * h21(tuft + 5.0));`);
  };
  m.customProgramCacheKey = () => `hair:${density}:${clump}`;
  return m;
}
const coats = new Map<string, THREE.Material>();
const coat = (key: string, make: () => THREE.Material) => { let m = coats.get(key); if (!m) coats.set(key, (m = make())); return m; };

/** Gathers a pelt's parts for the joints they hang on, then grows the hair. */
export class Pelt {
  private parts = new Map<THREE.Object3D, THREE.BufferGeometry[]>();
  add(on: THREE.Object3D, geo: THREE.BufferGeometry, c: Coat, p: Lie = {}) {
    const g = geo.index ? geo : mergeVertices(geo), n = g.attributes.position!.count, v = new THREE.Vector3(), col = new Float32Array(n * 3), len = new Float32Array(n), flat = typeof c.tint === "number" ? new THREE.Color(c.tint) : undefined;
    g.deleteAttribute("uv");
    for (let i = 0; i < n; i++) {
      v.fromBufferAttribute(g.attributes.position as THREE.BufferAttribute, i);
      (flat ?? (c.tint as (p: THREE.Vector3) => THREE.Color)(v)).toArray(col, i * 3);
      len[i] = typeof c.long === "number" ? c.long : c.long(v);
    }
    g.setAttribute("color", new THREE.BufferAttribute(col, 3)), g.setAttribute("hairLen", new THREE.BufferAttribute(len, 1));
    const s = p.s ?? 1, sv = typeof s === "number" ? [s, s, s] as const : s;
    g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(p.x ?? 0, p.y ?? 0, p.z ?? 0), new THREE.Quaternion().setFromEuler(new THREE.Euler(p.rx ?? 0, p.ry ?? 0, p.rz ?? 0)), new THREE.Vector3(...sv)));
    this.parts.set(on, [...(this.parts.get(on) ?? []), g]);
    return this;
  }
  /** `shells` slices; the nearer the lens, the more it needs. */
  grow(shells: number, density = 150, clump = 0.8) {
    for (const [on, geos] of this.parts) {
      const g = mergeGeometries(geos), at = new Float32Array(shells);
      const skin = new THREE.Mesh(g, coat("skin", () => { const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }); m.color.setScalar(0.12); return m; }));
      skin.castShadow = skin.receiveShadow = true;
      for (let i = 0; i < shells; i++) at[i] = (i + 1) / shells;
      const many = new THREE.InstancedBufferGeometry();
      many.index = g.index;
      for (const [name, a] of Object.entries(g.attributes)) many.setAttribute(name, a);
      many.setAttribute("shell", new THREE.InstancedBufferAttribute(at, 1)), many.instanceCount = shells;
      g.computeBoundingSphere(), many.boundingSphere = g.boundingSphere!.clone(), many.boundingSphere.radius += 0.15;
      const hairs = new THREE.Mesh(many, coat(`hair:${density}:${clump}`, () => hair(density, clump)));
      hairs.receiveShadow = true;
      on.add(skin, hairs);
    }
  }
}

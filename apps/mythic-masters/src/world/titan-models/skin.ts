// What the titans are made of: a mesh builder (grids lofted from a function, and fields of blended blobs), and one
// patched standard material a titan wears whole, so its hide, teeth and eyes are a single draw call.
//
// A sea titan is modelled lying straight along x and bent on the GPU: `uSpine` holds its centreline as joints from nose
// to tail, and every vertex rides the frame at its own x. The detail (pores, scales, scars) is worked out per pixel in
// the straight rest pose, so it stays stuck to the skin and keeps going as you come closer.
import * as THREE from "three";
import { clamp } from "@rustybuns/util";

export type V3 = readonly [number, number, number];
/** What a patch of skin is: its colour, roughness, glow (the colour given out, 0 none), and `kind`, which the titan's own GLSL reads. */
export interface Paint { color: number; rough?: number; glow?: number; kind?: number }
/** How a vertex moves on a sea titan: with the lower jaw, the pushed-out upper jaw, the gills' pump, a fin's flap (0..1 out to its tip). */
export type Rig = readonly [jaw: number, upper: number, gill: number, flap: number];
const STILL: Rig = [0, 0, 0, 0];

/** Collects a titan's vertices and triangles, then bakes them into one geometry. */
export class Clay {
  readonly pos: number[] = [];
  private readonly col: number[] = [];
  private readonly mat: number[] = [];
  private readonly rig: number[] = [];
  private readonly idx: number[] = [];
  private readonly c = new THREE.Color();
  get count() { return this.pos.length / 3; }
  get triangles() { return this.idx.length / 3; }

  vertex(p: V3, paint: Paint, rig: Rig = STILL): number {
    this.pos.push(p[0], p[1], p[2]);
    this.c.setHex(paint.color);
    this.col.push(this.c.r, this.c.g, this.c.b);
    this.mat.push(paint.rough ?? 0.7, paint.glow ?? 0, paint.kind ?? 0);
    this.rig.push(...rig);
    return this.count - 1;
  }
  tri(a: number, b: number, c: number) { this.idx.push(a, b, c); }

  /** A sheet of (nu+1) x (nv+1) points at `f(u, v)`, u and v 0..1. `flip` turns it to face the other way. */
  grid(nu: number, nv: number, f: (u: number, v: number) => V3, paint: Paint | ((u: number, v: number) => Paint), rig: Rig | ((u: number, v: number) => Rig) = STILL, flip = false) {
    const at = this.count;
    for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) {
      const u = i / nu, v = j / nv;
      this.vertex(f(u, v), typeof paint === "function" ? paint(u, v) : paint, typeof rig === "function" ? rig(u, v) : rig);
    }
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
      const a = at + i * (nv + 1) + j, b = a + 1, c = a + nv + 1, d = c + 1;
      if (flip) { this.tri(a, b, c); this.tri(b, d, c); } else { this.tri(a, c, b); this.tri(b, c, d); }
    }
  }

  /** A spike from `at` along `dir`, `r` wide at its root and `sides` round, bent toward `lean`. Teeth, horns, barnacles, thorns. */
  spike(at: V3, dir: V3, len: number, r: number, paint: Paint, o: { sides?: number; rings?: number; lean?: V3; flat?: number; tip?: number; rig?: Rig } = {}) {
    const { sides = 5, rings = 1, lean = [0, 0, 0], flat = 1, tip = 0, rig = STILL } = o;
    const d = new THREE.Vector3(...dir).normalize(), a = new THREE.Vector3(Math.abs(d.x) > 0.9 ? 0 : 1, 0, Math.abs(d.x) > 0.9 ? 1 : 0).cross(d).normalize(), b = d.clone().cross(a);
    const base = this.count;
    for (let i = 0; i <= rings; i++) {
      const t = i / rings, w = r * (1 - t) + tip * t;
      for (let k = 0; k < sides; k++) {
        const g = (k / sides) * Math.PI * 2, ca = Math.cos(g) * w, sb = Math.sin(g) * w * flat;
        this.vertex([at[0] + d.x * len * t + lean[0] * t * t + a.x * ca + b.x * sb, at[1] + d.y * len * t + lean[1] * t * t + a.y * ca + b.y * sb, at[2] + d.z * len * t + lean[2] * t * t + a.z * ca + b.z * sb], paint, rig);
      }
    }
    for (let i = 0; i < rings; i++) for (let k = 0; k < sides; k++) {
      const p = base + i * sides + k, q = base + i * sides + ((k + 1) % sides);
      this.tri(p, q, p + sides); this.tri(q, q + sides, p + sides);
    }
    if (tip > 0) { const top = base + rings * sides; for (let k = 1; k < sides - 1; k++) this.tri(top, top + k, top + k + 1); }
  }

  /** An ellipsoid. */
  ball(at: V3, r: V3, paint: Paint | ((d: V3) => Paint), nu = 8, nv = 12, rig: Rig = STILL) {
    const dir = (u: number, v: number): V3 => [Math.sin(u * Math.PI) * Math.cos(v * Math.PI * 2), Math.cos(u * Math.PI), Math.sin(u * Math.PI) * Math.sin(v * Math.PI * 2)];
    this.grid(nu, nv, (u, v) => { const d = dir(u, v); return [at[0] + d[0] * r[0], at[1] + d[1] * r[1], at[2] + d[2] * r[2]]; },
      (u, v) => (typeof paint === "function" ? paint(dir(u, v)) : paint), rig, true);
  }

  /** Another mesh's triangles, moved by `m`: a cabin, a hull. */
  add(g: THREE.BufferGeometry, m: THREE.Matrix4, paint: Paint, rig: Rig = STILL) {
    const p = g.getAttribute("position"), at = this.count, v = new THREE.Vector3(), ix = g.getIndex();
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(m); this.vertex([v.x, v.y, v.z], paint, rig); }
    const n = ix ? ix.count : p.count;
    for (let i = 0; i < n; i++) this.idx.push(at + (ix ? ix.getX(i) : i));
    g.dispose();
  }

  /** One geometry. Normals are smoothed over vertices that share a place, a kind and a jaw, so two sheets meeting leave no seam. */
  bake(): THREE.BufferGeometry {
    const n = this.count, p = this.pos, sum = new Map<string, number[]>(), keys: string[] = new Array(n);
    for (let i = 0; i < n; i++) {
      keys[i] = `${Math.round(p[i * 3]! * 50)},${Math.round(p[i * 3 + 1]! * 50)},${Math.round(p[i * 3 + 2]! * 50)},${this.mat[i * 3 + 2]}`;
      if (!sum.has(keys[i]!)) sum.set(keys[i]!, [0, 0, 0]);
    }
    for (let i = 0; i < this.idx.length; i += 3) {
      const [a, b, c] = [this.idx[i]! * 3, this.idx[i + 1]! * 3, this.idx[i + 2]! * 3];
      const ux = p[b]! - p[a]!, uy = p[b + 1]! - p[a + 1]!, uz = p[b + 2]! - p[a + 2]!, vx = p[c]! - p[a]!, vy = p[c + 1]! - p[a + 1]!, vz = p[c + 2]! - p[a + 2]!;
      const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
      for (const k of new Set([keys[a / 3]!, keys[b / 3]!, keys[c / 3]!])) { const s = sum.get(k)!; s[0]! += x; s[1]! += y; s[2]! += z; }
    }
    const normal = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { const s = sum.get(keys[i]!)!, l = Math.hypot(s[0]!, s[1]!, s[2]!); normal[i * 3] = l > 1e-9 ? s[0]! / l : 0; normal[i * 3 + 1] = l > 1e-9 ? s[1]! / l : 1; normal[i * 3 + 2] = l > 1e-9 ? s[2]! / l : 0; } // never 0 long: one such pixel is a NaN, and bloom spreads it over the screen
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3));
    g.setAttribute("normal", new THREE.BufferAttribute(normal, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute("aMat", new THREE.Float32BufferAttribute(this.mat, 3));
    g.setAttribute("aRig", new THREE.Float32BufferAttribute(this.rig, 4));
    g.setIndex(this.idx);
    return g;
  }
}

// --- Blobs: a field of ellipsoids and round cones blended into one skin (naive surface nets) ---

/** Signed distance to a blob: negative inside. */
export type Field = (x: number, y: number, z: number) => number;
export const ellipsoid = (c: V3, r: V3, tilt = 0): Field => {
  const cs = Math.cos(tilt), sn = Math.sin(tilt); // tilted in the x-y plane, nose up
  return (x, y, z) => {
    const dx = x - c[0], dy = y - c[1], a = (dx * cs + dy * sn) / r[0], b = (dy * cs - dx * sn) / r[1], d = (z - c[2]) / r[2];
    const k0 = Math.sqrt(a * a + b * b + d * d), e = a / r[0], f = b / r[1], g = d / r[2], k1 = Math.sqrt(e * e + f * f + g * g); // not hypot: half of a titan's build was that
    return k1 < 1e-9 ? -Math.min(...r) : (k0 * (k0 - 1)) / k1;
  };
};
/** A capsule from a to b whose radius goes from ra to rb. */
export const cone = (a: V3, b: V3, ra: number, rb: number, flat = 1): Field => {
  const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], l2 = bx * bx + by * by + bz * bz;
  return (x, y, z) => {
    const px = x - a[0], py = y - a[1], pz = z - a[2], t = clamp((px * bx + py * by + pz * bz) / l2, 0, 1);
    const e = px - bx * t, f = py - by * t, g = (pz - bz * t) / flat;
    return Math.sqrt(e * e + f * f + g * g) - (ra + (rb - ra) * t);
  };
};
/** The blobs joined into one, blended over `k` metres where they meet. */
export const blend = (fields: readonly Field[], k: number): Field => (x, y, z) => {
  let d = Infinity;
  for (const f of fields) { const e = f(x, y, z), h = Math.max(k - Math.abs(d - e), 0) / k; d = Math.min(d, e) - (d === Infinity ? 0 : h * h * k * 0.25); }
  return d;
};

/** Skins `field` inside the box lo..hi with cells `cell` m wide into `clay`. Answers with where its vertices start and end. */
export function skin(clay: Clay, field: Field, lo: V3, hi: V3, cell: number, paint: (p: V3) => Paint, rig: (p: V3) => Rig = () => STILL): [number, number] {
  const n = [0, 1, 2].map((i) => Math.ceil((hi[i]! - lo[i]!) / cell) + 1) as [number, number, number], from = clay.count;
  const at = (i: number, j: number, k: number) => i + n[0] * (j + n[1] * k);
  const d = new Float32Array(n[0] * n[1] * n[2]), id = new Int32Array(d.length).fill(-1);
  for (let k = 0; k < n[2]; k++) for (let j = 0; j < n[1]; j++) for (let i = 0; i < n[0]; i++) d[at(i, j, k)] = field(lo[0] + i * cell, lo[1] + j * cell, lo[2] + k * cell);
  const corner = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]] as const;
  const edge = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]] as const;
  for (let k = 0; k < n[2] - 1; k++) for (let j = 0; j < n[1] - 1; j++) for (let i = 0; i < n[0] - 1; i++) {
    const v = corner.map((c) => d[at(i + c[0], j + c[1], k + c[2])]!);
    if (v.every((x) => x < 0) || v.every((x) => x >= 0)) continue;
    let x = 0, y = 0, z = 0, m = 0;
    for (const [a, b] of edge) {
      if ((v[a]! < 0) === (v[b]! < 0)) continue;
      const t = v[a]! / (v[a]! - v[b]!), p = corner[a]!, q = corner[b]!;
      x += p[0] + (q[0] - p[0]) * t; y += p[1] + (q[1] - p[1]) * t; z += p[2] + (q[2] - p[2]) * t; m++;
    }
    const p: V3 = [lo[0] + (i + x / m) * cell, lo[1] + (j + y / m) * cell, lo[2] + (k + z / m) * cell];
    id[at(i, j, k)] = clay.vertex(p, paint(p), rig(p));
  }
  const quad = (a: number, b: number, c: number, e: number, flip: boolean) => { if (flip) { clay.tri(a, c, b); clay.tri(b, c, e); } else { clay.tri(a, b, c); clay.tri(b, e, c); } };
  for (let k = 1; k < n[2] - 1; k++) for (let j = 1; j < n[1] - 1; j++) for (let i = 1; i < n[0] - 1; i++) {
    const o = d[at(i, j, k)]! < 0;
    if (o !== d[at(i + 1, j, k)]! < 0) quad(id[at(i, j - 1, k - 1)]!, id[at(i, j, k - 1)]!, id[at(i, j - 1, k)]!, id[at(i, j, k)]!, !o);
    if (o !== d[at(i, j + 1, k)]! < 0) quad(id[at(i - 1, j, k - 1)]!, id[at(i, j, k - 1)]!, id[at(i - 1, j, k)]!, id[at(i, j, k)]!, o);
    if (o !== d[at(i, j, k + 1)]! < 0) quad(id[at(i - 1, j - 1, k)]!, id[at(i, j - 1, k)]!, id[at(i - 1, j, k)]!, id[at(i, j, k)]!, !o);
  }
  return [from, clay.count];
}

/** A smooth curve through rows of [t, ...values], read at t. */
export function curve<const N extends number>(rows: readonly (readonly number[])[], t: number, out: number[] & { length: N } | number[] = []): number[] {
  let i = 0;
  while (i < rows.length - 2 && t > rows[i + 1]![0]!) i++;
  const p1 = rows[i]!, p2 = rows[i + 1]!, p0 = rows[i - 1] ?? p1, p3 = rows[i + 2] ?? p2, h = p2[0]! - p1[0]!, f = clamp((t - p1[0]!) / h, 0, 1);
  for (let k = 1; k < p1.length; k++) {
    const m1 = i > 0 ? (p2[k]! - p0[k]!) / (p2[0]! - p0[0]!) : (p2[k]! - p1[k]!) / h, m2 = i < rows.length - 2 ? (p3[k]! - p1[k]!) / (p3[0]! - p1[0]!) : (p2[k]! - p1[k]!) / h;
    const f2 = f * f, f3 = f2 * f;
    out[k - 1] = (2 * f3 - 3 * f2 + 1) * p1[k]! + (f3 - 2 * f2 + f) * h * m1 + (3 * f2 - 2 * f3) * p2[k]! + (f3 - f2) * h * m2;
  }
  return out;
}
/** 0 below a, 1 above b, eased between (a may be above b). */
export const ramp = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// --- The material ---

/** Joints in a sea titan's spine. */
export const JOINTS = 48;
export const NOISE = `
float tHash( vec3 p ) { p = fract( p * 0.3183099 + 0.1 ); p *= 17.0; return fract( p.x * p.y * p.z * ( p.x + p.y + p.z ) ); }
float tNoise( vec3 x ) {
  vec3 i = floor( x ), f = fract( x ); f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( mix( tHash( i ), tHash( i + vec3( 1, 0, 0 ) ), f.x ), mix( tHash( i + vec3( 0, 1, 0 ) ), tHash( i + vec3( 1, 1, 0 ) ), f.x ), f.y ),
              mix( mix( tHash( i + vec3( 0, 0, 1 ) ), tHash( i + vec3( 1, 0, 1 ) ), f.x ), mix( tHash( i + vec3( 0, 1, 1 ) ), tHash( i + vec3( 1, 1, 1 ) ), f.x ), f.y ), f.z );
}
// Five octaves from a 1/f m patch down; each one goes when it would be finer than a pixel (px: metres a pixel).
float tFbm( vec3 p, float f, float px ) {
  float a = 0.5, s = 0.0, w = 0.0;
  for ( int i = 0; i < 5; i++ ) { float k = 1.0 - smoothstep( 0.25, 0.6, px * f ); s += a * mix( 0.5, tNoise( p * f ), k ); w += a; a *= 0.55; f *= 2.7; if ( k <= 0.0 ) break; }
  return s / w;
}`;

export interface TitanSkin { material: THREE.MeshStandardMaterial; uniforms: Record<string, THREE.IUniform> }
/** The one material a titan wears. `pelt` is the body of
 *  `void pelt(vec3 p, vec3 n, float kind, float px, inout vec3 col, inout float rough, inout vec3 glow, inout float h)`:
 *  p and n in the rest pose (metres), px metres a pixel, h a height in metres to bump by. `sea`: bent by a spine, wet and
 *  foaming at y = 0. `length` sets how far off its haze starts. `slick`: the sea slides off it, with foam only at the very waterline. */
export function titanSkin(o: { pelt: string; helpers?: string; length: number; sea: boolean; slick?: boolean; uniforms?: Record<string, THREE.IUniform> }): TitanSkin {
  const foams = o.slick ? 0.3 : 1; // metres of it, against a rough hide's
  const uniforms: Record<string, THREE.IUniform> = {
    uTime: { value: 0 }, uLength: { value: o.length },
    ...(o.sea ? { uSpine: { value: Array.from({ length: JOINTS }, () => new THREE.Vector4()) }, uRun: { value: new THREE.Vector2(0, 1) }, uJaw: { value: 0 }, uHinge: { value: new THREE.Vector2() }, uUpper: { value: new THREE.Vector2() }, uPump: { value: 0 }, uFlap: { value: 0 } } : {}),
    ...o.uniforms,
  };
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0 });
  material.customProgramCacheKey = () => `titan:${o.sea}:${o.pelt.length}:${o.pelt.slice(0, 80)}`;
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader.replace("#include <common>", `#include <common>
attribute vec3 aMat; attribute vec4 aRig; varying vec3 vRest, vRestN, vMat; varying float vHigh; uniform float uTime;
${o.sea ? SPINE : ""}`)
      .replace("#include <beginnormal_vertex>", `#include <beginnormal_vertex>
vRest = position; vRestN = normal; vMat = aMat; vec3 tPos = position;
${o.sea ? "titanBend( tPos, objectNormal );" : ""}`)
      .replace("#include <begin_vertex>", "vec3 transformed = tPos;")
      .replace("#include <project_vertex>", "vHigh = transformed.y;\n#include <project_vertex>");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>
varying vec3 vRest, vRestN, vMat; varying float vHigh; uniform float uTime, uLength; float tRough; vec3 tGlow; float tH;
${NOISE}
${o.helpers ?? ""}
void pelt( vec3 p, vec3 n, float kind, float px, inout vec3 col, inout float rough, inout vec3 glow, inout float h ) {
${o.pelt}
}
vec3 tBump( vec3 pos, vec3 n, float h, float face ) {
  vec3 sx = dFdx( pos ), sy = dFdy( pos ), r1 = cross( sy, n ), r2 = cross( n, sx ); float det = dot( sx, r1 ) * face;
  vec3 g = sign( det ) * ( dFdx( h ) * r1 + dFdy( h ) * r2 );
  vec3 b = abs( det ) * n - g; float l = length( b ); return l > 1e-12 ? b / l : n;
}`)
      .replace("#include <color_fragment>", `#include <color_fragment>
tRough = vMat.x; tGlow = vColor * vMat.y; tH = 0.0;
{ float reach = clamp( uLength / 170.0, 0.35, 1.0 ), px = max( length( dFdx( vRest ) ), length( dFdy( vRest ) ) );
  pelt( vRest, normalize( vRestN ), vMat.z, px, diffuseColor.rgb, tRough, tGlow, tH );
${o.sea ? `  float wave = ( tNoise( vec3( vRest.x * 0.35, uTime * 0.7, vRest.z * 0.35 ) ) - 0.5 ) * ${(2.4 * foams).toFixed(2)} * reach, wet = ( vHigh - wave ) / reach;
  float under = 1.0 - exp( min( vHigh, 0.0 ) * 0.09 );
  diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.02, 0.1, 0.14 ), under * 0.85 );
  float lace = tFbm( vec3( vRest.x, vRest.y - uTime * 1.5, vRest.z ), 0.5, px );
  float foam = smoothstep( 0.42, 0.62, lace + 0.42 * ( 1.0 - smoothstep( 0.0, ${(2.6 * foams).toFixed(2)}, abs( wet ) ) ) - 0.24 ) * ( 1.0 - smoothstep( ${(0.6 * foams).toFixed(2)}, ${(3.2 * foams).toFixed(2)}, abs( wet ) ) );
  float thread = abs( tNoise( vec3( vRest.x * 1.7 + 0.5 * tNoise( vRest * 0.8 ), vRest.y * 0.16 + uTime * 0.5, vRest.z * 1.7 ) ) - 0.5 ), run = ( 1.0 - smoothstep( 0.0, 0.035 + px * 0.2, thread ) ) * ( 1.0 - smoothstep( 0.5, 8.0, wet ) ) * step( 0.0, wet ) * ( 1.0 - smoothstep( 0.25, 0.7, px ) );
  diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.86, 0.93, 0.95 ), max( foam * ${o.slick ? 0.3 : 0.9}, run * ${(0.2 * foams).toFixed(2)} ) );
  tRough = mix( tRough, 0.4, ( 1.0 - smoothstep( 0.0, 9.0, abs( wet ) ) ) * 0.7 ); tRough = max( tRough, foam * 0.9 );` : ""}
}`)
      .replace("#include <lights_fragment_end>", `#include <lights_fragment_end>${o.slick ? "\nreflectedLight.directSpecular *= 0.22;" : ""}`) // a low moon behind it would turn a wet back white
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = tRough;")
      .replace("#include <normal_fragment_maps>", "#include <normal_fragment_maps>\nnormal = tBump( -vViewPosition, normal, tH, faceDirection );")
      .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance += tGlow;")
      // Haze of its own over what is far: a body this long ends in the air, long before the world's fog would take it.
      .replace("#include <fog_fragment>", `#include <fog_fragment>
#ifdef USE_FOG
{ // the sky in its edges, whatever the hour: against a low sun its near side is all shade, and was one flat dark shape
  vec3 eye = normalize( vViewPosition ); float edge = pow( 1.0 - clamp( dot( normal, eye ), 0.0, 1.0 ), 2.6 ), over = 0.35 + 0.65 * clamp( dot( normal, normalize( ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xyz ) ) * 0.5 + 0.5, 0.0, 1.0 );
  gl_FragColor.rgb += fogColor * over * ( ${o.sea ? "0.2" : "0.42"} * edge + 0.05 ) * ( 1.0 - 0.6 * tRough )${o.sea ? " * step( 0.0, vHigh )" : ""}; }
gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, 0.6 * ( 1.0 - exp( - max( vFogDepth - uLength * 0.35, 0.0 ) / ( uLength * 3.0 ) ) ) );
#endif`);
  };
  return { material, uniforms };
}

const SPINE = `
uniform vec4 uSpine[ ${JOINTS} ]; uniform vec2 uRun, uHinge, uUpper; uniform float uJaw, uPump, uFlap;
void titanBend( inout vec3 p, inout vec3 n ) {
  p.y += aRig.w * aRig.w * uFlap;
  p += n * aRig.z * ( 0.5 + 0.5 * sin( uPump + p.x * 0.5 ) );
  p.xy += uUpper * aRig.y;
  float a = - uJaw * aRig.x, c = cos( a ), s = sin( a ); vec2 q = p.xy - uHinge;
  p.xy = uHinge + vec2( c * q.x - s * q.y, s * q.x + c * q.y ); n.xy = vec2( c * n.x - s * n.y, s * n.x + c * n.y );
  float u = clamp( ( uRun.x - p.x ) / uRun.y, 0.0, ${JOINTS - 1}.0 - 0.001 ); int i = int( u ); float f = u - float( i );
  vec4 p0 = uSpine[ max( i - 1, 0 ) ], p1 = uSpine[ i ], p2 = uSpine[ i + 1 ], p3 = uSpine[ min( i + 2, ${JOINTS - 1} ) ];
  vec4 m1 = ( p2 - p0 ) * 0.5, m2 = ( p3 - p1 ) * 0.5;
  if ( i == 0 ) m1 = p2 - p1; if ( i == ${JOINTS - 2} ) m2 = p2 - p1;
  float f2 = f * f, f3 = f2 * f;
  vec4 at = ( 2.0 * f3 - 3.0 * f2 + 1.0 ) * p1 + ( f3 - 2.0 * f2 + f ) * m1 + ( 3.0 * f2 - 2.0 * f3 ) * p2 + ( f3 - f2 ) * m2;
  vec3 fwd = - normalize( ( 6.0 * f2 - 6.0 * f ) * ( p1 - p2 ).xyz + ( 3.0 * f2 - 4.0 * f + 1.0 ) * m1.xyz + ( 3.0 * f2 - 2.0 * f ) * m2.xyz );
  vec3 side = normalize( cross( fwd, vec3( 0, 1, 0 ) ) ), up = cross( side, fwd );
  float cr = cos( at.w ), sr = sin( at.w ); vec3 sd = side * cr - up * sr; up = up * cr + side * sr;
  float past = p.x - ( uRun.x - u * uRun.y );
  p = at.xyz + fwd * past + up * p.y + sd * p.z; n = fwd * n.x + up * n.y + sd * n.z;
}`;

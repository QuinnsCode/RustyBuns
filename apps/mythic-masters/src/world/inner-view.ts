// The world under the world drawn (inner.ts): the rock of the hall and the way in, the geode, the ground, the stone that
// stands in it, the wood under the fallen roof, the river, the mist and clouds, and the Underkin's lamps. Its own small
// scene in its own light (inner-light.ts), at the middle of the world, shown while you are in it.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { mulberry32 } from "@rustybuns/util";
import { creature } from "../roster.ts";
import { along, BRIDGE, deck, GEODE, ground, HALL, HOLE, LAMPS, lumps, outward, PASSAGE, PASSAGE_W, PEOPLE, PILLARS, RAMP, RIVER, RIVER_W, type Spot3, sunAt, TRAIL, WATER, WILDS, type Who } from "./inner.ts";
import { type Grown, grown, PLANT_BUDGET, plantBudget } from "./flora.ts";
import { lit, uniforms } from "./inner-light.ts";
import { folkInto } from "./people.ts";
import { crag } from "./stony.ts";
import { gulls } from "./titan-models/extras.ts";
import { Walker3d } from "./walker3d.ts";

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), TAU = Math.PI * 2;
const smooth = (a: number, b: number, v: number) => { const k = Math.min(1, Math.max(0, (v - a) / (b - a))); return k * k * (3 - 2 * k); };
/** A sheet of points `f(u, v)`; `keep` drops the squares it says no to. */
function sheet(nu: number, nv: number, f: (u: number, v: number, out: THREE.Vector3) => void, keep: (p: THREE.Vector3) => boolean = () => true, flip = false): THREE.BufferGeometry {
  const pos = new Float32Array((nu + 1) * (nv + 1) * 3), idx: number[] = [], p = V(), at = (i: number, j: number) => i * (nv + 1) + j, ok = new Uint8Array((nu + 1) * (nv + 1));
  for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { f(i / nu, j / nv, p); p.toArray(pos, at(i, j) * 3); ok[at(i, j)] = keep(p) ? 1 : 0; }
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
    const a = at(i, j), b = at(i + 1, j), c = at(i, j + 1), d = at(i + 1, j + 1);
    if (ok[a]! + ok[b]! + ok[c]! + ok[d]! < 2) continue;
    if (flip) idx.push(a, c, b, b, c, d); else idx.push(a, b, c, b, d, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}
const ridge = (a: number, b: number, s: number) => 1 - Math.abs(2 * lumps(a, b, s) - 1);
/** Only its positions and fresh normals, every triangle its own: so unlike shapes can be merged. */
function bare(g: THREE.BufferGeometry): THREE.BufferGeometry {
  for (const k of Object.keys(g.attributes)) if (k !== "position") g.deleteAttribute(k);
  const f = g.index ? g.toNonIndexed() : g; f.computeVertexNormals(); return f;
}

/** Limestone: beds, stains, damp, and moss where light falls. */
const ROCK = `
float big = tFbm( p * vec3( 1.0, 1.7, 1.0 ), 0.09, px ), fine = tFbm( p * vec3( 1.0, 0.7, 1.0 ) + 9.0, 0.7, px ), runs = tFbm( vec3( p.x + p.z, p.y * 0.12, p.x - p.z ), 0.6, px );
float bed = tNoise( vec3( big * 2.0, p.y * 0.42 + big * 3.0, 1.0 ) );
col *= mix( vec3( 0.3, 0.28, 0.25 ), vec3( 0.62, 0.56, 0.46 ), smoothstep( 0.3, 0.7, big ) ) * ( 0.72 + 0.5 * fine ); col *= mix( 1.0, 0.72, smoothstep( 0.5, 0.75, bed ) );
col = mix( col, vec3( 0.62, 0.45, 0.28 ), 0.35 * smoothstep( 0.55, 0.75, runs ) ); col = mix( col, col * 0.42, smoothstep( 0.6, 0.75, tFbm( vec3( p.x + p.z, p.y * 0.07, p.z - p.x ), 0.25, px ) ) );
n = bump( n, big * 2.2 + fine * 0.35 + bed * 0.3 + runs * 0.22 );
float moss_ = smoothstep( 0.15, 0.75, n.y ) * smoothstep( 130.0, 50.0, distance( p, vec3( HOLE.x, 30.0, HOLE.z ) ) ) * smoothstep( 0.36, 0.6, tFbm( p, 0.5, px ) );
col = mix( col, vec3( 0.13, 0.2, 0.05 ) * ( 0.6 + 0.9 * fine ), moss_ * ( 1.0 - within( p ) ) );`;

/** The hall's rock at heading `a`, `v` of the way from its foot to the top of its roof: steep walls that lean in, folded into
 *  flutes. It stands back from the ledge and the way down, and leans in over the lamps. */
function hallAt(a: number, v: number, o: THREE.Vector3): THREE.Vector3 {
  const f = v * Math.PI / 2, k = Math.max(0, Math.cos(f)) ** 0.5, s = (Math.cos(a) + 1) * 60, t = (Math.sin(a) + 1) * 60;
  const flute = ridge(s + v * 5, t, 0.2) * 5 + lumps(s, t + v * 60, 0.07) * 12 + ridge(s * 1.7, t * 1.7 + v * 30, 0.33) * 2, r = 1.02 + 0.13 * smooth(-0.6, 0, Math.sin(a)) - (flute / 118) * (0.35 + 0.65 * k), x = Math.cos(a) * k * r, z = Math.sin(a) * k * r;
  return o.set(HALL.x + x * HALL.rx, -6 + (HALL.roof + 6) * Math.sin(f) ** 0.86 - (v > 0.55 ? ridge(x * 90 + 200, z * 90 + 200, 0.09) ** 3 * 9 : 0), HALL.z + z * HALL.rz);
}
/** Where on the wall height `y` is (0 to 1), under its roof. */
const upWall = (y: number) => Math.asin(((y + 6) / (HALL.roof + 6)) ** (1 / 0.86)) / (Math.PI / 2);
function shell(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [], heart = V(GEODE.x, GEODE.y + 1.6, GEODE.z);
  const open = (p: THREE.Vector3) => !(p.y > 55 && Math.hypot(p.x - HOLE.x, p.z - HOLE.z) < HOLE.r * (0.94 + 0.1 * Math.sin(Math.atan2(p.z - HOLE.z, p.x - HOLE.x) * 5)));
  parts.push(sheet(220, 84, (u, v, o) => { hallAt(u * TAU, v, o); }, (p) => open(p) && !(p.z > -92 && Math.hypot(p.x, (p.y - 28) * 1.1) < 9), true));
  // the throat of the hole, up to the open
  parts.push(sheet(64, 6, (u, v, o) => { const a = u * TAU, r = HOLE.r * (0.95 + 0.1 * Math.sin(a * 5) + 0.05 * lumps(u * 90, v * 9, 1)) * (1 + v * 0.1); o.set(HOLE.x + Math.cos(a) * r, 82 + v * 34, HOLE.z + Math.sin(a) * r); }, undefined, true));
  // the way in: a tube round the path, wide and low, opening into the geode and out onto the ledge
  const line = new THREE.CatmullRomCurve3([...PASSAGE.map((p) => V(p.x, p.y, p.z)), V(0, 26, -76)]), at = V();
  parts.push(sheet(110, 22, (u, v, o) => {
    line.getPoint(u, at);
    const a = v * TAU, mouth = smooth(0.86, 1, u), w = PASSAGE_W * 0.62 + 0.5 * lumps(u * 60, v * 7, 1) + mouth * 6, h = 1.7 + 0.8 * lumps(u * 50, 3, 0.4) + mouth * 5;
    o.set(at.x + Math.cos(a) * w, at.y - 0.02 + Math.max(0, Math.sin(a)) * h * 1.5 + Math.min(0, Math.sin(a)) * 0.35, at.z);
  }, (p) => p.distanceTo(heart) > GEODE.r * 0.93));
  const g = mergeGeometries(parts)!;
  for (const q of parts) q.dispose();
  return g;
}

/** The ground's mesh, a colour to each point: rock, soil and moss, sand by the water, the trodden way. */
function land(): THREE.BufferGeometry {
  const g = sheet(126, 172, (u, v, o) => { const x = -126 + u * 252, z = -408 + v * 344; o.set(x, ground(x, z), z); }, (p) => outward(p.x, p.z) < 1.12, true);
  const p = g.getAttribute("position"), col = new Float32Array(p.count * 3), c = new THREE.Color();
  const rock = new THREE.Color(0x5e564a), soil = new THREE.Color(0x3a2c1c), moss = new THREE.Color(0x3c4f16), sand = new THREE.Color(0xb39a6c), mud = new THREE.Color(0x4a3f30);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), y = p.getY(i), hill = Math.hypot(x - HOLE.x, z - HOLE.z), river = along(RIVER, x, z).off, trod = along(TRAIL, x, z).off;
    c.copy(rock).lerp(moss, smooth(85, 34, hill + 22 * lumps(x, z, 0.08))).lerp(sand, smooth(RIVER_W / 2 + 13, RIVER_W / 2 + 5, river + 3 * lumps(x, z, 0.2)) * (z > -300 ? 1 : 0.4)).lerp(mud, smooth(-0.6, -1.6, y));
    c.lerp(soil, 0.75 * smooth(2.6, 0.9, trod + lumps(x, z, 0.6)) * (y > 0 && river > RIVER_W / 2 + 9 ? 1 : 0.25)); c.toArray(col, i * 3);
  }
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  return g;
}

/** A stalagmite: stacked splash cups, fatter where it dripped longest; a column flares again at the roof. */
function pillar(p: (typeof PILLARS)[number]): THREE.BufferGeometry {
  const big = p.r > 3, y0 = ground(p.x, p.z) - 1.2, h = p.column ? HALL.roof + 2 - y0 : p.h, s = p.seed * 7.3;
  return sheet(big ? 30 : 13, big ? 64 : 15, (u, v, o) => {
    const a = u * TAU, cups = big ? 0.12 * ridge(v * h, s, 0.42) + 0.07 * ridge(v * h, s, 1.3) : 0.07 * ridge(v * h, s, 1.9) + 0.05 * ridge(u * 13, s + v * 4, 1), lean = 1 + 0.16 * Math.sin(a * 3 + s) + 0.09 * Math.sin(a * 7 + v * 9);
    const body = p.column ? 0.42 + 0.58 * (1 - v) ** 3 + 0.75 * v ** 6 : Math.sqrt(Math.max(0, 1 - v ** 3)) * (0.3 + 0.32 * (1 - v) + 0.5 * (1 - v) ** 5), r = p.r * body * lean * (0.88 + cups * 2);
    o.set(p.x + Math.cos(a) * r + Math.sin(v * 3 + s) * p.r * 0.14, y0 + v * h, p.z + Math.sin(a) * r);
  });
}
/** One quartz point: a six-sided prism with a six-sided tip, 1 tall, flat faces, its colour how far up it is. */
function crystal(): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(0.17, 0.2, 0.72, 6, 1, true).translate(0, 0.36, 0).toNonIndexed(), t = new THREE.ConeGeometry(0.17, 0.28, 6, 1, true).translate(0, 0.86, 0).toNonIndexed(), m = mergeGeometries([g, t])!;
  m.computeVertexNormals();
  const p = m.getAttribute("position"), c = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) c.fill(smooth(0.05, 0.9, p.getY(i)), i * 3, i * 3 + 3);
  m.setAttribute("color", new THREE.BufferAttribute(c, 3));
  return m;
}
const GEM = `
vec3 v_ = normalize( eye - p ); float rim = pow( 1.0 - abs( dot( n, v_ ) ), 2.0 ), veil = tFbm( p + vRand * 9.0, 2.6, px );
vec3 deep = mix( vec3( 0.2, 0.05, 0.42 ), vec3( 0.5, 0.12, 0.5 ), vRand ), pale = vec3( 0.86, 0.8, 0.94 ); float k_ = clamp( vC.r + veil * 0.4 - 0.2, 0.0, 1.0 ); col = mix( pale, deep, k_ ); soft = 0.55;
for ( int i = 0; i < 8; i++ ) { vec4 l = uLamps[ i ]; vec3 w = l.xyz - p; float d = dot( w, w ); if ( l.w <= 0.0 || d > 400.0 ) continue; w /= sqrt( d ); float s = max( dot( normalize( w + v_ ), n ), 0.0 );
  glow += vec3( 1.0, 0.82, 0.7 ) * ( pow( s, 90.0 ) * 5.0 + pow( s, 14.0 ) * 0.22 ) * l.w / ( d + 3.0 ); glow += mix( vec3( 0.75, 0.45, 1.0 ), vec3( 1.0, 0.45, 0.8 ), vRand ) * pow( max( dot( - w, v_ ), 0.0 ), 3.0 ) * 0.35 * l.w / ( d + 6.0 ); }
glow += deep * ( 0.05 + 0.32 * rim ) * ( 0.6 + 0.4 * sin( uTime * 0.6 + vRand * 40.0 ) );
glow += vec3( 1.0, 0.9, 1.0 ) * step( 0.985, tHash( floor( p * 26.0 ) ) ) * pow( max( sin( uTime * 1.6 + tHash( floor( p * 26.0 ) + 3.0 ) * 60.0 + dot( v_, vec3( 9.0, 5.0, 7.0 ) ) * 6.0 ), 0.0 ), 24.0 ) * 1.6;`;
const RIVER_GLSL = `
float w1 = tNoise( vec3( p.xz * 0.55 + vec2( uTime * 0.45, uTime * 0.16 ), uTime * 0.25 ) ), w2 = tNoise( vec3( p.xz * 2.1 + vec2( uTime * 0.8, 0.0 ), uTime * 0.6 ) );
n = normalize( vec3( ( w1 - 0.5 ) * 0.22 + ( w2 - 0.5 ) * 0.09 * smoothstep( 0.2, 0.03, px ), 1.0, ( w2 - 0.5 ) * 0.12 + ( w1 - 0.5 ) * 0.1 ) );
vec3 v_ = normalize( p - eye ), r_ = reflect( v_, n ); float fres = 0.04 + 0.96 * pow( 1.0 - max( dot( - v_, n ), 0.0 ), 5.0 );
col = vec3( 0.025, 0.11, 0.09 ); soft = 0.5; vec2 hit = p.xz + r_.xz * ( ( HOLE.y - p.y ) / max( r_.y, 0.02 ) ) - HOLE.xz; float sky_ = 1.0 - smoothstep( HOLE_R * 0.8, HOLE_R * 1.25, length( hit ) );
glow += fres * ( uSky * 2.2 * sky_ + uAir * 0.55 * ( 1.0 - sky_ ) );
for ( int i = 0; i < 8; i++ ) { vec4 l = uLamps[ i ]; if ( l.w <= 0.0 ) continue; vec3 w = normalize( l.xyz - p ); float s = max( dot( normalize( vec3( r_.x, r_.y * 0.35, r_.z ) ), normalize( vec3( w.x, w.y * 0.35, w.z ) ) ), 0.0 ); glow += vec3( 1.0, 0.6, 0.25 ) * pow( s, 420.0 ) * 0.09 * min( l.w, 12.0 ); }`;
const PANE = `
float bar = max( step( 0.46, abs( vUv.x - 0.5 ) ), max( step( abs( vUv.x - 0.5 ), 0.035 ), step( abs( vUv.y - 0.55 ), 0.03 ) ) );
if ( vUv.y > 0.7 && length( vec2( ( vUv.x - 0.5 ) * 2.0, ( vUv.y - 0.7 ) / 0.3 ) ) > 1.0 ) discard;
glow = vec3( 1.0, 0.52, 0.17 ) * ( 0.75 + 0.6 * vRand ) * ( 0.92 + 0.08 * sin( uTime * ( 2.0 + 3.0 * vRand ) + vRand * 50.0 ) ) * ( 1.25 - 0.6 * length( vUv - vec2( 0.5, 0.35 ) ) ) * ( 1.0 - 0.85 * bar ); col = vec3( 0.0 );`;
const LAND_GLSL = `
float a1 = tFbm( p, 0.35, px ), a2 = tFbm( p + 5.0, 2.2, px ), stones = smoothstep( 0.72, 0.78, tNoise( p * 3.7 ) ) * smoothstep( 0.09, 0.03, px ) * smoothstep( 0.45, 0.6, a1 );
float wet = smoothstep( 0.35, ${WATER.toFixed(1)}, p.y ); col *= ( 0.62 + 0.75 * a2 ) * ( 0.8 + 0.4 * a1 ); col = mix( col, col * 1.5 + 0.02, stones * 0.6 ); col *= mix( 1.0, 0.45, wet );
float steep = smoothstep( 0.82, 0.6, n.y ); col = mix( col, vec3( 0.36, 0.32, 0.26 ) * ( 0.6 + 0.8 * a1 ), steep );
n = bump( n, a1 * 0.5 + a2 * 0.13 + stones * 0.09 + steep * 0.5 * tFbm( p * vec3( 1.0, 2.0, 1.0 ), 0.5, px ) );`;
/** Turns a card to the eye, upright, drifting a little; the third scale is how thick it is. */
const CARD = `
vec3 mid_ = ( m * vec4( 0.0, 0.0, 0.0, 1.0 ) ).xyz; mid_.x += sin( uTime * 0.03 + vRand * 6.3 ) * 7.0;
at = mid_ + vec3( viewMatrix[ 0 ][ 0 ], viewMatrix[ 1 ][ 0 ], viewMatrix[ 2 ][ 0 ] ) * position.x * length( m[ 0 ].xyz ) + vec3( 0.0, 1.0, 0.0 ) * position.y * length( m[ 1 ].xyz ); vN = vec3( 0.0, 1.0, 0.0 ); vC = vec3( length( m[ 2 ].xyz ) );`;
const MIST = `
vec2 c_ = vUv * 2.0 - 1.0; float f_ = tFbm( vec3( c_ * 1.4 + vRand * 20.0, uTime * 0.02 ), 1.0, 0.0 );
alpha = ( 1.0 - smoothstep( 0.1, 1.0, length( c_ ) + ( f_ - 0.5 ) * 1.3 ) ) * vC.r * smoothstep( 2.0, 14.0, distance( p, eye ) ); col = vec3( 0.85 ); soft = 1.0; if ( alpha < 0.004 ) discard;`;
/** Which plant, how many, from how far to how far off the hole's middle, how tall (least, most), and how near the way its full model is drawn. */
const WOOD: readonly (readonly [Grown, number, number, number, number, number, number])[] = [["kapok", 11, 5, 36, 18, 32, 24], ["cohune-palm", 36, 3, 46, 6, 13, 9], ["heliconia", 190, 0, 56, 1.4, 3, 8], ["elephant-ear", 260, 0, 60, 0.9, 2.2, 8], ["sword-fern", 300, 0, 84, 0.7, 1.5, 0], ["bracken", 380, 10, 100, 0.6, 1.2, 0]];
const DRESS: Record<Who, readonly [role: string, seed: number, look: { coat?: number; lantern?: boolean }]> = { burr: ["kid", 12, { coat: 0x8a7a5a, lantern: true }], granny: ["cook", 71, { coat: 0x6a4a3a, lantern: true }], delve: ["doctor", 33, {}] };

/** Always drawn; the rest of the hall only from where its light can be seen, the geode only from inside. */
const NEAR_PLANTS = 34;
const BONES: ReadonlySet<string> = new Set(["sky", "rock", "ground"]);
type Put = (p: THREE.Vector3, turn: THREE.Quaternion, size: THREE.Vector3) => void;

/** `met`: the beasts you have met, who are not there any more. */
export function buildInner(shroud: (id: string) => boolean, met: ReadonlySet<string>) {
  const group = new THREE.Group(), u = uniforms(), rnd = mulberry32(8482), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), junk: { dispose(): void }[] = [], up = V(0, 1, 0);
  group.name = "inner world";
  const add = (g: THREE.BufferGeometry, m: THREE.Material, name: string) => { const o = new THREE.Mesh(g, m); o.name = name; o.frustumCulled = false; group.add(o); junk.push(g, m); return o; };
  const many = (g: THREE.BufferGeometry, m: THREE.Material, n: number, name: string, each: (i: number, put: Put) => void) => {
    const o = new THREE.InstancedMesh(g, m, n); let k = 0;
    o.name = name; o.frustumCulled = false;
    for (let i = 0; i < n; i++) each(i, (p, t, s) => { o.setMatrixAt(k++, m4.compose(p, t, s)); });
    o.count = k; group.add(o); junk.push(g, m, o); return o;
  };
  const merged = (gs: THREE.BufferGeometry[]) => { const flat = gs.map(bare), g = mergeGeometries(flat)!; for (const x of [...gs, ...flat]) x.dispose(); return g; };

  // --- the sky up the hole, and the rock
  add(new THREE.CircleGeometry(HOLE.r * 1.5, 40).rotateX(Math.PI / 2).translate(HOLE.x, 116, HOLE.z), lit(u, { side: THREE.DoubleSide, add: true, skin: "glow = uSky * 2.6 + uSunCol * 0.3;" }), "sky");
  add(shell(), lit(u, { skin: ROCK, side: THREE.DoubleSide }), "rock");
  add(land(), lit(u, { vertexColors: true, side: THREE.DoubleSide, skin: LAND_GLSL }), "ground");
  const rock = lit(u, { skin: ROCK, side: THREE.DoubleSide }), stones = PILLARS.map(pillar);
  add(mergeGeometries(stones)!, rock, "stone");
  for (const g of stones) g.dispose();
  // stone that hangs: longer in clusters, none over the hole
  many(sheet(7, 8, (a, v, o) => { const r = (1 - v) ** 1.4 * (1 + 0.14 * Math.sin(a * TAU * 3) + 0.2 * ridge(v * 9, 1, 1)); o.set(Math.cos(a * TAU) * r, -v, Math.sin(a * TAU) * r); }), lit(u, { skin: ROCK, side: THREE.DoubleSide }), 260, "hanging", (_i, put) => {
    const a = rnd() * TAU, k = Math.sqrt(rnd()) * 0.86, x = HALL.x + Math.cos(a) * HALL.rx * k, z = HALL.z + Math.sin(a) * HALL.rz * k;
    if (Math.hypot(x - HOLE.x, z - HOLE.z) < HOLE.r + 5) return;
    const big = lumps(x, z, 0.05) ** 2, len = 2 + big * 34 * rnd(), top = -6 + (HALL.roof + 6) * Math.sin(Math.acos(Math.min(1, k * k))) ** 0.86;
    put(V(x, top + 1.5, z), q.identity(), V(0.5 + len * 0.1, len, 0.5 + len * 0.1));
  });

  // --- the geode: a ball of rock lined with amethyst, pale at the root and violet at the tip
  const heart = V(GEODE.x, GEODE.y + 1.6, GEODE.z);
  add(sheet(48, 28, (a, v, o) => { const f = v * Math.PI, r = GEODE.r * (0.99 + 0.05 * lumps(a * 40, v * 20, 1)); o.set(heart.x + Math.cos(a * TAU) * Math.sin(f) * r, heart.y + Math.max(-1.62, Math.cos(f) * r * 0.86), heart.z + Math.sin(a * TAU) * Math.sin(f) * r); }, (p) => along(PASSAGE, p.x, p.z).off > 1.9 || p.y > heart.y + 2.2 || p.y < heart.y - 1.5),
    lit(u, { side: THREE.DoubleSide, skin: "float g1 = tFbm( p, 1.6, px ); col = mix( vec3( 0.12, 0.09, 0.15 ), vec3( 0.4, 0.3, 0.46 ), g1 ); n = bump( n, g1 * 0.4 );" }), "geode wall");
  many(crystal(), lit(u, { vertexColors: true, skin: GEM }), 2600, "amethyst", (i, put) => {
    const y = 1 - (2 * (i + 0.5)) / 2600, r = Math.sqrt(1 - y * y), a = i * 2.39996, n = V(Math.cos(a) * r, y * 0.86, Math.sin(a) * r), p = heart.clone().addScaledVector(n, GEODE.r);
    if (p.y < heart.y - 1.7 || (along(PASSAGE, p.x, p.z).off < 2.5 && p.y < heart.y + 2.6)) return;
    const clump = lumps(n.x * 9 + 20, n.y * 9 + n.z * 5 + 20, 0.9), len = 0.3 + clump ** 2 * 2.3 * (0.5 + rnd()), w = 0.5 + len * 0.55, to = n.negate().add(V(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).multiplyScalar(0.75)).normalize();
    put(p, q.setFromUnitVectors(up, to), V(w, len, w));
  });

  // --- the river: slow and green, holding the hole's light and the lamps
  const bank = new THREE.CatmullRomCurve3(RIVER.map((p) => V(p.x, WATER, p.z)), false, "centripetal"), mid = V(), way = V();
  add(sheet(70, 6, (a, v, o) => { bank.getPoint(a, mid); bank.getTangent(a, way); const s = (v - 0.5) * (RIVER_W + 11); o.set(mid.x - way.z * s, WATER, mid.z + way.x * s); }), lit(u, { side: THREE.DoubleSide, skin: `if ( n.y < 0.0 ) n = - n;${RIVER_GLSL}` }), "river");

  // --- the bridge
  const WOODEN = "float grain = tFbm( p * vec3( 1.0, 6.0, 6.0 ), 1.5, px ); col *= 0.6 + 0.8 * grain;", { a: A, b: B } = BRIDGE, span = Math.hypot(B.x - A.x, B.z - A.z), heading = Math.atan2(B.x - A.x, B.z - A.z), across = new THREE.Quaternion().setFromAxisAngle(up, heading), planks = Math.round(span / 0.42);
  many(new THREE.BoxGeometry(2.2, 0.07, 0.32), lit(u, { color: 0x7a5a38, skin: WOODEN }), planks, "planks", (i, put) => {
    const t = (i + 0.5) / planks, x = A.x + (B.x - A.x) * t, z = A.z + (B.z - A.z) * t;
    put(V(x, (deck(x, z) ?? 0) - 0.05 + 0.03 * rnd(), z), q.setFromEuler(e.set(0, (rnd() - 0.5) * 0.06, (rnd() - 0.5) * 0.05)).premultiply(across), V(1, 1, 1));
  });
  const ropes: THREE.BufferGeometry[] = [], rope = (pts: THREE.Vector3[], r: number) => ropes.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), Math.max(8, pts.length * 3), r, 5));
  for (const s of [-1, 1]) {
    const side = V(Math.cos(heading), 0, -Math.sin(heading)).multiplyScalar(s * 1.12), pt = (t: number, h: number) => { const x = A.x + (B.x - A.x) * t, z = A.z + (B.z - A.z) * t; return V(x, (deck(x, z) ?? A.y) + h, z).add(side); };
    for (const h of [0, 1.05]) rope(Array.from({ length: 13 }, (_, i) => pt(i / 12, h + (h ? 0.25 * (i / 6 - 1) ** 2 : 0))), 0.035);
    for (let i = 0; i <= 24; i++) rope([pt(i / 24, 0), pt(i / 24, 0.55), pt(i / 24, 1.05)], 0.014);
    for (const t of [0, 1]) { const p = pt(t, 0.45); ropes.push(new THREE.CylinderGeometry(0.11, 0.14, 2.6, 7).translate(p.x, p.y, p.z)); }
  }

  // --- the lamps' wall: houses cut into the far rock on six shelves, ladders, lit windows, strings of lamps across
  const homes: THREE.BufferGeometry[] = [], shelves: THREE.BufferGeometry[] = [], panes: THREE.Matrix4[] = [], bulbs: number[] = [];
  /** The far wall's face at heading `a` off straight ahead and height `y`. */
  const wall = (a: number, y: number, o = V()) => hallAt(-Math.PI / 2 + a, upWall(y), o), face = V();
  for (let row = 0; row < 7; row++) for (let i = 0; i < 13; i++) {
    const a = (i - 6) * 0.062 + (row % 2) * 0.03 + (rnd() - 0.5) * 0.02, y = 2.2 + row * 5.6 + (rnd() - 0.5) * 1.8;
    if (rnd() < 0.1 + row * 0.045 + Math.abs(i - 6) * 0.035) continue;
    const { x, z } = wall(a, y + 1.5, face).add(V(0, 0, 1.1));
    const w = 3.6 + rnd() * 2.6, h = 3.1 + rnd() * 1.3, turn = -a * 1.1, put = (g: THREE.BufferGeometry, dy: number, dz: number) => g.translate(0, dy, dz).rotateY(turn).translate(x, y, z);
    // a round-topped front of lime wash with a deep eave, on a shelf of rock
    homes.push(put(new THREE.CylinderGeometry(w / 2, w / 2 + 0.25, h, 18, 3).scale(1, 1, 0.75), h / 2, 0), put(new THREE.SphereGeometry(w / 2 + 0.35, 18, 8, 0, TAU, 0, Math.PI / 2).scale(1, 0.42, 0.8), h, 0));
    shelves.push(put(crag(row * 13 + i, 2).scale(w * 0.95, 1.5, 4.2), -1.1, -0.7));
    for (const [dx, dy, pw, ph] of [[-w * 0.24, h * 0.55, 0.62, 0.8], [w * 0.24, h * 0.55, 0.62, 0.8], [0, 0.95, 0.85, 1.8]] as const) {
      if (rnd() > 0.86) continue;
      const dz = Math.sqrt(Math.max(0, 1 - (dx / (w / 2 + 0.1)) ** 2)) * (w / 2 + 0.2) * 0.76 + 0.08, inside = new THREE.Matrix4().compose(V(dx, dy, dz), new THREE.Quaternion().setFromAxisAngle(up, Math.asin(dx / (w / 2 + 0.2)) * 0.9), V(pw, ph, 1));
      panes.push(new THREE.Matrix4().makeRotationY(turn).setPosition(x, y, z).multiply(inside));
    }
    bulbs.push(x + w * 0.42, y + h * 0.8, z + 1.9);
    if (row && rnd() < 0.7) for (const s of [-0.28, 0.28]) ropes.push(new THREE.CylinderGeometry(0.05, 0.05, 6.8, 5).rotateX(0.16).translate(x + w * 0.5 + s, y - 3, z + 2.7));
  }
  add(merged(homes), lit(u, { color: 0xcdbb98, skin: "float l1 = tFbm( p, 0.9, px ); col *= 0.55 + 0.7 * l1; n = bump( n, l1 * 0.12 );" }), "houses");
  add(merged(shelves), rock, "shelves");
  add(merged(ropes), lit(u, { color: 0x8a7350, skin: "col *= 0.7 + 0.5 * tNoise( p * 9.0 );" }), "ropes");
  many(new THREE.PlaneGeometry(1, 1), lit(u, { side: THREE.DoubleSide, skin: PANE }), panes.length, "windows", (i, put) => { const p = V(), t = new THREE.Quaternion(), s = V(); panes[i]!.decompose(p, t, s); put(p, t, s); });
  for (let s = 0; s < 9; s++) {
    const a0 = -0.4 + rnd() * 0.3, a1 = a0 + 0.25 + rnd() * 0.3, y0 = 8 + rnd() * 26, y1 = 8 + rnd() * 26;
    for (let i = 1; i < 16; i++) { const t = i / 16, sag = Math.sin(t * Math.PI), y = y0 + (y1 - y0) * t - 5 * sag; wall(a0 + (a1 - a0) * t, y, face); bulbs.push(face.x, y, face.z + 4 + 9 * sag); }
  }

  // --- a tent on the beach, for the size of things, and the road's lamps: the errand's three first
  add(new THREE.ConeGeometry(1.5, 1.9, 4, 1, true).rotateY(Math.PI / 4).scale(1, 1, 1.5).translate(-19, ground(-19, -288) + 0.9, -288).toNonIndexed(), lit(u, { color: 0xc06a2c, side: THREE.DoubleSide, skin: "soft = 0.4; col *= 0.8 + 0.3 * tFbm( p, 2.0, px );" }), "tent");
  const posts: Spot3[] = [...LAMPS, ...[RAMP[1]!, RAMP[2]!, TRAIL[1]!, TRAIL[3]!, TRAIL[8]!].map((p) => ({ x: p.x + 2.3, z: p.z + 1.2 }))].map((p) => ({ x: p.x, y: ground(p.x, p.z), z: p.z }));
  many(merged([new THREE.CylinderGeometry(0.05, 0.08, 2.3, 6).translate(0, 1.15, 0), new THREE.BoxGeometry(0.62, 0.05, 0.05).translate(0.24, 2.2, 0)]), lit(u, { color: 0x5a4228, skin: WOODEN }), posts.length, "posts", (i, put) => { const p = posts[i]!; put(V(p.x, p.y - 0.1, p.z), q.setFromAxisAngle(up, i * 1.7), V(1, 1, 1)); });
  const jars = posts.map((p, i) => V(p.x + Math.cos(i * 1.7) * 0.5, p.y + 1.86, p.z - Math.sin(i * 1.7) * 0.5));
  for (const j of jars) bulbs.push(j.x, j.y, j.z);
  // every flame: a point of light with a halo, sized by how far off it is
  const flames = new THREE.BufferGeometry(), on = new Float32Array(bulbs.length / 3).fill(1), first = on.length - posts.length, onAt = new THREE.BufferAttribute(on, 1);
  on.fill(0, first, first + LAMPS.length);
  flames.setAttribute("position", new THREE.Float32BufferAttribute(bulbs, 3)); flames.setAttribute("aOn", onAt);
  const tall_ = { value: 900 }, halo = new THREE.Points(flames, new THREE.ShaderMaterial({
    uniforms: { uTime: u.uTime, uTall: tall_ }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `#include <common>
#include <logdepthbuf_pars_vertex>
attribute float aOn; uniform float uTime, uTall; varying float vOn;
void main() {
  vec4 mvPosition = modelViewMatrix * vec4( position, 1.0 ); gl_Position = projectionMatrix * mvPosition;
  float f = fract( sin( dot( position.xz, vec2( 12.9, 78.2 ) ) ) * 4375.5 ); vOn = aOn * ( 0.88 + 0.12 * sin( uTime * ( 3.0 + 4.0 * f ) + f * 60.0 ) );
  gl_PointSize = aOn * clamp( uTall * 1.5 / - mvPosition.z, 5.0, 170.0 );
  #include <logdepthbuf_vertex>
}`,
    fragmentShader: `#include <common>
#include <logdepthbuf_pars_fragment>
varying float vOn;
void main() {
  #include <logdepthbuf_fragment>
  float d = length( gl_PointCoord - 0.5 ) * 2.0; if ( d > 1.0 ) discard;
  gl_FragColor = vec4( vec3( 1.0, 0.62, 0.27 ) * ( exp( - d * d * 60.0 ) * 2.2 + 0.2 * pow( 1.0 - d, 2.5 ) ) * vOn, 1.0 );
  #include <colorspace_fragment>
}` }));
  halo.frustumCulled = false; halo.name = "flames"; group.add(halo); junk.push(flames, halo.material);

  // --- what hangs in the air: mist on the water, clouds under the roof, birds
  const puffs: [x: number, y: number, z: number, size: number, thick: number][] = [];
  for (let i = 0; i < 26; i++) { bank.getPoint(0.08 + 0.84 * (i / 25), mid); puffs.push([mid.x + (rnd() - 0.5) * 12, WATER + 1.1 + rnd() * 1.6, mid.z + (rnd() - 0.5) * 10, 9 + rnd() * 8, 0.2]); }
  for (let i = 0; i < 20; i++) { const a = rnd() * TAU, k = 0.3 + rnd() * 0.5; puffs.push([HALL.x + Math.cos(a) * HALL.rx * k, 50 + rnd() * 22, HALL.z + Math.sin(a) * HALL.rz * k, 26 + rnd() * 24, 0.3]); }
  many(new THREE.PlaneGeometry(2, 2), lit(u, { transparent: true, side: THREE.DoubleSide, move: CARD, skin: MIST }), puffs.length, "mist", (i, put) => { const [x, y, z, s, k] = puffs[i]!; put(V(x, y, z), q.identity(), V(s, s * 0.34, k)); }).renderOrder = 3;
  const birds = gulls(26, [HOLE.x - 10, 58, HOLE.z + 10], [40, 12, 46], 84, 0x2a2622);
  group.add(birds.mesh); junk.push(birds.mesh.geometry, birds.mesh.material);

  // --- the wood under the hole, thinning out to ferns; it comes in once its plants are here
  const you = V();
  let gone = false;
  /** The small plants: all of each kind near you, one in four of the rest (from far off that reads the same). */
  const small: { mesh: THREE.InstancedMesh; all: Float32Array }[] = [], sown = V(0, 0, 1e6);
  const sow = () => {
    sown.copy(you);
    for (const { mesh, all } of small) {
      const to = mesh.instanceMatrix.array; let k = 0;
      for (let i = 0; i < all.length; i += 16) if ((i / 16) % 4 === 0 || Math.hypot(all[i + 12]! - you.x, all[i + 14]! - you.z) < NEAR_PLANTS) { to.set(all.subarray(i, i + 16), k); k += 16; }
      mesh.count = k / 16; mesh.instanceMatrix.needsUpdate = true;
    }
  };
  const share = Math.min(1, 0.4 + 0.6 * (plantBudget().reach / PLANT_BUDGET.high.reach)); // fewer of them on a phone's settings
  const leaf = (sway: number) => lit(u, { vertexColors: true, side: THREE.DoubleSide, move: `at.x += sin( uTime * 0.9 + vRand * 30.0 + at.y * 0.35 ) * ${sway.toFixed(3)} * position.y; at.z += cos( uTime * 0.7 + vRand * 20.0 ) * ${(sway * 0.6).toFixed(4)} * position.y;`, skin: "float l1 = tFbm( p * vec3( 1.0, 2.2, 1.0 ), 1.7, px ), l2 = tNoise( p * 0.45 + vRand * 9.0 ); soft = 0.4; col *= vec3( 1.15, 1.2, 0.85 ) * ( 0.75 + 0.35 * vRand ) * ( 0.42 + 1.05 * l1 ) * ( 0.62 + 0.38 * smoothstep( -0.5, 0.6, n.y ) ); col = mix( col, col * vec3( 1.25, 1.02, 0.6 ), smoothstep( 0.45, 0.8, l2 ) * 0.7 ); n = bump( n, l1 * 0.08 );" });
  void grown(WOOD.map((w) => w[0])).then((got) => {
    if (gone) return;
    for (const [id, all, from, to, low, high, near] of WOOD) {
      const n = Math.round(all * share), g = got.get(id), r = mulberry32(id.length * 77 + n), spots: { p: THREE.Vector3; s: number; near: boolean }[] = [];
      if (!g) continue;
      for (let i = 0; i < n * 5 && spots.length < n; i++) {
        const a = r() * TAU, d = from + (to - from) * Math.sqrt(r()), x = HOLE.x + Math.cos(a) * d, z = HOLE.z + Math.sin(a) * d, trod = Math.min(along(TRAIL, x, z).off, along(RAMP, x, z).off - 2), s = low + (high - low) * r() ** 1.5;
        if (trod < 1.2 + (low > 10 ? 3 : s * 0.55) || along(RIVER, x, z).off < RIVER_W / 2 + 7 || outward(x, z) > 0.9 || (low < 3 && lumps(x, z, 0.09) < 0.34) || PILLARS.some((o) => Math.hypot(o.x - x, o.z - z) < o.r + 0.5)) continue;
        if (low > 10 && (spots.some((o) => Math.hypot(o.p.x - x, o.p.z - z) < 9) || (Math.abs(x) < 9 && z > HOLE.z))) continue;
        spots.push({ p: V(x, ground(x, z) - 0.12, z), s, near: trod < near });
      }
      for (const close of [true, false]) {
        const mine = spots.filter((o) => o.near === close);
        if (!mine.length) continue;
        const mesh = many((close ? g.near : g.far).clone(), leaf(low > 3 ? 0.006 : 0.03), mine.length, id, (i, put) => { const o = mine[i]!; put(o.p, q.setFromEuler(e.set((r() - 0.5) * 0.16, r() * TAU, (r() - 0.5) * 0.16)), V(o.s, o.s, o.s)); });
        if (low < 3) small.push({ mesh, all: Float32Array.from(mesh.instanceMatrix.array) });
      }
    }
    sow();
  });

  // --- who is here. They wear ordinary materials, so ordinary lights stand in for the hall's own on them.
  const hemi = new THREE.HemisphereLight(0xa8c4c0, 0x3a3420, 1), sun = new THREE.DirectionalLight(0xfff0d0, 0), near = new THREE.PointLight(0xffb060, 12, 16, 1.6);
  group.add(hemi, sun, sun.target, near);
  const WHO: readonly Who[] = ["burr", "granny", "delve"], standing = WHO.map((who) => { const at = PEOPLE[who], [role, seed, look] = DRESS[who]; return { at, spot: V(at.x, ground(at.x, at.z), at.z), body: folkInto(group, role, seed, look) }; });
  const wild = WILDS.filter((w) => !met.has(w.id)).map((w) => { const c = creature(w.id); return { w, y: ground(w.x, w.z), b: new Walker3d(c, group, c.archetype === "flyer", shroud(w.id)) }; });
  const woken = new Set<number>(), lamps = u.uLamps.value, others = jars.slice(LAMPS.length), glows = [-0.2, 0.2].map((a) => wall(a, 14).add(V(0, 0, 12)));
  let clock = 0;

  return {
    group,
    /** Wakes lamp `i` of the errand. */
    wake(i: number) { woken.add(i); on[first + i] = 1; onAt.needsUpdate = true; },
    /** `tall`: the picture's height in pixels, for the size of the flames. */
    tick(dt: number, at: Spot3, camera: THREE.Camera, hour: number, tall: number) {
      clock += dt; u.uTime.value = clock; you.set(at.x, at.y, at.z); tall_.value = tall;
      if (you.distanceToSquared(sown) > 9) sow();
      for (const o of group.children) { if (o.name === "amethyst" || o.name === "geode wall") o.visible = at.z > -76; else if (o.name && !BONES.has(o.name)) o.visible = at.z < -44; }
      const s = sunAt(hour), low = 1 - s.y;
      u.uSun.value.set(s.x, s.y, s.z); u.uSunCol.value.setRGB(5.2, 4.7 - low * 1.2, 3.7 - low * 2.2).multiplyScalar(s.up);
      u.uSky.value.setRGB(0.62, 0.8, 0.95).multiplyScalar(0.12 + 0.95 * s.up); u.uAir.value.setRGB(0.2, 0.33, 0.33).multiplyScalar(0.12 + 0.95 * s.up);
      // your own lamp, the errand's three, the wall's two halves, and the two nearest others
      lamps[0]!.set(at.x + 0.3, at.y + 1.5, at.z, at.z > -66 ? 5.5 : 2.2);
      LAMPS.forEach((_, i) => { const p = jars[i]!; lamps[1 + i]!.set(p.x, p.y, p.z, woken.has(i) ? 9 : 0); });
      for (const i of [0, 1]) { const p = glows[i]!; lamps[4 + i]!.set(p.x, p.y, p.z, 170); }
      others.sort((a, b) => a.distanceToSquared(you) - b.distanceToSquared(you));
      for (const i of [0, 1]) { const p = others[i]!; lamps[6 + i]!.set(p.x, p.y, p.z, 9); }
      // the same light, roughly, for people and beasts
      const inHall = smooth(-60, -74, at.z), rise = HALL.roof - at.y, open = (Math.PI * HOLE.r ** 2 * rise) / Math.hypot(HOLE.x - at.x, rise, HOLE.z - at.z) ** 3, off = Math.hypot(at.x + (s.x * rise) / s.y - HOLE.x, at.z + (s.z * rise) / s.y - HOLE.z);
      hemi.intensity = 0.1 + inHall * (0.25 + 4.2 * open) * (0.15 + s.up); sun.intensity = inHall * s.up * 4 * (1 - smooth(HOLE.r - 6, HOLE.r, off));
      sun.target.position.copy(you); sun.position.copy(you).addScaledVector(u.uSun.value, 30); near.position.set(at.x, at.y + 1.9, at.z + 0.4); near.intensity = 5 + 9 * (1 - inHall);
      for (const f of standing) {
        const yaw = Math.hypot(f.at.x - at.x, f.at.z - at.z) < 7 ? Math.atan2(at.x - f.at.x, at.z - f.at.z) : f.at.yaw;
        f.body.update(dt, { x: f.spot.x, y: f.spot.y, z: f.spot.z, yaw, speed: 0 }, camera.position.distanceTo(f.spot));
      }
      for (const w of wild) w.b.update(w.w.x, w.y, w.w.z, Math.atan2(at.z - w.w.z, at.x - w.w.x), dt);
      birds.update(dt);
    },
    /** Triangles in the scene now, by what they are. */
    cost() {
      const out: Record<string, number> = {};
      group.traverseVisible((o) => { if (!(o instanceof THREE.Mesh)) return; const g: THREE.BufferGeometry = o.geometry, n = ((g.index ?? g.getAttribute("position")).count / 3) * (o instanceof THREE.InstancedMesh ? o.count : 1), k = o.parent === group ? o.name || "?" : "who"; out[k] = Math.round((out[k] ?? 0) + n); });
      return out;
    },
    dispose() {
      gone = true;
      for (const f of standing) f.body.dispose();
      for (const w of wild) w.b.dispose();
      for (const j of junk) j.dispose();
    },
  };
}
export type InnerRoom = ReturnType<typeof buildInner>;

/** The rope across the passage at the back of the show cave (ropeOf), with its sign and the dark further in: the way in, facing +z. */
export function ropeAcross(): THREE.Group {
  const g = new THREE.Group(), wood = new THREE.MeshStandardMaterial({ color: 0x5a4028, roughness: 0.9 }), c = document.createElement("canvas"), x = c.getContext("2d");
  c.width = 256; c.height = 96;
  if (x) { x.fillStyle = "#e8dcc0"; x.fillRect(0, 0, 256, 96); x.fillStyle = "#8a1f18"; x.font = "700 44px Georgia, serif"; x.textAlign = "center"; x.fillText("NO ENTRY", 128, 62); }
  for (const s of [-1, 1]) { const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 1.15, 8), wood); post.position.set(s * 1.2, 0.57, 0); g.add(post); }
  const line = new THREE.Mesh(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(V(-1.2, 1, 0), V(0, 0.45, 0), V(1.2, 1, 0)), 16, 0.035, 6), new THREE.MeshStandardMaterial({ color: 0x9a2a22, roughness: 0.8 }));
  const board = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.36), new THREE.MeshStandardMaterial({ map: new THREE.CanvasTexture(c), side: THREE.DoubleSide, roughness: 0.8 })), dark = new THREE.Mesh(new THREE.PlaneGeometry(5, 5), new THREE.MeshBasicMaterial({ color: 0x020203 }));
  board.position.set(0, 0.58, 0.05); board.rotation.z = 0.06; dark.position.set(0, 1.35, -2.2);
  g.add(line, board, dark);
  return g;
}

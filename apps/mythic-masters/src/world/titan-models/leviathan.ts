// The Leviathan: 300 m of sea serpent, drawn as an old chart's engraver would have it. Its coils stand still in the sea
// while the body runs through them, so each one breaks the surface behind the last; the neck rears, and the head has a
// crest, a beard and lamps for eyes that you see through the water before you see anything else.
import * as THREE from "three";
import { clamp, lerp, mulberry32 } from "@rustybuns/util";
import { clouds, gulls, wake, type Hit } from "./extras.ts";
import { blend, Clay, cone, curve, ellipsoid, JOINTS, ramp, skin as skinned, titanSkin, type Field, type Paint, type Rig, type V3 } from "./skin.ts";
import { disposeAll, ease, Spine, type Titan } from "./titan.ts";

const LENGTH = 300, RUN = LENGTH / (JOINTS - 1), ROOT = 11, NOSE = ROOT * RUN; // the origin is the joint where the neck leaves the water
// metres behind the nose: the back, the belly, half the width
const BODY = [[26, 4.6, 4.6, 4.4], [34, 5.2, 5.0, 4.9], [60, 5.8, 5.6, 5.4], [100, 7.8, 7.2, 7.4], [150, 8.8, 8.0, 8.4], [195, 8.2, 7.4, 7.8], [235, 5.8, 5.2, 5.4], [270, 3.2, 2.8, 2.9], [292, 1.4, 1.2, 1.2], [301, 0.4, 0.4, 0.3]] as const;
const round = (d: number, a: number): V3 => { const [t, l, w] = curve(BODY, d) as [number, number, number], c = Math.cos(a); return [NOSE - d, c > 0 ? -l * c * (1 - 0.12 * c * c) : -t * c, w * Math.sin(a)]; };
const HIDE: Paint = { color: 0x2c8577, rough: 0.5, kind: 0 }, FIN: Paint = { color: 0xd2603f, rough: 0.55, kind: 5 }, TOOTH: Paint = { color: 0xf3ead2, rough: 0.3, kind: 2 };
const JAW: Rig = [1, 0, 0, 0], STILL: Rig = [0, 0, 0, 0];

function body(): THREE.BufferGeometry {
  const clay = new Clay(), rnd = mulberry32(300), H = NOSE; // the head is laid out by metres behind the nose: x = H - d
  clay.grid(210, 26, (u, v) => round(26 + 275 * u, v * Math.PI * 2), HIDE, STILL, true);
  // the skull: a long flat muzzle, brows like eaves, heavy cheeks
  const both = (f: (s: number) => Field) => [f(1), f(-1)], mouthY = -1.7;
  const skull = blend([
    ellipsoid([H - 20, 1.6, 0], [9.5, 6.4, 6.6]), cone([H - 17, 1.2, 0], [H - 5, 0.4, 0], 5.4, 3.3, 1.15), ellipsoid([H - 4.2, 0.6, 0], [3.8, 2.7, 3.9]), cone([H - 20, 0, 0], [H - 38, 0, 0], 5.6, 4.6),
    ...both((s) => ellipsoid([H - 3.4, 2.7, s * 1.9], [2.0, 1.3, 1.2], -0.3)), ...both((s) => cone([H - 11.5, 4.6, s * 3.6], [H - 21, 7.4, s * 5.6], 1.5, 1.0)), ...both((s) => ellipsoid([H - 22, -1.6, s * 4.6], [6, 4.2, 3.0])),
    cone([H - 5, 3.0, 0], [H - 16, 6.4, 0], 0.9, 1.5),
  ], 2.4);
  const lips = (x: number) => mouthY + 0.5 * Math.sin(clamp((H - x) / 21, 0, 1) * Math.PI * 1.5) - 0.9 * ramp(H - 14, H - 22, x);
  const hinge = H - 23;
  const upper: Field = (x, y, z) => Math.max(skull(x, y, z), x > hinge ? lips(x) - y : -9);
  const chin = blend([cone([H - 24, -3.4, 0], [H - 6.5, -2.9, 0], 4.3, 2.7, 1.18), ellipsoid([H - 5.2, -3.3, 0], [3.2, 2.2, 3.3]), ellipsoid([H - 24, -2.4, 0], [6, 4.4, 5.6])], 2);
  const lower: Field = (x, y, z) => Math.max(chin(x, y, z), y - lips(x) + 0.12, hinge - 3 - x);
  const wet = (p: V3) => p[0] > hinge && Math.abs(p[1] - lips(p[0])) < 0.75;
  const inner = (p: V3) => { const deep = ramp(H - 6, H - 21, p[0]); return { color: new THREE.Color(0xb2505a).lerp(new THREE.Color(0x1a070c), deep).getHex(), rough: 0.35, kind: 1 }; };
  skinned(clay, upper, [H - 40, -8, -10], [H + 1, 11, 10], 0.95, (p) => (wet(p) && upper(p[0], p[1] + 0.9, p[2]) < 0 ? inner(p) : HIDE));
  skinned(clay, lower, [H - 28, -9, -8], [H + 0, 1, 8], 0.8, (p) => (wet(p) && lower(p[0], p[1] - 0.9, p[2]) < 0 ? inner(p) : HIDE), () => JAW);
  clay.ball([H - 13, mouthY - 0.6, 0], [7, 0.8, 1.9], { color: 0xc96a6e, rough: 0.35, kind: 1 }, 8, 10, JAW);
  for (const s of [1, -1]) {
    // teeth: few and long, the way a chart draws them
    for (let i = 0; i < 9; i++) {
      const t = i / 8, d = 1.9 + t * 15, w = 3.45 * Math.sqrt(clamp((d + 0.6) / 5, 0, 1)) + 0.05 * d, len = (i === 1 ? 3.0 : i === 3 ? 2.4 : 1.5 - t * 0.6) * (0.9 + rnd() * 0.2);
      clay.spike([H - d, lips(H - d) + 0.35, s * w * 0.93], [-0.12, -1, s * 0.1], len, 0.36 + len * 0.1, TOOTH, { sides: 6, rings: 2, lean: [-0.3, 0, 0] });
      const l2 = (i === 0 ? 2.5 : 1.25 - t * 0.4) * (0.9 + rnd() * 0.2);
      clay.spike([H - d - 1.5, lips(H - d - 1.5) - 0.35, s * w * 0.8], [-0.05, 1, s * 0.08], l2, 0.34 + l2 * 0.09, TOOTH, { sides: 6, rings: 2, lean: [-0.3, 0, 0], rig: JAW });
    }
    // the eye: a lamp under the brow
    const e: V3 = [H - 13.6, 3.0, s * 4.75];
    clay.ball(e, [2.1, 2.0, 1.25], { color: 0x1f5f58, rough: 0.4, kind: 3 }, 8, 14);
    clay.ball([e[0] + 0.25, e[1], e[2] + s * 0.28], [1.7, 1.6, 1.2], { color: 0xffbd3d, rough: 0.15, kind: 6 }, 10, 18);
    clay.ball([e[0] + 0.62, e[1] + 0.05, e[2] + s * 0.86], [0.62, 0.95, 0.68], { color: 0x120a06, rough: 0.05, kind: 3 }, 8, 12);
    clay.ball([e[0] + 0.85, e[1] + 0.6, e[2] + s * 1.28], [0.24, 0.24, 0.18], { color: 0xffffff, rough: 0.1, glow: 0.8, kind: 3 }, 4, 8);
    clay.ball([H - 1.9, 3.0, s * 2.3], [0.75, 0.55, 0.45], { color: 0x0c1a18, rough: 0.6, kind: 3 }, 5, 8);
    // horns swept back over the brows, and an ear of webbed spines behind the cheek
    clay.spike([H - 20, 6.6, s * 4.6], [-0.75, 0.75, s * 0.35], 11, 1.15, { color: 0xe6d3a0, rough: 0.45, kind: 4 }, { sides: 9, rings: 7, lean: [-3.5, -1.5, 0] });
    fan(clay, [H - 25, 1.2, s * 5.3], 7, 10, (t) => { const a = lerp(1.15, -0.85, t); return [-0.62, Math.sin(a), s * (0.45 + 0.5 * Math.cos(a))]; });
    // the pectoral fins, and a small pair far down the body
    for (const [d, size] of [[62, 15], [205, 9]] as const) fan(clay, round(d, s * 1.15), 8, size, (t) => { const a = lerp(-0.25, 1.15, t); return [-Math.sin(a), -0.35 + 0.1 * t, s * Math.cos(a)]; }, 1);
    // whiskers off the lip, and the beard
    clay.spike([H - 3.4, -0.2, s * 3.5], [0.2, -0.2, s], 13, 0.4, { color: 0xe0c27a, rough: 0.6, kind: 4 }, { sides: 5, rings: 9, lean: [-11, -6, s * 1.5] });
  }
  for (let i = 0; i < 13; i++) { const d = 5 + (i % 7) * 2.0, z = ((i * 0.618) % 1 - 0.5) * 4; clay.spike([H - d, -4.6 - (i % 2) * 0.4, z], [-0.25, -1, z * 0.08], 4.5 + rnd() * 3, 0.62, FIN, { sides: 5, rings: 4, lean: [-3.4, 0, 0], rig: JAW }); }
  // the crest: a sail with a spine every 5 m, from the brow to the tail
  const crest = (d: number) => curve([[17, 0.4], [26, 6.5], [45, 5.4], [80, 3.2], [140, 4.6], [200, 4.2], [250, 3], [300, 1]], d)[0]!;
  const ridge = (d: number) => (d < 34 ? lerp(6.4, 5.0, ramp(17, 34, d)) : curve(BODY, d)[0]!) - 0.35;
  for (const s of [1, -1]) clay.grid(224, 3, (u, v) => { const d = 17 + 280 * u, k = Math.abs(((d / 5) % 1) - 0.5) * 2, h = crest(d) * (0.62 + 0.38 * k ** 1.6); return [NOSE - d - v * h * 0.55, ridge(d) + h * v, s * 0.22 * (1 - v)]; }, FIN, STILL, s < 0);
  for (let d = 20; d < 290; d += 5) { const h = crest(d) * 1.12; clay.spike([NOSE - d, ridge(d) - 0.2, 0], [-0.55, 1, 0], h * 1.15, 0.2 + h * 0.055, { color: 0xe6d3a0, rough: 0.5, kind: 4 }, { sides: 5, rings: 2 }); }
  // the tail: a leaf
  for (const s of [1, -1]) for (const up of [1, -1]) clay.grid(14, 5, (u, v) => { const l = Math.sin(Math.PI * u ** 0.7) * 13 * (1 + 0.12 * Math.sin(u * 40) * v); return [NOSE - 280 - u * 30 - v * 5, up * l * v, s * 0.3 * (1 - v) * (1 - u)]; }, FIN, STILL, s * up < 0);
  barnacles(clay, rnd); wreck(clay);
  return clay.bake();
}

/** A webbed fin: `n` spines fanned from `root`, the skin between them scalloped. */
function fan(clay: Clay, root: V3, n: number, size: number, dir: (t: number) => V3, flap = 0) {
  const at = (t: number, r: number): V3 => { const d = dir(t), l = Math.hypot(...d), k = Math.abs(((t * (n - 1)) % 1) - 0.5) * 2, R = size * r * (0.72 + 0.28 * k ** 1.5) * (0.62 + 0.38 * Math.sin((0.2 + 0.7 * t) * Math.PI)); return [root[0] + (d[0] / l) * R - t * 1.5, root[1] + (d[1] / l) * R, root[2] + (d[2] / l) * R]; };
  const rig = (_u: number, v: number): Rig => [0, 0, 0, flap * v];
  for (const side of [true, false]) clay.grid((n - 1) * 4, 4, (u, v) => { const p = at(u, v), o = side ? 0.14 * (1 - v) : -0.14 * (1 - v); return [p[0], p[1] + o, p[2]]; }, FIN, rig, side);
  for (let i = 0; i < n; i++) { const t = i / (n - 1), a = root, b = at(Math.min(t, 0.9999), 1.06), d: V3 = [b[0] - a[0] + t * 1.5, b[1] - a[1], b[2] - a[2]]; clay.spike([a[0] - t * 1.5, a[1], a[2]], d, Math.hypot(...d), size * 0.032, { color: 0xe6d3a0, rough: 0.5, kind: 4 }, { sides: 4, rings: 1, rig: [0, 0, 0, 0] }); }
}

function barnacles(clay: Clay, rnd: () => number) {
  for (let c = 0; c < 26; c++) {
    const d0 = 40 + rnd() * 225, a0 = Math.PI + (rnd() - 0.5) * 3.4;
    for (let i = 0; i < 9; i++) {
      const p = round(d0 + (rnd() - 0.5) * 6, a0 + (rnd() - 0.5) * 0.7), o = Math.hypot(p[1], p[2]) || 1, r = 0.25 + rnd() ** 2 * 0.75;
      clay.spike([p[0], p[1] * 0.985, p[2] * 0.985], [0, p[1] / o, p[2] / o], r * 1.1, r, { color: 0xd8d0b8, rough: 0.9, kind: 4 }, { sides: 6, tip: r * 0.45 });
    }
  }
}
/** An old two-master, 24 m long, carried off on its shoulders long ago: ribs, a keel, a leaning mast and what is left of a sail. */
function wreck(clay: Clay) {
  const at = round(118, Math.PI), W: Paint = { color: 0x7a5a42, rough: 0.9, kind: 4 }, x0 = at[0], y0 = at[1] + 1.2;
  const rib = (t: number) => 3.1 * Math.sqrt(Math.max(0, 1 - Math.abs(t * 2 - 1) ** 2.6));
  for (const inner of [false, true]) clay.grid(16, 8, (u, v) => { const w = rib(u) * (inner ? 0.92 : 1), a = (v - 0.5) * 2.7, gone = v > 0.8 && u > 0.35 && u < 0.7 ? 1.6 : 0; return [x0 - 12 + u * 24, y0 - Math.cos(a) * w * 0.8 + 1.6 + (Math.abs(u - 0.5) * 2) ** 3 * 1.8 - gone, Math.sin(a) * w]; }, W, STILL, inner);
  for (const [x, h, lean] of [[-4, 13, -0.22], [4.5, 7, 0.3]] as const) {
    clay.spike([x0 + x, y0, 0], [lean, 1, 0.1], h, 0.28, W, { sides: 6, tip: 0.14 });
    clay.spike([x0 + x + lean * h * 0.7, y0 + h * 0.68, -3.4], [0, 0.08, 1], 7, 0.15, W, { sides: 5, tip: 0.1 });
  }
  for (const f of [true, false]) clay.grid(6, 6, (u, v) => [x0 - 4 - 0.22 * (9 - v * 6) + Math.sin(u * 3) * 0.5, y0 + 8.8 - v * (5.5 - Math.abs(Math.sin(u * 9)) * 2.2), -3 + u * 6], { color: 0xe4dcc2, rough: 0.95, kind: 4 }, STILL, f);
  for (let i = 0; i < 9; i++) { // its cable, twice round the body
    const p = (k: number): V3 => { const d = 104 + k * 1.1, a = Math.PI + k * 0.7, q = round(d, a); return [q[0], q[1] * 1.03, q[2] * 1.03]; }, a = p(i), b = p(i + 1);
    clay.spike(a, [b[0] - a[0], b[1] - a[1], b[2] - a[2]], Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), 0.28, { color: 0x4a3a30, rough: 0.8, kind: 4 }, { sides: 5, tip: 0.28 });
  }
}

const HELPERS = `
uniform float uLit;
// Overlapping scales, w m wide: x how high this point stands on its scale, y the scale's own number.
vec2 scales( vec2 q, float w ) {
  q /= w; q.x *= 1.25; float best = 0.0, id = 0.0;
  for ( int k = 0; k < 3; k++ ) { float row = floor( q.x ) + float( k ) - 1.0, shift = 0.5 * mod( row, 2.0 ), c = floor( q.y + shift );
    vec2 d = vec2( q.x - row, fract( q.y + shift ) - 0.5 ); float edge = 1.0 - ( d.x * d.x * 0.42 + d.y * d.y * 3.0 );
    if ( edge > 0.0 && d.x > -0.05 ) { float top = 0.45 + 0.55 * d.x; if ( top * step( 0.02, edge ) > best ) { best = top * smoothstep( 0.0, 0.16, edge ); id = tHash( vec3( row, c, 3.0 ) ); } } }
  return vec2( best, id );
}`;
const PELT = `
  if ( kind > 5.5 ) { vec2 e = vec2( p.x - ${(NOSE - 13.35).toFixed(2)}, p.y - 3.0 ); float r = length( e ), a = atan( e.y, e.x );
    col = mix( vec3( 1.0, 0.82, 0.3 ), vec3( 0.95, 0.32, 0.05 ), smoothstep( 0.5, 1.6, r ) ) * ( 0.8 + 0.35 * tNoise( vec3( a * 5.0, r, 1.0 ) ) ); glow = col * mix( vec3( 1.0 ), vec3( 1.0, 0.72, 0.25 ), smoothstep( 1.0, 4.0, uLit ) ) * uLit; return; }
  if ( kind > 4.5 ) { float w = tFbm( p, 0.35, px ), vein = tNoise( vec3( p.x * 0.9 + p.y * 0.6, p.z * 2.0, 3.0 ) ); col *= 0.62 + 0.7 * w; col = mix( col, vec3( 0.33, 0.06, 0.1 ), 0.55 * smoothstep( 0.62, 0.8, vein ) ); h = vein * 0.16; rough = 0.45; return; }
  if ( kind > 3.5 ) { float g = tFbm( p, 1.2, px ); col *= 0.68 + 0.6 * g; h = g * 0.08; return; }
  if ( kind > 2.5 ) return;
  if ( kind > 1.5 ) { col *= 0.84 + 0.16 * tNoise( p * 2.0 ); return; }
  if ( kind > 0.5 ) { float w = tFbm( p, 0.6, px ); col *= 0.75 + 0.5 * w; h = w * 0.3; return; }
  float big = tFbm( p, 0.045, px ), mid = tFbm( p + 5.0, 0.4, px ), a = atan( p.z, p.y ), head = smoothstep( ${(NOSE - 38).toFixed(1)}, ${(NOSE - 26).toFixed(1)}, p.x );
  float r = max( length( p.yz ), 1.0 ), n_ = floor( mix( 30.0, 22.0, step( 7.0, 0.0 ) ) );
  vec2 q = vec2( - p.x, a / 6.28318 * n_ * 1.6 ), s = scales( q, 1.6 );
  if ( head > 0.0 ) { vec2 t = scales( vec2( - p.x, a * 5.2 ), 1.05 ); s = mix( s, t, step( 0.5, head ) ); }
  float seen = 1.0 - smoothstep( 0.35, 1.1, px ), under = 1.0 - smoothstep( -0.62, -0.42, n.y - 0.1 * ( mid - 0.5 ) );
  // bands down the back, as an engraver hatches them, over a wash of green and blue
  float band = smoothstep( 0.35, 0.65, 0.5 + 0.5 * sin( p.x * 0.42 + ( big - 0.5 ) * 5.0 ) );
  vec3 back = mix( col, vec3( 0.03, 0.17, 0.26 ), 0.75 * band * smoothstep( -0.3, 0.5, n.y ) ) * ( 0.7 + 0.6 * big );
  back = mix( back, vec3( 0.45, 0.6, 0.3 ), 0.35 * smoothstep( 0.1, -0.5, n.y ) );
  back *= mix( 1.0, 0.55 + 0.6 * s.x + 0.22 * ( s.y - 0.5 ), seen );
  // the belly: broad plates, one behind another
  float plate = fract( - p.x / 2.6 ), rim = smoothstep( 0.0, 0.18, plate ) * ( 1.0 - 0.25 * plate );
  vec3 pale = vec3( 0.8, 0.62, 0.3 ) * ( 0.7 + 0.45 * mid ) * ( 0.62 + 0.38 * rim );
  col = mix( back, pale, under );
  float weed = smoothstep( 0.6, 0.72, tFbm( p + 40.0, 0.16, px ) ) * smoothstep( 0.0, 0.7, n.y ); col = mix( col, vec3( 0.16, 0.2, 0.06 ) * ( 0.6 + mid ), weed * 0.6 );
  h = mix( s.x * 0.34 * seen, rim * 0.4, under ) + 0.1 * mid + 0.03 * tFbm( p, 4.0, px );
  float ring = sin( s.x * 60.0 ) * ( 1.0 - smoothstep( 0.02, 0.06, px ) ); col *= 1.0 + 0.05 * ring; h += ring * 0.006;
  rough = mix( 0.42, 0.75, weed );`;

const WAVE = 96, HIGH = 14.2, ROPE = 0.72; // metres of body to a coil, half its height, how much of the body's run goes forward

/** The coils along its way, no two alike: some higher, some longer, each fixed where it stands in the sea. */
const swell = (k: number) => (1 + 0.2 * Math.sin(k * 2.33 + 1)) * Math.sin(k * Math.PI * 2 + 0.55 * Math.sin(k * 1.71)) - 0.08;

export function leviathan(): Titan {
  const lit = { value: 1 }, group = new THREE.Group(), skin = titanSkin({ pelt: PELT, helpers: HELPERS, length: LENGTH, sea: true, uniforms: { uLit: lit } });
  const mesh = new THREE.Mesh(body(), skin.material), foam = wake(420, 260), spray = clouds(170, 301), birds = gulls(30, [-20, 42, 0], [70, 20, 60], 302), mouth = new THREE.Object3D();
  mesh.name = "leviathan"; mesh.frustumCulled = false; mouth.name = "mouth";
  // its eyes seen through the water: the sea is drawn over the body, so while they are under their light is drawn over the sea
  const lamps = new THREE.BufferGeometry(), lamp = { uOn: { value: 0 }, uTime: skin.uniforms.uTime! };
  lamps.setAttribute("position", new THREE.Float32BufferAttribute([-1, 1].flatMap(() => [-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
  lamps.setAttribute("aSide", new THREE.Float32BufferAttribute([-1, 1].flatMap((side) => [side, side, side, side]), 1)); lamps.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7]);
  const pool = new THREE.Mesh(lamps, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, uniforms: lamp,
    vertexShader: "attribute float aSide; varying vec2 q; varying float vSide; void main() { q = position.xy; vSide = aSide; vec4 at = modelViewMatrix * vec4( 0.6, 0.0, aSide * 5.6, 1.0 ); at.xy += q * 13.0; gl_Position = projectionMatrix * at; }",
    fragmentShader: "varying vec2 q; varying float vSide; uniform float uOn, uTime; void main() { vec2 w = q + vec2( sin( q.y * 9.0 + uTime * 1.7 ), sin( q.x * 7.0 - uTime * 1.3 + vSide ) ) * 0.035; float r = dot( w, w ); gl_FragColor = vec4( ( vec3( 1.0, 0.86, 0.4 ) * exp( - r * 55.0 ) * 1.5 + vec3( 1.0, 0.55, 0.12 ) * ( exp( - r * 9.0 ) - 0.0001 ) * 0.38 * ( 1.0 - smoothstep( 0.6, 1.0, r ) ) ) * uOn, 1.0 ); }" }));
  pool.name = "eyes under water"; pool.renderOrder = 4; pool.frustumCulled = false;
  group.add(mesh, foam.mesh, spray.mesh, birds.mesh, pool, mouth); group.name = "titan leviathan";
  const spine = new Spine(skin, NOSE, LENGTH), u = skin.uniforms;
  (u.uHinge!.value as THREE.Vector2).set(NOSE - 22.5, -1.4);
  let time = 0, run = 0, yaw = 0, base = -16, coil = 0.2, rear = 0, rearing = 0, look = 0, gape = 0, splash = 0, sway = 0, lunge = 0, headWas = -9, dry = 99;
  // where it was heading, every 4 m of the way it has come: the body follows the head's own path
  const past: number[] = new Array(90).fill(0); let since = 0;
  const heading = (back: number) => { const k = (back + since) / 4, i = Math.min(Math.floor(k), past.length - 2), f = Math.min(k - i, 1); return back <= 0 ? yaw : back < since ? lerp(yaw, past[0]!, back / Math.max(since, 0.01)) : lerp(past[Math.max(0, i - 1)]!, past[i]!, f); };
  const hits: Hit[] = [], P = new THREE.Vector3();
  return {
    group, length: LENGTH, mouth: NOSE - 10,
    update(dt, s) {
      dt = Math.min(dt, 0.1); time += dt;
      const v = Math.max(s.speed, 0), go = Math.max(v, 1.5), p = s.phase;
      run += dt * (go / ROPE); yaw += s.turn * dt; since += go * dt;
      while (since >= 4) { since -= 4; past.unshift(yaw); past.pop(); }
      base = ease(base, p === "omen" ? -15 : p === "leave" ? -46 : -4.2, dt, p === "leave" ? 7 : 3.2);
      coil = ease(coil, p === "omen" ? 0.3 : 1, dt, 3.5);
      // the neck is a spring: it rears past where it means to stop, and settles
      const aim = p === "omen" ? 0.12 : p === "rise" ? 1.25 : p === "leave" ? -0.55 : 1.02;
      rearing += ((aim - rear) * 0.55 - rearing * 0.62) * dt; rear += rearing * dt;
      gape = ease(gape, clamp(s.jaw, 0, 1), dt, 0.16); lunge = ease(lunge, gape, dt, 0.35);
      look = ease(look, p === "leave" ? -0.7 : p === "omen" ? 0 : -0.2 - 0.1 * lunge, dt, 0.8);
      sway = ease(sway, clamp(s.turn * 2.2, -0.6, 0.6), dt, 1.2);
      u.uTime!.value = time; u.uJaw!.value = gape * 0.62; u.uFlap!.value = Math.sin(time * 0.9) * 2.6 * coil; u.uPump!.value = time;
      const { line } = s, own = (d: number) => line ? clamp(s.own?.(d) ?? 1, 0, 1) : 0;
      const coils = (d: number) => base + HIGH * coil * ramp(72, 118, d) * lerp(1, 0.55, ramp(200, 295, d)) * swell((d - run) / WAVE);
      const wave = (d: number) => line ? lerp(coils(d), line(d), own(d)) : coils(d);
      // back from the origin: the height is the coil's, and what is left of each joint's length goes along the path
      let x = 0, z = 0, y = wave(NOSE);
      spine.at[ROOT]!.set(0, y, 0, 0);
      for (let i = ROOT + 1; i < JOINTS; i++) {
        const d = i * RUN, next = wave(d), flat = Math.sqrt(Math.max(RUN * RUN - (next - y) ** 2, 4)), h = heading((d - NOSE) * ROPE) - yaw + 0.13 * Math.sin((d - run) / 31) * ramp(72, 120, d);
        // the tail stands up in a hook, and leans as it does
        const up = (s.tail ?? 0) * (1.45 * ramp(LENGTH - 135, LENGTH - 85, d) + 1.05 * ramp(LENGTH - 70, LENGTH, d));
        if (up > 0) { const a = Math.cos(up) * RUN; x -= Math.cos(h) * a; z -= Math.sin(h) * a; y = lerp(next, y + Math.sin(up) * RUN, Math.min(up * 3, 1)); }
        else { x -= Math.cos(h) * flat; z -= Math.sin(h) * flat; y = next; }
        spine.at[i]!.set(x, y, z, 0);
      }
      // forward: the neck climbs, then the head levels off, looking a little down and into the turn
      x = z = 0; y = wave(NOSE); let climb = 0;
      const slow = (Math.sin(time * 0.5) * 0.12 + Math.sin(time * 0.23) * 0.07) * ramp(0.35, 0.9, coil), side = Math.sin(time * 0.31) * 0.3;
      for (let i = ROOT - 1; i >= 0; i--) {
        const d = (i + 0.5) * RUN, neck = ramp(72, 58, d) * (1 - ramp(38, 25, d)), pitch = neck * (rear * (1 - 0.24 * lunge) + slow) + ramp(36, 24, d) * (look + slow * 0.6), h = (sway + side + (s.face ?? 0)) * ramp(70, 10, d), nod = line ? lerp(pitch, Math.asin(clamp((line(d - RUN / 2) - line(d + RUN / 2)) / RUN, -0.95, 0.95)), own(d)) : pitch;
        climb = Math.cos(nod) * RUN; x += climb * Math.cos(h); z += climb * Math.sin(h); y += Math.sin(nod) * RUN;
        spine.at[i]!.set(x, y, z, -h * 0.35 * ramp(60, 20, d));
      }
      spine.point(NOSE - 13.6, P); const eyes = P.y + 3;
      lit.value = lerp(0.55, 6, ramp(1, -4, eyes)) * (0.94 + 0.06 * Math.sin(time * 1.7));
      pool.position.x = P.x; pool.position.z = P.z; const f = spine.at[1]!, b = spine.at[4]!; pool.rotation.y = -Math.atan2(f.z - b.z, f.x - b.x);
      pool.position.y = eyes; lamp.uOn.value = ramp(0.5, -2, eyes) * ramp(-34, -9, eyes); pool.visible = eyes < 0.5;
      // every place the body goes in or comes out
      hits.length = 0;
      for (let i = 1; i < JOINTS && hits.length < 10; i++) {
        const a = spine.at[i - 1]!, c = spine.at[i]!, r = i * RUN < 30 ? 5 : curve(BODY, i * RUN)[2]!;
        if ((a.y > 0) !== (c.y > 0)) { const k = a.y / (a.y - c.y); hits.push({ x: lerp(a.x, c.x, k), z: lerp(a.z, c.z, k), r: r * 1.15, push: clamp(0.55 + v / 30, 0, 1) }); }
        else if (Math.max(a.y, c.y) < 0 && Math.max(a.y, c.y) + r > 0.5) hits.push({ x: c.x, z: c.z, r: r * 0.8, push: 0.4 });
      }
      foam.update(dt, go, hits);
      const r = spray.rnd;
      for (splash += dt * Math.min(hits.length * 2.4, 14) * (p === "rise" ? 2 : 1); splash > 1; splash--) {
        const h = hits[Math.floor(r() * hits.length)]; if (!h || h.push < 0.5) continue;
        const a = r() * 6.28, big = p === "rise" ? 1.6 : 1;
        spray.throwUp([h.x + Math.cos(a) * h.r, 0.5, h.z + Math.sin(a) * h.r], [Math.cos(a) * 3 + v * 0.2, (4 + r() * 6) * big, Math.sin(a) * 4], { life: 2.4 + r() * 1.4, from: 1.2, to: (5 + r() * 4) * big, fall: 7, drag: 0.4, alpha: 0.85, wet: r() < 0.7 });
      }
      // the head breaks the surface: a dome of water bursts, and it pours off the jaw for seconds after
      spine.point(NOSE - 12, P);
      if (P.y > -2 && headWas <= -2 && dt > 0) for (let k = 0; k < 56; k++) { const a = r() * 6.28, s = 4 + r() * 12; spray.throwUp([P.x + Math.cos(a) * 8 * r(), 0, P.z + Math.sin(a) * 8 * r()], [v * 0.3 + Math.cos(a) * s, 9 + r() * 15, Math.sin(a) * s], { life: 3.2 + r() * 2, from: 2, to: 9 + r() * 7, fall: 9, drag: 0.2, alpha: 1, wet: k % 4 !== 0 }); }
      if (P.y > 1) dry += dt; else dry = 0;
      headWas = P.y;
      if (dry > 0 && dry < 7 && r() < dt * 40 * (1 - dry / 7)) { spine.point(NOSE - 2 - r() * 30, P); spray.throwUp([P.x, P.y - 4, P.z + (r() - 0.5) * 9], [v * 0.8, -1, 0], { life: 2.4, from: 0.7, to: 3, fall: 9.8, alpha: 0.95, wet: true }); }
      // each arch drips like a gutter
      const j = ROOT + 4 + Math.floor(r() * 26), c = spine.at[j]!, w = curve(BODY, j * RUN)[1]!;
      if (c.y - w > 1 && r() < dt * 24) spray.throwUp([c.x, c.y - w * 0.9, c.z + (r() - 0.5) * w], [0, -1, 0], { life: 1.5, from: 0.5, to: 1.9, fall: 9.8, alpha: 0.9, wet: true });
      spray.update(dt, go, s.turn); birds.update(dt); birds.mesh.visible = p !== "leave";
      spine.point(NOSE - 8, mouth.position); mouth.position.y -= 1.7;
    },
    dispose() { disposeAll(group); },
  };
}

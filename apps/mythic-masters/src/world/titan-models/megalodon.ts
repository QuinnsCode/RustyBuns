// The Megalodon: 60 m of great white, built heavy. It swims the way a shark that size would: a wave that starts almost
// still at the snout and grows to the tail, one beat every few seconds. On a bite the snout lifts, the lower jaw drops,
// and the upper jaw comes out of the head on its own, as a real shark's does.
import * as THREE from "three";
import { clamp, lerp, mulberry32 } from "@rustybuns/util";
import { carry, clouds, gulls, wake, type Hit } from "./extras.ts";
import { Clay, curve, JOINTS, ramp, titanSkin, type Paint, type Rig, type V3 } from "./skin.ts";
import { disposeAll, ease, Spine, type Titan } from "./titan.ts";

const LENGTH = 60, NOSE = 27;
// metres behind the nose: the back's height, the belly's depth, half its width
const BODY = [[0, 0.02, 0.02, 0.02], [0.12, 0.42, 0.36, 0.45], [0.6, 1.0, 0.75, 1.1], [2, 1.9, 1.3, 2.1], [5, 3.2, 2.5, 3.6], [9, 4.9, 4.4, 5.3], [14, 6.4, 6.1, 6.8], [20, 7.5, 7.4, 7.7], [26, 7.6, 7.9, 7.6], [33, 6.5, 6.9, 6.1], [40, 4.6, 4.7, 4.2], [46, 2.7, 2.7, 2.7], [50.5, 1.5, 1.5, 2.9], [54, 1.2, 1.2, 2.1], [57, 0.5, 0.5, 0.3]] as const;
const MOUTH = [3.4, 11.5] as const, CORNER = 1.32; // where the mouth starts and ends, and how far round it climbs (from the belly line)
const lip = (d: number) => CORNER * Math.sqrt(clamp((d - MOUTH[0]) / (MOUTH[1] - MOUTH[0]), 0, 1));
/** The skin `d` m behind the nose, `a` round from the belly (0) up the side (+z) to the back (PI). */
function hull(d: number, a: number): V3 {
  const [top, low, wide] = curve(BODY, d) as [number, number, number], c = Math.cos(a), s = Math.sin(a);
  return [NOSE - d, c > 0 ? -low * c : -top * Math.sign(c) * Math.abs(c) ** 0.92, wide * Math.sign(s) * Math.abs(s) ** 0.9];
}
const HIDE: Paint = { color: 0x4a5459, rough: 0.55, kind: 0 }, GUM: Paint = { color: 0x6b3538, rough: 0.22, kind: 1 }, TOOTH: Paint = { color: 0xf4eedd, rough: 0.25, kind: 2 };
const THROAT = (deep: number): Paint => ({ color: new THREE.Color(0x481d23).lerp(new THREE.Color(0x14060a), deep).getHex(), rough: 0.4, kind: 1 });

/** A fin: its front and back edges as curves from root to tip, a thick front and a thin back. */
function fin(clay: Clay, front: readonly V3[], back: readonly V3[], thick: number, axis: V3, flap = 0, nu = 14) {
  const along = (p: readonly V3[], u: number): V3 => { const c = curve(p.map((q, i) => [i / (p.length - 1), ...q]), u); return [c[0]!, c[1]!, c[2]!]; };
  for (const side of [1, -1]) clay.grid(nu, 7, (u, v) => {
    const a = along(front, u), b = along(back, u), rag = v > 0.99 ? 0.12 * Math.sin(u * 37) + 0.1 * Math.sin(u * 91) : 0;
    const w = v ** 1.4 + rag * (1 - u) * 0.12, t = side * thick * (1 - u * 0.82) * 2.6 * Math.sqrt(v) * (1 - v) * (1 - v * 0.35);
    return [a[0] + (b[0] - a[0]) * w + axis[0] * t, a[1] + (b[1] - a[1]) * w + axis[1] * t, a[2] + (b[2] - a[2]) * w + axis[2] * t];
  }, HIDE, (u) => [0, 0, 0, flap * u], side > 0);
}

function body(): THREE.BufferGeometry {
  const clay = new Clay(), JAW: Rig = [1, 0, 0, 0], UP: Rig = [0, 1, 0, 0];
  // rings close together over the snout and the mouth, wider down the body
  const at = (u: number) => (u < 0.4 ? 13 * (u / 0.4) ** 1.25 : 13 + 44 * ((u - 0.4) / 0.6));
  clay.grid(92, 30, (u, v) => { const d = at(u), p = lip(d); return hull(d, p + v * (Math.PI * 2 - 2 * p)); }, HIDE, STILL_RIG, true);
  // the lower jaw and the throat behind it: the jaw's pull fades out down the throat
  const loose = (d: number): Rig => [1 - ramp(MOUTH[1] - 1.5, MOUTH[1] + 9, d), 0, 0, 0];
  clay.grid(62, 12, (u, v) => { const d = MOUTH[0] + (57 - MOUTH[0]) * u ** 1.7, p = lip(d); return hull(d, -p + v * 2 * p); }, HIDE, (u) => loose(MOUTH[0] + (57 - MOUTH[0]) * u ** 1.7), true);
  // inside: the palate, the floor and the dark at the back
  const inside = (roof: boolean, v: number, d: number): V3 => {
    const e = hull(d, lip(d)), k = 1 - (v * 2 - 1) ** 2, low = curve(BODY, d)[1]!, deep = ramp(MOUTH[0], MOUTH[1], d);
    return [e[0], roof ? e[1] + k * (0.5 + 2.2 * deep) : e[1] - k * Math.max(0, low + e[1]) * 0.62, e[2] * (v * 2 - 1)];
  };
  const M = (u: number) => lerp(MOUTH[0], MOUTH[1], u);
  clay.grid(12, 10, (u, v) => inside(true, v, M(u)), (u) => THROAT(ramp(0.05, 0.6, u)), STILL_RIG, true);
  clay.grid(12, 10, (u, v) => inside(false, v, M(u)), (u) => THROAT(ramp(0.05, 0.6, u)), JAW);
  clay.grid(1, 10, (u, v) => { const a = inside(true, v, MOUTH[1]), b = inside(false, v, MOUTH[1]); return [a[0], lerp(b[1], a[1], u), a[2]]; }, THROAT(1), STILL_RIG);
  // the tongue
  clay.ball([NOSE - 8.6, -3.1, 0], [2.6, 0.5, 1.5], THROAT(0.15), 6, 10, JAW);
  // the upper jaw: a gum that sits up in the head and is pushed out and down, and the teeth on it
  const rnd = mulberry32(60), upperAt = (u: number, side: number): V3 => hull(M(0.92 * u * u), side * lip(M(0.92 * u * u)));
  for (const side of [1, -1]) {
    clay.grid(14, 4, (u, v) => { const p = upperAt(u, side), q = v * Math.PI; return [p[0] - 0.55 * Math.sin(q) - 0.1, p[1] + 3.25 - 1.35 * v, p[2] * (0.93 - 0.05 * v) - side * 0.25 * Math.sin(q)]; }, GUM, (_u, v) => (v === 0 ? STILL_RIG : UP), side < 0); // its root stays in the head, so it stretches out and never comes loose
    clay.grid(14, 2, (u, v) => { const p = upperAt(u, side); return [p[0] - 0.1 - 1.0 * v, p[1] + 1.9 + 0.5 * v, p[2] * 0.88 - side * 0.5 * v]; }, GUM, (_u, v) => (v === 1 ? STILL_RIG : UP), side < 0);
    // the cheek: skin between the lips at the corner, slack when shut and stretched when it gapes
    for (const flip of [true, false]) clay.grid(8, 4, (u, _v) => { const d = M(0.5 + 0.5 * u), p = hull(d, side * lip(d)); return [p[0], p[1], p[2] * (flip ? 0.985 : 0.97)]; }, (u) => THROAT(0.25 + 0.5 * u), (u, v) => [v * (1 - 0.12 * Math.sin(v * Math.PI) * (1 - u)), 0, 0, 0], flip);
    for (let row = 0; row < 3; row++) for (let i = 0; i < 13; i++) {
      if (rnd() < 0.07) continue;
      const u = (i + 0.5 + row * 0.35 + (rnd() - 0.5) * 0.3) / 13.6, p = upperAt(u, side), size = (1.75 - 1.05 * u) * (0.6 + rnd() * 0.7) * (1 - row * 0.2);
      // no wider than the room it has: packed at the tip of the snout they ran together into one white slab
      const next = upperAt(Math.min(1, u + 1 / 13.6), side), room = 0.46 * Math.hypot(next[0] - p[0], next[1] - p[1], next[2] - p[2]);
      const at: V3 = [p[0] - 0.2 - row * 0.55, p[1] + 2.12 + row * 0.15, p[2] * (0.9 - row * 0.08)], out = Math.atan2(p[2], p[0] - (NOSE - 11));
      tooth(clay, at, Math.min(size, 3.4 * room + 0.5), Math.min(0.62 * size, room), out, -1, 0.12 + row * 0.5, UP);
      const q = hull(M(0.03 + 0.85 * u * u), side * lip(M(0.03 + 0.85 * u * u))), s2 = (1.35 - 0.75 * u) * (0.6 + rnd() * 0.7) * (1 - row * 0.2);
      tooth(clay, [q[0] - 0.45 - row * 0.5, q[1] - 0.25, q[2] * (0.86 - row * 0.09)], s2, Math.min(0.4 * s2, 0.9 * room), out, 1, 0.15 + row * 0.35, JAW);
    }
    clay.grid(14, 2, (u, v) => { const p = upperAt(u, side); return [p[0] - 0.25 - 1.0 * v, p[1] - 0.12 - 0.35 * v, p[2] * 0.9 - side * 0.5 * v]; }, GUM, JAW, side > 0);
    // the eye: big, dark, with a ring of pale skin, and a catchlight
    const e = hull(8.2, side * 1.98), n: V3 = [0.35, 0.18, side];
    clay.ball([e[0], e[1], e[2] - side * 0.32], [0.8, 0.74, 0.5], { color: 0x1c2225, rough: 0.5, kind: 3 }, 7, 14);
    clay.ball([e[0] + 0.06, e[1], e[2] - side * 0.1], [0.66, 0.62, 0.48], (d) => (d[0] * n[0] + d[1] * n[1] + d[2] * n[2] > 0.985 ? { color: 0x05070a, rough: 0.05, kind: 3 } : { color: 0x07090b, rough: 0.05, kind: 3 }), 8, 16);
    clay.ball([e[0] + 0.26, e[1] + 0.24, e[2] + side * 0.3], [0.09, 0.09, 0.06], { color: 0xffffff, rough: 0.1, glow: 0.6, kind: 3 }, 4, 8);
    // nostrils, and five gill flaps that lift off the neck as they pump, dark behind
    clay.ball(((p) => [p[0], p[1], p[2] * 0.97] as V3)(hull(2.3, side * 1.45)), [0.42, 0.13, 0.12], { color: 0x101a22, rough: 0.6, kind: 3 }, 4, 8);
    for (let g = 0; g < 5; g++) {
      const d0 = 13.4 + g * 1.25, span = [0.92 - g * 0.02, 2.12 - g * 0.05] as const;
      const on = (d: number, v: number, lift: number): V3 => { const a = lerp(span[0], span[1], v), p = hull(d + Math.sin(v * Math.PI) * 0.45, side * a), o = Math.hypot(p[1], p[2]) || 1; return [p[0], p[1] * (1 + lift / o), p[2] * (1 + lift / o)]; };
      clay.grid(10, 2, (u, v) => on(d0 + 0.15 + v * 0.42, u, 0.05), { color: 0x2a1218, rough: 0.5, kind: 1 }, STILL_RIG, side < 0);
      clay.grid(10, 4, (u, v) => on(d0 - 0.85 + v * 1.25, u, 0.02 + 0.2 * v), HIDE, (u, v) => [0, 0, 0.62 * v * Math.sin(u * Math.PI), 0], side < 0);
    }
    fin(clay, [[NOSE - 18.5, -4.4, side * 5.0], [NOSE - 21.5, -6.6, side * 10.5], [NOSE - 27.5, -9.4, side * 16.5]], [[NOSE - 25, -4.6, side * 4.6], [NOSE - 25.4, -6.5, side * 9.6], [NOSE - 28.4, -9.5, side * 16.6]], 1.05, [0, 0.93, side * 0.36], 1);
    fin(clay, [[NOSE - 39, -3.4, side * 1.6], [NOSE - 41, -5.6, side * 3.4]], [[NOSE - 42.4, -3.1, side * 1.4], [NOSE - 43, -5.7, side * 3.4]], 0.3, [0, 0.5, side * 0.85], 0, 6);
  }
  // dorsal, second dorsal, anal, and the tail: two long lobes, the upper a little longer
  fin(clay, [[NOSE - 20.5, 6.1, 0], [NOSE - 24.6, 11.2, 0], [NOSE - 29.6, 15.6, 0]], [[NOSE - 29.8, 6.0, 0], [NOSE - 29.3, 9.4, 0], [NOSE - 30.6, 15.5, 0]], 0.6, [0, 0, 1]);
  fin(clay, [[NOSE - 45, 2.6, 0], [NOSE - 46.8, 4.1, 0]], [[NOSE - 46.8, 2.0, 0], [NOSE - 48, 4.1, 0]], 0.2, [0, 0, 1], 0, 5);
  fin(clay, [[NOSE - 46, -2.4, 0], [NOSE - 47.8, -3.9, 0]], [[NOSE - 47.8, -1.8, 0], [NOSE - 49, -3.9, 0]], 0.2, [0, 0, 1], 0, 5);
  fin(clay, [[NOSE - 53, 0.7, 0], [NOSE - 56.3, 5.6, 0], [NOSE - 61.4, 11.2, 0]], [[NOSE - 57.2, 0, 0], [NOSE - 58.4, 4.4, 0], [NOSE - 62, 11.1, 0]], 0.45, [0, 0, 1]);
  fin(clay, [[NOSE - 53, -0.7, 0], [NOSE - 56, -5, 0], [NOSE - 60, -9.4, 0]], [[NOSE - 57.2, 0, 0], [NOSE - 57.9, -4, 0], [NOSE - 60.5, -9.3, 0]], 0.42, [0, 0, 1]);
  trophies(clay, rnd);
  return clay.bake();
}
const STILL_RIG: Rig = [0, 0, 0, 0];

/** One tooth: a flat triangle, a little hooked back. `out` is which way its face looks, `up` 1 or -1. */
function tooth(clay: Clay, at: V3, len: number, half: number, out: number, up: number, back: number, rig: Rig) {
  const c = Math.cos(out), s = Math.sin(out), b = clay.count, T: Paint = TOOTH;
  const put = (w: number, h: number, d: number) => clay.vertex([at[0] - s * w + c * d, at[1] + up * h, at[2] + c * w + s * d], T, rig);
  put(-half, 0, 0); put(half, 0, 0); put(0, 0.12 * len, 0.3 * half); put(0, 0.1 * len, -0.3 * half); put(-half * 0.42, len * 0.55, -back * 0.3); put(half * 0.42, len * 0.55, -back * 0.3); put(0, len, -back * len * 0.6);
  const f = up > 0 ? [[0, 1, 2], [0, 2, 4], [1, 5, 2], [2, 5, 4], [4, 5, 6], [0, 4, 3], [3, 5, 1], [4, 6, 5], [3, 4, 5]] : [[1, 0, 2], [0, 4, 2], [1, 2, 5], [2, 4, 5], [4, 6, 5], [0, 3, 4], [3, 1, 5], [4, 5, 6], [3, 5, 4]];
  for (const t of f) clay.tri(b + t[0]!, b + t[1]!, b + t[2]!);
}

/** What it has kept from the boats that met it: harpoons with their rope, a dory jammed behind the dorsal, barnacles, remoras. */
function trophies(clay: Clay, rnd: () => number) {
  const IRON: Paint = { color: 0x6a4a38, rough: 0.7, kind: 4 }, WOOD: Paint = { color: 0x9a6a42, rough: 0.8, kind: 4 }, ROPE: Paint = { color: 0xcdb88a, rough: 0.9, kind: 4 };
  for (const [d, a, lean] of [[16.5, 2.55, 0.5], [18.2, 2.75, -0.2], [31, -2.5, 0.4], [35, 2.6, 0.7]] as const) {
    const p = hull(d, a), n = new THREE.Vector3(-lean, Math.max(0.3, -Math.cos(a)), Math.sin(a) * 0.9).normalize(), dir: V3 = [n.x, n.y, n.z];
    clay.spike([p[0] - n.x * 0.4, p[1] - n.y * 0.4, p[2] - n.z * 0.4], dir, 2.9, 0.09, IRON, { sides: 5, tip: 0.07 });
    const end: V3 = [p[0] + n.x * 2.2, p[1] + n.y * 2.2, p[2] + n.z * 2.2];
    for (let i = 0; i < 7; i++) { // a rope trailing back along the skin
      const q = (t: number): V3 => { const h = hull(d + t * 9, a + Math.sin(t * 5) * 0.1); return t === 0 ? end : [h[0], h[1] * 1.03 + (1 - t) ** 3 * 1.4, h[2] * 1.03]; }, x = q(i / 7), y = q((i + 1) / 7);
      clay.spike(x, [y[0] - x[0], y[1] - x[1], y[2] - x[2]], Math.hypot(y[0] - x[0], y[1] - x[1], y[2] - x[2]), 0.07, ROPE, { sides: 4, tip: 0.07 });
    }
  }
  // half a rowing boat, 5 m long, stove in against the back of the dorsal
  const seat = hull(31, Math.PI - 0.28);
  for (const inner of [false, true]) clay.grid(10, 10, (u, v) => {
    const x = (u - 0.5) * 4.6, w = 0.85 * (1 - Math.abs(u - 0.35) ** 2.2 * 2.1), a = (v - 0.5) * Math.PI, k = inner ? 0.9 : 1, torn = u > 0.95 ? Math.sin(v * 29) * 0.3 : 0;
    return [seat[0] + (x + torn) * 0.95, seat[1] + 0.6 + x * 0.22 - Math.cos(a) * 0.7 * k, seat[2] + Math.sin(a) * w * k + 0.2];
  }, WOOD, STILL_RIG, inner);
  for (let i = 0; i < 3; i++) clay.spike([seat[0] - 1.4 + i * 1.1, seat[1] + 0.35 + i * 0.22, seat[2] - 0.6], [0, 0, 1], 1.6, 0.1, WOOD, { sides: 4, tip: 0.1 });
  for (let i = 0; i < 90; i++) { // barnacles in patches on the chin, the shoulders and round the fins
    const [d, a] = ([[15 + rnd() * 4, 2.7 + rnd() * 0.3], [21 + rnd() * 3, -2.8 - rnd() * 0.25], [5 + rnd() * 2, 2.6 + rnd() * 0.4], [36 + rnd() * 5, 2.2 + rnd() * 0.5]] as const)[i % 4]!, p = hull(d, a), o = Math.hypot(p[1], p[2]) || 1, r = 0.14 + rnd() * 0.2;
    clay.spike([p[0], p[1] * 0.99, p[2] * 0.99], [0, p[1] / o, p[2] / o], r * 1.2, r, { color: 0xc9c3ae, rough: 0.9, kind: 4 }, { sides: 5, tip: r * 0.45 });
  }
}

const HELPERS = `
float seg( vec2 p, vec2 a, vec2 b ) { vec2 d = b - a; float t = clamp( dot( p - a, d ) / dot( d, d ), 0.0, 1.0 ); return length( p - a - d * t ); }
// Old wounds in the side view (x forward, y up), z which side: long rakes, a propeller's row, a bite's ring of holes.
float scars( vec3 p, float px ) {
  float d = 9.0, wob = ( tNoise( p * 0.9 ) - 0.5 ) * 0.5, s = 0.0; vec2 q = p.xy + wob;
  if ( p.z > 0.0 ) {
    d = min( d, seg( q, vec2( 21.5, 3.2 ), vec2( 14.5, 0.6 ) ) ); d = min( d, seg( q, vec2( 20.2, 3.6 ), vec2( 13.6, 1.5 ) ) ); d = min( d, seg( q, vec2( 18.4, 3.7 ), vec2( 13.8, 2.5 ) ) );
    for ( int i = 0; i < 6; i++ ) { float k = float( i ); d = min( d, seg( q, vec2( -2.0 - k * 1.7, 4.4 - k * 0.1 ), vec2( -3.2 - k * 1.7, 1.6 + k * 0.12 ) ) ); }
  } else {
    d = min( d, seg( q, vec2( 9.0, 5.0 ), vec2( -1.5, -0.4 ) ) ); d = min( d, seg( q, vec2( 3.0, 5.2 ), vec2( 6.4, 0.5 ) ) );
    vec2 c = q - vec2( -10.5, 1.2 ); float a = atan( c.y, c.x ); d = min( d, abs( length( c * vec2( 1.0, 1.25 ) ) - 2.9 ) + 0.3 * smoothstep( 0.1, 0.8, abs( fract( a * 2.6 ) - 0.5 ) * 2.0 ) );
  }
  return 1.0 - smoothstep( 0.02, 0.15 + px, d );
}`;
const PELT = `
  if ( kind > 2.5 ) { if ( kind > 3.5 ) { float g = tFbm( p, 1.5, px ); col *= 0.7 + 0.6 * g; h = g * 0.05; } return; }
  if ( kind > 1.5 ) { float t = tNoise( p * 1.3 ), g = tNoise( p * vec3( 9.0, 2.0, 9.0 ) ); col *= mix( vec3( 0.62, 0.53, 0.38 ), vec3( 0.95, 0.93, 0.86 ), smoothstep( 0.25, 0.7, t ) ) * ( 0.85 + 0.2 * g ); return; }
  if ( kind > 0.5 ) { float w = tFbm( p, 0.8, px ), fold = tNoise( p * vec3( 1.0, 5.0, 1.0 ) ); col *= ( 0.5 + 0.7 * w ) * ( 0.75 + 0.4 * fold ); h = w * 0.3 + fold * 0.08; return; }
  float big = tFbm( p, 0.12, px ), mid = tFbm( p + 7.0, 0.7, px ), line = p.y + ( big - 0.5 ) * 4.2 + ( mid - 0.5 ) * 1.1;
  // slate above, cream below, and a ragged edge between them that climbs at the mouth and the tail
  line += ( tFbm( p + 3.0, 0.45, px ) - 0.5 ) * 3.0; float edge = -1.7 + 1.3 * smoothstep( 16.0, 26.0, p.x ) + 1.6 * smoothstep( -12.0, -26.0, p.x );
  line = mix( line, n.y * 4.0 - 1.0, smoothstep( 6.4, 9.6, abs( p.z ) + ( mid - 0.5 ) * 2.0 ) );
  float belly = 1.0 - smoothstep( edge - 0.35, edge + 0.35, line );
  float fin = smoothstep( 7.4, 14.0, p.y ) + smoothstep( -27.0, -33.0, p.x );
  vec3 back = col * mix( 0.6, 1.2, big ) * ( 0.8 + 0.4 * mid ); back = mix( back, back * vec3( 1.12, 1.0, 0.84 ), smoothstep( 0.4, 0.65, tFbm( p + 50.0, 0.2, px ) ) ); back *= 1.0 - 0.3 * smoothstep( 1.0, 7.0, p.y ) - 0.2 * fin;
  // faint bars down the flank and a wash of weed on the back
  back *= 1.0 - 0.13 * smoothstep( 0.45, 0.75, tNoise( vec3( p.x * 0.28, p.y * 0.05, p.z * 0.05 ) ) );
  back = mix( back, vec3( 0.13, 0.15, 0.1 ), 0.26 * smoothstep( 0.56, 0.72, tFbm( p + 31.0, 0.3, px ) ) * smoothstep( 2.0, 6.0, p.y ) );
  vec3 pale = vec3( 0.7, 0.71, 0.68 ) * ( 0.86 + 0.2 * mid ) * ( 1.0 - 0.16 * smoothstep( 0.5, 0.7, big ) );
  col = mix( back, pale, belly );
  if ( p.z * sign( p.z ) > 13.5 ) col = mix( col, vec3( 0.07, 0.09, 0.11 ), smoothstep( 13.5, 16.0, abs( p.z ) + mid ) * 0.8 );
  float cut = abs( p.z ) > 0.6 ? scars( p, px ) : 0.0;
  col = mix( col, col * 1.5 + vec3( 0.05 ), cut * 0.42 ); h -= cut * 0.16;
  // the pores that smell the current, dotted over the snout
  if ( p.x > 19.0 ) { vec3 c = fract( p * 2.6 ) - 0.5; float dot_ = ( 1.0 - smoothstep( 0.1, 0.2, length( c ) ) ) * step( 0.45, tHash( floor( p * 2.6 ) ) ) * ( 1.0 - smoothstep( 0.06, 0.2, px ) ); col *= 1.0 - 0.55 * dot_; h -= dot_ * 0.04; }
  // creases round the neck, and a skin of tiny teeth that only shows up close
  h += 0.12 * mid + 0.02 * tFbm( p * vec3( 0.5, 1.6, 1.6 ), 5.0, px );
  float grain = tNoise( p * vec3( 9.0, 22.0, 22.0 ) ) * ( 1.0 - smoothstep( 0.02, 0.05, px ) ); h += grain * 0.012; col *= 0.95 + 0.1 * grain;
  rough = 0.22 + 0.2 * mid + 0.1 * belly;`;

const BREACH = 9; // seconds from the first swell to the last of the splash

export function megalodon(): Titan {
  const group = new THREE.Group(), skin = titanSkin({ pelt: PELT, helpers: HELPERS, length: LENGTH, sea: true });
  const mesh = new THREE.Mesh(body(), skin.material), foam = wake(260, 150), spray = clouds(460, 60), birds = gulls(22, [-6, 26, 0], [34, 11, 34], 61), mouth = new THREE.Object3D();
  mesh.name = "megalodon"; mesh.frustumCulled = false; mouth.name = "mouth";
  group.add(mesh, foam.mesh, spray.mesh, birds.mesh, mouth); group.name = "titan megalodon";
  const spine = new Spine(skin, NOSE, 57), u = skin.uniforms;
  mesh.userData.spine = spine.at; // nose to tail, for the test that watches it swim
  (u.uHinge!.value as THREE.Vector2).set(NOSE - 12, -1.1);
  let beat = 0, time = 0, depth = -13, rise = 99, was: string = "", bend = 0, roll = 0, gape = 0, push = 0, lift = 0, drive = 0.5, splash = 0, pour = 0, before = 99;
  /** How high its middle is `t` seconds into the breach: a swell, a leap as slow as its weight, and the fall back. */
  /** Out fast, a hang at the top, and down hard. */
  const leap = (k: number) => Math.sin((k + (0.42 * Math.sin(k * Math.PI * 2)) / (Math.PI * 2)) * Math.PI);
  const arc = (t: number) => (t < 1.6 ? lerp(-13, -9, ramp(0, 1.6, t)) : t < 7.2 ? -9 + 37 * leap((t - 1.6) / 5.6) : lerp(-9, -2.7, ramp(7.2, BREACH, t)));
  const white: { x: number; z: number; age: number }[] = [], hits: Hit[] = [], P = new THREE.Vector3();
  return {
    group, length: LENGTH, mouth: NOSE - 5,
    update(dt, s) {
      dt = Math.min(dt, 0.1); time += dt;
      if (s.phase !== was) { if (s.phase === "rise") { rise = 0; splash = 0; } was = s.phase; }
      rise += dt;
      const up = s.phase === "rise" && rise < BREACH, v = Math.max(s.speed, 0);
      depth = up ? arc(rise) : ease(depth, s.phase === "omen" ? -13.2 : s.phase === "leave" ? -34 : -2.7, dt, s.phase === "leave" ? 5 : 1.6);
      // one tail beat carries it about 0.65 of its length, so the beat follows the speed; it never quite stops
      const hz = Math.max(0.09, (up ? 20 : v) / (0.65 * LENGTH));
      beat += dt * hz * Math.PI * 2;
      drive = ease(drive, up ? 1.15 : clamp(0.45 + v / 26, 0.45, 1.1), dt, 1.2);
      bend = ease(bend, clamp(s.turn / Math.max(v, 6), -0.02, 0.02), dt, 0.9);
      roll = ease(roll, clamp(s.turn * 1.5, -0.6, 0.6) + (up ? 1.45 * ramp(2.2, 5.2, rise) * (1 - ramp(6.6, 9, rise)) : 0), dt, 0.8);
      // the bite: the snout lifts first, the lower jaw drops, and the upper jaw is thrown out last and pulled in last
      gape = ease(gape, clamp(s.jaw, 0, 1), dt, 0.09); lift = ease(lift, gape, dt, 0.12); push = ease(push, ramp(0.35, 0.95, gape), dt, 0.14);
      u.uTime!.value = time; u.uJaw!.value = gape * 0.62; (u.uUpper!.value as THREE.Vector2).set(push * 1.3, push * -3.1);
      u.uPump!.value += dt * (1.1 + v * 0.03); u.uFlap!.value = Math.sin(beat - 1.2) * 0.7 * drive - 0.4 + roll;
      for (let i = 0; i < JOINTS; i++) {
        const d = i * spine.run, f = d / 57, mid = d - NOSE;
        // the wave: hardly there at the snout (which counters the tail a little), a fifth of the length at the tail, which comes last
        const swing = LENGTH * (0.05 - 0.11 * f + 0.27 * f * f) * drive, z = swing * Math.sin(beat - f * 4.4) + bend * mid * mid * 0.5;
        // each part of it goes through the same air the head went through, so it comes out and over in a curve
        const y = up ? arc(clamp(rise - mid / 19, 0, BREACH)) : depth + Math.sin(beat * 0.5 - f * 2.6) * (0.35 + 1.1 * drive * ramp(0, 14, v)) - (s.phase === "leave" ? Math.max(0, -mid) * 0.12 : 0) + (s.phase === "hunt" || s.phase === "rise" ? 1.9 * ramp(26, 50, d) : 0);
        // closing on someone, the front of it rears up out of the water, so what comes at you is a mouth and not a back
        const nod = lift * (2.6 * ramp(13, 0, d) + (s.phase === "hunt" ? 8.5 * ramp(34, 4, d) : 0));
        spine.at[i]!.set(-mid - (up ? 0 : Math.abs(bend) * mid * mid * 0.1), y + nod, z, roll + (up ? 0.07 : 0.2) * drive * Math.sin(beat - f * 3.2 + 1.2));
      }
      // where it goes through the water: the back, the fin and the tail in turn
      hits.length = 0;
      for (const [x, top, r] of [[14, 4, 4.5], [4, 6.6, 5.2], [-3, 14, 2.4], [-13, 4.4, 3.2], [-21, 2.8, 2.2], [-31, 9.5, 1.5]] as const) {
        spine.point(x, P);
        const out = P.y + top, under = P.y - top * 0.9, through = ramp(-3, 1.5, out) * ramp(3, -1, under);
        if (through > 0.02) hits.push({ x: P.x, z: P.z, r, push: through * (up ? 1 : clamp(0.35 + v / 22, 0, 1)) });
      }
      // where it came out and where it went in, the sea stays white, spreading, for ten seconds
      for (const w of white) { w.age += dt; carry(w, v, s.turn, dt); if (w.age < 10) hits.push({ x: w.x, z: w.z, r: w === white[1] ? 7 + 17 * Math.sqrt(w.age) : 5 + 9 * Math.sqrt(w.age), push: 0.95 * (1 - w.age / 10) ** 0.7 }); }
      spine.point(NOSE - 8, P);
      foam.update(dt, v, hits, { x: P.x, z: P.z, r: 5.4, push: up || s.phase === "leave" || s.phase === "omen" ? 0 : ramp(3, 12, v) });
      // the sea heaps up over it before it breaks
      spine.point(NOSE - 10, P);
      foam.swell(P.x, P.z, 19, up ? 7.5 * ramp(0.1, 1.35, rise) * (1 - ramp(1.5, 2.6, rise)) : s.phase === "hunt" ? 1.5 * ramp(4, 14, v) : 0);
      const r = spray.rnd;
      if (up && ((rise > 1 && rise < 3.8) || (rise > 5.6 && rise < 7.6))) for (splash += dt * 80; splash > 1; splash--) {
        const h = hits[Math.floor(r() * hits.length)], a = r() * 6.28, k = 4 + r() * 12;
        if (h) spray.throwUp([h.x + Math.cos(a) * h.r, 0.5, h.z + Math.sin(a) * h.r * 1.5], [Math.cos(a) * k + v, 9 + r() * 14, Math.sin(a) * k], { life: 1.8 + r() * 1.6, from: 1, to: 2.4 + r() * 2.6, fall: 9.8, drag: 0.05, alpha: 1, wet: true });
      } else if (hits.length && v > 3) {
        // the bow wave: water shouldered up and aside where the back meets the sea
        if (s.phase === "hunt" && r() < dt * v * 0.9) { const side = r() < 0.5 ? 1 : -1; spine.point(NOSE - 9 - r() * 5, P); spray.throwUp([P.x, 0.2, P.z + side * 7.5], [v * 0.5, 2 + r() * 2.4, side * (5 + r() * 3)], { life: 1.7 + r() * 0.6, from: 0.8, to: 2.8 + r() * 1.2, fall: 7, drag: 0.4, alpha: 0.95, wet: true }); }
        for (splash += dt * v * 0.5; splash > 1; splash--) {
        const h = hits[Math.floor(r() * hits.length)]!, side = r() < 0.5 ? 1 : -1;
        spray.throwUp([h.x + h.r * (r() - 0.2), 0.4, h.z + side * h.r], [v * 0.4, 2 + r() * 3.5, side * (2 + r() * 3)], { life: 1.4 + r(), from: 0.6, to: 2.6 + r() * 2, fall: 8, drag: 0.4, alpha: 0.8, wet: true });
      } }
      // sixty metres of it comes out, and goes back in: a column, a ring thrown outward, and sheets that fall for seconds after
      const out = rise > 1.25 && before <= 1.25, back = rise > 5.7 && before <= 5.7;
      if (up && (out || back)) { spine.point(NOSE - 14, P); white[out ? 0 : 1] = { x: P.x, z: P.z, age: 0 }; for (let k = 0; k < (out ? 130 : 250); k++) {
        // most of it goes up in a crown leaning outward, some is thrown flat; one bit in nine is the mist that hangs after
        const a = r() * 6.28, high = r(), flat = k % 3 === 0, side = Math.sin(a) < 0 ? -1 : 1, big = out ? 1 : 1.45; spine.point(NOSE - 4 - r() * 22, P);
        const x = P.x + Math.cos(a) * 5, z = P.z + side * (4 + r() * 4);
        if (k % 9 === 0) spray.throwUp([x, 3 + r() * 8, z], [v * 0.4 + Math.cos(a) * 3, 5 + r() * 7, Math.sin(a) * 4], { life: 4 + r() * 3, from: 3, to: 9 + r() * 7, fall: 1.6, drag: 0.5, alpha: 0.32 });
        else if (flat) spray.throwUp([x, 0.6, z], [v * 0.6 + Math.cos(a) * (14 + r() * 12) * big, (3 + r() * 6) * big, Math.sin(a) * (14 + r() * 12) * big], { life: 1.7 + r() * 1.1, from: 1.2, to: 3 + r() * 2.5, fall: 9.8, drag: 0.12, alpha: 1, wet: true });
        else spray.throwUp([x, 0, z], [v * 0.7 + Math.cos(a) * (3 + 7 * high), (8 + 17 * (1 - high * 0.55) * (0.6 + r() * 0.5)) * big, side * (2 + 9 * high)], { life: (2.6 + r() * 1.6) * (out ? 1 : 1.25), from: 1.2, to: 2.8 + r() * 3 * big, fall: 9.8, drag: 0.04, alpha: 1, wet: true });
      } }
      before = rise;
      // water still pouring off it in the air
      if (up && rise > 1.6 && rise < 6.6) for (pour += dt * 95; pour > 1; pour--) {
        // off the belly in sheets, and in strings off the tips of its two great fins
        const fin = r() < 0.35, side = r() < 0.5 ? 1 : -1, d = fin ? 21 + r() * 4 : 8 + r() * 40; spine.point(NOSE - d, P);
        if (P.y > 1) spray.throwUp([P.x - (fin ? 4 : 0), P.y - (fin ? 6 + r() * 5 : 5.5), P.z + side * (fin ? 9 + r() * 6 : r() * 4)], [v * 0.75, -2 - r() * 3, side * r() * 1.5], { life: 1.7 + r() * 0.8, from: fin ? 0.6 : 1.3, to: fin ? 1.6 : 2.9, fall: 9.8, alpha: 1, wet: true });
      }
      spray.update(dt, v, s.turn); birds.update(dt);
      birds.mesh.visible = s.phase !== "leave";
      spine.point(NOSE - 6, mouth.position); mouth.position.y -= 3;
    },
    dispose() { disposeAll(group); },
  };
}

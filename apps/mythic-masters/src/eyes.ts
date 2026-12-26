// A sheet's eyes are plain balls in one glowing colour, so every beast stared out of two stickers. Here each
// ball (a connected piece of the `eye` part) gets a pupil: a flattened dark disc set into its front, where a
// beast facing +x looks (forward, and out to its own side), skinned to whatever bone carries that eye.
import * as THREE from "three";

export interface Ball { centre: THREE.Vector3; r: number; vertex: number }

/** The separate balls in a geometry, by the triangles that join its vertices. */
export function balls(g: THREE.BufferGeometry): Ball[] {
  const pos = g.getAttribute("position"), n = pos.count, up = Array.from({ length: n }, (_, i) => i);
  const find = (i: number): number => { while (up[i] !== i) i = up[i] = up[up[i]!]!; return i; };
  const idx = g.index;
  const tri = idx ? idx.count : n;
  for (let t = 0; t + 2 < tri; t += 3) {
    const a = idx ? idx.getX(t) : t, b = idx ? idx.getX(t + 1) : t + 1, c = idx ? idx.getX(t + 2) : t + 2;
    up[find(b)] = find(a); up[find(c)] = find(a);
  }
  // vertices split at a seam sit on the same spot: join those too
  const at = new Map<string, number>();
  for (let i = 0; i < n; i++) {
    const k = `${Math.round(pos.getX(i) * 1e4)},${Math.round(pos.getY(i) * 1e4)},${Math.round(pos.getZ(i) * 1e4)}`;
    const j = at.get(k);
    if (j === undefined) at.set(k, i); else up[find(i)] = find(j);
  }
  const groups = new Map<number, number[]>();
  for (let i = 0; i < n; i++) { const r = find(i); let l = groups.get(r); if (!l) groups.set(r, (l = [])); l.push(i); }
  const v = new THREE.Vector3();
  return groups.values().filter((l) => l.length >= 8).map((l) => {
    const centre = new THREE.Vector3();
    for (const i of l) centre.add(v.fromBufferAttribute(pos, i));
    centre.divideScalar(l.length);
    let r = 0, vertex = l[0]!;
    for (const i of l) { const d = v.fromBufferAttribute(pos, i).distanceTo(centre); if (d > r) { r = d; vertex = i; } }
    return { centre, r, vertex };
  }).toArray();
}

/** Where a ball looks: forward (+x), turned out to the side it sits on; one on the centreline looks straight ahead. */
export function gaze(b: Ball): THREE.Vector3 {
  const side = Math.abs(b.centre.z) < b.r * 0.5 ? 0 : Math.sign(b.centre.z);
  return new THREE.Vector3(1, 0, side * 0.27).normalize(); // about 15 degrees out (EYE_OUT in blender/beast.py)
}

/**
 * One dark pupil per ball, as a geometry with the skin attributes of the ball's own vertex, so it rides the same
 * bone. `skinIndex` and `skinWeight` are the eye part's (4 per vertex).
 */
export function pupils(g: THREE.BufferGeometry, skinIndex: ArrayLike<number>, skinWeight: ArrayLike<number>): THREE.BufferGeometry | null {
  const found = balls(g);
  if (!found.length) return null;
  const pieces: THREE.BufferGeometry[] = [];
  for (const b of found) {
    const d = gaze(b), disc = new THREE.SphereGeometry(1, 12, 8);
    disc.scale(0.2, 0.62, 0.24); // a slit: flat along the gaze, tall and narrow like a beast's
    disc.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), d));
    disc.scale(b.r, b.r, b.r);
    disc.translate(b.centre.x + d.x * b.r * 0.86, b.centre.y + d.y * b.r * 0.86, b.centre.z + d.z * b.r * 0.86);
    const n = disc.getAttribute("position").count, si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) for (let k = 0; k < 4; k++) { si[i * 4 + k] = skinIndex[b.vertex * 4 + k]!; sw[i * 4 + k] = skinWeight[b.vertex * 4 + k]!; }
    disc.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(si, 4));
    disc.setAttribute("skinWeight", new THREE.Float32BufferAttribute(sw, 4));
    pieces.push(disc.toNonIndexed());
  }
  return merge(pieces);
}

function merge(pieces: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const out = new THREE.BufferGeometry();
  for (const name of ["position", "normal", "skinIndex", "skinWeight"] as const) {
    const first = pieces[0]!.getAttribute(name);
    const total = pieces.reduce((s, p) => s + p.getAttribute(name).array.length, 0);
    const arr = first.array instanceof Uint16Array ? new Uint16Array(total) : new Float32Array(total);
    let o = 0;
    for (const p of pieces) { arr.set(p.getAttribute(name).array as ArrayLike<number>, o); o += p.getAttribute(name).array.length; }
    out.setAttribute(name, name === "skinIndex" ? new THREE.Uint16BufferAttribute(arr, first.itemSize) : new THREE.Float32BufferAttribute(arr, first.itemSize));
  }
  return out;
}

// ── Eyes with a look ─────────────────────────────────────────────────────────────────────────────────────────────
// The starters' eyes are drawn here instead: one smooth wet ball (iris, pupil and catchlights in the shader, so they stay
// sharp at any size) under two lids in the hide's own colour. The lids carry the mood: how far each is open and which way
// it slants. A blink slides the upper lid down, and the iris turns toward whatever the beast is looking at.

/** One beast's eyes. Angles are radians on the ball: 0 is straight ahead. */
export interface EyeLook {
  /** Iris colour round the pupil, at its rim, and the white's (linear RGB). */
  inner: Rgb; outer: Rgb; white: Rgb;
  /** The iris's radius, and the pupil's half width and half height as a share of it; `slit` 1 draws it pointed, 0 round. */
  iris: number; pupil: readonly [number, number]; slit: number;
  /** Where the upper and lower lids rest; the slant (+ lifts the inner corners: sad, - drops them: cross); one brow higher than the other. */
  upper: number; lower: number; slant: number; cock: number;
  /** The ball's size next to the sheet's, how far it is pushed back into the head (of its radius), and the lids' tint. */
  size: number; sink: number; lid: Rgb;
  /** What the skin round the eye is multiplied by, fading out over the ball's own width: a shadowed socket, or a hare's pale ring. */
  socket: Rgb;
  /** How full of tears the lower lid is, 0 to 1. */
  wet: number;
}
type Rgb = readonly [number, number, number];

const LOOKS: Readonly<Record<string, EyeLook>> = {
  // cocky: an ox's wide pupil in amber, lids half down, one brow up
  hodag: { inner: [1, 0.62, 0.08], outer: [0.75, 0.2, 0.01], white: [0.95, 0.85, 0.62], iris: 0.82, pupil: [0.5, 0.4], slit: 0, upper: 0.5, lower: 0.62, slant: -0.22, cock: 0.16, size: 1.0, sink: 0.15, lid: [1, 1, 1], socket: [0.35, 0.35, 0.35], wet: 0.1 },
  // shy: big brown eyes, open, the inner corners a little lifted, damp
  squonk: { inner: [0.5, 0.24, 0.08], outer: [0.13, 0.05, 0.02], white: [0.93, 0.86, 0.8], iris: 0.98, pupil: [0.6, 0.6], slit: 0, upper: 0.84, lower: 0.9, slant: 0.22, cock: 0, size: 1.3, sink: 0.12, lid: [0.85, 0.68, 0.66], socket: [0.84, 0.65, 0.62], wet: 0.5 },
  // grumpy: an ape's small hazel eyes under a heavy lid that drops to the nose
  agropelter: { inner: [0.72, 0.36, 0.08], outer: [0.24, 0.08, 0.02], white: [0.95, 0.86, 0.72], iris: 0.7, pupil: [0.42, 0.42], slit: 0, upper: 0.5, lower: 0.5, slant: -0.42, cock: 0, size: 1.15, sink: 0.1, lid: [0.55, 0.62, 0.6], socket: [0.42, 0.3, 0.28], wet: 0.1 },
  // startled: a hare's dark eye, all iris, wide open in a pale ring
  jackalope: { inner: [0.5, 0.2, 0.05], outer: [0.12, 0.04, 0.015], white: [0.95, 0.9, 0.82], iris: 1.02, pupil: [0.56, 0.6], slit: 0, upper: 0.98, lower: 0.86, slant: 0.14, cock: 0, size: 1.12, sink: -0.1, lid: [1.5, 1.6, 1.8], socket: [1.35, 1.5, 1.75], wet: 0.2 },
  // sly: a gecko's gold eye, a slit pupil, the lid half down
  tatzelwurm: { inner: [0.95, 0.72, 0.08], outer: [0.6, 0.22, 0.02], white: [0.8, 0.72, 0.3], iris: 1.12, pupil: [0.2, 0.86], slit: 1, upper: 0.42, lower: 0.6, slant: -0.18, cock: 0, size: 1.2, sink: 0.12, lid: [1, 1, 1], socket: [0.4, 0.42, 0.3], wet: 0.05 },
};
/** A beast's own eyes, or null for the sheet's. A far copy (.lod1, .lod2) keeps the sheet's: there an eye is a few pixels. */
export const eyeLookFor = (model: string): EyeLook | null => LOOKS[model.replace(/\.glb$/, "")] ?? null;
/** The sheet's parts these eyes stand in for. */
export const EYE_PART = /^(eye|pupil|glint|white|iris|ring)$/;

/** The sphere through a ball's vertices (least squares): a ball half sunk in the head has lost its back, so its mean is off. */
function fit(g: THREE.BufferGeometry, b: Ball): Ball {
  const pos = g.getAttribute("position"), v = new THREE.Vector3(), A = new Float64Array(16), y = new Float64Array(4);
  let used = 0;
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).sub(b.centre);
    if (v.length() > b.r * 1.001) continue;
    const row = [v.x, v.y, v.z, 1], q = v.lengthSq(); used++;
    for (let a = 0; a < 4; a++) { y[a]! += row[a]! * q; for (let c = 0; c < 4; c++) A[a * 4 + c]! += row[a]! * row[c]!; }
  }
  if (used < 8) return b;
  const x = new THREE.Vector4(y[0], y[1], y[2], y[3]).applyMatrix4(new THREE.Matrix4().fromArray(A).invert());
  const centre = new THREE.Vector3(x.x / 2, x.y / 2, x.z / 2), r = Math.sqrt(Math.max(0, x.w + centre.lengthSq()));
  return r > b.r * 0.6 && r < b.r * 1.4 && centre.length() < b.r * 0.6 ? { ...b, centre: centre.add(b.centre), r } : b;
}

export interface EyeUniforms { uLid: { value: THREE.Vector4 }; uShut: { value: number }; uGaze: { value: THREE.Vector2 } }
export const eyeUniforms = (l: EyeLook): EyeUniforms => ({ uLid: { value: new THREE.Vector4(l.upper, l.lower, l.slant, l.cock) }, uShut: { value: 0 }, uGaze: { value: new THREE.Vector2() } });

/** The rows of a lid from its wet edge back into the head: how far past the edge (radians), and how far off the ball. */
const ROWS = [[0, 0.99], [-0.02, 1.04], [0.03, 1.1], [0.12, 1.13], [0.3, 1.13], [0.6, 1.11], [1, 1.08], [1.5, 1.03]] as const;
const ACROSS = 28;

/** The balls and the lids of a beast's eyes, on the bones that carry the sheet's (`g` is the eye part, with its skin). */
export function drawnEyes(g: THREE.BufferGeometry, l: EyeLook, skinIndex: ArrayLike<number>, skinWeight: ArrayLike<number>, hide: THREE.BufferGeometry): { ball: THREE.BufferGeometry; lids: THREE.BufferGeometry; sockets: THREE.Vector4[] } | null {
  const found = balls(g).map((b) => fit(g, b));
  if (!found.length) return null;
  const ball = new Build(), lids = new Build(), up = new THREE.Vector3(0, 1, 0), side = new THREE.Vector3(), p = new THREE.Vector3(), n = new THREE.Vector3();
  const sphere = new THREE.SphereGeometry(1, 28, 20), sp = sphere.getAttribute("position"), si = sphere.index!;
  const sockets: THREE.Vector4[] = [];
  const uv = hide.getAttribute("uv"), color = hide.getAttribute("color");
  for (const b of found) {
    const f = gaze(b), r = b.r * l.size;
    side.crossVectors(f, up);
    const c = b.centre.clone().addScaledVector(f, -l.sink * b.r).addScaledVector(side, -Math.sign(b.centre.z) * l.sink * b.r * 0.5);
    const bone = boneOf(b, skinIndex, skinWeight);
    sockets.push(new THREE.Vector4(c.x, c.y, c.z, r));
    const at = ball.count;
    for (let i = 0; i < sp.count; i++) {
      n.fromBufferAttribute(sp, i);
      ball.vertex(p.copy(c).addScaledVector(n, r), n, bone, { aEye: [n.dot(f), n.y, n.dot(side), Math.sign(b.centre.z)] });
    }
    for (let i = 0; i < si.count; i++) ball.index.push(at + si.getX(i));
    for (const kind of [1, -1]) {
      // one spot of hide just past the lid gives it its colour: the map's islands would streak if each vertex took its own
      const near = nearest(hide, p.copy(c).addScaledVector(f, r * 0.75).addScaledVector(up, r * 1.25 * kind));
      const paint = { uv: uv ? [uv.getX(near), uv.getY(near)] : [0, 0], ...(color ? { color: [color.getX(near), color.getY(near), color.getZ(near), ...(color.itemSize > 3 ? [1] : [])] } : {}) };
      const from = lids.count;
      for (const [past, off] of ROWS) for (let k = 0; k <= ACROSS; k++) {
        const across = (k / ACROSS - 0.5) * Math.PI, phi = kind * (0.5 + past);
        n.set(0, 0, 0).addScaledVector(f, Math.cos(across) * Math.cos(phi)).addScaledVector(up, Math.cos(across) * Math.sin(phi)).addScaledVector(side, Math.sin(across));
        lids.vertex(p.copy(c).addScaledVector(n, r * off), n, bone, { aBall: [c.x, c.y, c.z, r], aFront: [f.x, f.y, f.z], aLid: [across, past, off, kind], ...paint });
      }
      for (let j = 0; j + 1 < ROWS.length; j++) for (let k = 0; k < ACROSS; k++) {
        const a = from + j * (ACROSS + 1) + k, d = a + ACROSS + 1;
        lids.index.push(...(kind > 0 ? [a, d, a + 1, a + 1, d, d + 1] : [a, a + 1, d, a + 1, d + 1, d]));
      }
    }
  }
  sphere.dispose();
  return { ball: ball.geometry(), lids: lids.geometry(), sockets };
}

function nearest(g: THREE.BufferGeometry, to: THREE.Vector3): number {
  const pos = g.getAttribute("position");
  let best = 0, least = Infinity;
  for (let i = 0; i < pos.count; i++) { const d = (pos.getX(i) - to.x) ** 2 + (pos.getY(i) - to.y) ** 2 + (pos.getZ(i) - to.z) ** 2; if (d < least) { least = d; best = i; } }
  return best;
}

/** Vertices as they are made, then the geometry of them. */
class Build {
  readonly index: number[] = [];
  private readonly data = new Map<string, { size: number; all: number[] }>();
  count = 0;
  vertex(p: THREE.Vector3, n: THREE.Vector3, bone: { index: number[]; weight: number[] }, more: Readonly<Record<string, readonly number[]>>) {
    for (const [k, v] of Object.entries({ position: p.toArray(), normal: n.toArray(), skinIndex: bone.index, skinWeight: bone.weight, ...more })) {
      let d = this.data.get(k); if (!d) this.data.set(k, d = { size: v.length, all: [] });
      d.all.push(...v);
    }
    this.count++;
  }
  geometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    for (const [k, d] of this.data) g.setAttribute(k, k === "skinIndex" ? new THREE.Uint16BufferAttribute(d.all, 4) : new THREE.Float32BufferAttribute(d.all, d.size));
    g.setIndex(this.index);
    return g;
  }
}

/** Where the lids' edges are at `z` across the ball (-1 to 1), as angles up from straight ahead: x the upper, y the lower. */
const EDGES = `uniform vec4 uLid; uniform float uShut;
vec2 lidEdges( float z, float side ) {
  float arc = pow( max( 0.0, 1.0 - z * z ), 0.35 ), lean = - uLid.z * z * side;
  float lower = - uLid.y * arc + lean * 0.35, upper = ( uLid.x + uLid.w * side ) * arc + lean;
  return vec2( mix( max( upper, lower + 0.05 ), lower + 0.03, uShut ), lower );
}
`;
const vec = (c: Rgb) => `vec3( ${c.map((x) => x.toFixed(4)).join(", ")} )`;

/** The wet ball: everything on it is drawn from the direction off its centre. */
export function eyeMaterial(l: EyeLook, u: EyeUniforms): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.12, metalness: 0 });
  m.name = "eye";
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = "attribute vec4 aEye;\nvarying vec4 vEye;\n" + sh.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n  vEye = aEye;");
    sh.fragmentShader = "varying vec4 vEye;\nuniform vec2 uGaze;\n" + EDGES + sh.fragmentShader.replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
  {
    vec3 e = normalize( vEye.xyz );
    // the spot on the ball as an angle from where it looks
    vec2 flat2 = e.zy / max( length( e.zy ), 1e-4 ) * acos( clamp( e.x, -1.0, 1.0 ) );
    vec2 q = ( flat2 - uGaze ) / ${l.iris.toFixed(3)};
    float r = length( q ), aa = max( fwidth( r ), 1e-4 ), a = atan( q.y, q.x );
    float thread = 0.5 + 0.28 * sin( a * 31.0 + 2.5 * sin( a * 5.0 ) + r * 5.0 ) + 0.22 * sin( a * 53.0 - r * 9.0 );
    vec3 iris = mix( ${vec(l.inner)}, ${vec(l.outer)}, smoothstep( 0.3, 0.95, r + 0.12 * thread ) );
    iris *= ( 0.72 + 0.5 * thread ) * mix( 1.55, 0.6, smoothstep( -0.8, 0.7, q.y ) ); // light falls in from above and pools low
    iris *= 1.0 - 0.8 * smoothstep( 0.78, 1.0, r );
    vec2 k = abs( q ) / vec2( ${l.pupil[0].toFixed(3)}, ${l.pupil[1].toFixed(3)} );
    float hole = ${l.slit ? "k.x + k.y * k.y" : "length( k )"}, ha = max( fwidth( hole ), 1e-4 );
    iris = mix( vec3( 0.004, 0.003, 0.003 ), iris, smoothstep( 1.0 - ha, 1.0 + ha + 0.06, hole ) );
    vec3 white = ${vec(l.white)} * mix( vec3( 1.0 ), vec3( 0.78, 0.5, 0.42 ), smoothstep( 0.75, 1.5, length( flat2 ) ) );
    vec3 c = mix( iris, white, smoothstep( 1.0 - aa, 1.0 + aa, r ) );
    vec2 lid = lidEdges( e.z, vEye.w );
    float up = atan( e.y, e.x );
    c *= mix( 0.3, 1.0, smoothstep( 0.0, 0.38, lid.x - up ) ) * mix( 0.6, 1.0, smoothstep( 0.0, 0.16, up - lid.y ) ); // the lids' shade
    // a window up and to the left (lower on an eye whose lid hangs over that spot), and its bounce low on the other side
    float big = 1.0 - smoothstep( 0.8, 1.0, length( ( normal.xy - vec2( -0.2, ${Math.min(0.3, 0.42 * (l.upper - Math.abs(l.slant) * 0.6)).toFixed(3)} ) ) / vec2( 0.15, 0.19 ) ) );
    float small = 1.0 - smoothstep( 0.6, 1.0, length( ( normal.xy - vec2( 0.24, -0.26 ) ) / vec2( 0.08, 0.07 ) ) );
    float pool = ${l.wet.toFixed(2)} * ( 1.0 - smoothstep( 0.05, 0.2, up - lid.y ) );
    c = mix( c, vec3( 0.75, 0.9, 1.0 ), 0.65 * pool );
    diffuseColor.rgb = c * ( 1.0 - big );
    totalEmissiveRadiance += c * 0.22 + vec3( 1.0, 0.98, 0.94 ) * ( 0.95 * big + 0.4 * small );
  }`);
  };
  m.customProgramCacheKey = () => "eye:" + JSON.stringify(l);
  return m;
}

/** Turns `m`, a copy of the hide already shaded as the hide is, into the lids: its edge slides with the mood and the blink. */
export function lidMaterial(m: THREE.MeshStandardMaterial, l: EyeLook, u: EyeUniforms): THREE.MeshStandardMaterial {
  const shade = m.onBeforeCompile.bind(m), key = m.customProgramCacheKey.bind(m);
  m.color.multiply(new THREE.Color(...l.lid));
  m.onBeforeCompile = (sh, renderer) => {
    shade(sh, renderer);
    Object.assign(sh.uniforms, u);
    sh.vertexShader = "attribute vec4 aBall, aLid;\nattribute vec3 aFront;\nvarying float vRim;\n" + EDGES + sh.vertexShader
      .replace("#include <beginnormal_vertex>", `
  vec2 lidE = lidEdges( sin( aLid.x ), sign( aBall.z ) );
  float lidA = aLid.w > 0.0 ? lidE.x : lidE.y;
  // the back of the lid stays rooted behind the ball while its edge slides, or a blink bares the white above it
  float lidBack = aLid.y / 1.5;
  lidA += aLid.w * ( aLid.y + lidBack * max( 0.0, 0.7 - aLid.w * lidA ) );
  vec3 lidUp = vec3( 0.0, 1.0, 0.0 ), lidSide = cross( aFront, lidUp );
  vec3 lidOut = cos( aLid.x ) * ( cos( lidA ) * aFront + sin( lidA ) * lidUp ) + sin( aLid.x ) * lidSide;
  float lidRim = 1.0 - smoothstep( 0.0, 0.1, aLid.y );
  vRim = aLid.y;
  vec3 objectNormal = normalize( lidOut - 1.3 * lidRim * aLid.w * ( - sin( lidA ) * aFront + cos( lidA ) * lidUp ) );`)
      .replace("#include <begin_vertex>", "#include <begin_vertex>\n  transformed = aBall.xyz + lidOut * aBall.w * aLid.z;");
    // the wet, dark edge, as if drawn round with a pencil: what makes an eye read from across the ring
    sh.fragmentShader = "varying float vRim;\n" + sh.fragmentShader.replace("#include <color_fragment>", "#include <color_fragment>\n  diffuseColor.rgb *= mix( 0.1, 1.0, smoothstep( 0.0, 0.07, vRim ) );");
  };
  m.customProgramCacheKey = () => key() + ":lid";
  return m;
}

/** Shades the skin (or the coat over it): a socket round each eye, so it sits in the head and not on it, and a hollow at each nostril. */
export function shadeFace(m: THREE.Material, face: Face, tone: Rgb) {
  const shade = m.onBeforeCompile.bind(m), key = m.customProgramCacheKey.bind(m), { sockets, holes } = face;
  const each = (list: readonly THREE.Vector4[], name: string, glsl: string) => list.length ? `for ( int i = 0; i < ${list.length}; i++ ) { float d = distance( vFaceP, ${name}[ i ].xyz ) / ${name}[ i ].w; ${glsl} }` : "";
  m.onBeforeCompile = (sh, renderer) => {
    shade(sh, renderer);
    Object.assign(sh.uniforms, { uSockets: { value: sockets }, uHoles: { value: holes }, uSocketTone: { value: new THREE.Vector3(...tone) } });
    sh.vertexShader = "varying vec3 vFaceP;\n" + sh.vertexShader.replace("#include <begin_vertex>", "vFaceP = position;\n#include <begin_vertex>");
    sh.fragmentShader = `varying vec3 vFaceP;\nuniform vec3 uSocketTone;\n${sockets.length ? `uniform vec4 uSockets[ ${sockets.length} ];\n` : ""}${holes.length ? `uniform vec4 uHoles[ ${holes.length} ];\n` : ""}` + sh.fragmentShader.replace("#include <color_fragment>", `#include <color_fragment>
  ${each(sockets, "uSockets", "diffuseColor.rgb *= mix( uSocketTone, vec3( 1.0 ), smoothstep( 1.0, 1.9, d ) );")}
  ${each(holes, "uHoles", "diffuseColor.rgb *= mix( 0.03, 1.0, smoothstep( 0.68, 0.92, d ) ) * ( 1.0 + 0.5 * smoothstep( 0.9, 1.1, d ) * ( 1.0 - smoothstep( 1.1, 1.6, d ) ) );")}`);
  };
  m.customProgramCacheKey = () => `${key()}:face${sockets.length},${holes.length}`;
}
/** Spots on a face, as centre and radius in the model's rest pose. */
export interface Face { sockets: THREE.Vector4[]; holes: THREE.Vector4[] }

/** Takes the nostrils out of a sheet's dark part (balls of a few sides, which shone like coal) and says where they were, for
 * shadeFace. The bigger hollows of the same colour stay. */
export function takeNostrils(g: THREE.BufferGeometry, top: number): THREE.Vector4[] {
  const small = balls(g).filter((b) => b.r < top * 0.038), pos = g.getAttribute("position"), v = new THREE.Vector3(), keep: number[] = [];
  const n = g.index ? g.index.count : pos.count, at = (t: number) => (g.index ? g.index.getX(t) : t);
  for (let t = 0; t + 2 < n; t += 3) {
    v.fromBufferAttribute(pos, at(t));
    if (!small.some((b) => v.distanceTo(b.centre) <= b.r * 1.01)) keep.push(at(t), at(t + 1), at(t + 2));
  }
  g.setIndex(keep);
  return small.map((b) => new THREE.Vector4(b.centre.x, b.centre.y, b.centre.z, b.r));
}

/** A small soft part (a tongue, a lip, a nose) with its corners rounded off: each side is split in two, twice, and the new
 * points pushed out to where the normals say the surface bulges (Phong tessellation, Boubekeur and Alexa 2008). */
export function rounder(g: THREE.BufferGeometry, times = 2): THREE.BufferGeometry {
  const pos = g.getAttribute("position"), color = g.getAttribute("color"), si = g.getAttribute("skinIndex"), sw = g.getAttribute("skinWeight");
  type V = { p: THREE.Vector3; n: THREE.Vector3; from: number };
  const vs: V[] = [], seen = new Map<string, number>(), at: number[] = [];
  for (let i = 0; i < pos.count; i++) {
    const p = new THREE.Vector3().fromBufferAttribute(pos, i), k = p.toArray().map((x) => Math.round(x * 1e4)).join();
    let j = seen.get(k); if (j === undefined) { seen.set(k, j = vs.length); vs.push({ p, n: new THREE.Vector3(), from: i }); }
    at.push(j);
  }
  const count = g.index ? g.index.count : pos.count;
  let tris = Array.from({ length: count }, (_, t) => at[g.index ? g.index.getX(t) : t]!);
  const a = new THREE.Vector3(), b = new THREE.Vector3();
  for (let t = 0; t + 2 < tris.length; t += 3) {
    const [x, y, z] = [vs[tris[t]!]!, vs[tris[t + 1]!]!, vs[tris[t + 2]!]!];
    a.subVectors(y.p, x.p).cross(b.subVectors(z.p, x.p)); x.n.add(a); y.n.add(a); z.n.add(a); // by area
  }
  for (const v of vs) v.n.normalize();
  for (let k = 0; k < times; k++) {
    const mids = new Map<string, number>(), next: number[] = [];
    const mid = (i: number, j: number) => {
      const key = i < j ? `${i},${j}` : `${j},${i}`;
      let m = mids.get(key);
      if (m === undefined) {
        const u = vs[i]!, w = vs[j]!, p = u.p.clone().add(w.p).multiplyScalar(0.5);
        const out = u.n.clone().multiplyScalar(a.subVectors(u.p, p).dot(u.n)).addScaledVector(w.n, a.subVectors(w.p, p).dot(w.n));
        mids.set(key, m = vs.length);
        vs.push({ p: p.addScaledVector(out, 0.5 * 0.75), n: u.n.clone().add(w.n).normalize(), from: u.from });
      }
      return m;
    };
    for (let t = 0; t + 2 < tris.length; t += 3) { const [x, y, z] = [tris[t]!, tris[t + 1]!, tris[t + 2]!], p = mid(x, y), q = mid(y, z), r = mid(z, x); next.push(x, p, r, p, y, q, r, q, z, p, q, r); }
    tris = next;
  }
  const out = new Build();
  const four = (s: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, i: number) => [s.getX(i), s.getY(i), s.getZ(i), s.getW(i)];
  for (const v of vs) out.vertex(v.p, v.n, { index: four(si, v.from), weight: four(sw, v.from) }, color ? { color: [color.getX(v.from), color.getY(v.from), color.getZ(v.from)] } : {});
  out.index.push(...tris);
  return out.geometry();
}
/** The soft parts of a face that take it. Not a mouth: a thin red lining puffs out over the teeth. */
export const SOFT = /^(lip|nose|tongue)$/;

/** Tears as drops: narrow at the top, heavy at the bottom, where the sheet has a string of beads. */
export function drops(g: THREE.BufferGeometry, skinIndex: ArrayLike<number>, skinWeight: ArrayLike<number>): THREE.BufferGeometry {
  const out = new Build(), sphere = new THREE.SphereGeometry(1, 14, 12), sp = sphere.getAttribute("position"), si = sphere.index!, p = new THREE.Vector3(), n = new THREE.Vector3();
  const beads = balls(g).sort((a, b) => a.r - b.r), usual = beads[beads.length >> 1]?.r ?? 0;
  for (const b of beads) {
    if (b.r > usual * 1.8) continue; // the puddle under the eye: the lid brims by itself now (EyeLook.wet)
    const at = out.count;
    for (let i = 0; i < sp.count; i++) {
      n.fromBufferAttribute(sp, i);
      const wide = 0.95 - 0.55 * Math.max(0, n.y);
      out.vertex(p.set(n.x * wide, n.y * (n.y > 0 ? 1.7 : 0.95), n.z * wide).multiplyScalar(b.r).add(b.centre), n, boneOf(b, skinIndex, skinWeight), {});
    }
    for (let i = 0; i < si.count; i++) out.index.push(at + si.getX(i));
  }
  sphere.dispose();
  return out.geometry();
}
const boneOf = (b: Ball, si: ArrayLike<number>, sw: ArrayLike<number>) => ({ index: Array.from({ length: 4 }, (_, k) => si[b.vertex * 4 + k]!), weight: Array.from({ length: 4 }, (_, k) => sw[b.vertex * 4 + k]!) });

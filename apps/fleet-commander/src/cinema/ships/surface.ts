// What the film ships are made of. Two square tiles of surface are worked out once, here, on the graphics card and kept
// as ordinary textures: 64 m of armour (panels, their seams, hatches, louvres, fasteners) and 32 m of machinery. Each has
// a normal, a cavity and a roughness, and a paint tone, a wear map and a grime map. Being textures they blur the way a
// photograph does with distance, so plating holds still while the camera moves. A third tile, 48 m of handling, says how
// the finish has been treated: wiped, greased, chipped, dented. Over them go wear at every plate's true edges, dirt blown
// aft along the whole ship, heat staining, wounds, and the torn edges of a ship in pieces.
//
// What is metal is all metal and what isn't is none: paint, rust and dirt throw back 4% of what falls on them, bare steel
// more than half. What tells them apart to the eye is mostly how rough each is, so that is where most of the detail goes.
// These ships are so big that a pixel is 20 cm across in the closest shot: nothing finer than that is drawn.
//
// The navy's ships are old and looked after: not much rust, no polish. Sun and cosmic rays have bleached and pitted the
// paint, and the deck is burnt where it has been burnt: ahead of the cannon, round the plasma guns, along what feeds them.
import * as THREE from "three";
import type { Side } from "../../names.ts";
import { ENDS } from "./guns.ts";
import { type Lit, SOLID, type Solid } from "./kit.ts";
import { HOLES, TEAR } from "../tear.ts";
import type { FilmSpec } from "./specs.ts";

/** Wounds one hull carries at once: as many as the stage hands over. */
const WOUNDS = 28;
/** What the stage tells a hull's skin each frame (`cinema/hull.ts` has the same shape). */
export type Skin = {
  uT: { value: number }; /** World to hull metres. */ uToHull: { value: THREE.Matrix4 }; /** Hull metres along x this piece keeps. */ uKeep: { value: THREE.Vector2 }; /** When it broke (far in the future: it hasn't). */ uBroke: { value: number };
  uPower: { value: number }; /** How hard its drives burn, 0 to 1. */ uDrive: { value: number }; uWound: { value: THREE.Vector4[] }; uWoundAt: { value: number[] }; /** Where along her a round went right through (hull metres), and when: the cabins there lose their light. */ uDark: { value: THREE.Vector2[] }; uLen: { value: number }; uWindow: { value: THREE.Color };
};

/** The most places one hull is burnt. */
const BURNS = 32;
/** Where her own guns have burnt her: x, how far off her middle line, how far it reaches (below 0: on her belly), and 1 for plasma or 0 for powder. */
export function scorches({ guns: { size: all, seats } }: FilmSpec): THREE.Vector4[] {
  const at = seats.flatMap(({ works, x, z: side, belly, feed, size: own }) => {
    // The small ones leave no mark worth a place on the list.
    if (works === "slag") return [];
    const size = own ?? all, z = Math.abs(side), plasma = works === "phase" || works === "rail" ? 1 : 0, s = belly ? -1 : 1, reach = (ENDS[works][0]?.[0] ?? 0) * size, out = [new THREE.Vector4(x, z, s * (plasma ? 150 * size : works === "bay" ? 110 * size : Math.max(reach, 60 * size)), plasma)];
    // Its feed has leaked too, at a joint somewhere along it.
    const a = feed[feed.length - 2], b = feed[feed.length - 1]; if (plasma && a && b) out.push(new THREE.Vector4(a[0] + (b[0] - a[0]) * 0.4, a[1] + (b[1] - a[1]) * 0.4, s * 70 * size, 1));
    return out;
  });
  return Array.from({ length: BURNS }, (_, i) => at[i] ?? new THREE.Vector4());
}

const HASH = /* glsl */ `
float h1(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
/* Noise that comes round again after n cells. */
float loop2(vec2 p, float n){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); vec2 a = mod(i, n), b = mod(i + 1., n); return mix(mix(h1(a), h1(vec2(b.x, a.y)), f.x), mix(h1(vec2(a.x, b.y)), h1(b), f.x), f.y); }
float loops(vec2 q, float n){ return .5 * loop2(q * n, n) + .26 * loop2(q * n * 2. + 7., n * 2.) + .15 * loop2(q * n * 4. + 3., n * 4.) + .09 * loop2(q * n * 8. + 5., n * 8.); }`;

/** The two tiles. `height` gives metres; the rest is worked out from it. */
const TILE = /* glsl */ `
varying vec2 vUv; uniform float uKind, uOut; ${HASH}
float gCell, gSeam, gMark, gUp;
float slab(float d, float w){ return smoothstep(0., w, d); }
float armour(vec2 q){
  vec2 p = fract(q) * 64., s = vec2(64.), o = p; float id = .37, d = 1e3, d2 = 1e3;
  /* Cut in two, and in two again, one way or the other, until chance says stop. */
  for (int i = 0; i < 8; i++) { float r = h1(vec2(id * 91.7, float(i) * 3.1 + 1.)); if (i > 1 && r < .34) break; if (max(s.x, s.y) < 9.) break;
    bool along = s.x > s.y * (.7 + 1.3 * h1(vec2(id * 37., float(i)))); float k = r > .7 ? .5 : r > .5 ? .34 : .66, w = along ? s.x : s.y, x = along ? o.x : o.y, m = floor(w * k * 4. + .5) / 4.; bool hi = x > m; float e = abs(x - m);
    if (i < 4) d = min(d, e); else d2 = min(d2, e);
    if (along) { o.x = hi ? x - m : x; s.x = hi ? w - m : m; } else { o.y = hi ? x - m : x; s.y = hi ? w - m : m; }
    id = h1(vec2(id * 53.3 + float(i), hi ? 7.1 : 2.3)); }
  d = min(d, min(min(p.x, 64. - p.x), min(p.y, 64. - p.y)));
  vec2 e = min(o, s - o); float in_ = min(e.x, e.y), kind = h1(vec2(id * 71., 4.)), small = min(s.x, s.y); gCell = id; gMark = 0.; gUp = 0.;
  float h = (id - .5) * .05;
  if (kind > .84 && small > 1.6 && small < 9.) { float t = slab(in_ - .35, .1); h += t * .13; gUp = t; }                                       /* a raised pad */
  else if (kind > .74 && small > 2.2 && small < 5.5) { float a = slab(in_ - .4, .06), b = slab(in_ - .62, .06); h += a * .07 - b * .19; gMark = b * .5; /* a hatch in its frame */
    vec2 g = abs(o - s * .5) - vec2(min(.5, s.x * .1), .08); h += b * .1 * (1. - slab(max(g.x, g.y), .05)); }
  else if (kind > .66 && kind <= .74 && small > 2. && small < 4.5) { float t = slab(in_ - .45, .05), run = s.x > s.y ? o.x : o.y, l = fract(run / .5); h += t * (-.2 + .2 * l); gMark = t * (1. - l) * .9; } /* louvres */
  gSeam = max(1. - smoothstep(.03, .12, d), (1. - smoothstep(.015, .055, d2)) * .55);
  h -= (1. - smoothstep(.02, .13, d)) * .2 + (1. - smoothstep(.01, .06, d2)) * .07;
  vec2 b = vec2(abs(e.x - .26), abs(fract(o.y / .8) - .5) * .8), b2 = vec2(abs(fract(o.x / .8) - .5) * .8, abs(e.y - .26)); if (small > 1.4 && kind < .8) h += (1. - smoothstep(.045, .085, min(length(b), length(b2)))) * .035; /* fasteners */
  return h + (loops(q, 9.) - .5) * .06;
}
float machinery(vec2 q){
  vec2 p = fract(q) * 32.; float h = 0.; gCell = .5; gSeam = 0.; gMark = 0.; gUp = 0.;
  for (int i = 0; i < 4; i++) { float n = i == 0 ? 4. : i == 1 ? 8. : i == 2 ? 16. : 32., c = 32. / n; vec2 g = p / c, a = floor(g), f = (g - a) * c; float r = h1(a + float(i) * 17.), r2 = h1(a + float(i) * 29. + 3.);
    if (r > .52) continue; vec2 inset = c * vec2(.06 + .2 * r2, .06 + .2 * h1(a + 41.)), e = min(f - inset, c - inset - f); float t = slab(min(e.x, e.y), .07), up = (i == 0 ? .5 : i == 1 ? .4 : i == 2 ? .26 : .12) * (.5 + r2);
    if (r < .13 && i > 0) { float l = fract((r2 > .5 ? f.x : f.y) / (c * .125)); up *= .55 + .45 * step(.4, l); } h += t * up; if (t > .5) { gCell = r2; gUp = t; } gSeam = max(gSeam, (1. - smoothstep(0., .16, abs(min(e.x, e.y)))) * .6); }
  /* Pipes right across, one way and the other. */
  for (int i = 0; i < 9; i++) { float r = h1(vec2(float(i), 5.)), w = .12 + .3 * r * r; bool flip = i > 5; float at = floor(h1(vec2(float(i), 9.)) * 32.) + .5, x = (flip ? p.x : p.y) - at, run = flip ? p.y : p.x; x += .5 * (step(.5, fract(run / 32. + r)) - .5) * step(.5, r); float pipe = w * w - x * x; if (pipe > 0.) { float y = .35 + sqrt(pipe) * 1.6 + step(.92, fract(run / 4. + r)) * .1; if (y > h) { h = y; gCell = .2 + .7 * r; gUp = 1.; } } }
  return h + (loops(q, 11.) - .5) * .05;
}
/* 48 m of handling. Dents, and the pull of old scratches. */
float handled(vec2 q){ float s = smoothstep(.74, .8, loop2(q * vec2(9., 260.), 260.) * .55 + loops(q + .4, 7.) * .5) + smoothstep(.76, .82, loop2(q * vec2(300., 14.), 300.) * .55 + loops(q + .8, 9.) * .45); gMark = min(1., s); return (loops(q, 6.) - .5) * .5 + (loops(q + .3, 34.) - .5) * .1 - gMark * .05; }
float height(vec2 q){ return uKind < .5 ? armour(q) : uKind < 1.5 ? machinery(q) : handled(q); }
void main(){
  float size = uKind < .5 ? 64. : uKind < 1.5 ? 32. : 48., e = 1. / 2048.; float hx = height(vUv + vec2(e, 0.)) - height(vUv - vec2(e, 0.)), hy = height(vUv + vec2(0., e)) - height(vUv - vec2(0., e)), h = height(vUv);
  float cell = gCell, seam = gSeam, mark = gMark, up = gUp, deep = 0.; for (int i = 0; i < 8; i++) { float a = float(i) * .785; deep += max(0., height(vUv + vec2(cos(a), sin(a)) * e * 9.) - h); }
  if (uKind > 1.5) {
    /* How shiny: long wipes, a few pools of grease, a bloom of dust; then where paint would chip first. */
    vec3 m = normalize(vec3(-vec2(hx, hy) / (2. * e * size), 1.)); float wipe = loops(vUv + .11, 13.) * .65 + loop2(vUv * vec2(40., 130.) + 11., 130.) * .35, bloom = loops(vUv + .61, 5.);
    gl_FragColor = vec4(m.xy * .5 + .5, clamp(.5 + (wipe - .5) * .6 + (bloom - .5) * .8 + (loops(vUv + .27, 40.) - .5) * .35 - mark * .3, 0., 1.), clamp(loops(vUv + .9, 22.) * .62 + loops(vUv + .15, 75.) * .38 + mark * .22, 0., 1.)); return;
  }
  float cave = clamp(1. - deep * (uKind < .5 ? .7 : .28) - seam * .35 - mark * .3, 0., 1.);
  vec3 n = normalize(vec3(-vec2(hx, hy) / (2. * e * size) * .55, 1.));
  float fine = loops(vUv + .37, 24.), blotch = loops(vUv + .11, 5.), scratch = smoothstep(.72, .9, loop2(vUv * vec2(40., 700.), 700.) * .6 + loops(vUv, 12.) * .55);
  if (uOut < .5) { gl_FragColor = vec4(n.xy * .5 + .5, cave, clamp(.5 + (cell - .5) * .3 + (fine - .5) * .5 + (blotch - .5) * .4 - scratch * .15 + mark * .2, 0., 1.)); return; }
  float wear = loops(vUv + .53, 14.) * .7 + loops(vUv + .2, 60.) * .3;
  /* Streaks run along the tile, dirt gathers in the seams. */
  float run = loop2(vUv * vec2(3., 96.), 96.) * loop2(vUv * vec2(12., 256.) + 9., 256.), dirt = clamp(smoothstep(.36, .7, blotch) * .5 + smoothstep(.25, .6, run) * .4 + seam * .5, 0., 1.);
  gl_FragColor = vec4(clamp(.5 + (cell - .5) * .55 + (fine - .5) * .3 + up * .06, 0., 1.), wear, dirt, scratch);
}`;

type Tiles = { armour: readonly [THREE.Texture, THREE.Texture]; works: readonly [THREE.Texture, THREE.Texture]; worked: THREE.Texture; signs: THREE.Texture };
let made: Tiles | null = null;
/** The tiles, worked out the first time a ship asks. They are plain pixels after that, so any stage can use them. */
export function tiles(): Tiles {
  if (made) return made;
  const N = 2048, gl = new THREE.WebGLRenderer({ antialias: false }), scene = new THREE.Scene(), eye = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const m = new THREE.ShaderMaterial({ uniforms: { uKind: { value: 0 }, uOut: { value: 0 } }, vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }", fragmentShader: TILE, depthTest: false }), sheet = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m), to = new THREE.WebGLRenderTarget(N, N, { depthBuffer: false });
  sheet.frustumCulled = false; scene.add(sheet);
  const take = (kind: number, out: number) => {
    m.uniforms["uKind"]!.value = kind; m.uniforms["uOut"]!.value = out; gl.setRenderTarget(to); gl.render(scene, eye);
    const px = new Uint8Array(N * N * 4); gl.readRenderTargetPixels(to, 0, 0, N, N, px);
    const t = new THREE.DataTexture(px, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
  };
  made = { armour: [take(0, 0), take(0, 1)], works: [take(1, 0), take(1, 1)], worked: take(2, 0), signs: signs() };
  sheet.geometry.dispose(); m.dispose(); to.dispose(); gl.dispose(); gl.forceContextLoss();
  return made;
}

/** The stencils: ten rows of white-on-clear words, one under another. */
export const SIGNS = ["SOVEREIGN", "DN 01", "KEEP CLEAR OF DRIVE", "MAGAZINE 3", "LOCK 14", "NO TETHER", "HEAT PORT", "LIFT POINT", "DUSKWING FLEET", "DD 07"] as const;
function signs(): THREE.Texture {
  const c = document.createElement("canvas"), g = c.getContext("2d"); c.width = 2048; c.height = 2560;
  if (g) {
    g.fillStyle = "#fff"; g.textBaseline = "middle";
    SIGNS.forEach((w, i) => { g.font = "700 200px 'Helvetica Neue', Arial, sans-serif"; const k = Math.min(1, 2000 / g.measureText(w).width); g.save(); g.translate(20, 128 + i * 256); g.scale(k, 1); g.fillText(w, 0, 0); g.restore(); });
    g.globalCompositeOperation = "destination-out"; let s = 5; const r = () => (s = (s * 16807) % 2147483647) / 2147483647; for (let i = 0; i < 5200; i++) { g.globalAlpha = r() * 0.8; g.fillRect(r() * 2048, r() * 2560, 2 + r() * 18, 1 + r() * 5); }
  }
  const t = new THREE.CanvasTexture(c); t.anisotropy = 8; return t;
}

let key: THREE.Texture | null = null;
/** The Liberation's mark, put on with a wide dry brush: a key. */
function brushed(): THREE.Texture {
  const c = document.createElement("canvas"), g = c.getContext("2d"); c.width = c.height = 1024; let s = 77; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  if (g) {
    g.strokeStyle = "#fff";
    // Many bristles make each stroke. A ring, a shank, two teeth; then where it ran.
    const stroke = (at: (t: number) => readonly [number, number], wide: number) => { for (let b = 0; b < 46; b++) { const o = (b / 45 - 0.5) * wide, a = r() * 0.03, z = 1 - r() * 0.07; g.globalAlpha = 0.45 + r() * 0.55; g.lineWidth = wide / 34; g.beginPath(); for (let i = 0; i <= 60; i++) { const t = a + ((z - a) * i) / 60, [x, y] = at(t), [x2, y2] = at(t + 0.004), d = Math.hypot(x2 - x, y2 - y) || 1; g.lineTo(x - ((y2 - y) / d) * o, y + ((x2 - x) / d) * o); } g.stroke(); } };
    stroke((t) => { const k = 1.9 + t * 6.5; return [505 + Math.cos(k) * 165, 285 + Math.sin(k) * 160]; }, 88); stroke((t) => [512 + t * 10, 420 + t * 480], 88); stroke((t) => [530 + t * 200, 835 - t * 6], 82); stroke((t) => [530 + t * 150, 690 - t * 4], 74);
    g.globalAlpha = 0.8; for (let i = 0; i < 9; i++) { const x = 480 + r() * 210, y = 700 + r() * 130; g.lineWidth = 5 + r() * 9; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 4, y + 50 + r() * 150); g.stroke(); }
    g.globalCompositeOperation = "destination-out"; for (let i = 0; i < 2600; i++) { g.globalAlpha = r(); g.fillRect(r() * 1024, r() * 1024, 2 + r() * 14, 2 + r() * 9); }
  }
  const t = new THREE.CanvasTexture(c); t.anisotropy = 8; return t;
}

type Look = { color: number; rough: number; metal: number; /** How readily its paint goes at the edges, and how dirty it gets. */ wear: number; grime: number; /** How much of it rusts, and how much of it somebody keeps waxed. */ rust?: number; wax?: number };
const NAVY: { readonly [C in Solid]: Look } = {
  armour: { color: 0x6c747f, rough: 0.54, metal: 0, wear: 0.95, grime: 1 }, band: { color: 0x1a294a, rough: 0.5, metal: 0, wear: 1.05, grime: 0.8 },
  dark: { color: 0x2c3036, rough: 0.6, metal: 0, wear: 0.5, grime: 0.7 }, metal: { color: 0xa2a3a3, rough: 0.43, metal: 1, wear: 0, grime: 0.9 },
  radiator: { color: 0x1d1f22, rough: 0.72, metal: 0, wear: 0.3, grime: 0.5 }, burn: { color: 0x989085, rough: 0.44, metal: 1, wear: 0, grime: 0.7 }, works: { color: 0x707377, rough: 0.56, metal: 1, wear: 0, grime: 0.7 },
  frame: { color: 0x2c3036, rough: 0.6, metal: 0, wear: 0.5, grime: 0.7 }, weld: { color: 0x707377, rough: 0.5, metal: 1, wear: 0, grime: 0.7 }, primer: { color: 0x541210, rough: 0.5, metal: 0, wear: 0.9, grime: 0.8 }, haze: { color: 0x4a545f, rough: 0.54, metal: 0, wear: 0.95, grime: 1 }, olive: { color: 0x494c3a, rough: 0.54, metal: 0, wear: 0.95, grime: 1 },
};
/** The Liberation's: plate from five dead ships (a yard's own brown, a tanker's bone, a freighter's green, a navy grey), and the oxblood they put on themselves and keep waxed. Sun, plasma and dirt do to it what they do to the navy's; nobody repaints it, so it rusts. */
const RIM: { readonly [C in Solid]: Look } = {
  armour: { color: 0x5a493f, rough: 0.6, metal: 0, wear: 0.9, grime: 0.75, rust: 0.8 }, band: { color: 0x9c8f76, rough: 0.56, metal: 0, wear: 0.95, grime: 0.75, rust: 0.76 },
  dark: { color: 0x2f2a27, rough: 0.62, metal: 0, wear: 0.5, grime: 0.8, rust: 0.7 }, metal: { color: 0xa39b90, rough: 0.36, metal: 1, wear: 0, grime: 0.6, rust: 0.14, wax: 0.6 },
  radiator: { color: 0x1d1a18, rough: 0.74, metal: 0, wear: 0.3, grime: 0.5 }, burn: { color: 0x857a6f, rough: 0.4, metal: 1, wear: 0, grime: 0.6, rust: 0.1, wax: 0.4 }, works: { color: 0x6e6860, rough: 0.56, metal: 1, wear: 0, grime: 0.9, rust: 0.6 },
  frame: { color: 0x40372f, rough: 0.6, metal: 0, wear: 0.7, grime: 0.9, rust: 0.9 }, weld: { color: 0x5b544d, rough: 0.48, metal: 1, wear: 0, grime: 0.8, rust: 0.6 },
  primer: { color: 0x641512, rough: 0.36, metal: 0, wear: 0.7, grime: 0.5, rust: 0.42, wax: 1 }, haze: { color: 0x5d6873, rough: 0.56, metal: 0, wear: 0.95, grime: 0.6, rust: 0.78 }, olive: { color: 0x5a6152, rough: 0.58, metal: 0, wear: 0.95, grime: 0.6, rust: 0.8 },
};

/** The torn end of a piece, and what has been done to her. */
const TORN = /* glsl */ `
uniform float uT, uBroke, uPower, uDrive, uLen; uniform vec2 uKeep; uniform vec4 uWound[${WOUNDS}]; uniform float uWoundAt[${WOUNDS}]; uniform vec2 uDark[${HOLES}]; uniform vec3 uWindow;
varying vec3 vHull;
/* Whether the cabins here still have light: they go section by section outward from each hole, each with a stutter first. */
float cabins(){ float on = 1., wide = uLen / 26., here = floor(vHull.x / wide); for (int i = 0; i < ${HOLES}; i++) { float far = abs(here - floor(uDark[i].x / wide)), late = uT - uDark[i].y - .25 - far * .8; if (far < 3.5 && late > 0.) on *= late > .5 ? 0. : step(.5, fract(sin(floor(uT * 15.) * 12.9 + here) * 43.)); } return on; }
${TEAR}/* Soot round each wound, and the metal in it still hot. */
void hurt(out float soot, out float hot, out float hole){ soot = 0.; hot = 0.; hole = 0.;
  for (int i = 0; i < ${WOUNDS}; i++) { float age = uT - uWoundAt[i]; if (age < 0. || uWound[i].w <= 0.) continue;
    float R = uWound[i].w * min(1., .35 + age * 4.), d = length(vHull - uWound[i].xyz) / R; if (d > 2.) continue; d += (fbm(vHull * 14. / uWound[i].w) - .5) * .9;
    soot = max(soot, smoothstep(1.5, .55, d)); hole = max(hole, smoothstep(.62, .5, d)); hot = max(hot, smoothstep(.62, .1, d) * (.25 + .75 * exp(-age * .22)) * (.8 + .2 * sin(uT * 13. + float(i) * 5.))); } }`;
const CLIP = "float keep = uBroke < 1e8 ? inside(vHull) : 1e6; if (keep < 0.) discard;";
const TO_HULL = "vHull = (uToHull * modelMatrix * vec4(transformed, 1.)).xyz;";

/** For both skins. `shaded`: how much of what it mirrors a place down in a crevice loses, more when it is rough (Lagarde's fit). `settle`: relief too fine to draw is still there, and spreads the shine: `spread` is how much of it. */
const SHINE = /* glsl */ `
float shaded(float nv, float cave, float rough){ return clamp(pow(nv + cave, exp2(-16. * rough - 1.)) - 1. + cave, 0., 1.); }
float settle(float rough, float spread){ float a = rough * rough; return pow(min(1., a * a + spread), .25); }`;
/** What it mirrors, held back in crevices and where a bump would have it look inside the plate. */
const MIRROR = "{ vec3 seen = reflect(-geometryViewDir, normal); float sky = min(1. + dot(seen, nonPerturbedNormal), 1.); reflectedLight.indirectDiffuse *= cave; reflectedLight.indirectSpecular *= shaded(saturate(dot(normal, geometryViewDir)), cave, material.roughness) * sky * sky; }";

/** Plate, machinery and metal. */
function solid(u: Skin, side: Side, burns: THREE.Vector4[]): THREE.Material {
  const t = tiles(), m = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, shadowSide: THREE.DoubleSide }), rim = side !== "navy", looks = rim ? RIM : NAVY, list = SOLID.map((c) => looks[c]), own = { tA: { value: t.armour[0] }, tB: { value: t.armour[1] }, tC: { value: t.works[0] }, tD: { value: t.works[1] }, tE: { value: t.worked }, uBurns: { value: burns } };
  const pick = (name: string, of: (l: Look) => string, type: string) => `${type} ${name}(float c){ ${list.map((l, i) => (i === list.length - 1 ? `return ${of(l)};` : `if (c < ${i}.5) return ${of(l)};`)).join(" ")} }`, tint = new THREE.Color();
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u, own);
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute vec4 aSize, aTone; uniform mat4 uToHull; varying vec3 vHull; varying vec4 vPlate, vTone; varying float vCoat, vTop; varying vec2 vWide; varying vec2 vM;")
      .replace("#include <project_vertex>", /* glsl */ `#include <project_vertex>
        ${TO_HULL} vec3 hn = mat3(uToHull) * mat3(modelMatrix) * normal; vTop = hn.y / max(1e-6, length(hn)); hn = abs(hn); vWide = hn.y > max(hn.x, hn.z) ? vHull.xz : hn.x > hn.z ? vHull.zy : vHull.xy;
        vPlate = vec4(uv, aSize.xy * .01); vTone = aTone; vCoat = aSize.z; vM = uv + floor(aTone.xy * 255.) * vec2(7.13, 11.7);`);
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", /* glsl */ `#include <common>
      ${TORN}
      uniform sampler2D tA, tB, tC, tD, tE; varying vec4 vPlate, vTone; varying float vCoat, vTop; varying vec2 vWide; varying vec2 vM; uniform vec4 uBurns[${BURNS}];
      ${SHINE}
      /* How badly it is burnt here, 0 to 1: by powder (x), by plasma (y). Each fades outward, a little further some ways than others, the powder all round, since a turret turns, and most of it ahead. */
      vec2 burnt(vec3 h, float rag){ vec2 all = vec2(0.);
        for (int i = 0; i < ${BURNS}; i++) { vec4 g = uBurns[i]; if (g.z * h.y <= 0.) continue; vec2 d = vec2(h.x - g.x, abs(h.z) - g.y) / abs(g.z); if (dot(d, d) > 7.) continue;
          bool plasma = g.w > .5; if (!plasma) { d.x -= .3; d *= vec2(.95, 1.35); }
          float tongue = textureLod(tB, vec2(atan(d.y, d.x) * .4774648, float(i) * .173 + .1), 3.9).y - .5, l = length(d) * (plasma ? 1.4 : 1.45) * (1. + (rag - .5) * .9 + tongue * (plasma ? .9 : 1.7)), k = exp(-l * l * (plasma ? .8 : .95));
          if (plasma) all.y = 1. - (1. - all.y) * (1. - k); else all.x = 1. - (1. - all.x) * (1. - k); }
        return all; }
      ${pick("paintOf", (l) => { tint.setHex(l.color); return `vec3(${[tint.r, tint.g, tint.b].map((x) => x.toFixed(4)).join(",")})`; }, "vec3")}
      ${pick("lookOf", (l) => `vec4(${[l.rough, l.metal, l.wear, l.grime].map((x) => x.toFixed(3)).join(",")})`, "vec4")}
      ${rim ? pick("rustOf", (l) => `vec2(${(l.rust ?? 0).toFixed(3)},${(l.wax ?? 0).toFixed(3)})`, "vec2") : ""}`)
      .replace("#include <clipping_planes_fragment>", `#include <clipping_planes_fragment>\n${CLIP}`)
      .replace("#include <color_fragment>", /* glsl */ `#include <color_fragment>
        float soot, hot, hole; hurt(soot, hot, hole);
        /* What it wears like: a frame or a weld like the dark steel, any coat of paint like armour. */
        float kind = vCoat > 8.5 ? 1. : vCoat > 6.5 ? 2. : vCoat, rust = 0.;
        bool engine = kind > 5.5 || hole > .5; vec4 look = lookOf(vCoat);
        /* Small parts wear the tile at a quarter of its size; under a wound's burnt-out middle is machinery. */
        vec2 tile = hole > .5 ? vWide / 32. : vM / (engine ? 32. : kind > 1.5 ? 24. : 64.);
        vec4 a = engine ? texture2D(tC, tile) : texture2D(tA, tile), b = engine ? texture2D(tD, tile) : texture2D(tB, tile);
        vec4 far = texture2D(tB, vWide / vec2(1900., 620.) + .13), mid = texture2D(tB, vWide / vec2(510., 170.) + .57);
        float px = max(length(dFdx(vPlate.xy)), length(dFdy(vPlate.xy))), edge = vPlate.z <= 0. ? 0. : min(min(vPlate.x, vPlate.z - vPlate.x), min(vPlate.y, vPlate.w - vPlate.y));
        /* px: metres to a pixel. What is finer than that is let go of, so that nothing sparkles: worn edges, relief, shine. */
        float afar = smoothstep(.7, 4., px); vec4 g = texture2D(tE, vM / 48. + .2), story = texture2D(tE, vWide / vec2(820., 390.) + .41);
        /* Paint gone at a plate's edges, more where chance says so, and in a few scuffs on the flat. */
        float near = clamp(1.25 - px * .5, 0., 1.), flake = look.z * (smoothstep(1.7 + px, 0., edge) * .56 + (g.w - .5) * .85 + (b.y - .5) * .4 + (mid.y - .5) * .5), chip = smoothstep(.5, .78 + px * .2, flake) * (1. - afar), primer = smoothstep(.38, .62 + px * .16, flake) * (1. - chip) * (1. - afar);
        float dirt = look.w * clamp(far.z * .6 + mid.z * .42 + b.z * .3 - .2 + smoothstep(2.6, 0., edge) * (b.y - .3) * .5 * near, 0., 1.);
        vec3 paint = paintOf(vCoat) * (.94 + vTone.x * .11) * (kind > 5.5 ? .7 + b.x * .6 : .955 + b.x * .09);
        /* A few plates are replacements, in primer or an older coat. */
        if (vCoat < .5) paint *= vTone.y > .985 ? vec3(.72, .69, .66) : vTone.y > .93 ? vec3(.84, .88, .94) : vec3(1.);
        /* Years of sun and cosmic rays: colour gone out of it in patches, chalky, most on what faces up. */
        float aged = kind > 1.5 ? 0. : clamp(.32 + vTop * .22 + (story.z - .5) * 1.5 + (far.y - .5) * .9 + (vTone.y - .5) * .3, 0., 1.);
        paint = mix(paint, dot(paint, vec3(.3, .5, .2)) * vec3(1.03, 1.01, .97) + .012, aged * (vCoat < .5 ? .38 : .2));
        /* And what flew into it: small craters, a dark pit in a ring of bare chalk. */
        { vec2 q = vM / 7.5, i = floor(q); float dice = h13(vec3(i, 5.)); if (kind < 2.5 && dice > .8) { vec2 o = (fract(q) - .5 - (vec2(h13(vec3(i, 9.)), h13(vec3(i, 13.))) - .5) * .7) * 7.5; float R = .22 + .7 * pow((dice - .8) * 5., 4.), d = length(o) / R, seen = smoothstep(.9, .25, px / R) ; paint *= 1. + .3 * smoothstep(3., 1.2, d) * seen; paint *= 1. - .72 * smoothstep(1.1, .6, d) * seen; } }
        /* Under the paint, a red-brown primer; under that, steel. Grease lies in pools, darkens what it wets and shines. */
        float grease = kind > 2.5 ? 0. : smoothstep(.6, .78, (1. - g.z) * .55 + (1. - story.z) * .5) * .8;
        paint = mix(paint, vec3(.13, .096, .078), primer * .6); paint = mix(paint, vec3(.3, .303, .305) * (.75 + g.z * .4), chip); paint *= 1. - grease * .3;
        ${rim ? /* glsl */ `{ vec2 oxide = rustOf(vCoat);
          /* A bone stripe along the biggest of the panels they are proud of. */
          if (vCoat > 8.5 && vCoat < 9.5 && vPlate.w > 26.) { float off = abs(abs(vPlate.y / vPlate.w - .5) * 2. - .12); paint = mix(paint, vec3(.4, .345, .24), smoothstep(.045, .03, off) * smoothstep(.2, .5, b.y + .15) * (1. - chip)); }
          /* Rust: blooms on the flat, a soft lip round each plate, and runs down the sides below them. It fades into the paint. */
          float run = texture2D(tB, abs(vTop) > .7 ? vWide / vec2(260., 90.) + .7 : vec2(vWide.x / 34., vWide.y / 330.) + .3).y;
          float bloom = texture2D(tB, vWide / 176. + .2).y * .5 + texture2D(tB, vWide.yx / 58. + .6).y * .32 + texture2D(tB, vWide / 19. + .4).y * .18;
          rust = smoothstep(.47, .72, bloom + (run - .5) * .16 + smoothstep(5., 0., edge) * (bloom - .3) * .3 + (vTone.y - .5) * .07) * oxide.x;
          vec3 ore = mix(vec3(.062, .029, .018), vec3(.19, .084, .036), clamp(g.y * .7 + b.x * .5 - .1, 0., 1.)); paint = mix(paint, ore, rust * .88); }` : ""}
        paint *= 1. - dirt * .52; paint = mix(paint, vec3(.042, .044, .047), dirt * .26);
        /* Heat: soot, then straw, violet and blue temper on what paint is left. */
        float baked = kind > 3.5 && kind < 4.5 ? 0. : clamp(vTone.z * 1.3 - .12 + (mid.x - .5) * .5 + (b.y - .5) * .5 * vTone.z, 0., 1.);
        vec3 temper = mix(vec3(.5, .39, .25), mix(vec3(.36, .25, .34), vec3(.2, .29, .47), smoothstep(.55, .85, baked)), smoothstep(.3, .6, baked));
        paint = mix(paint, temper * (.45 + b.x * .7), smoothstep(.12, .6, baked) * .7);
        /* Burns. Powder only blackens. Plasma stains the paint straw, then violet and blue, then takes it off and chars what is under it. */
        vec2 burns = abs(vTop) < .25 ? vec2(0.) : burnt(vHull, textureLod(tE, vWide / 150., 3.5).z * .75 + textureLod(tB, vWide / 60., 3.).y * .25); float char_ = max(smoothstep(0., .8, burns.x), smoothstep(.18, .8, burns.y) * .95) * (.75 + g.z * .5), stain = smoothstep(.02, .5, burns.y); char_ = min(char_, 1.);
        paint = mix(paint, mix(vec3(.17, .125, .07), mix(vec3(.085, .062, .085), vec3(.045, .06, .095), smoothstep(.35, .75, burns.y)), smoothstep(.12, .5, burns.y)) * (.75 + g.z * .5), stain * .66);
        paint = mix(paint, vec3(.026, .025, .026) * (.6 + g.w), char_ * .9);
        /* How little of the sky a crevice sees. The sun's own shadows are the stage's; this is for what is left. */
        float cave = a.z * vTone.w;
        if (hole > .5) { paint = vec3(.05); cave *= .5; }
        diffuseColor.rgb = paint * (1. - soot * .88) * mix(.4, 1., cave);`)
      .replace("#include <roughnessmap_fragment>", /* glsl */ `
        /* Each plate was painted on its own day; along the ship some parts are kept bright and some are left. */
        float roughnessFactor = look.x + (vTone.x - .5) * .14 + (story.z - .5) * .34 + (g.z - .5) * .36 * (1. - afar * .6) + (a.w - .5) * .16;
        roughnessFactor = mix(roughnessFactor, .44 + (g.z - .5) * .3, chip); roughnessFactor = mix(roughnessFactor, .42 + g.w * .1, grease); roughnessFactor += primer * .2 + dirt * .25 + aged * .1 - baked * .06; roughnessFactor = mix(roughnessFactor, .86, rust); roughnessFactor = mix(roughnessFactor, .5 + g.w * .4, max(stain * .7, char_));
        roughnessFactor = settle(clamp(mix(roughnessFactor, .92, soot), .33, 1.), .008 + .055 * afar);`)
      .replace("#include <metalnessmap_fragment>", "float metalnessFactor = max(look.y, chip) * (1. - smoothstep(.3, .9, dirt) * .3) * (1. - soot) * (1. - char_) * (1. - rust);")
      .replace("#include <normal_fragment_maps>", /* glsl */ `
        { vec3 dpx = dFdx(-vViewPosition), dpy = dFdy(-vViewPosition); vec2 dux = dFdx(tile), duy = dFdy(tile); float det = dux.x * duy.y - dux.y * duy.x;
          if (abs(det) > 1e-14) { vec3 T = (dpx * duy.y - dpy * dux.y) / det, B = (dpy * dux.x - dpx * duy.x) / det; vec2 n = ((a.xy * 2. - 1.) + (g.xy * 2. - 1.) * .55) * (1. - afar);
            /* No plate this size is flat: each is pulled a little by its frames, and the light slides over it. */
            if (vPlate.z > 12.) { vec2 w = vPlate.xy * vec2(.085, .13) + vTone.xy * 40.; n += vec2(sin(w.x + sin(w.y) * .8) + .5 * sin(w.x * 2.3 + w.y), sin(w.y + cos(w.x) * .7) + .5 * sin(w.y * 2.1 - w.x)) * .016; }
            normal = normalize(normal * sqrt(max(.05, 1. - dot(n, n))) + normalize(T) * n.x + normalize(B) * n.y); } }`)
      .replace("#include <aomap_fragment>", MIRROR)
      .replace("#include <emissivemap_fragment>", /* glsl */ `
        float crack = fbm(vHull * 40. / uLen + 3.);
        if (hot > 0.) totalEmissiveRadiance += burn(hot * (.35 + crack)) * .5;
        /* Radiators run hottest at the root (tone.z) and cool toward the tip: a dull cherry, never bright. */
        if (kind > 3.5 && kind < 4.5) totalEmissiveRadiance += vec3(1.25, .2, .035) * pow(vTone.z * (.7 + .6 * mid.x), 3.) * .34 * a.z * uPower * (1. - soot);
        if (uBroke < 1e8) { float age = max(0., uT - uBroke), cool = .05 + .95 * exp(-age * .34);
          float end = smoothstep(uLen * .03, 0., keep); totalEmissiveRadiance += burn(end * cool * (crack * 1.9 - .25)) * .3; diffuseColor.rgb *= 1. - smoothstep(uLen * .14, 0., keep) * .8;
          if (!gl_FrontFacing) { float deck = step(.72, fract(vHull.y / 13.)) + step(.8, fract(vHull.x / 17.)); diffuseColor.rgb = vec3(.03);
            totalEmissiveRadiance += burn(smoothstep(uLen * .22, 0., keep) * cool * (crack * 1.7 - .35) * (.8 + .2 * sin(uT * 9. + vHull.x * .1))) * (.35 + .4 * min(1., deck)); } }
        else if (!gl_FrontFacing) diffuseColor.rgb *= .25;`);
  };
  m.customProgramCacheKey = () => `film-ship-solid-${side}`;
  return m;
}

/** Everything lit is drawn as it is: no sun on it. */
const lit = (u: Skin, own: Record<string, THREE.IUniform>, vertex: string, fragment: string, more: THREE.ShaderMaterialParameters = {}) => new THREE.ShaderMaterial({
  uniforms: { ...u, ...own }, side: THREE.DoubleSide, ...more,
  vertexShader: `attribute vec4 aSize, aTone; uniform mat4 uToHull; varying vec3 vHull; varying vec4 vPlate, vTone; void main(){ vec3 transformed = position; ${TO_HULL} vPlate = vec4(uv, aSize.xy * .01); vTone = aTone; gl_Position = projectionMatrix * modelViewMatrix * vec4(transformed, 1.); ${vertex} }`,
  fragmentShader: `${TORN}\nvarying vec4 vPlate, vTone; uniform vec3 uFire, uTheirs; void main(){ ${CLIP} vec3 col = vec3(0.); float alpha = 1.; ${fragment} gl_FragColor = vec4(col, alpha); }`,
});
/** A ship's power, 0 to 1, as her lamps show it: only a dying one flickers. */
const LAMPS = "max(.015, uPower * (uPower > .17 ? 1. : mix(.35, 1., step(.45, fract(sin(floor(uT * 7.)) * 43758.5)))))";

const LIGHTS: { readonly [L in Lit]: (u: Skin, side: Side) => THREE.Material } = {
  // A row of ports: each its own window near by, one even line of light once they are too small to tell apart.
  port: (u) => lit(u, {}, "", /* glsl */ `
    float w = vPlate.x / 3.6 + floor(vTone.x * 255.) * 13., c = floor(w), f = fract(w), px = fwidth(w), sharp = clamp(1.5 - px * 1.7, 0., 1.), tall = vPlate.y / max(.01, vPlate.w);
    float room = floor(w / 5.), on = step(.44, h13(vec3(room, 7., vTone.y * 91.))) * step(.16, h13(vec3(c, 3., vTone.y * 57.))), pane = smoothstep(.2, .2 + px + .03, f) * smoothstep(.8, .8 - px - .03, f) * smoothstep(.1, .22, tall) * smoothstep(.9, .78, tall);
    float dying = uPower >= .99 ? 1. : uPower > .17 ? step(h13(vec3(c, 11., 1.)), .35 + uPower) : step(h13(vec3(c, 11., 1.)), uPower) * step(.3, fract(sin(floor(uT * 17.) * 12.9 + c) * 43.));
    float soot, hot, hole; hurt(soot, hot, hole); vec3 warm = mix(uWindow, vec3(.8, .92, 1.1), step(.84, h13(vec3(room, 5., 2.)))) * (.35 + .9 * h13(vec3(c, 1., 4.)));
    col = vec3(.012, .014, .017) + mix(uWindow * .13, warm * on * pane * 2.1, sharp) * dying * cabins() * (1. - soot) * mix(1., .3, smoothstep(.35, 1.6, fwidth(tall)));`),
  // A lamp: never drawn narrower than a pixel and a half, only dimmer, so that a row of them far off doesn't twinkle.
  lamp: (u) => lit(u, {}, /* glsl */ `
    { vec4 at = modelViewMatrix * vec4(position, 1.); float r = aSize.x * .01 * length(modelMatrix[0].xyz), least = -at.z / projectionMatrix[1][1] / 540. * .8, wide = max(r, least); at.xy += uv * wide * 1.6; vPlate = vec4(uv * 1.6, r * r / (wide * wide), 0.); gl_Position = projectionMatrix * at; }`,
    /* glsl */ `float d = length(vPlate.xy); alpha = 0.; col = vec3(.9, .96, 1.1) * (smoothstep(1., .55, d) * 6. + smoothstep(1.6, .3, d) * .5) * vPlate.z * smoothstep(.01, .35, vPlate.z) * ${LAMPS};`, { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor }),
  // The light in a drive: hot at the back behind its vanes, and on the walls less toward the lip (tone.w runs from 0 at the back to 1 there). Shut down there is none.
  throat: (u, side) => lit(u, { uFire: { value: new THREE.Color(side === "navy" ? NAVY_FIRE : RIM_FIRE) }, uTheirs: { value: new THREE.Color(NAVY_FIRE) } }, "", /* glsl */ `
    float burnt = sqrt(uDrive), d = vTone.w, spoke = abs(fract(vPlate.x / 6.283 * .5) - .5); alpha = 0.;
    float back = (.35 + 1.5 * (1. - d) * (1. - d)) * (.93 + .07 * sin(uT * 5. + vHull.z)), wall = pow(max(0., 1. - d), 2.2) * .5 + .012;
    /* A stolen drive (heat .25 on its walls, .75 at its back): the fire it was built for still runs down the walls, and theirs burns in the middle. */
    float z = vTone.z; bool forced = z > .12 && z < .88; vec3 fire = forced && z < .5 ? uTheirs * vec3(.5, .8, 1.3) : uFire * (forced ? .8 : 1.);
    col = fire * 7. * burnt * (z > .5 ? back : wall) * ${LAMPS};`, { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor }),
  bay: (u) => lit(u, {}, "", `col = vec3(1.6, 1.32, .98) * ${LAMPS};`),
  sign: (u) => stencil(u, tiles().signs, 0xd4dae0), mark: (u) => stencil(u, (key ??= brushed()), 0x9a907a),
};
/** Paint laid over the plates through a stencil or with a brush: it goes when the plate under it does. */
function stencil(u: Skin, map: THREE.Texture, color: number): THREE.Material {
    const m = new THREE.MeshStandardMaterial({ map, transparent: true, color, roughness: 0.6, metalness: 0.05, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, depthWrite: false });
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, u);
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vHull; uniform mat4 uToHull;").replace("#include <project_vertex>", `#include <project_vertex>\n${TO_HULL}`);
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", `#include <common>\n${TORN}`).replace("#include <clipping_planes_fragment>", `#include <clipping_planes_fragment>\n${CLIP}`).replace("#include <color_fragment>", "#include <color_fragment>\n{ float soot, hot, hole; hurt(soot, hot, hole); diffuseColor.a *= 1. - soot; }");
    };
    m.customProgramCacheKey = () => "film-ship-sign"; return m;
}

/** New materials for one piece of a ship, by what each mesh is made of. The textures in them are shared: throw the materials away, keep those. */
export function coats(u: Skin, side: Side, burns: THREE.Vector4[]): (made: "solid" | Lit) => THREE.Material {
  const had = new Map<"solid" | Lit, THREE.Material>();
  return (c) => { let m = had.get(c); if (!m) had.set(c, (m = c === "solid" ? solid(u, side, burns) : LIGHTS[c](u, side))); return m; };
}

/** What `guns.ts` lays is made of: steel that has been out for years. The navy's has a little rust at the joints, and burns
 *  where plasma has leaked and been patched; the Liberation's is rust with good steel under it. Muzzles are cooked blue. New for each gun, since each has its own `charge`: 0
 *  dark, 1 lit from its breech to its mouth, stage by stage (`firing.ts`). */
/** What each side's drives burn. */
const NAVY_FIRE = 0x9fd4ff, RIM_FIRE = 0xff8a30;
export function gunSkin(side: Side): { material: THREE.MeshStandardMaterial; charge: { value: number } } {
  const navy = side === "navy", m = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide }), charge = { value: 0 }, tint = new THREE.Color(), rgb = (hex: number) => { tint.setHex(hex); return `vec3(${[tint.r, tint.g, tint.b].map((x) => x.toFixed(4)).join(",")})`; };
  const paint: { readonly [C in Solid]: number } = navy ? { armour: 0x5e6262, band: 0x2a3650, dark: 0x2a2b2d, metal: 0x74736f, radiator: 0x1b1a19, burn: 0x7c756c, works: 0x292a2b, frame: 0x2a2b2d, weld: 0x74736f, primer: 0x541210, haze: 0x5e6262, olive: 0x5e6262 } : { armour: 0x5d4a3d, band: 0x596046, dark: 0x2f2621, metal: 0x8f8270, radiator: 0x1b1613, burn: 0x7a6958, works: 0x2f2621, frame: 0x2f2621, weld: 0x8f8270, primer: 0x641512, haze: 0x56616d, olive: 0x596046 };
  m.onBeforeCompile = (sh) => {
    const t = tiles(); Object.assign(sh.uniforms, { tA: { value: t.armour[0] }, tB: { value: t.armour[1] }, tE: { value: t.worked }, uCharge: charge });
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute vec4 aSize, aTone; varying vec4 vPlate, vTone; varying float vCoat; varying vec3 vAt, vUp;").replace("#include <project_vertex>", "#include <project_vertex>\nvUp = normalMatrix * vec3(0., 1., 0.); vPlate = vec4(uv, aSize.xy * .01); vTone = aTone; vCoat = aSize.z; vAt = position;");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", /* glsl */ `#include <common>
      uniform sampler2D tA, tB, tE; uniform float uCharge; varying vec4 vPlate, vTone; varying float vCoat; varying vec3 vAt, vUp; vec3 lay = vec3(1., 0., 0.);
      ${SHINE}
      vec3 paintOf(float c){ ${SOLID.map((c, i) => (i === SOLID.length - 1 ? `return ${rgb(paint[c])};` : `if (c < ${i}.5) return ${rgb(paint[c])};`)).join(" ")} }`)
      .replace("#include <color_fragment>", /* glsl */ `#include <color_fragment>
        vec2 tile = (vPlate.xy + floor(vTone.xy * 255.) * vec2(3.13, 5.7)) / 30.; vec4 a = texture2D(tA, tile), b = texture2D(tB, tile), mid = texture2D(tB, vAt.xz / 130. + vAt.y / 90.), grit = texture2D(tB, tile * 5.3), g = texture2D(tE, tile * .62 + .3);
        float px = max(length(dFdx(vPlate.xy)), length(dFdy(vPlate.xy))), edge = vPlate.z <= 0. ? 9. : min(min(vPlate.x, vPlate.z - vPlate.x), min(vPlate.y, vPlate.w - vPlate.y)), afar = smoothstep(.4, 2.4, px);
        bool bare = (vCoat > 2.5 && vCoat < 3.5) || (vCoat > 4.5 && vCoat < 5.5), steel = vCoat > 2.5 && vCoat < 3.5, coil = vCoat > 3.5 && vCoat < 4.5;
        /* Rust: thick by the seams, thin and in runs on the flat, less on what is rubbed or oiled. */
        float run = texture2D(tB, vec2(tile.x * 2.2, tile.y * .16) + .3).y, rust = smoothstep(${navy ? ".56, .95" : ".44, .92"}, b.y * .42 + mid.y * .4 + run * .28 + smoothstep(1.4, 0., edge) * .2 + (vTone.y - .5) * .16) * (steel ? ${navy ? ".3" : ".45"} : coil ? 0. : ${navy ? ".66" : ".74"});
        float flake = smoothstep(.55 + px, 0., edge) * .6 + (g.w - .5) * .7 + (grit.y - .5) * .35, rub = coil || bare ? 0. : smoothstep(.44, .72 + px * .3, flake) * (1. - afar * .7) * (1. - rust * .6), grease = coil || bare ? 0. : smoothstep(.58, .74, (1. - g.z) * .6 + (1. - mid.x) * .42) * .85 * (1. - rust);
        /* Rust doesn't last where a muzzle gets this hot. */
        float baked = coil ? 0. : clamp(vTone.z * 1.25 - .1 + (mid.x - .5) * .4 + (grit.y - .5) * .3 * vTone.z, 0., 1.); rust *= 1. - smoothstep(.05, .4, baked);
        vec3 ore = mix(vec3(.07, .032, .019), vec3(.2, .088, .038), clamp(grit.y * .8 + b.x * .5 - .15, 0., 1.));
        vec3 paint = paintOf(vCoat) * (.8 + b.x * .3 + vTone.x * .14);
        /* Plates that were burnt through have been changed: some in primer, some in newer paint. */
        if (vCoat < .5) paint = vTone.y > .9 ? vec3(.2, .185, .16) : vTone.y > .8 ? paint * vec3(.72, .8, .95) : paint;
        /* Where it has leaked: burns in rings, straw outside, then violet and blue, then charred through. */
        vec3 lq = vAt / 38. + .37, li = floor(lq), lh = fract(sin(vec3(dot(li, vec3(12.9, 78.2, 37.7)), dot(li, vec3(39.3, 11.1, 83.1)), dot(li, vec3(73.1, 52.2, 9.1)))) * 43758.5); vec3 lo = fract(lq) - .5 - (lh - .5) * .25; float ll = length(lo * vec3(.7, .85, .85)) / (.25 + .17 * lh.y) * (1. + (g.z - .5) * .7 + (mid.y - .5) * .6), leak = coil || lh.x < .42 ? 0. : exp(-ll * ll * 1.05) * smoothstep(.5, .36, max(max(abs(fract(lq.x) - .5), abs(fract(lq.y) - .5)), abs(fract(lq.z) - .5))), char_ = smoothstep(.3, 1., leak) * .9;
        paint = mix(paint, ore, rust); paint = mix(paint, vec3(.4, .39, .37) * (.75 + g.z * .4), rub); paint *= 1. - grease * .35;
        float grime = clamp(b.z * .5 + mid.z * .55 - .1, 0., 1.); paint = mix(paint, vec3(.03, .027, .024), grime * .42);
        paint = mix(paint, mix(vec3(.46, .34, .19), mix(vec3(.3, .2, .25), vec3(.16, .21, .33), smoothstep(.5, .85, baked)), smoothstep(.2, .55, baked)) * (.5 + b.x * .7), smoothstep(.1, .55, baked) * .8);
        paint = mix(paint, mix(vec3(.2, .14, .07), mix(vec3(.11, .075, .1), vec3(.055, .075, .125), smoothstep(.35, .75, leak)), smoothstep(.12, .5, leak)) * (.6 + b.x * .6), smoothstep(.02, .45, leak) * .62); paint = mix(paint, vec3(.03, .028, .028) * (.6 + g.w), char_ * .85);
        float cave = a.z * vTone.w; diffuseColor.rgb = paint * mix(.35, 1., cave);`)
      .replace("#include <roughnessmap_fragment>", /* glsl */ `
        float roughnessFactor = (bare ? .48 : .54) + (a.w - .5) * .2 + (g.z - .5) * .4 + (vTone.x - .5) * .12;
        roughnessFactor = mix(roughnessFactor, .42 + (g.z - .5) * .3, rub); roughnessFactor = mix(roughnessFactor, .36 + g.w * .08, grease); roughnessFactor = mix(roughnessFactor, .88, rust) + grime * .16 - baked * .06; roughnessFactor = mix(roughnessFactor, .86, char_);
        roughnessFactor = settle(clamp(roughnessFactor, .28, 1.), .006 + .045 * afar);`)
      .replace("#include <metalnessmap_fragment>", "float metalnessFactor = max(bare ? 1. : 0., rub) * (1. - smoothstep(.15, .6, rust)) * (1. - smoothstep(.45, .95, grime) * .3) * (1. - char_);")
      .replace("#include <normal_fragment_maps>", /* glsl */ `
        { vec3 dpx = dFdx(-vViewPosition), dpy = dFdy(-vViewPosition); vec2 dux = dFdx(tile), duy = dFdy(tile); float det = dux.x * duy.y - dux.y * duy.x;
          if (abs(det) > 1e-14) { vec3 T = (dpx * duy.y - dpy * dux.y) / det, B = (dpy * dux.x - dpx * duy.x) / det; vec2 n = ((a.xy * 2. - 1.) * .8 + (g.xy * 2. - 1.) * .7 + (texture2D(tA, tile * 5.3).xy * 2. - 1.) * .3 * (.3 + rust)) * (1. - afar); lay = normalize(T); normal = normalize(normal * sqrt(max(.05, 1. - dot(n, n))) + normalize(T) * n.x + normalize(B) * n.y); } }`)
      /* Turned and rolled steel pulls what it mirrors into a streak across the grain. And a gun stands on a sunlit deck: that lights it from below, and is what its underside mirrors. */
      .replace("#include <lights_fragment_maps>", /* glsl */ `#include <lights_fragment_maps>
        #ifdef USE_ENVMAP
        if (steel) { vec3 bent = normalize(mix(normal, normalize(cross(cross(lay, geometryViewDir), lay)), .55)); radiance = getIBLRadiance(geometryViewDir, bent, material.roughness); }
        #endif
        #if NUM_DIR_LIGHTS > 0
        { vec3 up = normalize(vUp), deck = directionalLights[0].color * max(0., dot(directionalLights[0].direction, up)) * vec3(.17, .185, .2) * RECIPROCAL_PI * .7; float low = .5 - .5 * dot(normal, up);
          irradiance += PI * deck * low * low; radiance = mix(radiance, deck, smoothstep(.12, -.4, dot(reflect(-geometryViewDir, normal), up)) * .9); }
        #endif`)
      .replace("#include <aomap_fragment>", MIRROR)
      /* The stage that is catching now burns whitest; the ones behind it hold steady. */
      .replace("#include <emissivemap_fragment>", `if (coil && uCharge > 0.) { float on = smoothstep(vTone.z - .1, vTone.z + .02, uCharge), front = exp(-pow((uCharge - vTone.z) * 9., 2.)); totalEmissiveRadiance += (${navy ? "vec3(.3, .62, 1.5)" : "vec3(1.5, .55, .14)"} * on * 2.2 + vec3(1., 1., 1.1) * front * 3.) * (.7 + .5 * b.x); }`);
  };
  m.customProgramCacheKey = () => `film-gun-skin-${side}`;
  return { material: m, charge };
}

/** What the guns are made of: their own vertex colours for paint, with our wear, grime and seams over it. They have no
 *  plate coordinates, so it goes by where on the gun a point is. One for each side; theirs is rusty. */
export function gunMetal(side: Side): THREE.MeshStandardMaterial {
  const rust = side !== "navy", m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.35 });
  m.onBeforeCompile = (sh) => {
    const [a, b] = tiles().armour; sh.uniforms["tA"] = { value: a }; sh.uniforms["tB"] = { value: b };
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec2 vM; varying vec3 vT, vB;").replace("#include <beginnormal_vertex>", /* glsl */ `#include <beginnormal_vertex>
      { vec3 n = abs(normal); bool up = n.y > max(n.x, n.z), end = !up && n.x > n.z; vM = up ? position.xz : end ? position.zy : position.xy; vT = normalMatrix * (end ? vec3(0., 0., 1.) : vec3(1., 0., 0.)); vB = normalMatrix * (up ? vec3(0., 0., 1.) : vec3(0., 1., 0.)); }`);
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nuniform sampler2D tA, tB; varying vec2 vM; varying vec3 vT, vB;")
      .replace("#include <color_fragment>", /* glsl */ `#include <color_fragment>
        vec4 a = texture2D(tA, vM / 40. + .3), b = texture2D(tB, vM / 40. + .3), mid = texture2D(tB, vM / 170. + .7);
        float worn = smoothstep(.66, .8, b.y * .75 + mid.y * .35), dirt = clamp(b.z * .5 + mid.z * .7 - .2, 0., 1.);
        diffuseColor.rgb *= .86 + b.x * .28; diffuseColor.rgb = mix(diffuseColor.rgb, ${rust ? "vec3(.3, .13, .055) * (.6 + b.x * .8)" : "vec3(.3, .31, .325)"}, worn * .55); diffuseColor.rgb *= (1. - dirt * .5) * mix(.45, 1., a.z);`)
      .replace("#include <roughnessmap_fragment>", `float roughnessFactor = clamp(roughness + (a.w - .5) * .6 + dirt * .25 ${rust ? "+ worn * .3" : "- worn * .1"}, .22, 1.);`)
      .replace("#include <metalnessmap_fragment>", `float metalnessFactor = clamp(mix(metalness, ${rust ? ".1" : ".9"}, worn) - dirt * .2, 0., 1.);`)
      .replace("#include <normal_fragment_maps>", "{ vec2 n = a.xy * 2. - 1.; normal = normalize(normal * sqrt(max(.05, 1. - dot(n, n))) + normalize(vT) * n.x + normalize(vB) * n.y); }");
  };
  m.customProgramCacheKey = () => `film-gun-${rust ? "rim" : "navy"}`;
  return m;
}

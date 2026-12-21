// What both of Tape 1's sets are built from: seeded noise, drawn textures, a limb that bends, soft light and dust.
import * as THREE from "three";

export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
export const ease = (v: number) => { const k = clamp01(v); return k * k * (3 - 2 * k); };
export const mix = (a: number, b: number, k: number) => a + (b - a) * k;
/** 0 outside [from, to], 1 inside, `fade` seconds to get there and back: a gesture's place in the scene's clock. */
export const during = (t: number, from: number, to: number, fade = 0.35) => ease((t - from) / fade) * (1 - ease((t - to) / fade));
/** The same numbers every time: the set never differs between two plays. */
export function dice(seed: number) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
/** Smooth noise that never repeats soon: a hand's tremor, a drifting head. */
export const wander = (t: number, k: number) => (Math.sin(t * 1.13 + k * 7.1) + Math.sin(t * 0.71 + k * 3.7) + Math.sin(t * 1.93 + k * 1.3) * 0.5) / 2.5;

/** A picture drawn once on a canvas. */
export function drawn(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, colour = true) {
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  draw(c.getContext("2d")!);
  const t = new THREE.CanvasTexture(c);
  if (colour) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
  return t;
}
/** Speckle over `base` (0..255), blotches down to grain: skin, bark and worn metal read it as bumps. */
export const speckle = (seed: number, base: number, amount: number, stretch = 1) => drawn(256, 256, (g) => {
  const r = dice(seed);
  g.fillStyle = `rgb(${base},${base},${base})`; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2600; i++) {
    const s = 1 + r() ** 4 * 26, v = r() > 0.5 ? 255 : 0;
    g.fillStyle = `rgba(${v},${v},${v},${(amount * (0.3 + r())) / (1 + s * 0.35)})`;
    g.beginPath(); g.ellipse(r() * 256, r() * 256, s, s * stretch, 0, 0, 7); g.fill();
  }
}, false);
/** A grey's skin: liver spots, veins and freckles, pale enough to multiply over any colour. */
export const mottled = () => drawn(256, 256, (g) => {
  const r = dice(83); g.fillStyle = "#e6ebe4"; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 260; i++) { const s = 2 + r() ** 3 * 26; g.fillStyle = `rgba(${r() > 0.4 ? "70,92,84" : "150,120,112"},${0.05 + r() * 0.13})`; g.beginPath(); g.ellipse(r() * 256, r() * 256, s, s * (0.5 + r() * 0.5), r() * 3, 0, 7); g.fill(); }
  g.strokeStyle = "rgba(60,96,100,0.16)"; for (let i = 0; i < 26; i++) { let x = r() * 256, y = r() * 256, a = r() * 7; g.lineWidth = 0.6 + r() * 1.2; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 9; k++) { a += (r() - 0.5) * 1.3; x += Math.cos(a) * 9; y += Math.sin(a) * 9; g.lineTo(x, y); } g.stroke(); }
});
/** A round soft spot of light. */
export const spot = () => drawn(64, 64, (g) => {
  const d = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  d.addColorStop(0, "rgba(255,255,255,1)"); d.addColorStop(0.35, "rgba(255,255,255,0.38)"); d.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = d; g.fillRect(0, 0, 64, 64);
});
export function glow(map: THREE.Texture, colour: number, size: number, opacity: number) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, color: colour, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
  s.scale.setScalar(size);
  return s;
}
export const mesh = (g: THREE.BufferGeometry, m: THREE.Material, p?: THREE.Vector3) => { const o = new THREE.Mesh(g, m); if (p) o.position.copy(p); return o; };
/** A tube along points that stay put. */
export const wire = (pts: THREE.Vector3[], r: number, m: THREE.Material, closed = false, n = 40) => new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, closed), n, r, 7, closed), m);

/** Folds in cloth, about -0.5..1: sharp crests that run round a limb, bunched at its bend and at its far end.
 *  `s` is 0..1 along it, `h` the angle round it. */
function crease(s: number, h: number) {
  const bunch = 0.35 + Math.exp(-(((s - 0.5) / 0.14) ** 2)) + 0.8 * Math.exp(-(((s - 0.93) / 0.1) ** 2));
  return bunch * (0.6 * (1 - Math.abs(Math.sin(s * 26 + 1.1 * Math.sin(h + 0.7)))) + 0.4 * (1 - Math.abs(Math.sin(s * 41 - 1.4 * Math.sin(h * 2 + s * 5)))) - 0.45) * (0.65 + 0.35 * Math.sin(h + s * 18));
}
/** An arm, a leg or a sleeve: a tube through three joints, bent afresh each frame, `radii` along it. `folds` (m) is
 *  how deep its cloth creases: 0 is skin. */
export class Limb {
  readonly mesh: THREE.Mesh;
  private readonly pos: THREE.BufferAttribute; private readonly nor: THREE.BufferAttribute;
  private readonly curve = new THREE.CatmullRomCurve3([V(), V(), V(), V(), V()], false, "centripetal");
  constructor(mat: THREE.Material, private readonly radii: readonly number[], private readonly rings = 16, private readonly round = 12, private readonly folds = 0) {
    const g = new THREE.BufferGeometry(), n = (rings + 1) * (round + 1), uv = new Float32Array(n * 2), idx: number[] = [];
    this.pos = new THREE.BufferAttribute(new Float32Array(n * 3), 3); this.nor = new THREE.BufferAttribute(new Float32Array(n * 3), 3);
    for (let i = 0, k = 0; i <= rings; i++) for (let j = 0; j <= round; j++, k++) {
      uv[k * 2] = j / round; uv[k * 2 + 1] = (i / rings) * 2;
      if (i < rings && j < round) { const a = k, b = k + round + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
    }
    g.setAttribute("position", this.pos); g.setAttribute("normal", this.nor); g.setAttribute("uv", new THREE.BufferAttribute(uv, 2)); g.setIndex(idx);
    this.mesh = new THREE.Mesh(g, mat); this.mesh.frustumCulled = false;
  }
  bend(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3) {
    const p = this.curve.points;
    p[0]!.copy(a); p[1]!.lerpVectors(a, b, 0.55); p[2]!.copy(b); p[3]!.lerpVectors(b, c, 0.45); p[4]!.copy(c);
    const at = V(), next = V(), dir = V(), side = V(), up = V(), hint = Math.abs(a.y - c.y) > a.distanceTo(c) * 0.9 ? V(0, 0, 1) : V(0, 1, 0);
    const long = a.distanceTo(b) + b.distanceTo(c);
    for (let i = 0, k = 0; i <= this.rings; i++) {
      const s = i / this.rings, f = s * (this.radii.length - 1), r0 = this.radii[Math.floor(f)]!, r1 = this.radii[Math.min(this.radii.length - 1, Math.floor(f) + 1)]!, r = mix(r0, r1, ease(f % 1));
      this.curve.getPoint(Math.min(s, 0.999), at); this.curve.getPoint(Math.min(s, 0.999) + 0.001, next);
      dir.subVectors(next, at).normalize(); side.crossVectors(dir, hint).normalize(); up.crossVectors(side, dir);
      for (let j = 0; j <= this.round; j++, k++) {
        const h = (j / this.round) * Math.PI * 2, x = Math.cos(h), y = Math.sin(h), nx = side.x * x + up.x * y, ny = side.y * x + up.y * y, nz = side.z * x + up.z * y;
        if (!this.folds) { this.nor.setXYZ(k, nx, ny, nz); this.pos.setXYZ(k, at.x + nx * r, at.y + ny * r, at.z + nz * r); continue; }
        // a fold moves the cloth out, and tips its face by how fast it does so along the limb and round it
        const f = crease(s, h), out = r + this.folds * f, along = (this.folds * (crease(s + 0.004, h) - f)) / (0.004 * long), about = (this.folds * (crease(s, h + 0.04) - f)) / (0.04 * out);
        this.nor.setXYZ(k, nx - dir.x * along - (up.x * x - side.x * y) * about, ny - dir.y * along - (up.y * x - side.y * y) * about, nz - dir.z * along - (up.z * x - side.z * y) * about);
        this.pos.setXYZ(k, at.x + nx * out, at.y + ny * out, at.z + nz * out);
      }
    }
    this.pos.needsUpdate = this.nor.needsUpdate = true;
  }
}

/** Light you can see in the air: a cone `length` down its own -y, bright at its source, soft at its edges, with
 *  streaks running along it (`flow` metres a second, up is positive). */
export function shaft(top: number, bottom: number, length: number, colour: number, flow = 0) {
  const u = { uTime: { value: 0 }, uPower: { value: 1 }, uColor: { value: new THREE.Color(colour) }, uFlow: { value: flow }, uLen: { value: length } };
  const g = new THREE.CylinderGeometry(top, bottom, length, 48, 1, true); g.translate(0, -length / 2, 0);
  const m = new THREE.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    vertexShader: `#include <common>
      #include <logdepthbuf_pars_vertex>
      varying vec2 vUv; varying vec3 vN; varying vec3 vE;
      void main() { vUv = uv; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalMatrix * normal; vE = -mv.xyz; gl_Position = projectionMatrix * mv;
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: `#include <common>
      #include <logdepthbuf_pars_fragment>
      varying vec2 vUv; varying vec3 vN; varying vec3 vE; uniform float uTime, uPower, uFlow, uLen; uniform vec3 uColor;
      float h(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
      float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
      void main() {
        #include <logdepthbuf_fragment>
        float edge = pow(abs(dot(normalize(vN), normalize(vE))), 1.7), a = vUv.x * 28.0, y = vUv.y * uLen - uTime * uFlow;
        float streak = 0.6 + 0.4 * n(vec2(a, y * 0.35)) + 0.35 * n(vec2(a * 2.5, y * 1.6)) * step(0.001, abs(uFlow));
        float fall = mix(0.22, 1.0, pow(max(vUv.y, 0.0), 1.6)) * smoothstep(0.0, 0.12, vUv.y);
        gl_FragColor = vec4(uColor * edge * streak * fall * uPower, 1.0);
      }` });
  return { mesh: new THREE.Mesh(g, m), u };
}

/** Motes hanging or streaming in the light: `move` says where each one is at a time. */
export function motes(count: number, map: THREE.Texture, colour: number, size: number, opacity: number, move: (i: number, t: number, out: THREE.Vector3) => void) {
  const g = new THREE.BufferGeometry(), pos = new THREE.BufferAttribute(new Float32Array(count * 3), 3), v = V();
  g.setAttribute("position", pos);
  const mat = new THREE.PointsMaterial({ map, color: colour, size, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  const points = new THREE.Points(g, mat); points.frustumCulled = false;
  return { points, mat, step(t: number) { for (let i = 0; i < count; i++) { move(i, t, v); pos.setXYZ(i, v.x, v.y, v.z); } pos.needsUpdate = true; } };
}

/** Frees everything a set put on the GPU. The shared environment map is the page's: a material only reads it off the scene. */
export function strike(root: THREE.Object3D) {
  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh || o instanceof THREE.Points || o instanceof THREE.Sprite)) return;
    if (!(o instanceof THREE.Sprite)) o.geometry.dispose(); // every sprite shares three's one quad
    const all: THREE.Material[] = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of all) {
      for (const v of Object.values(m)) if (v instanceof THREE.Texture) v.dispose();
      m.dispose();
    }
  });
}

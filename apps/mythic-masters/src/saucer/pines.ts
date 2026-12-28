// Tape 1, the second half: flat on your back in the pines at night. Ferns and a trunk almost on the lens, the two greys
// leaning over you with the saucer's light behind them, and the saucer itself over the clearing: a seamed hull, a ring
// of lights going round, a hatch and a beam with dust going up it. They leave in it; the Book falls out of it onto
// your chest; and when you open your eyes again it is dawn and it has something to say.
import * as THREE from "three";
import { mergeGeometries, toCreasedNormals } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { clasp, type Grey, HANDS, layered, makeGrey, makeHand, STRIDE } from "./grey.ts";
import { clamp01, dice, drawn, during, ease, glow, Limb, mesh, mix, motes, mottled, shaft, speckle, spot, V, wander } from "./kit.ts";
import { blinking, type Cue, HUMAN, type Lens, makeBook, orderForm, type Place, receipt, yours } from "./things.ts";

/** Where the saucer hangs, and where its beam meets the ground. */
const HOVER = V(0, 9.6, -6.4), FOOT = V(0, 0, -2.7);
/** The Book leaves the beam, and lands; you are out again a moment later, and wake at dawn. */
const DROPS = 35.05, LANDS = 36.1, WAKES = 36.6;
const CHEST = V(0, 0.262, -0.5);
/** While the other grey says "big ones, hairy ones, spooky ones", the only seconds of the tape not through your eyes: from
 * the trees, over the shoulder of one of them. */
const WATCHED = [21.15, 23.55] as const, HIDE = V(4.3, 1.75, 3.5);

/** One pine bough on a card: a stem, the twigs off it, and a tuft of long needles every few inches along each. */
const BOUGH = [1024, 512] as const;
const bough = () => drawn(...BOUGH, (g) => {
  const r = dice(31), [W, H] = BOUGH, mid = (k: number) => H / 2 + 22 * Math.sin(k * 5) * k; g.lineCap = "round";
  const tuft = (x: number, y: number, a: number, len: number) => {
    for (let i = 0; i < 40; i++) {
      const b = a + (r() - 0.5) * 2.5, l = len * (0.6 + r() * 0.5), bow = (r() - 0.5) * 7; g.strokeStyle = `hsl(${98 + r() * 50},${13 + r() * 15}%,${18 + (i / 40) * 28 + r() * 12}%)`; g.lineWidth = 1.4 + r() * 1.0;
      g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(b) * l * 0.5 - Math.sin(b) * bow, y + Math.sin(b) * l * 0.5 + Math.cos(b) * bow, x + Math.cos(b) * l, y + Math.sin(b) * l); g.stroke();
    }
  };
  const wood = (x: number, y: number, a: number, long: number, w: number) => { g.strokeStyle = "#4a3826"; g.lineWidth = w; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * long, y + Math.sin(a) * long); g.stroke(); };
  for (let k = 0; k < 0.94; k += 0.02) { const x = k * W, y = mid(k); wood(x, y, Math.atan2(mid(k + 0.02) - y, 0.02 * W), 0.02 * W + 1, 9 * (1 - k) + 2); }
  for (let i = 0; i < 17; i++) {
    const k = 0.1 + (i / 17) * 0.82, side = i % 2 ? 1 : -1, a = side * (0.62 + r() * 0.36), long = H * 0.44 * (1 - k * 0.62) * (0.72 + r() * 0.34), x = k * W, y = mid(k);
    wood(x, y, a, long, 3.2); for (let q = 0.3; q <= 1.01; q += 0.23) tuft(x + Math.cos(a) * long * q, y + Math.sin(a) * long * q, a, 46 - q * 6);
  }
  for (const k of [0.84, 0.9, 0.95]) tuft(k * W, mid(k), 0, 40);
});
/** Needles with light behind them: the outermost glow where the saucer is past them, and trees farther off go pale
 *  with the air between. `uGlow` how bright, `uFrom` where from, `uAir` the air's colour, `uHaze` how thick. */
function needleShade(m: THREE.MeshStandardMaterial) {
  const u = { uFrom: { value: HOVER.clone() }, uGlow: { value: new THREE.Color(0) }, uAir: { value: new THREE.Color().setRGB(0.045, 0.1, 0.115) }, uHaze: { value: 0 } };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vNeedle;").replace("#include <project_vertex>", "#include <project_vertex>\nvNeedle = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vNeedle; uniform vec3 uFrom, uGlow, uAir; uniform float uHaze;")
      // a smaller copy averages needles with the gaps between them: undo that in the colour, and keep them from thinning out
      .replace("#include <map_fragment>", `vec4 leaf = texture2D(map, vMapUv); leaf.rgb /= max(leaf.a, 0.06); vec2 tx = vMapUv * vec2(${BOUGH.map((n) => n.toFixed(1)).join(", ")});
        leaf.a = min(1.0, leaf.a * (1.0 + 0.24 * max(0.0, 0.5 * log2(max(dot(dFdx(tx), dFdx(tx)), dot(dFdy(tx), dFdy(tx))))))); diffuseColor *= leaf;`)
      .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
        vec3 toLight = uFrom - vNeedle; float past = pow(max(0.0, dot(normalize(vNeedle - cameraPosition), normalize(toLight))), 5.0), rim = 1.0 - smoothstep(0.12, 0.62, texture2D(map, vMapUv, 3.0).a);
        totalEmissiveRadiance += uGlow * (0.12 + rim) * past / (1.0 + 0.035 * dot(toLight, toLight));`)
      .replace("#include <fog_fragment>", "#include <fog_fragment>\ngl_FragColor.rgb = mix(gl_FragColor.rgb, uAir, uHaze * smoothstep(9.0, 24.0, distance(vNeedle, cameraPosition)));");
  };
  return u;
}
/** Pine needles, cones and twigs underfoot. */
const litter = () => drawn(512, 512, (g) => {
  const r = dice(44); g.fillStyle = "#4a3524"; g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 5200; i++) { const a = r() * 7, l = 6 + r() * 16, x = r() * 512, y = r() * 512; g.strokeStyle = `hsl(${22 + r() * 22},${30 + r() * 25}%,${14 + r() * 34}%)`; g.lineWidth = 0.8 + r(); g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); }
});
const plates = () => drawn(512, 256, (g) => {
  const r = dice(52); g.fillStyle = "#9a9a9a"; g.fillRect(0, 0, 512, 256);
  for (let i = 0; i < 26; i++) { const v = 118 + r() * 70; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(Math.floor(r() * 8) * 64, Math.floor(r() * 8) * 32, 64 * (1 + Math.floor(r() * 2)), 32); }
  g.strokeStyle = "#1c1c1c"; g.lineWidth = 2.5; for (let x = 0; x <= 512; x += 64) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 256); g.stroke(); } for (let y = 0; y <= 256; y += 32) { g.beginPath(); g.moveTo(0, y); g.lineTo(512, y); g.stroke(); }
  for (let i = 0; i < 90; i++) { g.fillStyle = r() > 0.5 ? "#2a2a2a" : "#d2d2d2"; g.fillRect(r() * 500, r() * 250, 3 + r() * 22, 2 + r() * 5); }
}, false);

/** The saucer's hull from the hatch's lip to the dome: [radius, height]. Steps and grooves, so light has edges to catch. */
const HULL = [[0.82, 0.3], [0.82, 0], [1.02, -0.06], [1.2, -0.06], [1.24, 0.05], [1.36, 0.05], [1.4, 0], [2.1, 0.14], [2.14, 0.26], [2.3, 0.28], [2.34, 0.18], [3.05, 0.36], [3.1, 0.52], [3.5, 0.6], [3.54, 0.44], [4.3, 0.82], [4.52, 1.02], [4.5, 1.12], [4.2, 1.26], [3.1, 1.6], [1.9, 1.95], [1.8, 2.3], [1.2, 2.75], [0, 2.9]] as const;
function makeSaucer(dot: THREE.Texture) {
  const root = new THREE.Group(), ship = new THREE.Group(), plate = plates(); plate.repeat.set(6, 3); root.add(ship);
  const metal = new THREE.MeshStandardMaterial({ color: 0x9aa6aa, metalness: 0.45, roughness: 0.42, bumpMap: plate, bumpScale: 6, roughnessMap: plate, envMapIntensity: 1.5, fog: false }), dark = new THREE.MeshStandardMaterial({ color: 0x76827f, metalness: 0.5, roughness: 0.55, bumpMap: plate, bumpScale: 3, fog: false });
  ship.add(mesh(toCreasedNormals(new THREE.LatheGeometry(HULL.map(([r, h]) => new THREE.Vector2(r, h)), 96), 0.35), metal));
  const r = dice(61), boxes = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), dark, 120), m = new THREE.Matrix4(), q = new THREE.Quaternion();
  for (let i = 0; i < 120; i++) { const ring = i % 3, a = r() * Math.PI * 2, rad = [1.72, 2.68, 3.95][ring]! + (r() - 0.5) * 0.4, h = [0.05, 0.25, 0.63][ring]!; boxes.setMatrixAt(i, m.compose(V(Math.cos(a) * rad, h, Math.sin(a) * rad), q.setFromAxisAngle(V(0, 1, 0), -a), V(0.08 + r() * 0.2, 0.05 + r() * 0.05, 0.05 + r() * 0.18))); }
  ship.add(boxes);
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2, strut = mesh(new THREE.BoxGeometry(2.9, 0.1, 0.12), metal, V(Math.cos(a) * 2.75, 0.33, Math.sin(a) * 2.75)); strut.rotation.set(0, -a, 0.215, "YXZ"); ship.add(strut); }
  // the ring of lights: every bulb its own brightness, a bright patch running round
  const N = 40, bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.105, 12, 8), new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false }), N), tint = new THREE.Color(), halos: THREE.Sprite[] = [];
  for (let i = 0; i < N; i++) { const a = (i / N) * Math.PI * 2; bulbs.setMatrixAt(i, m.makeTranslation(Math.cos(a) * 3.3, 0.54, Math.sin(a) * 3.3)); bulbs.setColorAt(i, tint.set(0xffffff)); if (i % 4 === 0) { const s = glow(dot, 0xffd9a0, 1.1, 0.3); s.position.set(Math.cos(a) * 3.3, 0.5, Math.sin(a) * 3.3); halos.push(s); ship.add(s); } }
  ship.add(bulbs);
  // the hatch: six leaves drawing back from a bright room
  const room = new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false }), floor = mesh(new THREE.CircleGeometry(0.82, 48), room, V(0, 0.22, 0)); floor.rotation.x = Math.PI / 2; root.add(floor);
  const leaves = Array.from({ length: 6 }, (_, i) => { const o = mesh(new THREE.CircleGeometry(0.84, 12, (i / 6) * Math.PI * 2, Math.PI / 3), new THREE.MeshStandardMaterial({ color: 0x59646a, metalness: 0.8, roughness: 0.35, side: THREE.DoubleSide, fog: false })); o.rotation.x = Math.PI / 2; root.add(o); return { o, a: ((i + 0.5) / 6) * Math.PI * 2 }; });
  const flood = glow(dot, 0xe4ffd0, 5.5, 0.4); flood.position.y = -0.3; root.add(flood);
  return { root, /** `open` the hatch, `rush` 0..1 how alarmed it is. */ set(now: number, open: number, rush: number, power: number) {
    ship.rotation.y = now * 0.16;
    for (let i = 0; i < N; i++) { const k = (((i / N) * 3 - now * mix(0.55, 2.2, rush)) % 1 + 1) % 1, v = 0.25 + 3.6 * k ** 5; bulbs.setColorAt(i, rush > 0.5 ? tint.setRGB(v * 1.5, v * 0.34, v * 0.14) : tint.setRGB(v * 1.25, v * 0.95, v * 0.55)); }
    if (bulbs.instanceColor) bulbs.instanceColor.needsUpdate = true;
    for (const h of halos) h.material.color.setHex(rush > 0.5 ? 0xff5a2a : 0xffd9a0);
    for (const l of leaves) l.o.position.set(Math.cos(l.a) * 0.72 * open, 0.03, Math.sin(l.a) * 0.72 * open);
    room.color.setRGB(1.5 + 2.4 * power, 1.9 + 2.6 * power, 1.3 + 1.8 * power); flood.material.opacity = 0.12 + 0.3 * open + 0.35 * power;
  } };
}

const heaven = () => new THREE.ShaderMaterial({ uniforms: { uDawn: { value: 0 } }, side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false,
  vertexShader: "varying vec3 vD; void main() { vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
  fragmentShader: `varying vec3 vD; uniform float uDawn; float h(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
    void main() { float y = clamp(vD.y, 0.0, 1.0); vec3 c = mix(vec3(0.03, 0.075, 0.1), vec3(0.006, 0.013, 0.034), pow(y, 0.5));
      vec3 g = vD * 130.0, i = floor(g); float s = h(i); c += vec3(0.8, 0.9, 1.0) * smoothstep(0.988, 1.0, s) * smoothstep(0.45, 0.05, length(fract(g) - 0.5)) * 1.7;
      c += vec3(0.05, 0.07, 0.1) * pow(max(0.0, dot(vD, normalize(vec3(-0.7, 0.75, -0.6)))), 5.0);
      vec3 d = mix(vec3(0.92, 0.6, 0.36), vec3(0.3, 0.45, 0.62), pow(y, 0.45)) + vec3(1.0, 0.55, 0.2) * pow(max(0.0, dot(vD, normalize(vec3(0.5, 0.14, -1.0)))), 7.0) * 0.9;
      gl_FragColor = vec4(mix(c, d, uDawn), 1.0); }` });

/** Your front, lying down: a rounded trunk whose plaid runs straight down it, pulled into folds across the belly. */
function front() {
  const g = new THREE.SphereGeometry(1, 96, 72), p = g.getAttribute("position"), uv = g.getAttribute("uv");
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) * 0.25, z = p.getZ(i) * 0.44, y = p.getY(i), fold = 1 - Math.abs(Math.sin(z * 34 + 2.2 * Math.sin(x * 9) + 1.3 * Math.sin(x * 23 + 1))), small = 1 - Math.abs(Math.sin(z * 71 - x * 26));
    p.setXYZ(i, x, y * 0.145 + Math.max(0, y) * (0.02 * fold + 0.008 * small - 0.016), z); uv.setXY(i, x / 0.37, z / 0.37);
  }
  g.computeVertexNormals();
  return g;
}

/** How high your front stands `x` across and `z` along it, in the set. */
const belly = (x: number, z: number) => 0.09 + 0.145 * Math.sqrt(Math.max(0, 1 - (x / 0.25) ** 2 - ((z + 0.4) / 0.44) ** 2));
/** A strip of your shirt laid over your front: `w` wide round `x`, from `z0` down to `z1`, `off` proud of it. */
function strip(cloth: THREE.Material, x: number, w: number, z0: number, z1: number, off: number) {
  const g = new THREE.BoxGeometry(w, 0.006, z0 - z1, 6, 1, 40), p = g.getAttribute("position"), uv = g.getAttribute("uv");
  for (let i = 0; i < p.count; i++) { const at = p.getX(i) + x, z = p.getZ(i) + (z0 + z1) / 2; p.setXYZ(i, at, p.getY(i) + belly(at, z) + off + 0.003 * Math.sin(z * 60 + at * 20), z); uv.setXY(i, at / 0.37 + 0.06, z / 0.37); }
  g.computeVertexNormals();
  return mesh(g, cloth);
}
const button = (steel: THREE.Material, x: number, z: number, off: number) => { const b = mesh(new THREE.CylinderGeometry(0.0075, 0.0085, 0.005, 18), steel, V(x, belly(x, z) + off, z)); b.rotation.z = -x * 3; return b; };
/** The front your shirt does up by, and its snaps. */
function placket(cloth: THREE.Material, steel: THREE.Material) {
  const g = new THREE.Group(); g.add(strip(cloth, 0, 0.038, -0.06, -0.76, 0.012)); for (let z = -0.12; z > -0.76; z -= 0.095) g.add(button(steel, 0, z, 0.018));
  return g;
}
/** A chest pocket with its flap snapped down, on side `s`. */
function pocket(cloth: THREE.Material, steel: THREE.Material, s: number) {
  const g = new THREE.Group(); g.add(strip(cloth, s * 0.115, 0.09, -0.2, -0.31, 0.008), strip(cloth, s * 0.115, 0.096, -0.18, -0.225, 0.014), button(steel, s * 0.115, -0.213, 0.021));
  return g;
}

/** Whoever is watching: big shoulders and a head sunk between them, all long hair, near enough to the lens to be a dark
 * shape. `head` turns by itself, and has one eye to catch the light. */
function watcher() {
  const root = new THREE.Group(), head = new THREE.Group(), r = dice(5), hide = new THREE.MeshStandardMaterial({ color: 0x24180f, roughness: 0.7 }), hair = new THREE.ConeGeometry(0.0055, 0.2, 4), m = new THREE.Matrix4(), q = new THREE.Quaternion(), n = V(), up = V(0, 1, 0);
  hair.translate(0, 0.085, 0);
  /** One rounded lump of it with `count` hairs `long` as the rest, lying down over it and falling at the ends. */
  const lump = (into: THREE.Group, c: THREE.Vector3, s: THREE.Vector3, count: number, long: number) => {
    const body = mesh(new THREE.SphereGeometry(1, 32, 20), hide, c), coat = new THREE.InstancedMesh(hair, hide, count); body.scale.copy(s); coat.frustumCulled = false; into.add(body, coat);
    for (let i = 0; i < count; i++) {
      n.set(r() * 2 - 1, r() * 2 - 1, r() * 2 - 1).normalize(); const at = c.clone().add(n.clone().multiply(s)), out = n.clone();
      n.multiplyScalar(-n.y).add(up).negate().addScaledVector(out, 0.13); n.x += (r() - 0.5) * 0.3; n.z += (r() - 0.5) * 0.3; coat.setMatrixAt(i, m.compose(at, q.setFromUnitVectors(up, n.normalize()), V(1, long * (0.6 + r() * 0.8), 1)));
    }
  };
  for (const s of [-1, 1]) lump(root, V(s * 0.3, -0.34, 0), V(0.25, 0.23, 0.22), 2200, 0.62);
  lump(root, V(0, -0.36, 0), V(0.4, 0.33, 0.24), 2600, 0.62);
  lump(head, V(0, 0.1, 0), V(0.125, 0.165, 0.15), 2600, 0.36); lump(head, V(0, 0.02, -0.125), V(0.07, 0.062, 0.085), 700, 0.16); lump(head, V(0, 0.135, -0.115), V(0.085, 0.026, 0.05), 300, 0.16); // the skull, the muzzle off it and the shelf of its brow
  const eye = mesh(new THREE.SphereGeometry(0.0135, 12, 8), new THREE.MeshStandardMaterial({ color: 0x120a04, roughness: 0.1, emissive: 0xff9a3c, emissiveIntensity: 1.6 }), V(0.062, 0.092, -0.142)); head.add(eye); root.add(head);
  return { root, head };
}

/** The way to the light, for each of them, as they run it: legs of a path (a curve's four points) with the seconds it takes. One bolts the wrong way
 *  and has to come round; the other stops halfway, turns to look at you, and then remembers why it was running. */
interface Dash { from: number; to: number; path: readonly [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3] }
const bend = (d: Dash, k: number, out: THREE.Vector3) => { const j = 1 - k, [a, b, c, e] = d.path; return out.set(0, 0, 0).addScaledVector(a, j * j * j).addScaledVector(b, 3 * j * j * k).addScaledVector(c, 3 * j * k * k).addScaledVector(e, k * k * k); };
const FOOT_LIGHT = V(0, 1.5, -5), between = V(), before = V();
/** Where it is `t` seconds into the script, which way it faces, and how far it has run. */
export function dash(legs: readonly Dash[], t: number) {
  let gone = 0, run = 0, yaw: number | null = null; const p = legs[0]!.path[0].clone();
  for (const d of legs) {
    if (t <= d.from) break;
    const k = clamp01((t - d.from) / (d.to - d.from)), N = 24; before.copy(d.path[0]);
    for (let i = 1; i <= N; i++) { bend(d, (k * i) / N, between); gone += between.distanceTo(before); if (i === N && between.distanceTo(before) > 1e-6) yaw = Math.atan2(between.x - before.x, between.z - before.z); before.copy(between); }
    p.copy(before); run = ease((t - d.from) / 0.16) * (1 - ease((t - d.to) / 0.14));
  }
  return { p, yaw, run, stride: (gone / STRIDE) * Math.PI * 2 };
}
/** `wide`: 0 for a phone held upright, 1 for a desk: the ways round stay inside the picture. */
export const dashes = (a: THREE.Vector3, b: THREE.Vector3, wide: number) => { const half = V(mix(-0.55, -0.95, wide), 0, -2.5); return {
  a: [{ from: 31.25, to: 31.95, path: [a, V(a.x - mix(0.02, 0.35, wide), 0, a.z - 0.3), V(mix(-0.5, -1.15, wide), 0, -2), half] }, { from: 32.7, to: 33.6, path: [half, V(mix(-0.55, -0.8, wide), 0, -3.1), V(-0.3, 0, -3.2), V(-0.08, 0, FOOT.z)] }] satisfies Dash[],
  b: [{ from: 30.95, to: 32.4, path: [b, V(mix(0.36, 1.75, wide), 0, -1.9), V(mix(1.15, 1.5, wide), 0, -4), V(0.1, 0, FOOT.z)] }] satisfies Dash[] }; };

export function pinesSet(env: THREE.Texture | null): Place {
  const scene = new THREE.Scene(), mottle = mottled(), bumps = speckle(7, 128, 0.16), dot = spot(), r = dice(77), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), shade = new THREE.Color();
  const fog = new THREE.FogExp2(0x0a1c22, 0.05), nightFog = new THREE.Color(0x0a1c22), dawnFog = new THREE.Color(0xc9a68a); scene.fog = fog; scene.environment = env;
  const sky = heaven(), dome = mesh(new THREE.SphereGeometry(55, 32, 20), sky); dome.renderOrder = -2; dome.frustumCulled = false; scene.add(dome);

  // --- the wood: trunks round a clearing, the nearest almost on the lens, and their boughs overhead
  const barkMap = speckle(33, 118, 0.42, 5); barkMap.repeat.set(2, 9);
  const bark = new THREE.MeshStandardMaterial({ color: 0x6a5443, roughness: 0.95, bumpMap: barkMap, bumpScale: 9, map: barkMap }), trunk = new THREE.CylinderGeometry(0.45, 1, 1, 14, 6); trunk.translate(0, 0.5, 0);
  const trees: { x: number; z: number; r: number; h: number }[] = [{ x: -1.18, z: -0.72, r: 0.17, h: 15 }, { x: 1.9, z: -1.5, r: 0.2, h: 16 }, { x: -2.5, z: -2.6, r: 0.24, h: 17 }, { x: 2.9, z: -3.4, r: 0.22, h: 15 }];
  for (let i = 0; i < 400 && trees.length < 74; i++) {
    const a = r() * Math.PI * 2, d = 3.4 + r() ** 0.7 * 17, x = Math.sin(a) * d, z = -Math.cos(a) * d - 1.5;
    if (Math.hypot(x - HOVER.x, z - HOVER.z) < 5 || Math.abs(x) < 0.9 && z > -12 || trees.some((t) => Math.hypot(t.x - x, t.z - z) < 1.3)) continue;
    trees.push({ x, z, r: 0.15 + r() * 0.17, h: 12 + r() * 6 });
  }
  const trunks = new THREE.InstancedMesh(trunk, bark, trees.length); trunks.frustumCulled = false; scene.add(trunks);
  const needles = new THREE.MeshStandardMaterial({ map: bough(), alphaTest: 0.24, alphaToCoverage: true, side: THREE.DoubleSide, roughness: 0.9, color: 0xb9c7b0 }), lights = needleShade(needles), card = new THREE.PlaneGeometry(1, 0.55, 3, 1); card.translate(0.5, 0, 0); card.rotateX(-Math.PI / 2);
  { const p = card.getAttribute("position"); for (let i = 0; i < p.count; i++) p.setY(i, -0.22 * p.getX(i) ** 2); card.computeVertexNormals(); }
  // a bough is three of them round one stem, so from below it has a near side and a far one
  const spray = mergeGeometries([0, 0.75, -0.75].map((a) => { const c = card.clone(); if (a) c.scale(0.92, 1, 0.8); return c.rotateX(a); }));
  const PER = 32, boughs = new THREE.InstancedMesh(spray, needles, trees.length * PER); boughs.frustumCulled = false; scene.add(boughs);
  trees.forEach((t, i) => {
    e.set((r() - 0.5) * 0.07, r() * 6, (r() - 0.5) * 0.07); trunks.setMatrixAt(i, m.compose(V(t.x, -0.1, t.z), q.setFromEuler(e), V(t.r, t.h, t.r)));
    for (let k = 0; k < PER; k++) { const up = 0.42 + 0.58 * (k / PER), len = (1 - up) * 3.6 + 0.8 + r() * 0.5; e.set((r() - 0.5) * 0.9, k * 2.4 + i + r() * 0.5, 0.26 - r() * 0.45, "YXZ"); const to = V(t.x, t.h * up - 0.32, t.z), over = to.length() < 13.5 && to.angleTo(HOVER) < 0.5 + (len * 0.75) / t.h; // nothing hangs between you and the saucer
      boughs.setMatrixAt(i * PER + k, m.compose(V(t.x, t.h * up, t.z), q.setFromEuler(e), over ? V() : V(len, 1, len * 1.1))); const lit = clamp01(1.35 - Math.hypot(t.x - HOVER.x, t.z - HOVER.z) / 9), v = 0.35 + r() * 0.45 + lit * 0.35; boughs.setColorAt(i * PER + k, shade.setRGB(v * (1 + lit * 0.15), v * (1 + lit * 0.35), v)); }
  });
  const floorMap = litter(); floorMap.repeat.set(30, 30); const earth = new THREE.MeshStandardMaterial({ map: floorMap, bumpMap: floorMap, bumpScale: 4, roughness: 1 }), ground = mesh(new THREE.CircleGeometry(26, 48), earth); ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; const NIGHT = new THREE.Color(0x6f7d78), DAWN = new THREE.Color(0xffffff); scene.add(ground);
  // ferns: a fringe round your head at night, a carpet at dawn
  const ferns = new THREE.InstancedMesh(card, needles, 260); ferns.frustumCulled = false; scene.add(ferns);
  for (let i = 0, x = 0, z = 0; i < 260; i++) { const near = i < 28, s = i % 14 < 7 ? 1 : -1; if (i % 7 === 0) { x = near ? s * (0.6 + r() * 0.22) : s * (0.85 + r() ** 1.3 * 7); z = near ? -0.3 - r() * 0.6 : -0.9 - r() * 9; } e.set((r() - 0.5) * 0.5, (i % 7) * 0.9 + r() * 0.5, 0.5 + r() * 0.75, "YXZ"); const l = near ? 0.2 + r() * 0.14 : 0.24 + r() * 0.26; ferns.setMatrixAt(i, m.compose(V(x, 0, z), q.setFromEuler(e), V(l, l, l * 0.8))); }

  // --- light: the saucer behind them, a little back off the ground so faces read, the moon; then the sun
  const back = new THREE.SpotLight(0xd4ffbe, 0, 26, 0.5, 0.9, 1.5), moon = new THREE.DirectionalLight(0x7fa8d8, 0.5), sun = new THREE.DirectionalLight(0xffb070, 0), air = new THREE.HemisphereLight(0x4f7f92, 0x14160e, 0.5), bounce = new THREE.PointLight(0xcfeadb, 0, 3.4, 1.4), warm = new THREE.PointLight(0xffb458, 0, 2.6, 1.6), under = new THREE.PointLight(0xd8ffc0, 0, 7, 1.3);
  back.position.copy(HOVER); back.target.position.set(0, 0.8, -1.2); moon.position.set(-6, 8, -5); sun.position.set(6, 2.6, -8); bounce.position.set(0.1, 0.55, 0.25); under.position.copy(HOVER).add(V(0, -2, 0.8)); scene.add(back, back.target, moon, sun, air, bounce, warm, under);

  const saucer = makeSaucer(dot); scene.add(saucer.root);
  const down = V().subVectors(FOOT, HOVER), long = down.length(), beam = shaft(0.8, 1.55, long, 0xc9ffb0, 2.6), core = shaft(0.4, 0.85, long, 0xf0ffe0, 3.4); down.normalize();
  const beamAt = new THREE.Group(); beamAt.quaternion.setFromUnitVectors(V(0, -1, 0), down); beamAt.add(beam.mesh, core.mesh); scene.add(beamAt);
  const rising = motes(420, dot, 0xeaffd8, 0.045, 0.9, (i, t, o) => { const k = (i * 0.618 + t * (0.05 + (i % 7) * 0.012)) % 1, w = i * 2.4 + t * (0.5 + (i % 3) * 0.3), rad = Math.sqrt((i * 0.377) % 1) * mix(1.5, 0.55, k); o.copy(FOOT).addScaledVector(down, -k * long); o.x += Math.cos(w) * rad; o.z += Math.sin(w) * rad; }); scene.add(rising.points);
  const mist = Array.from({ length: 9 }, (_, i) => { const s = glow(dot, 0x9fd8c8, 7, 0.05); s.position.set((i - 4) * 1.9, 0.9 + (i % 3) * 0.5, -5.5 - (i % 4) * 1.6); scene.add(s); return s; });

  // --- the two of them, the form, the Book, and the paperwork they shed
  const A = makeGrey({ colour: 0x7f8f84, bumps, mottle, name: "ZORN", no: "FIELD OFFICER", tie: false, size: 1, seed: 1, worry: 1.05, skull: [0.148, 0.182, 0.158] }), B = makeGrey({ colour: 0x748483, bumps, mottle, name: "MAUD", no: "SUPERVISOR", tie: true, size: 0.94, seed: 2.6, worry: 0.5, skull: [0.168, 0.16, 0.162] }); scene.add(A.root, B.root);
  const book = makeBook(dot); scene.add(book.root);
  const form = new THREE.MeshStandardMaterial({ map: orderForm(), side: THREE.DoubleSide, roughness: 0.9, emissive: 0xb8c8a0, emissiveIntensity: 0.35 }), sheet = new THREE.PlaneGeometry(0.21, 0.28), sheets = Array.from({ length: 5 }, () => { const o = mesh(sheet, form); scene.add(o); return o; });

  // --- you, from the chest down, for when you sit up
  const y = yours(speckle(8, 128, 0.2)), you = new THREE.Group(); scene.add(you); y.jacket.map!.repeat.set(3, 3);
  const chest = mesh(front(), y.jacket, V(0, 0.09, -0.4)); const belt = mesh(new THREE.SphereGeometry(1, 32, 20), y.denim, V(0, 0.075, -0.82)); belt.scale.set(0.2, 0.115, 0.2); you.add(chest, belt, placket(y.jacket, y.steel));
  for (const s of [-1, 1]) {
    const leg = new Limb(y.denim, [0.1, 0.088, 0.072, 0.07, 0.058], 64, 24, 0.018), boot = new THREE.Group(); leg.bend(V(s * 0.1, 0.08, -0.86), V(s * 0.15, mix(0.11, 0.2, s > 0 ? 1 : 0), -1.28), V(s * 0.19, 0.08, -1.72));
    const upper = mesh(new THREE.CapsuleGeometry(0.058, 0.13, 6, 16), y.boot, V(0, 0.07, 0)), sole = mesh(new THREE.BoxGeometry(0.098, 0.26, 0.026), new THREE.MeshStandardMaterial({ color: 0x17120e, roughness: 0.9 }), V(0, 0.08, -0.068)); boot.add(upper, sole); boot.position.set(s * 0.2, 0.05, -1.8); boot.rotation.set(-0.12, 0, -s * 0.42);
    const sleeve = new Limb(y.jacket, [0.078, 0.064, 0.053, 0.05], 56, 22, 0.016); sleeve.bend(V(s * 0.27, 0.1, -0.1), V(s * 0.42, 0.07, -0.42), V(s * 0.36, 0.05, -0.74)); const palm = makeHand(y.skin, s, HUMAN, [0.041, 0.05, 0.016]); palm.set({ p: V(0.36, 0.045, -0.74), d: V(-0.25, -0.05, -1), n: V(0, -1, 0), curl: [0.25, 0.28, 0.32, 0.2, 0.3], spread: 0.16 });
    palm.root.scale.setScalar(1.18); const cuff = mesh(new THREE.CylinderGeometry(0.05, 0.055, 0.045, 24, 1, true), y.jacket, V(s * 0.363, 0.05, -0.725)); cuff.rotation.set(-Math.PI / 2, 0, s * 0.18);
    you.add(leg.mesh, boot, sleeve.mesh, cuff, palm.root, pocket(y.jacket, y.steel, s));
  }
  const slip = mesh(new THREE.PlaneGeometry(0.17, 0.113, 8, 1), new THREE.MeshStandardMaterial({ map: receipt(), side: THREE.DoubleSide, roughness: 0.9 }), V(0.12, 0.27, -0.83)); slip.rotation.set(-0.95, 0.06, -0.16); you.add(slip);

  // the back of your own head, for the one look at you from outside, and who is looking
  const crown = new THREE.Group(), skull = mesh(new THREE.SphereGeometry(0.105, 24, 18), new THREE.MeshStandardMaterial({ color: 0x2a1c14, roughness: 0.9 }), V(0, 0.12, 0.13)), brow = mesh(new THREE.SphereGeometry(0.092, 24, 18), y.skin, V(0, 0.145, 0.1)); crown.add(skull, brow);
  const lurker = watcher(); const rim = new THREE.PointLight(0xa4dcd0, 0, 1.35, 1.2); scene.add(crown, lurker.root, rim); crown.visible = lurker.root.visible = false;

  const eye = V(), from = V(), at = V(), hook = V(), fly = V(), held = V(), mid = V(), turn = new THREE.Quaternion(), flat = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2 + 0.28, 0, 0.08, "YXZ"));
  const lift = (g: Grey, stand: THREE.Vector3, k: number, spin: number, now: number) => { // from where it stood, into the light, up to the hatch
    fly.copy(FOOT).add(V(0, 0.5, 0)); g.root.position.copy(stand).lerp(fly, ease(k / 0.28)); const rise = clamp01((k - 0.16) / 0.84) ** 1.7; g.root.position.addScaledVector(down, -rise * (long - 0.3));
    // one goes over backwards by degrees, arms at its sides, as if this were usual; the other is still running
    if (spin > 0) g.root.rotation.set(-0.35 * ease(k * 3) + 0.3 * Math.sin(now * 3 + spin), g.root.rotation.y + spin * k * 0.5, 0.45 * ease(k * 3) * Math.sin(now * 2.3 + spin));
    else g.root.rotation.set(-Math.PI * ease((k - 0.12) / 0.6), g.root.rotation.y, 0.1 * Math.sin(now * 1.3));
    g.root.position.add(mid.set(0, 0.65, 0)).sub(mid.applyEuler(g.root.rotation)); g.root.scale.setScalar((spin > 0 ? 1 : 0.94) * (1 - 0.55 * ease((k - 0.75) / 0.25))); g.root.visible = k < 0.995;
  };
  const cast = (c: Cue, rush: number) => {
    const { t, now, wide } = c, x = mix(0.25, 0.72, wide), a = V(-x, 0, mix(-1.42, -1.12, wide)), b = V(mix(0.34, 0.74, wide), 0, mix(-1.8, -1.24, wide)), kB = clamp01(c.up * 1.7), kA = clamp01((c.up - 0.4) * 1.7), snap = during(t, 30.7, 33, 0.18);
    const inn = 1 - ease((t - 13.6) / 1.2), sky2 = V(HOVER.x, HOVER.y, HOVER.z);
    a.x -= 0.5 * inn; b.x += 0.5 * inn; a.z -= 0.25 * inn; b.z -= 0.3 * inn;
    for (const [g, p] of [[A, a], [B, b]] as const) { g.root.position.copy(p); g.root.rotation.set(0, Math.atan2(eye.x - p.x, eye.z - p.z) * 0.85, 0); g.root.scale.setScalar(g === A ? 1 : 0.94); g.root.visible = t < 36.2; g.root.updateMatrixWorld(true); }
    const way = dashes(a, b, wide), runA = dash(way.a, t), runB = dash(way.b, t), sorry = during(t, 32.05, 32.62, 0.13);
    for (const [g, r] of [[A, runA], [B, runB]] as const) if (r.yaw !== null) {
      const home = Math.atan2(eye.x - r.p.x, eye.z - r.p.z), faces = g === A ? sorry : 0, from_ = g.root.rotation.y;
      g.root.position.copy(r.p); let to = r.yaw + Math.atan2(Math.sin(home - r.yaw), Math.cos(home - r.yaw)) * faces; to = from_ + Math.atan2(Math.sin(to - from_), Math.cos(to - from_)) * ease((t - (g === A ? 31.25 : 30.95)) / 0.2);
      g.root.rotation.y = to; g.root.updateMatrixWorld(true);
    }
    const aHead = A.body.localToWorld(V(0, 1.12, 0.05)), bHead = B.body.localToWorld(V(0, 1.12, 0.05)), offer = Math.max(during(t, 16.6, 19.6, 0.6), during(t, 23.7, 25.2, 0.5)), pat = during(t, 25.2, 27.2);
    const flail = (s: number, k: number) => ({ ...HANDS.big, p: V(0.3 + 0.14 * Math.sin(now * 9 + s * 2), 1.02 + 0.22 * Math.sin(now * 11 + s), 0.12) , spread: 0.3 * k });
    // the Book: hugged, then held out over you, across to the middle of your view, a hand on either edge
    held.set(0.17 * offer, mix(0.72, 0.86, offer), mix(0.2, 0.42, offer)); const give = (s: number) => clasp(s, held, 0.112, 0.05, 0.036);
    // fingers wiggled at half height, one hand lower than the other
    const spook = (k: number, high: number) => ({ ...HANDS.spook, p: V(HANDS.spook.p.x + 0.012 * Math.sin(now * 3 + k), high + 0.02 * Math.sin(now * 4.2 + k), HANDS.spook.p.z), curl: [0.4 + 0.2 * Math.sin(now * 5 + k), 0.5 + 0.2 * Math.sin(now * 5 + k + 0.8), 0.6 + 0.2 * Math.sin(now * 5 + k + 1.6), 0.25] as const });
    if (kA > 0) lift(A, runA.p, kA, 5.2, now); if (kB > 0) lift(B, runB.p, kB, -6.4, now);
    A.pose({ t: now, look: eye.clone().lerp(bHead, Math.max(during(t, 20.4, 22.6), 0.8 * during(t, 27.8, 29.6))).lerp(book.root.position, 0.7 * pat).lerp(sky2, snap).lerp(FOOT_LIGHT, runA.run), lean: mix(0.42 + 0.17 * offer, 0.05, Math.max(snap * 0.8, ease(kA * 4))), tilt: -0.1 * wide - 0.17 * during(t, 21.3, 23.1, 0.5), blink: Math.max(-0.14 - 0.12 * snap, blinking(now, 1) - 0.14), talk: c.says[0], kick: 0, run: Math.max(runA.run, ease(kA * 5)), stride: runA.stride + (kA > 0 ? (t - 33.58) * 24 : 0),
      left: layered(give(-1), [flail(1, 1), ease(kA * 5) * 0.9]), right: layered(give(1), [{ ...HANDS.hug, p: V(0.04, 0.8 + 0.03 * Math.sin(now * 8), 0.275) }, pat], [HANDS.startled, snap * 0.9 * (1 - runA.run)], [HANDS.sorry, sorry], [flail(2, 1), ease(kA * 5)]) });
    const tall = during(t, 20.3, 21.4), claw = during(t, 21.7, 22.9, 0.5), wag = during(t, 27.6, 30.3), upward = during(t, 22.9, 23.7), point = B.pointing(-1, eye, 0.2, V(0.17, 1.0, 0.1)); point.p.x += 0.03 * Math.sin(now * 9) * wag; point.p.y += 0.05 + 0.04 * Math.sin(now * 9) * wag;
    B.pose({ t: now, look: eye.clone().lerp(aHead, Math.max(during(t, 17.2, 18.8), during(t, 24.4, 26.4))).lerp(sky2, Math.max(snap, 0.7 * upward)).lerp(FOOT_LIGHT, runB.run), lean: mix(0.4 - 0.16 * tall + 0.12 * claw + 0.1 * wag, 0.02, Math.max(snap * 0.8, ease(kB * 4))), tilt: 0.12 * wide + 0.05 * Math.sin(now * 2) * claw, blink: Math.max(mix(0.16, -0.26, snap), blinking(now, 2.2)), talk: c.says[1], kick: 0, run: runB.run, stride: runB.stride,
      left: layered(HANDS.wring, [HANDS.big, tall], [spook(0, 0.9), claw], [point, wag], [HANDS.startled, snap], [HANDS.waddle, runB.run], [HANDS.rest, ease(kB * 5)]), right: layered({ ...HANDS.wring, p: HANDS.wring.p.clone().add(V(0.018 * Math.sin(now * 5), 0.016 * Math.sin(now * 4.2), 0.012)) }, [HANDS.big, tall], [spook(1.9, 0.8), claw], [B.pointing(1, sky2), Math.max(upward, snap)], [HANDS.waddle, runB.run], [HANDS.rest, ease(kB * 5)]) });
    // the Book: hugged, held out to you, dropped out of the beam, and on your chest
    A.body.localToWorld(held); A.root.updateMatrixWorld(true);
    book.root.quaternion.setFromRotationMatrix(m.extractRotation(A.body.matrixWorld)).multiply(turn.setFromEuler(e.set(mix(-0.1, -0.34, offer), 0, mix(0.12, 0, offer))));
    book.root.position.copy(held); hook.copy(FOOT).addScaledVector(down, -long * 0.5);
    const fall = clamp01((t - DROPS) / (LANDS - DROPS)), up = clamp01((t - 33.95) / 0.5);
    if (t > DROPS - 1.6) { book.root.position.lerp(hook, up * (1 - 0)); if (fall > 0) { book.root.position.copy(hook).lerp(CHEST, fall ** 1.5).add(V(0.35 * Math.sin(fall * Math.PI), 0.6 * Math.sin(fall * Math.PI), 0)); book.root.quaternion.setFromEuler(e.set(fall * 9.4 - Math.PI / 2 - 9.4, fall * 6.3 - 6.3, (1 - fall) * 3)); } }
    if (fall >= 1) { const breath = 0.006 * Math.sin(now * 1.5), hop = c.still ? 0 : 0.012 * Math.abs(Math.sin(now * 15)) * during(t, 38.7, 40, 0.1); book.root.position.copy(CHEST).add(V(0, breath + hop, 0)); book.root.quaternion.copy(flat); book.root.rotateZ(hop * 3 * Math.sin(now * 21)); }
    sheets.forEach((s, i) => { const k = clamp01((t - 33.2 - i * 0.28) / 6), w = i * 2.1; s.visible = k > 0; s.position.set(Math.sin(w) * 1.2 * mix(0.5, 1, wide) + 0.35 * Math.sin(k * 14 + w), Math.max(0.012, mix(4.4, -0.4, k)), -2.1 - (i % 3) * 0.7 + 0.25 * Math.cos(k * 11 + w)); s.rotation.set(-Math.PI / 2 + (s.position.y > 0.02 ? 0.8 * Math.sin(k * 14 + w) : 0), 0, w + k * 3); });
    void rush;
  };
  return {
    scene,
    step(c): Lens {
      const { t, now, wide } = c, dawn = t > (LANDS + WAKES) / 2 ? 1 : 0, rush = ease((t - 30.6) / 0.25), drift = c.still ? 0 : 1, shake = c.still ? 0 : c.beam * 0.008 + 0.05 * Math.exp(-Math.abs(t - LANDS) * 9);
      eye.set(0, 0.32, 0.05);
      if (!dawn) {
        const look = ease((t - 30.7) / 0.7), follow = c.up;
        from.copy(eye).add(V(drift * (mix(0.05, 0.13, wide) * Math.sin((t - 15) * 0.42) + 0.012 * wander(now, 3)), drift * (0.03 * Math.sin(t * 0.7) + 0.008 * wander(now, 4)), 0)); from.x += shake * Math.sin(now * 61); from.y += shake * Math.sin(now * 53);
        at.set(0.12 * Math.sin((t - 15) * 0.42), mix(1.36, 1.42, wide), -1.3).lerp(V(0, 2.1, -1.75), Math.max(0.5 * (1 - ease((t - 14.8) / 1.4)), look * 0.7)).lerp(V(0, 2.5, -1.9), 0.5 * follow);
        // their feet are the joke: low, on the ground between you and the light, until the light has them
        at.lerp(V(0.1, mix(0.72, 0.62, wide), -2.5), during(t, 31, 33.5, 0.3));
      } else {
        const sit = ease((t - WAKES - 0.2) / 1.5), leans = ease((t - 38.7) / 1.9);
        from.set(drift * 0.012 * wander(now, 5), mix(0.4, 0.62, sit) - 0.07 * leans, mix(0.14, 0.08, sit) - 0.09 * leans); at.set(0, mix(0.34, 0.3, sit) - 0.02 * leans, mix(-1.4, -0.92, sit) + 0.24 * leans);
      }
      // the push in on the Book while its own line is said, and the look from the trees
      const near = dawn ? 0 : during(t, 24.1, 26.9, 0.9), outside = t > WATCHED[0] && t < WATCHED[1], since = t - WATCHED[0];
      if (near > 0) at.lerp(book.root.position, 0.34 * near);
      if (outside) { from.copy(HIDE).add(V(-0.16 * since * drift, 0.012 * drift * wander(now, 6), -0.05 * since * drift)); at.set(mix(-0.1, -1.4, wide), mix(3.1, 3.75, wide), -1.9); }
      crown.visible = lurker.root.visible = outside;
      if (outside) { // hung off the lens, a little to the right, its breath lifting it
        lurker.root.position.copy(at).sub(from).normalize(); const right = V(-lurker.root.position.z, 0, lurker.root.position.x).normalize();
        lurker.root.position.multiplyScalar(1.25).addScaledVector(right, mix(-0.27, -0.86, wide) - 1.0 * (1 - ease((since - 0.15) / 0.95))).add(from); lurker.root.position.y += mix(-0.02, -0.34, wide) + 0.016 * Math.sin(now * 1.7); lurker.root.rotation.set(0, Math.atan2(from.x - at.x, from.z - at.z), 0); lurker.root.scale.setScalar(mix(0.62, 1, wide)); lurker.head.rotation.set(0.1, -0.75 - 0.8 * ease((t - 22.45) / 0.6), 0.06);
      }
      rim.intensity = outside ? 9 : 0; if (outside) rim.position.copy(lurker.root.position).add(V(0.75, 0.7, -0.5));
      cast(c, rush);
      const gone = ease((t - 35.7) / 0.5), power = c.beam, park = t < 30.6 ? 0.42 : 0.55, hover = c.still ? 0 : 1;
      saucer.root.visible = beamAt.visible = rising.points.visible = !dawn; saucer.root.position.copy(HOVER).add(V(0.12 * hover * Math.sin(now * 0.7) - gone * 9, 0.14 * hover * Math.sin(now * 1.1) + gone * 16, -gone * 12)); saucer.root.rotation.set(0.05 * hover * Math.sin(now * 0.9) - gone * 0.5, 0, 0.05 * hover * Math.sin(now * 0.8) + gone * 0.5);
      const lit = (t < 30.6 ? park : Math.max(park, power)) * (1 - ease((t - 35.6) / 0.25)); saucer.set(now, 1 - ease((t - 35.5) / 0.3), rush, power);
      beamAt.position.copy(HOVER).add(V(0, 0.1, 0)); beam.u.uTime.value = core.u.uTime.value = now; beam.u.uPower.value = lit * mix(0.34, 0.75, power); core.u.uPower.value = lit * mix(0.16, 0.9, power); rising.step(now); rising.mat.opacity = 0.9 * lit;
      back.intensity = dawn ? 0 : 330 * lit * mix(0.8, 1.5, power); under.intensity = dawn ? 0 : 30 * lit; moon.intensity = dawn ? 0 : 0.55; lights.uFrom.value.copy(saucer.root.position); lights.uGlow.value.setRGB(0.6, 0.86, 0.46).multiplyScalar(dawn ? 0 : 8 * lit); lights.uHaze.value = dawn ? 0 : 0.42; needles.color.setHex(dawn ? 0x8f8468 : 0xb9c7b0); bounce.intensity = dawn ? 0.25 : 0.95 + 0.5 * power;
      const speak = dawn * during(t, 38.75, 42, 0.12) * (0.55 + 0.25 * Math.sin(now * 13) + 0.2 * Math.sin(now * 7.3)), opens = ease((t - 40.1) / 0.85), light = clamp01(speak * 0.5 + opens * 0.8);
      book.set(dawn ? (0.05 + 0.13 * Math.abs(Math.sin(now * 7))) * during(t, 38.75, 40.2, 0.12) + opens * 1.9 : 0, light); warm.position.copy(book.root.position).add(V(0, dawn ? 0.16 : -0.12, 0.1)); warm.intensity = dawn ? light * 2.4 : 0.35;
      sun.intensity = dawn * 3.6; air.intensity = dawn ? 1.15 : 0.42; air.color.setHex(dawn ? 0xb9c8d6 : 0x4f7f92); sky.uniforms.uDawn!.value = dawn; fog.color.copy(dawn ? dawnFog : nightFog); fog.density = dawn ? 0.075 : 0.05; scene.environmentIntensity = dawn ? 0.4 : 0.14; you.visible = dawn > 0 || outside;
      mist.forEach((s, i) => { s.material.opacity = dawn ? 0.13 : 0.05 + 0.05 * lit; s.material.color.setHex(dawn ? 0xffc890 : 0x9fd8c8); s.position.x = (i - 4) * 1.9 + 0.5 * Math.sin(now * 0.12 + i); });
      dome.position.copy(from); earth.color.copy(dawn ? DAWN : NIGHT);
      const drop = clamp01((t - DROPS) / 0.2), head = from.distanceTo(A.body.localToWorld(V(0, 1.12, 0.1))), other = from.distanceTo(B.body.localToWorld(V(0, 1.12, 0.1))), saw = mix(head, other, Math.max(c.says[1], during(t, 19.8, 23.5), during(t, 27.4, 30.5))), onBook = Math.max(during(t, 17.4, 19.2, 0.5), during(t, 24, 25.2, 0.4)) * 0.8;
      const focus = dawn ? mix(1.6, from.distanceTo(CHEST), ease((t - 37.2) / 0.8)) : mix(mix(mix(saw, from.distanceTo(book.root.position), onBook), 9, Math.max(rush * 0.9, 1 - ease((t - 13.7) / 0.9))), from.distanceTo(book.root.position), drop);
      return { from, at, fov: dawn ? mix(74, 58, wide) : outside ? mix(76, 64, wide) : mix(76, 62, wide) - 9 * near, roll: outside ? 0 : drift * (0.02 * Math.sin(t * 0.5) + shake * 2 * Math.sin(now * 40)), focus: outside ? 6.4 : Math.max(0.25, focus), aperture: dawn ? 2.6 : 3, flare: opens * 0.95 * dawn };
    },
    marks: () => ({ grey: A.body.localToWorld(V(0, 1.13, 0)), other: B.body.localToWorld(V(0, 1.13, 0)), saucer: saucer.root.position.clone(), book: book.root.position.clone() }),
  };
}

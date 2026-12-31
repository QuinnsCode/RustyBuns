// A lair's dungeon (locks.ts, #8228) drawn on a cave's rock (cave-view.ts): what shuts each way and how it opens, the
// things you work, the water, the lamp's beam, the sun, the lantern, and the shadow of what is waiting. Everything is read
// from the dungeon's state each frame and eased toward, so nothing here decides anything. Its own small scene, shown while
// you are in it (view.ts), in the dungeon's metres: the mouth at the origin, the open ground toward +z.
import * as THREE from "three";
import { clamp } from "@rustybuns/util";
import { buildRock } from "./cave-view.ts";
import { alongTunnel, chamberFloor, type P3 } from "./caves.ts";
import { isOpen, SAYS, TUNES, VERSE, type Beast, type Device, type Lock, type LockEvent, type Run, type State, type Way } from "./locks.ts";
import { lockSounds } from "./lock-sound.ts";
import { grown } from "./formations.ts";
import { stony } from "./stony.ts";

const WOOD = 0x6a4a2c, IRON = 0x4a4844, BRASS = 0xb08a3e, STONE = 0x8a8478;
/** Region -> how high its water stands for a state, if it has any. */
const WATER: Record<number, (s: State) => number> = {
  1: (s) => [-4.8, -1.72, -1.15][s.w ?? 0]!,
  5: (s) => [-3.6, -2.4, s.b ? 0.75 : -0.55, -2.4][s.p ?? 0]!,
};
const NOTE_COLOR = [0x5a8ad8, 0x6ad89a, 0xf0d060], HOWL = 0xff5040;
const mid = (w: Way): P3 => w.tunnel.pts[1]!;
/** Which way a tunnel runs at its middle, as a turn about y that faces +z along it. */
const facing = (w: Way) => { const [a, , b] = w.tunnel.pts as [P3, P3, P3]; return Math.atan2(b.x - a.x, b.z - a.z); };

export function buildLock(l: Lock, loudness: () => number) {
  const rock = buildRock(l.rock, true), { group, mat } = rock, sound = lockSounds(loudness);
  const box = (w: number, h: number, d: number, m: THREE.Material, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; return o; };
  const rod = (r: number, h: number, m: THREE.Material, x = 0, y = 0, z = 0, r2 = r) => { const o = new THREE.Mesh(new THREE.CylinderGeometry(r, r2, h, 10), m); o.position.set(x, y, z); o.castShadow = true; return o; };
  const glow = (color: number, opacity = 1) => new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, depthWrite: opacity >= 1 });
  const wood = mat(WOOD), iron = mat(IRON, { metalness: 0.5, roughness: 0.55 }), brass = mat(BRASS, { metalness: 0.6, roughness: 0.4 }), stone = mat(STONE, { flatShading: true }), wall = stony(mat(l.rock.theme.rock, { flatShading: true }));
  /** What moves each frame: `s` the state, `t` the time, `dt`, `at` where you stand. */
  type Tick = (s: State, t: number, dt: number, at: P3) => void;
  const ticks: Tick[] = [];
  /** Eases a number toward what `want` says, `rate` of the way a second; starts there. */
  const eased = (want: (s: State) => number, rate: number, set: (v: number, t: number) => void) => {
    let v: number | null = null;
    ticks.push((s, t, dt) => { const w = want(s); v = v === null ? w : v + (w - v) * Math.min(1, dt * rate); set(v, t); });
  };

  // --- the water, one level through every room
  const level = WATER[l.n];
  let W = -Infinity;
  if (level) {
    const water = new THREE.Mesh(new THREE.PlaneGeometry(110, 110, 1, 1).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: l.rock.theme.water, roughness: 0.4, metalness: 0.1, transparent: true, opacity: 0.84 }));
    water.position.z = -36; group.add(water);
    eased(level, l.n === 5 ? 0.7 : 1.3, (v, t) => { W = v; water.position.y = v + Math.sin(t * 1.3) * 0.02; });
  }

  // --- what shuts each way
  let beasts: ReadonlySet<Beast> = new Set();
  for (const w of l.ways) {
    const g = new THREE.Group(), m = mid(w), W2 = w.tunnel.w, open = (s: State) => (isOpen(w, s, beasts) ? 1 : 0);
    g.position.set(m.x, m.y, m.z); g.rotation.y = facing(w); group.add(g);
    // a channel with water of its own: it fills and drains, and a boat in it goes up and down with it
    let top = -Infinity;
    const full = w.full;
    if (full) {
      const [a, , b] = w.tunnel.pts as [P3, P3, P3], strip = new THREE.Mesh(new THREE.PlaneGeometry(W2 + 0.5, Math.hypot(b.x - a.x, b.z - a.z) * 0.86).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: l.rock.theme.water, emissive: l.rock.theme.water, emissiveIntensity: 0.25, roughness: 0.25, metalness: 0.1, transparent: true, opacity: 0.82 }));
      g.add(strip);
      eased((s) => (full(s) ? 1 : 0), 1.3, (v, t) => { strip.position.y = -0.5 + v * (w.look === "flood" ? 1.9 : 1.05) + Math.sin(t * 1.3) * 0.02; strip.visible = v > 0.05; top = m.y + strip.position.y; });
    }
    if (w.look === "steel" || w.look === "slab" || w.look === "curtain") {
      const door = new THREE.Group();
      if (w.look === "steel") { door.add(box(W2 + 0.3, 3.1, 0.24, iron, 0, 1.55)); for (const y of [0.6, 1.55, 2.5]) door.add(box(W2 + 0.3, 0.14, 0.34, mat(0x6a5a3a, { metalness: 0.4 }), 0, y)); }
      else if (w.look === "slab") door.add(box(W2 + 0.4, 3, 0.7, stone, 0, 1.5));
      else {
        // folds of stone from the roof to the floor, two deep, with drips between: nobody walks through that
        const m = mat(0xe2d2b2, { vertexColors: true, roughness: 0.55 });
        for (let i = 0; i < 4; i++) { const c = new THREE.Mesh(grown(i % 2 ? "cluster" : "curtain", i >> 1), m); c.scale.set(i % 2 ? 0.75 : W2 / 2 + 0.3, i % 2 ? 3.1 : 4.1, i % 2 ? 0.5 : 1.3); c.position.set(i % 2 ? (i - 2) * 0.8 : 0, 3.4, (i - 1.5) * 0.24); door.add(c); }
      }
      g.add(door);
      const eye = w.look === "steel" ? new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 8), glow(0xff3020)) : null;
      if (eye) { eye.position.set(0, 3.25, 0.1); g.add(eye); }
      eased(open, 2.2, (v) => { if (w.look === "slab") door.position.x = v * (W2 + 0.5); else door.position.y = v * 3.2; if (eye) eye.material.color.setHex(v > 0.5 ? 0x9affa0 : 0xff3020); });
    } else if (w.look === "perch") {
      // it sits in the light: a tall folded shape and two red eyes, seen only where the way is shut
      const it = new THREE.Group(), dark = mat(0x0c0a0c, { roughness: 1 });
      const body = new THREE.Mesh(new THREE.ConeGeometry(0.75, 2.6, 9), dark); body.position.y = 1.3; it.add(body);
      for (const x of [-1, 1]) { const wing = new THREE.Mesh(new THREE.ConeGeometry(0.42, 2.5, 5).scale(1, 1, 0.4), dark); wing.position.set(x * 0.62, 1.25, 0.05); wing.rotation.z = x * 0.16; it.add(wing); const e = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), glow(0xff2010)); e.position.set(x * 0.2, 2.15, -0.34); const e2 = e.clone(); e2.position.z = 0.34; it.add(e, e2); }
      g.add(it);
      eased(open, 2.4, (v, t) => { it.position.y = v * 5 + Math.sin(t * 1.1) * 0.03; it.scale.setScalar(Math.max(0.01, 1 - v)); it.visible = v < 0.97; });
    } else if (w.look === "lift") {
      // the cage, hung from a beam: it waits at the near end when it rides, hangs out of reach when it does not, and takes you
      const cage = new THREE.Group(), bars = new THREE.Group(), a = w.tunnel.pts[0]!, b = w.tunnel.pts[2]!;
      cage.add(box(W2 * 0.8, 0.12, 1.7, wood, 0, 0.06));
      for (const x of [-1, 1]) for (const z of [-0.75, 0.75]) cage.add(rod(0.05, 2.2, iron, x * W2 * 0.38, 1.1, z));
      cage.add(box(W2 * 0.8, 0.1, 0.1, wood, 0, 2.2, 0.75), box(W2 * 0.8, 0.1, 0.1, wood, 0, 2.2, -0.75), rod(0.03, 6, iron, 0, 5.2));
      cage.rotation.y = facing(w); group.add(cage);
      for (let i = 0; i < 4; i++) bars.add(box(W2 + 0.2, 0.16, 0.16, wood, 0, 0.45 + i * 0.6));
      g.add(bars);
      eased(open, 2.6, (v) => { bars.position.y = v * 3.4; });
      let u = 0, lift = 1;
      ticks.push((s, _t, dt, at) => {
        const len = Math.hypot(b.x - a.x, b.z - a.z), along = ((at.x - a.x) * (b.x - a.x) + (at.z - a.z) * (b.z - a.z)) / (len * len), near = alongTunnel(w.tunnel, at.x, at.z).off < W2 / 2 + 0.4;
        const want = near && along > -0.25 && along < 1.25 ? clamp(along, 0, 1) : along > 0.5 ? 1 : 0, k = Math.min(1, dt * 7);
        u += (want - u) * (near ? 1 : k); lift += ((open(s) ? 0 : 1.6) - lift) * k * 0.5;
        cage.position.set(a.x + (b.x - a.x) * u, alongTunnel(w.tunnel, a.x + (b.x - a.x) * u, a.z + (b.z - a.z) * u).y + lift, a.z + (b.z - a.z) * u);
      });
    } else if (w.look === "dark") {
      const veil = new THREE.Mesh(new THREE.PlaneGeometry(W2 + 0.8, 3.4), new THREE.MeshBasicMaterial({ color: 0x010202, transparent: true, side: THREE.DoubleSide, depthWrite: false }));
      veil.position.y = 1.7; g.add(veil);
      eased(open, 1.6, (v) => { veil.material.opacity = 0.97 - v * 0.6; });
    } else if (w.look === "heat") {
      // the floor glowing in the sun, and the shade on it like stepping stones when there is some
      const [a, , b] = w.tunnel.pts as [P3, P3, P3], len = Math.hypot(b.x - a.x, b.z - a.z);
      const slope = Math.atan2(a.y - b.y, len), hot = new THREE.Mesh(new THREE.PlaneGeometry(W2 * 0.92, len + 1).rotateX(-Math.PI / 2 + slope), new THREE.MeshBasicMaterial({ color: 0xff7a20, transparent: true, opacity: 0.6, depthWrite: false, blending: THREE.AdditiveBlending }));
      hot.position.y = 0.16; g.add(hot);
      const shade = new THREE.Group();
      for (let i = 0; i < 6; i++) { const u = (i + 0.5) / 6 - 0.5, d = new THREE.Mesh(new THREE.CircleGeometry(0.85, 18).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x1a1420, transparent: true, opacity: 0.8, depthWrite: false })); d.position.set((i % 2 ? 1 : -1) * 0.3, 0.2 - u * len * Math.tan(slope), u * len); d.renderOrder = 1; shade.add(d); }
      g.add(shade);
      const sun = new THREE.PointLight(0xff9040, 40, 12, 1.5); sun.position.y = 2; g.add(sun);
      eased(open, 2, (v, t) => { hot.material.opacity = (0.62 + Math.sin(t * 5) * 0.07) * (1 - v * 0.75); shade.visible = v > 0.05; shade.scale.setScalar(Math.max(0.05, v)); sun.intensity = 40 * (1 - v * 0.85); });
    } else if (w.look === "roots") {
      const roots: { o: THREE.Object3D; side: number }[] = [], bark = mat(0x4a3420);
      for (let i = 0; i < 14; i++) {
        const side = i % 2 ? 1 : -1, pts = Array.from({ length: 5 }, (_, k) => new THREE.Vector3(-side * k * (W2 / 4.2), Math.sin(k * 1.7 + i) * 0.35, Math.cos(k * 1.3 + i * 2) * 0.22));
        const o = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 14, 0.07 + (i % 3) * 0.035, 6), bark);
        o.position.set(side * (W2 / 2 + 0.2), 0.2 + (i / 14) * 2.7, ((i * 7) % 5) * 0.12 - 0.25); o.castShadow = true; g.add(o); roots.push({ o, side });
      }
      eased(open, 1.8, (v, t) => roots.forEach(({ o }, i) => { o.scale.x = 1 - v * 0.86; o.rotation.z = Math.sin(t * 0.7 + i) * 0.05 * (1 - v) + (v * (i - 7)) * 0.06; }));
    } else if (w.look === "rubble") {
      const heap = new THREE.Group();
      for (let i = 0; i < 9; i++) { const r = new THREE.Mesh(new THREE.DodecahedronGeometry(0.62 + (i % 3) * 0.18, 0), wall); r.position.set(((i % 3) - 1) * W2 * 0.36, 0.4 + Math.floor(i / 3) * 0.95, (i % 2) * 0.4 - 0.2); r.rotation.set(i, i * 2, i * 3); r.castShadow = true; heap.add(r); }
      g.add(heap);
      eased(open, 1.4, (v) => { heap.position.y = -v * 3.2; });
    } else if (w.look === "float") {
      const log = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.46, W2 * 1.25, 10).rotateX(Math.PI / 2), wood), log2 = log.clone();
      log.castShadow = true; log.position.x = -0.46; log2.position.x = 0.46; g.add(log, log2, box(1.7, 0.08, 0.3, iron, 0, 0.42, 1), box(1.7, 0.08, 0.3, iron, 0, 0.42, -1));
      ticks.push((_s, t) => { g.position.y = Math.max(m.y + 0.3, W - 0.15, top - 0.1) + Math.sin(t * 1.4) * 0.03; });
    } else if (w.look === "flood" && w.full) {
      // the arch it runs through, so you can see the water stand in it
      for (const z of [-1.6, 1.6]) for (let i = 0; i < 7; i++) { const a = (i / 6) * Math.PI, r = box(0.62, 0.5, 0.5, stone, Math.cos(a) * (W2 / 2 + 0.1), 0.7 + Math.sin(a) * 2, z); r.rotation.z = a; g.add(r); }
    } else if (w.id === "culvert") for (const z of [-2.2, 0, 2.2]) { const ring = new THREE.Mesh(new THREE.TorusGeometry(1.5, 0.16, 6, 18), stone); ring.position.set(0, 1.1 + Math.abs(z) * 0.32, z); g.add(ring); }
  }

  // --- the things you work
  const lamps: { mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial | THREE.MeshStandardMaterial>; note: number; room: number; until: number }[] = [];
  const v = (s: State, k: string) => s[k] ?? 0;
  /** A sagging sign: a post, a board, and a few lines of writing. */
  function sign(g: THREE.Group) {
    g.add(rod(0.06, 1.2, wood, 0, 0.6), box(1.1, 0.66, 0.07, mat(0xb89a6a), 0, 1.35));
    for (let i = 0; i < 4; i++) g.add(box(0.8 - (i % 2) * 0.2, 0.045, 0.02, mat(0x2a1c10), -0.04 * (i % 2), 1.55 - i * 0.13, 0.05));
  }
  const PARTS: Record<Device["look"], (g: THREE.Group, d: Device) => void> = {
    sign,
    wheel: (g) => {
      const wheel = new THREE.Group(); wheel.add(new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.06, 8, 24), iron));
      for (let i = 0; i < 3; i++) { const s = rod(0.035, 1.1, iron); s.rotation.z = (i * Math.PI) / 3; wheel.add(s); }
      wheel.position.set(0, 1.25, 0.2); g.add(rod(0.12, 1.3, iron, 0, 0.65), wheel);
      eased((s) => v(s, "w") * 1.9, 2.4, (x) => { wheel.rotation.z = x; });
    },
    boards: (g) => {
      g.add(box(0.14, 1.9, 0.2, wood, -0.7, 0.95), box(0.14, 1.9, 0.2, wood, 0.7, 0.95));
      const b = new THREE.Group(); for (let i = 0; i < 3; i++) b.add(box(1.3, 0.3, 0.08, mat(0x9a7a4a), 0, 0.2 + i * 0.33)); g.add(b);
      eased((s) => 1 - v(s, "b"), 4, (x) => { b.position.y = x * 0.85; });
    },
    mirror: (g, d) => {
      const m = new THREE.Group(), glass = new THREE.Mesh(new THREE.CircleGeometry(0.52, 24), new THREE.MeshStandardMaterial({ color: 0xdfe8ee, metalness: 0.95, roughness: 0.12, side: THREE.DoubleSide }));
      m.add(glass, new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.05, 8, 24), brass)); m.position.y = 1.5; g.add(rod(0.05, 1.05, iron, 0, 0.5), rod(0.3, 0.08, iron, 0, 0.04), m);
      const aim = targets(d.id);
      eased((s) => { const p = aim[v(s, d.id)] ?? aim[0]!; return Math.atan2(p.x - d.at.x, p.z - d.at.z); }, 5, (x) => { m.rotation.y = x; });
    },
    bucket: (g, d) => {
      const b = new THREE.Group(), k = d.id;
      b.add(new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.38, 0.6, 12, 1, true), mat(WOOD, { side: THREE.DoubleSide })), rod(0.38, 0.05, wood, 0, -0.28), rod(0.025, 5, iron, 0, 2.8));
      const inside = Array.from({ length: 5 }, (_, i) => { const r = new THREE.Mesh(new THREE.DodecahedronGeometry(0.23, 0), stone); r.position.set(Math.cos(i * 2.2) * 0.2, 0.02 + Math.floor(i / 2) * 0.24, Math.sin(i * 2.2) * 0.2); b.add(r); return r; });
      g.add(b); for (let i = 0; i < 3; i++) { const r = new THREE.Mesh(new THREE.DodecahedronGeometry(0.24, 0), stone); r.position.set(0.95, 0.2 + i * 0.3, (i % 2) * 0.25 - 0.1); g.add(r); }
      eased((s) => v(s, k), 4, (x) => { b.position.y = 1.35 - x * 0.16; });
      ticks.push((s) => inside.forEach((r, i) => { r.visible = i < v(s, k); }));
    },
    stone: (g) => { const r = new THREE.Mesh(new THREE.DodecahedronGeometry(0.34, 0), mat(0xb8b0a0, { flatShading: true })); r.position.y = 0.5; g.add(r, box(0.9, 0.3, 0.7, wood, 0, 0.15)); ticks.push((s) => { r.visible = !v(s, "x"); }); },
    log: (g) => {
      const o = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.5, 1.5, 12, 1, true), mat(0x7a5a38, { side: THREE.DoubleSide })); o.position.y = 0.75; o.castShadow = true;
      const stick = rod(0.045, 0.9, mat(0xc8a878), 0.5, 1.2, 0); stick.rotation.z = 0.7; g.add(o, new THREE.Mesh(new THREE.TorusGeometry(0.44, 0.05, 6, 18).rotateX(Math.PI / 2).translate(0, 1.5, 0), glow(0x9ad8c8)), stick);
    },
    chain: (g) => {
      const c = new THREE.Group(); for (let i = 0; i < 9; i++) { const link = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.03, 6, 12), iron); link.position.y = i * 0.2; link.rotation.y = i % 2 ? Math.PI / 2 : 0; c.add(link); }
      c.add(new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.045, 8, 16).translate(0, -0.25, 0), brass)); g.add(c, box(0.3, 0.3, 0.3, wood, 0, 3, 0));
      const k = l.n === 5 ? "h" : "s";
      eased((s) => v(s, k), 5, (x) => { c.position.y = 1.35 - (l.n === 5 ? x * 0.45 : 0); c.rotation.y = x * 0.8; });
    },
    bell: (g) => {
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.42, 0.62, 16, 1, true), mat(BRASS, { metalness: 0.7, roughness: 0.35, side: THREE.DoubleSide })); b.position.y = 1.5;
      g.add(box(0.12, 2.2, 0.12, wood, -0.65, 1.1), box(0.12, 2.2, 0.12, wood, 0.65, 1.1), box(1.5, 0.12, 0.14, wood, 0, 2.2), b);
      let rung = -9, was = 0; ticks.push((s, t) => { if (v(s, "b") !== was) { was = v(s, "b"); rung = t; } b.rotation.z = Math.sin((t - rung) * 7) * 0.5 * Math.exp(-(t - rung) * 0.8); });
    },
    cart: (g, d) => {
      // the winch for it; the cart itself runs on the glass (below)
      const drum = rod(0.25, 0.9, wood, 0, 0.8); drum.rotation.z = Math.PI / 2; g.add(box(0.1, 1, 0.5, iron, -0.5, 0.5), box(0.1, 1, 0.5, iron, 0.5, 0.5), drum);
      eased((s) => v(s, "c") * 3, 3, (x) => { drum.rotation.x = x; });
      if (d.id !== "cart") return;
      const way = l.ways.find((w) => w.id === "cart")!, cart = new THREE.Group();
      cart.add(box(1.5, 0.5, 2, wood, 0, 0.55), box(2.1, 0.06, 2.8, mat(0xd8c8a0), 0, 2.1)); for (const x of [-0.7, 0.7]) for (const z of [-0.8, 0.8]) cart.add(rod(0.04, 1.4, iron, x, 1.4, z));
      cart.rotation.y = facing(way); cart.scale.setScalar(0.72); group.add(cart);
      const [a, , b] = way.tunnel.pts as [P3, P3, P3], ox = Math.cos(facing(way)) * 0.9, oz = -Math.sin(facing(way)) * 0.9;
      eased((s) => [-0.12, 0.5, 1.1][v(s, "c")]!, 1.8, (u) => { cart.position.set(a.x + (b.x - a.x) * u + ox, a.y + (b.y - a.y) * clamp(u, 0, 1), a.z + (b.z - a.z) * u + oz); });
    },
    trough: (g) => { const t = new THREE.Group(); t.add(box(1.5, 0.1, 0.6, wood, 0, -0.2), box(1.5, 0.45, 0.08, wood, 0, 0, 0.3), box(1.5, 0.45, 0.08, wood, 0, 0, -0.3), box(1.4, 0.04, 0.52, mat(0x4a8a9a, { roughness: 0.1 }), 0, 0.12)); t.position.y = 0.85; g.add(t, box(0.12, 0.7, 0.5, wood, -0.5, 0.35), box(0.12, 0.7, 0.5, wood, 0.5, 0.35)); eased((s) => v(s, "t"), 4, (x) => { t.rotation.x = -x * 0.75; }); },
    stand: (g) => { g.add(rod(0.05, 1, iron, 0, 0.5), rod(0.28, 0.06, wood, 0, 1.02), rod(0.26, 0.06, iron, 0, 0.03)); },
    jar: (g) => {
      const j = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.55, 14), new THREE.MeshStandardMaterial({ color: 0xbfe0c0, transparent: true, opacity: 0.35, roughness: 0.1 })); j.position.y = 1.2; g.add(rod(0.35, 0.9, wood, 0, 0.45), j);
      const light = new THREE.PointLight(0xd8f070, 0, 14, 1.4), core = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), glow(0xe8ff90)); light.position.y = core.position.y = 1.3; g.add(light, core);
      eased((s) => v(s, "j"), 3, (x, t) => { light.intensity = 60 * x * (0.9 + 0.1 * Math.sin(t * 4)); core.scale.setScalar(0.35 + x * (1 + Math.sin(t * 3) * 0.12)); });
    },
    horn: (g) => {
      // a long boatman's horn in a forked stand: it lifts to call
      const h = new THREE.Group(); h.add(new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.06, 1.5, 16, 1, true).rotateX(Math.PI / 2), mat(BRASS, { metalness: 0.6, roughness: 0.4, side: THREE.DoubleSide })), new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.035, 8, 22).translate(0, 0, 0.75), brass));
      h.position.y = 1.35; h.rotation.y = Math.PI; g.add(rod(0.06, 1.2, wood, 0, 0.6), rod(0.3, 0.08, wood, 0, 0.04), h);
      eased((s) => v(s, "k"), 4, (x) => { h.rotation.x = -0.35 * x; });
    },
    beads: (g) => {
      g.add(box(3.1, 0.12, 0.5, wood, 0, 1), box(0.12, 1, 0.4, wood, -1.3, 0.5), box(0.12, 1, 0.4, wood, 1.3, 0.5));
      const bs = Array.from({ length: 13 }, (_, i) => { const b = new THREE.Mesh(new THREE.SphereGeometry(0.095, 10, 8), glow([0xe05a4a, 0xe8c050, 0x6ab0d8][i % 3]!)); b.position.set((i - 6) * 0.23, 1.15, 0); g.add(b); return b; });
      ticks.push((s) => bs.forEach((b, i) => { b.visible = i < 10 + v(s, "n"); }));
    },
    note: (g, d) => {
      const k = ["low", "mid", "high"].indexOf(d.word), h = 2.3 - k * 0.55;
      const m = new THREE.Mesh(grown("spire", k % 2), new THREE.MeshStandardMaterial({ vertexColors: true, color: 0xe0d0b0, emissive: NOTE_COLOR[k]!, emissiveIntensity: 0.25, roughness: 0.5 })); m.scale.set(0.46 - k * 0.07, h, 0.46 - k * 0.07); m.castShadow = true;
      g.add(m, new THREE.Mesh(new THREE.TorusGeometry(0.6, 0.04, 6, 24).rotateX(Math.PI / 2).translate(0, 0.06, 0), glow(NOTE_COLOR[k]!)));
      lamps.push({ mesh: m, note: k, room: d.room, until: 0 });
    },
    seat: (g) => { g.add(rod(0.52, 0.5, wood, 0, 0.25), rod(0.46, 0.04, mat(0xa88a62), 0, 0.52)); },
    post: (g, d) => {
      const horn = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.1, 0.8, 16, 1, true).rotateX(-1.1), mat(BRASS, { metalness: 0.6, side: THREE.DoubleSide })); horn.position.set(0, 1.4, -0.15);
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), glow(0x40302a)); eye.position.set(0, 1.95, 0); g.add(rod(0.07, 1.2, wood, 0, 0.6), horn, eye);
      if (d.room === 3) lamps.push({ mesh: eye, note: 3, room: 3, until: 0 });
    },
  };
  /** Where each of a mirror's settings sends the light (region 2). */
  function targets(id: string): P3[] {
    const dev = (k: string) => { const d = l.devices.find((x) => x.id === k)!; return { ...d.at, y: d.at.y + 1.5 }; }, door = (k: string) => { const m = mid(l.ways.find((w) => w.id === k)!); return { ...m, y: m.y + 1.6 }; };
    const c = l.rock.chambers[l.devices.find((d) => d.id === id)!.room]!, me = dev(id);
    const back: P3 = { x: c.x + (c.x - me.x) * 0.3, z: c.z + c.r * 0.9, y: c.y + 1.6 }, up: P3 = { x: c.x, z: c.z, y: c.y + 7 };
    return { m0: [back, dev("m1")], m1: [back, dev("m2"), dev("m3")], m2: [back, dev("m3")], m3: [door("perch"), up, dev("m4")], m4: [door("blast"), back, up] }[id] ?? [back];
  }
  /** Which way the light goes from room to room: by the middle of the door it opens, so it never goes through rock. */
  const VIA: Record<string, string> = { "m0:1": "guard", "m1:1": "fuse", "m1:2": "heave", "m2:1": "switch", "m3:2": "perch" };
  const spots = new Map<string, THREE.Group>();
  for (const d of l.devices) {
    const g = new THREE.Group(), c = l.rock.chambers[d.room]!;
    g.position.set(d.at.x, d.at.y, d.at.z); g.rotation.y = Math.atan2(c.x - d.at.x, c.z - d.at.z); if (d.look === "mirror") g.rotation.y = 0;
    PARTS[d.look](g, d); group.add(g); spots.set(d.id, g);
    // a ring on the floor under everything that can be worked, so you know where to stand
    if (d.look !== "sign" && d.look !== "note") { const r = new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffd890, transparent: true, opacity: 0.4, depthWrite: false })); r.position.y = 0.1; g.add(r); }
  }

  // --- the lamp's beam, redrawn when a mirror turns
  if (l.n === 2) {
    const beamMat = new THREE.MeshBasicMaterial({ color: 0xffe8a8, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false }), beams = new THREE.Group(); group.add(beams);
    const first = l.rock.chambers[0]!, src: P3 = { x: first.x + 3.4, y: first.y + 1.7, z: first.z + 1.6 };
    const lampBox = new THREE.Group(); lampBox.position.set(src.x, src.y, src.z); lampBox.add(box(0.6, 0.6, 0.6, iron), new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 8), glow(0xfff2c8)), rod(0.06, 1.5, iron, 0, -0.95)); group.add(lampBox);
    const end = new THREE.PointLight(0xffe0a0, 45, 9, 1.4); group.add(end);
    const V = (p: P3) => new THREE.Vector3(p.x, p.y, p.z);
    let drawn = "";
    ticks.push((s) => {
      const key = ["m0", "m1", "m2", "m3", "m4"].map((k) => v(s, k)).join();
      if (key === drawn) return;
      drawn = key;
      for (const o of [...beams.children]) { beams.remove(o); if (o instanceof THREE.Mesh) o.geometry.dispose(); }
      const pts = [src]; let at: string | null = "m0";
      while (at) {
        const id: string = at, k = v(s, id), to = targets(id)[k]!, via = VIA[`${id}:${k}`], d = l.devices.find((x) => x.id === id)!;
        pts.push({ ...d.at, y: d.at.y + 1.5 });
        if (via) { const w = l.ways.find((x) => x.id === via)!; const ends = w.tunnel.pts.map((p) => ({ ...p, y: p.y + 1.7 })); pts.push(...ends); } else pts.push(to);
        at = id === "m0" && k ? "m1" : id === "m1" && k ? (k === 1 ? "m2" : "m3") : id === "m2" && k ? "m3" : id === "m3" && k === 2 ? "m4" : null;
      }
      for (let i = 1; i < pts.length; i++) {
        const a = V(pts[i - 1]!), b = V(pts[i]!), len = a.distanceTo(b), o = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, len, 8, 1, true), beamMat);
        o.position.copy(a).lerp(b, 0.5); o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize()); beams.add(o);
      }
      const last = pts[pts.length - 1]!; end.position.set(last.x, last.y, last.z);
    });
  }

  // --- the sun of the mine: shafts that lean with the hour
  if (l.n === 6) {
    const shafts = l.rock.chambers.slice(1, 5).map((c) => { const o = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.7, 9, 16, 1, true), new THREE.MeshBasicMaterial({ color: 0xffe0a0, transparent: true, opacity: 0.06, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending })); o.position.set(c.x, c.y + 4, c.z); group.add(o); return o; });
    const color = new THREE.Color(), hues = [0xffe8c8, 0xffffff, 0xff9a50].map((h) => new THREE.Color(h));
    eased((s) => v(s, "s") - 1, 2, (x) => shafts.forEach((o) => { o.rotation.z = x * 0.6; o.material.color.copy(color.copy(hues[1]!).lerp(x < 0 ? hues[0]! : hues[2]!, Math.min(1, Math.abs(x)))); }));
  }

  // --- the lantern, in your hand or on its stand
  if (l.n === 7) {
    const lantern = new THREE.Group(), light = new THREE.PointLight(0xffc060, 90, 17, 1.3); lantern.add(light, new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8), glow(0xffe0a0)), rod(0.17, 0.05, iron, 0, 0.2), rod(0.17, 0.05, iron, 0, -0.18)); group.add(lantern);
    const to = new THREE.Vector3(); let power = 90;
    ticks.push((s, t, dt, at) => {
      const d = spots.get(`stand${v(s, "l")}`);
      if (v(s, "c") || !d) to.set(at.x + 0.4, at.y + 1, at.z); else to.set(d.position.x, d.position.y + 1.25, d.position.z);
      const k = Math.min(1, dt * 9), held = !!v(s, "c") || !d;
      lantern.position.lerp(to, k);
      // in your hand it would burn your coat out, so its light then comes from over your head, and softer
      light.position.y += ((held ? 3 : 0) - light.position.y) * k; power += ((held ? 50 : 90) - power) * k; light.intensity = power * (0.92 + 0.08 * Math.sin(t * 8) * Math.sin(t * 3.1));
    });
  }

  // --- the lair's door: a tall arch of the region's rock over a red dark
  const deep = l.rock.chambers[l.rock.chambers.length - 1]!, arch = new THREE.Group(), throat = new THREE.Mesh(new THREE.CircleGeometry(1.7, 24, 0, Math.PI).scale(0.85, 1.7, 1), new THREE.MeshBasicMaterial({ color: 0x1a0402, side: THREE.DoubleSide }));
  const breath = new THREE.PointLight(0xff4020, 30, 10, 1.4); breath.position.set(0, 1.6, 0.9);
  for (let i = 0; i < 9; i++) { const a = (i / 8) * Math.PI, r = new THREE.Mesh(new THREE.DodecahedronGeometry(0.55, 0), wall); r.position.set(Math.cos(a) * 1.75, Math.sin(a) * 3.1, 0); r.rotation.set(i, i, 0); arch.add(r); }
  arch.add(throat, breath); arch.position.set(l.door.x, l.door.y, l.door.z); arch.rotation.y = Math.atan2(deep.x - l.door.x, deep.z - l.door.z); group.add(arch);
  ticks.push((_s, t) => { breath.intensity = 26 + 14 * Math.sin(t * 1.5); });

  // --- what is waiting: its shadow goes over the room, and the lamps go down with it
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(1, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0, depthWrite: false })); shadow.renderOrder = 2; group.add(shadow);
  let felt = Infinity, feltIn = deep, clock = 0;
  const answers: { at: number; run(): void }[] = [];
  /** Runs `f` `secs` from now, while you are still in here. */
  const later = (secs: number, f: () => void) => answers.push({ at: clock + secs, run: f });
  const flash = (room: number, note: number) => { for (const x of lamps) if (x.room === room && x.note === note) x.until = clock + 0.45; };
  function sing(room: number, s: State, at = 0.3) { for (const k of TUNES[room === 3 && v(s, "q3") >= VERSE ? 4 : room] ?? []) { later(at, () => { sound.note(k); flash(room, k); }); at += k === 3 ? 1.5 : 0.75; } }
  /** The mouth of way `id` pulses once for each knock it answers with. */
  const pulses: { light: THREE.PointLight; at: number }[] = [];
  function answer(id: string, n: number, after: number) {
    const w = l.ways.find((x) => x.id === id)!, m = mid(w), c = l.rock.chambers[w.a]!, pan = clamp((m.x - c.x) / 8, -1, 1);
    sound.knock(n, after, pan, 0.4);
    for (let i = 0; i < n; i++) later(after + i * 0.42, () => { const light = new THREE.PointLight(0x9ae8d8, 60, 9, 1.3); light.position.set(w.tunnel.pts[0]!.x, w.tunnel.pts[0]!.y + 1.4, w.tunnel.pts[0]!.z); group.add(light); pulses.push({ light, at: clock }); });
  }
  // region 4's mouths look alike in the dark, so each that answers has its own glowing fungus beside it, which the words name
  if (l.n === 4) for (const [id, hex] of [["loop1", 0x4a90ff], ["fork", 0xffa030], ["loop3", 0xffa030], ["loop2", 0x4a90ff], ["deep", 0xf4f0ff]] as const) {
    const w = l.ways.find((x) => x.id === id)!, c = l.rock.chambers[w.a]!, m = w.tunnel.pts[0]!, d = Math.hypot(m.x - c.x, m.z - c.z) || 1, ux = (m.x - c.x) / d, uz = (m.z - c.z) / d;
    for (const side of [-1, 1]) for (let i = 0; i < 4; i++) {
      const h = 0.35 + 0.22 * ((i * 7) % 4), x = c.x + ux * (c.r - 0.7) - uz * side * (1.5 + 0.2 * (i % 2)) + ux * (i - 1.5) * 0.28, z = c.z + uz * (c.r - 0.7) + ux * side * (1.5 + 0.2 * (i % 2)) + uz * (i - 1.5) * 0.28;
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.17, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), glow(hex)), stem = rod(0.035, h, wood, 0, h / 2); cap.position.y = h; const one = new THREE.Group(); one.add(cap, stem); one.position.set(x, chamberFloor(c, x, z), z); group.add(one);
    }
    const light = new THREE.PointLight(hex, 9, 6, 1.5); light.position.set(c.x + ux * (c.r - 0.9), c.y + 1, c.z + uz * (c.r - 0.9)); group.add(light);
  }
  const KNOCKS: Record<string, [string, number][]> = { k0: [["drip", 3]], k1: [["loop1", 2], ["fork", 3]], k2: [["loop3", 1], ["loop2", 2], ["deep", 3]] };

  /** It says its things from behind the slab, a breath between each. */
  function says() { let at = 1; for (const n of SAYS) { answer("last", n, at); at += n * 0.42 + 1.2; } }

  return {
    group,
    /** The height you are drawn at: on the floor, or floating with your head out where the water is deep. */
    stand: (at: P3) => Math.max(at.y, W - 1.05),
    /** How deep the water is where you stand. */
    depth: (at: P3) => Math.max(0, W - at.y),
    /** What a run's event looks and sounds like. */
    show(e: LockEvent, r: Run) {
      if (e.kind === "room") { if (e.omen) { felt = 0; feltIn = l.rock.chambers[e.room]!; sound.omen(); } if (l.n === 8) sing(e.room, r.s); if (l.n === 4 && e.room === 3) says(); if (l.n === 9 && e.room === 4 && !r.s.k) later(1.4, () => sound.cry()); }
      if (e.kind === "loop") sound.knock(2);
      if (e.kind === "use") {
        const d = e.device;
        if (d.look === "note") { const k = ["low", "mid", "high"].indexOf(d.word); sound.note(k); flash(d.room, k); if (e.say === 2) sound.grind(); if (e.say === 4) sing(d.room, r.s, 1.6); }
        else if (d.look === "post") sing(d.room, r.s);
        else if (d.look === "horn") { if (e.say) sound.call(); else later(1, () => sound.cry()); }
        else if (d.look === "log") { sound.knock(d.id === "k3" ? r.s.n || 1 : 1); (KNOCKS[d.id] ?? []).forEach(([id, n], i) => answer(id, n, 1 + i * 1.7)); }
        else if (d.look === "seat") { if (!e.changed) { if (!e.say) says(); } else if (e.say === SAYS.length) sound.grind(); else if (e.say > SAYS.length) sound.omen(); else sound.clunk(); }
        else if (d.look !== "sign" && e.changed) sound.clunk();
      }
    },
    tick(time: number, dt: number, r: Run, now: ReadonlySet<Beast>) {
      clock += dt; beasts = now;
      for (let i = answers.length - 1; i >= 0; i--) if (answers[i]!.at <= clock) answers.splice(i, 1)[0]!.run();
      for (let i = pulses.length - 1; i >= 0; i--) { const p = pulses[i]!, a = clock - p.at; p.light.intensity = 60 * Math.max(0, 1 - a / 0.35); if (a > 0.4) { group.remove(p.light); pulses.splice(i, 1); } }
      for (const f of ticks) f(r.s, time, dt, r.at);
      for (const x of lamps) { const on = clock < x.until; if (x.mesh.material instanceof THREE.MeshStandardMaterial) x.mesh.material.emissiveIntensity = on ? 1.8 : 0.25; else x.mesh.material.color.setHex(on ? HOWL : 0x40302a); }
      felt += dt;
      const u = felt / 2.6, over = u < 1 ? Math.sin(u * Math.PI) : 0;
      shadow.material.opacity = over * 0.75; shadow.visible = over > 0;
      if (over) { const x = feltIn.x + (u * 2 - 1) * feltIn.r * 0.8, z = feltIn.z + (u * 2 - 1) * feltIn.r * 0.5; shadow.position.set(x, chamberFloor(feltIn, x, z) + 0.12, z); shadow.scale.set(3.2, 1, 1.5 + Math.sin(u * 14) * 0.5); }
      rock.tick(time, over * 0.75, r.at);
    },
    dispose() { rock.dispose(); },
  };
}
export type LockRoom = ReturnType<typeof buildLock>;

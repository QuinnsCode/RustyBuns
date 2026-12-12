// The level select's dioramas (#6879): each level as a small isometric scene on a plinth, built from the gear models
// the rooms already use (@rustybuns/models): Learn a gear wall with a guitar leaning on an amp, Studio a room's corner
// with a desk, two decks and a mixer and a speaker either side, Event a stage with a PA stack each side and a few people
// in front. One WebGL renderer draws them all into a 2D canvas each, as the door's shelf does (front-shelf.ts): the one in
// front sways and pulses at 30 frames a second at most, the others are drawn once. The glow is the page's: a copy of
// the picture under a CSS threshold and blur (menu.css .glow), so no post pass and nothing new to load.
import * as THREE from "three";
import { mulberry32 } from "@rustybuns/util";
import { randomAvatar } from "@rustybuns/util/avatar";
import { gear, gearLook, type GearId } from "@rustybuns/models/gear";
import { fromAvatar, human, paintedLook, type Human } from "@rustybuns/models/human";
import type { SectorId } from "./paths.ts";
import { due, lowerCap } from "./power.ts";
import { powerNow } from "./power-watch.ts";

const look = gearLook();
const mat = (color: number, roughness = 0.85, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
/** A strip that lights in the level's colour: the glow layer picks it out. */
const lit = (tone: THREE.Color, k: number) => new THREE.MeshStandardMaterial({ color: 0x000000, emissive: tone, emissiveIntensity: k });
/** A box `w` x `h` x `d` standing on `y` at (x, z). */
export function slab(w: number, h: number, d: number, m: THREE.Material, x = 0, y = 0, z = 0) {
  const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  b.position.set(x, y + h / 2, z);
  return b;
}
/** A piece of gear standing on `y` at (x, z), turned `turn` about its middle; its height on userData. */
export function put(id: GearId, x: number, z: number, y = 0, turn = 0) {
  const m = gear(id, { look }), b = new THREE.Box3().setFromObject(m), g = new THREE.Group();
  m.position.set(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2);
  g.add(m); g.position.set(x, y, z); g.rotation.y = turn; g.userData.h = b.max.y - b.min.y;
  return g;
}
/** Gear stood one on another, bottom first. */
export function stack(ids: readonly GearId[], x: number, z: number, turn = 0) {
  const g = new THREE.Group();
  let y = 0;
  for (const id of ids) { const p = put(id, 0, 0, y), h: unknown = p.userData.h; g.add(p); y += typeof h === "number" ? h : 0; }
  g.position.set(x, 0, z); g.rotation.y = turn;
  return g;
}
/** A lead along `points`, lying where it is put. */
function lead(points: [number, number, number][]) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  return new THREE.Mesh(new THREE.TubeGeometry(curve, 40, 0.012, 6), mat(0x0d0d0f, 0.6));
}

export interface Built { group: THREE.Group; glow: THREE.MeshStandardMaterial[]; crowd: Human[] }

/** Learn: a gear wall with a shelf, an amp head on its 4x12, and a guitar leaning on it, plugged in. */
function learn(tone: THREE.Color): Built {
  const g = new THREE.Group(), bar = lit(tone, 0.9);
  g.add(slab(3, 1.9, 0.08, mat(0x2b2f3a), 0, 0, -1));
  g.add(slab(3, 0.01, 1.5, mat(0x5a4330, 0.75), 0, 0, -0.27)); // a wood floor, so the black amp stands off it
  g.add(slab(1.3, 0.04, 0.24, mat(0x6b4a2e, 0.7), -0.75, 1.25, -0.84));
  g.add(put("di-box", -1.05, -0.84, 1.29), put("mic-condenser", -0.55, -0.84, 1.29));
  g.add(slab(2.6, 0.04, 0.04, bar, 0, 1.84, -0.94));
  g.add(stack(["cab-4x12", "amp-head"], 0.5, -0.6));
  const foot = new THREE.Group();
  foot.position.set(-0.12, 0, -0.45); foot.rotation.z = -0.2;
  foot.add(put("guitar", 0, 0));
  g.add(foot);
  g.add(lead([[-0.05, 0.22, -0.41], [0.02, 0.015, -0.15], [0.3, 0.015, -0.12], [0.32, 0.5, -0.38], [0.3, 0.86, -0.46]]));
  g.add(put("mic-stand", 1.15, -0.2, 0, -0.5));
  return { group: g, glow: [bar], crowd: [] };
}

/** Studio: a room's corner, a rug, a desk with two decks and a mixer, a speaker on a plinth either side. */
export function studio(tone: THREE.Color): Built {
  const g = new THREE.Group(), wall = mat(0x2a2633), strip = lit(tone, 0.9);
  g.add(slab(3, 1.7, 0.08, wall, 0, 0, -1.1), slab(0.08, 1.7, 2.3, wall, -1.5, 0, 0));
  for (const x of [-0.85, 0.85]) g.add(slab(0.55, 0.7, 0.05, mat(0x3b3550, 1), x, 0.75, -1.04));
  g.add(slab(0.05, 0.6, 0.8, mat(0x3b3550, 1), -1.44, 0.8, -0.1));
  g.add(slab(1.8, 0.01, 1.3, mat(0x40302a, 1), 0.1, 0, 0));
  g.add(slab(1.9, 0.05, 0.7, mat(0x8a6a48, 0.6), 0, 0.72, -0.55));
  for (const x of [-0.9, 0.9]) g.add(slab(0.06, 0.72, 0.66, mat(0x1d1e22, 0.6, 0.3), x, 0, -0.55));
  g.add(slab(1.86, 0.025, 0.02, strip, 0, 0.73, -0.2));
  g.add(put("turntable", -0.56, -0.55, 0.77), put("mixer-dj", 0, -0.55, 0.77), put("turntable", 0.56, -0.55, 0.77));
  for (const s of [-1, 1]) {
    g.add(slab(0.3, 0.55, 0.3, mat(0x1d1e22, 0.7), s * 1.2, 0, -0.55));
    const spk = put("top-12-powered", s * 1.2, -0.55, 0.55, -s * 0.35);
    g.add(spk);
  }
  return { group: g, glow: [strip], crowd: [] };
}

/** Event: a stage with a lit wall behind it and a DJ table, a PA stack either side, and a few people in front. */
export function event(tone: THREE.Color): Built {
  const g = new THREE.Group(), wall = lit(tone, 0.55);
  g.add(slab(2.8, 0.4, 1.2, mat(0x1b1d22, 0.8), 0, 0, -0.8));
  g.add(slab(2.4, 1.3, 0.06, wall, 0, 0.75, -1.33));
  g.add(slab(0.95, 0.8, 0.5, mat(0x111216, 0.6), 0, 0.4, -0.85));
  g.add(put("deck-cd", -0.3, -0.85, 1.2), put("mixer-dj", 0, -0.85, 1.2), put("deck-cd", 0.3, -0.85, 1.2));
  for (const s of [-1, 1]) g.add(stack(["sub-18", "sub-18", "top-15-passive"], s * 1.75, -0.6, -s * 0.25));
  const rnd = mulberry32(11), crowd: Human[] = [];
  for (const [i, [x, z]] of ([[-1.1, 0.75], [-0.35, 1.0], [0.4, 0.8], [1.15, 1.05], [0.05, 1.6], [-0.8, 1.55]] as const).entries()) {
    const { build, outfit, palette } = fromAvatar(randomAvatar(rnd));
    const h = human(build, outfit, palette, i + 1);
    paintedLook(h);
    h.pose({ speed: 0 }, 0);
    h.root.position.set(x, 0, z); h.root.rotation.y = Math.PI + (rnd() - 0.5) * 0.5; // toward the stage
    g.add(h.root); crowd.push(h);
  }
  return { group: g, glow: [wall], crowd };
}

const BUILD: Record<SectorId, (tone: THREE.Color) => Built> = { learn, studio, event };

interface Scene { root: THREE.Group; spin: THREE.Group; glow: THREE.MeshStandardMaterial[]; base: number[]; crowd: Human[]; tone: THREE.Color; r: number }

/** A level's scene on its plinth, a lit band round the plinth, centred on the origin and swaying about it. */
function make(id: SectorId, tone: string): Scene {
  const c = new THREE.Color(tone), b = BUILD[id](c), box = new THREE.Box3().setFromObject(b.group);
  const size = box.getSize(new THREE.Vector3()), mid = box.getCenter(new THREE.Vector3());
  const band = lit(c, 0.9);
  b.group.add(slab(size.x + 0.4, 0.22, size.z + 0.4, mat(0x15171d, 0.55, 0.2), mid.x, -0.22, mid.z));
  b.group.add(slab(size.x + 0.46, 0.035, size.z + 0.46, band, mid.x, -0.13, mid.z));
  const spin = new THREE.Group(), root = new THREE.Group();
  b.group.position.set(-mid.x, -(box.max.y - 0.22) / 2, -mid.z);
  spin.add(b.group); root.add(spin);
  const glow = [...b.glow, band];
  const r = new THREE.Box3().setFromObject(root).getBoundingSphere(new THREE.Sphere()).radius;
  return { root, spin, glow, base: glow.map((m) => m.emissiveIntensity), crowd: b.crowd, tone: c, r };
}

/** Whether this browser can draw WebGL at all (else the menu shows flat pictures). */
export function hasWebGL() {
  try { const c = document.createElement("canvas"); return !!(c.getContext("webgl2") ?? c.getContext("webgl")); } catch { return false; }
}

export interface Slot { id: SectorId; tone: string; canvas: HTMLCanvasElement; glow?: HTMLCanvasElement }

export function mountDioramas() {
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const scenes = new Map<SectorId, Scene>();
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xdfe6ff, 0x2a2018, 1.9));
  const key = new THREE.DirectionalLight(0xfff1e0, 2.6); key.position.set(3, 5, 4); scene.add(key);
  const rim = new THREE.DirectionalLight(0xffffff, 1.6); rim.position.set(-3, -0.3, -3); scene.add(rim); // from a little below, so it edges things and leaves the floor its own colour
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 50);
  camera.position.set(10, 8.2, 10); camera.lookAt(0, 0, 0); // isometric: from up and to the right, looking down a little over 30 degrees
  let renderer: THREE.WebGLRenderer | null = null;
  let front: Slot | null = null, frame = 0, last = 0, t = 0, frames = 0;
  const drawn = new Set<SectorId>();

  const sceneOf = (s: Slot) => { let sc = scenes.get(s.id); if (!sc) { sc = make(s.id, s.tone); scenes.set(s.id, sc); } return sc; };
  function draw(s: Slot, at: number) {
    const px = Math.min(1024, Math.max(64, Math.round(s.canvas.clientWidth * Math.min(2, devicePixelRatio || 1))));
    renderer ??= (() => { const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.35; return r; })();
    const size = renderer.getSize(new THREE.Vector2());
    if (size.x !== px) renderer.setSize(px, px, false);
    const sc = sceneOf(s), half = sc.r * 0.8;
    camera.left = -half; camera.right = half; camera.top = half; camera.bottom = -half; camera.updateProjectionMatrix();
    // only the one in front moves: it sways a little each way of its front, its lights breathe on the beat, the crowd bobs
    sc.spin.rotation.y = still ? 0 : 0.3 * Math.sin(at * 0.45);
    const beat = still ? 0.5 : 0.5 + 0.5 * Math.sin(at * Math.PI * 4);
    sc.glow.forEach((m, i) => { m.emissiveIntensity = sc.base[i]! * (0.8 + 0.4 * beat); });
    sc.crowd.forEach((h, i) => { h.root.position.y = still ? 0 : 0.03 * Math.max(0, Math.sin(at * Math.PI * 4 + i * 0.9)); });
    rim.color.copy(sc.tone);
    scene.add(sc.root); renderer.render(scene, camera); scene.remove(sc.root);
    for (const c of [s.canvas, s.glow]) {
      if (!c) continue;
      if (c.width !== px) { c.width = px; c.height = px; }
      const g = c.getContext("2d")!;
      g.clearRect(0, 0, px, px); g.drawImage(renderer.domElement, 0, 0);
    }
    drawn.add(s.id); frames++;
  }
  function tick(now: number) {
    frame = 0;
    if (!front || document.hidden) return;
    // 30 a second at most, fewer idle or on battery (power.ts); it only sways for looks, so it is never busy
    if (due(now, last, lowerCap(30, powerNow().cap))) { t += Math.min(0.1, (now - last) / 1000 || 0); last = now; draw(front, t); }
    else if (!last) last = now;
    if (!still) frame = requestAnimationFrame(tick);
  }
  const wake = () => { if (!frame && front && !still) frame = requestAnimationFrame(tick); };
  document.addEventListener("visibilitychange", wake);

  return {
    /** Draws a level's scene once, still (a level not in front, or the small one on a landing). */
    still: (s: Slot) => draw(s, 0),
    /** Puts `s` in front: it alone moves from now on. Null stops them all. */
    front(s: Slot | null) {
      front = s;
      if (s) { draw(s, t); last = 0; wake(); }
    },
    /** What has been drawn: each level drawn at least once, the one in front, and the frames drawn in all. */
    state: () => ({ drawn: [...drawn], front: front?.id ?? null, frames }),
  };
}

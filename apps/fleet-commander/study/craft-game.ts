// The light craft models (scripts/craft-models.ts) under the battle's own lights: `craft-game.html`, then `window.game.levels()`,
// `.folds()` or `.swarm(400, "new")`. A study: nothing in the game loads this.
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import type { Role, Side } from "../src/names.ts";
import { craftGeometry, craftMaterial } from "../src/view/craft.ts";

const KINDS = [["interceptor", "navy", "fighter"], ["escort", "navy", "escort"], ["bomber", "navy", "bomber"], ["interceptor", "rim", "fighter"]] as const satisfies readonly (readonly [Role, Side, string])[];
/** Where each level gives way to the next, in the battle's units from the eye. */
export const NEAR = 260, MIDDLE = 900;
const canvas = document.getElementById("stage") as HTMLCanvasElement, gl = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
gl.setPixelRatio(1); gl.toneMapping = THREE.ACESFilmicToneMapping; gl.info.autoReset = false;

type Levels = Record<string, THREE.BufferGeometry>;
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
/** A packed mesh as plain numbers in its own place. (Its corners are small whole numbers in the file: moved as they are, they would clip.) */
function open(from: THREE.BufferGeometry, m: THREE.Matrix4): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry(), p = from.getAttribute("position"), c = from.getAttribute("color"), at = new Float32Array(p.count * 3), tint = new Float32Array(p.count * 3), v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(m).toArray(at, i * 3); tint.set([c.getX(i), c.getY(i), c.getZ(i)], i * 3); }
  g.setAttribute("position", new THREE.BufferAttribute(at, 3)); g.setAttribute("color", new THREE.BufferAttribute(tint, 3)); g.setIndex(from.index); return g;
}
/** A file's levels as plain geometry, at the size of the craft it would stand in for. */
async function levels(file: string, long: number): Promise<Levels> {
  const { scene } = await loader.loadAsync(`/ships/craft/${file}.glb`), out: Levels = {}; scene.updateMatrixWorld(true);
  for (const node of scene.children) node.traverse((o) => { if (o instanceof THREE.Mesh) out[node.name] = open(o.geometry, o.matrixWorld); });
  const b = new THREE.Box3().setFromBufferAttribute(out.near!.getAttribute("position") as THREE.BufferAttribute), k = long / (b.max.x - b.min.x);
  for (const g of Object.values(out)) g.scale(k, k, k);
  return out;
}
const long = (g: THREE.BufferGeometry) => { g.computeBoundingBox(); return g.boundingBox!.max.x - g.boundingBox!.min.x; };
const old = KINDS.map(([role, side]) => craftGeometry(role, side)), fresh = await Promise.all(KINDS.map(([, side, file], i) => levels(`${file}-${side}`, long(old[i]!))));
const paint = { navy: craftMaterial("navy"), rim: craftMaterial("rim") }; for (const m of Object.values(paint)) m.side = THREE.DoubleSide;

function stage() {
  const s = new THREE.Scene(); s.background = new THREE.Color(0x05070d); s.add(new THREE.AmbientLight(0x6a7890, 0.55));
  const sun = new THREE.DirectionalLight(0xfff2dc, 2.4); sun.position.set(-3000, 4000, 1500); const rim = new THREE.DirectionalLight(0x5a7cff, 0.6); rim.position.set(3000, -1000, -2000); s.add(sun, rim); return s;
}
function shoot(s: THREE.Scene, eye: [number, number, number], at: [number, number, number], fov = 40, w = 1600, h = 1000) {
  gl.setSize(w, h, false); const cam = new THREE.PerspectiveCamera(fov, w / h, 0.5, 20000); cam.position.set(...eye); cam.lookAt(...at); gl.info.reset(); gl.render(s, cam); return cam;
}
const tris = (g: THREE.BufferGeometry) => Math.round((g.index?.count ?? g.getAttribute("position").count) / 3);

/** Each craft in a row: today's, then near, middle and far, all the same size. */
function rows() {
  const s = stage(), told: Record<string, number[]> = {};
  KINDS.forEach(([role, side], r) => { const all = [old[r]!, fresh[r]!.near!, fresh[r]!.middle!, fresh[r]!.far!]; told[`${side} ${role}`] = all.map(tris); all.forEach((g, c) => { const m = new THREE.Mesh(g, paint[side]); m.position.set((c - 1.5) * 27, (1.5 - r) * 15.5, 0); m.rotation.set(0.62, -0.62, 0, "XYZ"); s.add(m); }); });
  shoot(s, [0, 0, 98], [0, 0, 0], 37); return told;
}
/** The two whose wings fold, out and folded. */
function folds() {
  const s = stage(); [0, 3].forEach((i, r) => [fresh[i]!.near!, fresh[i]!.folded!].forEach((g, c) => { const m = new THREE.Mesh(g, paint[KINDS[i]![1]]); m.position.set((c - 0.5) * 26, (0.5 - r) * 17, 0); m.rotation.set(0.5, -0.9, 0, "XYZ"); s.add(m); }));
  shoot(s, [0, 0, 62], [0, 0, 0], 34);
}

/** `n` craft in a fight round the eye, drawn as the battle draws them. "old": today's craft, one level. "new": three. Sixty frames, timed. */
async function swarm(n: number, which: "old" | "new", frames = 60) {
  const s = stage(), dummy = new THREE.Object3D(), roll = (i: number, k: number) => { const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); };
  const each = Math.ceil(n / KINDS.length), drawn = KINDS.map(([, side], k) => { const f = fresh[k]!; return (which === "old" ? [old[k]!] : [f.near!, f.middle!, f.far!]).map((g) => { const m = new THREE.InstancedMesh(g, paint[side], each); m.frustumCulled = false; s.add(m); return m; }); });
  const place = (t: number) => KINDS.forEach(([, side], k) => {
    const count = drawn[k]!.map(() => 0);
    for (let i = 0; i < each; i++) {
      const id = i + k * 1000, wing = Math.floor(i / 8), d = 90 + roll(wing + k * 50, 1) ** 1.5 * 1900, a = (roll(wing + k * 50, 2) - 0.5) * 1.1, x = d * Math.sin(a) + (roll(id, 3) - 0.5) * 130 + (side === "navy" ? -1 : 1) * 60, z = -d * Math.cos(a) + (roll(id, 4) - 0.5) * 130, y = (roll(id, 5) - 0.5) * 60 + (roll(wing + k * 50, 6) - 0.5) * d * 0.3;
      dummy.position.set(x + Math.sin(t + i) * 4, y, z); dummy.rotation.set(0, (side === "navy" ? 0 : Math.PI) + (roll(wing + k * 9, 7) - 0.5) * 1.6, (roll(id, 8) - 0.5) * 0.7, "YXZ"); dummy.updateMatrix();
      const far = Math.hypot(x, y - 40, z), l = which === "old" ? 0 : far < NEAR ? 0 : far < MIDDLE ? 1 : 2; drawn[k]![l]!.setMatrixAt(count[l]!++, dummy.matrix);
    }
    drawn[k]!.forEach((m, l) => { m.count = count[l]!; m.instanceMatrix.needsUpdate = true; });
  });
  const px = new Uint8Array(4), c = gl.getContext(), cpu: number[] = [], wait: number[] = [];
  for (let f = 0; f < frames; f++) { await new Promise((r) => requestAnimationFrame(r)); const t0 = performance.now(); place(f / 30); shoot(s, [0, 40, 0], [0, 10, -400], 50); const t1 = performance.now(); c.readPixels(0, 0, 1, 1, c.RGBA, c.UNSIGNED_BYTE, px); cpu.push(t1 - t0); wait.push(performance.now() - t1); }
  const mid = (a: number[]) => +a.sort((x, y) => x - y)[Math.floor(a.length / 2)]!.toFixed(2);
  return { which, craft: each * KINDS.length, triangles: gl.info.render.triangles, draws: gl.info.render.calls, cpu: mid(cpu), wait: mid(wait), levels: drawn.map((d) => d.map((m) => m.count)) };
}

const game = { levels: rows, folds, swarm, png: () => canvas.toDataURL("image/png") };
declare global { interface Window { game: typeof game } }
window.game = game;

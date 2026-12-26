// The study's page: `window.study.still(ship, view, opts)` lights a ship ("super-part", "escort", "pod-apart", "today-dreadnought") as the films do and takes a still of it;
// `study.black(ship, view)` is its silhouette. Nothing in the game loads this.
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { HULLS, type Hull, LOADS, type Load, SCALE, SMALL, type Side, type Small, bays, fit, hull, pod, sized } from "./designs.ts";
import { craftGeometry, craftMaterial } from "../src/view/craft.ts";
import { Kit } from "./kit.ts";
import { liner } from "./liner.ts";
import { type Family, rebel } from "./rebels.ts";
import { mark, rusty } from "./rust.ts";
import { Camera, type Shot, coat, signs } from "./paint.ts";

const canvas = document.getElementById("stage") as HTMLCanvasElement, camera = new Camera(canvas);
const v = (a: readonly number[]) => new THREE.Vector3(a[0], a[1], a[2]);
const ships = new Map<string, THREE.Group>();

/** Where each family's drives burn: up, across, how bright. */
const REBEL_FIRE: { readonly [F in Family]: readonly (readonly [number, number, number])[] } = { a: [[0, 104, 2.6e4], [0, -104, 1.2e4]], b: [[-8, 0, 4e4]], c: [[-34, 34, 3e4], [64, 34, 1e4]] };
const SCALE_PICK: Family = "c";

const cut = new Map<string, THREE.Group>();
/** What `draw` builds, as meshes; built once for each `key`, copied after that. */
function built(kind: string, draw: (k: Kit) => void, key: string, rust = false): THREE.Object3D {
  let g = cut.get(kind + key);
  if (!g) {
    g = new THREE.Group(); const k = new Kit(41); draw(k);
    for (const [c, geo] of k.geometry()) { const m = new THREE.Mesh(geo, c === "sign" ? signs() : c === "mark" ? mark() : rust ? rusty(c) : coat(c)), lit = ["mark", "sign", "port", "lamp", "drive", "bay", "blind", "window", "pool", "glass"].includes(c); m.castShadow = !lit; m.receiveShadow = !lit; g.add(m); }
    cut.set(kind + key, g);
  }
  return g.clone();
}

async function ship(name: string): Promise<THREE.Group> {
  const had = ships.get(name); if (had) return had;
  const g = new THREE.Group();
  if (name.startsWith("today-")) {
    const near = (await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(`/ships/${name.slice(6)}.glb`)).scene.getObjectByName("near")!;
    near.traverse((o) => { if (o instanceof THREE.Mesh) o.castShadow = o.receiveShadow = true; }); g.add(near);
  } else if (/^(cruiser|corvette)-[abc]/.test(name)) {
    // "cruiser-a", "corvette-b", and "cruiser-a-90": her long gun turned that many degrees to port.
    const [kind, family, turn] = name.split("-") as ["cruiser" | "corvette", Family, string | undefined], big = kind === "cruiser"; g.add(built(kind, (k) => rebel(k, kind, family, turn === undefined ? 0.42 : (Number(turn) * Math.PI) / 180), name, true));
    for (const [y, z, p] of REBEL_FIRE[family]) { const l = new THREE.PointLight(0xff8434, p * (big ? 1 : 0.22), big ? 420 : 200, 1.7); l.position.set(big ? -640 : -290, big ? y : y / 2, big ? z : z / 2); g.add(l); }
  } else if (name === "rebels" || name === "scale") {
    // The three cruisers side by side, or one beside the navy's flagship at the films' lengths (3,900 m and 1,180 m).
    const row: readonly (readonly [string, number, number, number, number])[] = name === "rebels" ? [["cruiser-a", 0, 0, -620, 1], ["cruiser-b", 0, 0, 0, 1], ["cruiser-c", 0, 0, 620, 1]] : [["command-part", 0, 0, -900, 3900 / 3400], [`cruiser-${SCALE_PICK}`, 700, 0, 1150, 1]];
    for (const [n, x, y, z, s] of row) { const one = (await ship(n)).clone(); one.position.set(x, y, z); one.scale.setScalar(s); g.add(one); }
  } else if (name === "liner") {
    g.add(built("liner", liner, name));
    for (const x of [-360, -145, 70]) { const w = new THREE.PointLight(0xffe0b0, 2.2e3, 200, 1.6); w.position.set(x, 262, 0); g.add(w); }
    const l = new THREE.PointLight(0x9fc8ff, 1.5e4, 420, 1.7); l.position.set(-1290, 0, 0); g.add(l);
  } else if (name === "lineup") {
    // The two carriers and the liner side by side, all at one scale.
    for (const [n, x, z] of [["destroyer-part", -150, -2350], ["command-part", 0, 0], ["liner", -350, 1720]] as const) { const one = (await ship(n)).clone(); one.position.set(x, 0, z); g.add(one); }
  } else {
    // "super-part": a hull and the pods in it. "escort": one pod and what is clamped to it. "pod-apart": the pod by itself.
    const load = (x: number, y: number, z: number, open: readonly Side[] = [], apart = false) => {
      const one = built("pod", (k) => sized(k, () => pod(k, open, apart)), `${open.join("-")}${apart}`); one.position.set(x, y, z); g.add(one); if (apart) return;
      const l = new THREE.PointLight(0x9fc8ff, 3e4, 520, 1.7); l.position.set(x - 780 * SCALE, y, z); g.add(l);
      // Work lamps in every open hangar.
      for (const s of open) { const w = new THREE.PointLight(0xffdcae, 7e3, 380, 1.6), side = s === "starboard" ? 1 : s === "port" ? -1 : 0, up = s === "up" ? 1 : s === "down" ? -1 : 0; w.position.set(x + 273 * SCALE, y + (up * 112 - (side ? -14 : 0)) * SCALE, z + side * 138 * SCALE); g.add(w); }
    };
    const [kind, how, flying] = name.split("-") as [string, Load | "apart", string | undefined];
    if (kind === "pod") load(0, 0, 0, [], how === "apart");
    else if (SMALL.includes(kind as Small)) { g.add(built("fit", (k) => fit(k, kind as Small), kind)); load(0, 0, 0, kind === "support" ? ["starboard", "port"] : []); }
    else {
      g.add(built("hull", (k) => hull(k, kind as Hull), kind));
      for (const b of bays(kind as Hull, how as Load)) if (b.full) load(b.x, b.y, b.z, flying ? ["up", "down"] : []); else { const w = new THREE.PointLight(0xffdcae, 9e3, 700, 1.5); w.position.set(b.x + 60, 30, b.z); g.add(w); }
    }
  }
  ships.set(name, g); return g;
}

export type Ask = Partial<Omit<Shot, "from" | "at" | "sun" | "fill" | "focus">> & { from: number[]; at: number[]; sun?: number[]; fill?: number[]; focus?: number[]; w?: number; h?: number; scale?: number; /** Dart interceptors for scale: where, and which way each heads (yaw), and its roll. */ darts?: number[][] };

async function still(name: string, a: Ask) {
  const g = await ship(name), scene = new THREE.Scene(), { from, at, sun = [0.5, 0.62, 0.75], fill = [-0.2, -0.5, 0.85], focus = [0, 0, 0], w = 1920, h = 1080, darts = [], ...rest } = a;
  scene.add(g); for (const [x, y, z, yaw = 0, roll = 0.25] of darts) { const mat = craftMaterial("navy"); mat.color.setScalar(0.42); mat.emissive.setScalar(0); const m = new THREE.Mesh(craftGeometry("interceptor", "navy"), mat); m.scale.setScalar(19 / 17); m.position.set(x!, y!, z!); m.rotation.set(roll, yaw, 0); m.castShadow = m.receiveShadow = true; scene.add(m); }
  const t0 = performance.now();
  await camera.take(scene, { fov: 28, reach: 2150, frames: 96, ...rest, from: v(from), at: v(at), sun: v(sun), fill: v(fill), focus: v(focus) }, w, h);
  let tris = 0; g.traverse((o) => { if (o instanceof THREE.Mesh) tris += (o.geometry.index ?? o.geometry.getAttribute("position")).count / 3; });
  return { ms: Math.round(performance.now() - t0), tris: Math.round(tris), box: size(g) };
}
const size = (g: THREE.Object3D) => { const b = new THREE.Box3().setFromObject(g); return [b.min, b.max].map((p) => p.toArray().map(Math.round)); };

/** Black on pale: from the side, above or the nose, all at one scale (`span` metres across the picture). */
async function black(name: string, view: "side" | "top" | "front", w = 1600, h = 700, span = 4300) {
  const g = await ship(name), scene = new THREE.Scene(), gl = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  scene.background = new THREE.Color(0xd9dde2); scene.overrideMaterial = new THREE.MeshBasicMaterial({ color: 0x0a0c10, side: THREE.DoubleSide }); scene.add(g);
  const cam = new THREE.OrthographicCamera(-span / 2, span / 2, (span * h) / w / 2, (-span * h) / w / 2, 1, 20000), d = { side: [0, 0, 1], top: [0, 1, 0], front: [1, 0, 0] }[view];
  cam.position.set(d[0]! * 9000, d[1]! * 9000, d[2]! * 9000); if (view === "top") cam.up.set(0, 0, -1); cam.lookAt(0, 0, 0);
  gl.setPixelRatio(1); gl.setSize(w, h, false); gl.render(scene, cam);
  canvas.width = w; canvas.height = h; const url = gl.domElement.toDataURL("image/png"); gl.dispose(); gl.forceContextLoss(); return url;
}

const study = { still, black, png: () => canvas.toDataURL("image/png"), ships: [...Object.keys(HULLS).flatMap((h) => LOADS.map((l) => `${h}-${l}`)), ...SMALL] };
declare global { interface Window { study: typeof study } }
window.study = study;

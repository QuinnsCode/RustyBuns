// The stills page for Learn's physics models (see shoot.ts): one model at a time under a dark sky.
// `window.stills.show(name)` builds it, frames it and renders one frame.
import * as THREE from "three";
import { atom, pnJunction, siliconCrystal } from "../../src/atoms.ts";

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.setSize(innerWidth, innerHeight);
document.body.style.margin = "0";
document.body.appendChild(renderer.domElement);

type Shot = { build: () => THREE.Object3D; eye: [number, number, number]; fov?: number };
const SHOTS: Record<string, Shot> = {
  "atom-si": { build: () => atom({ element: "Si", seed: 1, guides: true }).group, eye: [0, 1.2, 5.2] },
  "atom-ge-valence": { build: () => atom({ element: "Ge", seed: 1, valenceOnly: true }).group, eye: [0, 1.5, 7.5] },
  "atom-b": { build: () => atom({ element: "B", seed: 1 }).group, eye: [0.4, 1, 4] },
  crystal: { build: () => siliconCrystal({ seed: 4, cells: 2, dopants: [{ kind: "P" }, { kind: "B" }] }).group, eye: [14, 10, 20] },
  "crystal-4": { build: () => siliconCrystal({ seed: 4, cells: 4 }).group, eye: [24, 18, 32] },
  junction: { build: () => pnJunction({ seed: 3 }).group, eye: [3, 4.5, 15] },
  "junction-reverse": { build: () => { const j = pnJunction({ seed: 3 }); j.update(-4); return j.group; }, eye: [3, 4.5, 15] },
};

function show(name: string) {
  const shot = SHOTS[name];
  if (!shot) throw new Error(`no shot ${name}`);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0d1117);
  scene.add(new THREE.HemisphereLight(0xdde6f0, 0x1a1c20, 1.6));
  const key = new THREE.DirectionalLight(0xffffff, 2.2);
  key.position.set(5, 8, 6);
  scene.add(key);
  scene.add(shot.build());
  const camera = new THREE.PerspectiveCamera(shot.fov ?? 40, innerWidth / innerHeight, 0.01, 500);
  camera.position.set(...shot.eye);
  camera.lookAt(0, 0, 0);
  renderer.render(scene, camera);
  return true;
}
Object.assign(window, { stills: { show, names: Object.keys(SHOTS) } });

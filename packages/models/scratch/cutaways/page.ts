// The stills page for Learn's cut-away models (see shoot.ts): one model at a time under a dark sky.
// `window.stills.show(name)` builds it, frames it and renders one frame.
import * as THREE from "three";
import { boardStack, diode, transistor, tube } from "../../src/cutaways.ts";

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.setSize(innerWidth, innerHeight);
document.body.style.margin = "0";
document.body.appendChild(renderer.domElement);

/** `focus`: frame on this named part (the body, not its long leads). */
type Shot = { build: () => THREE.Object3D; fov?: number; dir?: [number, number, number]; focus?: string };
const SHOTS: Record<string, Shot> = {
  "diode-silicon": { build: () => diode({ kind: "silicon", seed: 1 }).group, focus: "body" },
  "diode-silicon-cutaway": { build: () => diode({ kind: "silicon", seed: 1, view: "cutaway" }).group, focus: "body" },
  "diode-germanium-cutaway": { build: () => diode({ kind: "germanium", seed: 1, view: "cutaway" }).group, focus: "body" },
  "diode-schottky-exploded": { build: () => diode({ kind: "schottky", seed: 1, view: "exploded" }).group, focus: "body" },
  "diode-led": { build: () => diode({ kind: "led", seed: 1 }).group, focus: "lens" },
  "diode-led-cutaway": { build: () => diode({ kind: "led", seed: 1, view: "cutaway" }).group, focus: "lens" },
  transistor: { build: () => transistor({ seed: 1 }).group, focus: "body" },
  "transistor-cutaway": { build: () => transistor({ seed: 1, view: "cutaway" }).group, focus: "body" },
  "transistor-mosfet-exploded": { build: () => transistor({ seed: 1, die: "mosfet", view: "exploded" }).group, focus: "die" },
  "tube-triode": { build: () => tube({ kind: "triode", seed: 1 }).group },
  "tube-triode-cutaway": { build: () => tube({ kind: "triode", seed: 1, view: "cutaway" }).group },
  "tube-pentode-cutaway": { build: () => tube({ kind: "pentode", seed: 1, view: "cutaway" }).group },
  "tube-beam-tetrode-exploded": { build: () => tube({ kind: "beam-tetrode", seed: 1, view: "exploded" }).group },
  board: { build: () => boardStack({ seed: 1 }).group, dir: [0.5, 0.45, 1] },
  "board-exploded": { build: () => boardStack({ seed: 1, explode: 1 }).group, dir: [0.5, 0.45, 1] },
  "board-4-layer-exploded": { build: () => boardStack({ seed: 1, layers: 4, explode: 1 }).group, dir: [0.5, 0.45, 1] },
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
  const model = shot.build();
  scene.add(model);
  // Frame the model's bounds from a three-quarter view.
  const focus = shot.focus ? model.getObjectByName(shot.focus) : model;
  if (!focus) throw new Error(`no ${shot.focus} in ${name}`);
  const box = new THREE.Box3().setFromObject(focus).expandByScalar(shot.focus ? 1.5 : 0), centre = box.getCenter(new THREE.Vector3()), r = box.getBoundingSphere(new THREE.Sphere()).radius;
  const fov = shot.fov ?? 35, camera = new THREE.PerspectiveCamera(fov, innerWidth / innerHeight, r / 100, r * 20);
  const dir = new THREE.Vector3(...(shot.dir ?? [0.55, 0.3, 1])).normalize();
  camera.position.copy(centre).addScaledVector(dir, r / Math.sin(((fov / 2) * Math.PI) / 180) * 0.95);
  camera.lookAt(centre);
  renderer.render(scene, camera);
  return true;
}
Object.assign(window, { stills: { show, names: Object.keys(SHOTS) } });

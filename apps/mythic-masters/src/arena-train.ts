// The fight on the Shay's flatcar (#8430): the ring is the car's planks, the forest goes by on both sides, and the grade
// gets steeper the longer the fight takes. Only the scenery moves and tips. The ring is the sim's own, flat and still.
import * as THREE from "three";
import { clamp01, lerp, mulberry32, smoothstep } from "@rustybuns/util";
import { engine } from "./world/shay-view.ts";
import { kit } from "./world/road-view.ts";
import type { Skin } from "./arena.ts";

/** Metres a second the forest goes by, the length it repeats over, and the grade (radians) at the start and after STEEP_S seconds. */
const V = 7, SPAN = 132, FROM = 0.035, TO = 0.15, STEEP_S = 75;
const SCALE = 2.5, DEEP = -10;

function planks(): THREE.CanvasTexture {
  const c = document.createElement("canvas"), x = c.getContext("2d")!, rnd = mulberry32(19);
  c.width = c.height = 1024;
  for (let i = 0; i < 32; i++) {
    const v = 0.72 + rnd() * 0.36, y = i * 32;
    x.fillStyle = `rgb(${Math.round(134 * v)},${Math.round(104 * v)},${Math.round(74 * v)})`; x.fillRect(0, y, 1024, 32);
    for (let j = 0; j < 14; j++) { x.strokeStyle = `rgba(40,26,14,${0.06 + rnd() * 0.12})`; x.lineWidth = 1 + rnd(); const g = y + 3 + rnd() * 26, a = rnd() * 1024; x.beginPath(); x.moveTo(a, g); x.lineTo(a + 90 + rnd() * 300, g + (rnd() - 0.5) * 3); x.stroke(); }
    x.fillStyle = "rgba(18,12,8,0.75)"; x.fillRect(0, y, 1024, 2);
    const joint = rnd() * 1024; x.fillRect(joint, y, 2, 32);
    for (const n of [joint - 10, joint + 12]) for (const h of [8, 24]) { x.beginPath(); x.arc(n, y + h, 2.2, 0, Math.PI * 2); x.fill(); }
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

/** Dresses ring g (radius R) as the flatcar; `far` (the sky and the hills) tips with the forest. The answer moves it, t in seconds. */
export function buildTrain(g: THREE.Group, R: number, skin: Skin, far: THREE.Object3D[]): (t: number) => void {
  const paint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide }), rnd = mulberry32(8430);
  const deck = new THREE.Mesh(new THREE.CircleGeometry(R, 64), new THREE.MeshStandardMaterial({ map: planks(), roughness: 0.92 }));
  deck.rotation.x = -Math.PI / 2; deck.position.y = 0.006; deck.receiveShadow = true; g.add(deck);
  // the frame under the planks, its stakes, and the coupling to the engine
  const k = kit();
  for (const x of [-9, 9]) k.box(1.1, 1.3, R * 1.9, 0x4c3a28, [x, -1.7, 0]);
  for (const z of [-12, -4, 4, 12]) k.box(26, 0.7, 0.8, 0x5c4630, [0, -1.5, z]);
  for (const z of [-9, 9]) for (const dz of [-2, 2]) for (const x of [-3.2, 3.2]) k.tube(1.1, 1.1, 0.5, 0x4a4c50, [x, -3.3, z + dz], [0, 0, Math.PI / 2], 22);
  for (let i = 0; i < 28; i++) { const a = (i / 28) * Math.PI * 2; if (Math.cos(a) * R > 6.5) continue; k.box(0.34, 0.9, 0.34, 0x6b5138, [Math.cos(a) * (R + 0.35), -0.6, Math.sin(a) * (R + 0.35)], [0, -a, 0]); }
  k.box(1, 0.8, 4, 0x4a4c50, [0, -1.6, -R - 1.4]);
  const frame = new THREE.Mesh(k.done(), paint); frame.castShadow = frame.receiveShadow = true; g.add(frame);
  // the engine pushes from the downhill end, -z
  const shay = new THREE.Mesh(engine(), paint); shay.castShadow = true;
  shay.scale.setScalar(SCALE); shay.rotation.y = -Math.PI / 2; shay.position.set(0, -4.4, -R - 5.9 * SCALE - 1.2); g.add(shay);

  // --- what goes by: tipped as one round the middle of the car, and slid along it
  const land = new THREE.Group(), slide = new THREE.Group(); g.add(land); land.add(slide, ...far);
  const green = new THREE.Color(skin.ground).multiplyScalar(0.7);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(150, 260).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: green, roughness: 1 })); floor.position.y = DEEP; land.add(floor);
  const line = kit();
  for (const x of [-3.2, 3.2]) line.box(0.3, 0.5, 240, 0x8d8a86, [x, -4.65, 0]);
  for (const x of [-3.4, 3.4]) line.box(1, 1.5, 240, 0x5c4630, [x, -6, 0]);
  land.add(new THREE.Mesh(line.done(), paint));
  const ties = kit();
  for (let z = -SPAN; z < SPAN; z += 2.2) ties.box(10, 0.5, 0.8, 0x6b5138, [0, -5.1, z]);
  for (let z = -SPAN; z < SPAN; z += 12) for (const x of [-5, -2, 2, 5]) ties.box(0.9, 7, 0.9, 0x5c4630, [x * 1.1, DEEP + 1.6, z], [0, 0, -x * 0.03]);
  slide.add(new THREE.Mesh(ties.done(), paint));
  const tree = (cones: number, hex: number) => { const t = kit(); t.tube(0.02, 0.05, 0.5, 0x4a3828, [0, 0.2, 0], undefined, 7); for (let i = 0; i < cones; i++) t.add(new THREE.ConeGeometry(0.21 - i * (0.15 / cones), 0.42, 9), new THREE.Color(hex).offsetHSL(0, 0, i * 0.018).getHex(), [Math.sin(i * 5) * 0.01, 0.3 + (i * 0.62) / cones, 0], [0, i, 0]); return t.done(); };
  const at = new THREE.Object3D();
  for (const [geo, n] of [[tree(5, 0x24402c), 130], [tree(4, 0x35543a), 90]] as const) {
    const m = new THREE.InstancedMesh(geo, paint, n * 2); m.frustumCulled = false; m.castShadow = false;
    for (let i = 0; i < n; i++) {
      // nearer than this one would brush the car; the low side is open, so you can see how far down it is
      const side = rnd() < 0.55 ? 1 : -1, x = side * (R + 6 + rnd() * rnd() * 34), z = rnd() * SPAN, h = 9 + rnd() * 9;
      for (const o of [0, 1]) { at.position.set(x, DEEP - 0.3, z - SPAN * o); at.rotation.y = rnd() * 6; at.scale.set(h * 0.9, h, h * 0.9); at.updateMatrix(); m.setMatrixAt(i * 2 + o, at.matrix); }
    }
    slide.add(m);
  }
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let began: number | undefined;
  return (t) => {
    began ??= t;
    const on = t - began;
    slide.position.z = -((on * (calm ? V / 3 : V)) % SPAN);
    land.rotation.x = lerp(FROM, TO, smoothstep(clamp01(on / STEEP_S)));
    land.position.y = calm ? 0 : Math.sin(on * 5.2) * 0.02; // the joints in the rails
  };
}

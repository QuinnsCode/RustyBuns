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

/** The forest floor from above: moss, leaves and bare earth. It repeats every quarter of SPAN, so it can slide with the trees. */
function litter(ground: THREE.Color): THREE.CanvasTexture {
  const c = document.createElement("canvas"), x = c.getContext("2d")!, rnd = mulberry32(77), S = 512; c.width = c.height = S;
  const base = ground.clone().multiplyScalar(0.8); x.fillStyle = `#${base.getHexString()}`; x.fillRect(0, 0, S, S);
  const blot = (n: number, r0: number, r1: number, inks: string[]) => { for (let i = 0; i < n; i++) { const r = r0 + rnd() * (r1 - r0), a = rnd() * S, b = rnd() * S; x.fillStyle = inks[i % inks.length]!; for (const dx of [-S, 0, S]) for (const dy of [-S, 0, S]) { x.beginPath(); x.ellipse(a + dx, b + dy, r, r * 0.7, i, 0, Math.PI * 2); x.fill(); } } };
  blot(70, 20, 70, ["rgba(52,40,26,0.2)", "rgba(28,44,24,0.28)", "rgba(96,104,62,0.16)"]); blot(260, 3, 9, ["rgba(20,34,18,0.45)", "rgba(74,90,48,0.4)", "rgba(60,44,28,0.45)"]); blot(900, 1, 2.6, ["#a8482a", "#c07a34", "#6a3a22", "#b89a44", "#5c7a3a"]);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

/** Dresses ring g (radius R) as the flatcar; `far` (the sky and the hills) tips with the forest, and `grove` plants the region's own
 *  trees at the places it is given (they come a moment later). The answer moves it, t in seconds. */
export function buildTrain(g: THREE.Group, R: number, skin: Skin, far: THREE.Object3D[], grove: (to: THREE.Group, at: readonly [x: number, y: number, z: number][], again: number) => void): (t: number) => void {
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
  const tile = SPAN / 4, map = litter(new THREE.Color(skin.ground)); map.repeat.set(5, 12);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(tile * 5, SPAN * 3).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map, roughness: 1 })); floor.position.y = DEEP; slide.add(floor);
  const line = kit();
  for (const x of [-3.2, 3.2]) line.box(0.3, 0.5, 240, 0x8d8a86, [x, -4.65, 0]);
  for (const x of [-3.4, 3.4]) line.box(1, 1.5, 240, 0x5c4630, [x, -6, 0]);
  land.add(new THREE.Mesh(line.done(), paint));
  const ties = kit();
  for (let z = -SPAN; z < SPAN; z += 2.2) ties.box(10, 0.5, 0.8, 0x6b5138, [0, -5.1, z]);
  for (let z = -SPAN; z < SPAN; z += 12) for (const x of [-5, -2, 2, 5]) ties.box(0.9, 7, 0.9, 0x5c4630, [x * 1.1, DEEP + 1.6, z], [0, 0, -x * 0.03]);
  slide.add(new THREE.Mesh(ties.done(), paint));
  // nearer than this a tree would brush the car
  grove(slide, Array.from({ length: 95 }, () => [(rnd() < 0.55 ? 1 : -1) * (R + 8 + rnd() * rnd() * 34), DEEP - 0.3, rnd() * SPAN] as [number, number, number]), SPAN);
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

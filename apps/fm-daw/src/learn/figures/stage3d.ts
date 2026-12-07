// A three.js stage inside a figure frame (figure-ui.ts), for the physics lessons' 3D scenes: a renderer that keeps the
// frame's width, a camera that turns round the middle when dragged (and slowly by itself unless `still`), and one
// dispose that frees every geometry, material and the renderer. Only the 3D figure files import this, so three.js
// loads only with them.
import * as THREE from "three";
import type { Frame } from "./figure-ui.ts";

export interface Stage {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  /** Draw once now (after a control changed, or for the still frame). */
  render: () => void;
  /** Turns of the camera round the y axis, radians. */
  turn: { yaw: number; pitch: number; distance: number };
}

/** Frees what `root` holds: each geometry and material once. */
export function freeAll(root: THREE.Object3D) {
  const mats = new Set<THREE.Material>();
  root.traverse((o) => {
    if (o instanceof THREE.Mesh || o instanceof THREE.Points || o instanceof THREE.Line) {
      o.geometry.dispose();
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) mats.add(m);
    }
  });
  for (const m of mats) m.dispose();
}

/**
 * A stage in `f.pic`, `aspect(width)` tall, looking at the origin from `distance` scene units. Returns null when the
 * browser has no WebGL; the caller then says in words what the picture shows.
 */
export function stage3d(f: Frame, label: string, distance: number, aspect: (w: number) => number): Stage | null {
  let renderer: THREE.WebGLRenderer;
  try { renderer = new THREE.WebGLRenderer({ antialias: true }); } catch { return null; }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setClearColor(0x0b0e14);
  const canvas = renderer.domElement;
  canvas.setAttribute("role", "img");
  canvas.setAttribute("aria-label", label);
  canvas.style.cssText = "display:block;width:100%;border-radius:10px;touch-action:none;cursor:grab";
  f.pic.append(canvas);
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xdfe6ee, 0x1a1410, 1.5));
  const sun = new THREE.DirectionalLight(0xffffff, 1.6);
  sun.position.set(2, 4, 3);
  scene.add(sun);
  const camera = new THREE.PerspectiveCamera(40, 1, 0.05, distance * 20);
  const turn = { yaw: 0.6, pitch: 0.35, distance };
  const render = () => {
    const c = Math.cos(turn.pitch);
    camera.position.set(Math.sin(turn.yaw) * c, Math.sin(turn.pitch), Math.cos(turn.yaw) * c).multiplyScalar(turn.distance);
    camera.lookAt(0, 0, 0);
    renderer.render(scene, camera);
  };
  const size = () => {
    const w = Math.max(240, f.pic.clientWidth || 600), h = Math.round(aspect(w));
    renderer.setSize(w, h, false);
    canvas.style.height = `${h}px`;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    render();
  };
  const ro = new ResizeObserver(size);
  ro.observe(f.pic);
  // drag to turn
  let drag: { x: number; y: number } | null = null;
  const down = (e: PointerEvent) => { drag = { x: e.clientX, y: e.clientY }; canvas.setPointerCapture(e.pointerId); };
  const move = (e: PointerEvent) => {
    if (!drag) return;
    turn.yaw -= (e.clientX - drag.x) * 0.01;
    turn.pitch = Math.max(-1.2, Math.min(1.2, turn.pitch + (e.clientY - drag.y) * 0.01));
    drag = { x: e.clientX, y: e.clientY };
    render();
  };
  const up = () => { drag = null; };
  canvas.addEventListener("pointerdown", down);
  canvas.addEventListener("pointermove", move);
  canvas.addEventListener("pointerup", up);
  canvas.addEventListener("pointercancel", up);
  f.onDispose(() => {
    ro.disconnect();
    canvas.removeEventListener("pointerdown", down);
    canvas.removeEventListener("pointermove", move);
    canvas.removeEventListener("pointerup", up);
    canvas.removeEventListener("pointercancel", up);
    freeAll(scene);
    renderer.dispose();
    canvas.remove();
  });
  size();
  return { scene, camera, render, turn };
}

/** Said in words when there is no WebGL. */
export function noWebgl(f: Frame, words: string) {
  const p = document.createElement("p");
  p.textContent = words;
  f.pic.append(p);
}

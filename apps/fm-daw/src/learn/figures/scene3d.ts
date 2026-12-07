// A three.js stage for the physics C figures, in a figure frame (figure-ui.ts): renderer, lights, a camera framed on one box, HTML tags that follow
// points in the scene, a stream of electrons, and a loop that stops (or one still frame). Imported only by 3D figures.
// stage3d.ts is the other 3D helper: it turns its camera round the middle when dragged, so it keeps its own canvas sizing.
import * as THREE from "three";
import { note, type Frame } from "./figure-ui.ts";
import { freeAll } from "./stage3d.ts";

export interface Stage {
  scene: THREE.Scene;
  render: () => void;
  /** Frame the camera on `box`, seen from `dir`. */
  frame: (box: THREE.Box3, dir: THREE.Vector3) => void;
  tag: (text: string, color: string, at: THREE.Vector3) => void;
  /** Calls `tick(seconds)` each frame until dispose; with `still`, once. */
  loop: (tick: (dt: number) => void) => void;
}

/** The stage in `f.pic`, or null (and a note) where WebGL is missing. */
export function stage(f: Frame, still: boolean, noWebgl: string): Stage | null {
  let renderer: THREE.WebGLRenderer;
  try { renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: still }); } catch { note(f, noWebgl); f.host.dataset.figure = "no-webgl"; return null; }
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.setClearColor(0x0b0e14);
  f.pic.classList.add("lf-fill");
  f.pic.append(renderer.domElement);
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(30, 1, 0.01, 1000);
  scene.add(new THREE.HemisphereLight(0xe6edf2, 0x1a1410, 1.5));
  const sun = new THREE.DirectionalLight(0xffffff, 2);
  sun.position.set(2, 4, 5);
  scene.add(sun);
  const tags: { el: HTMLElement; at: THREE.Vector3 }[] = [];
  let aim: { box: THREE.Box3; dir: THREE.Vector3 } | null = null;
  const place = () => {
    const w = Math.max(1, f.pic.clientWidth), h = Math.max(1, f.pic.clientHeight);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    if (aim) {
      const c = aim.box.getCenter(new THREE.Vector3()), s = aim.box.getSize(new THREE.Vector3());
      const fit = Math.max(s.y, s.x / Math.min(camera.aspect, 1.6)) * 0.62 / Math.tan((camera.fov * Math.PI) / 360);
      camera.position.copy(c).addScaledVector(aim.dir.clone().normalize(), fit + s.z);
      camera.lookAt(c);
    }
    camera.updateProjectionMatrix();
  };
  const render = () => {
    renderer.render(scene, camera);
    const w = f.pic.clientWidth, h = f.pic.clientHeight, p = new THREE.Vector3();
    for (const t of tags) {
      p.copy(t.at).project(camera);
      t.el.style.left = `${Math.min(w - 40, Math.max(40, (p.x * 0.5 + 0.5) * w))}px`;
      t.el.style.top = `${(-p.y * 0.5 + 0.5) * h}px`;
    }
  };
  const ro = new ResizeObserver(() => { place(); render(); });
  ro.observe(f.pic);
  let raf = 0;
  f.host.dataset.figure = "on";
  f.onDispose(() => {
    cancelAnimationFrame(raf);
    ro.disconnect();
    freeAll(scene);
    renderer.dispose();
  });
  return {
    scene, render,
    frame: (box, dir) => { aim = { box, dir }; place(); },
    tag: (text, color, at) => {
      const el = document.createElement("div");
      el.className = "lf-tag";
      el.textContent = text;
      el.style.color = color;
      f.pic.append(el);
      tags.push({ el, at });
    },
    loop: (tick) => {
      if (still) { tick(1.5); render(); return; }
      let last = performance.now();
      const step = (now: number) => { tick(Math.min(0.1, (now - last) / 1000)); last = now; render(); raf = requestAnimationFrame(step); };
      raf = requestAnimationFrame(step);
    },
  };
}

/** A box's world bounds. */
export const boundsOf = (o: THREE.Object3D) => { o.updateWorldMatrix(true, true); return new THREE.Box3().setFromObject(o); };

/**
 * `count` electrons, each running a path `at(u, lane, out)` from u = 0 to 1 (`lane` is its own fixed random number).
 * `setRate(r)`: the share of them flowing, 0 to 1. `step(dt)` moves them on by `speed` paths a second.
 */
export function electrons(scene: THREE.Scene, count: number, size: number, color: string, at: (u: number, lane: number, out: THREE.Vector3) => void, speed = 0.6) {
  const pos = new Float32Array(count * 3), phase = Float32Array.from({ length: count }, (_, i) => (i * 0.618) % 1), lane = Float32Array.from({ length: count }, (_, i) => ((i * 7919) % 1000) / 1000);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({ color, size, sizeAttenuation: true, depthTest: false, transparent: true }));
  pts.renderOrder = 5;
  scene.add(pts);
  const p = new THREE.Vector3();
  let shown = 0;
  const step = (dt: number) => {
    for (let i = 0; i < shown; i++) {
      phase[i] = (phase[i]! + dt * speed * (0.8 + 0.4 * lane[i]!)) % 1;
      at(phase[i]!, lane[i]!, p);
      pos.set([p.x, p.y, p.z], i * 3);
    }
    geo.attributes.position!.needsUpdate = true;
    geo.setDrawRange(0, shown);
  };
  return { setRate: (r: number) => { shown = Math.round(Math.min(1, Math.max(0, r)) * count); step(0); }, step };
}

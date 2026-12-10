// A board's layer stack in 3D for the board lessons (#7360): packages/models' boardStack (a 20 × 12 mm piece of a
// 1.6 mm board, cut through a via and a through-hole pad), turning slowly, with a slider that pulls the layers apart
// and one that picks 2 or 4 copper layers. The legend lists each layer top to bottom with its real thickness (the thin
// ones are drawn 6 times thicker so they show). three.js, loaded only when this figure is on screen.
import * as THREE from "three";
import { boardStack, type BoardStackModel } from "@rustybuns/models/cutaways";
import { dataNumber, dataPick, figureFrame, LOOK, slider } from "./figure-ui.ts";
import type { MountFigure } from "./index.ts";
import { freeAll } from "./stage3d.ts";

const thick = (mm: number) => (mm < 0.1 ? `${Math.round(mm * 1000)} µm` : `${mm} mm`);

export const mount: MountFigure = (el, { still }) => {
  const f = figureFrame(el, "A board's layer stack");
  const view = f.pic, legend = f.legend;
  view.classList.add("lf-fill");
  view.style.height = el.classList.contains("lc-big") ? "clamp(250px, 58vw, 440px)" : "240px";

  let renderer: THREE.WebGLRenderer;
  try { renderer = new THREE.WebGLRenderer({ antialias: true }); } catch {
    view.textContent = "This browser can't draw 3D here.";
    el.dataset.figure = "no-webgl";
    return f.dispose;
  }
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.setClearColor(LOOK.sky);
  renderer.domElement.setAttribute("role", "img");
  renderer.domElement.setAttribute("aria-label", "A piece of a circuit board cut through a via and a through-hole pad, its layers pulled apart: silkscreen, solder mask, copper, the FR-4 core, copper, mask.");
  renderer.domElement.style.cssText = "position:absolute;inset:0;width:100%;height:100%";
  view.append(renderer.domElement);
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xdfe6ee, 0x1a1410, 1.5));
  const sun = new THREE.DirectionalLight(0xffffff, 1.6);
  sun.position.set(12, 20, 16); scene.add(sun);
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 200);
  const pivot = new THREE.Group();
  scene.add(pivot);

  // presets (a step can start it apart, or with four layers): data-explode (0 to 1), data-layers="2|4"
  let model: BoardStackModel | null = null, explode = dataNumber(el, "explode", 0, 1) ?? (still ? 0.7 : 0.5), layers: 2 | 4 = dataPick(el, "layers", ["2", "4"] as const) === "4" ? 4 : 2, raf = 0;
  const t0 = performance.now();
  const build = () => {
    if (model) { pivot.remove(model.group); freeAll(model.group); }
    model = boardStack({ seed: 3, layers, explode });
    pivot.add(model.group);
    legend.replaceChildren(...model.layers.map((l, i) => {
      const li = document.createElement("li");
      li.textContent = `${i + 1}. ${l.name}: ${thick(l.real)}`;
      return li;
    }));
    const total = document.createElement("li");
    total.style.color = LOOK.goldLit;
    total.textContent = `board ${model.thickness} mm; thin layers drawn ${model.exaggeration}× thicker`;
    legend.append(total);
  };
  slider(f, { label: "Pull apart", min: 0, max: 1, step: 0.01, value: explode, show: (v) => `${Math.round(v * 100)} %`, onInput: (v) => { explode = v; model?.setExplode(v); render(); } });
  slider(f, { label: "Copper layers", min: 2, max: 4, step: 2, value: layers, show: (v) => `${v}`, onInput: (v) => { layers = v === 4 ? 4 : 2; build(); render(); } });
  build();

  const size = () => {
    const r = view.getBoundingClientRect(), w = Math.max(1, r.width), h = Math.max(1, r.height);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // keep the 20 mm piece in view at any width: back off on a narrow screen
    const d = 30 / Math.min(1, camera.aspect / 1.7);
    camera.position.set(d * 0.55, d * 0.45, d * 0.75); camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix();
  };
  const render = () => renderer.render(scene, camera);
  const tick = (now: number) => { pivot.rotation.y = Math.sin((now - t0) / 4000) * 0.6; render(); raf = requestAnimationFrame(tick); };
  const ro = new ResizeObserver(() => { size(); render(); });
  ro.observe(view);
  size();
  el.dataset.figure = "on";
  if (still) { pivot.rotation.y = 0.35; render(); } else raf = requestAnimationFrame(tick);
  f.onDispose(() => { cancelAnimationFrame(raf); ro.disconnect(); if (model) freeAll(model.group); renderer.dispose(); });
  return f.dispose;
};

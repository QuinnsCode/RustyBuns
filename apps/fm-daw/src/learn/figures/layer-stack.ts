// A board's layer stack in 3D for the board lessons (#7360): packages/models' boardStack (a 20 × 12 mm piece of a
// 1.6 mm board, cut through a via and a through-hole pad), turning slowly, with a slider that pulls the layers apart
// and one that picks 2 or 4 copper layers. The legend lists each layer top to bottom with its real thickness (the thin
// ones are drawn 6 times thicker so they show). three.js, loaded only when this figure is on screen.
import * as THREE from "three";
import { boardStack, type BoardStackModel } from "@rustybuns/models/cutaways";
import { LOOK } from "./board-ui.ts";
import type { MountFigure } from "./index.ts";

const thick = (mm: number) => (mm < 0.1 ? `${Math.round(mm * 1000)} µm` : `${mm} mm`);

export const mount: MountFigure = (el, { still }) => {
  const wrap = document.createElement("div");
  wrap.className = "lf";
  wrap.style.cssText = "display:grid;grid-template-columns:minmax(0,1fr)";
  const view = document.createElement("div");
  view.style.cssText = `position:relative;height:${el.classList.contains("lc-big") ? "clamp(250px, 58vw, 440px)" : "240px"}`;
  const bar = document.createElement("div");
  bar.style.cssText = `display:grid;gap:4px 14px;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));padding:8px 12px;background:rgba(11,14,20,.88);font:600 13px system-ui,sans-serif;color:${LOOK.ink}`;
  const legend = document.createElement("ol");
  legend.style.cssText = `grid-column:1/-1;margin:0;padding:0;list-style:none;display:flex;flex-wrap:wrap;gap:2px 14px;font-weight:500;font-size:12px;color:${LOOK.dim}`;
  wrap.append(view, bar);
  el.append(wrap);

  let renderer: THREE.WebGLRenderer;
  try { renderer = new THREE.WebGLRenderer({ antialias: true }); } catch {
    view.textContent = "This browser can't draw 3D here.";
    el.dataset.figure = "no-webgl";
    return () => { wrap.remove(); el.dataset.figure = "off"; };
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

  let model: BoardStackModel | null = null, explode = still ? 0.7 : 0.5, layers: 2 | 4 = 2, raf = 0;
  const t0 = performance.now();
  const build = () => {
    if (model) { pivot.remove(model.group); free(model.group); }
    model = boardStack({ seed: 3, layers, explode });
    pivot.add(model.group);
    legend.replaceChildren(...model.layers.map((l, i) => {
      const li = document.createElement("li");
      li.textContent = `${i + 1}. ${l.name}: ${thick(l.real)}`;
      return li;
    }));
    const total = document.createElement("li");
    total.style.color = LOOK.clayLit;
    total.textContent = `board ${model.thickness} mm; thin layers drawn ${model.exaggeration}× thicker`;
    legend.append(total);
  };
  const slider = (label: string, min: number, max: number, step: number, value: number, show: (v: number) => string, on: (v: number) => void) => {
    const lab = document.createElement("label"), name = document.createElement("span"), out = document.createElement("output"), input = document.createElement("input");
    lab.style.cssText = "display:grid;grid-template-columns:auto 1fr;align-items:center;gap:0 8px";
    name.textContent = label; out.style.cssText = `justify-self:end;color:${LOOK.clayLit}`; out.textContent = show(value);
    Object.assign(input, { type: "range", min: String(min), max: String(max), step: String(step), value: String(value) });
    input.setAttribute("aria-label", label);
    input.style.cssText = `grid-column:1/-1;width:100%;min-width:0;height:28px;accent-color:${LOOK.clay}`;
    input.addEventListener("input", () => { const v = Number(input.value); out.textContent = show(v); on(v); render(); });
    lab.append(name, out, input);
    bar.append(lab);
  };
  slider("Pull apart", 0, 1, 0.01, explode, (v) => `${Math.round(v * 100)} %`, (v) => { explode = v; model?.setExplode(v); });
  slider("Copper layers", 2, 4, 2, layers, (v) => `${v}`, (v) => { layers = v === 4 ? 4 : 2; build(); });
  bar.append(legend);
  build();

  const size = () => {
    const r = view.getBoundingClientRect(), w = Math.max(1, r.width), h = Math.max(1, r.height);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // keep the 20 mm piece in view at any width: back off on a narrow screen
    const d = 30 / Math.min(1, camera.aspect * 0.9);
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
  return () => {
    cancelAnimationFrame(raf); ro.disconnect();
    if (model) free(model.group);
    renderer.dispose(); wrap.remove();
    el.dataset.figure = "off";
  };
};

function free(o: THREE.Object3D) {
  o.traverse((x) => {
    if (!(x instanceof THREE.Mesh)) return;
    x.geometry.dispose();
    for (const m of Array.isArray(x.material) ? x.material : [x.material]) if (m instanceof THREE.Material) m.dispose();
  });
}

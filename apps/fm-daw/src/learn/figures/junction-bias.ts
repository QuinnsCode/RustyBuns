// Figure `junction-bias` (#7381): the 3D N/P junction from packages/models (`pnJunction`, docs/atoms.md) under a bias
// you set, −5 V (reverse) to +0.65 V (forward). The model's `update(bias)` resizes the depletion region
// (W = W0·√((Vbi − V)/Vbi), an abrupt junction) and shows which dopants are bare ions and which still have their free
// carrier; the readout gives the width and its two sides. Labels ride on the N side, the P side, the depletion region
// and both contacts; a ruler under the block is in µm. The view orbits slowly; with `still` it draws one frame.
// three.js is loaded here only, so the lesson page pulls it in only when this figure mounts.
//
// Preset: data-bias="-2" on the element, or mount(el, { still, bias: -2 }): volts, −5 to 0.65 (default 0).
import * as THREE from "three";
import { pnJunction } from "@rustybuns/models/atoms";
import { dataNumber, figureFrame, legendItem, palette, setReadout, slider } from "./figure-ui.ts";

const B_LO = -5, B_HI = 0.65;

export interface JunctionPreset { bias?: number }

export function mount(el: HTMLElement, opts: { still: boolean } & JunctionPreset): () => void {
  let bias = opts.bias ?? dataNumber(el, "bias", B_LO, B_HI) ?? 0;
  const pal = palette();
  const f = figureFrame(el, "An N/P junction under bias, in 3D");
  const wrap = document.createElement("div");
  wrap.style.cssText = "position:relative;width:100%;border-radius:10px;overflow:hidden;background:var(--qs-bg,#111315)";
  f.pic.append(wrap);

  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: opts.still });
  } catch {
    const p = document.createElement("p");
    p.className = "lf-note";
    p.textContent = "This browser can't draw 3D here. The depletion region is the slab in the middle of the junction: it grows under reverse bias and shrinks under forward bias.";
    wrap.append(p);
    return f.dispose;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setClearColor(0x000000, 0);
  renderer.domElement.style.display = "block";
  renderer.domElement.setAttribute("role", "img");
  wrap.append(renderer.domElement);

  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(32, 2, 0.1, 200);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x223038, 1.6));
  const sun = new THREE.DirectionalLight(0xffffff, 2.2);
  sun.position.set(4, 8, 10);
  scene.add(sun);
  const j = pnJunction({ seed: 3, bias });
  scene.add(j.group);

  // a ruler under the block, in µm
  const ruler = new THREE.Group(), lineMat = new THREE.LineBasicMaterial({ color: new THREE.Color(pal.soft) }), y0 = -2.6, ticks = [-6, -3, 0, 3, 6];
  const pts: THREE.Vector3[] = [new THREE.Vector3(-6, y0, 0), new THREE.Vector3(6, y0, 0)];
  for (const t of ticks) pts.push(new THREE.Vector3(t, y0, 0), new THREE.Vector3(t, y0 - 0.25, 0));
  ruler.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), lineMat));
  scene.add(ruler);

  // labels: HTML over the canvas, placed by projecting a point in the model
  const labels: { el: HTMLElement; at: () => THREE.Vector3 }[] = [];
  const label = (text: string, color: string, at: () => THREE.Vector3, small = false) => {
    const d = document.createElement("div");
    d.textContent = text;
    d.style.cssText = `position:absolute;left:0;top:0;transform:translate(-50%,-50%);pointer-events:none;white-space:nowrap;font:${small ? "400 11px" : "700 13px"} var(--q-thin,system-ui,sans-serif);color:${color};text-shadow:0 1px 3px #000c`;
    wrap.append(d);
    labels.push({ el: d, at });
  };
  label("N side", pal.electron, () => new THREE.Vector3(-4, 2.5, 0));
  label("P side", pal.hole, () => new THREE.Vector3(4, 2.5, 0));
  label("depletion region", pal.text, () => new THREE.Vector3((j.state.xp - j.state.xn) / 2, 3.1, 0));
  label("contact", pal.soft, () => new THREE.Vector3(-6.2, -2.0, 1.6), true);
  label("contact", pal.soft, () => new THREE.Vector3(6.2, -2.0, 1.6), true);
  for (const t of ticks) label(`${t}`, pal.soft, () => new THREE.Vector3(t, y0 - 0.7, 0), true);
  label("position (µm)", pal.soft, () => new THREE.Vector3(0, y0 - 1.3, 0), true);

  legendItem(f, pal.electron, "dot", "free electron");
  legendItem(f, pal.hole, "ring", "hole");
  legendItem(f, pal.hole, "plus", "donor ion (+), fixed");
  legendItem(f, pal.electron, "minus", "acceptor ion (−), fixed");
  legendItem(f, pal.text + "55", "band", "depletion region");

  let w = 0, h = 0, angle = 0;
  const place = () => {
    const v = new THREE.Vector3();
    for (const l of labels) {
      v.copy(l.at()).applyMatrix4(j.group.matrixWorld).project(camera);
      l.el.style.left = `${((v.x + 1) / 2) * w}px`;
      l.el.style.top = `${((1 - v.y) / 2) * h}px`;
    }
  };
  const render = () => {
    j.group.rotation.y = Math.sin(angle) * 0.38;
    ruler.rotation.y = j.group.rotation.y;
    j.group.updateMatrixWorld();
    renderer.render(scene, camera);
    place();
  };
  const resize = () => {
    const nw = Math.max(240, wrap.clientWidth || 600), nh = Math.round(nw < 520 ? nw * 0.66 : nw * 0.5);
    if (nw === w && nh === h) return;
    w = nw;
    h = nh;
    renderer.setSize(w, h);
    camera.aspect = w / h;
    // fit the 13 µm block (and its ruler) across the view, nearer on a wide screen
    const fit = 15.5 / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect);
    camera.position.set(0, 3.2, Math.max(fit, 14) + 2);
    camera.lookAt(0, -0.4, 0);
    camera.updateProjectionMatrix();
    render();
  };
  const ro = new ResizeObserver(resize);
  ro.observe(wrap);

  const read = () => {
    const s = j.update(bias);
    setReadout(f, [["bias", `${bias >= 0 ? "+" : ""}${bias.toFixed(2)} V`], ["depletion width W", `${s.width.toFixed(2)} µm`], ["on the N side", `${s.xn.toFixed(2)} µm`], ["on the P side", `${s.xp.toFixed(2)} µm`]]);
    renderer.domElement.setAttribute("aria-label", `An N/P junction at ${bias.toFixed(2)} volts: the depletion region is ${s.width.toFixed(2)} micrometres wide.`);
  };
  slider(f, { label: "Bias", min: B_LO, max: B_HI, step: 0.05, value: bias, show: (v) => `${v >= 0 ? "+" : ""}${v.toFixed(2)} V`, onInput: (v) => { bias = v; read(); render(); } });
  const note = document.createElement("p");
  note.className = "lf-note";
  note.textContent = "Reverse bias (below 0) pulls carriers away and widens the region; forward bias pushes them in and narrows it.";
  f.controls.append(note);

  let raf = 0, last = performance.now();
  const step = (now: number) => {
    angle += Math.min((now - last) / 1000, 0.1) * 0.25;
    last = now;
    render();
    raf = requestAnimationFrame(step);
  };
  read();
  resize();
  angle = 0.9; // the still, and where the orbit starts: turned enough to see the cut face and the depth
  render();
  if (!opts.still) raf = requestAnimationFrame(step);

  f.onDispose(() => {
    cancelAnimationFrame(raf);
    ro.disconnect();
    scene.traverse((o) => {
      if (o instanceof THREE.Mesh || o instanceof THREE.LineSegments || o instanceof THREE.InstancedMesh) {
        o.geometry.dispose();
        for (const m of Array.isArray(o.material) ? o.material : [o.material]) m.dispose();
      }
    });
    renderer.dispose();
    renderer.forceContextLoss();
  });
  return f.dispose;
}

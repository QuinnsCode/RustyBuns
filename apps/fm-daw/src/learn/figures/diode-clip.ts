// Figure `diode-clip` (#7359): Q Dist's clipper, from the part down to its junction. On top, the clipping diode in
// 3D (packages/models `diode`, cut away): the view zooms from the whole part into its die, where the P and N regions
// meet, and the die glows while current flows through it. Under it, the wave: the op-amp's output (dashed) pushes
// through R4 (1 kΩ) into D1 and D2, two diodes back to back to ground, and the solid line is the voltage across them.
// Below about 0.6 V almost no current flows, so the wave goes through; above it, the current climbs fast and the top
// of the wave is cut. The part picker swaps the pair (silicon, germanium, red LED, Schottky, with the Is and n Q Amp's
// solver uses: figure-maths.ts DIODES) and the cut moves. The wave across the diodes is worked out by Q Amp's own
// circuit solver (packages/gear `Circuit`, the same one the pedal plays through), not by a formula here.
//
// Preset: data-part="ge" data-peak="2" on the element, or mount(el, { still, part: "ge", peak: 2 }):
//   part: si | ge | led | schottky (default si); peak: volts, 0.1 to 4 (default 4).
import * as THREE from "three";
import { Circuit } from "@rustybuns/gear/circuit";
import { diode, type DiodeKind } from "@rustybuns/models/cutaways";
import { DIODE_IDS, DIODES, diodeVoltage, si, type DiodeId } from "./figure-maths.ts";
import { axisNames, choice, dataNumber, dataPick, figureCanvas, figureFrame, font, gridX, gridY, legendItem, palette, plotArea, setReadout, slider, type Canvas } from "./figure-ui.ts";

const P_LO = 0.1, P_HI = 4, R4 = 1000, NOTE_HZ = 220, PERIOD_S = 2.2, CYCLES = 2;
const KIND: Record<DiodeId, DiodeKind> = { si: "silicon", ge: "germanium", led: "led", schottky: "schottky" };
const STEPS = 400, V_MAX = 4.2;

/** The voltage across the pair for every input from −V_MAX to V_MAX, settled by Q Amp's solver: one table a part. */
function transfer(id: DiodeId): Float64Array {
  const d = DIODES[id];
  const c = new Circuit({ parts: [
    { kind: "R", a: "in", b: "clip", ohms: R4 },
    { kind: "D", a: "clip", k: "gnd", is: d.is, n: d.n },
    { kind: "D", a: "gnd", k: "clip", is: d.is, n: d.n },
  ], input: "in", output: "clip" }, 48000);
  const out = new Float64Array(STEPS + 1);
  for (let i = 0; i <= STEPS; i++) out[i] = c.settle(-V_MAX + (2 * V_MAX * i) / STEPS);
  return out;
}
const TABLES = new Map<DiodeId, Float64Array>();
const tableOf = (id: DiodeId) => { let t = TABLES.get(id); if (!t) { t = transfer(id); TABLES.set(id, t); } return t; };
/** The voltage across the diodes with `vin` on the op-amp side, read off the table. */
function across(id: DiodeId, vin: number): number {
  const t = tableOf(id), k = ((Math.min(Math.max(vin, -V_MAX), V_MAX) + V_MAX) / (2 * V_MAX)) * STEPS, i = Math.min(STEPS - 1, Math.floor(k));
  return t[i]! + (t[i + 1]! - t[i]!) * (k - i);
}

export interface ClipPreset { part?: DiodeId; peak?: number }

export function mount(el: HTMLElement, opts: { still: boolean } & ClipPreset): () => void {
  let part: DiodeId = opts.part ?? dataPick(el, "part", DIODE_IDS) ?? "si";
  let peak = opts.peak ?? dataNumber(el, "peak", P_LO, P_HI) ?? 4;
  const pal = palette();
  const f = figureFrame(el, "A clipping diode, from the part into its junction, cutting the top off a wave");

  // ---- the 3D part ----
  const wrap = document.createElement("div");
  wrap.style.cssText = "position:relative;width:100%;border-radius:10px;overflow:hidden;background:var(--qs-bg,#111315);margin-bottom:8px";
  f.pic.append(wrap);
  let three: { render: (zoom: number, glow: number) => void; setPart: (id: DiodeId) => void; resize: () => void; dispose: () => void } | null = null;
  try {
    three = scene3d(wrap, pal, part, opts.still);
  } catch {
    const p = document.createElement("p");
    p.className = "lf-note";
    p.textContent = "This browser can't draw 3D here. Inside the glass is a small chip of silicon: P type on one side, N type on the other.";
    p.style.padding = "10px";
    wrap.append(p);
  }

  // ---- the wave ----
  let phase = 0.35; // cycles into the window, where the moving dot is; the still shows it near the first top
  const vinAt = (cyc: number) => peak * Math.sin(2 * Math.PI * cyc);
  const yScale = () => Math.max(1, Math.ceil(peak + 0.2));
  const draw = (c: Canvas) => {
    const { ctx } = c, p = plotArea(c, { l: 50, r: 12, t: 12, b: 40 }), top = yScale();
    const X = (cyc: number) => p.x0 + (cyc / CYCLES) * (p.x1 - p.x0), Y = (v: number) => (p.y0 + p.y1) / 2 - (v / top) * ((p.y1 - p.y0) / 2);
    ctx.fillStyle = pal.bg;
    ctx.fillRect(0, 0, c.w, c.h);
    const ms = (CYCLES / NOTE_HZ) * 1000;
    for (let t = 0; t <= ms + 1e-9; t += ms / 4) gridX(c, p, pal, X((t / ms) * CYCLES), t.toFixed(1), t === 0);
    for (let v = -top; v <= top; v += top > 2 ? 1 : 0.5) gridY(c, p, pal, Y(v), v.toFixed(1), v === 0);
    axisNames(c, p, pal, "time (ms), two cycles of a 220 Hz note", "volts");
    // where the pair conducts: the gap between the wave in and the wave across them is the drop over R4
    const clip = across(part, peak);
    ctx.fillStyle = pal.soft + "40";
    for (let x = p.x0; x < p.x1; x++) {
      const cyc = ((x - p.x0) / (p.x1 - p.x0)) * CYCLES, vin = vinAt(cyc), vout = across(part, vin);
      if (Math.abs(vin - vout) / R4 > 1e-4) ctx.fillRect(x, Math.min(Y(vin), Y(vout)), 1, Math.abs(Y(vin) - Y(vout)));
    }
    ctx.setLineDash([5, 4]);
    ctx.strokeStyle = pal.soft;
    ctx.lineWidth = 1;
    for (const s of [1, -1]) { ctx.beginPath(); ctx.moveTo(p.x0, Y(s * clip)); ctx.lineTo(p.x1, Y(s * clip)); ctx.stroke(); }
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    for (let x = p.x0; x <= p.x1; x++) { const y = Y(vinAt(((x - p.x0) / (p.x1 - p.x0)) * CYCLES)); if (x === p.x0) ctx.moveTo(x, y); else ctx.lineTo(x, y); }
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.strokeStyle = pal.electron;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    for (let x = p.x0; x <= p.x1; x++) { const y = Y(across(part, vinAt(((x - p.x0) / (p.x1 - p.x0)) * CYCLES))); if (x === p.x0) ctx.moveTo(x, y); else ctx.lineTo(x, y); }
    ctx.stroke();
    font(ctx, 11, 600);
    ctx.textAlign = "right";
    ctx.textBaseline = "bottom";
    ctx.fillStyle = pal.text;
    ctx.fillText(`cut at ±${clip.toFixed(2)} V`, p.x1 - 4, Y(clip) - 3);
    // the moving dot, now
    const vin = vinAt(phase), vout = across(part, vin);
    ctx.fillStyle = pal.text;
    ctx.beginPath();
    ctx.arc(X(phase), Y(vout), 4.5, 0, Math.PI * 2);
    ctx.fill();
  };
  const { c, redraw } = figureCanvas(f, "The wave into the clipper and the wave across its diodes", (w) => Math.round(w < 520 ? w * 0.62 : w * 0.3), draw);

  legendItem(f, pal.soft, "dash", "wave in, from the op-amp");
  legendItem(f, pal.electron, "line", "wave across the diodes");
  legendItem(f, pal.soft + "80", "band", "cut off: the diodes conduct and R4 drops the rest");

  const read = () => {
    const d = DIODES[part], vin = vinAt(phase), vout = across(part, vin), amps = (vin - vout) / R4, clip = across(part, peak);
    setReadout(f, [
      ["part", `${d.name} (${d.part})`],
      ["cut at", `±${clip.toFixed(2)} V`],
      ["current at the top", si((peak - clip) / R4, "A")],
      ["now", `${vout.toFixed(2)} V, ${si(Math.abs(amps), "A")}`],
      ["drop at 1 mA", `${diodeVoltage(1e-3, d).toFixed(2)} V`],
    ]);
    c.canvas.setAttribute("aria-label", `A ${peak.toFixed(1)} volt wave through 1 kilohm into two ${d.name.toLowerCase()} diodes: the top is cut at ${clip.toFixed(2)} volts.`);
  };

  choice(f, "Diodes", DIODE_IDS.map((id) => ({ id, words: DIODES[id].name })), part, (id) => { part = id; three?.setPart(id); read(); redraw(); paint(); });
  slider(f, { label: "Wave in", min: P_LO, max: P_HI, step: 0.05, value: peak, show: (v) => `${v.toFixed(2)} V peak`, onInput: (v) => { peak = v; read(); redraw(); paint(); } });
  let zoom = 0.85, auto = !opts.still, clock = 0;
  const zoomIn = slider(f, { label: "Zoom", min: 0, max: 1, step: 0.01, value: zoom, show: (v) => (v < 0.15 ? "the whole part" : v > 0.75 ? "the junction" : "into the glass"), onInput: (v) => { zoom = v; auto = false; paint(); } });
  const note = document.createElement("p");
  note.className = "lf-note";
  note.textContent = `Shown about ${Math.round(PERIOD_S * NOTE_HZ)} times slower than the note plays. Moving the Zoom slider stops the zoom going on its own.`;
  f.controls.append(note);

  const paint = () => {
    const vin = vinAt(phase), amps = Math.abs(vin - across(part, vin)) / R4;
    three?.render(zoom, Math.min(1, amps / 3e-3));
  };

  const ro = new ResizeObserver(() => { three?.resize(); paint(); });
  ro.observe(wrap);
  f.onDispose(() => ro.disconnect());
  read();
  redraw();
  three?.resize();
  paint();

  let raf = 0, last = performance.now(), since = 0;
  const step = (now: number) => {
    const dt = Math.min((now - last) / 1000, 0.1);
    last = now;
    phase = (phase + dt / PERIOD_S) % CYCLES;
    if (auto) {
      clock += dt;
      const t = clock % 12; // out 0 to 5 s, hold to 9 s, back by 12 s
      zoom = t < 5 ? 0.5 - 0.5 * Math.cos((Math.PI * t) / 5) : t < 9 ? 1 : 0.5 + 0.5 * Math.cos((Math.PI * (t - 9)) / 3);
      zoomIn.value = String(zoom);
    }
    since += dt;
    if (since > 0.2) { since = 0; read(); }
    redraw();
    paint();
    raf = requestAnimationFrame(step);
  };
  if (!opts.still) raf = requestAnimationFrame(step);
  f.onDispose(() => { cancelAnimationFrame(raf); three?.dispose(); });
  return f.dispose;
}

/** The 3D diode, cut away and lying on its side, anode on the right, with a camera that zooms from the part to its die. */
function scene3d(wrap: HTMLElement, pal: ReturnType<typeof palette>, first: DiodeId, still: boolean) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: still });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setClearColor(0x000000, 0);
  renderer.domElement.style.display = "block";
  renderer.domElement.setAttribute("role", "img");
  renderer.domElement.setAttribute("aria-label", "A clipping diode, cut open to show its die");
  wrap.append(renderer.domElement);
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(30, 2, 0.05, 500);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x223038, 1.5));
  const sun = new THREE.DirectionalLight(0xffffff, 2);
  sun.position.set(10, 20, 30);
  scene.add(sun);
  const glow = new THREE.PointLight(new THREE.Color(pal.hole), 0, 8, 1.5);
  scene.add(glow);

  const labels: { el: HTMLElement; at: () => THREE.Vector3; near: boolean; dy: number }[] = [];
  /** `side`: the label's middle on the point, or its right end left of it ("before"), or its left end right of it ("after"). */
  const label = (text: string, color: string, at: () => THREE.Vector3, near: boolean, dy = 0, side: "mid" | "before" | "after" = "mid") => {
    const d = document.createElement("div");
    d.textContent = text;
    const shift = side === "before" ? "calc(-100% - 6px)" : side === "after" ? "6px" : "-50%";
    d.style.cssText = `position:absolute;left:0;top:0;transform:translate(${shift},-50%);pointer-events:none;white-space:nowrap;font:700 12px var(--q-thin,system-ui,sans-serif);color:${color};text-shadow:0 1px 3px #000c`;
    wrap.append(d);
    labels.push({ el: d, at, near, dy });
  };

  let model = diode({ kind: KIND[first], view: "cutaway", seed: 2 });
  const holder = new THREE.Group();
  holder.rotation.z = -Math.PI / 2; // lying down: the anode (+y in the model) to the right
  scene.add(holder);
  const world = (name: string) => () => {
    const o = model.parts[name];
    return o ? o.getWorldPosition(new THREE.Vector3()) : new THREE.Vector3();
  };
  const mountModel = (id: DiodeId) => {
    holder.add(model.group);
    for (const l of labels) l.el.remove();
    labels.length = 0;
    const kind = KIND[id];
    label("anode", pal.soft, () => new THREE.Vector3(22, 3, 0), false);
    label("cathode (band)", pal.soft, () => new THREE.Vector3(-22, 3, 0), false);
    if (kind === "led") label("LED: the die sits in the cup", pal.text, world("die"), false);
    // lying down, the die's N side is on the left and its P side (or the Schottky's metal) on the right
    label("N region", pal.electron, world("die"), true, -0.3, "before");
    if (kind === "schottky") label("metal: no P region", pal.text, world("die"), true, -0.3, "after");
    else label("P region", pal.hole, world("die"), true, -0.3, "after");
    label("the junction", pal.text, world("die"), true, 0.3);
  };
  mountModel(first);

  let w = 0, h = 0;
  const free = (root: THREE.Object3D) => root.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      o.geometry.dispose();
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) m.dispose();
    }
  });
  const render = (zoom: number, conduct: number) => {
    holder.updateMatrixWorld(true);
    const die = world("die")(), e = zoom * zoom * (3 - 2 * zoom); // smoothstep
    const far = Math.max(95, 70 / camera.aspect), near = 5.5;
    const dist = far * (near / far) ** e;
    const target = new THREE.Vector3(0, 0, 0).lerp(die, e);
    camera.position.set(target.x + dist * 0.18, target.y + dist * 0.28, target.z + dist);
    camera.lookAt(target);
    glow.position.copy(die).add(new THREE.Vector3(0, 0, 1.2));
    glow.intensity = conduct * 6;
    renderer.render(scene, camera);
    const v = new THREE.Vector3();
    for (const l of labels) {
      v.copy(l.at()).project(camera);
      const show = l.near ? zoom > 0.7 : zoom < 0.35;
      l.el.style.display = show && v.z < 1 ? "block" : "none";
      l.el.style.left = `${((v.x + 1) / 2) * w}px`;
      l.el.style.top = `${((1 - v.y) / 2) * h + l.dy * h}px`;
    }
  };
  return {
    render,
    setPart: (id: DiodeId) => {
      holder.remove(model.group);
      free(model.group);
      model = diode({ kind: KIND[id], view: "cutaway", seed: 2 });
      mountModel(id);
    },
    resize: () => {
      const nw = Math.max(240, wrap.clientWidth || 600), nh = Math.round(nw < 520 ? nw * 0.6 : nw * 0.36);
      if (nw === w && nh === h) return;
      w = nw;
      h = nh;
      renderer.setSize(w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    },
    dispose: () => {
      free(scene);
      for (const l of labels) l.el.remove();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}

// The trailer's picture (#7534): every layer of the scene list (scenes.ts) as a real model, drawn one frame at a time
// for any time in a cut, so the render script (scripts/zoom-trailer.ts) can step it exactly. The small layers are the
// electron zoom figure's own (learn/figures/electron-zoom.ts: the electron's cloud, the silicon atom, the crystal, the
// diode, the board, the pedal), the junction is packages/models' PN junction, the stage is built here from the gear
// models, and the Studio and the Event are the door's dioramas (menu-scene.ts). A layer grows 9 times while the next
// comes in, the way the figure zooms; the scale readout says the real width.
import * as THREE from "three";
import { pnJunction } from "@rustybuns/models/atoms";
import { gearLook, STOMP_SIZE, stompbox } from "@rustybuns/models/gear";
import { board, CLAY, closeDiode, crystal, electronCloud, fitted, own, pedal, PINE_LIT, siAtom, SKY, VIEW } from "../../learn/figures/electron-zoom.ts";
import { event, put, slab, stack, studio } from "../../menu-scene.ts";
import { CUTS, cutSeconds, frameAt, LAYERS, readout, type Cut, type LayerId } from "./scenes.ts";

/** How much a layer grows while the next one comes in (the figure's own step). */
const GROW = 9;

const std = (color: number, roughness = 0.7, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });

/** `g` scaled so it is `across` scene units wide and centred on the origin. */
function fitWidth(g: THREE.Object3D, across: number): THREE.Group {
  const box = new THREE.Box3().setFromObject(g), size = box.getSize(new THREE.Vector3()), mid = box.getCenter(new THREE.Vector3());
  return fitted(g, across / Math.max(size.x, size.z), mid);
}

/** The pedal where it lives: on a pedalboard at the front of a stage, an amp on its cab behind, a mic, a wedge, the
 *  drums on a riser. The clay pedal in the middle of the board is the origin, so the zoom goes straight into it. */
function stageLayer(): THREE.Group {
  const g = new THREE.Group(), look = gearLook();
  g.add(slab(3.6, 0.06, 2.6, std(0x1b1d22, 0.85), 0, -0.06, -0.6));
  g.add(slab(0.62, 0.035, 0.3, std(0x2a2d33, 0.6), 0, 0, 0));
  [[-0.2, std(0x50565e, 0.5, 0.2)], [0, std(CLAY, 0.5, 0.2)], [0.2, std(0x2a5f55, 0.5, 0.2)]].forEach(([x, paint]) => {
    const l = { ...look, paint: paint as THREE.Material }, p = stompbox(STOMP_SIZE, { look: l });
    p.position.set(x as number, 0.035, 0);
    g.add(p);
  });
  g.add(stack(["cab-4x12", "amp-head"], -0.85, -0.95, 0.3));
  g.add(put("mic-stand", 0.55, -0.45, 0, -0.5), put("wedge-12", 0.75, 0.25, 0, Math.PI + 0.35));
  g.add(slab(1.6, 0.3, 1.2, std(0x22252b, 0.8), 0.9, 0, -1.4), put("drum-kit", 0.9, -1.4, 0.3, -0.25));
  const holder = new THREE.Group();
  g.position.y = -0.055;
  holder.add(g);
  return fitted(holder, VIEW / 3);
}

/** A door diorama (the Studio's room, the Event's stage and crowd), its floor plate under it, fitted to the view. */
function room(build: typeof studio, tone: number): THREE.Group {
  const b = build(new THREE.Color(tone));
  return fitWidth(b.group, VIEW * 0.95);
}

/** Each layer's model, and how it moves: `turn` spins slowly, `sway` rocks either side of its pose. */
const BUILD: Record<LayerId, () => { g: THREE.Group; move: "turn" | "sway" }> = {
  electron: () => ({ g: electronCloud(), move: "turn" }),
  atom: () => ({ g: siAtom(), move: "turn" }),
  lattice: () => ({ g: crystal([{ kind: "P" }, { kind: "B" }]), move: "turn" }),
  junction: () => ({ g: fitted(pnJunction({ seed: 7 }).group, 1.25 / 12), move: "sway" }),
  diode: () => ({ g: closeDiode(), move: "sway" }),
  board: () => ({ g: board(), move: "turn" }),
  pedal: () => ({ g: pedal(), move: "turn" }),
  stage: () => ({ g: stageLayer(), move: "sway" }),
  studio: () => ({ g: room(studio, CLAY), move: "sway" }),
  event: () => ({ g: room(event, PINE_LIT), move: "sway" }),
};

const smooth = (x: number) => { const k = Math.min(1, Math.max(0, x)); return k * k * (3 - 2 * k); };
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text?: string) => {
  const e = document.createElement(tag);
  e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
};

export interface Trailer { cut: Cut; seconds: number; frame: (t: number) => void; dispose: () => void }

/** The trailer for `cut`, drawn into `host` (which it fills). Nothing moves by itself: `frame(t)` draws the moment `t`. */
export function mountTrailer(host: HTMLElement, cut: Cut = CUTS.out): Trailer {
  host.classList.add("qt");
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1);
  renderer.setClearColor(SKY);
  host.append(renderer.domElement);
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xdfe6ee, 0x1a1410, 1.4));
  const sun = new THREE.DirectionalLight(0xffffff, 1.8);
  sun.position.set(1.5, 3, 2);
  scene.add(sun);
  const camera = new THREE.PerspectiveCamera(38, 16 / 9, 0.01, 80);

  // only the layers this cut plays are built
  const used = new Set(cut.layers);
  const layers = LAYERS.map((l, i) => {
    if (!used.has(l.id)) return null;
    const { g, move } = BUILD[l.id](), holder = new THREE.Group(), mats = own(g), rest = g.rotation.y + (typeof g.userData.rock === "number" ? g.userData.rock : 0);
    holder.add(g);
    scene.add(holder);
    return { i, holder, inner: g, mats, move, rest };
  });

  const cap = el("div", "qt-cap"), scale = el("div", "qt-scale"), card = el("div", "qt-card"), end = el("div", "qt-card qt-end");
  const capName = el("b", "", ""), capLine = el("span", ""), capDrawn = el("small", ""), capStep = el("i", "");
  cap.append(capStep, capName, capLine, capDrawn);
  const width = el("b", ""), ruler = el("div", "qt-ruler"), mark = el("span", "qt-mark");
  ruler.append(mark);
  scale.append(width, el("span", "", "view across"), ruler);
  card.append(el("small", "", "Qollab Studio Tour"), el("b", "", cut.card.title), el("span", "", cut.card.line));
  end.append(el("b", "", cut.end.title), el("span", "", cut.end.line));
  host.append(cap, scale, card, end);
  // the ruler runs from the smallest layer's width to the biggest's, in log
  const lo = Math.log10(LAYERS[0]!.across), hi = Math.log10(LAYERS[LAYERS.length - 1]!.across);

  const size = () => {
    const w = Math.max(1, host.clientWidth), h = Math.max(1, host.clientHeight);
    renderer.setSize(w, h);
    camera.aspect = w / h;
    camera.position.set(0, 0.95, 1.9).multiplyScalar(Math.max(1, 1.1 / camera.aspect));
    camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix();
  };
  size();
  let shown = -2;

  const frame = (t: number) => {
    const f = frameAt(cut, t);
    for (const l of layers) {
      if (!l) continue;
      const d = l.i - f.zoom, alpha = smooth((0.85 - Math.abs(d)) / 0.5) * (1 - f.end * 0.65);
      l.holder.visible = alpha > 0.01;
      l.holder.scale.setScalar(Math.max(1e-4, GROW ** d));
      for (const m of l.mats) m.opacity = alpha * (typeof m.userData.full === "number" ? m.userData.full : 1);
      l.inner.rotation.y = l.move === "turn" ? l.rest + t * 0.14 + l.i : l.rest + Math.sin(t * 0.32 + l.i) * 0.3;
    }
    if (f.shown !== shown) {
      shown = f.shown;
      const layer = shown >= 0 ? LAYERS.find((x) => x.id === cut.layers[shown]) : undefined;
      capStep.textContent = layer ? `${shown + 1} of ${cut.layers.length}` : "";
      capName.textContent = layer?.name ?? "";
      capLine.textContent = layer?.line ?? "";
      capDrawn.textContent = layer?.drawn ?? "";
    }
    cap.style.opacity = String(shown >= 0 ? f.caption : 0);
    cap.style.transform = `translateY(${(1 - f.caption) * 10}px)`;
    width.textContent = readout(f.across);
    scale.style.opacity = String(1 - Math.max(f.card, f.end));
    mark.style.left = `${(100 * (Math.log10(f.across) - lo)) / (hi - lo)}%`;
    card.style.opacity = String(f.card);
    end.style.opacity = String(f.end);
    renderer.render(scene, camera);
  };

  const ro = new ResizeObserver(size);
  ro.observe(host);
  frame(0);
  return {
    cut, seconds: cutSeconds(cut), frame,
    dispose() {
      ro.disconnect();
      scene.traverse((o) => { if (o instanceof THREE.Mesh || o instanceof THREE.Points) o.geometry.dispose(); });
      for (const l of layers) for (const m of l?.mats ?? []) m.dispose();
      renderer.dispose();
      host.replaceChildren();
    },
  };
}

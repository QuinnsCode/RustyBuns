// The electron lesson's wonder: one continuous zoom, from a guitar pedal into its board, into a diode, into the
// silicon crystal, into one atom, to one electron's cloud, with the width of the view at each stop. It plays by itself
// and a slider scrubs it. three.js, loaded only when this figure is on screen. Every stop but the last is a packages/models
// model (#7390): the stompbox, the board's layer stack and the diode (cutaways.ts), the silicon crystal and the atom
// (atoms.ts). The last, one electron's 2p cloud, is drawn here: the atom model draws a whole shell, not one orbital.
import * as THREE from "three";
import { atom, ELEMENTS, meanRadius, siliconCrystal, slaterZeff } from "@rustybuns/models/atoms";
import { boardStack, diode } from "@rustybuns/models/cutaways";
import { gearLook, STOMP_SIZE, stompbox } from "@rustybuns/models/gear";
import { ICON, iconSvg } from "../../paths.ts";
import type { MountFigure } from "./index.ts";

const CLAY = 0xb5774a, PINE_LIT = 0x2fb79c, SKY = 0x0b0e14;
/** The stops, in the order the zoom reaches them: what is on screen and how wide the view is there. */
export const STOPS = [
  { name: "A guitar pedal", scale: "10 cm" },
  { name: "Its circuit board", scale: "3 cm" },
  { name: "One diode", scale: "3 mm" },
  { name: "The silicon crystal in the diode", scale: "2 nm" },
  { name: "One silicon atom", scale: "0.2 nm" },
  { name: "One electron's cloud: where it is likely to be found", scale: "0.1 nm" },
] as const;
/** How much a stop grows while the next one comes in. */
const GROW = 9;
/** Seconds each stop takes when it plays by itself. */
const DWELL = 3.2;

let seed = 11;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const std = (color: number, roughness = 0.6, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });

function pedal(): THREE.Group {
  const look = gearLook();
  look.paint = std(CLAY, 0.5, 0.2);
  const g = new THREE.Group(), p = stompbox(STOMP_SIZE, { look }), k = 1 / STOMP_SIZE[2];
  p.scale.setScalar(k);
  p.position.y = -STOMP_SIZE[1] * k * 0.5;
  p.rotation.y = Math.PI / 2;
  g.add(p);
  return g;
}

/** A model drawn in its own unit (mm, Å), scaled to `k` scene units per unit and moved so `centre` (its unit) is the origin. */
function fitted(o: THREE.Object3D, k: number, centre = new THREE.Vector3()): THREE.Group {
  const g = new THREE.Group();
  o.position.sub(centre);
  g.add(o);
  g.scale.setScalar(k);
  return g;
}

/** packages/models' silicon diode lying along x as it sits on a board, its die at the origin; 1 unit = 1 mm. `lead` is
 *  how far each lead reaches past the body, mm (a model's leads are a full 26 mm, for a part held in the hand). */
function lyingDiode(view: "whole" | "cutaway", lead: number): THREE.Group {
  const d = diode({ kind: "silicon", view, seed: 3 }), g = new THREE.Group();
  for (const name of ["lead-anode", "lead-cathode"]) {
    const l = d.parts[name];
    if (!(l instanceof THREE.Mesh)) continue;
    // shorten it from where it leaves the body: scale along the part's axis about the lead's inner end
    l.geometry.computeBoundingBox();
    const b = l.geometry.boundingBox!, up = name === "lead-anode", y0 = up ? b.min.y : b.max.y, reach = up ? b.max.y - y0 : y0 - b.min.y;
    const k = Math.min(1, (lead + 0.4) / reach);
    l.scale.y = k;
    l.position.y = y0 * (1 - k);
  }
  d.group.rotation.z = -Math.PI / 2; // anode to +x, the cathode band to −x
  g.add(d.group);
  return g;
}

/** The pedal's board: packages/models' piece of a two-layer board (20 × 12 mm, traces, mask, a part's outline in
 *  silkscreen), with the diode lying in that outline at the middle of the view. 1.3 scene units across, as the zoom has it. */
function board(): THREE.Group {
  const b = boardStack({ seed: 4 }), k = 1.3 / 20;
  b.group.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(b.group);
  // the outline sits round the through-hole pad, 1 mm back from it: put its middle under the diode
  const pad = b.parts["through-hole"]!.position, R = 0.9;
  b.group.position.set(-pad.x, -box.max.y - R, 1);
  const g = fitted(b.group, k);
  g.add(lyingDiode("whole", 2));
  return g;
}

/** The same diode up close and cut open: the glass, the two metal slugs, and the die between them (its N and P halves). */
function closeDiode(): THREE.Group {
  return fitted(lyingDiode("cutaway", 30), 1.1 / 3.8);
}

/** packages/models' silicon: two cells of the diamond lattice each way, every atom bonded to its four neighbours,
 *  each bond's shared pair of electrons on it. 1 Å is 0.42 / 5.431 scene units. */
function crystal(): THREE.Group {
  const c = siliconCrystal({ seed: 5, cells: 2 });
  return fitted(c.group, 0.42 / c.a);
}

/** Points scattered as a density: `keep(x, y, z)` says how likely a point is there (0..1). */
function cloud(count: number, reach: number, keep: (x: number, y: number, z: number) => number, color: number, size: number): THREE.Points {
  const pos: number[] = [];
  for (let tries = 0; pos.length < count * 3 && tries < count * 200; tries++) {
    const x = (rnd() * 2 - 1) * reach, y = (rnd() * 2 - 1) * reach, z = (rnd() * 2 - 1) * reach;
    if (rnd() < keep(x, y, z)) pos.push(x, y, z);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  return new THREE.Points(geo, new THREE.PointsMaterial({ color, size, sizeAttenuation: true, transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending }));
}

/** packages/models' silicon atom: its nucleus (14 protons, 14 neutrons) and its 14 electrons as probability clouds, one
 *  per shell, the outer four (the ones that bond) in the accent. Scaled so the outer shell's mean radius is 0.36 units. */
function siAtom(): THREE.Group {
  const k = 0.36 / meanRadius(3, 1, slaterZeff(ELEMENTS.Si, 3, 1));
  // a cloud point's size is in scene units whatever the group's scale: three.js doesn't scale a point with its object
  const a = atom({ element: "Si", seed: 6, pointsPerElectron: 700, nucleusRadius: 0.03 / k, pointSize: 0.01 });
  return fitted(a.group, k);
}

/** One electron's cloud (a 2p state, its lobes across the view): two lobes, dense where it is likely to be found, never a path. */
function electronCloud(): THREE.Group {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.SphereGeometry(0.012, 12, 8), std(CLAY, 0.4)));
  g.add(cloud(7000, 0.8, (x, y, z) => { const r = Math.hypot(x, y, z) / 0.11, c = r ? x / (r * 0.11) : 0; return r * r * Math.exp(-r) * c * c * 1.85; }, PINE_LIT, 0.014));
  return g;
}

/** Every material of `g` its own, see-through, so a stop can fade without touching another's. */
function own(g: THREE.Object3D): THREE.Material[] {
  const mats: THREE.Material[] = [];
  g.traverse((o) => {
    if (!(o instanceof THREE.Mesh || o instanceof THREE.Points)) return;
    const list = (Array.isArray(o.material) ? o.material : [o.material]).map((m: THREE.Material) => {
      const c = m.clone();
      m.dispose(); // the model's own, never drawn: the clone takes its place
      c.transparent = true; c.userData.full = m.opacity;
      mats.push(c);
      return c;
    });
    o.material = Array.isArray(o.material) ? list : list[0]!;
  });
  return mats;
}

const ease = (f: number) => { const k = Math.min(1, Math.max(0, (f - 0.4) / 0.6)); return k * k * (3 - 2 * k); };

export const mount: MountFigure = (el, { still }) => {
  el.classList.add("lf-zoom");
  const view = document.createElement("div");
  view.className = "lf-zoom-view";
  const label = document.createElement("div");
  label.className = "lf-zoom-label";
  label.setAttribute("aria-live", "polite");
  const bar = document.createElement("div");
  bar.className = "lf-zoom-bar";
  const play = document.createElement("button");
  play.type = "button"; play.className = "lf-zoom-play";
  const scrub = document.createElement("input");
  scrub.type = "range"; scrub.min = "0"; scrub.max = String(STOPS.length - 1); scrub.step = "0.01"; scrub.value = "0";
  scrub.setAttribute("aria-label", "Zoom from the pedal to the electron");
  bar.append(play, scrub);
  el.append(view, label, bar);

  let renderer: THREE.WebGLRenderer;
  try { renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false }); } catch {
    view.textContent = STOPS.map((s) => `${s.name} (${s.scale})`).join(" → ");
    el.dataset.figure = "no-webgl";
    return () => { el.replaceChildren(); el.classList.remove("lf-zoom"); };
  }
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.setClearColor(SKY);
  view.append(renderer.domElement);
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xdfe6ee, 0x1a1410, 1.4));
  const sun = new THREE.DirectionalLight(0xffffff, 1.8);
  sun.position.set(1.5, 3, 2); scene.add(sun);
  const camera = new THREE.PerspectiveCamera(38, 1, 0.01, 50);
  camera.position.set(0, 0.95, 1.9); camera.lookAt(0, 0, 0);
  const stops = [pedal(), board(), closeDiode(), crystal(), siAtom(), electronCloud()].map((g) => {
    const mats = own(g), holder = new THREE.Group();
    holder.add(g); scene.add(holder);
    return { holder, inner: g, mats };
  });

  let at = 0, playing = !still, raf = 0, last = performance.now(), shown = -1;
  const place = (t: number) => {
    const i = Math.min(STOPS.length - 1, Math.floor(t)), f = t - i, k = ease(f);
    stops.forEach((s, j) => {
      let scale = 0, alpha = 0;
      if (j === i) { scale = GROW ** k; alpha = 1 - Math.min(1, k / 0.5); }
      else if (j === i + 1) { scale = GROW ** (k - 1); alpha = Math.min(1, Math.max(0, (k - 0.2) / 0.5)); }
      s.holder.visible = alpha > 0.01;
      s.holder.scale.setScalar(Math.max(scale, 1e-4));
      for (const m of s.mats) m.opacity = alpha * (typeof m.userData.full === "number" ? m.userData.full : 1);
    });
    const now = k > 0.5 && i + 1 < STOPS.length ? i + 1 : i;
    if (now !== shown) {
      shown = now;
      label.innerHTML = "";
      const b = document.createElement("b"), s = document.createElement("span");
      b.textContent = STOPS[now]!.name; s.textContent = `View ${STOPS[now]!.scale} across`;
      label.append(b, s);
      el.dataset.stop = String(now);
    }
  };
  const render = () => renderer.render(scene, camera);
  const setPlay = (on: boolean) => {
    playing = on;
    play.innerHTML = iconSvg(on ? ICON.pause : ICON.play, 18);
    play.setAttribute("aria-label", on ? "Pause the zoom" : "Play the zoom");
    if (on && !raf) { last = performance.now(); raf = requestAnimationFrame(tick); }
  };
  function tick(now: number) {
    raf = 0;
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    if (playing) {
      at += dt / DWELL;
      if (at > STOPS.length - 1 + 0.6) at = 0; // hold on the cloud a moment, then start again
      scrub.value = String(Math.min(at, STOPS.length - 1));
    }
    for (const s of stops) s.inner.rotation.y += dt * 0.25;
    place(Math.min(at, STOPS.length - 1));
    render();
    if (playing) raf = requestAnimationFrame(tick);
  }
  scrub.addEventListener("input", () => {
    at = Number(scrub.value);
    if (playing) setPlay(false);
    place(at); render();
  });
  play.addEventListener("click", () => {
    if (!playing && at >= STOPS.length - 1) at = 0;
    setPlay(!playing);
  });
  const ro = new ResizeObserver(() => {
    const r = view.getBoundingClientRect(), w = Math.max(1, r.width), h = Math.max(1, r.height);
    renderer.setSize(w, h, false);
    renderer.domElement.style.cssText = "display:block;width:100%;height:100%;position:absolute;inset:0";
    camera.aspect = w / h;
    // keep the whole stop in view on a tall, narrow screen
    camera.position.set(0, 0.95, 1.9).multiplyScalar(Math.max(1, 1.1 / camera.aspect));
    camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix();
    place(at); render();
  });
  ro.observe(view);
  el.dataset.figure = "on";
  setPlay(playing);
  place(0); render();

  return () => {
    cancelAnimationFrame(raf); raf = 0; playing = false;
    ro.disconnect();
    scene.traverse((o) => {
      if (o instanceof THREE.Mesh || o instanceof THREE.Points) o.geometry.dispose();
      if (o instanceof THREE.InstancedMesh) o.dispose(); // its instance matrices
    });
    for (const s of stops) for (const m of s.mats) m.dispose();
    renderer.dispose();
    el.replaceChildren();
    el.classList.remove("lf-zoom");
    delete el.dataset.stop;
    el.dataset.figure = "off";
  };
};

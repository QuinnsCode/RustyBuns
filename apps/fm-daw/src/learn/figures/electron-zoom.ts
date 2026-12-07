// The electron lesson's wonder: one continuous zoom, from a guitar pedal into its board, into a diode, into the
// silicon crystal, into one atom, to one electron's cloud, with the width of the view at each stop. It plays by itself
// and a slider scrubs it. three.js, loaded only when this figure is on screen. Every stop but the last is a packages/models
// model (#7390): the stompbox, the board's layer stack and the diode (cutaways.ts), the silicon crystal and the atom
// (atoms.ts). Drawn here: the resistor and chip on the board (packages/models has none yet), and the last stop, one
// electron's 2p cloud: the atom model draws whole shells, not one orbital (#7428).
import * as THREE from "three";
import { atom, ELEMENTS, meanRadius, siliconCrystal, slaterZeff } from "@rustybuns/models/atoms";
import { boardStack, diode, transistor } from "@rustybuns/models/cutaways";
import { gearLook, STOMP_SIZE, stompbox } from "@rustybuns/models/gear";
import { ICON, iconSvg } from "../../paths.ts";
import { ELECTRON } from "./figure-ui.ts";
import type { MountFigure } from "./index.ts";

const CLAY = 0xb5774a, PINE_LIT = 0x2fb79c, SKY = 0x0b0e14;
/** The stops, in the order the zoom reaches them: what is on screen, how wide the view is there, and (`drawn`) what
 *  is not drawn to that scale, so the label never claims more than the picture shows. */
export const STOPS: readonly { name: string; scale: string; drawn?: string }[] = [
  { name: "A guitar pedal", scale: "10 cm" },
  { name: "Its circuit board", scale: "3 cm", drawn: "Copper and mask drawn 6 times thicker" },
  { name: "One diode", scale: "3 mm", drawn: "Die drawn 3 times its size" },
  { name: "The silicon crystal in the diode", scale: "2 nm" },
  { name: "One silicon atom", scale: "0.2 nm", drawn: "Shown smaller to fit; nucleus far bigger than life" },
  { name: "One electron's cloud: where it is likely to be found", scale: "0.1 nm", drawn: "Nucleus far bigger than life" },
];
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

/** Scene units per mm, per Å: each stop fitted to its label, a view about 1.55 units across (the crystal's, #7427). */
const VIEW = 1.55;
const SOLDER = 0xc9ced4;

/** A model part's legs, cut to end `to` mm below its origin (a model's legs are long, for a part held in the hand). */
function shortLegs(parts: Record<string, THREE.Object3D>, names: string[], to: number) {
  for (const name of names) {
    const l = parts[name];
    if (!(l instanceof THREE.Mesh)) continue;
    l.geometry.computeBoundingBox();
    l.scale.y = to / -l.geometry.boundingBox!.min.y;
  }
}

/** The pedal's board, 3 cm across: packages/models' piece of a two-layer board (20 × 12 mm: traces, mask, a part's
 *  outline in silkscreen) with real parts soldered on: the diode the zoom goes into, a transistor in the outline, a
 *  resistor and a small chip. Every lead ends in a copper pad and a fillet of solder. The diode's die is the origin. */
function board(): THREE.Group {
  const b = boardStack({ seed: 4 }), parts = new THREE.Group();
  b.group.updateMatrixWorld(true);
  const T = new THREE.Box3().setFromObject(b.group).max.y, R = 0.9, D = new THREE.Vector3(-1.2, T + R, 1.2);
  const copper = new THREE.MeshStandardMaterial({ color: 0xc27a45, roughness: 0.3, metalness: 0.45 });
  const solder = std(SOLDER, 0.25, 0.6), padGeo = new THREE.CylinderGeometry(0.55, 0.55, 0.06, 16);
  /** A pad on the board under (x, z), and solder rising `h` mm from it to the lead. */
  const joint = (x: number, z: number, h: number) => {
    const p = new THREE.Mesh(padGeo, copper);
    p.position.set(x, T + 0.03, z);
    const s = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.5, h, 12), solder);
    s.position.set(x, T + h / 2, z);
    parts.add(p, s);
  };
  // the diode, lying in the middle; its leads reach 1.2 mm past the body, onto their pads
  const d = lyingDiode("whole", 1.2);
  d.position.copy(D);
  parts.add(d);
  for (const s of [-1, 1]) joint(D.x + s * 3.1, D.z, R);
  // the transistor, standing in the silkscreen outline (round the through-hole pad, 1 mm back), 1.5 mm off the board
  const t = transistor({ die: "bjt", view: "whole", seed: 2 }), pad = b.parts["through-hole"]!.position;
  shortLegs(t.parts, t.leads.map((n) => `lead-${n}`), 1.5);
  t.group.position.set(pad.x, T + 1.5, -1.5);
  parts.add(t.group);
  t.group.updateMatrixWorld(true);
  for (const n of t.leads) {
    const foot = new THREE.Box3().setFromObject(t.parts[`lead-${n}`]!);
    joint((foot.min.x + foot.max.x) / 2, (foot.min.z + foot.max.z) / 2, 0.5);
  }
  // a resistor lying at the back, behind the diode from the camera: a sand body with its colour bands (10 kΩ: brown, black, orange, gold)
  const res = new THREE.Group(), rx = -4.6, rz = -3.9, rr = 0.8;
  const along = (m: THREE.Mesh) => { m.rotation.z = Math.PI / 2; return m; };
  res.add(along(new THREE.Mesh(new THREE.CylinderGeometry(rr, rr, 5.4, 20), std(0xd9c7a3, 0.6))));
  [0x6b3d1f, 0x15171b, 0xd9772b, 0xc9a646].forEach((c, i) => {
    const band = along(new THREE.Mesh(new THREE.CylinderGeometry(rr * 1.03, rr * 1.03, 0.45, 20), std(c, 0.5)));
    band.position.x = -1.8 + i * (i === 3 ? 1.25 : 0.9);
    res.add(band);
  });
  const leadGeo = new THREE.CylinderGeometry(0.25, 0.25, 1.4, 8), leadMat = std(0xa9adb3, 0.35, 0.45);
  for (const s of [-1, 1]) { const l = along(new THREE.Mesh(leadGeo, leadMat)); l.position.x = s * 3.3; res.add(l); joint(rx + s * 3.8, rz, rr); }
  res.position.set(rx, T + rr, rz);
  parts.add(res);
  // a small chip at the front left (an 8-pin SO package), lower than the diode so it hides none of it: its legs on their pads
  const chip = new THREE.Mesh(new THREE.BoxGeometry(4.9, 1.5, 3.9), std(0x15171b, 0.5));
  chip.position.set(-7.4, T + 1, 2.9);
  parts.add(chip);
  const legGeo = new THREE.BoxGeometry(0.42, 0.25, 1.1), padRect = new THREE.BoxGeometry(0.6, 0.06, 1.3);
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) {
    const x = -7.4 - 1.905 + i * 1.27, z = 2.9 + s * 2.4;
    const leg = new THREE.Mesh(legGeo, leadMat), p = new THREE.Mesh(padRect, copper);
    leg.position.set(x, T + 0.15, z);
    p.position.set(x, T + 0.03, z);
    parts.add(leg, p);
  }
  const g = new THREE.Group();
  g.add(b.group, parts);
  g.position.copy(D).multiplyScalar(-1); // the diode's die at the origin, the board about the middle of the view
  return fitted(g, VIEW / 30);
}

/** The same diode up close, 3 mm across, cut open toward the camera in a three-quarter pose: the glass, the two metal
 *  slugs and the die between them, its N and P halves meeting at the junction the zoom goes into next. It rocks a
 *  little (`userData.rock`, the yaw it rocks about) instead of turning, so the cut never faces away. */
function closeDiode(): THREE.Group {
  const d = lyingDiode("cutaway", 1.5);
  d.traverse((o) => {
    // the model's glass (0.28) is near invisible on the night sky: thicker here, so the body reads
    if (o instanceof THREE.Mesh && o.name === "body" && o.material instanceof THREE.MeshStandardMaterial) { o.material.opacity = 0.5; o.material.emissive.set(0x24343a); }
  });
  d.rotation.x = -0.5; // the cut, facing +z, tipped up toward the camera above
  const g = fitted(d, VIEW / 4.2); // the 3.8 mm body a little wider than the view, its middle in it
  g.userData.rock = -0.35;
  return g;
}

/** packages/models' silicon: two cells of the diamond lattice each way, every atom bonded to its four neighbours,
 *  each bond's shared pair of electrons on it, in teal: electrons are teal in every figure. 1 Å is 0.42 / 5.431 units. */
function crystal(): THREE.Group {
  const c = siliconCrystal({ seed: 5, cells: 2, colors: { graphite: 0x9aa3b2, paper: new THREE.Color(ELECTRON).getHex() } });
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
    const rock = typeof g.userData.rock === "number" ? g.userData.rock : null;
    if (rock !== null) g.rotation.y = rock;
    return { holder, inner: g, mats, rock };
  });

  let at = 0, clock = 0, playing = !still, raf = 0, last = performance.now(), shown = -1;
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
      const drawn = STOPS[now]!.drawn;
      if (drawn) { const n = document.createElement("small"); n.textContent = drawn; label.append(n); }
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
    clock += dt;
    // each stop turns slowly; one with a pose to keep (the cut-open diode) rocks 15° either side of it instead
    for (const s of stops) s.inner.rotation.y = s.rock === null ? s.inner.rotation.y + dt * 0.25 : s.rock + Math.sin(clock * 0.7) * 0.26;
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

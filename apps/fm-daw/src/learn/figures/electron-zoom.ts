// The electron lesson's wonder: one continuous zoom, from a guitar pedal into its board, into a diode, into the
// silicon crystal, into one atom, to one electron's cloud, with the width of the view at each stop. It plays by itself
// and a slider scrubs it. three.js, loaded only when this figure is on screen. The pedal is packages/models' stompbox;
// the crystal and the atom are simple stand-ins drawn here until packages/models has the real ones (#7390).
import * as THREE from "three";
import { gearLook, STOMP_SIZE, stompbox } from "@rustybuns/models/gear";
import { ICON, iconSvg } from "../../paths.ts";
import type { MountFigure } from "./index.ts";

const CLAY = 0xb5774a, PINE = 0x0b7d68, PINE_LIT = 0x2fb79c, COPPER = 0xc98a4b, SKY = 0x0b0e14;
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

function board(): THREE.Group {
  const g = new THREE.Group();
  const pcb = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.03, 0.9), std(PINE, 0.7));
  pcb.position.y = -0.015; g.add(pcb);
  const copper = std(COPPER, 0.35, 0.8);
  for (let i = 0; i < 9; i++) {
    const t = new THREE.Mesh(new THREE.BoxGeometry(0.2 + rnd() * 0.5, 0.004, 0.012), copper);
    t.position.set((rnd() - 0.5) * 0.9, 0.002, (rnd() - 0.5) * 0.75); g.add(t);
  }
  const res = std(0xd9c7a3, 0.6);
  for (let i = 0; i < 5; i++) {
    const r = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.14, 12), res);
    r.rotation.z = Math.PI / 2; r.position.set(-0.45 + i * 0.22, 0.03, i % 2 ? 0.28 : -0.3); g.add(r);
  }
  const ic = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.04, 0.14), std(0x15171b, 0.5));
  ic.position.set(0.38, 0.02, 0.05); g.add(ic);
  g.add(diode(0.16));
  return g;
}

/** A small glass diode along x, `len` long, its die in the middle. */
function diode(len: number): THREE.Group {
  const g = new THREE.Group(), r = len * 0.2;
  const glass = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 24), new THREE.MeshStandardMaterial({ color: 0xe08a3c, roughness: 0.15, transparent: true, opacity: 0.55 }));
  glass.rotation.z = Math.PI / 2; glass.position.y = r; glass.userData.glass = 0.55; g.add(glass);
  const band = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.02, r * 1.02, len * 0.12, 24), std(0x111315, 0.5));
  band.rotation.z = Math.PI / 2; band.position.set(len * 0.36, r, 0); g.add(band);
  const lead = std(0xb8bcc2, 0.3, 0.9);
  for (const s of [-1, 1]) {
    const l = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.12, r * 0.12, len * 1.2, 8), lead);
    l.rotation.z = Math.PI / 2; l.position.set(s * len * 1.1, r, 0); g.add(l);
  }
  const die = new THREE.Mesh(new THREE.BoxGeometry(r * 0.7, r * 0.7, r * 0.7), std(0x5b6270, 0.3, 0.6));
  die.position.y = r; g.add(die);
  return g;
}

function closeDiode(): THREE.Group {
  const g = diode(1.4);
  g.position.y = -0.28;
  return g;
}

/** Silicon's diamond lattice: two cells each way, every atom bonded to its four nearest neighbours. */
function crystal(): THREE.Group {
  const g = new THREE.Group(), a = 0.42, cells = 2, at: THREE.Vector3[] = [];
  const fcc = [[0, 0, 0], [0.5, 0.5, 0], [0.5, 0, 0.5], [0, 0.5, 0.5]];
  for (let i = 0; i <= cells; i++) for (let j = 0; j <= cells; j++) for (let k = 0; k <= cells; k++)
    for (const [x, y, z] of fcc) for (const b of [0, 0.25]) {
      const p = new THREE.Vector3(i + x! + b, j + y! + b, k + z! + b);
      if (p.x <= cells && p.y <= cells && p.z <= cells) at.push(p.multiplyScalar(a).subScalar((cells * a) / 2));
    }
  const ball = new THREE.SphereGeometry(0.045, 16, 12), ballMat = std(0x9aa3b2, 0.35, 0.4);
  for (const p of at) { const m = new THREE.Mesh(ball, ballMat); m.position.copy(p); g.add(m); }
  const bondLen = a * Math.sqrt(3) / 4, rod = new THREE.CylinderGeometry(0.012, 0.012, 1, 6), rodMat = std(PINE_LIT, 0.5);
  for (let i = 0; i < at.length; i++) for (let j = i + 1; j < at.length; j++) {
    const d = at[i]!.distanceTo(at[j]!);
    if (Math.abs(d - bondLen) > 0.01) continue;
    const m = new THREE.Mesh(rod, rodMat);
    m.position.copy(at[i]!).add(at[j]!).multiplyScalar(0.5);
    m.scale.y = d;
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), at[j]!.clone().sub(at[i]!).normalize());
    g.add(m);
  }
  return g;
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

/** One silicon atom: a small nucleus, its inner electrons close in, its outer ones in a wide, thin cloud. */
function atom(): THREE.Group {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.SphereGeometry(0.03, 16, 12), std(CLAY, 0.4)));
  g.add(cloud(2500, 0.25, (x, y, z) => Math.exp(-Math.hypot(x, y, z) / 0.05), 0xf4f1ea, 0.012));
  g.add(cloud(3500, 0.62, (x, y, z) => { const r = Math.hypot(x, y, z) / 0.2; return r * r * Math.exp(-r * 1.4) * 1.6; }, PINE_LIT, 0.014));
  return g;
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
  const stops = [pedal(), board(), closeDiode(), crystal(), atom(), electronCloud()].map((g) => {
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
    });
    for (const s of stops) for (const m of s.mats) m.dispose();
    renderer.dispose();
    el.replaceChildren();
    el.classList.remove("lf-zoom");
    delete el.dataset.stop;
    el.dataset.figure = "off";
  };
};

// The walk-in store: the same shelves as the flat wall below it, built in three.js, after the owner's photos of real stores (drop ceiling with
// light panels, orange-yellow walls, charcoal carpet), blue-sided units with white shelves, a soffit over each section with its name and old TVs,
// and every app a tape standing face out on a shelf, its insert drawn here from the app's screenshot. You walk along the
// wall on a track: the arrow buttons, ← and →, a drag, or a sideways scroll. Tap a case and the page turns it over (index.html).
// The page hands over what is on the shelves as `window.__stock` and says "store:stock" when a search changes it; this file says
// "store:turn" with an app's name when a case is tapped. Wrangler bundles this to public/store.js.
import * as THREE from "three";

import { arr, field, int, obj, opt, str } from "@rustybuns/util/guard";

const App = obj({ name: str(80), app: opt(str(80)), image: opt(str(500)), play: opt(str(500)), stage: int(1, 4) });
const Section = obj({ id: str(60), sign: arr(str(40, { min: 0 }), 2), note: str(200), apps: arr(App, 200) });
const Stock = arr(Section, 10);
type App = ReturnType<typeof App>;
type Section = ReturnType<typeof Section>;

const box = document.getElementById("walkin");
const canvas = box?.querySelector("canvas");
const probe = document.createElement("canvas");
const ok = !!(box && canvas && (probe.getContext("webgl2") || probe.getContext("webgl")));
if (box && !ok) box.hidden = true;

// Sizes in metres. A unit is one white shelving bay; a case is a DVD case.
// VHS clamshells, drawn about 1.6 times real size so their covers read from where you stand; the bays are sized to match.
const CASE = { w: 0.2, h: 0.31, d: 0.05 };
const UNIT = { w: 1.2, per: 4 };
// A unit: shelves from the floor up, the sides 0.48 deep at the floor and 0.2 at the top, and the order tapes fill the shelves in.
const TALL = 2.1;
const ROWS = [0.1, 0.52, 0.94, 1.36, 1.78];
const FILL = [1.36, 0.94, 1.78, 0.52];
const deep = (y: number) => 0.48 - (0.28 * y) / TALL;

const GAP = 0.6;
const CEIL = 3.2;
const EYE = { y: 1.7, z: 3.3, aim: 1.55 };
const STAGES = ["", "SKETCH", "ALPHA", "BETA", "SOLID"];
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

/** A canvas drawn once and handed to three.js as a texture. */
const paint = (w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, repeat?: [number, number]) => {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const g = c.getContext("2d");
  if (g) draw(g);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); }
  return t;
};
const speckle = (g: CanvasRenderingContext2D, w: number, h: number, n: number, colors: string[], size = 1.5) => {
  let s = 7;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < n; i++) { g.fillStyle = colors[i % colors.length] ?? "#000"; g.fillRect(rnd() * w, rnd() * h, size, size); }
};

// The room's surfaces.
const wallpaper = () => paint(256, 256, (g) => {
  g.fillStyle = "#e9a43a"; g.fillRect(0, 0, 256, 256);
  g.fillStyle = "rgba(110,90,20,.10)";
  for (let x = 0; x < 256; x += 32) { g.fillRect(x, 0, 2, 256); g.fillRect(x + 9, 0, 1, 256); }
  g.fillStyle = "rgba(120,100,30,.12)";
  for (let y = 16; y < 256; y += 32) for (let x = 16; x < 256; x += 32) { g.beginPath(); g.arc(x, y, 2.5, 0, 7); g.fill(); }
  speckle(g, 256, 256, 1400, ["rgba(90,70,10,.08)", "rgba(255,250,220,.10)"]);
}, [6, 3]);
const carpet = () => paint(256, 256, (g) => {
  g.fillStyle = "#3a3e46"; g.fillRect(0, 0, 256, 256);
  speckle(g, 256, 256, 9000, ["rgba(0,0,0,.25)", "rgba(200,205,220,.10)", "rgba(80,90,110,.25)"], 2);
}, [12, 12]);
const tiles = () => paint(256, 128, (g) => {
  g.fillStyle = "#e4dfd1"; g.fillRect(0, 0, 256, 128);
  speckle(g, 256, 128, 2500, ["rgba(0,0,0,.08)"]);
  g.fillStyle = "#aaa496"; g.fillRect(0, 0, 256, 3); g.fillRect(0, 0, 3, 128);
}, [8, 8]);

/** A DVD insert: the screenshot as the poster, a studio line, the title sized to fit, a sticker when it is live, and its stage as a rating box. */
const insert = (a: App, img: HTMLImageElement | null, hue: number) => paint(360, 512, (g) => {
  const bg = g.createRadialGradient(180, 520, 20, 180, 400, 420);
  bg.addColorStop(0, `hsl(${hue} 75% 42%)`);
  bg.addColorStop(1, `hsl(${hue} 55% 11%)`);
  g.fillStyle = bg; g.fillRect(0, 0, 360, 512);
  if (img) {
    const top = 46, h = 270, s = Math.max(360 / img.width, h / img.height);
    const sw = 360 / s, sh = h / s;
    g.drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, 0, top, 360, h);
    const fade = g.createLinearGradient(0, top + h * 0.55, 0, top + h);
    fade.addColorStop(0, `hsla(${hue},55%,11%,0)`);
    fade.addColorStop(1, `hsl(${hue} 50% 14%)`);
    g.fillStyle = fade; g.fillRect(0, top, 360, h);
  } else if (a.app === "eqosys") {
    const sky = g.createLinearGradient(0, 46, 0, 316);
    sky.addColorStop(0, "#2f6fcf"); sky.addColorStop(0.7, "#bfdcf2"); sky.addColorStop(1, "#6f8f86");
    g.fillStyle = sky; g.fillRect(0, 46, 360, 270);
    g.fillStyle = "#fff4c9"; g.beginPath(); g.arc(250, 120, 18, 0, 7); g.fill();
  } else {
    g.fillStyle = `hsl(${hue} 90% 80%)`; g.font = "700 180px Brawler, Georgia, serif"; g.textAlign = "center";
    g.fillText(a.name[0] ?? "?", 180, 250);
  }
  g.fillStyle = `hsl(${hue} 50% 9%)`; g.fillRect(0, 0, 360, 46);
  g.fillStyle = "rgba(255,255,255,.85)"; g.font = "700 15px Brawler, Georgia, serif"; g.textAlign = "center";
  g.fillText("R U S T Y   B U N S   P R E S E N T S", 180, 29);
  // The title: as big as the longest word allows, on up to three lines.
  const words = a.name.toUpperCase().split(/\s+/);
  let size = 64;
  const font = () => `400 ${size}px "Archivo Black", "Arial Black", Impact, sans-serif`;
  g.font = font();
  while (size > 22 && Math.max(...words.map((w) => g.measureText(w).width)) > 320) { size -= 2; g.font = font(); }
  const lines: string[] = [];
  for (const w of words) { const last = lines.at(-1); if (last && g.measureText(`${last} ${w}`).width <= 320) lines[lines.length - 1] = `${last} ${w}`; else lines.push(w); }
  const lh = size * 1.02;
  let y = 452 - (lines.length - 1) * lh;
  for (const line of lines.slice(-3)) {
    g.fillStyle = `hsl(${hue} 80% 28%)`; g.fillText(line, 182, y + 3);
    g.fillStyle = `hsl(${hue} 100% 88%)`; g.fillText(line, 180, y);
    y += lh;
  }
  // The rating box, bottom left, and a barcode-ish strip, bottom right.
  g.textAlign = "left"; g.fillStyle = "#fff"; g.fillRect(14, 474, 88, 26); g.fillStyle = "#111"; g.fillRect(16, 476, 84, 22);
  g.fillStyle = "#fff"; g.font = "700 13px Brawler, Georgia, serif"; g.fillText(STAGES[a.stage] ?? "", 22, 492);
  g.fillStyle = "rgba(255,255,255,.75)"; for (let i = 0; i < 18; i++) g.fillRect(290 + i * 3.4, 478, i % 3 ? 1.2 : 2.2, 20);
  if (a.play) {
    g.fillStyle = "#ffc21a"; g.beginPath(); g.arc(300, 92, 40, 0, 7); g.fill();
    g.fillStyle = "#5a2a00"; g.font = "700 17px Brawler, Georgia, serif"; g.textAlign = "center";
    g.save(); g.translate(300, 92); g.rotate(0.2); g.fillText("PLAY", 0, -2); g.fillText("NOW", 0, 16); g.restore();
  }
});
/** The spine: the title running up it on the box's colour. */
const spine = (a: App, hue: number) => paint(40, 512, (g) => {
  g.fillStyle = `hsl(${hue} 50% 14%)`; g.fillRect(0, 0, 40, 512);
  g.save(); g.translate(28, 490); g.rotate(-Math.PI / 2);
  g.fillStyle = `hsl(${hue} 100% 85%)`; g.font = `400 20px "Archivo Black", "Arial Black", sans-serif`; g.fillText(a.name.toUpperCase().slice(0, 30), 0, 0);
  g.restore();
});
/** A soffit's face: the section's name in stand-off letters on the wallpaper. */
const signFace = (w: number, sign: string[]) => paint(Math.round(w * 400), 260, (g) => {
  const W = Math.round(w * 400);
  g.fillStyle = "#e39d36"; g.fillRect(0, 0, W, 260);
  speckle(g, W, 260, 3000, ["rgba(90,70,10,.08)", "rgba(255,250,220,.12)"]);
  g.fillStyle = "rgba(60,45,5,.25)"; g.fillRect(0, 252, W, 8);
  const [lead = "", loud = ""] = sign;
  g.font = `400 96px "Archivo Black", "Arial Black", Impact, sans-serif`;
  const lw = g.measureText(lead + (loud ? " " : "")).width, bw = g.measureText(loud.toUpperCase()).width;
  let x = W - 60 - lw - bw;
  const word = (t: string, face: string, edge: string) => {
    g.fillStyle = "rgba(60,45,5,.3)"; g.fillText(t, x + 8, 178);
    g.fillStyle = edge; g.fillText(t, x + 3, 173);
    g.fillStyle = face; g.fillText(t, x, 170);
    x += g.measureText(t).width;
  };
  word(lead + (loud ? " " : ""), "#6b5a24", "#4a3d16");
  if (loud) word(loud.toUpperCase(), "#8a3b22", "#5f2716");
});

const hue = (s: string) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 7);
const images = new Map<string, Promise<HTMLImageElement | null>>();
/** The app's screenshot, from the same files the flat wall uses; null when it has none. */
const picture = (a: App) => {
  const key = a.app ?? a.image ?? a.name;
  let p = images.get(key);
  if (!p) {
    const srcs = [a.app && a.app !== "eqosys" ? `shots/${a.app}.jpg` : "", a.image ?? ""].filter(Boolean);
    p = new Promise((done) => {
      const img = new Image();
      // Another site's picture must allow CORS, or drawing it would block the case's texture; one that refuses falls back to the plain cover.
      img.crossOrigin = "anonymous";
      const next = () => { const s = srcs.shift(); if (s) img.src = s; else done(null); };
      img.onload = () => done(img);
      img.onerror = next;
      next();
    });
    images.set(key, p);
  }
  return p;
};

if (ok && box && canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#f0d9a8");
  scene.fog = new THREE.Fog("#ecd3a0", 8, 24);
  const camera = new THREE.PerspectiveCamera(55, 1, 0.05, 60);
  scene.add(new THREE.HemisphereLight("#fff8dc", "#8f7f52", 2.1));
  const sun = new THREE.DirectionalLight("#ffffff", 1.4);
  sun.position.set(0, 6, 5);
  scene.add(sun, sun.target);

  const white = new THREE.MeshStandardMaterial({ color: "#f1efe6", roughness: 0.55 });
  const plastic = new THREE.MeshPhysicalMaterial({ color: "#111", roughness: 0.35, clearcoat: 1 });
  const blue = new THREE.MeshStandardMaterial({ color: "#1f4bd1", roughness: 0.5 });
  const sideGeo = new THREE.ExtrudeGeometry(new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(0.48, 0), new THREE.Vector2(0.2, TALL), new THREE.Vector2(0, TALL)]), { depth: 0.04, bevelEnabled: false });
  const brown = new THREE.MeshStandardMaterial({ color: "#5b4a35", roughness: 0.8 });
  const bezel = new THREE.MeshStandardMaterial({ color: "#2a2a2e", roughness: 0.5 });
  const papered = wallpaper();
  const caseGeo = new THREE.BoxGeometry(CASE.w, CASE.h, CASE.d);

  const shared = new Set<THREE.Material>([white, plastic, blue, brown, bezel]);
  /** Frees what a rebuild throws away: geometry, and the materials and pictures made for it (the shared ones stay). */
  const dispose = (g: THREE.Object3D) => g.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    if (o.geometry !== caseGeo && o.geometry !== sideGeo) o.geometry.dispose();
    for (const m of [o.material].flat()) {
      if (!(m instanceof THREE.Material) || shared.has(m)) continue;
      for (const v of Object.values(m)) if (v instanceof THREE.Texture && v !== papered) v.dispose();
      m.dispose();
    }
  });

  // Everything on the shelves is rebuilt when the stock changes (a search); the room stays.
  const room = new THREE.Group();
  const stockGroup = new THREE.Group();
  scene.add(room, stockGroup);
  type Facing = { mesh: THREE.Mesh; app: App; z: number };
  let faces: Facing[] = [];
  let stops: { x: number; id: string; name: string }[] = [];
  let span = { from: 0, to: 4 };

  const add = (to: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material | THREE.Material[], x: number, y: number, z: number) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    to.add(m);
    return m;
  };

  /** The room around a wall of the given length: back wall, floor, ceiling with its light panels, end walls, the doorway at the start. */
  const buildRoom = (len: number) => {
    dispose(room);
    room.clear();
    const from = -3, to = len + 2, w = to - from, mid = (from + to) / 2;
    const wallTex = papered.clone(); wallTex.repeat.set(w / 1.2, CEIL / 1.2); wallTex.needsUpdate = true;
    add(room, new THREE.PlaneGeometry(w, CEIL), new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.9 }), mid, CEIL / 2, 0);
    const floor = add(room, new THREE.PlaneGeometry(w, 8), new THREE.MeshStandardMaterial({ map: carpet(), roughness: 1 }), mid, 0, 4);
    floor.rotation.x = -Math.PI / 2;
    const ceil = add(room, new THREE.PlaneGeometry(w, 8), new THREE.MeshStandardMaterial({ map: tiles(), roughness: 1 }), mid, CEIL, 4);
    ceil.rotation.x = Math.PI / 2;
    const panel = new THREE.MeshBasicMaterial({ color: "#fffdf2" });
    const panelGeo = new THREE.PlaneGeometry(0.6, 1.2);
    for (let x = from + 1; x < to; x += 2.4) for (const z of [1.2, 4]) { const p = add(room, panelGeo, panel, x, CEIL - 0.005, z); p.rotation.x = Math.PI / 2; }
    for (const [x, r] of [[from, Math.PI / 2], [to, -Math.PI / 2]] as const) {
      const t = papered.clone(); t.repeat.set(8 / 1.2, CEIL / 1.2); t.needsUpdate = true;
      const end = add(room, new THREE.PlaneGeometry(8, CEIL), new THREE.MeshStandardMaterial({ map: t, roughness: 0.9 }), x, CEIL / 2, 4);
      end.rotation.y = r;
    }
    add(room, new THREE.BoxGeometry(w, 0.1, 0.015), brown, mid, 0.05, 0.008);
    // The doorway at the start: an opening onto more of the same rooms, going on.
    const door = paint(256, 400, (g) => {
      for (let i = 0; i < 9; i++) {
        const k = i / 9, x = 128 * k, y = 200 * k * 0.9;
        g.fillStyle = i % 2 ? "#cdbd72" : "#bfae63"; g.fillRect(x, y, 256 - 2 * x, 400 - y - 40 * k);
        g.fillStyle = "#a99a58"; g.fillRect(x, 400 - 40 * k - 6, 256 - 2 * x, 6);
      }
      g.fillStyle = "#fffbe6"; g.fillRect(118, 160, 20, 14);
    });
    add(room, new THREE.PlaneGeometry(1.1, 2.15), new THREE.MeshBasicMaterial({ map: door }), -1.6, 1.075, 0.004);
    add(room, new THREE.BoxGeometry(1.24, 0.07, 0.04), white, -1.6, 2.18, 0.02);
    for (const x of [-2.18, -1.02]) add(room, new THREE.BoxGeometry(0.07, 2.2, 0.04), white, x, 1.1, 0.02);
    const name = signFace(2.4, ["Rusty Buns", "Video"]);
    add(room, new THREE.BoxGeometry(2.4, 0.42, 0.06), [white, white, white, white, new THREE.MeshStandardMaterial({ map: name, roughness: 0.8 }), white], -1.6, 2.7, 0.03);
    span = { from: -1.6, to: Math.max(-1.6, len - 1) };
  };

  /** One section: its shelving bays, cabinets, soffit with sign and TVs, and its cases. Returns where the next section starts. */
  const buildSection = (s: Section, x0: number) => {
    const units = Math.max(2, Math.ceil(s.apps.length / (UNIT.per * 3)));
    const w = units * UNIT.w, cx = x0 + w / 2;
    const g = new THREE.Group();
    stockGroup.add(g);
    // The bays, after the owner's photo of a video-store unit: blue side panels that taper from deep at the floor to shallow at the
    // top, white shelves that step back as they go up (each as deep as the sides where it sits), a white back and a white top board.
    for (let u = 0; u <= units; u++) {
      const side = add(g, sideGeo, blue, x0 + u * UNIT.w + 0.02, 0, 0);
      side.rotation.y = -Math.PI / 2;
    }
    add(g, new THREE.BoxGeometry(w, TALL, 0.02), white, cx, TALL / 2, 0.01);
    for (const y of [...ROWS, TALL - 0.02]) add(g, new THREE.BoxGeometry(w, 0.025, deep(y)), white, cx, y, deep(y) / 2);
    // The soffit: the section's name, and TVs showing its first apps.
    const soffitY = 2.55;
    add(g, new THREE.BoxGeometry(w + 0.2, 0.56, 0.5), [white, white, white, white, new THREE.MeshStandardMaterial({ map: signFace(w + 0.2, s.sign), roughness: 0.85 }), white], cx, soffitY, 0.25);
    const shown = s.apps.slice(0, units);
    shown.forEach((a, i) => {
      const tx = x0 + 0.3 + i * 0.5;
      add(g, new THREE.BoxGeometry(0.42, 0.34, 0.12), bezel, tx, soffitY - 0.02, 0.52);
      const screen = new THREE.MeshBasicMaterial({ color: "#20242c" });
      add(g, new THREE.PlaneGeometry(0.36, 0.27), screen, tx, soffitY - 0.02, 0.581);
      void picture(a).then((img) => { if (img) { const t = new THREE.Texture(img); t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; screen.map = t; screen.color.set("#ffffff"); screen.needsUpdate = true; } });
    });
    // The tapes: one per spot, standing near the shelf's front edge and leaning back a touch. They fill the eye-level shelf first,
    // then the ones round it, each row centred in the bays.
    const slot = UNIT.w / UNIT.per;
    const rows = Math.min(3, Math.ceil(s.apps.length / 4));
    const per = Math.min(units * UNIT.per, Math.ceil(s.apps.length / rows));
    s.apps.forEach((a, i) => {
      const row = Math.floor(i / per), col = i % per;
      const inRow = Math.min(per, s.apps.length - row * per);
      const shelf = (FILL[row % FILL.length] ?? 0.5) + 0.013;
      const x = cx + (col - (inRow - 1) / 2) * slot;
      const h = hue(a.name);
      const art = new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.35 });
      const side = new THREE.MeshStandardMaterial({ map: spine(a, h), roughness: 0.4 });
      void picture(a).then((img) => { art.map = insert(a, img, h); art.needsUpdate = true; });
      const z = deep(shelf) - 0.07;
      const m = add(g, caseGeo, [side, side, plastic, plastic, art, plastic], x, shelf + CASE.h / 2, z);
      m.rotation.x = -0.06;
      faces.push({ mesh: m, app: a, z });
    });
    stops.push({ x: cx, id: s.id, name: [s.sign[0], s.sign[1]].filter(Boolean).join(" ") });
    return x0 + w + GAP;
  };

  const stock = () => {
    dispose(stockGroup);
    stockGroup.clear();
    faces = [];
    stops = [];
    let x = 0;
    for (const s of Stock(field(window, "__stock") ?? [])) if (s.apps.length) x = buildSection(s, x);
    buildRoom(Math.max(x, 2));
    target = Math.min(Math.max(target, span.from), span.to);
    label();
  };

  // The walk: a target point on the track, eased toward; a small look with the pointer.
  let target = 1.0, at = target, look = { x: 0, y: 0 };
  const here = document.getElementById("walk-here");
  const label = () => {
    const near = stops.reduce<(typeof stops)[number] | undefined>((b, s) => (!b || Math.abs(s.x - target) < Math.abs(b.x - target) ? s : b), undefined);
    if (here) here.textContent = target < (stops[0]?.x ?? 0) - 1 ? "The way in" : near?.name ?? "";
  };
  const walk = (dir: number) => {
    const xs = [span.from, ...stops.map((s) => s.x)];
    const next = dir > 0 ? xs.find((x) => x > target + 0.05) : [...xs].reverse().find((x) => x < target - 0.05);
    if (next !== undefined) target = next;
    label();
  };
  document.getElementById("walk-left")?.addEventListener("click", () => walk(-1));
  document.getElementById("walk-right")?.addEventListener("click", () => walk(1));
  addEventListener("store:goto", (e) => {
    const id = e instanceof CustomEvent ? e.detail : undefined;
    const s = stops.find((t) => t.id === id);
    if (s) { target = s.x; label(); }
  });
  canvas.addEventListener("keydown", (e) => {
    if (e.key === "ArrowLeft") { walk(-1); e.preventDefault(); }
    if (e.key === "ArrowRight") { walk(1); e.preventDefault(); }
  });
  canvas.addEventListener("wheel", (e) => {
    if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
    target = Math.min(Math.max(target + e.deltaX * 0.004, span.from), span.to);
    label();
    e.preventDefault();
  }, { passive: false });

  // Drag to walk; a tap (little movement) on a case turns it over.
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const hit = (e: PointerEvent) => {
    const r = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const m = ray.intersectObjects(faces.map((f) => f.mesh))[0]?.object;
    return faces.find((f) => f.mesh === m);
  };
  let drag: { x: number; t: number; moved: number } | null = null;
  let hover: Facing | undefined;
  canvas.addEventListener("pointerdown", (e) => { drag = { x: e.clientX, t: target, moved: 0 }; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener("pointermove", (e) => {
    const r = canvas.getBoundingClientRect();
    look = { x: ((e.clientX - r.left) / r.width - 0.5) * 2, y: ((e.clientY - r.top) / r.height - 0.5) * 2 };
    if (drag) {
      drag.moved = Math.max(drag.moved, Math.abs(e.clientX - drag.x));
      target = Math.min(Math.max(drag.t - ((e.clientX - drag.x) / r.width) * 4.5, span.from), span.to);
      label();
    }
    hover = drag && drag.moved > 6 ? undefined : hit(e);
    canvas.style.cursor = hover ? "pointer" : drag ? "grabbing" : "grab";
  });
  canvas.addEventListener("pointerup", (e) => {
    const tap = drag && drag.moved < 6;
    drag = null;
    const f = tap ? hit(e) : undefined;
    if (f) dispatchEvent(new CustomEvent("store:turn", { detail: f.app.name }));
  });
  canvas.addEventListener("pointerleave", () => { hover = undefined; look = { x: 0, y: 0 }; });

  const fit = () => {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.fov = w < h ? 70 : 55;
    camera.updateProjectionMatrix();
  };
  new ResizeObserver(fit).observe(canvas);

  // Draw only while the store is on screen.
  let visible = false;
  new IntersectionObserver(([e]) => { visible = !!e?.isIntersecting; if (visible) requestAnimationFrame(frame); }).observe(canvas);
  const aim = new THREE.Vector3();
  function frame() {
    if (!visible) return;
    at = reduced ? target : at + (target - at) * 0.08;
    camera.position.set(at + look.x * 0.12, EYE.y - look.y * 0.06, camera.aspect < 1 ? 2.2 : EYE.z);
    aim.set(at + look.x * 0.5, EYE.aim - look.y * 0.3, 0);
    camera.lookAt(aim);
    for (const f of faces) {
      const out = f === hover ? 0.22 : 0;
      f.mesh.position.z += (f.z + out - f.mesh.position.z) * 0.25;
      f.mesh.rotation.x += ((f === hover ? 0.05 : -0.04) - f.mesh.rotation.x) * 0.25;
    }
    renderer.render(scene, camera);
    requestAnimationFrame(frame);
  }

  addEventListener("store:stock", stock);
  void document.fonts.ready.then(() => { stock(); target = stops[0]?.x ?? 1; at = target; label(); fit(); });
}

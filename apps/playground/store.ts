// The walk-in store: the same shelves as the flat wall below it, built in three.js as a video store in the empty yellow rooms (the
// owner's "backrooms" ask, and their photos of real stores): yellow paper walls, a tiled ceiling full of light panels, dark
// blue-grey carpet, a haze. Each section is an aisle between freestanding double-sided units with blue slatwall end caps and a sign
// hanging over its mouth; numbered aisles, stocked with the catalog again, go on past them into the haze, then the store starts again (it loops). Along the back wall: tapered units,
// the store's name and a TV per aisle. Every app is a tape standing face out on a shelf, its insert drawn here from its screenshot.
// You walk the front walkway between aisles (← →), walk in (↑) and turn to the left or right shelf (← →), back out (↓); buttons
// and swipes do the same. The page hands over what is on the shelves as `window.__stock` and says "store:stock" when a search
// changes it; this file says "store:turn" with an app's name when a tape is tapped. Wrangler bundles this to public/store.js.
import * as THREE from "three";

import { arr, field, int, num, obj, opt, str } from "@rustybuns/util/guard";

import { pick } from "./quality.ts";
import shotFiles from "./shots.json";

const App = obj({ name: str(80), app: opt(str(80)), image: opt(str(500)), cover: opt(str(80)), play: opt(str(500)), line: opt(str(400)), font: opt(str(60)), stage: int(1, 4) });
const Section = obj({ id: str(60), sign: arr(str(40, { min: 0 }), 2), note: str(200), apps: arr(App, 200) });
const Stock = arr(Section, 10);
type App = ReturnType<typeof App>;
type Section = ReturnType<typeof Section>;

const box = document.getElementById("walkin");
const canvas = box?.querySelector("canvas");
const probe = document.createElement("canvas");
// The page lands in the store, full screen (`html.full`); `?classic` is the flat page with no 3D (`html.classic`).
// Without WebGL the store can't stand, so the page drops back to classic.
const root = document.documentElement;
const ok = !!(box && canvas && !root.classList.contains("classic") && (probe.getContext("webgl2") || probe.getContext("webgl")));
if (box && !ok) {
  box.hidden = true;
  root.classList.replace("full", "classic");
}

// Sizes in metres. Tapes are VHS clamshells drawn about 1.6 times real size, so their covers read from the aisle.
const CASE = { w: 0.2, h: 0.31, d: 0.05 };
// A wall unit along the back: blue sides 0.48 deep at the floor and 0.2 at the top, white shelves stepping back as they rise.
const UNIT = { w: 1.2 };
const TALL = 2.1;
const ROWS = [0.1, 0.52, 0.94, 1.36, 1.78];
const deep = (y: number) => 0.48 - (0.28 * y) / TALL;
// A freestanding double-sided unit on the floor ("gondola"): its shelves, the order tapes fill them (eye level first), how many to a
// row, where it starts and ends front to back, and the spacing of units (a unit plus an aisle).
const G = { deep: 0.5, tall: 1.6, rows: [0.12, 0.5, 0.88, 1.26], fill: [1.26, 0.88, 0.5], per: 5, back: 1.4, front: 4.2, pitch: 2.1 };
// Empty aisles past the stocked ones, the room's depth and height, and where you stand: the walkway in front, or halfway down an aisle.
const EMPTY = 4;
const DEPTH = 9;
const CEIL = 3.2;
const WALKWAY = 6.6;
const INSIDE = 2.9;
const STAGES = ["", "SKETCH", "ALPHA", "BETA", "SOLID"];
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
// How hard this device is worked (quality.ts; PLATFORMS.md says what each tier gets and why).
const Q = pick({
  ask: new URLSearchParams(location.search).get("quality"),
  coarse: matchMedia("(pointer: coarse)").matches,
  short: Math.min(screen.width, screen.height),
  cores: navigator.hardwareConcurrency,
  memory: opt(num(0, 1024, 8))(field(navigator, "deviceMemory")),
});
if (box) box.dataset.quality = Q.tier;

/** Soft light and shadow for free: writes how lit each corner of a shape is (1 as is, less in shadow, more in a glow) into its
 *  vertex colours, and the GPU blends between corners. No shadow maps, lights, textures or extra draws. `shade` gets the shape's own
 *  x, y, z. Shadows lean warm, as they do under yellow walls. bake() carries it over; a shape without it is lit evenly. */
const tint = <T extends THREE.BufferGeometry>(geo: T, shade: (x: number, y: number, z: number) => number): T => {
  const pos = geo.getAttribute("position");
  const col = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const s = shade(pos.getX(i), pos.getY(i), pos.getZ(i));
    col.set(s < 1 ? [s ** 0.85, s, s ** 1.2] : [s, s, s ** 0.8], i * 3);
  }
  geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
  return geo;
};
/** 1 at a surface, falling off to 0 over about `reach` metres from it. */
const near = (d: number, reach: number) => Math.exp(-Math.max(0, d) / reach);
/** The panel behind one shelf bay, `h` tall and `w` along `axis`: in shadow under the shelf above, a little in the corners. */
const bay = (axis: "x" | "z", w: number, h: number) =>
  tint(axis === "x" ? new THREE.BoxGeometry(w, h, 0.02, 4, 4, 1) : new THREE.BoxGeometry(0.02, h, w, 1, 4, 4), (x, y, z) => {
    const up = y / h + 0.5, along = Math.abs((axis === "x" ? x : z) / w) * 2;
    return 1 - 0.5 * up ** 3 - 0.12 * (1 - up) ** 4 - 0.12 * along ** 4;
  });

/** A canvas drawn once and handed to three.js as a texture. */
const paint = (w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, repeat?: [number, number]) => {
  // Drawn in full-size units on a canvas scaled to the tier's share, so a phone holds a quarter of the pixels.
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w * Q.textures));
  c.height = Math.max(1, Math.round(h * Q.textures));
  const g = c.getContext("2d");
  if (g) { g.scale(c.width / w, c.height / h); draw(g); }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = Q.anisotropy;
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
  g.fillStyle = "#d9c97f"; g.fillRect(0, 0, 256, 256);
  g.fillStyle = "rgba(110,90,20,.10)";
  for (let x = 0; x < 256; x += 32) { g.fillRect(x, 0, 2, 256); g.fillRect(x + 9, 0, 1, 256); }
  g.fillStyle = "rgba(120,100,30,.12)";
  for (let y = 16; y < 256; y += 32) for (let x = 16; x < 256; x += 32) { g.beginPath(); g.arc(x, y, 2.5, 0, 7); g.fill(); }
  speckle(g, 256, 256, 1400, ["rgba(90,70,10,.08)", "rgba(255,250,220,.10)"]);
}, [6, 3]);
const carpet = () => paint(256, 256, (g) => {
  g.fillStyle = "#34405a"; g.fillRect(0, 0, 256, 256);
  speckle(g, 256, 256, 9000, ["rgba(0,0,0,.25)", "rgba(200,205,220,.10)", "rgba(80,90,110,.25)"], 2);
}, [12, 12]);
const tiles = () => paint(256, 128, (g) => {
  g.fillStyle = "#e4dfd1"; g.fillRect(0, 0, 256, 128);
  speckle(g, 256, 128, 2500, ["rgba(0,0,0,.08)"]);
  g.fillStyle = "#aaa496"; g.fillRect(0, 0, 256, 3); g.fillRect(0, 0, 3, 128);
}, [8, 8]);

/** The title face for an app: its own brand font (`font` in apps.json, loaded from Google Fonts by `brandFonts`), else the store's. */
const face = (a: App) => `"${a.font ?? "Archivo Black"}", "Archivo Black", "Arial Black", Impact, sans-serif`;
/** Each Google Fonts stylesheet asked for, and when it is in. A rebuild of the shelves soon after the first asks again for the
 *  same sheet: it must wait for that load too, or it asks for faces not yet declared and draws its covers in the fallback. */
const sheets = new Map<string, Promise<unknown>>();
/** Loads every brand font on the shelves in one Google Fonts request, and waits for them, so covers are drawn in them. */
const brandFonts = async (apps: App[]) => {
  const fams = [...new Set(apps.flatMap((a) => a.font ? [a.font] : []))];
  if (!fams.length) return;
  const href = `https://fonts.googleapis.com/css2?${fams.map((f) => `family=${encodeURIComponent(f).replace(/%20/g, "+")}`).join("&")}&display=swap`;
  // The faces are only known once Google's stylesheet is in, so wait for it before asking for them.
  let sheet = sheets.get(href);
  if (!sheet) {
    const link = Object.assign(document.createElement("link"), { rel: "stylesheet", href });
    sheet = new Promise((done) => { link.addEventListener("load", done); link.addEventListener("error", done); });
    sheets.set(href, sheet);
    document.head.append(link);
  }
  await sheet;
  await Promise.all(fams.map((f) => document.fonts.load(`64px "${f}"`).catch(() => [])));
};
/** Fits words into lines no wider than `w`, at the largest size from `max` down that keeps the longest word inside it. */
const fitTitle = (g: CanvasRenderingContext2D, text: string, font: (size: number) => string, w: number, max: number, min: number) => {
  const words = text.split(/\s+/);
  let size = max;
  g.font = font(size);
  while (size > min && Math.max(...words.map((x) => g.measureText(x).width)) > w) { size -= 2; g.font = font(size); }
  const lines: string[] = [];
  for (const x of words) { const last = lines.at(-1); if (last !== undefined && g.measureText(`${last} ${x}`).width <= w) lines[lines.length - 1] = `${last} ${x}`; else lines.push(x); }
  return { size, lines: lines.slice(0, 3) };
};
/** The front: a black game case (a black band along the top with the store's mark, a black strip down the left) holding a colourful
 *  cover: the game's picture full bleed, washed in its colour at the top and foot, its title up top in its own font, the rating box and
 *  a Play now sticker at the foot. */
const insert = (a: App, img: HTMLImageElement | null, hue: number) => paint(360, 512, (g) => {
  g.fillStyle = "#0b0b0d"; g.fillRect(0, 0, 360, 512);
  const L = 22, T = 34, R = 352, B = 506, W = R - L, H = B - T;
  const bg = g.createRadialGradient(L + W / 2, B, 20, L + W / 2, T + H * 0.6, 420);
  bg.addColorStop(0, `hsl(${hue} 80% 45%)`);
  bg.addColorStop(1, `hsl(${hue} 60% 12%)`);
  g.fillStyle = bg; g.fillRect(L, T, W, H);
  if (img) {
    const s = Math.max(W / img.width, H / img.height), sw = W / s, sh = H / s;
    g.drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, L, T, W, H);
  } else if (a.app === "eqosys") {
    const sky = g.createLinearGradient(0, T, 0, B);
    sky.addColorStop(0, "#2f6fcf"); sky.addColorStop(0.7, "#bfdcf2"); sky.addColorStop(1, "#6f8f86");
    g.fillStyle = sky; g.fillRect(L, T, W, H);
    g.fillStyle = "#fff4c9"; g.beginPath(); g.arc(260, 200, 22, 0, 7); g.fill();
  } else {
    g.fillStyle = `hsl(${hue} 90% 78%)`; g.font = `200px ${face(a)}`; g.textAlign = "center";
    g.fillText(a.name[0] ?? "?", L + W / 2, T + H * 0.62);
  }
  // The game's colour washes the top (under the title) and the foot, so every cover reads as its own and the title stands out.
  const top = g.createLinearGradient(0, T, 0, T + H * 0.42);
  top.addColorStop(0, `hsla(${hue},70%,14%,.92)`); top.addColorStop(1, `hsla(${hue},70%,14%,0)`);
  g.fillStyle = top; g.fillRect(L, T, W, H * 0.42);
  const foot = g.createLinearGradient(0, B - H * 0.3, 0, B);
  foot.addColorStop(0, `hsla(${hue},75%,22%,0)`); foot.addColorStop(1, `hsla(${hue},75%,22%,.9)`);
  g.fillStyle = foot; g.fillRect(L, B - H * 0.3, W, H * 0.3);
  // The case's own print: the store's mark on the black band, and its name down the strip.
  g.fillStyle = "#f2f2f2"; g.font = `400 15px "Archivo Black", "Arial Black", sans-serif`; g.textAlign = "left"; g.fillText("RUSTY BUNS", L, 24);
  g.fillStyle = `hsl(${hue} 85% 60%)`; g.fillRect(L + 112, 13, 14, 14);
  g.fillStyle = "rgba(255,255,255,.55)"; g.font = "700 11px Brawler, Georgia, serif"; g.textAlign = "right"; g.fillText("VIDEO GAME", R, 23);
  g.save(); g.translate(15, B - 8); g.rotate(-Math.PI / 2); g.fillStyle = "rgba(255,255,255,.6)"; g.textAlign = "left"; g.fillText("RUSTY BUNS VIDEO", 0, 0); g.restore();
  // The title, in the game's font, up top.
  const { size, lines } = fitTitle(g, a.name.toUpperCase(), (s) => `400 ${s}px ${face(a)}`, W - 30, 48, 18);
  g.textAlign = "center";
  let y = T + 14 + size;
  for (const line of lines) {
    g.fillStyle = "rgba(0,0,0,.55)"; g.fillText(line, L + W / 2 + 2, y + 3);
    g.fillStyle = `hsl(${hue} 100% 90%)`; g.fillText(line, L + W / 2, y);
    y += size * 1.02;
  }
  // The rating box, bottom left.
  g.textAlign = "left"; g.fillStyle = "#fff"; g.fillRect(L + 10, B - 36, 80, 26); g.fillStyle = "#111"; g.fillRect(L + 12, B - 34, 76, 22);
  g.fillStyle = "#fff"; g.font = "700 13px Brawler, Georgia, serif"; g.fillText(STAGES[a.stage] ?? "", L + 18, B - 18);
  if (a.play) {
    g.fillStyle = "#ffc21a"; g.beginPath(); g.arc(R - 44, B - 46, 34, 0, 7); g.fill();
    g.fillStyle = "#5a2a00"; g.font = "700 15px Brawler, Georgia, serif"; g.textAlign = "center";
    g.save(); g.translate(R - 44, B - 46); g.rotate(0.2); g.fillText("PLAY", 0, -2); g.fillText("NOW", 0, 14); g.restore();
  }
  // The plastic sleeve's gloss: a soft band of light across the top corner.
  const gloss = g.createLinearGradient(0, 0, 300, 380);
  gloss.addColorStop(0, "rgba(255,255,255,.2)"); gloss.addColorStop(0.42, "rgba(255,255,255,.07)"); gloss.addColorStop(0.62, "rgba(255,255,255,0)");
  g.fillStyle = gloss; g.fillRect(0, 0, 360, 512);
});
/** The back of the box, as a tape's back reads: the title, a still from the app, the blurb, then the rating box, a sticker and a barcode. */
const back = (a: App, img: HTMLImageElement | null, hue: number) => paint(360, 512, (g) => {
  const bg = g.createLinearGradient(0, 0, 0, 512);
  bg.addColorStop(0, `hsl(${hue} 45% 14%)`);
  bg.addColorStop(1, `hsl(${hue} 55% 7%)`);
  g.fillStyle = bg; g.fillRect(0, 0, 360, 512);
  g.textAlign = "center"; g.fillStyle = `hsl(${hue} 100% 86%)`;
  let size = 30;
  const font = () => { g.font = `400 ${size}px ${face(a)}`; };
  font();
  while (size > 14 && g.measureText(a.name.toUpperCase()).width > 320) { size -= 2; font(); }
  g.fillText(a.name.toUpperCase(), 180, 44);
  // The still, in a white border.
  g.fillStyle = "#f4f1e6"; g.fillRect(20, 62, 320, 176);
  if (img) {
    const s = Math.max(312 / img.width, 168 / img.height), sw = 312 / s, sh = 168 / s;
    g.drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, 24, 66, 312, 168);
  } else { g.fillStyle = `hsl(${hue} 60% 30%)`; g.fillRect(24, 66, 312, 168); }
  // The blurb, wrapped.
  g.fillStyle = "rgba(255,255,255,.92)"; g.font = "400 19px Brawler, Georgia, serif"; g.textAlign = "left";
  const lines: string[] = [];
  for (const w of (a.line ?? "").split(/\s+/).filter(Boolean)) {
    const last = lines.at(-1);
    if (last !== undefined && g.measureText(`${last} ${w}`).width <= 316) lines[lines.length - 1] = `${last} ${w}`; else lines.push(w);
  }
  lines.slice(0, 8).forEach((l, i) => g.fillText(l, 22, 272 + i * 24));
  g.fillStyle = `hsl(${hue} 80% 60%)`; g.fillRect(20, 462, 320, 2);
  g.fillStyle = "#fff"; g.fillRect(20, 474, 88, 26); g.fillStyle = "#111"; g.fillRect(22, 476, 84, 22);
  g.fillStyle = "#fff"; g.font = "700 13px Brawler, Georgia, serif"; g.fillText(STAGES[a.stage] ?? "", 28, 492);
  g.fillStyle = "rgba(255,255,255,.7)"; g.font = "700 11px Brawler, Georgia, serif"; g.textAlign = "center"; g.fillText("RUSTY BUNS VIDEO", 190, 492);
  g.fillStyle = "#fff"; g.fillRect(262, 472, 78, 30); g.fillStyle = "#111";
  for (let i = 0; i < 20; i++) g.fillRect(266 + i * 3.5, 475, i % 3 ? 1.3 : 2.3, 24);
});
/** The spine: the title running up it on the box's colour. */
const spine = (a: App, hue: number) => paint(40, 512, (g) => {
  g.fillStyle = "#0b0b0d"; g.fillRect(0, 0, 40, 512);
  g.fillStyle = `hsl(${hue} 85% 55%)`; g.fillRect(0, 0, 40, 40);
  g.save(); g.translate(28, 490); g.rotate(-Math.PI / 2);
  g.fillStyle = `hsl(${hue} 100% 88%)`; g.font = `400 20px ${face(a)}`; g.fillText(a.name.toUpperCase().slice(0, 30), 0, 0);
  g.restore();
});
/** A sign: the words centred and as big as fit, a plain word then a loud one in capitals, flat letters with a little depth. */
const signFace = (w: number, h: number, sign: string[], bg: string, ink: [string, string], loud: [string, string]) => paint(Math.round(w * 400), Math.round(h * 400), (g) => {
  const W = Math.round(w * 400), H = Math.round(h * 400);
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  speckle(g, W, H, Math.round(W * H / 60), ["rgba(0,0,0,.06)", "rgba(255,255,255,.08)"]);
  const [lead = "", big = ""] = sign;
  const head = lead + (big ? " " : ""), tail = big.toUpperCase();
  let size = H * 0.62;
  const font = () => { g.font = `400 ${size}px "Archivo Black", "Arial Black", Impact, sans-serif`; };
  font();
  while (size > 12 && g.measureText(head + tail).width > W * 0.88) { size -= 2; font(); }
  let x = (W - g.measureText(head + tail).width) / 2;
  const y = H / 2 + size * 0.36;
  const word = (t: string, [face, edge]: [string, string]) => {
    g.fillStyle = "rgba(0,0,0,.25)"; g.fillText(t, x + size * 0.07, y + size * 0.07);
    g.fillStyle = edge; g.fillText(t, x + size * 0.03, y + size * 0.03);
    g.fillStyle = face; g.fillText(t, x, y);
    x += g.measureText(t).width;
  };
  word(head, ink);
  if (tail) word(tail, loud);
});

const hue = (s: string) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 7);
const shots = new Set<string>(shotFiles);
const images = new Map<string, Promise<HTMLImageElement | null>>();
// The rest of the catalog's pictures wait until the aisle you land in has its own (or two seconds, whichever comes first), so on a
// slow line those few arrive in a fraction of the time instead of sharing it with forty others.
let landed: () => void = () => {};
const landing = new Promise<void>((done) => { landed = done; setTimeout(done, 2000); });
/** The app's picture, from the same files the flat wall uses; null when it has none. `tall` asks for the portrait key art (its
 *  character in its world, `shots/<app>-tall.jpg`) first, for the box; without one, or for a TV, the wide screenshot. */
const picture = (a: App, tall = false, first = false) => {
  const key = `${a.app ?? a.image ?? a.name}${tall ? ":tall" : ""}`;
  let p = images.get(key);
  if (!p) {
    // `cover` names the shots of a game whose code lives elsewhere (Druids Curse): drawn key art, no folder here.
    // A phone loads the small copies (shots/sm/, `bun run small-shots`): a tenth of the bytes, and all it can show at half-size covers.
    const name = a.cover ?? (a.app !== "eqosys" ? a.app : undefined), shot = name ? `shots/${Q.shots === "small" ? "sm/" : ""}${name}` : "";
    // Only pictures that exist (shots.json, written by small-shots): a missing `-tall` would cost a 404 round trip first.
    const srcs = [tall && name && shots.has(`${name}-tall.jpg`) ? `${shot}-tall.jpg` : "", name && shots.has(`${name}.jpg`) ? `${shot}.jpg` : "", a.image ?? ""].filter(Boolean);
    p = new Promise((done) => {
      const img = new Image();
      // Another site's picture must allow CORS, or drawing it would block the case's texture; one that refuses falls back to the plain cover.
      img.crossOrigin = "anonymous";
      // The aisle you land in comes first; the rest of the catalog waits its turn on a slow line.
      img.fetchPriority = first ? "high" : "low";
      img.decoding = "async";
      const next = () => { const s = srcs.shift(); if (s) img.src = s; else done(null); };
      img.onload = () => done(img);
      img.onerror = next;
      if (first) next(); else void landing.then(next);
    });
    images.set(key, p);
  }
  return p;
};


if (ok && box && canvas) {
  const host: HTMLElement = box;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: Q.antialias });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#d8c88a");
  // The haze that makes the empty aisles past the stocked ones fade out, as the yellow rooms do.
  // It ends just short of the camera's far plane: past the haze is only its colour, so nothing there is drawn at all.
  scene.fog = new THREE.Fog("#d8c88a", Math.min(7, Q.far - 9), Q.far - 1);
  const camera = new THREE.PerspectiveCamera(58, 1, 0.1, Q.far);
  scene.add(new THREE.HemisphereLight("#fff8dc", "#6d6a5c", 2.1));
  const sun = new THREE.DirectionalLight("#ffffff", 1.2);
  sun.position.set(2, 6, 7);
  scene.add(sun, sun.target);

  /** A lit surface in the tier's shading: diffuse only on a phone, PBR elsewhere. */
  type Surface = THREE.MeshStandardMaterial | THREE.MeshLambertMaterial;
  const surface = (p: { color?: THREE.ColorRepresentation; map?: THREE.Texture; roughness?: number }): Surface => {
    const look = { ...(p.color !== undefined && { color: p.color }), ...(p.map && { map: p.map }) };
    return Q.shading === "lambert" ? new THREE.MeshLambertMaterial(look) : new THREE.MeshStandardMaterial({ ...look, ...(p.roughness !== undefined && { roughness: p.roughness }) });
  };
  const white = surface({ color: "#f1efe6", roughness: 0.55 });
  const cream = surface({ color: "#ebe5d2", roughness: 0.6 });
  const blue = surface({ color: "#1f4bd1", roughness: 0.5 });
  const slat = surface({ roughness: 0.45, map: paint(64, 64, (g) => {
    g.fillStyle = "#1f4bd1"; g.fillRect(0, 0, 64, 64);
    g.fillStyle = "#132f8c"; for (let y = 0; y < 64; y += 16) g.fillRect(0, y, 64, 3);
    g.fillStyle = "rgba(255,255,255,.12)"; for (let y = 4; y < 64; y += 16) g.fillRect(0, y, 64, 1);
  }, [1, 7]) });
  // Clearcoat is a second specular layer on every tape: only the desktop tier pays for it.
  const plastic = Q.shading === "physical" ? new THREE.MeshPhysicalMaterial({ color: "#111", roughness: 0.35, clearcoat: 1 }) : surface({ color: "#111", roughness: 0.35 });
  const brown = surface({ color: "#5b4a35", roughness: 0.8 });
  const bezel = surface({ color: "#2a2a2e", roughness: 0.5 });
  const papered = wallpaper();
  const caseGeo = new THREE.BoxGeometry(CASE.w, CASE.h, CASE.d);
  // Four draws a tape, not six: the box's faces run +x -x +y -y +z -z in its index, so the two spine faces and the two plastic
  // ones are each one stretch.
  caseGeo.clearGroups();
  caseGeo.addGroup(0, 12, 0); caseGeo.addGroup(12, 12, 2); caseGeo.addGroup(24, 6, 4); caseGeo.addGroup(30, 6, 5);
  // What the pointer aims at: an unseen box round each tape where it rests, wider and a little taller than the case, so the tape
  // leaning out toward you (or the view swinging a little) never slides it out from under the pointer.
  const padGeo = new THREE.BoxGeometry(CASE.w * 1.8, CASE.h * 1.15, CASE.d);
  const sideGeo = new THREE.ExtrudeGeometry(new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(0.48, 0), new THREE.Vector2(0.2, TALL), new THREE.Vector2(0, TALL)]), { depth: 0.04, bevelEnabled: false });
  tint(sideGeo, (_x, y) => 0.6 + 0.4 * (y / TALL));
  const shared = new Set<THREE.Material>([white, cream, blue, slat, plastic, brown, bezel]);
  const keep = new Set<THREE.BufferGeometry>([caseGeo, sideGeo]);
  /** Frees what a rebuild throws away: geometry, and the materials and pictures made for it (the shared ones stay). */
  const dispose = (g: THREE.Object3D) => g.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    if (!keep.has(o.geometry)) o.geometry.dispose();
    for (const m of [o.material].flat()) {
      if (!(m instanceof THREE.Material) || shared.has(m)) continue;
      for (const v of Object.values(m)) if (v instanceof THREE.Texture && v !== papered) v.dispose();
      m.dispose();
    }
  });
  // Render on demand: a frame is drawn only when something moved or a picture came in (kick), so a store standing still costs nothing.
  let dirty = true;
  const kick = () => { dirty = true; };
  // TV screens get their picture later, so they stay their own meshes.
  const live = new Set<THREE.Material>();
  const CHUNK = 2 * G.pitch;
  /** Welds every mesh that never moves into one mesh per material per stretch of floor (CHUNK metres along x), so the shelving,
   *  the back wall, the ceiling and the signs cost a few dozen draws instead of hundreds, and a stretch out of view is still skipped.
   *  Tapes (they lean, lift and turn) and TV screens are left as they are. */
  const bake = (root: THREE.Group) => {
    root.updateMatrixWorld(true);
    type Bucket = { mat: THREE.Material; pos: number[]; nor: number[]; uv: number[]; col: number[] };
    const buckets = new Map<string, Bucket>();
    const ids = new Map<THREE.Material, number>();
    const gone: THREE.Mesh[] = [];
    const v = new THREE.Vector3(), n = new THREE.Vector3(), nm = new THREE.Matrix3();
    root.traverse((o) => {
      if (!(o instanceof THREE.Mesh) || o.geometry === caseGeo) return;
      const mats = [o.material].flat().filter((m) => m instanceof THREE.Material);
      if (mats.some((m) => live.has(m))) return;
      const g = o.geometry, pos = g.getAttribute("position"), nor = g.getAttribute("normal"), uv = g.getAttribute("uv"), col = g.getAttribute("color"), idx = g.getIndex();
      if (!pos || !nor || !uv) return;
      const total = idx ? idx.count : pos.count;
      const groups = g.groups.length ? g.groups : [{ start: 0, count: total, materialIndex: 0 }];
      nm.getNormalMatrix(o.matrixWorld);
      const chunk = Math.floor(v.setFromMatrixPosition(o.matrixWorld).x / CHUNK);
      for (const gr of groups) {
        // A single material covers every group; an array names one per group.
        const mat = Array.isArray(o.material) ? o.material[gr.materialIndex ?? 0] : o.material;
        if (!mat) continue;
        if (!ids.has(mat)) ids.set(mat, ids.size);
        const key = `${chunk}:${ids.get(mat)}`;
        let b = buckets.get(key);
        if (!b) { b = { mat, pos: [], nor: [], uv: [], col: [] }; buckets.set(key, b); }
        for (let i = gr.start, end = Math.min(total, gr.start + gr.count); i < end; i++) {
          const k = idx ? idx.getX(i) : i;
          v.fromBufferAttribute(pos, k).applyMatrix4(o.matrixWorld);
          n.fromBufferAttribute(nor, k).applyMatrix3(nm).normalize();
          b.pos.push(v.x, v.y, v.z); b.nor.push(n.x, n.y, n.z); b.uv.push(uv.getX(k), uv.getY(k));
          if (col) b.col.push(col.getX(k), col.getY(k), col.getZ(k)); else b.col.push(1, 1, 1);
        }
      }
      gone.push(o);
    });
    for (const m of gone) { m.removeFromParent(); if (!keep.has(m.geometry)) m.geometry.dispose(); }
    for (const b of buckets.values()) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.Float32BufferAttribute(b.pos, 3));
      geo.setAttribute("normal", new THREE.Float32BufferAttribute(b.nor, 3));
      geo.setAttribute("uv", new THREE.Float32BufferAttribute(b.uv, 2));
      geo.setAttribute("color", new THREE.Float32BufferAttribute(b.col, 3));
      b.mat.vertexColors = true;
      root.add(new THREE.Mesh(geo, b.mat));
    }
  };
  const add = (to: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material | THREE.Material[], x: number, y: number, z: number) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    to.add(m);
    return m;
  };
  const tvOf = (to: THREE.Object3D, a: App, x: number, y: number, z: number) => {
    add(to, new THREE.BoxGeometry(0.46, 0.36, 0.12), bezel, x, y, z);
    const screen = new THREE.MeshBasicMaterial({ color: "#20242c" });
    live.add(screen);
    add(to, new THREE.PlaneGeometry(0.4, 0.29), screen, x, y, z + 0.061);
    void picture(a).then((img) => { if (img) { const t = new THREE.Texture(img); t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; screen.map = t; screen.color.set("#ffffff"); screen.needsUpdate = true; kick(); } });
  };

  // Everything is rebuilt when the stock changes (a search).
  const world = new THREE.Group();
  scene.add(world);
  type Facing = { mesh: THREE.Mesh; pad: THREE.Mesh; app: App; base: THREE.Vector3; normal: THREE.Vector3; rest: THREE.Quaternion };
  let faces: Facing[] = [];
  /** The units' centre panels and end caps: a tap stops on them, so it never picks a tape round the back (#8031). */
  let walls: THREE.Object3D[] = [];
  // Covers and signs draw at once in whatever fonts are in, and again once the brand fonts land, so a slow line never holds
  // the shelves blank waiting on Google Fonts. `gen` drops a redraw meant for shelves a search has since rebuilt.
  let settled: Promise<unknown> = Promise.resolve(), fontsIn = false, gen = 0;
  const later = (mat: Surface, make: () => THREE.Texture) => {
    mat.map = make();
    mat.needsUpdate = true;
    if (fontsIn) return;
    const mine = gen;
    void settled.then(() => {
      if (mine !== gen) return;
      const old = mat.map;
      mat.map = make();
      old?.dispose();
      kick();
    });
  };
  /** Where a shelf's tapes start and end along the aisle (z, metres). */
  type Reach = [number, number];
  /** `reach`: the left shelf's (-1) and the right shelf's (1). */
  type Aisle = { x: number; id: string; name: string; reach: Record<-1 | 1, Reach> };
  let aisles: Aisle[] = [];
  let period = 1;
  // `arrived`: the first stocking has placed you. `snap`: the next frame jumps the camera there instead of easing.
  let arrived = false, snap = true;

  /** One freestanding double-sided unit: a plinth, a centre panel, shelves both sides with lips, and blue slatwall end caps. */
  const gondola = (x: number) => {
    const zc = (G.back + G.front) / 2, L = G.front - G.back;
    add(world, tint(new THREE.BoxGeometry(G.deep, 0.1, L), (_x, y) => (y < 0 ? 0.5 : 1)), cream, x, 0.05, zc);
    const edges = [0.1, ...G.rows, G.tall];
    edges.slice(1).forEach((top, i) => {
      const foot = edges[i] ?? 0;
      walls.push(add(world, bay("z", L, top - foot), white, x, (foot + top) / 2, zc));
    });
    for (const y of [...G.rows, G.tall]) {
      // A shelf is in shadow underneath, and toward the panel at its back when another shelf hangs over it.
      const back = y === G.tall ? 1 : 0.62;
      add(world, tint(new THREE.BoxGeometry(G.deep, 0.022, L, 2), (bx, by) => (by < 0 ? 0.7 : 1) * (Math.abs(bx) < 0.01 ? back : 1)), white, x, y, zc);
      for (const s of [-1, 1]) add(world, new THREE.BoxGeometry(0.012, 0.04, L), white, x + s * G.deep / 2, y + 0.015, zc);
    }
    for (const z of [G.back - 0.025, G.front + 0.025]) walls.push(add(world, tint(new THREE.BoxGeometry(G.deep + 0.06, G.tall + 0.06, 0.05, 1, 6), (_x, y) => 1.08 - 0.55 * (0.5 - y / (G.tall + 0.06)) ** 1.6), [blue, blue, blue, blue, slat, slat], x, (G.tall + 0.06) / 2, z));
  };

  // An app's cover, back and spine, drawn once a stocking and shared by every copy of its tape (the numbered aisles repeat them).
  type Looks = [art: Surface, back: Surface, spine: Surface];
  let drawn = new Map<App, Looks>();
  const looks = (a: App, first = false) => {
    const had = drawn.get(a);
    if (had) return had;
    const h = hue(a.name);
    const art = surface({ color: "#ffffff", roughness: 0.35 });
    const backArt = surface({ color: "#ffffff", roughness: 0.35 });
    const spineMat = surface({ color: "#0b0b0d", roughness: 0.4 });
    void picture(a, true, first).then((img) => {
      later(art, () => insert(a, img, h)); later(backArt, () => back(a, img, h)); later(spineMat, () => spine(a, h));
      spineMat.color.set("#ffffff");
      kick();
    });
    const made: Looks = [art, backArt, spineMat];
    drawn.set(a, made);
    return made;
  };

  /** Tapes on one face of a unit: upright near the shelf's edge, leaning back a touch, eye level first, each row centred along it.
   *  Says how far along the shelf (z) its tapes reach, end to end, so a narrow screen knows how much there is to slide past. */
  const stockFace = (apps: App[], x: number, side: 1 | -1): Reach => {
    const reach: Reach = [Infinity, -Infinity];
    if (!apps.length) return [0, 0];
    const L = G.front - G.back, zc = (G.back + G.front) / 2;
    const rows = Math.min(G.fill.length, Math.ceil(apps.length / G.per));
    // A full aisle (staff picks holds every app) packs its rows closer rather than running past the unit's ends.
    const per = Math.ceil(apps.length / rows), slot = L / Math.max(G.per, per);
    const normal = new THREE.Vector3(side, 0, 0);
    apps.forEach((a, i) => {
      const row = Math.floor(i / per), col = i % per, inRow = Math.min(per, apps.length - row * per);
      const shelf = (G.fill[row] ?? 0.5) + 0.012;
      const [art, backArt, spineMat] = looks(a);
      const base = new THREE.Vector3(x + side * (G.deep / 2 - 0.07), shelf + CASE.h / 2, zc - (col - (inRow - 1) / 2) * slot * side);
      const m = add(world, caseGeo, [spineMat, spineMat, plastic, plastic, art, backArt], base.x, base.y, base.z);
      m.rotation.order = "YXZ";
      m.rotation.y = side * Math.PI / 2;
      m.rotation.x = -0.06;
      const pad = new THREE.Mesh(padGeo);
      pad.position.copy(base);
      pad.quaternion.copy(m.quaternion);
      pad.updateMatrixWorld();
      faces.push({ mesh: m, pad, app: a, base, normal, rest: m.quaternion.clone() });
      reach[0] = Math.min(reach[0], base.z - CASE.w / 2);
      reach[1] = Math.max(reach[1], base.z + CASE.w / 2);
    });
    return reach;
  };

  const stock = () => {
    dispose(world);
    world.clear();
    faces = [];
    walls = [];
    drawn = new Map<App, Looks>();
    const sections = Stock(field(window, "__stock") ?? []).filter((s) => s.apps.length);
    const mine = ++gen;
    fontsIn = false;
    settled = Promise.all([brandFonts(sections.flatMap((s) => s.apps)), document.fonts.load('64px "Archivo Black"'), document.fonts.load("700 13px Brawler")])
      .catch(() => undefined).then(() => { if (mine === gen) fontsIn = true; });
    // The aisle you land in asks for its pictures first, and the page says when they are drawn (`data-ready`, ms from navigation).
    const arrival = !arrived && sections.length ? sections.reduce((best, s) => (s.apps.length > best.apps.length ? s : best)) : undefined;
    if (arrival) {
      // Only the shelf you face first (the left, the bigger half): the whole catalog stands in this aisle.
      const first = arrival.apps.slice(0, Math.ceil(arrival.apps.length / 2));
      for (const a of first) looks(a, true);
      void Promise.all(first.map((a) => picture(a, true))).then(() => { landed(); requestAnimationFrame(() => requestAnimationFrame(() => { host.dataset.ready = String(Math.round(performance.now())); })); });
    } else if (sections.length) landed();
    // Aisles: one per section, then empty ones going on into the haze. Unit i stands at x = i * pitch; aisle j runs between units j and j+1.
    const count = sections.length + EMPTY;
    // The numbered aisles past the sections carry the whole catalog again, ten tapes each, picking up where the last left off and
    // wrapping round, so no shelf in the store stands bare and every app is down one of them too.
    const all = sections.flatMap((s) => s.apps);
    const extra = (k: number) => (all.length ? Array.from({ length: 10 }, (_, i) => all[(k * 10 + i) % all.length] ?? []).flat() : []);
    const right = count * G.pitch;
    for (let i = 0; i < count; i++) gondola(i * G.pitch);
    aisles = Array.from({ length: count }, (_, j) => {
      const s = sections[j];
      const x = j * G.pitch + G.pitch / 2;
      const name = s ? [s.sign[0], s.sign[1]].filter(Boolean).join(" ") : `Aisle ${j + 1}`;
      const reach: Record<-1 | 1, Reach> = { [-1]: [0, 0], 1: [0, 0] };
      const apps = s ? s.apps : extra(j - sections.length);
      if (apps.length) {
        // Half each side; a lone tape stands on both, so neither shelf is bare.
        const half = Math.ceil(apps.length / 2);
        reach[-1] = stockFace(apps.slice(0, half), j * G.pitch, 1);
        reach[1] = stockFace(apps.length > 1 ? apps.slice(half) : apps, (j + 1) * G.pitch, -1);
        if (s && s.apps[0]) tvOf(world, s.apps[0], x, 2.62, 0.52);
      }
      // The sign hanging over the aisle's mouth: the section's name, or just its number.
      const board = surface({ roughness: 0.6 });
      later(board, () => signFace(1.3, 0.34, s ? s.sign : [`Aisle ${j + 1}`], s ? "#1c3fa8" : "#2a3550", ["#ffffff", "#c9d3ea"], ["#ffd23f", "#8a6a00"]));
      add(world, new THREE.BoxGeometry(1.3, 0.34, 0.03), [blue, blue, blue, blue, board, board], x, 2.45, G.front + 0.2);
      for (const dx of [-0.5, 0.5]) add(world, new THREE.BoxGeometry(0.008, CEIL - 2.62, 0.008), bezel, x + dx, (CEIL + 2.62) / 2, G.front + 0.2);
      return { x, id: s?.id ?? `aisle-${j}`, name, reach };
    });
    // The room, as one tile from x = 0 to the tile's length: yellow paper wall, dark blue-grey carpet, a tiled ceiling with a light panel
    // over every aisle. No end walls: a copy of the tile stands on each side, so the store goes on both ways, and the walk loops.
    const P = right, mid = P / 2;
    const wallTex = papered.clone(); wallTex.repeat.set(Math.round(P / 1.2), CEIL / 1.2); wallTex.needsUpdate = true;
    // The wall darkens into the corner with the ceiling and under the soffit.
    const papers = tint(new THREE.PlaneGeometry(P, CEIL, 1, 32), (_x, y) => {
      const up = y + CEIL / 2;
      return 1 - 0.3 * near(CEIL - up, 0.15) - (up < 2.6 ? 0.45 * near(2.55 - up, 0.16) : 0);
    });
    add(world, papers, surface({ map: wallTex, roughness: 0.9 }), mid, CEIL / 2, 0);
    const floorTex = carpet(); floorTex.repeat.set(Math.round(P / 0.8), DEPTH / 0.8);
    // Lines every eighth of an aisle fall on the units' edges, so a few hundred squares are enough for a soft shadow at their feet.
    const across = Math.round(P / G.pitch) * 8;
    /** How far a spot `x` along the room is from the nearest unit's middle. */
    const offUnit = (x: number) => { const m = ((x % G.pitch) + G.pitch) % G.pitch; return Math.min(m, G.pitch - m); };
    // Shadow where a unit or the back wall meets the carpet, and a soft pool of light down the middle of each aisle.
    const ground = tint(new THREE.PlaneGeometry(P, DEPTH, across, 24), (fx, fy) => {
      const x = offUnit(fx + mid), z = DEPTH / 2 - fy;
      const d = Math.hypot(Math.max(0, x - G.deep / 2), Math.max(0, G.back - z, z - G.front));
      return 1.15 - 0.65 * near(d, 0.22) - 0.4 * near(z - 0.4, 0.3);
    });
    const floor = add(world, ground, surface({ map: floorTex, roughness: 1 }), mid, 0, DEPTH / 2);
    floor.rotation.x = -Math.PI / 2;
    const ceilTex = tiles(); ceilTex.repeat.set(Math.round(P / 1.2), DEPTH / 0.6);
    // The tiles glow round each light panel.
    const above = tint(new THREE.PlaneGeometry(P, DEPTH, across, 30), (cx, cy) => {
      const x = G.pitch / 2 - offUnit(cx + mid), z = DEPTH / 2 + cy, dz = Math.abs((((z % 2.4) + 2.4) % 2.4) - 1.2);
      return 0.85 + 1.1 * near(Math.hypot(Math.max(0, x - 0.6), Math.max(0, dz - 0.3)), 0.35);
    });
    const ceil = add(world, above, surface({ map: ceilTex, roughness: 1 }), mid, CEIL, DEPTH / 2);
    ceil.rotation.x = Math.PI / 2;
    const panel = new THREE.MeshBasicMaterial({ color: "#fffdf2" });
    const panelGeo = tint(new THREE.PlaneGeometry(1.2, 0.6, 6, 4), (x, y) => 1 - 0.3 * Math.max(Math.abs(x) / 0.6, Math.abs(y) / 0.3) ** 3);
    for (let x = G.pitch / 2; x < P; x += G.pitch) for (let z = 1.2; z < DEPTH; z += 2.4) {
      const p = add(world, panelGeo, panel, x, CEIL - 0.03, z);
      p.rotation.x = Math.PI / 2;
    }
    add(world, new THREE.BoxGeometry(P, 0.1, 0.015), brown, mid, 0.05, 0.02);
    // Over the first empty aisle the back wall opens onto more of the same rooms; the rest of the wall is the tapered units, blue sides
    // and white shelves stepping back, empty, under a soffit. The store's name hangs over the doorway.
    const doorX = (sections.length + 0.5) * G.pitch;
    const n = Math.max(1, Math.round(P / UNIT.w)), uw = P / n;
    for (let i = 0; i < n; i++) {
      const x = i * uw;
      if (x + uw > doorX - 0.8 && x < doorX + 0.8) continue;
      for (const sx of [x, x + uw]) if (sx < P - 0.01) { const s = add(world, sideGeo, blue, sx + 0.02, 0, 0); s.rotation.y = -Math.PI / 2; }
      [0, ...ROWS].forEach((foot, r) => {
        const top = ROWS[r] ?? TALL;
        add(world, bay("x", uw, top - foot), white, x + uw / 2, (foot + top) / 2, 0.03);
      });
      for (const y of [...ROWS, TALL - 0.02]) add(world, new THREE.BoxGeometry(uw, 0.025, deep(y)), white, x + uw / 2, y, deep(y) / 2);
    }
    add(world, tint(new THREE.BoxGeometry(P, 0.5, 0.36), (_x, y) => (y < 0 ? 0.72 : 1.08)), surface({ color: "#d3c278", roughness: 0.85 }), mid, 2.62 + 0.18, 0.18);
    const name = surface({ roughness: 0.6 });
    later(name, () => signFace(2.2, 0.36, ["Rusty Buns", "Video"], "#1c3fa8", ["#ffffff", "#c9d3ea"], ["#ffd23f", "#8a6a00"]));
    add(world, new THREE.BoxGeometry(2.2, 0.36, 0.05), [blue, blue, blue, blue, name, blue], doorX, 2.62, 0.4);
    const door = paint(256, 400, (g) => {
      for (let i = 0; i < 9; i++) {
        const k = i / 9, x = 128 * k, y = 200 * k * 0.9;
        g.fillStyle = i % 2 ? "#cdbd72" : "#bfae63"; g.fillRect(x, y, 256 - 2 * x, 400 - y - 40 * k);
        g.fillStyle = "#3d4658"; g.fillRect(x, 400 - 40 * k - 6, 256 - 2 * x, 6);
      }
      g.fillStyle = "#fffbe6"; g.fillRect(118, 160, 20, 14);
    });
    add(world, new THREE.PlaneGeometry(1.5, 2.2), new THREE.MeshBasicMaterial({ map: door }), doorX, 1.1, 0.02);
    // The copies either side. Only this tile's tapes answer a hover or a tap; you never leave it (frame() steps you back a tile).
    bake(world);
    // The copies are the far level of detail: nobody picks a tape there, so each copy's tape is one draw with its cover all round.
    const tile = world.clone();
    for (const k of [-1, 1]) {
      const c = tile.clone();
      c.position.x = k * P;
      c.traverse((o) => { if (o instanceof THREE.Mesh && o.geometry === caseGeo && Array.isArray(o.material)) o.material = o.material[4] ?? o.material; });
      world.add(c);
    }
    period = P;
    at.step = ((at.step % count) + count) % count;
    // You arrive in the fullest aisle, facing its left shelf (the bigger half): a wall of tapes first. Back out shows the walkway and the other aisles.
    if (!arrived && sections.length) {
      arrived = snap = true;
      at.step = sections.reduce((best, s, j) => (s.apps.length > sections[best].apps.length ? j : best), 0);
      at.inside = true;
      at.face = -1;
    }
    label();
    kick();
  };

  // Where you stand: a step along the walkway (any whole number: aisle `step` counted from this tile's first, so walking on past the
  // last aisle reaches the next tile's first), whether you are in the aisle, and which way you face inside (-1 left shelf, 0 down the
  // aisle, 1 right shelf). The camera eases toward it.
  // `pan`: at a shelf too long for the screen (a phone held upright), which stretch of it you face, 0 the left end (see `stops`).
  const at = { step: 0, inside: false, face: 0 as -1 | 0 | 1, pan: 0 };
  const aisleAt = () => aisles[((at.step % aisles.length) + aisles.length) % aisles.length];
  const here = document.getElementById("walk-here");
  const inBtn = document.getElementById("walk-in");
  const ui = inBtn?.parentElement;
  const leftBtn = document.getElementById("walk-left");
  const rightBtn = document.getElementById("walk-right");
  // At a shelf you stand back against the other one: this far from the tapes you face.
  const BACK = 0.65, AWAY = G.pitch / 2 - G.deep / 2 + 0.07 + BACK;
  /** How much of a shelf the screen shows from there (metres along it), less a margin for the tapes' lean. */
  // The lens (fit() sets it).
  let lens = 58;
  const view = () => 2 * AWAY * Math.tan(THREE.MathUtils.degToRad(lens / 2)) * camera.aspect - 0.16;
  /** A phone held upright: a whole shelf does not fit, so ‹ › slide along it (`stops`) instead of turning. */
  const narrow = () => view() < G.front - G.back;
  /** The stretches of a shelf that fit the screen, as where you stand along it (z), left to right on screen. One on a wide screen
   *  (its middle); a phone held upright sees about a metre, so it gets a stop per screenful, overlapping a little. */
  const stops = (face: -1 | 1): number[] => {
    const a = aisleAt();
    if (!a) return [];
    const [lo, hi] = a.reach[face], wide = view(), long = hi - lo;
    if (long <= wide) return [long > 0 ? (lo + hi) / 2 : (G.back + G.front) / 2];
    const n = Math.ceil((long - wide) / (wide * 0.85)) + 1;
    // Facing the left shelf (-x), screen right is -z; facing the right shelf, +z.
    return Array.from({ length: n }, (_, i) => {
      const t = i / (n - 1);
      return face > 0 ? lo + wide / 2 + t * (long - wide) : hi - wide / 2 - t * (long - wide);
    });
  };
  const label = () => {
    const a = aisleAt();
    // On a narrow screen at a shelf, ‹ › come back beside Look around. The two shelves are one strip: › past the left shelf's
    // end turns you to the right shelf's start, ‹ back again; each button greys at the strip's ends.
    const slide = at.inside && at.face !== 0 && narrow();
    const n = at.face === 0 ? 1 : stops(at.face).length;
    at.pan = Math.max(0, Math.min(n - 1, at.pan));
    if (slide) ui?.setAttribute("data-slide", ""); else ui?.removeAttribute("data-slide");
    for (const [b, dir] of [[leftBtn, -1], [rightBtn, 1]] as const) {
      if (!(b instanceof HTMLButtonElement)) continue;
      const words = slide ? `Slide ${dir < 0 ? "left" : "right"} along the shelf` : `Walk ${dir < 0 ? "left" : "right"}`;
      b.title = words;
      b.setAttribute("aria-label", words);
      b.disabled = slide && (dir < 0 ? at.face < 0 && at.pan === 0 : at.face > 0 && at.pan === n - 1);
    }
    const side = at.face < 0 ? ", left shelf" : at.face > 0 ? ", right shelf" : "";
    if (here) { here.textContent = a ? `${a.name}${at.inside ? side : ""}` : ""; here.title = a ? `Walk into ${a.name}` : ""; }
    // At a shelf the bar is one button, Look around, which backs you out to the walkway; there it is ‹ the aisle ›, and the aisle walks you in.
    ui?.setAttribute("data-at", at.inside ? "shelf" : "walkway");
  };
  // The opening: the store shows in 3D but holds still (no look-around, no hover) until your first click, tap, key or move, so
  // the shelves can finish stocking behind a still picture instead of a loading screen.
  let awake = false;
  const side = (dir: 1 | -1) => {
    awake = true;
    if (at.inside && at.face !== 0 && narrow()) {
      const n = stops(at.face).length;
      if (at.pan + dir >= 0 && at.pan + dir < n) at.pan += dir;
      else if (dir === -at.face) { at.face = dir; at.pan = dir > 0 ? 0 : stops(dir).length - 1; }
    } else if (at.inside) at.face = Math.max(-1, Math.min(1, at.face + dir)) as -1 | 0 | 1;
    else at.step += dir;
    label();
  };
  const enter = (go: boolean) => {
    awake = true;
    at.inside = go; at.face = go ? -1 : 0; at.pan = 0;
    label();
  };
  leftBtn?.addEventListener("click", () => side(-1));
  rightBtn?.addEventListener("click", () => side(1));
  inBtn?.addEventListener("click", () => enter(false));
  here?.addEventListener("click", () => enter(true));
  addEventListener("store:goto", (e) => {
    const i = aisles.findIndex((a) => a.id === (e instanceof CustomEvent ? e.detail : ""));
    if (i >= 0) { at.step = i; enter(false); }
  });
  canvas.addEventListener("keydown", (e) => {
    const k = { ArrowLeft: () => side(-1), ArrowRight: () => side(1), ArrowUp: () => enter(true), ArrowDown: () => enter(false) }[e.key];
    if (k) { k(); e.preventDefault(); }
  });

  // A swipe walks (sideways between aisles or turning, up to walk in, down to back out); a tap on a tape turns it over.
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const hit = (e: PointerEvent) => {
    const r = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const m = ray.intersectObjects([...faces.map((f) => f.pad), ...walls])[0]?.object;
    return faces.find((f) => f.pad === m);
  };
  let drag: { x: number; y: number } | null = null;
  let hover: Facing | undefined;
  // Picking a tape (a tap, or resting the pointer on it for DWELL ms) takes it off the shelf: it comes up to you face first, turns
  // over to its back, and then the page opens that back as the box's card ("store:turn"). Closing the card puts it back ("store:putback").
  // Coyote time: off the tape, it stays chosen for COYOTE ms, and once COMMIT of the dwell has run it goes through to the pick.
  const DWELL = 1100, LIFT = 380, FLIP = 560, COYOTE = 350, COMMIT = 0.5;
  let dwell = 0, lostAt = 0;
  let held: { f: Facing; t0: number; told: boolean } | null = null;
  const pick = (f: Facing) => {
    awake = true;
    if (held) return;
    hover = undefined;
    if (reduced) { dispatchEvent(new CustomEvent("store:turn", { detail: f.app.name })); return; }
    held = { f, t0: performance.now(), told: false };
  };
  // `spent`: the tape just put back. Resting on it again doesn't pick it until the pointer has been off it.
  let spent: Facing | undefined;
  addEventListener("store:putback", () => { spent = held?.f; held = null; });
  const qFace = new THREE.Quaternion(), qTurn = new THREE.Quaternion(), qWant = new THREE.Quaternion(), yAxis = new THREE.Vector3(0, 1, 0);
  const toward = new THREE.Vector3();
  let look = { x: 0, y: 0 };
  /** The pointer's pull at a shelf: next to nothing near the middle, growing fast toward the edges. */
  const edge = (v: number) => Math.sign(v) * Math.abs(v) ** 3;
  canvas.addEventListener("pointerdown", (e) => { awake = true; drag = { x: e.clientX, y: e.clientY }; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener("pointermove", (e) => {
    const r = canvas.getBoundingClientRect();
    look = { x: ((e.clientX - r.left) / r.width - 0.5) * 2, y: ((e.clientY - r.top) / r.height - 0.5) * 2 };
    const got = drag || !awake ? undefined : hit(e), t = performance.now();
    const committed = hover !== undefined && t - dwell > DWELL * COMMIT;
    if (got === hover) lostAt = 0;
    else if (got && !committed) { hover = got; dwell = t; lostAt = 0; if (hover !== spent) spent = undefined; }
    else if (hover) lostAt ||= t;
    canvas.style.cursor = hover ? "pointer" : "grab";
  });
  canvas.addEventListener("pointerup", (e) => {
    if (!drag) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    drag = null;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) side(dx < 0 ? 1 : -1);
    else if (Math.abs(dy) > 50) enter(dy < 0);
    else { const f = hit(e); if (f) pick(f); }
  });
  canvas.addEventListener("pointerleave", () => { if (hover) lostAt ||= performance.now(); look = { x: 0, y: 0 }; });

  // The tier's pixel ratio, stepped down (by a quarter, to 1 at the least) while moving frames come slower than its floor.
  let ratio = Q.pixels;
  const fit = () => {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    renderer.setPixelRatio(Math.min(devicePixelRatio, ratio));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.fov = lens = w < h ? 72 : 58;
    camera.updateProjectionMatrix();
    label();
    kick();
  };
  new ResizeObserver(fit).observe(canvas);

  // Draw only while the store is on screen.
  let visible = false;
  new IntersectionObserver(([e]) => { visible = !!e?.isIntersecting; if (visible) { kick(); requestAnimationFrame(frame); } }).observe(canvas);
  const eye = new THREE.Vector3(G.pitch / 2, 1.6, WALKWAY), aim = new THREE.Vector3(G.pitch / 2, 1.3, 0);
  const wantEye = new THREE.Vector3(), wantAim = new THREE.Vector3(), out = new THREE.Vector3();
  let last = 0, slow: number[] = [], drawnFrames = 0;
  // `?hud`: the numbers on the screen itself (tier, frames a second, draws, pixel ratio, covers-in time), for a real phone
  // where no devtools reach. PLATFORMS.md asks for these when someone reports a device.
  if (new URLSearchParams(location.search).has("hud")) {
    const hud = Object.assign(document.createElement("div"), { className: "hud" });
    hud.style.cssText = "position:fixed;top:max(8px,env(safe-area-inset-top));right:8px;z-index:9;padding:6px 10px;border-radius:10px;background:#000c;color:#fff;font:600 12px/1.4 ui-monospace,monospace;pointer-events:none;white-space:pre";
    document.body.append(hud);
    setInterval(() => {
      hud.textContent = `${Q.tier}  ${drawnFrames * 2} fps\ndraws ${host.dataset.calls ?? "-"}  ratio ${Math.min(devicePixelRatio, ratio)}\ncovers ${host.dataset.ready ?? "…"} ms`;
      drawnFrames = 0;
    }, 500);
  }
  function frame() {
    if (!visible) return;
    // Nothing is drawn until the first stocking has placed you in the aisle, so the walkway never flashes up on load.
    if (!arrived) { requestAnimationFrame(frame); return; }
    const x = at.step * G.pitch + G.pitch / 2;
    const z = at.inside ? INSIDE : WALKWAY;
    // Facing a shelf, you stand back against the other one, square on to its middle and level with it, so the whole shelf shows
    // straight, top to bottom and end to end. The pointer barely moves it near the middle, so the shelf first reads as a flat
    // picture; toward the edges the move grows (a cube curve) and the eye slides too, and only then does it show it is 3D.
    const shelf = at.inside && at.face !== 0;
    if (!shelf) {
      wantEye.set(x + look.x * 0.08, 1.6 - look.y * 0.05, z);
      wantAim.set(x + look.x * 0.6, 1.25 - look.y * 0.3, z - 4);
    } else {
      const ex = awake ? edge(look.x) : 0, ey = awake ? edge(look.y) : 0;
      const mid = (at.face !== 0 ? stops(at.face)[at.pan] : undefined) ?? (G.back + G.front) / 2;
      wantEye.set(x - at.face * BACK, 1.0 + ey * 0.12, mid - ex * at.face * 0.3);
      wantAim.set(x + at.face * 0.8, 1.0 - ey * 0.3, mid + ex * at.face * 0.45);
    }
    const k = reduced || snap ? 1 : 0.07;
    snap = false;
    eye.lerp(wantEye, k);
    aim.lerp(wantAim, k);
    // The loop: once you have walked into a copy of the store, step everything back a tile. The copy and this tile look the same,
    // so nothing jumps, and you are on this tile's tapes again.
    const wrap = eye.x >= period ? -1 : eye.x < 0 ? 1 : 0;
    if (wrap && aisles.length) {
      eye.x += wrap * period;
      aim.x += wrap * period;
      at.step += wrap * aisles.length;
    }
    camera.position.copy(eye);
    camera.lookAt(aim);
    const now = performance.now();
    let moving = !!held || eye.distanceToSquared(wantEye) > 1e-8 || aim.distanceToSquared(wantAim) > 1e-8;
    if (hover && lostAt && now - lostAt > COYOTE && now - dwell < DWELL * COMMIT) { hover = undefined; lostAt = 0; spent = undefined; }
    if (hover && !held && hover !== spent && now - dwell > DWELL) pick(hover);
    for (const f of faces) {
      if (held?.f === f) continue;
      // A tape you rest on comes further out as the dwell runs, so you see it is about to be picked.
      const lean = f === hover && f !== spent ? 0.16 + 0.12 * Math.min(1, (now - dwell) / DWELL) : 0;
      out.copy(f.normal).multiplyScalar(lean).add(f.base);
      if (f.mesh.position.distanceToSquared(out) < 1e-8 && f.mesh.quaternion.angleTo(f.rest) < 1e-4) continue;
      moving = true;
      f.mesh.position.lerp(out, 0.25);
      f.mesh.quaternion.slerp(f.rest, 0.2);
    }
    if (held) {
      // Up to just in front of you, face on, then a half turn about its upright to its back.
      const { f } = held, t = now - held.t0;
      camera.getWorldDirection(toward);
      out.copy(camera.position).addScaledVector(toward, 0.42);
      f.mesh.position.lerp(out, Math.min(1, t / LIFT) < 1 ? 0.18 : 0.35);
      const turn = Math.min(1, Math.max(0, (t - LIFT * 0.6) / FLIP));
      const ease = turn < 0.5 ? 2 * turn * turn : 1 - (-2 * turn + 2) ** 2 / 2;
      qFace.copy(camera.quaternion);
      qWant.copy(qFace).multiply(qTurn.setFromAxisAngle(yAxis, Math.PI * ease));
      f.mesh.quaternion.slerp(qWant, t < LIFT ? 0.2 : 0.5);
      if (!held.told && t > LIFT * 0.6 + FLIP + 120) { held.told = true; dispatchEvent(new CustomEvent("store:turn", { detail: f.app.name })); }
    }
    if (moving || dirty) {
      dirty = false;
      renderer.render(scene, camera);
      drawnFrames++;
      const calls = String(renderer.info.render.calls);
      if (host.dataset.calls !== calls) host.dataset.calls = calls;
      // Frame pace while moving: a slow device drops its pixel ratio so the walk stays smooth.
      if (moving && last) {
        slow.push(now - last);
        if (slow.length === 60) {
          const fps = 1000 / (slow.reduce((a, b) => a + b, 0) / slow.length);
          slow = [];
          if (fps < Q.floorFps && ratio > 1) { ratio = Math.max(1, ratio - 0.25); host.dataset.ratio = String(ratio); fit(); }
        }
      } else slow = [];
      last = moving ? now : 0;
    }
    requestAnimationFrame(frame);
  }

  addEventListener("store:stock", stock);
  // No waiting on fonts: the shelves stand at once and redraw their print when the fonts are in (later).
  stock();
  fit();
  // Full screen, the arrows walk from the first key press.
  if (root.classList.contains("full")) canvas.focus({ preventScroll: true });
}

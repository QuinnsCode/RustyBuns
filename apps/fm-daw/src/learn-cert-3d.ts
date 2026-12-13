// A Learn certificate as a 3D card (owner, 2026-12-11: "3D, way cooler, like the liquid oil in a panel or oil sand
// paintings, subtle but classy, like a credit card"). A card-sized slab with a metal edge; its face is oil marbling that
// flows very slowly, with the thin layered bands of a sand picture, under foil letters that catch the light as the card
// tilts. The back has a signature strip with your name. Point to tilt it; drag or press to turn it over. Reduced motion:
// the oil stands still and the card doesn't float. learn-certs.ts mounts it in the certificate's dialog; the paper under
// it is still what prints, and stands in if WebGL is off. three.js loads only when a certificate opens.
import type * as Three from "three";

export type CardFace = {
  wizard: boolean;
  /** "Certified" or "Knowledge Wizard". */
  title: string;
  name: string;
  /** The path's name, or "Every path". */
  what: string;
  /** Under it: lessons and minutes, or the paths' names. */
  small: string;
  date: string;
};

// a credit card's sides (85.6 × 53.98 mm) in world units, and its corner
const W = 3.4, H = W / 1.586, R = 0.16, DEPTH = 0.035;
const TEX_W = 2048, TEX_H = Math.round(TEX_W / 1.586);
const THICK = '"Russo One", "Arial Black", sans-serif', THIN = '"Exo 2", system-ui, sans-serif';
// the oil's colours: graphite under clay and pine teal for a path; near black under gold and clay for the Wizard
const PALETTE = {
  path: { base: "#15181a", a: "#b5774a", b: "#2f7f73", c: "#d9b48f", foil: "#e8c9a6", edge: "#8a5a38" },
  wizard: { base: "#0c0d0e", a: "#c9962f", b: "#b5774a", c: "#f2d58a", foil: "#f3d98f", edge: "#a8812c" },
};

const VERT = /* glsl */ `
varying vec2 vUv; varying vec3 vN; varying vec3 vView;
void main() {
  vUv = uv;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vN = normalize(mat3(modelMatrix) * normal);
  vView = normalize(cameraPosition - wp.xyz);
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;

const FRAG = /* glsl */ `
uniform float uTime, uRadius, uDim;
uniform vec2 uSize, uTilt;
uniform vec3 uBase, uA, uB, uC, uFoil;
uniform sampler2D uText;
varying vec2 vUv; varying vec3 vN; varying vec3 vView;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
}
float fbm(vec2 p) {
  float v = 0.0, a = 0.5;
  mat2 m = mat2(1.6, 1.2, -1.2, 1.6);
  for (int i = 0; i < 5; i++) { v += a * noise(p); p = m * p; a *= 0.5; }
  return v;
}
float rbox(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
void main() {
  vec2 p = (vUv - 0.5) * uSize;
  if (rbox(p, uSize * 0.5, uRadius) > 0.0) discard;
  // oil: noise warped by noise warped by noise, drifting slowly
  vec2 q = vUv * vec2(uSize.x / uSize.y, 1.0) * 1.7;
  float t = uTime * 0.03;
  vec2 w = vec2(fbm(q + vec2(0.0, t)), fbm(q + vec2(5.2, 1.3) - t));
  vec2 w2 = vec2(fbm(q + 3.0 * w + vec2(1.7, 9.2) + 0.6 * t), fbm(q + 3.0 * w + vec2(8.3, 2.8)));
  float f = fbm(q + 3.5 * w2);
  vec3 col = uBase;
  col = mix(col, uA, smoothstep(0.5, 0.92, f) * 0.34);
  col = mix(col, uB, smoothstep(0.55, 0.95, w2.y) * 0.26);
  // sand: thin bright layers that follow the flow
  float layer = abs(fract(f * 10.0 + w2.x * 2.0) - 0.5);
  col += uC * (1.0 - smoothstep(0.0, 0.035, layer)) * 0.09 * smoothstep(0.35, 0.75, f);
  col *= uDim;
  // a thin film's colours where the card turns from the eye, and a sheen that runs across as it tilts
  float ndv = clamp(dot(normalize(vN), normalize(vView)), 0.0, 1.0);
  vec3 film = 0.5 + 0.5 * cos(6.2831 * (vec3(0.0, 0.33, 0.67) + (1.0 - ndv) * 1.4 + f * 0.5));
  col += film * 0.05 * (1.2 - ndv);
  float sheen = exp(-pow((vUv.x * 0.8 + vUv.y * 0.6 - 0.7 - uTilt.y * 1.6 + uTilt.x * 1.2) * 3.2, 2.0));
  col += vec3(1.0, 0.96, 0.9) * sheen * 0.07;
  // the letters: white is foil, pressed in (light from the top left); the logo keeps its own colours
  vec4 tx = texture2D(uText, vUv);
  float e = texture2D(uText, vUv + vec2(-0.0012, 0.0016)).a - texture2D(uText, vUv + vec2(0.0012, -0.0016)).a;
  float white = step(0.9, min(tx.r, min(tx.g, tx.b)));
  vec3 foil = uFoil * (0.72 + 0.7 * sheen + 0.12 * film.g) + e * 0.25;
  col = mix(col, mix(tx.rgb, foil, white), tx.a);
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}`;

let logo: Promise<HTMLImageElement | null> | undefined;
/** The house logo: the favicon file as it is, never redrawn. */
const theLogo = () => logo ??= new Promise((ok) => {
  const img = new Image();
  img.onload = () => ok(img); img.onerror = () => ok(null);
  img.src = "/favicon.svg";
});

/** `text` in up to `lines` lines of `w` from (x, y), split at spaces (and at " · " first). */
function wrap(g: CanvasRenderingContext2D, text: string, x: number, y: number, w: number, lh: number, lines: number) {
  const words = text.split(" "), out: string[] = [];
  let line = "";
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (line && g.measureText(next).width > w) { out.push(line); line = word; } else line = next;
  }
  if (line) out.push(line);
  out.slice(0, lines).forEach((l, i) => g.fillText(l.replace(/ ·$/, ""), x, y + i * lh, w));
}

/** The words of one side, white on clear (the shader makes white foil). */
async function sideCanvas(f: CardFace, back: boolean): Promise<HTMLCanvasElement> {
  const c = document.createElement("canvas");
  c.width = TEX_W; c.height = TEX_H;
  const g = c.getContext("2d");
  await Promise.all([document.fonts.load(`80px ${THICK}`), document.fonts.load(`400 40px ${THIN}`), document.fonts.load(`700 40px ${THIN}`)]).catch(() => {});
  if (!g) return c;
  g.fillStyle = "#fff"; g.textBaseline = "alphabetic";
  const X = 130;
  if (!back) {
    const img = await theLogo();
    if (img) g.drawImage(img, X, 110, 120, 120);
    g.font = `700 40px ${THIN}`; g.letterSpacing = "10px";
    g.fillText("QOLLAB STUDIO", X + 150, 165);
    g.font = `400 30px ${THIN}`; g.letterSpacing = "8px";
    g.fillText("LEARN", X + 150, 212);
    g.letterSpacing = "0px";
    // a chip's place, as on a card: the seal, drawn as a small engraved ring
    g.lineWidth = 6; g.strokeStyle = "#fff";
    g.beginPath(); g.arc(TEX_W - 250, 170, 70, 0, Math.PI * 2); g.stroke();
    g.beginPath(); g.arc(TEX_W - 250, 170, 50, 0, Math.PI * 2); g.lineWidth = 2; g.stroke();
    g.font = `34px ${THICK}`; g.textAlign = "center";
    g.fillText(f.wizard ? "WIZ" : "QS", TEX_W - 250, 180);
    g.textAlign = "left";
    g.font = `${f.wizard ? 150 : 170}px ${THICK}`;
    g.fillText(f.title, X, 560, TEX_W - 2 * X);
    g.font = `700 64px ${THIN}`;
    g.fillText(f.what, X, 680, TEX_W - 2 * X);
    g.font = `400 44px ${THIN}`; g.globalAlpha = 0.8;
    wrap(g, f.small, X, 750, TEX_W - 2 * X - 300, 56, 2);
    g.globalAlpha = 1;
    // the cardholder line: name on the left, the date on the right
    g.font = `76px ${THICK}`; g.letterSpacing = "4px";
    g.fillText(f.name.toUpperCase(), X, TEX_H - 150, TEX_W * 0.62);
    g.letterSpacing = "6px"; g.font = `700 28px ${THIN}`; g.textAlign = "right";
    g.fillText("EARNED", TEX_W - X, TEX_H - 214);
    g.font = `400 46px ${THIN}`; g.letterSpacing = "2px";
    g.fillText(f.date, TEX_W - X, TEX_H - 150);
    return c;
  }
  // the back: a dark strip across, a signature panel with the name, the small print
  g.fillStyle = "#101112"; g.fillRect(0, 150, TEX_W, 190);
  g.fillStyle = "#f4f1ea"; g.beginPath(); g.roundRect(X, 430, 1100, 150, 12); g.fill();
  g.fillStyle = "#1a1d20"; g.font = `italic 600 78px ${THIN}`;
  g.fillText(f.name, X + 40, 530, 1020);
  g.fillStyle = "#fff"; g.font = `700 30px ${THIN}`; g.letterSpacing = "6px";
  g.fillText("SIGNED BY THE HOLDER", X, 640);
  g.letterSpacing = "0px"; g.font = `400 40px ${THIN}`;
  const say = f.wizard ? `Every lesson of every path in Qollab Studio Learn, read to the end.` : `Every lesson of ${f.what} in Qollab Studio Learn, read to the end.`;
  g.fillText(say, X, 780, TEX_W - 2 * X);
  g.globalAlpha = 0.7; g.font = `400 36px ${THIN}`;
  wrap(g, f.small, X, 846, TEX_W - 2 * X, 48, 2);
  g.globalAlpha = 1; g.font = `700 34px ${THIN}`; g.letterSpacing = "8px";
  g.fillText(`QOLLAB STUDIO · ${f.date.toUpperCase()}`, X, TEX_H - 110);
  return c;
}

/** Put the card in `box`, or say no (no WebGL): the caller keeps the paper then. */
export async function mountCard(box: HTMLElement, f: CardFace): Promise<{ turn(): void; dispose(): void } | null> {
  const THREE: typeof Three = await import("three");
  const { RoomEnvironment } = await import("three/examples/jsm/environments/RoomEnvironment.js");
  let renderer: Three.WebGLRenderer;
  try { renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true }); } catch { return null; }
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const pal = PALETTE[f.wizard ? "wizard" : "path"];
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const canvas = renderer.domElement;
  canvas.className = "lbc-card-gl";
  canvas.setAttribute("role", "img");
  canvas.setAttribute("aria-label", `${f.title} card: ${f.what}, ${f.name}, earned ${f.date}`);
  box.append(canvas);

  const scene = new THREE.Scene(), pmrem = new THREE.PMREMGenerator(renderer);
  const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = env;
  const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 50);
  camera.position.set(0, 0, 5.9);

  // the slab: a rounded card with a metal edge
  const shape = new THREE.Shape(), x = -W / 2, y = -H / 2;
  shape.moveTo(x + R, y); shape.lineTo(x + W - R, y); shape.quadraticCurveTo(x + W, y, x + W, y + R);
  shape.lineTo(x + W, y + H - R); shape.quadraticCurveTo(x + W, y + H, x + W - R, y + H);
  shape.lineTo(x + R, y + H); shape.quadraticCurveTo(x, y + H, x, y + H - R);
  shape.lineTo(x, y + R); shape.quadraticCurveTo(x, y, x + R, y);
  const slabGeo = new THREE.ExtrudeGeometry(shape, { depth: DEPTH, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.008, bevelSegments: 3, curveSegments: 12 });
  slabGeo.translate(0, 0, -DEPTH / 2);
  const edge = new THREE.MeshPhysicalMaterial({ color: pal.edge, metalness: 1, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.2 });
  const card = new THREE.Group();
  card.add(new THREE.Mesh(slabGeo, edge));

  const tex = async (back: boolean) => {
    const t = new THREE.CanvasTexture(await sideCanvas(f, back));
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = renderer.capabilities.getMaxAnisotropy();
    return t;
  };
  const [front, rear] = await Promise.all([tex(false), tex(true)]);
  const col = (h: string) => new THREE.Color(h);
  const uniforms = (text: Three.Texture, dim: number) => ({
    uTime: { value: 0 }, uTilt: { value: new THREE.Vector2() }, uSize: { value: new THREE.Vector2(W, H) }, uRadius: { value: R }, uDim: { value: dim },
    uBase: { value: col(pal.base) }, uA: { value: col(pal.a) }, uB: { value: col(pal.b) }, uC: { value: col(pal.c) }, uFoil: { value: col(pal.foil) }, uText: { value: text },
  });
  const faceGeo = new THREE.PlaneGeometry(W, H);
  const faces = [uniforms(front, 1), uniforms(rear, 0.7)].map((u) => new THREE.ShaderMaterial({ uniforms: u, vertexShader: VERT, fragmentShader: FRAG }));
  const top = new THREE.Mesh(faceGeo, faces[0]), bottom = new THREE.Mesh(faceGeo, faces[1]);
  top.position.z = DEPTH / 2 + 0.0095; bottom.position.z = -DEPTH / 2 - 0.0095; bottom.rotation.y = Math.PI;
  card.add(top, bottom);
  scene.add(card);

  // ---- moving it: point to tilt, drag to spin, let go to settle on a side ----
  const tilt = new THREE.Vector2(), want = new THREE.Vector2();
  let spin = 0, spinTo = 0, vel = 0, drag: { x: number; at: number; moved: boolean } | null = null;
  const settle = () => { spinTo = Math.round((spin + vel * 0.25) / Math.PI) * Math.PI; vel = 0; };
  const onMove = (e: PointerEvent) => {
    const r = canvas.getBoundingClientRect();
    want.set(((e.clientY - r.top) / r.height - 0.5) * 0.35, ((e.clientX - r.left) / r.width - 0.5) * 0.5);
    if (!drag) return;
    const dx = e.clientX - drag.x;
    if (Math.abs(dx) > 3) drag.moved = true;
    const step = (dx / r.width) * Math.PI * 1.4;
    spin += step; spinTo = spin; vel = step * 60; drag.x = e.clientX;
  };
  const onDown = (e: PointerEvent) => { drag = { x: e.clientX, at: performance.now(), moved: false }; canvas.setPointerCapture(e.pointerId); };
  const onUp = () => { if (!drag) return; if (!drag.moved) spinTo += Math.PI; else settle(); drag = null; };
  // the browser took the finger to scroll: settle where it is, never a turn (a swipe up on a phone isn't a tap)
  const onCancel = () => { if (drag) settle(); drag = null; };
  const onLeave = () => want.set(0, 0);
  canvas.addEventListener("pointermove", onMove);
  canvas.addEventListener("pointerdown", onDown);
  canvas.addEventListener("pointerup", onUp);
  canvas.addEventListener("pointercancel", onCancel);
  canvas.addEventListener("pointerleave", onLeave);

  // as wide as the dialog, but never taller than the screen leaves over the buttons (a phone on its side)
  const size = () => {
    const bar = box.parentElement?.querySelector<HTMLElement>(".lbc-bar")?.offsetHeight ?? 60;
    const room = Math.max(160, innerHeight - 32 - 8 - bar);
    canvas.style.width = "100%"; canvas.style.height = "auto"; canvas.style.maxWidth = `${Math.round(room * 1.45)}px`;
    const w = canvas.clientWidth || box.clientWidth || 600, h = Math.round(w / 1.45);
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
  };
  const ro = new ResizeObserver(size);
  ro.observe(box);
  addEventListener("resize", size);
  size();

  const clock = new THREE.Clock();
  let raf = 0;
  const frame = () => {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(clock.getDelta(), 0.05), t = clock.elapsedTime;
    tilt.lerp(want, 1 - Math.exp(-dt * 6));
    if (!drag) spin += (spinTo - spin) * (1 - Math.exp(-dt * 7));
    const float = still ? 0 : Math.sin(t * 0.6) * 0.04;
    card.rotation.set(tilt.x + float, spin + tilt.y + (still ? 0 : Math.sin(t * 0.4) * 0.05), 0);
    card.position.y = still ? 0 : Math.sin(t * 0.8) * 0.03;
    for (const m of faces) { m.uniforms.uTime!.value = still ? 7 : t; m.uniforms.uTilt!.value.set(card.rotation.x, card.rotation.y); }
    renderer.render(scene, camera);
  };
  frame();

  return {
    turn() { spinTo = Math.round(spinTo / Math.PI) * Math.PI + Math.PI; },
    dispose() {
      cancelAnimationFrame(raf); ro.disconnect(); removeEventListener("resize", size);
      for (const o of [slabGeo, faceGeo, edge, ...faces, front, rear, env, pmrem]) o.dispose();
      renderer.dispose(); canvas.remove();
    },
  };
}

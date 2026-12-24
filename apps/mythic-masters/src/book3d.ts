// The Book's body, in three dimensions: cedar boards with a bevelled edge, brass at the corners and the clasps, a
// leather spine, and the leaves between them, thick on one side and thin on the other by where the Book is open. The
// words stay DOM (index.html #journal); this draws what they lie on, and the leaves that stream over them when you go to
// another part of the Book (page.ts `riffle`). One small WebGL scene of its own, in CSS pixels with the page at z = 0,
// drawn only while something moves: the body copied to a canvas behind the tome, leaves and the cover's outside to one
// over it. With no WebGL, or on a single page, the CSS boards stay (tome.css).
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { mulberry32 } from "@rustybuns/util";
import { emblem, frame } from "./ornaments.ts";
import { turnEase } from "./page.ts";

const DEPTH = 2400, THICK = 30, RIM = { x: 34, y: 20 }, DPR = 2;
/** Leaves in the Book, so a chapter's place in it is a page number. */
export const LEAVES = 600;
/** How many leaves you see go by for `pages` turned: a few for the next chapter, a storm of them for the whole Book. */
export const leavesFor = (pages: number) => Math.round(Math.min(46, Math.max(5, 4 + Math.abs(pages) / 11)));
/** When each of `n` leaves lets go, 0 to 1: one, two, then all at once, then the last few, as they slip off a thumb. */
export const letGo = (n: number) => Array.from({ length: n }, (_, i) => { const t = n > 1 ? i / (n - 1) : 0; return 0.5 + Math.sign(t - 0.5) * 0.5 * Math.abs(2 * t - 1) ** 1.35; });
const FLIGHT = 330;

type Box = Pick<DOMRect, "left" | "top" | "width" | "height">;
const PAGES = 4, PW = 512, PH = 720;
/** Four written pages side by side: lines in a hand nobody can read at that speed, a red heading, a blot or a woodcut. */
function printed(paper: CanvasImageSource | null): HTMLCanvasElement {
  const c = document.createElement("canvas"); c.width = PW * PAGES; c.height = PH;
  const g = c.getContext("2d")!, rnd = mulberry32(41);
  g.fillStyle = "#d9c391"; g.fillRect(0, 0, c.width, PH);
  if (paper) { const p = g.createPattern(paper, "repeat"); if (p) { g.fillStyle = p; g.fillRect(0, 0, c.width, PH); } }
  // aged like the pages it flies between (tome.css --sheet), not fresh paper
  g.globalCompositeOperation = "multiply"; g.fillStyle = "#f3e5cb"; g.fillRect(0, 0, c.width, PH); g.globalCompositeOperation = "source-over";
  for (let k = 0; k < PAGES; k++) {
    const x0 = k * PW, m = 58;
    const edge = g.createRadialGradient(x0 + PW / 2, PH / 2, PH * 0.34, x0 + PW / 2, PH / 2, PH * 0.66);
    edge.addColorStop(0, "rgba(90,55,20,0)"); edge.addColorStop(1, "rgba(90,55,20,.32)");
    g.fillStyle = edge; g.fillRect(x0, 0, PW, PH);
    g.lineCap = "round"; g.lineJoin = "round";
    const word = (x: number, y: number, w: number, h: number) => { g.beginPath(); g.moveTo(x, y); for (let q = 3; q < w; q += 4.4) g.lineTo(x + q, y - h * (rnd() < 0.18 ? 1.5 : rnd()) + (rnd() < 0.1 ? h * 0.7 : 0)); g.stroke(); };
    const line = (y: number, w: number, h: number) => { for (let x = x0 + m; x < x0 + m + w; ) { const l = 16 + rnd() * 46; word(x, y, Math.min(l, x0 + m + w - x), h); x += l + 9; } };
    g.strokeStyle = "rgba(123,29,20,.85)"; g.lineWidth = 3.2; line(92, 150 + rnd() * 120, 15);
    g.strokeStyle = "rgba(42,27,16,.62)"; g.lineWidth = 1.7;
    const cut = k % 2 ? 250 + rnd() * 160 : -999;
    for (let y = 134; y < PH - 60; y += 21) { if (y > cut - 16 && y < cut + 150) continue; line(y, PW - m * 2 - (rnd() < 0.25 ? 90 + rnd() * 140 : 0), 7); }
    if (k % 2) { g.lineWidth = 2; const cx = x0 + PW / 2, cy = cut + 66; for (const r of [58, 52]) { g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.stroke(); } for (let q = 0; q < 26; q++) { const a = rnd() * 6.3, r = 14 + rnd() * 34; g.beginPath(); g.moveTo(cx + r * Math.cos(a), cy + r * Math.sin(a)); g.lineTo(cx + (r + 9) * Math.cos(a + 0.3), cy + (r + 9) * Math.sin(a + 0.3)); g.stroke(); } }
    else { g.fillStyle = "rgba(38,24,14,.5)"; for (let q = 0; q < 9; q++) { g.beginPath(); g.arc(x0 + 340 + rnd() * 70, 560 + rnd() * 60, 4 + rnd() * 17, 0, 7); g.fill(); } }
  }
  return c;
}
const image = (src: string) => new Promise<HTMLImageElement | null>((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; });

const LEAF_VERT = /* glsl */ `
attribute float aStart; attribute float aSeed;
uniform float uT, uDir, uFlight; uniform vec2 uPage;
varying vec2 vUv; varying vec3 vN; varying float vPage, vUp;
void main() {
  float p = clamp((uT - aStart) / uFlight, 0.0, 1.0);
  float e = p * p * (3.0 - 2.0 * p), up = sin(3.14159 * p);
  // hinged at the spine, bent like a card off a thumb: the free edge leads as it lifts and drags as it falls
  float t0 = 3.14159 * e, k = (1.25 + 0.5 * aSeed) * cos(3.14159 * p) * pow(up, 0.55);
  k += (uv.y - 0.5) * (aSeed - 0.5) * 0.7 * up; // and no two quite square
  float s = uv.x, w = uPage.x, x, z;
  if (abs(k) < 0.01) { x = cos(t0) * s; z = sin(t0) * s; } else { x = (sin(t0 + k * s) - sin(t0)) / k; z = (cos(t0) - cos(t0 + k * s)) / k; }
  float th = t0 + k * s;
  vN = vec3(-sin(th) * uDir, 0.0, cos(th)); vUv = uv; vPage = aSeed; vUp = up;
  vec3 at = vec3(x * w * uDir, (uv.y - 0.5) * uPage.y * (1.0 + 0.012 * up * s), max(z, 0.0) * w + 0.6);
  gl_Position = p <= 0.0 || p >= 1.0 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * modelViewMatrix * vec4(at, 1.0);
}`;
const LEAF_FRAG = /* glsl */ `
uniform sampler2D uInk; uniform float uDir;
varying vec2 vUv; varying vec3 vN; varying float vPage, vUp;
void main() {
  bool front = vN.z >= 0.0; vec3 n = normalize(front ? vN : -vN);
  float u = (front == (uDir > 0.0)) ? vUv.x : 1.0 - vUv.x, page = mod(floor(vPage * 97.0) + (front ? 0.0 : 1.0), 4.0);
  vec3 c = texture2D(uInk, vec2((page + clamp(u, 0.004, 0.996)) / 4.0, vUv.y)).rgb;
  float lit = 0.66 + 0.42 * max(dot(n, normalize(vec3(-0.42, 0.3, 0.86))), 0.0);
  float through = pow(1.0 - abs(n.z), 2.0) * 0.16; // lamplight coming through a leaf on edge
  float gutter = 0.6 + 0.4 * smoothstep(0.0, 0.16, vUv.x), rim = 1.0 - 0.22 * smoothstep(0.985, 1.0, vUv.x);
  gl_FragColor = vec4(c * mix(vec3(1.0, 0.9, 0.76), vec3(1.0), smoothstep(0.66, 1.0, lit)) * (lit * gutter * rim) + vec3(1.0, 0.72, 0.38) * through, 1.0);
}`;

function build() {
  const front = document.createElement("canvas"); front.className = "book-leaves"; front.setAttribute("aria-hidden", "true"); front.hidden = true;
  const back = document.createElement("canvas"); back.className = "book-body"; back.setAttribute("aria-hidden", "true");
  const gl = new THREE.WebGLRenderer({ canvas: front, alpha: true, antialias: true, powerPreference: "high-performance" });
  gl.toneMapping = THREE.ACESFilmicToneMapping; gl.toneMappingExposure = 1.05; gl.autoClear = true;
  const cam = new THREE.PerspectiveCamera(); cam.position.z = DEPTH; cam.matrixAutoUpdate = true;
  const body = new THREE.Scene(), air = new THREE.Scene(), loader = new THREE.TextureLoader();
  const pm = new THREE.PMREMGenerator(gl); body.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; body.environmentIntensity = 0.55; pm.dispose();
  const lamp = new THREE.DirectionalLight(0xffe2b4, 2.3); lamp.position.set(-0.5, 0.75, 0.9); body.add(lamp, new THREE.AmbientLight(0x9a7a58, 0.5));
  const tile = (url: string, x: number, y: number, colour = true) => { const t = loader.load(url, () => paint()); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(x, y); if (colour) t.colorSpace = THREE.SRGBColorSpace; return t; };
  // the extruded boards' UVs are their own CSS pixels
  const bark = tile("/paper/bark.png", 1 / 400, 1 / 400), rough = tile("/paper/bark.png", 1 / 400, 1 / 400, false);
  const wood = new THREE.MeshStandardMaterial({ map: bark, bumpMap: rough, bumpScale: 5, roughness: 0.62, color: 0xa87f60 });
  const leather = new THREE.MeshStandardMaterial({ color: 0x3b1a10, roughness: 0.55, bumpMap: rough, bumpScale: 2 });
  const brass = new THREE.MeshStandardMaterial({ color: 0xc9964a, metalness: 1, roughness: 0.3 });
  const worn = new THREE.MeshStandardMaterial({ color: 0x8f6428, metalness: 1, roughness: 0.42 });
  // the edges of the leaves: hairlines of paper, no two alike
  const lines = (() => { const c = document.createElement("canvas"); c.width = 8; c.height = 128; const g = c.getContext("2d")!, r = mulberry32(7); for (let y = 0; y < 128; y++) { const v = r(); g.fillStyle = v < 0.3 ? "#7d6238" : v < 0.65 ? "#b89c68" : "#d8c292"; g.fillRect(0, y, 8, 1); } const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; })();
  const edgeMat = new THREE.MeshStandardMaterial({ map: lines, roughness: 0.95, vertexColors: true, side: THREE.DoubleSide });
  const under = new THREE.MeshStandardMaterial({ map: tile("/paper/vellum.png", 3, 4), color: 0x94866c, roughness: 1 }); // the endpaper

  const left = new THREE.Group(), right = new THREE.Group(), whole = new THREE.Group(); // the cover turns with the left
  whole.add(left, right); body.add(whole);
  let W = 0, H = 0, W0 = 0, H0 = 0;
  const parts: { g: THREE.BufferGeometry }[] = [];
  const add = (to: THREE.Object3D, g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0) => { const mesh = new THREE.Mesh(g, m); mesh.position.set(x, y, z); to.add(mesh); parts.push({ g }); return mesh; };
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xd9a852, metalness: 1, roughness: 0.34, transparent: true, side: THREE.BackSide });
  /** The cover's outside: two ruled frames, the thorn ring and the Book's own engraving, in gold. */
  const tooling = document.createElement("canvas"); tooling.width = 768; tooling.height = 1024;
  const toolTex = new THREE.CanvasTexture(tooling); goldMat.alphaMap = toolTex;
  void Promise.all([frame(), emblem("title")].map((s) => image(`data:image/svg+xml,${encodeURIComponent(s.replace("<svg", `<svg xmlns="http://www.w3.org/2000/svg" color="#fff"`).replaceAll("currentColor", "#fff"))}`))).then(([r, e]) => {
    const g = tooling.getContext("2d")!; g.fillStyle = "#000"; g.fillRect(0, 0, 768, 1024); g.strokeStyle = "#fff";
    for (const [i, w] of [[52, 7], [72, 2.5]] as const) { g.lineWidth = w; g.beginPath(); g.roundRect(i, i, 768 - i * 2, 1024 - i * 2, 16); g.stroke(); }
    if (r) g.drawImage(r, 184, 312, 400, 400);
    if (e) g.drawImage(e, 254, 442, 260, 139);
    toolTex.needsUpdate = true;
  });
  const rounded = (w: number, h: number, r: number, inner: number) => { const s = new THREE.Shape(); s.moveTo(inner, -h / 2); s.lineTo(w - r, -h / 2); s.quadraticCurveTo(w, -h / 2, w, -h / 2 + r); s.lineTo(w, h / 2 - r); s.quadraticCurveTo(w, h / 2, w - r, h / 2); s.lineTo(inner, h / 2); s.closePath(); return s; };
  const blocks = [left, right].map((to) => { const m = new THREE.Mesh(new THREE.BufferGeometry(), edgeMat); to.add(m); return m; });
  function shape() {
    for (const { g } of parts) g.dispose(); parts.length = 0;
    for (const s of [left, right]) for (const c of [...s.children]) if (!blocks.includes(c as (typeof blocks)[number])) s.remove(c);
    for (const c of [...whole.children]) if (c !== left && c !== right) whole.remove(c);
    const bw = W + RIM.x, bh = H + RIM.y * 2, z = -THICK - 12;
    for (const [to, sx] of [[left, -1], [right, 1]] as const) {
      const side = new THREE.Group(); side.scale.x = sx; to.add(side);
      add(side, new THREE.ExtrudeGeometry(rounded(bw - 5, bh - 10, 12, 10), { depth: 8, bevelEnabled: true, bevelSize: 5, bevelThickness: 5, bevelSegments: 4, curveSegments: 8 }), wood, 0, 0, z);
      add(side, new THREE.PlaneGeometry(W, H), under, W / 2, 0, -2);
      for (const sy of [-1, 1]) {
        // a corner cap: a brass quarter with a scooped inside edge, turned over the board, and three rivets
        const c = new THREE.Shape(); c.moveTo(0, 0); c.lineTo(-86, 0); c.quadraticCurveTo(-60, 12, -52, 30); c.quadraticCurveTo(-36, 34, -30, 52); c.quadraticCurveTo(-12, 60, 0, 86); c.closePath();
        const cap = add(side, new THREE.ExtrudeGeometry(c, { depth: 13, bevelEnabled: true, bevelSize: 2.4, bevelThickness: 2.4, bevelSegments: 3 }), brass, bw + 2, (-bh / 2 - 2) * sy, z - 1); cap.scale.y = sy;
        for (const [x, y] of [[-11, 11], [-58, 8], [-9, 60]] as const) add(side, new THREE.SphereGeometry(4.2, 14, 8), worn, bw + x, (-bh / 2 + y) * sy, z + 14);
        // a clasp a third of the way up: a strap and its plate, nailed to the board
        add(side, new THREE.BoxGeometry(30, 34, 5), leather, bw - 12, (H / 5.2) * sy, z + 13);
        add(side, new THREE.ExtrudeGeometry(rounded(20, 26, 5, 0), { depth: 3, bevelEnabled: true, bevelSize: 1.6, bevelThickness: 1.6, bevelSegments: 2 }), brass, bw - 17, (H / 5.2) * sy, z + 15);
        add(side, new THREE.SphereGeometry(3.2, 12, 8), worn, bw - 7, (H / 5.2) * sy, z + 20);
      }
    }
    const tool = add(left, new THREE.PlaneGeometry(bw - 12, bh - 12), goldMat, -(bw + 6) / 2, 0, z - 5.6); tool.scale.x = 1;
    const back = add(whole, new THREE.CylinderGeometry(21, 21, bh - 4, 28, 1, false), leather, 0, 0, z + 1); back.scale.z = 0.72;
    for (const sy of [-1, 1]) for (let i = -3; i <= 3; i++) { const b = add(whole, new THREE.CapsuleGeometry(2.1, 5, 4, 8), i % 2 ? goldThread : redThread, i * 4.4, (H / 2 + 5) * sy, -5); b.rotation.x = Math.PI / 2; } // the headbands
  }
  const redThread = new THREE.MeshStandardMaterial({ color: 0x7b1d14, roughness: 0.8 }), goldThread = new THREE.MeshStandardMaterial({ color: 0xc8a45c, roughness: 0.7 });
  /** The leaves either side of page `at`: their edges step out under the open page, further the more of them there are. */
  function stack(at: number) {
    const f = at / LEAVES;
    blocks.forEach((m, i) => {
      const n = i ? 1 - f : f, sx = i ? 1 : -1, ex = 3 + 25 * n, ey = 3 + 11 * n, deep = -6 - (THICK - 6) * (0.35 + 0.65 * n), x = W, y = H / 2;
      const pos: number[] = [], uv: number[] = [], col: number[] = [], idx: number[] = [];
      const quad = (a: number[], b: number[], c: number[], d: number[], v: number, lit: number) => { const o = pos.length / 3; pos.push(...a, ...b, ...c, ...d); uv.push(0, 0, 1, 0, 1, v, 0, v); for (const l of [lit, lit, lit * 0.55, lit * 0.55]) col.push(l, l, l); idx.push(o, o + 1, o + 2, o, o + 2, o + 3); };
      quad([sx * x, -y, -0.5], [sx * x, y, -0.5], [sx * (x + ex), y + ey, deep], [sx * (x + ex), -y - ey, deep], ex / 52, 1);
      quad([0, y, -0.5], [sx * x, y, -0.5], [sx * (x + ex), y + ey, deep], [0, y + ey, deep], ey / 52, 1.05);
      quad([0, -y, -0.5], [sx * x, -y, -0.5], [sx * (x + ex), -y - ey, deep], [0, -y - ey, deep], ey / 52, 0.7);
      const g = m.geometry; g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals(); g.computeBoundingSphere();
    });
  }

  // the leaves in the air: one bent sheet, drawn as many times as there are leaves
  const MAX = 46, sheet = new THREE.InstancedBufferGeometry(), flat = new THREE.PlaneGeometry(1, 1, 18, 2);
  sheet.index = flat.index; sheet.setAttribute("position", flat.getAttribute("position")!); sheet.setAttribute("uv", flat.getAttribute("uv")!);
  const starts = new THREE.InstancedBufferAttribute(new Float32Array(MAX), 1), seeds = new THREE.InstancedBufferAttribute(new Float32Array(MAX), 1);
  sheet.setAttribute("aStart", starts); sheet.setAttribute("aSeed", seeds);
  let inkCanvas = printed(null);
  const inkTex = new THREE.CanvasTexture(inkCanvas); inkTex.colorSpace = THREE.NoColorSpace; inkTex.anisotropy = 4;
  const leafMat = new THREE.ShaderMaterial({ vertexShader: LEAF_VERT, fragmentShader: LEAF_FRAG, side: THREE.DoubleSide, uniforms: { uT: { value: 0 }, uDir: { value: 1 }, uFlight: { value: FLIGHT }, uPage: { value: new THREE.Vector2() }, uInk: { value: inkTex } } });
  const leaves = new THREE.Mesh(sheet, leafMat); leaves.frustumCulled = false; air.add(leaves);
  // and the shadow they throw on the two pages under them
  const shadeMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uL: { value: 0 }, uR: { value: 0 } }, vertexShader: "varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }", fragmentShader: "uniform float uL, uR; varying vec2 vUv; void main() { float x = vUv.x * 2.0 - 1.0; float d = x < 0.0 ? uL : uR; gl_FragColor = vec4(0.09, 0.04, 0.01, d * (1.0 - 0.75 * abs(x)) * smoothstep(0.0, 0.06, vUv.y) * smoothstep(1.0, 0.94, vUv.y)); }" });
  const shade = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), shadeMat); shade.position.z = 0.2; shade.renderOrder = -1; air.add(shade);
  void image("/paper/vellum.png").then((p) => { if (!p) return; inkCanvas = printed(p); inkTex.image = inkCanvas; inkTex.needsUpdate = true; urls = null; });
  let urls: string[] | null = null;

  let at = 8, host: HTMLElement | null = null, tome: HTMLElement | null = null, run = 0, vw = 0, vh = 0;
  const pen = back.getContext("2d")!;
  /** The camera straight over the spine at the page's own scale, so what is drawn at z = 0 lies on the DOM's pixels. */
  function aim(b: Box, spine: number) {
    if (vw !== innerWidth || vh !== innerHeight || gl.getPixelRatio() !== Math.min(DPR, devicePixelRatio || 1)) { vw = innerWidth; vh = innerHeight; gl.setPixelRatio(Math.min(DPR, devicePixelRatio || 1)); gl.setSize(vw, vh, false); }
    const x = b.left + spine, y = b.top + b.height / 2, n = 100, k = n / DEPTH;
    cam.projectionMatrix.makePerspective(-x * k, (vw - x) * k, y * k, (y - vh) * k, n, DEPTH + 400);
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert(); cam.updateMatrixWorld();
  }
  function bodyTo(b: Box) {
    W = b.width / 2; H = b.height;
    if (W !== W0 || H !== H0) { W0 = W; H0 = H; shape(); }
    stack(at);
    gl.render(body, cam);
    if (back.width !== front.width || back.height !== front.height) { back.width = front.width; back.height = front.height; }
    pen.clearRect(0, 0, back.width, back.height); pen.drawImage(front, 0, 0);
  }
  /** At rest: the body once, behind the tome. */
  function paint() {
    if (!host?.isConnected || !tome || host.hidden || run || innerWidth < 960) return;
    const b = laid(tome);
    if (!b.width) return;
    aim(b, b.width / 2); whole.position.x = 0; left.rotation.y = 0; left.visible = right.visible = true; bodyTo(b); gl.clear();
  }
  /** Where the tome lies once it stops moving. */
  const laid = (t: HTMLElement): Box => { const h = t.offsetParent?.getBoundingClientRect() ?? { left: 0, top: 0 }; return { left: h.left + t.offsetLeft, top: h.top + t.offsetTop - (t.offsetParent?.scrollTop ?? 0), width: t.offsetWidth, height: t.offsetHeight }; };
  addEventListener("resize", () => requestAnimationFrame(paint));

  return {
    get at() { return at; }, get moving() { return run > 0; },
    /** The written pages as CSS pictures, for the DOM's own copy of a page nobody will read. */
    prints(): string[] {
      if (urls) return urls;
      const c = document.createElement("canvas"); c.width = PW; c.height = PH; const g = c.getContext("2d")!;
      return (urls = [0, 1].map((k) => { g.drawImage(inkCanvas, -k * PW, 0); return `url(${c.toDataURL("image/jpeg", 0.8)})`; }));
    },
    /** Lie under `t` in `h`, open at page `p`. */
    lie(h: HTMLElement, t: HTMLElement, p: number) {
      host = h; tome = t; at = p;
      if (innerWidth < 960) { h.classList.remove("bodied"); back.remove(); return; }
      if (back.parentElement !== h) h.prepend(back);
      if (!front.isConnected) document.body.append(front);
      h.classList.add("bodied"); paint();
    },
    /** The cover turning with the DOM's left leaf (page.ts `turnCover`): the same swing, the same slide. */
    cover(h: HTMLElement, t: HTMLElement, b: Box, opening: boolean, ms: number, wait: number): boolean {
      if (innerWidth < 960 || (h !== host && !h.classList.contains("bodied"))) return false;
      if (back.parentElement !== h) h.prepend(back);
      if (!front.isConnected) document.body.append(front);
      const me = ++count; run = me; front.hidden = false; front.style.opacity = "1";
      // on the DOM's own clock, so the boards and the leaf lying on them never part
      const t0 = performance.now(); let clock: Animation | undefined;
      const step = () => {
        if (run !== me) return;
        clock ??= t.getAnimations().find((a) => a.id === "book-cover");
        const gone = clock && clock.playState !== "idle" ? Number(clock.currentTime ?? 0) : performance.now() - t0;
        const p = Math.min(1, Math.max(0, (gone - wait) / ms)), e = turnEase(p), open = opening ? e : 1 - e, a = Math.PI * (1 - open);
        aim(b, b.width / 2); whole.position.x = (-b.width / 4) * (1 - open); left.rotation.y = a;
        const over = a > Math.PI / 2; // its outside faces you: over the page. Past that it lies under the left leaf
        for (const c of whole.children) c.visible = c === left ? !over : true;
        bodyTo(b); gl.clear();
        if (over) { for (const c of whole.children) c.visible = c === left; gl.render(body, cam); }
        for (const c of whole.children) c.visible = true;
        if (p < 1 && performance.now() - t0 < wait + ms + 4000) { requestAnimationFrame(step); return; }
        run = 0;
        if (opening) { front.hidden = true; paint(); } else { front.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160 }).finished.catch(() => undefined).finally(() => { if (!run) front.hidden = true; }); }
      };
      step();
      return true;
    },
    /** `n` leaves over the page in `ms`, from page `at` to page `to`; resolves as the last one passes upright. */
    stream(b: Box, spread: boolean, forward: boolean, to: number, n: number, ms: number, page?: (p: number) => void): Promise<void> {
      const me = ++count, from = at, dir = spread ? (forward ? 1 : -1) : 1, times = letGo(n);
      run = me;
      if (!front.isConnected) document.body.append(front);
      front.hidden = false; front.style.opacity = "1";
      // a single page's leaves all hinge on its left edge; going back they come in from there
      const back = !spread && !forward;
      for (let i = 0; i < n; i++) { starts.setX(i, times[i]! * ms); seeds.setX(i, ((i * 0.618) % 1) * 0.98); }
      starts.needsUpdate = seeds.needsUpdate = true; sheet.instanceCount = n;
      const page0 = spread ? b.width / 2 : b.width, end = ms + FLIGHT;
      leafMat.uniforms.uDir!.value = dir; (leafMat.uniforms.uPage!.value as THREE.Vector2).set(page0 - 4, b.height - 6);
      shade.scale.set(page0 * 2, b.height, 1);
      const t0 = performance.now();
      return new Promise((ok) => {
        let told = false;
        const step = () => {
          if (run !== me) { ok(); return; }
          const t = performance.now() - t0, seen = back ? end - t : t;
          at = from + (to - from) * Math.min(1, t / end); page?.(at);
          aim(b, spread ? b.width / 2 : 0);
          if (spread && host?.classList.contains("bodied")) bodyTo(b);
          let up = 0, down = 0;
          for (const s of times) { const p = (seen - s * ms) / FLIGHT; if (p > 0 && p < 1) { if (p < 0.5) up += 1; else down += 1; } }
          const d = (k: number) => Math.min(0.6, k * 0.12);
          shadeMat.uniforms.uR!.value = d(dir > 0 ? up : down); shadeMat.uniforms.uL!.value = d(dir > 0 ? down : up);
          leafMat.uniforms.uT!.value = seen;
          gl.render(air, cam);
          if (!told && t >= ms + FLIGHT * 0.45) { told = true; ok(); }
          if (t < end) requestAnimationFrame(step); else { run = 0; at = to; front.hidden = true; paint(); }
        };
        step();
      });
    },
    /** Stop whatever is moving where it is. */
    halt(p: number) { run = 0; at = p; front.hidden = true; paint(); },
  };
}
let count = 0, made: ReturnType<typeof build> | null | undefined;
/** The Book's body, made the first time it is wanted; null where there is no WebGL. */
export function book3d() {
  if (made === undefined) { try { made = build(); } catch (e) { console.warn("the Book has no body here", e); made = null; } }
  return made;
}

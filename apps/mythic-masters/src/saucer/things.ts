// What is lying about in Tape 1: the Book, the office's form, your own sleeves, hands and legs, and the tray of tools.
import * as THREE from "three";
import { type Hand, makeHand } from "./grey.ts";
import { dice, drawn, glow, Limb, mesh, V, wire } from "./kit.ts";

/** What a set shows this frame through its lens: where from, at what, how wide, tipped how far, sharp how far off (m),
 *  how shallow the focus is, and light spilling over the whole view (0..1). */
export interface Lens { from: THREE.Vector3; at: THREE.Vector3; fov: number; roll: number; focus: number; aperture: number; flare: number }
/** What the scene's clock tells a set. */
export interface Cue {
  /** Seconds on the scene's script (src/director.ts), and real seconds for breath and flicker. */
  t: number; now: number;
  /** 0 a phone held upright .. 1 a desk's screen: how far apart things may stand. */
  wide: number;
  /** Reduce motion: no lurch, no drift, no shake. */
  still: boolean;
  /** Who is talking: 0..1 for the first grey and the other one. */
  says: readonly [number, number];
  /** The saucer's beam, 0..1, and how far up it they have gone. */
  beam: number; up: number;
}
/** One of the two places: its scene, its step, and points a probe asks after. */
export interface Place { scene: THREE.Scene; step: (c: Cue) => Lens; marks: () => Record<string, THREE.Vector3> }

/** Two civil servants a blink apart, each on its own clock. */
export const blinking = (now: number, k: number) => { const p = (now * 0.83 + k * 1.7) % 3.4; return p < 0.18 ? Math.sin((p / 0.18) * Math.PI) : 0; };

/** The Book: cedar bark boards, brass at the corners, a ring on the front. `open` lifts its cover (radians). */
export function makeBook(spot: THREE.Texture) {
  const W = 0.2, H = 0.27, D = 0.05, root = new THREE.Group(), cover = new THREE.Group();
  const bark = new THREE.TextureLoader().load("/paper/bark.png"); bark.colorSpace = THREE.SRGBColorSpace; bark.wrapS = bark.wrapT = THREE.RepeatWrapping; bark.repeat.set(4, 4);
  const cedar = new THREE.MeshStandardMaterial({ color: 0xc08a5a, map: bark, bumpMap: bark, bumpScale: 3, roughness: 0.78 }), brass = new THREE.MeshStandardMaterial({ color: 0xc79a4a, metalness: 0.9, roughness: 0.32 });
  const edge = drawn(8, 64, (g) => { const r = dice(3); g.fillStyle = "#e6d6b0"; g.fillRect(0, 0, 8, 64); for (let y = 0; y < 64; y++) { g.fillStyle = `rgba(90,62,34,${r() * 0.55})`; g.fillRect(0, y, 8, 0.7); } });
  const pages = new THREE.MeshStandardMaterial({ map: edge, roughness: 0.95 });
  const board = new THREE.BoxGeometry(W, H, 0.007);
  root.add(mesh(board, cedar, V(0, 0, -D / 2)), mesh(new THREE.BoxGeometry(W - 0.014, H - 0.014, D - 0.008), pages, V(-0.002, 0, 0)));
  const spine = mesh(new THREE.CylinderGeometry(D / 2 + 0.003, D / 2 + 0.003, H, 16, 1, false, Math.PI, Math.PI), cedar, V(-W / 2, 0, 0)); root.add(spine);
  for (const y of [-0.085, 0, 0.085]) root.add(mesh(new THREE.CylinderGeometry(D / 2 + 0.007, D / 2 + 0.007, 0.012, 16, 1, false, Math.PI, Math.PI), brass, V(-W / 2, y, 0)));
  cover.position.set(-W / 2, 0, D / 2); root.add(cover);
  cover.add(mesh(board, cedar, V(W / 2, 0, 0)));
  const ring = mesh(new THREE.TorusGeometry(0.056, 0.0045, 10, 48), brass, V(W / 2, 0, 0.005)), inner = mesh(new THREE.TorusGeometry(0.04, 0.0022, 8, 40), brass, V(W / 2, 0, 0.005)); cover.add(ring, inner);
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2, ray = mesh(new THREE.BoxGeometry(0.002, 0.012, 0.003), brass, V(W / 2 + Math.cos(a) * 0.048, Math.sin(a) * 0.048, 0.005)); ray.rotation.z = a - Math.PI / 2; cover.add(ray); }
  const cap = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(0.034, 0), new THREE.Vector2(0, 0.034)]), capG = new THREE.ExtrudeGeometry(cap, { depth: 0.003, bevelEnabled: false });
  for (const [x, y, r] of [[W, -H / 2, Math.PI / 2], [W, H / 2, Math.PI], [0, H / 2, -Math.PI / 2], [0, -H / 2, 0]] as const) { const c = mesh(capG, brass, V(x, y, 0.003)); c.rotation.z = r; cover.add(c); }
  // what is between its boards when it opens: a leaf of light, never a page you can read
  const leaf = new THREE.MeshBasicMaterial({ color: 0xffd58a, transparent: true, opacity: 0, fog: false }), sheet = mesh(new THREE.PlaneGeometry(W - 0.018, H - 0.018), leaf, V(0, 0, D / 2 - 0.0035)); root.add(sheet);
  const halo = glow(spot, 0xffb45a, 0.7, 0); halo.position.z = D / 2 + 0.02; halo.material.depthTest = false; root.add(halo); // or the cover cuts it in half
  root.traverse((m) => { if (m instanceof THREE.Mesh && m !== sheet) m.castShadow = m.receiveShadow = true; });
  return { root, set(open: number, light: number) { cover.rotation.y = -open; leaf.opacity = Math.min(1, light * 1.4); leaf.color.setRGB(1 + light * 2, 0.7 + light * 1.4, 0.32 + light * 0.7); halo.material.opacity = light * 0.8; } };
}

const rows = (g: CanvasRenderingContext2D, lines: readonly string[], x: number, y: number, step: number) => lines.forEach((l, i) => g.fillText(l, x, y + i * step));
const FACE = "ui-monospace, Menlo, monospace";
/** The office's order form: who they came for. It was not you. */
export const orderForm = () => drawn(384, 512, (g) => {
  g.fillStyle = "#ece6d2"; g.fillRect(0, 0, 384, 512); g.fillStyle = "#26302c"; g.textAlign = "center"; g.font = `700 27px ${FACE}`; g.fillText("COLLECTION ORDER", 192, 44); g.font = `15px ${FACE}`; g.fillText("FORM 9-C · ONE (1) ONLY", 192, 68);
  g.strokeStyle = "#26302c"; g.lineWidth = 3; g.fillStyle = "#b9c2a8"; g.fillRect(72, 86, 240, 236); g.strokeRect(72, 86, 240, 236);
  // its photograph: a wide hairy back walking off between two trees, looking over its shoulder
  g.fillStyle = "#7d8a6c"; g.fillRect(74, 262, 236, 58); g.fillStyle = "#4c563f"; g.fillRect(98, 88, 20, 214); g.fillRect(272, 88, 16, 200);
  g.fillStyle = "#2c2118"; g.strokeStyle = "#2c2118"; g.lineCap = "round";
  g.beginPath(); g.ellipse(190, 192, 44, 58, 0.1, 0, 7); g.fill(); g.beginPath(); g.ellipse(206, 126, 21, 25, 0.2, 0, 7); g.fill();
  g.lineWidth = 24; g.beginPath(); g.moveTo(156, 160); g.quadraticCurveTo(126, 206, 144, 254); g.moveTo(226, 164); g.quadraticCurveTo(262, 196, 250, 244); g.stroke(); g.lineWidth = 29; g.beginPath(); g.moveTo(176, 236); g.lineTo(160, 298); g.moveTo(208, 236); g.lineTo(230, 292); g.stroke();
  const r = dice(9); g.lineWidth = 2; for (let i = 0; i < 240; i++) { const a = r() * 7, x = 190 + Math.cos(a) * 46, y = 190 + Math.sin(a) * 62; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 12, y + 10); g.stroke(); }
  g.fillStyle = "#26302c"; g.textAlign = "left"; g.font = `700 21px ${FACE}`; rows(g, ["TALL:   YES", "HAIRY:  VERY", "SMELL:  CONFIRMED"], 72, 356, 30);
  g.font = `16px ${FACE}`; g.fillText("SIGNED ______________", 72, 470);
});
/** What they leave you: a receipt. */
export const receipt = () => drawn(384, 256, (g) => {
  g.fillStyle = "#efe7cd"; g.fillRect(0, 0, 384, 256); g.fillStyle = "#26302c"; g.textAlign = "center"; g.font = `700 34px ${FACE}`; g.fillText("RECEIPT", 192, 50);
  g.font = `700 22px ${FACE}`; g.fillText("1 x HUMAN  (returned)", 192, 98); g.fillText("1 x BOOK   (yours)", 192, 130); g.font = `17px ${FACE}`; g.fillText("WE ARE SORRY FOR THE MIX-UP", 192, 172);
  g.save(); g.translate(250, 214); g.rotate(-0.1); g.strokeStyle = g.fillStyle = "#a3271f"; g.lineWidth = 4; g.strokeRect(-104, -24, 208, 42); g.font = `700 25px ${FACE}`; g.fillText("NO RETURNS", 0, 7); g.restore();
});

/** Your clothes: a plaid jacket, denim, boots, and your own skin. */
export function yours(bumps: THREE.Texture) {
  const plaid = drawn(128, 128, (g) => { g.fillStyle = "#6e1f1a"; g.fillRect(0, 0, 128, 128); g.fillStyle = "rgba(14,12,14,0.6)"; for (const k of [0, 64]) { g.fillRect(k, 0, 32, 128); g.fillRect(0, k, 128, 32); } g.fillStyle = "rgba(226,196,140,0.4)"; for (const k of [47, 111]) { g.fillRect(k, 0, 3, 128); g.fillRect(0, k, 128, 3); } });
  // denim: its weave, worn pale along the top of the thigh, and a felled seam down each side in orange thread
  const denim = drawn(512, 256, (g) => {
    const r = dice(12); g.fillStyle = "#2c3f5e"; g.fillRect(0, 0, 512, 256);
    const worn = g.createLinearGradient(40, 0, 216, 0); worn.addColorStop(0, "rgba(150,176,208,0)"); worn.addColorStop(0.5, "rgba(150,176,208,0.3)"); worn.addColorStop(1, "rgba(150,176,208,0)"); g.fillStyle = worn; g.fillRect(40, 0, 176, 256);
    for (let i = 0; i < 9000; i++) { g.fillStyle = `rgba(${r() > 0.5 ? "176,196,226" : "8,14,30"},0.15)`; g.fillRect(r() * 512, r() * 256, 1, 2 + r() * 6); }
    for (const x of [58, 314]) {
      g.fillStyle = "rgba(6,10,22,0.6)"; g.fillRect(x - 1, 0, 3, 256); for (let y = 0; y < 256; y += 8) { g.fillStyle = "rgba(170,192,222,0.3)"; g.fillRect(x + 3, y + r() * 3, 12, 3); }
      g.fillStyle = "#c98238"; for (const at of [x + 5, x + 13]) for (let y = 0; y < 256; y += 8) g.fillRect(at, y, 2, 5);
    }
  });
  return {
    jacket: new THREE.MeshStandardMaterial({ map: plaid, roughness: 0.95, bumpMap: bumps, bumpScale: 1.4 }), denim: new THREE.MeshStandardMaterial({ map: denim, roughness: 0.92, bumpMap: bumps, bumpScale: 1.6 }),
    skin: new THREE.MeshStandardMaterial({ color: 0xb98264, roughness: 0.6, bumpMap: bumps, bumpScale: 0.4 }), boot: new THREE.MeshStandardMaterial({ color: 0x4a3222, roughness: 0.7, bumpMap: bumps, bumpScale: 1.5 }),
    leather: new THREE.MeshStandardMaterial({ color: 0x5b3a22, roughness: 0.62, bumpMap: bumps, bumpScale: 1.5 }), steel: new THREE.MeshStandardMaterial({ color: 0xb9c2c4, metalness: 0.95, roughness: 0.28 }),
  };
}
export type Yours = ReturnType<typeof yours>;
/** A leather strap done up round a limb `r` thick that runs along z: rolled edges, two rows of stitches, holes, and a
 *  steel buckle on top with its tongue through it. */
export function strap(y: Yours, r: number) {
  const root = new THREE.Group(), stitched = drawn(1024, 64, (g) => {
    const n = dice(17); g.fillStyle = "#ffffff"; g.fillRect(0, 0, 1024, 64); for (let i = 0; i < 700; i++) { g.fillStyle = `rgba(40,20,8,${n() * 0.22})`; g.fillRect(n() * 1024, n() * 64, 4 + n() * 30, 1 + n() * 2); }
    g.fillStyle = "#ffe9b8"; for (let x = 0; x < 1024; x += 14) for (const v of [10, 51]) g.fillRect(x, v, 9, 3);
    g.fillStyle = "#120a05"; for (let x = 20; x < 1024; x += 56) { g.beginPath(); g.arc(x, 32, 5, 0, 7); g.fill(); }
  });
  const hide = new THREE.MeshStandardMaterial({ color: 0x8a5630, map: stitched, bumpMap: stitched, bumpScale: 2, roughness: 0.55 }), half = 0.021;
  const band = mesh(new THREE.LatheGeometry([[r - 0.001, -half], [r + 0.005, -half], [r + 0.0075, -half * 0.8], [r + 0.0075, half * 0.8], [r + 0.005, half], [r - 0.001, half]].map(([x, h]) => new THREE.Vector2(x, h)), 56), hide); band.rotation.x = Math.PI / 2;
  const buckle = new THREE.Group(), w = 0.021, h = half + 0.006; buckle.add(wire([V(-w, -h, 0), V(w, -h, 0), V(w, h, 0), V(-w, h, 0)], 0.0032, y.steel, true), mesh(new THREE.CylinderGeometry(0.0022, 0.0022, w * 2.1, 8), y.steel)); buckle.children[1]!.rotation.z = Math.PI / 2;
  buckle.position.set(0, r + 0.011, 0); buckle.rotation.x = -Math.PI / 2; root.add(band, buckle);
  return root;
}
export const HUMAN = [[-0.03, 0.082, 0.04, 0.0098], [-0.01, 0.088, 0.044, 0.0102], [0.01, 0.085, 0.041, 0.0098], [-0.036, 0.03, 0.038, 0.0115], [0.028, 0.076, 0.034, 0.0086]] as const;
/** Your forearm, strapped: sleeve, cuff, hand on the end of the armrest, a leather strap with its buckle. */
export function strappedArm(y: Yours, side: 1 | -1) {
  const root = new THREE.Group(), sleeve = new Limb(y.jacket, [0.064, 0.058, 0.052, 0.049, 0.047], 56, 22, 0.009), cuff = mesh(new THREE.CylinderGeometry(0.047, 0.05, 0.036, 24, 1, true), y.jacket), fist = makeHand(y.skin, side, HUMAN, [0.041, 0.05, 0.016]);
  cuff.rotation.x = -Math.PI / 2; const band = strap(y, 0.057); root.add(sleeve.mesh, cuff, fist.root, band);
  root.traverse((m) => { if (m instanceof THREE.Mesh) m.castShadow = m.receiveShadow = true; });
  const pose: Hand = { p: V(), d: V(0, -0.2, -1), n: V(0, -1, 0.1), curl: [0, 0, 0, 0], spread: 0.1 };
  return { root, /** `at` the wrist, `pull` 0..1 how hard you strain against it. */ step(at: THREE.Vector3, pull: number, now: number) {
    const lift = pull * 0.018 * (1 + 0.5 * Math.sin(now * 31)), wrist = at.clone().add(V(0, lift, pull * 0.01)), c = 0.45 + pull * 0.75 + 0.05 * Math.sin(now * 1.7 + side);
    sleeve.bend(V(at.x + side * 0.05, at.y - 0.02, at.z + 0.42), V(at.x + side * 0.03, at.y + 0.004, at.z + 0.2), wrist);
    pose.p.copy(wrist).setX(wrist.x * side).add(V(0, 0.002, -0.008)); pose.d.set(-0.12, -0.12 - pull * 0.1, -1); pose.curl = [c, c * 1.05, c * 1.1, 0.4 + pull * 0.4, c * 1.12]; fist.set(pose);
    cuff.position.copy(wrist).add(V(0, 0, 0.014)); band.position.set(at.x + side * 0.008, at.y + 0.002 + lift * 0.6, at.z + 0.085);
  } };
}

/** The tray on its arm: a rubber duck, a whisk, a corkscrew, a garden trowel, and the Book. Instruments, to them. */
export function toolTray(steel: THREE.Material, book: THREE.Object3D) {
  const root = new THREE.Group(), duck = new THREE.Group(), yellow = new THREE.MeshPhysicalMaterial({ color: 0xf2b71c, roughness: 0.3, clearcoat: 0.6 }), beak = new THREE.MeshStandardMaterial({ color: 0xe0561b, roughness: 0.4 }), black = new THREE.MeshStandardMaterial({ color: 0x0b0b0b, roughness: 0.2 });
  const wood = new THREE.MeshStandardMaterial({ color: 0x8a5a32, roughness: 0.6 });
  root.add(mesh(new THREE.BoxGeometry(0.52, 0.008, 0.36), steel), mesh(new THREE.CylinderGeometry(0.016, 0.016, 1.1, 12), steel, V(0.16, -0.55, -0.08)));
  for (const [w, d, x, z] of [[0.52, 0.008, 0, 0.18], [0.52, 0.008, 0, -0.18], [0.008, 0.36, 0.26, 0], [0.008, 0.36, -0.26, 0]] as const) root.add(mesh(new THREE.BoxGeometry(w, 0.026, d), steel, V(x, 0.012, z)));
  const part = (sx: number, sy: number, sz: number, p: THREE.Vector3, m: THREE.Material = yellow) => { const o = mesh(new THREE.SphereGeometry(1, 24, 16), m, p); o.scale.set(sx, sy, sz); duck.add(o); return o; };
  part(0.04, 0.03, 0.052, V(0, 0.03, 0)); part(0.026, 0.026, 0.027, V(0, 0.072, 0.026)); part(0.012, 0.006, 0.016, V(0, 0.068, 0.056), beak); part(0.014, 0.022, 0.02, V(0, 0.046, -0.046)).rotation.x = -0.6;
  for (const s of [-1, 1]) { part(0.0045, 0.0055, 0.004, V(s * 0.012, 0.08, 0.047), black); part(0.012, 0.018, 0.032, V(s * 0.037, 0.036, -0.006)); }
  duck.position.set(-0.17, 0.004, 0.08); duck.rotation.y = -0.45; root.add(duck);
  const whisk = new THREE.Group(); for (let i = 0; i < 5; i++) { const loop = wire([V(0, 0, 0), V(0.03, 0.05, 0), V(0.028, 0.1, 0), V(0, 0.125, 0), V(-0.028, 0.1, 0), V(-0.03, 0.05, 0)], 0.0013, steel, true, 32); loop.rotation.y = (i / 5) * Math.PI; whisk.add(loop); }
  whisk.add(mesh(new THREE.CylinderGeometry(0.008, 0.01, 0.1, 12), steel, V(0, -0.05, 0))); whisk.position.set(-0.05, 0.034, -0.07); whisk.rotation.set(-0.1, 0.5, 1.45); root.add(whisk);
  const cork = new THREE.Group(), turns = Array.from({ length: 30 }, (_, i) => V(Math.cos(i * 0.9) * 0.0065, -i * 0.0026, Math.sin(i * 0.9) * 0.0065)); cork.add(wire(turns, 0.0018, steel, false, 120), mesh(new THREE.CapsuleGeometry(0.011, 0.07, 6, 12), wood, V(0, 0.018, 0)), mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.02, 8), steel, V(0, 0.008, 0)));
  cork.children[1]!.rotation.z = Math.PI / 2; cork.position.set(-0.08, 0.02, 0.12); cork.rotation.set(1.5, 0, 0.7); root.add(cork);
  book.position.set(0.1, 0.034, 0.01); book.rotation.set(-Math.PI / 2, 0, 0.3); root.add(book);
  root.traverse((m) => { if (m instanceof THREE.Mesh) m.castShadow = m.receiveShadow = true; });
  return root;
}

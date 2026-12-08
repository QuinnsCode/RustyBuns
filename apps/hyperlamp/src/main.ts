// The hyperlamp: a tesseract traced by rows of lava lamps, where every wax bubble holds the tesseract again.
// Free roam (the default) zooms anywhere; tiers step cube, lamp, bubble. Either way a click focuses a lamp and
// Tab, Shift+Tab or the arrow keys walk to the next one along the edges.
import { addCommands } from "@rustybuns/util/commands";
import { mountPalette } from "@rustybuns/util/palette";

const el = <T extends HTMLElement>(id: string, kind: new () => T): T => {
  const e = document.getElementById(id);
  if (!(e instanceof kind)) throw new Error(`#${id} is missing`);
  return e;
};
const cv = el("c", HTMLCanvasElement);
const ctx = cv.getContext("2d");
if (!ctx) throw new Error("no 2D canvas");
const g = ctx;
const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
let W = 0, H = 0, DPR = 1;
const fit = () => {
  DPR = Math.min(devicePixelRatio || 1, 2);
  W = innerWidth; H = innerHeight;
  cv.width = W * DPR; cv.height = H * DPR;
  g.setTransform(DPR, 0, 0, DPR, 0, 0);
  g.fillStyle = "#000"; g.fillRect(0, 0, W, H);
};
fit(); window.addEventListener("resize", fit);

type Vec4 = [number, number, number, number];
interface Blob { ph: number; sp: number; r: number; wob: number }
interface Lamp { e: number; v: Vec4; ci: number; blobs: Blob[] }
/** A lamp this frame, in scene units: centre, depth, height, the unit vector it stands along, and its grab point. */
interface Placed { l: Lamp; x: number; y: number; z: number; k: number; h: number; ax: number; ay: number; rot: number; gx: number; gy: number }
/** Where a step goes in: a lamp and one of its bubbles (-1: the lamp alone; null lamp: nothing opens). */
interface Into { l: Lamp | null; bi: number }
interface Framing { x: number; y: number; z: number; r: number }

// Tesseract: 16 corners at (±1,±1,±1,±1), 32 edges join corners one sign apart.
const V: Vec4[] = [];
for (let i = 0; i < 16; i++) V.push([i & 1 ? 1 : -1, i & 2 ? 1 : -1, i & 4 ? 1 : -1, i & 8 ? 1 : -1]);
const E: [number, number][] = [];
for (let i = 0; i < 16; i++) for (let b = 0; b < 4; b++) { const j = i ^ (1 << b); if (j > i) E.push([i, j]); }

// Wax, hot wax, liquid: like a wall of entropy lamps. Each universe shifts the palette one step.
type Colours = [string, string, string];
const PAL: Colours[] = [
  ["#ff3b2f", "#ff9a3c", "#3a0a10"], ["#ffb01f", "#ffe14d", "#3a1a05"], ["#8cff3a", "#d9ff6b", "#0d2a10"],
  ["#20d8ff", "#9ff3ff", "#04203a"], ["#a24bff", "#e0a8ff", "#1a0838"], ["#ff3fa4", "#ffb0de", "#33061e"],
  ["#ff6a1f", "#ffc06b", "#2c0d3a"], ["#3b7bff", "#a9c6ff", "#071232"],
];
const col = (ci: number, pal: number): Colours => PAL[(((ci + pal) % 8) + 8) % 8];
// PER lamps sit across each edge like dots in a pointillist line.
const PER = 16, LAMP = .062;
const lamps: Lamp[] = [];
E.forEach(([i, j], n) => {
  for (let s = 1; s <= PER; s++) {
    const t = (s - .5) / PER, a = V[i], b = V[j];
    lamps.push({
      e: n, v: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, a[3] + (b[3] - a[3]) * t], ci: n * 5 + s * 3,
      blobs: Array.from({ length: 3 }, () => ({ ph: Math.random() * 6.28, sp: .12 + Math.random() * .16, r: .55 + Math.random() * .3, wob: Math.random() * 6.28 })),
    });
  }
});

const rot = (p: Vec4, a: number, b: number, t: number) => { const c = Math.cos(t), s = Math.sin(t), x = p[a], y = p[b]; p[a] = x * c - y * s; p[b] = x * s + y * c; };
const ss = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
let spin = true, dive = false, trails = false, ang = 0, now = 0;
let mode: "tier" | "drift" = "drift";
const DUR = reduce ? 2.8 : 1.8;   // seconds for one tier step
const ease = (p: number) => (p < .5 ? 4 * p * p * p : 1 - (-2 * p + 2) ** 3 / 2);

// Glass profile along the lamp, 0 = base end, 1 = cap end: half-width as a share of w.
const glass = (t: number) => .3 + .16 * Math.sin(Math.min(1, t / .35) * Math.PI / 2) - .26 * Math.max(0, (t - .35) / .65) ** 1.2;

// A wax bubble in lamp-local terms: lx along the lamp, ly across it, r its radius. L = lamp length.
const bubble = (b: Blob, L: number) => {
  const t = .5 - .42 * Math.cos(b.ph + now * b.sp), hw = .3 * L * glass(t);
  return { lx: L * (.26 + .62 * t), ly: hw * .35 * Math.sin(now * .6 + b.wob), r: hw * b.r * (1 + .12 * Math.sin(now * 1.7 + b.wob)) };
};
// The same bubble in scene units: its centre and the scale of the hypercube it holds.
const bubbleAt = (q: Placed, b: Blob) => {
  const { lx, ly, r } = bubble(b, q.h);
  return { x: q.x - q.ax * q.h / 2 + lx * q.ax - ly * q.ay, y: q.y - q.ay * q.h / 2 + lx * q.ay + ly * q.ax, s: r / 1.3 };
};

// Brushed chrome across the lamp's width.
const metal = (w: number) => {
  const gr = g.createLinearGradient(0, -w * .6, 0, w * .6);
  gr.addColorStop(0, "#121216"); gr.addColorStop(.18, "#5a5a66"); gr.addColorStop(.36, "#f4f4fa"); gr.addColorStop(.46, "#a4a4b0");
  gr.addColorStop(.7, "#34343c"); gr.addColorStop(.88, "#5c5c68"); gr.addColorStop(1, "#0b0b0e");
  return gr;
};
// One lamp along +x from its base at 0 to its cap at L. cont fades the lamp itself; inner() draws the bubbles' universes.
function lamp(L: number, w: number, l: Lamp, c: Colours, bright: number, cont: number, innerA: number, inner: (() => void) | null) {
  const [wax, hot, liq] = c, a0 = g.globalAlpha;
  if (L < 24 && !inner) {
    // Small lamp: flat chrome, glass and one blob of wax. Cheap enough for hundreds.
    g.fillStyle = "#8a8a98"; g.fillRect(0, -w * .45, L * .26, w * .9);
    g.fillStyle = liq; g.beginPath(); g.ellipse(L * .57, 0, L * .31, w * .42, 0, 0, 6.283); g.fill();
    g.globalCompositeOperation = "lighter"; g.fillStyle = wax;
    const b = bubble(l.blobs[0], L);
    g.beginPath(); g.arc(b.lx, 0, w * .3, 0, 6.283); g.fill();
    g.globalCompositeOperation = "source-over";
    return;
  }
  const b1 = L * .26, g0 = b1, g1 = L * .88, live = cont > .002;
  let gr: CanvasGradient;
  if (live) {
    // Base: a chrome cone, a dark foot ring, and a lip where the glass sits.
    g.globalAlpha = a0 * cont; g.fillStyle = metal(w); g.beginPath();
    g.moveTo(0, -w * .6); g.lineTo(b1, -w * .31); g.lineTo(b1, w * .31); g.lineTo(0, w * .6); g.closePath(); g.fill();
    g.fillStyle = "rgba(0,0,0,.45)"; g.fillRect(0, -w * .6, L * .022, w * 1.2);
    g.fillStyle = metal(w * .6); g.fillRect(b1 - L * .02, -w * .34, L * .028, w * .68);
  }
  const path = new Path2D(), N = 20;
  for (let i = 0; i <= N; i++) { const t = i / N; path.lineTo(g0 + (g1 - g0) * t, -w * glass(t)); }
  for (let i = N; i >= 0; i--) { const t = i / N; path.lineTo(g0 + (g1 - g0) * t, w * glass(t)); }
  path.closePath();
  const clipInner = cont > .5;
  g.save(); g.clip(path);
  if (live) {
    // Liquid, lit by the bulb below: warm light rising and fading up the glass.
    g.globalAlpha = a0 * .94 * cont; g.fillStyle = liq; g.fillRect(g0, -w, g1 - g0, w * 2);
    g.globalCompositeOperation = "lighter";
    gr = g.createLinearGradient(g0, 0, g1, 0); gr.addColorStop(0, wax); gr.addColorStop(.5, "rgba(0,0,0,0)");
    g.globalAlpha = a0 * .4 * cont; g.fillStyle = gr; g.fillRect(g0, -w, g1 - g0, w * 2);
    g.globalCompositeOperation = "source-over";
  }
  // Wax: a pool on the bottom and solid blobs lit from within; they turn glassy once their hypercubes show.
  const wa = a0 * cont * (1 - .72 * innerA);   // gone with the lamp, so a lamp you are inside never tints the dark
  if (wa > .01) {
    const pw = w * glass(0);
    gr = g.createRadialGradient(g0, 0, 0, g0, 0, pw * 1.3); gr.addColorStop(0, hot); gr.addColorStop(.65, wax); gr.addColorStop(1, wax);
    g.globalAlpha = wa; g.fillStyle = gr; g.beginPath(); g.ellipse(g0, 0, L * .055, pw * 1.05, 0, 0, 6.283); g.fill();
    for (const bl of l.blobs) {
      const { lx, ly, r } = bubble(bl, L);
      gr = g.createRadialGradient(lx - r * .3, ly - r * .3, r * .08, lx, ly, r * 1.12);
      gr.addColorStop(0, hot); gr.addColorStop(.62, wax); gr.addColorStop(1, wax);
      g.globalAlpha = wa; g.fillStyle = gr; g.beginPath(); g.ellipse(lx, ly, r * 1.12, r * .94, 0, 0, 6.283); g.fill();
    }
    g.globalCompositeOperation = "lighter";
    for (const bl of l.blobs) {
      const { lx, ly, r } = bubble(bl, L), rg = g.createRadialGradient(lx, ly, r * .8, lx, ly, r * 1.7);
      rg.addColorStop(0, wax); rg.addColorStop(1, "rgba(0,0,0,0)");
      g.globalAlpha = wa * .3; g.fillStyle = rg; g.beginPath(); g.arc(lx, ly, r * 1.7, 0, 6.283); g.fill();
    }
    g.globalCompositeOperation = "source-over";
  }
  if (inner && clipInner) { g.save(); g.setTransform(baseT); inner(); g.restore(); }
  if (live) {
    // Glass: a soft sheen, a hard specular stripe, and a shade on the far side.
    gr = g.createLinearGradient(0, -w * .45, 0, w * .45);
    gr.addColorStop(0, "rgba(255,255,255,0)"); gr.addColorStop(.18, "rgba(255,255,255,.22)"); gr.addColorStop(.24, "rgba(255,255,255,.5)");
    gr.addColorStop(.28, "rgba(255,255,255,.08)"); gr.addColorStop(.75, "rgba(255,255,255,0)"); gr.addColorStop(1, "rgba(0,0,0,.45)");
    g.globalAlpha = a0 * cont; g.fillStyle = gr; g.fillRect(g0, -w, g1 - g0, w * 2);
  }
  g.restore();
  if (live) {
    g.globalAlpha = a0 * cont * .3; g.strokeStyle = "#fff"; g.lineWidth = Math.max(.75, w * .016); g.stroke(path);
  }
  if (inner && !clipInner) { g.save(); g.setTransform(baseT); inner(); g.restore(); }
  if (live) {
    // Cap: a small chrome cone.
    g.globalAlpha = a0 * cont; g.fillStyle = metal(w * .35); g.beginPath();
    g.moveTo(g1 - L * .005, -w * .17); g.lineTo(L, -w * .11); g.lineTo(L, w * .11); g.lineTo(g1 - L * .005, w * .17); g.closePath(); g.fill();
    if (L < .5 * M) {
      g.globalCompositeOperation = "lighter";
      const mx = (g0 + g1) / 2, hr = Math.max(L * .55, w * 2), hg = g.createRadialGradient(mx, 0, 0, mx, 0, hr);
      hg.addColorStop(0, wax + Math.round(10 * bright).toString(16).padStart(2, "0")); hg.addColorStop(1, "rgba(0,0,0,0)");
      g.globalAlpha = a0 * cont; g.fillStyle = hg; g.beginPath(); g.ellipse(mx, 0, hr, hr * .7, 0, 0, 6.283); g.fill();
      g.globalCompositeOperation = "source-over";
    }
  }
  g.globalAlpha = a0;
}

// This frame's tesseract in scene units, shared by every universe (they all turn together).
let U: Placed[] = [], byLamp = new Map<Lamp, Placed>();
const placed = (l: Lamp): Placed => byLamp.get(l) ?? U[U.length - 1];
function project() {
  const pr = (v: Vec4) => {
    const p: Vec4 = [v[0], v[1], v[2], v[3]];
    rot(p, 0, 3, ang * .31); rot(p, 1, 2, ang * .17); rot(p, 2, 3, ang * .23); rot(p, 0, 1, ang * .11);
    const k4 = 2.4 / (3.2 - p[3]), z = p[2] * k4, k3 = 3.6 / (5.2 - z);
    return { x: p[0] * k4 * k3 * .62, y: p[1] * k4 * k3 * .62, z, k: k3 * k4 };
  };
  const P = V.map(pr);
  U = lamps.map((l) => {
    const q = pr(l.v), [i, j] = E[l.e], dx = P[j].x - P[i].x, dy = P[j].y - P[i].y, d = Math.hypot(dx, dy);
    // Stand across the edge, on whichever side points up.
    let ax = d > 1e-4 ? -dy / d : 0, ay = d > 1e-4 ? dx / d : -1;
    if (ay > 0 || (Math.abs(ay) < 1e-3 && ax < 0)) { ax = -ax; ay = -ay; }
    const h = LAMP * q.k;
    return { l, ...q, h, ax, ay, rot: Math.atan2(ay, ax), gx: q.x + ax * .07 * h, gy: q.y + ay * .07 * h };
  }).sort((a, b) => a.z - b.z);
  byLamp = new Map(U.map((q) => [q.l, q]));
}

// Draw a universe: its centre at (ox, oy), sc pixels per scene unit. Bubbles hold the next universe down.
let CX = 0, CY = 0, R = 1, vr = 0, baseT = new DOMMatrix();   // screen centre, cull radius, view rotation
let M = 1, drawn = 0, emptyFor = 0, budget = 0;   // budget: nested universes left to draw this frame
interface Dim { l: Lamp; a: number }
function scene(ox: number, oy: number, sc: number, depth: number, A: number, pal: number, only: (Into | undefined)[], dim: (Dim | null)[]) {
  const o = only[depth], dm = dim[depth];
  const focal = dm ? byLamp.get(dm.l) : undefined;
  const list = dm && focal ? U.filter((q) => q.l !== dm.l).concat(focal) : U;
  for (const q of list) {
    const x = ox + q.x * sc, y = oy + q.y * sc, h = q.h * sc;
    if (h < 1.8 || Math.hypot(x - CX, y - CY) > R + h) continue;
    const bright = Math.max(.35, Math.min(1, .62 + q.z * .25)) * A * (dm && q.l !== dm.l ? dm.a : 1), c = col(q.l.ci, pal);
    if (h < 6) {
      const d = Math.max(1, h * .4);
      g.globalAlpha = bright; g.fillStyle = c[1]; g.fillRect(x - d / 2, y - d / 2, d, d); drawn++; continue;
    }
    // Close up, the lamp melts away and its bubbles' hypercubes fade in: one endless fall.
    const cont = 1 - ss(.95 * M, 2 * M, h), innerA = depth < 4 ? ss(70, 260, h) : 0;
    const inner = innerA > .01 && (!o || o.l === q.l) ? () => {
      q.l.blobs.forEach((b, bi) => {
        if (o && o.bi >= 0 && o.bi !== bi) return;
        const B = bubbleAt(q, b), bx = ox + B.x * sc, by = oy + B.y * sc, bs = B.s * sc;
        if (Math.hypot(bx - CX, by - CY) > R + bs * 1.5 || bs < 4 || budget-- <= 0) return;
        scene(bx, by, bs, depth + 1, A * innerA, pal + 1, only, dim);
      });
    } : null;
    drawn++;
    g.save(); g.translate(x - q.ax * h / 2, y - q.ay * h / 2); g.rotate(q.rot);
    g.globalAlpha = bright; lamp(h, .3 * h, q.l, c, bright, cont, innerA, inner);
    g.restore();
  }
  g.globalAlpha = 1;
}

// Camera: (ox, oy, sc) places the current universe on screen. path holds the bubbles we fell through.
interface Step { l: Lamp; bi: number }
interface Lock { l: Lamp; bi: number | null; ex?: number; ey?: number; goal?: number }   // goal: frame the lamp this tall, as a share of the screen
const invent = (): Step => ({ l: lamps[Math.floor(Math.random() * lamps.length)], bi: Math.floor(Math.random() * 3) });
const pts = new Map<number, { x: number; y: number }>();
let ox: number | null = null, oy = 0, sc = 1, level = 0, pend = 0;
let path: Step[] = [invent()], lock: Lock | null = null, aim: { x: number; y: number } | null = null;
const where = el("where", HTMLElement);
const lampAt = (sx: number, sy: number): Lamp | null => {
  // Undo the view rotation, so the pointer meets the lamp it is over.
  const c = Math.cos(-vr), n = Math.sin(-vr), px = CX + (sx - CX) * c - (sy - CY) * n, py = CY + (sx - CX) * n + (sy - CY) * c;
  const x0 = ox ?? CX;
  let best: Lamp | null = null, bd = Infinity;
  for (const q of U) {
    const h = q.h * sc, d = Math.hypot(x0 + q.gx * sc - px, oy + q.gy * sc - py);
    if (d < Math.max(22, h * .6) && d - h * .1 < bd) { bd = d - h * .1; best = q.l; }
  }
  return best;
};

// Tiers alternate: a cube, then one of its lamps standing upright, then the cube in that lamp's bubble.
// A framing is a centre in this universe's units, a zoom over the resting cube, and a view rotation.
interface Anim { a: () => Framing; b: () => Framing; l: Lamp | null; bi: number; t: number; end: () => void; lw0: number; lw1: number }
let anim: Anim | null = null, pick: Lamp | null = null, idle = 0, acc = 0, at: "cube" | "lamp" = "cube";
const LAMPV = .78;   // the lamp tier shows its lamp this tall, as a share of the screen
const front = () => U[U.length - 1].l;
const target = (): Lamp => {
  if (!pick || !byLamp.has(pick)) pick = front();   // the front lamp, until one is picked
  return pick;
};
const wrapA = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
let S0 = 1;
const fCube = (): Framing => ({ x: 0, y: 0, z: 1, r: 0 });
const fLamp = (l: Lamp): Framing => { const q = placed(l); return { x: q.gx, y: q.gy, z: LAMPV * M / (q.h * S0), r: wrapA(-Math.PI / 2 - q.rot) }; };
const fBub = (l: Lamp, bi: number): Framing => { const q = placed(l), B = bubbleAt(q, q.l.blobs[bi]); return { x: B.x, y: B.y, z: 1 / B.s, r: 0 }; };
const fNow = (): Framing => ({ x: (CX - (ox ?? CX)) / sc, y: (CY - oy) / sc, z: sc / S0, r: vr });
const cta = el("cta", HTMLButtonElement);
// lw: how much the lamp tier holds the eye (neighbours dim), at each end of the step.
function go(a: () => Framing, b: () => Framing, l: Lamp | null, bi: number, end: () => void, lw0 = 0, lw1 = 0) { anim = { a, b, l, bi, t: 0, end, lw0, lw1 }; idle = 0; cta.hidden = true; }
function step(dir: number) {
  if (anim) return;
  if (dir > 0 && at === "cube") { const l = target(); go(fCube, () => fLamp(l), l, -1, () => { at = "lamp"; }, 0, 1); }
  else if (dir > 0) {
    const l = target(), q = placed(l);
    let bi = 0; q.l.blobs.forEach((b, i) => { if (bubbleAt(q, b).s > bubbleAt(q, q.l.blobs[bi]).s) bi = i; });
    go(() => fLamp(l), () => fBub(l, bi), l, bi, () => { path.push({ l, bi }); level++; ox = CX; oy = CY; sc = S0; at = "cube"; pick = null; }, 1, 1);
  } else if (at === "lamp") { const l = target(); go(() => fLamp(l), fCube, l, -1, () => { at = "cube"; }, 1, 0); }
  else {
    const p = path.pop();
    if (!p) return;
    level--;
    if (!path.length) path.push(invent());
    pick = p.l;
    go(() => fBub(p.l, p.bi), () => fLamp(p.l), p.l, p.bi, () => { at = "lamp"; }, 1, 1);
  }
}
// Place the camera between two framings. The centre moves so both ends land exactly.
function place(A: Framing, B: Framing, P: number) {
  const Z = A.z ** (1 - P) * B.z ** P, i0 = 1 / A.z, i1 = 1 / B.z;
  const w = Math.abs(i0 - i1) < 1e-9 ? P : (i0 - 1 / Z) / (i0 - i1);
  sc = Z * S0; ox = CX - sc * (A.x + (B.x - A.x) * w); oy = CY - sc * (A.y + (B.y - A.y) * w);
  vr = A.r + wrapA(B.r - A.r) * P;
}
function tier(dt: number) {
  if (!anim) {
    const F = at === "lamp" ? fLamp(target()) : fCube();
    place(F, F, 0);
    if (dive && (idle += dt) > 4.5) step(1);
    return;
  }
  anim.t = Math.min(1, anim.t + dt / DUR);
  place(anim.a(), anim.b(), ease(anim.t));
  if (anim.t >= 1) { const e = anim.end; anim = null; e(); }
}

// Focus: the lamp a click, Tab or the arrows chose. Free roam locks the camera on it and zooms until it stands
// about half the screen tall; tiers move the ring on the cube, or glide from lamp to lamp on the lamp tier.
const FOCUS = .45;   // free roam frames a focused lamp this tall, as a share of the screen
const focused = (): Lamp | null => (mode === "tier" ? (at === "lamp" || pick ? target() : null) : lock?.l ?? null);
function focus(l: Lamp) {
  cta.hidden = true;
  if (mode === "tier") {
    if (anim) return;
    if (at === "lamp" && l !== pick) { const a = target(); pick = l; go(() => fLamp(a), () => fLamp(l), l, -1, () => {}, 1, 1); }
    else pick = l;
    return;
  }
  lock = { l, bi: null, goal: FOCUS };
}
// Tab order runs along the edges, so walking it traces the tesseract one lamp at a time.
function walk(d: number) {
  const from = focused() ?? (mode === "drift" ? lampAt(CX, CY) : null) ?? front();
  focus(lamps[(lamps.indexOf(from) + d + lamps.length) % lamps.length]);
}
// A click on a lamp focuses it; on the focused one, it goes in. On empty dark at a lamp, it steps back out.
function tap(sx: number, sy: number) {
  const l = lampAt(sx, sy);
  if (mode === "tier") {
    if (anim) return;
    if (!l) { if (at === "lamp") step(-1); return; }
    if (at === "cube") { pick = l; step(1); }
    else if (l === pick) step(1);
    else focus(l);
    return;
  }
  if (!l) return;
  // Already focused: each click frames it three times taller, until a bubble opens and you fall into its universe.
  if (lock?.l === l) { lock.goal = Math.min(12, (lock.goal ?? placed(l).h * sc / M) * 3); return; }
  focus(l);
}

let last = performance.now();
function frame(ms: number) {
  now = ms / 1000; const dt = Math.min(.05, (ms - last) / 1000); last = ms;
  if (spin) ang += dt * (reduce ? .35 : 1);
  project();
  M = Math.min(W, H);
  const S = M * .36, cx = W / 2, cy = H * .52;
  if (ox === null) { ox = cx; oy = cy; sc = S; }

  CX = cx; CY = cy; R = Math.hypot(W, H) / 2; S0 = S;
  if (mode === "tier") tier(dt);
  else drift(dt, S, cx, cy);
  if (mode !== "tier") vr *= 1 - Math.min(1, dt * 3);
  const f = focused();
  const n = f ? lamps.indexOf(f) + 1 : 0;
  // A phone gets the short form: the lamp, else the mode, and the depth.
  const name = mode === "tier" ? "Cube" : "Free roam";
  where.textContent = W < 640 ? (n ? "Lamp " + n : name) + " · " + (level + 1)
    : (mode === "tier" && at === "lamp" ? "Lamp " + n : name + (n ? " · lamp " + n : "")) + " · universe " + (level + 1);

  g.setTransform(DPR, 0, 0, DPR, 0, 0);
  g.fillStyle = trails ? "rgba(0,0,0,.42)" : "#000"; g.fillRect(0, 0, W, H);
  g.translate(cx, cy); g.rotate(vr); g.translate(-cx, -cy); baseT = g.getTransform();
  drawn = 0; budget = mode === "tier" ? 12 : 24;
  // Draw from the universe around this one, so nothing pops when we fall in or climb out.
  const p = path[path.length - 1], B = bubbleAt(placed(p.l), p.l.blobs[p.bi]), sp = sc / B.s;
  const only: (Into | undefined)[] = mode === "tier" ? [p, anim ? { l: anim.l, bi: anim.bi } : { l: target(), bi: -1 }] : [p];
  if (mode === "tier" && !anim && at === "cube") only[1] = { l: null, bi: -1 };   // resting on a cube: no bubble opens yet
  let dim: (Dim | null)[] = [];
  if (mode === "tier") {
    const lw = anim ? anim.lw0 + (anim.lw1 - anim.lw0) * ease(anim.t) : at === "lamp" ? 1 : 0;
    const fl = anim ? anim.l : at === "lamp" ? pick : null;
    dim = [{ l: p.l, a: .15 }, fl ? { l: fl, a: 1 - .85 * lw } : null];
  }
  scene(ox - sp * B.x, oy - sp * B.y, sp, 0, 1, level - 1, only, dim);
  // A faint ring marks the focused lamp: the one the next step goes into, or the one free roam is locked on.
  const ring = mode === "tier" ? (!anim && at === "cube" ? target() : null) : lock && lock.bi === null ? lock.l : null;
  if (ring) {
    const q = placed(ring), r = Math.max(10, q.h * sc * .62);
    g.globalAlpha = .4; g.strokeStyle = "#fff"; g.lineWidth = 1;
    g.beginPath(); g.arc(ox + q.gx * sc, oy + q.gy * sc, r, 0, 6.283); g.stroke(); g.globalAlpha = 1;
  }
  g.setTransform(DPR, 0, 0, DPR, 0, 0);
  requestAnimationFrame(frame);
}

// Free roam: zoom about the pointer or the locked lamp, fall into a bubble's universe or climb out of this one.
function drift(dt: number, S: number, cx: number, cy: number) {
  if (ox === null) return;
  if (dive && !lock) lock = { l: lampAt(cx, cy) ?? front(), bi: null };
  // A focused lamp: zoom until it stands at its goal height.
  if (lock?.goal !== undefined) {
    const r = Math.log(lock.goal * M / (placed(lock.l).h * sc));
    if (Math.abs(r) < .02) lock.goal = undefined; else pend = r;
  }
  // Auto dive rushes through the dark.
  pend = Math.max(-1.5, Math.min(1.5, pend));
  const f = Math.exp(pend * .18 + (dive ? dt * .45 * (emptyFor > .1 ? 5 : 1) : 0)); pend *= .82;
  if (Math.abs(pend) < 1e-4) pend = 0;
  const px = lock ? cx : aim ? aim.x : cx, py = lock ? cy : aim ? aim.y : cy;
  ox = px + (ox - px) * f; oy = py + (oy - py) * f; sc *= f;

  // Camera lock: keep the lamp, then the bubble nearest the middle, front and centre.
  if (lock) {
    const q = placed(lock.l);
    if (lock.bi === null && q.h * sc > .5 * M) {
      let bd = Infinity; lock.ex = undefined;
      q.l.blobs.forEach((b, i) => { const B = bubbleAt(q, b), d = Math.hypot((ox ?? cx) + B.x * sc - cx, oy + B.y * sc - cy); if (d < bd && lock) { bd = d; lock.bi = i; } });
    }
    const T = lock.bi === null ? { x: q.gx, y: q.gy } : bubbleAt(q, q.l.blobs[lock.bi]);
    // Track exactly; only the gap left when the lock began eases away (deep in, lamps move fast).
    const dx = cx - T.x * sc, dy = cy - T.y * sc, k = Math.min(1, dt * 4);
    if (lock.ex === undefined || lock.ey === undefined) { lock.ex = ox - dx; lock.ey = oy - dy; }
    lock.ex *= 1 - k; lock.ey *= 1 - k;
    ox = dx + lock.ex; oy = dy + lock.ey;
  }

  // Falling in: once a bubble's universe is full size around the middle, it becomes the current one.
  done: for (const q of U) {
    if (q.h * sc * .1 < S) continue;
    for (let i = 0; i < 3; i++) {
      const B = bubbleAt(q, q.l.blobs[i]), bs = B.s * sc, bx = ox + B.x * sc, by = oy + B.y * sc;
      if (bs >= S && Math.hypot(bx - cx, by - cy) < 1.3 * bs) {
        path.push({ l: q.l, bi: i }); ox = bx; oy = by; sc = bs; level++;
        // Still locked on: glide to the lamp nearest the middle of the new universe.
        if (lock) lock = { l: U.reduce((m, r) => (Math.hypot(r.gx, r.gy) < Math.hypot(m.gx, m.gy) ? r : m)).l, bi: null };
        break done;
      }
    }
  }
  // Climbing out: once this universe is small, the one around it takes over.
  if (sc < .55 * S) {
    const p = path.pop();
    if (p) {
      const B = bubbleAt(placed(p.l), p.l.blobs[p.bi]), sp = sc / B.s;
      ox -= sp * B.x; oy -= sp * B.y; sc = sp; level--; lock = null;
    }
    if (!path.length) path.push(invent());
  }
  // Never leave the screen empty: zoomed out, the cube drifts back to the middle;
  // lost in the dark, the camera locks onto the nearest lamp.
  if (!lock && !pts.size) {
    const k = Math.min(1, dt * 2.5) * (1 - ss(1, 1.6, sc / S));
    ox += (cx - ox) * k; oy += (cy - oy) * k;
  }
  emptyFor = drawn < 40 && !pts.size ? emptyFor + dt : 0;
  if (emptyFor > .35 && !lock) {
    const x0 = ox;
    lock = { l: U.reduce((m, r) => (Math.hypot(x0 + r.gx * sc - cx, oy + r.gy * sc - cy) < Math.hypot(x0 + m.gx * sc - cx, oy + m.gy * sc - cy) ? r : m)).l, bi: null };
    emptyFor = 0;
  }
}
requestAnimationFrame(frame);

// Controls: buttons, keys, wheel, pinch, drag and click.
const toggle = (id: string, get: () => boolean, set: (v: boolean) => void) => {
  const b = el(id, HTMLButtonElement), show = () => b.setAttribute("aria-pressed", String(get()));
  const flip = () => { set(!get()); show(); };
  b.addEventListener("click", flip); show();
  return flip;
};
const togSpin = toggle("spin", () => spin, (v) => { spin = v; });
const togDive = toggle("dive", () => dive, (v) => { dive = v; idle = 0; if (!v) lock = null; });
const togTrail = toggle("trail", () => trails, (v) => { trails = v; });
const mb = el("mode", HTMLButtonElement);
const setMode = (m: "tier" | "drift") => {
  // Into tiers from anywhere: glide back to the resting cube.
  if (m === "tier" && mode !== "tier") { const A = fNow(); go(() => A, fCube, null, -1, () => { at = "cube"; }); }
  else anim = null;
  mode = m; lock = null; pend = 0; pick = null; acc = 0; at = "cube";
  const lbl = mb.querySelector(".lbl");
  if (lbl) lbl.textContent = m === "tier" ? "Tiers" : "Free roam";
  mb.setAttribute("aria-label", m === "tier" ? "Mode: tiers. Switch to free roam" : "Mode: free roam. Switch to tiers");
};
const swapMode = () => setMode(mode === "tier" ? "drift" : "tier");
// In and out: a tier step, or in free roam a push of zoom (towards the focused lamp, if there is one).
const nudge = (d: number) => {
  cta.hidden = true;
  if (mode === "tier") return step(d);
  if (d > 0 && !lock) return focus(lampAt(CX, CY) ?? front());
  pend += d * .9;
};
el("in", HTMLButtonElement).addEventListener("click", () => nudge(1));
el("out", HTMLButtonElement).addEventListener("click", () => nudge(-1));
el("next", HTMLButtonElement).addEventListener("click", () => walk(1));
el("prev", HTMLButtonElement).addEventListener("click", () => walk(-1));
cta.addEventListener("click", () => { nudge(1); cv.focus(); });
mb.addEventListener("click", swapMode);
document.addEventListener("keydown", (e) => {
  if (e.target !== document.body && e.target !== cv) return;
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.code === "Space") { e.preventDefault(); togSpin(); }
  if (e.key === "d") togDive();
  if (e.key === "m") swapMode();
  if (e.key === "Tab" || e.key === "ArrowRight" || e.key === "ArrowLeft") { e.preventDefault(); walk(e.key === "ArrowLeft" || (e.key === "Tab" && e.shiftKey) ? -1 : 1); }
  if (e.key === "Enter" || e.key === "ArrowUp" || e.key === "+" || e.key === "=") { e.preventDefault(); nudge(1); }
  if (e.key === "ArrowDown" || e.key === "-" || e.key === "Backspace") { e.preventDefault(); nudge(-1); }
  // Escape lets go of the lamp, then hands Tab back to the controls.
  if (e.key === "Escape") { if (lock) lock = null; else el("in", HTMLButtonElement).focus(); }
});
cv.addEventListener("wheel", (e) => {
  e.preventDefault(); aim = { x: e.clientX, y: e.clientY };
  if (mode === "tier") {
    // A scroll gesture is one step; scrolling during a step is ignored, so it never runs away.
    if (anim) { acc = 0; return; }
    acc += e.deltaY;
    if (Math.abs(acc) > 60) { nudge(acc < 0 ? 1 : -1); acc = 0; }
    return;
  }
  if (lock) lock.goal = undefined;
  pend -= Math.max(-.12, Math.min(.12, e.deltaY * .0018)); cta.hidden = true;
}, { passive: false });
let pinch = 0, moved = 0;
const spread = () => { const [a, b] = [...pts.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
cv.addEventListener("pointerdown", (e) => { pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); moved = 0; if (pts.size === 2) pinch = spread(); });
cv.addEventListener("pointermove", (e) => {
  if (e.pointerType === "mouse") aim = { x: e.clientX, y: e.clientY };
  const o = pts.get(e.pointerId);
  if (!o) return;
  const n = { x: e.clientX, y: e.clientY }; pts.set(e.pointerId, n);
  if (pts.size === 2) {
    moved = Infinity;
    const d = spread(), [a, b] = [...pts.values()];
    aim = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    if (mode === "tier") { if (!anim && (d / pinch > 1.3 || d / pinch < .77)) { step(d > pinch ? 1 : -1); pinch = d; } }
    else { if (lock) lock.goal = undefined; pend += Math.log(d / pinch) * .3; pinch = d; }
  } else if (pts.size === 1 && ox !== null) {
    moved += Math.abs(n.x - o.x) + Math.abs(n.y - o.y);
    if (moved > 6 && mode === "drift") { lock = null; ox += n.x - o.x; oy += n.y - o.y; }
  }
});
const up = (e: PointerEvent) => {
  const was = pts.size;
  pts.delete(e.pointerId);
  if (e.type === "pointerup" && was === 1 && moved <= 6) tap(e.clientX, e.clientY);
};
cv.addEventListener("pointerup", up); cv.addEventListener("pointercancel", up);

// The Cmd+K menu: every control as a command a person types or an agent calls (WebMCP, window.__commands).
const run = (name: string, title: string, description: string, execute: () => unknown, keys?: string) => ({ name, title, description, execute, keys, group: "Hyperlamp" });
addCommands([
  run("hyperlamp_in", "Step in", "Step in: a tier step, or in free roam focus the lamp in the middle and zoom towards it.", () => nudge(1), "Enter"),
  run("hyperlamp_out", "Step out", "Step out: a tier step back, or in free roam zoom out.", () => nudge(-1), "Backspace"),
  run("hyperlamp_next", "Next lamp", "Focus the next lamp along the tesseract's edges.", () => walk(1), "Tab"),
  run("hyperlamp_prev", "Previous lamp", "Focus the previous lamp along the tesseract's edges.", () => walk(-1), "Shift+Tab"),
  run("hyperlamp_mode", "Free roam or tiers", "Switch between free roam and tier steps (cube, lamp, bubble).", swapMode, "M"),
  run("hyperlamp_auto", "Auto", "Turn the automatic dive on or off.", togDive, "D"),
  run("hyperlamp_spin", "Spin", "Turn the tesseract's spin on or off.", togSpin, "Space"),
  run("hyperlamp_trails", "Glow trails", "Turn glow trails on or off.", togTrail),
  {
    name: "hyperlamp_state", title: "Where am I", group: "Hyperlamp", annotations: { readOnlyHint: true },
    description: "Read the view: mode, tier, universe depth, and the focused lamp's number (1 to 512) or null.",
    execute: () => { const f = focused(); return { mode, tier: at, universe: level + 1, lamp: f ? lamps.indexOf(f) + 1 : null, lamps: lamps.length }; },
  },
]);
mountPalette({ button: true });
cv.focus();

// Draws one night on a canvas: water, rocks, buoys, the boat, then the fog with holes where there is light, then the
// bells, which the fog lets through. Reads the Night and never changes it.
import { DAWN, SIZE, type Night } from "./sim.ts";

export interface Ring { x: number; y: number; at: number; lit: boolean }
export interface View { left: number; top: number; scale: number; w: number; h: number }
export interface Scene { night: Night; rings: Ring[]; wake: { x: number; y: number; at: number }[]; now: number; calm: boolean }

const TAU = Math.PI * 2, FOG = 256;
/** A steady 0..1 for a pair of whole numbers: the same rock keeps its shape every frame. */
const hash = (a: number, b: number) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
const mix = (a: readonly number[], b: readonly number[], t: number, alpha = 1) => `rgba(${a.map((v, i) => Math.round(v + (b[i]! - v) * t)).join(",")},${alpha})`;

/** The square sea, as large as the window lets it be. The water goes on past its edge. */
export function viewOf(w: number, h: number): View {
  const top = 48, scale = Math.min(w, h - top) / SIZE;
  return { w, h, scale, left: (w - SIZE * scale) / 2, top: top + (h - top - SIZE * scale) / 2 };
}

export function drawer(canvas: HTMLCanvasElement) {
  const g = canvas.getContext("2d")!;
  const fog = new OffscreenCanvas(FOG, FOG), f = fog.getContext("2d")!;
  // One tile of soft puffs that wraps, drifted twice at two speeds.
  const puffs = new OffscreenCanvas(FOG, FOG), p = puffs.getContext("2d")!;
  for (let i = 0; i < 40; i++) {
    const x = hash(i, 1) * FOG, y = hash(i, 2) * FOG, r = 24 + hash(i, 3) * 46;
    for (const ox of [-FOG, 0, FOG]) for (const oy of [-FOG, 0, FOG]) {
      const s = p.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r);
      s.addColorStop(0, "rgba(168,196,204,.085)"); s.addColorStop(1, "rgba(168,196,204,0)");
      p.fillStyle = s; p.fillRect(x + ox - r, y + oy - r, r * 2, r * 2);
    }
  }
  const drifting = f.createPattern(puffs, "repeat")!;

  return (s: Scene) => {
    const dpr = Math.min(devicePixelRatio || 1, 2), w = canvas.clientWidth, h = canvas.clientHeight;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
    const v = viewOf(w, h), n = s.night, t = n.tick / DAWN, day = t * t, now = s.calm ? 0 : s.now;
    const toView = () => g.setTransform(dpr * v.scale, 0, 0, dpr * v.scale, dpr * v.left, dpr * v.top);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const sea = g.createLinearGradient(0, 0, 0, h);
    sea.addColorStop(0, mix([12, 34, 44], [196, 132, 104], day)); sea.addColorStop(.6, mix([10, 28, 38], [70, 104, 116], day)); sea.addColorStop(1, mix([7, 20, 29], [36, 70, 84], day));
    g.fillStyle = sea; g.fillRect(0, 0, w, h);
    toView();
    const near = (x: number, y: number) => Math.max(0, 1 - Math.hypot(x - n.x, y - n.y) / n.sight);

    // The shoals that close the sea in: the boat goes no further.
    g.strokeStyle = "rgba(226,214,178,.5)"; g.lineWidth = .5; g.setLineDash([2.4, 1.8]); g.strokeRect(0, 0, SIZE, SIZE); g.setLineDash([]);

    g.lineCap = "round"; g.lineWidth = .22;
    for (let i = 0; i < 150; i++) {
      const x = hash(i, 7) * SIZE, y = (hash(i, 8) * SIZE + now * (.5 + hash(i, 9))) % SIZE, len = 1 + hash(i, 10) * 2.4;
      g.strokeStyle = `rgba(255,214,150,${(.05 + near(x, y) * .3).toFixed(3)})`;
      g.beginPath(); g.moveTo(x - len, y); g.quadraticCurveTo(x, y - .5, x + len, y); g.stroke();
    }

    for (const k of s.wake) {
      const age = s.now - k.at;
      g.strokeStyle = `rgba(214,232,230,${Math.max(0, .26 * (1 - age / 2.2)).toFixed(3)})`; g.lineWidth = .3;
      g.beginPath(); g.arc(k.x, k.y, .7 + age * 1.3, 0, TAU); g.stroke();
    }

    n.rocks.forEach((r, i) => {
      const shape = (grow: number, dx = 0, dy = 0) => {
        g.beginPath();
        for (let a = 0; a < 11; a++) { const q = a / 11 * TAU, d = (r.r + grow) * (.88 + hash(i, a) * .14); g.lineTo(r.x + dx + Math.cos(q) * d, r.y + dy + Math.sin(q) * d); }
        g.closePath();
      };
      const foam = Math.sin(now * 1.3 + i) * .25;
      shape(1.1 + foam); g.fillStyle = "rgba(200,226,226,.16)"; g.fill();
      shape(.5); g.fillStyle = "rgba(210,232,230,.28)"; g.fill();
      shape(0); g.fillStyle = mix([27, 36, 42], [74, 72, 74], day); g.fill();
      const d = Math.hypot(n.x - r.x, n.y - r.y) || 1, lamp = near(r.x, r.y);
      g.save(); shape(0); g.clip();
      shape(-r.r * .25, (n.x - r.x) / d * r.r * .3, (n.y - r.y) / d * r.r * .3); g.fillStyle = `rgba(238,190,122,${(.08 + lamp * .5).toFixed(3)})`; g.fill();
      shape(-r.r * .5, (n.x - r.x) / d * r.r * .42, (n.y - r.y) / d * r.r * .42); g.fillStyle = `rgba(255,222,168,${(lamp * .4).toFixed(3)})`; g.fill();
      g.restore();
    });

    n.buoys.forEach((b, i) => {
      const bob = Math.sin(now * 2 + i * 2) * .15, lit = b.glow >= 1;
      if (lit) {
        const halo = g.createRadialGradient(b.x, b.y, 0, b.x, b.y, 11);
        halo.addColorStop(0, "rgba(255,196,96,.6)"); halo.addColorStop(1, "rgba(255,196,96,0)");
        g.fillStyle = halo; g.beginPath(); g.arc(b.x, b.y, 11, 0, TAU); g.fill();
      }
      g.fillStyle = "#1d1512"; g.beginPath(); g.arc(b.x, b.y + bob, 1.9, 0, TAU); g.fill();
      g.fillStyle = "#c4452f"; g.beginPath(); g.arc(b.x, b.y + bob, 1.6, 0, TAU); g.fill();
      g.fillStyle = "#efe6d2"; g.beginPath(); g.arc(b.x, b.y + bob, 1.05, 0, TAU); g.fill();
      g.fillStyle = lit ? "#ffcf74" : "#3a3f42"; g.beginPath(); g.arc(b.x, b.y + bob, .7, 0, TAU); g.fill();
      if (!lit && b.glow > .02) { g.strokeStyle = "#ffbf5e"; g.lineWidth = .6; g.beginPath(); g.arc(b.x, b.y, 3.2, -TAU / 4, -TAU / 4 + TAU * b.glow); g.stroke(); }
    });

    // The lantern's pool on the water, under the boat.
    const dark = n.phase === "dark", flick = s.calm ? 1 : 1 + Math.sin(s.now * 9) * .015 + Math.sin(s.now * 23) * .01;
    if (!dark) {
      const pool = g.createRadialGradient(n.x, n.y, 0, n.x, n.y, n.sight * .8 * flick);
      pool.addColorStop(0, "rgba(255,196,100,.42)"); pool.addColorStop(.4, "rgba(255,180,84,.16)"); pool.addColorStop(1, "rgba(255,180,84,0)");
      g.fillStyle = pool; g.beginPath(); g.arc(n.x, n.y, n.sight, 0, TAU); g.fill();
    }
    g.save(); g.translate(n.x, n.y); g.rotate(Math.atan2(n.hy, n.hx));
    if (n.safe > 0 && !s.calm) g.translate(Math.sin(s.now * 60) * n.safe * .2, 0);
    const hull = (k: number) => { g.beginPath(); g.moveTo(2.7 * k, 0); g.quadraticCurveTo(1.2 * k, 1.5 * k, -1.7 * k, 1.05 * k); g.quadraticCurveTo(-2.1 * k, 0, -1.7 * k, -1.05 * k); g.quadraticCurveTo(1.2 * k, -1.5 * k, 2.7 * k, 0); };
    hull(1.12); g.fillStyle = "#1a110b"; g.fill(); hull(1); g.fillStyle = "#9a6538"; g.fill(); hull(.72); g.fillStyle = "#543319"; g.fill();
    g.fillStyle = "#b98250"; g.fillRect(-.9, -.85, .45, 1.7); g.fillRect(.3, -.8, .4, 1.6);
    g.fillStyle = dark ? "#33383a" : "#fff0c4"; g.beginPath(); g.arc(1.45, 0, .5, 0, TAU); g.fill();
    g.restore();

    // The fog covers the window. Light cuts holes in it; it thins a little as the sky does.
    const across = Math.max(w, h) / v.scale, x0 = SIZE / 2 - across / 2, y0 = (h / 2 - v.top) / v.scale - across / 2, q = FOG / across;
    f.globalCompositeOperation = "copy"; f.fillStyle = mix([17, 34, 43], [142, 138, 136], day, .97 - day * .12); f.fillRect(0, 0, FOG, FOG);
    f.globalCompositeOperation = "source-over";
    for (const [sx, sy] of [[2.2, .9], [-1.3, 1.6]] as const) {
      drifting.setTransform(new DOMMatrix().translate(now * sx, now * sy));
      f.fillStyle = drifting; f.fillRect(0, 0, FOG, FOG);
    }
    f.globalCompositeOperation = "destination-out";
    const hole = (x: number, y: number, r: number, k: number) => {
      const c = f.createRadialGradient((x - x0) * q, (y - y0) * q, 0, (x - x0) * q, (y - y0) * q, r * q);
      c.addColorStop(0, `rgba(0,0,0,${k})`); c.addColorStop(.55, `rgba(0,0,0,${k * .9})`); c.addColorStop(1, "rgba(0,0,0,0)");
      f.fillStyle = c; f.beginPath(); f.arc((x - x0) * q, (y - y0) * q, r * q, 0, TAU); f.fill();
    };
    if (n.phase === "playing") hole(n.x, n.y, n.sight * flick, 1);
    else hole(SIZE / 2, SIZE / 2, SIZE, .75); // the night is over: show what was out there
    for (const b of n.buoys) if (b.glow >= 1) hole(b.x, b.y, 13, .95);
    g.imageSmoothingEnabled = true; g.drawImage(fog, x0, y0, across, across);

    for (const r of s.rings) {
      const age = s.now - r.at, k = 1 - age / 1.6;
      if (k <= 0) continue;
      g.strokeStyle = r.lit ? `rgba(255,205,120,${k.toFixed(3)})` : `rgba(233,226,207,${(k * .75).toFixed(3)})`; g.lineWidth = .4;
      for (const wide of r.lit ? [14, 9] : [7, 4]) { g.beginPath(); g.arc(r.x, r.y, .8 + age * wide, 0, TAU); g.stroke(); }
      if (!r.lit) { g.fillStyle = g.strokeStyle; g.beginPath(); g.arc(r.x, r.y, .7, 0, TAU); g.fill(); }
    }
  };
}

// The map as the Book draws it: ink on its own paper, at any scale. The land's edges come from the ground's owner grid
// (world.ts OWNER), wandered a little so no coast runs in steps of 200 m, and are kept as paths in metres, so the same
// line serves the scrap in the corner and the whole page zoomed in. The canvas is clear: the paper is the page under it.
// What moves (you, the stones, people) is drawn on top by view.ts.
import { mulberry32 } from "@rustybuns/util";
import { REGIONS } from "../regions.ts";
import { CITIES } from "./cities.ts";
import { LAKES } from "./landform.ts";
import { TRAILS, type Pt } from "./trail.ts";
import { COLS, OWNER, ownerAt, ROWS, STEP } from "./world.ts";

export const INK = "#2a1b10", BLOOD = "#7b1d14", PAPER = "#e6d3a6", OCHRE = "#8a6420", HUNT_INK = "#3d5634";
/** What a map shows: the world point in its middle, and how many metres one CSS pixel covers. */
export interface MapView { x: number; z: number; m: number }
interface Lines { areas: Map<number, Path2D>; coast: Path2D; borders: Path2D }

const nodeAt = (i: number, j: number) => (i < 0 || j < 0 || i >= COLS || j >= ROWS ? 0 : OWNER[j * COLS + i]!);
/** Ground squares with nobody else near: no line runs there, so they need no working out. */
let plain: Uint8Array | null = null;
const plainAt = (i: number, j: number) => {
  plain ??= Uint8Array.from({ length: COLS * ROWS }, (_, k) => {
    const x = k % COLS, y = (k - x) / COLS, n = nodeAt(x, y);
    for (let b = -1; b <= 2; b++) for (let a = -1; a <= 2; a++) if (nodeAt(x + a, y + b) !== n) return 0;
    return 1;
  });
  return i < 0 || j < 0 || i >= COLS || j >= ROWS ? 0 : plain[j * COLS + i]!;
};
const wander = (x: number, y: number) => Math.sin(x * 1.3 + y * 0.7) * 0.5 + Math.sin(x * 0.57 - y * 1.9) * 0.3 + Math.sin(x * 3.1 + y * 2.3) * 0.2;

/** How much of the point (x, z) each region holds, as [region, share] pairs (0 is the sea). */
function shares(x: number, z: number): [number, number][] {
  let u = x / STEP, v = z / STEP;
  const i0 = Math.floor(u), j0 = Math.floor(v);
  if (plainAt(i0, j0)) return [[nodeAt(i0, j0), 1]];
  const a = wander(u * 1.1, v * 1.1) * 0.45, b = wander(v * 1.2 + 9, u * 1.2) * 0.45;
  u += a; v += b;
  const i = Math.floor(u), j = Math.floor(v), f = u - i, q = v - j, out: [number, number][] = [];
  for (const [n, k] of [[nodeAt(i, j), (1 - f) * (1 - q)], [nodeAt(i + 1, j), f * (1 - q)], [nodeAt(i, j + 1), (1 - f) * q], [nodeAt(i + 1, j + 1), f * q]] as const) {
    const had = out.find((o) => o[0] === n);
    if (had) had[1] += k; else out.push([n, k]);
  }
  return out;
}
const leads = (s: readonly [number, number][]) => s.reduce((a, b) => (b[1] > a[1] ? b : a))[0];
/** Above 0 where region n holds the point, below where another does. */
const edge = (s: readonly [number, number][], n: number) => {
  let mine = 0, most = 0;
  for (const [k, w] of s) if (k === n) mine = w; else most = Math.max(most, w);
  return mine - most;
};

/** The land between two corners (metres) as paths, sampled every `step` metres (marching squares). */
export function linesOf(x0: number, z0: number, x1: number, z1: number, step: number): Lines {
  const nx = Math.ceil((x1 - x0) / step), nz = Math.ceil((z1 - z0) / step);
  const areas = new Map<number, Path2D>(), coast = new Path2D(), borders = new Path2D();
  const area = (n: number) => { let p = areas.get(n); if (!p) areas.set(n, p = new Path2D()); return p; };
  const row = (j: number) => Array.from({ length: nx + 1 }, (_, i) => shares(x0 + i * step, z0 + j * step));
  let top = row(0);
  for (let j = 0; j < nz; j++) {
    const low = row(j + 1), z = z0 + j * step;
    let run = -1, of = -1; // whole squares side by side go in as one box
    const flush = (i: number) => { if (run >= 0) area(of).rect(x0 + run * step, z, (i - run) * step, step); run = -1; };
    for (let i = 0; i < nx; i++) {
      const c = [top[i]!, top[i + 1]!, low[i + 1]!, low[i]!], own = c.map(leads), here = [...new Set(own)];
      if (here.length === 1) { if (of !== here[0] || run < 0) { flush(i); run = i; of = here[0]!; } continue; }
      flush(i);
      const x = x0 + i * step, at: [number, number][] = [[x, z], [x + step, z], [x + step, z + step], [x, z + step]];
      const drawn = here.includes(0) ? 0 : -1, lands = here.filter((n) => n > 0).sort((a, b) => a - b);
      for (const n of here) {
        const e = c.map((s) => edge(s, n)), poly: [number, number][] = [], cuts: [number, number][] = [];
        for (let k = 0; k < 4; k++) {
          const l = (k + 1) % 4, p = at[k]!, q = at[l]!;
          if (e[k]! > 0) poly.push(p);
          if (e[k]! > 0 !== e[l]! > 0) { const t = e[k]! / (e[k]! - e[l]!), cut: [number, number] = [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]; poly.push(cut); cuts.push(cut); }
        }
        if (poly.length > 2) { const p = area(n); poly.forEach(([a, b], k) => (k ? p.lineTo(a, b) : p.moveTo(a, b))); p.closePath(); }
        // each line once: the sea's edge is the coast, and of two regions the lower number draws the border
        const line = n === drawn ? coast : n > 0 && lands.length > 1 && n !== lands.at(-1) ? borders : null;
        if (line) for (let k = 0; k + 1 < cuts.length; k += 2) { line.moveTo(...cuts[k]!); line.lineTo(...cuts[k + 1]!); }
      }
    }
    flush(nx);
    top = low;
  }
  return { areas, coast, borders };
}

/** The middle of each region's land, where its name goes. */
const MIDDLES = () => {
  const sum = new Map<number, [number, number, number]>();
  for (let k = 0; k < OWNER.length; k += 3) { const n = OWNER[k]!; if (!n) continue; const s = sum.get(n) ?? [0, 0, 0]; s[0] += k % COLS; s[1] += Math.floor(k / COLS); s[2]++; sum.set(n, s); }
  return new Map([...sum].map(([n, [x, z, k]]) => [n, { x: (x / k) * STEP, z: (z / k) * STEP }]));
};

export interface MapState { region: number; open: ReadonlySet<number>; /** Fog cells walked, painted once into a small picture that covers the world. */ walked: CanvasImageSource; size: { w: number; h: number } }

export function inkMap() {
  let world: Lines | null = null, middles: ReturnType<typeof MIDDLES> | null = null;
  let near: { lines: Lines; x0: number; z0: number; x1: number; z1: number; step: number } | null = null;
  function nearLines(v: MapView, w: number, h: number): Lines {
    const hw = (w * v.m) / 2, hh = (h * v.m) / 2, step = 25 * 2 ** Math.round(Math.log2(Math.max(1, (w * v.m) / 1300)));
    if (!near || near.step !== step || v.x - hw < near.x0 || v.x + hw > near.x1 || v.z - hh < near.z0 || v.z + hh > near.z1) {
      const x0 = v.x - hw * 1.6, x1 = v.x + hw * 1.6, z0 = v.z - hh * 1.6, z1 = v.z + hh * 1.6;
      near = { lines: linesOf(x0, z0, x1, z1, step), x0, x1, z0, z1, step };
    }
    return near.lines;
  }
  const name = (ctx: CanvasRenderingContext2D, line: string, x: number, y: number, font: string, colour: string) => {
    ctx.font = font; ctx.lineJoin = "round"; ctx.lineWidth = 4; ctx.strokeStyle = PAPER; ctx.strokeText(line, x, y); ctx.fillStyle = colour; ctx.fillText(line, x, y);
  };
  return {
    /** The land, the trails and (on the whole page) the regions' names, on a w x h CSS pixel map. */
    draw(ctx: CanvasRenderingContext2D, w: number, h: number, v: MapView, s: MapState, whole: boolean) {
      const px = (p: Pt) => ({ x: (p.x - v.x) / v.m + w / 2, y: (p.z - v.z) / v.m + h / 2 });
      const l = whole ? (world ??= linesOf(0, 0, s.size.w, s.size.h, STEP)) : nearLines(v, w, h);
      ctx.save();
      ctx.translate(w / 2, h / 2); ctx.scale(1 / v.m, 1 / v.m); ctx.translate(-v.x, -v.z);
      const sea = l.areas.get(0), mine = l.areas.get(s.region);
      if (sea) { ctx.fillStyle = "rgba(70, 92, 96, 0.2)"; ctx.fill(sea); }
      if (whole) {
        ctx.fillStyle = "rgba(138, 100, 32, 0.13)";
        for (const n of s.open) { const a = l.areas.get(n); if (a) ctx.fill(a); }
        if (mine) { ctx.fillStyle = "rgba(138, 100, 32, 0.2)"; ctx.fill(mine); }
      }
      ctx.fillStyle = "rgba(70, 92, 96, 0.24)"; ctx.strokeStyle = INK; ctx.lineWidth = 1.2 * v.m;
      for (const k of LAKES) if (k.r > 4 * v.m && Math.abs(k.x - v.x) < k.r + w * v.m && Math.abs(k.z - v.z) < k.r + h * v.m) { ctx.beginPath(); ctx.arc(k.x, k.z, k.r, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
      ctx.imageSmoothingEnabled = true; ctx.globalAlpha = whole ? 0.5 : 0.35; ctx.drawImage(s.walked, 0, 0, s.size.w, s.size.h); ctx.globalAlpha = 1;
      ctx.lineCap = ctx.lineJoin = "round"; ctx.strokeStyle = INK;
      ctx.globalAlpha = 0.45; ctx.lineWidth = 1.2 * v.m; ctx.stroke(l.borders);
      ctx.globalAlpha = 0.9; ctx.lineWidth = (whole ? 1.8 : 1.6) * v.m; ctx.stroke(l.coast);
      ctx.restore();
      if (!whole) this.trees(ctx, w, h, v);
      ctx.strokeStyle = INK; ctx.lineCap = "round";
      for (const [n, t] of TRAILS) {
        if (whole ? !s.open.has(n) : n !== s.region) continue;
        ctx.globalAlpha = whole ? 0.65 : 0.95; ctx.lineWidth = whole ? 1.4 : 2; ctx.setLineDash(whole ? [5, 4] : [6, 5]);
        ctx.beginPath(); t.pts.forEach((p, i) => { const q = px(p); if (i) ctx.lineTo(q.x, q.y); else ctx.moveTo(q.x, q.y); }); ctx.stroke();
      }
      ctx.setLineDash([]); ctx.globalAlpha = 1;
      if (!whole) return;
      const size = Math.min(34, Math.max(12, 770 / v.m));
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      middles ??= MIDDLES();
      for (const g of REGIONS) { // the ones with a trail are written in; the rest of the page is still blank
        const c = middles.get(g.n);
        if (!c || !(TRAILS.has(g.n) || s.open.has(g.n))) continue;
        const at = px(c), rows: string[] = [];
        if (at.x < -200 || at.x > w + 200 || at.y < -80 || at.y > h + 80) continue;
        for (const word of g.name.split(" ")) { const last = rows.at(-1); if (last && `${last} ${word}`.length <= 12) rows[rows.length - 1] = `${last} ${word}`; else rows.push(word); }
        ctx.globalAlpha = s.open.has(g.n) ? 1 : 0.7;
        rows.forEach((r, i) => name(ctx, r, at.x, at.y + (i - (rows.length - 1) / 2) * size, `600 ${size}px "Grenze Gotisch", Georgia, serif`, INK));
      }
      ctx.globalAlpha = 1;
    },
    /** Small pines over the near ground, always the same ones, clear of the trail. */
    trees(ctx: CanvasRenderingContext2D, w: number, h: number, v: MapView) {
      const cell = 24 * 1.6 * 2 ** Math.round(Math.log2(Math.max(1, v.m / 1.6))), hw = (w * v.m) / 2, hh = (h * v.m) / 2, trails = [...TRAILS.values()].flatMap((t) => t.pts).filter((p) => Math.abs(p.x - v.x) < hw + cell * 2 && Math.abs(p.z - v.z) < hh + cell * 2);
      ctx.strokeStyle = INK; ctx.globalAlpha = 0.42; ctx.lineWidth = 1; ctx.beginPath();
      for (let j = Math.floor((v.z - hh) / cell); j <= (v.z + hh) / cell; j++) for (let i = Math.floor((v.x - hw) / cell); i <= (v.x + hw) / cell; i++) {
        const r = mulberry32((i * 73856093) ^ (j * 19349663)), x = (i + r()) * cell, z = (j + r()) * cell;
        if (r() > 0.42 || !ownerAt(x, z) || trails.some((p) => Math.hypot(p.x - x, p.z - z) < cell * 0.8)) continue;
        const a = (x - v.x) / v.m + w / 2, b = (z - v.z) / v.m + h / 2;
        ctx.moveTo(a - 3, b + 2); ctx.lineTo(a, b - 5); ctx.lineTo(a + 3, b + 2); ctx.moveTo(a, b + 2); ctx.lineTo(a, b + 4.5);
      }
      ctx.stroke(); ctx.globalAlpha = 1;
    },
    /** The names of the places by you: the stone you are bound for in red, the city in ink. */
    names(ctx: CanvasRenderingContext2D, w: number, h: number, v: MapView, next: { at: Pt; name: string } | null) {
      const rows = [...[...CITIES.values()].map((c) => ({ at: c.door as Pt, name: c.name, colour: INK })), ...(next ? [{ ...next, colour: BLOOD }] : [])];
      ctx.textBaseline = "alphabetic";
      for (const r of rows) {
        const x = (r.at.x - v.x) / v.m + w / 2, y = (r.at.z - v.z) / v.m + h / 2;
        if (x < 4 || y < 4 || x > w - 4 || y > h - 4) continue;
        const font = `italic 21px Fondamento, cursive`; ctx.font = font;
        const wide = ctx.measureText(r.name).width, left = x + 14 + wide > w - 6;
        ctx.textAlign = "left";
        name(ctx, r.name, Math.max(6, left ? x - wide - 14 : x + 14), Math.max(20, y - 8), font, r.colour);
      }
    },
  };
}

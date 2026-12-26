// The minimap: the whole battle in a corner, drawn in 2D from the sim (and in the theater, the fog). Your ships and
// wings, the Liberation ones your sensors see, the planet, the strongpoints by owner, the wells, and the patch the
// camera sees with a tick on the side that is up on screen. A click or drag on it moves the view there; the page turns
// a right-click into an order at that point.
import { sees as canSee, type World } from "../sim/world.ts";
import type { Blind, Fog } from "./fog.ts";
import { mapGround } from "./ground.ts";

/** A patch of the table: its middle and half-sizes. */
export interface Box { x: number; z: number; hw: number; hd: number }

const seen = new WeakMap<World, Box>();
/** The part of the table a battle is fought on: the theater's own edges, else everything in it (the planet, every hull
 *  and wing) with a margin. It only grows, so the minimap and the furthest zoom don't twitch as ships move. */
export function mapBounds(w: World): Box {
  const f = w.field;
  if (f) return { x: 0, z: 0, hw: f.wide, hd: f.deep };
  const p = w.planet;
  let x0 = p.x - p.r, x1 = p.x + p.r, z0 = p.z - p.r, z1 = p.z + p.r;
  const take = (x: number, z: number) => { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); };
  for (const s of w.ships) if (!s.dead) take(s.x, s.z);
  for (const g of w.wings) if (g.state === "out") take(g.x, g.z);
  if (w.ground?.exits) for (const e of Object.values(w.ground.exits)) take(e.x, e.z);
  for (const a of w.ground?.anomalies ?? []) take(a.x, a.z);
  const old = seen.get(w);
  if (old) { take(old.x - old.hw, old.z - old.hd); take(old.x + old.hw, old.z + old.hd); }
  const pad = 0.08 * Math.max(x1 - x0, z1 - z0) + 300;
  const b = old && x0 >= old.x - old.hw && x1 <= old.x + old.hw && z0 >= old.z - old.hd && z1 <= old.z + old.hd ? old : { x: (x0 + x1) / 2, z: (z0 + z1) / 2, hw: (x1 - x0) / 2 + pad, hd: (z1 - z0) / 2 + pad };
  seen.set(w, b);
  return b;
}

export class Minimap {
  private cx: CanvasRenderingContext2D;
  constructor(readonly canvas: HTMLCanvasElement) { this.cx = canvas.getContext("2d")!; }

  /** The battle's box widened to the minimap's shape, so nothing on it is stretched. */
  private frame(w: World): Box {
    const b = mapBounds(w), r = this.canvas.getBoundingClientRect(), a = r.width / Math.max(1, r.height);
    return b.hw / b.hd > a ? { ...b, hd: b.hw / a } : { ...b, hw: b.hd * a };
  }

  /** The sim point under a pixel of the minimap (CSS pixels from its top-left). */
  toSim(w: World, px: number, py: number) {
    const b = this.frame(w), r = this.canvas.getBoundingClientRect();
    return { x: b.x - b.hw + (px / Math.max(1, r.width)) * 2 * b.hw, z: b.z - b.hd + (py / Math.max(1, r.height)) * 2 * b.hd };
  }

  /** `view`: the four table corners the camera sees, top-left first, clockwise. */
  draw(w: World, fog: Fog | null, sel: Set<number>, target: number, view: { x: number; z: number }[] | null, ghosts?: Map<number, { x: number; z: number }>, blind: Blind[] = []) {
    const f = w.field;
    const c = this.cx, cv = this.canvas, dpr = Math.min(2, devicePixelRatio);
    const bw = Math.round(cv.clientWidth * dpr), bh = Math.round(cv.clientHeight * dpr);
    if (!bw || !bh) return;
    if (cv.width !== bw || cv.height !== bh) { cv.width = bw; cv.height = bh; }
    const W = cv.width, H = cv.height, b = this.frame(w);
    const u = (x: number) => ((x - b.x + b.hw) / (2 * b.hw)) * W, v = (z: number) => ((z - b.z + b.hd) / (2 * b.hd)) * H, k = (r: number) => (r / (2 * b.hw)) * W;
    const dot = (x: number, z: number, r: number, color: string) => { c.fillStyle = color; c.beginPath(); c.arc(u(x), v(z), r * dpr, 0, Math.PI * 2); c.fill(); };
    c.fillStyle = "#020b12"; c.fillRect(0, 0, W, H);
    const sees = (id: number) => canSee(w, "navy", id);
    if (f) {
      for (const g of f.wells) {
        c.strokeStyle = g.kind === "rift" ? "rgba(150,110,255,0.35)" : "rgba(60,140,190,0.3)"; c.lineWidth = dpr;
        c.beginPath(); c.arc(u(g.x), v(g.z), k(g.r), 0, Math.PI * 2); c.stroke();
        if (g.core) { c.fillStyle = g.kind === "star" ? "#ffb050" : "#3a6a8a"; c.beginPath(); c.arc(u(g.x), v(g.z), Math.max(2 * dpr, k(g.core)), 0, Math.PI * 2); c.fill(); }
      }
      if (fog) c.drawImage(fog.canvas, u(-f.wide), v(-f.deep), k(2 * f.wide), (2 * f.deep / (2 * b.hd)) * H);
      for (const p of f.points) {
        const s = 5 * dpr, x = u(p.x), y = v(p.z);
        c.fillStyle = p.owner === "navy" ? "#63e6ff" : p.owner === "rim" ? "#ff9a4d" : "#8a96a3";
        c.beginPath(); c.moveTo(x, y - s); c.lineTo(x + s, y); c.lineTo(x, y + s); c.lineTo(x - s, y); c.closePath(); c.fill();
      }
      for (const m of f.mines) if (sees(m.id)) dot(m.x, m.z, 1.2, "#ff7a2a");
    } else {
      // A battle: the planet it is fought over.
      c.fillStyle = "#3a6a8a"; c.beginPath(); c.arc(u(w.planet.x), v(w.planet.z), Math.max(3 * dpr, k(w.planet.r)), 0, Math.PI * 2); c.fill();
      mapGround(c, w, blind, u, v, k, dpr);
    }
    dot(w.lane.x, w.lane.z, 4, "rgba(140,120,230,0.6)");
    const goal = w.goal?.escort;
    if (goal) { c.strokeStyle = "#7dffb0"; c.lineWidth = 1.5 * dpr; c.beginPath(); c.arc(u(goal.x), v(goal.z), 5 * dpr, 0, Math.PI * 2); c.stroke(); }
    for (const g of w.wings) {
      if (g.state !== "out" || !g.craft.some((cr) => !cr.dead)) continue;
      if (g.side === "rim" && !sees(g.id)) continue;
      dot(g.x, g.z, 1.6, g.side === "navy" ? (sel.has(g.id) ? "#ffffff" : "#9fd8ff") : "#ffb070");
    }
    for (const s of w.ships) {
      if (s.dead || (s.side === "rim" && !sees(s.id))) continue;
      const r = s.kind === "destroyer" || s.kind === "dreadnought" || s.kind === "bulwark" || s.kind === "station" ? 3.4 : 2.4;
      dot(s.x, s.z, r, s.side === "navy" ? (sel.has(s.id) ? "#ffffff" : "#63e6ff") : s.id === target ? "#ff5a4a" : "#ff9a4d");
    }
    // Last-known positions of Lumidian hulls your sensors lost: hollow rings.
    for (const [id, g] of ghosts ?? []) if (!sees(id)) { c.strokeStyle = "rgba(255,154,77,0.55)"; c.lineWidth = dpr; c.beginPath(); c.arc(u(g.x), v(g.z), 3 * dpr, 0, Math.PI * 2); c.stroke(); }
    if (view) {
      c.strokeStyle = "rgba(240,246,255,0.8)"; c.lineWidth = dpr;
      c.beginPath(); view.forEach((p, i) => (i ? c.lineTo(u(p.x), v(p.z)) : c.moveTo(u(p.x), v(p.z)))); c.closePath(); c.stroke();
      // Which way is up on screen: a tick out from the middle of the view's top edge.
      const [a, b2] = view, mx = (u(a.x) + u(b2.x)) / 2, my = (v(a.z) + v(b2.z)) / 2;
      const cx = view.reduce((s, p) => s + u(p.x), 0) / 4, cy = view.reduce((s, p) => s + v(p.z), 0) / 4;
      const d = Math.max(1, Math.hypot(mx - cx, my - cy)), ox = (mx - cx) / d, oy = (my - cy) / d, t = 6 * dpr;
      c.fillStyle = "rgba(240,246,255,0.9)"; c.beginPath();
      c.moveTo(mx + ox * t, my + oy * t); c.lineTo(mx - oy * t * 0.6, my + ox * t * 0.6); c.lineTo(mx + oy * t * 0.6, my - ox * t * 0.6); c.closePath(); c.fill();
    }
  }
}

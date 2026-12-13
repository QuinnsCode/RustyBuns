// A planned rack's front, drawn on a canvas at true scale (WALL.md, Planning a rack): the case's cheeks and rails, each
// module's panel as wall-panels.ts lays it out (its knobs, jacks and labels where the board puts them), blanks in
// brushed aluminium, and the cables. The builder's demo wall draws its thumbnails with it, and the studio's Eurorack
// wall (src/studio/eurorack-wall.ts) lays it on its cases. Layout in mm comes from `rackBox`, the one both use.
import { PANELS } from "../../circuits/wall-panels.ts";
import { HP, PANEL_H, ROW_PITCH, type Rack, caseDef, moduleDef, panelWidth } from "../wall/eurorack.ts";

/** A case's cheek (each side) and its frame (top and bottom), mm. */
export const CHEEK = 12, FRAME = 8;

/** The case's outside size and where things stand in it, mm from its top left. */
export function rackBox(r: Rack) {
  const c = caseDef(r.case), w = c.hp * HP + 2 * CHEEK, h = c.rows * ROW_PITCH + 2 * FRAME;
  const rowTop = (row: number) => FRAME + row * ROW_PITCH + (ROW_PITCH - PANEL_H) / 2;
  const left = (at: number) => CHEEK + at * HP;
  return { c, w, h, rowTop, left };
}

/** Where a jack's or knob's middle stands on the rack, mm from its top left (`x`, `y` from the panel's middle, y up). */
export function partAt(r: Rack, id: string, x: number, y: number): [number, number] | null {
  const m = r.modules.find((q) => q.id === id), d = m && moduleDef(m.kind);
  if (!m || !d) return null;
  const b = rackBox(r);
  return [b.left(m.at) + panelWidth(d.hp) / 2 + x, b.rowTop(m.row) + PANEL_H / 2 - y];
}

/** A jack's middle on the rack, mm, or null. */
export function jackAt(r: Rack, id: string, jack: string): [number, number] | null {
  const m = r.modules.find((q) => q.id === id), j = m && PANELS.find((p) => p.id === m.kind)?.jacks.find((q) => q.name === jack);
  return j ? partAt(r, id, j.x, j.y) : null;
}

/** The cables' colours, in turn. */
export const CABLE_COLORS = ["#e8b33c", "#d9534f", "#3fa7d6", "#7cc36e", "#c77dff", "#f28c38"] as const;

/** Draws the rack's front on `g` at `px` pixels a millimetre, its top left at (0, 0). */
export function drawRack(g: CanvasRenderingContext2D, r: Rack, px: number) {
  const b = rackBox(r);
  g.save();
  g.scale(px, px);
  // the case: wooden cheeks and frame, the bus's dark well behind the rows
  g.fillStyle = "#6b4a2e"; g.fillRect(0, 0, b.w, b.h);
  g.fillStyle = "#121315"; g.fillRect(CHEEK, FRAME, b.w - 2 * CHEEK, b.h - 2 * FRAME);
  for (let row = 0; row < b.c.rows; row++) {
    const top = b.rowTop(row);
    // the rails, top and bottom of the row, where the screws go
    g.fillStyle = "#b9bdc3";
    for (const y of [top - 1, top + PANEL_H - 9]) g.fillRect(CHEEK, y, b.w - 2 * CHEEK, 10);
    g.fillStyle = "#8d9197";
    for (let hp = 0; hp <= b.c.hp; hp++) g.fillRect(CHEEK + hp * HP - 0.15, top + 1, 0.3, hp % 4 ? 1.5 : 3);
  }
  for (const m of r.modules) {
    const d = moduleDef(m.kind);
    if (!d || m.row >= b.c.rows) continue;
    const x0 = b.left(m.at), y0 = b.rowTop(m.row), w = panelWidth(d.hp), p = PANELS.find((q) => q.id === m.kind);
    g.fillStyle = p ? "#1d1f22" : "#c9ccd0";
    g.fillRect(x0, y0, w, PANEL_H);
    g.strokeStyle = "#00000055"; g.lineWidth = 0.3; g.strokeRect(x0, y0, w, PANEL_H);
    // rail screws
    g.fillStyle = "#9aa0a6";
    for (const sx of [7.5, ...(d.hp >= 10 ? [7.5 + (d.hp - 3) * HP] : [])]) for (const sy of [3, PANEL_H - 3]) if (sx < w) { g.beginPath(); g.arc(x0 + sx, y0 + sy, 1.4, 0, 7); g.fill(); }
    if (!p) continue;
    g.fillStyle = "#f4f1ec"; g.textAlign = "center"; g.textBaseline = "middle";
    g.font = "700 3.6px system-ui, sans-serif";
    g.fillText(p.name, x0 + w / 2, y0 + 9, w - 2);
    const cx = (x: number) => x0 + w / 2 + x, cy = (y: number) => y0 + PANEL_H / 2 - y;
    g.font = "500 2.3px system-ui, sans-serif";
    for (const k of p.knobs) {
      const v = m.knobs[k.name] ?? k.dflt, a = ((-135 + 270 * v) * Math.PI) / 180;
      g.fillStyle = "#0b0c0d"; g.beginPath(); g.arc(cx(k.x), cy(k.y), 5, 0, 7); g.fill();
      g.strokeStyle = "#f4f1ec"; g.lineWidth = 0.7; g.beginPath(); g.moveTo(cx(k.x), cy(k.y)); g.lineTo(cx(k.x) + 4.2 * Math.sin(a), cy(k.y) - 4.2 * Math.cos(a)); g.stroke();
      g.fillStyle = "#c9ccd0"; g.fillText(k.label, cx(k.x), cy(k.y) + 7.2, 14);
    }
    for (const j of p.jacks) {
      if (j.dir === "out") { g.fillStyle = "#e9e6df"; g.fillRect(cx(j.x) - 5, cy(j.y) - 8.6, 10, 13.4); }
      g.fillStyle = "#b9bdc3"; g.beginPath(); g.arc(cx(j.x), cy(j.y), 3.6, 0, 7); g.fill();
      g.fillStyle = "#050505"; g.beginPath(); g.arc(cx(j.x), cy(j.y), 1.9, 0, 7); g.fill();
      g.fillStyle = j.dir === "out" ? "#1d1f22" : "#c9ccd0"; g.fillText(j.label, cx(j.x), cy(j.y) - 6, 10);
    }
  }
  // the cables, sagging between their jacks
  g.lineCap = "round";
  r.cables.forEach((c, i) => {
    const a = jackAt(r, c.from[0], c.from[1]), z = jackAt(r, c.to[0], c.to[1]);
    if (!a || !z) return;
    g.strokeStyle = CABLE_COLORS[i % CABLE_COLORS.length]; g.lineWidth = 2;
    g.beginPath(); g.moveTo(a[0], a[1]);
    g.quadraticCurveTo((a[0] + z[0]) / 2, Math.max(a[1], z[1]) + 12 + Math.abs(a[0] - z[0]) * 0.15, z[0], z[1]); g.stroke();
  });
  g.restore();
}

/** The rack's front as a canvas, `px` pixels a millimetre. */
export function rackCanvas(r: Rack, px: number): HTMLCanvasElement {
  const b = rackBox(r), c = document.createElement("canvas");
  c.width = Math.ceil(b.w * px); c.height = Math.ceil(b.h * px);
  const g = c.getContext("2d");
  if (g) drawRack(g, r, px);
  return c;
}

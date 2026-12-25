// The ground on the table and the minimap: each side's lane exit, the mine belts with the safe paths you know, the
// moons, and the blind spots behind them. It only reads `World.ground`. A path you haven't found is not drawn: its
// mines look like the rest of the belt.
import * as THREE from "three";
import type { Side } from "../names.ts";
import { EXIT, frame, inBelt, type Belt } from "../sim/ground.ts";
import type { World } from "../sim/world.ts";
import { planetTexture } from "./models.ts";
import { mapAnomalies } from "./anomalies.ts";
import { blindSpots, type Blind } from "./fog.ts";

const TINT: Record<Side, number> = { navy: 0x63e6ff, rim: 0xff9a4d };
const SAFE = 0x7dffb0;
/** A blind spot is tinted for who can hide in it. */
const SHADE: Record<Side, { color: number; css: string; opacity: number }> = { navy: { color: 0x4a90ff, css: "rgba(74,144,255,0.35)", opacity: 0.22 }, rim: { color: 0xff7a2a, css: "rgba(255,122,42,0.28)", opacity: 0.16 } };
/** Mines drawn this far apart, each nudged off the grid. */
const STEP = 230;

const known = (b: Belt) => b.paths.filter((p) => p.known.navy);
/** The mines to draw: all through the belt, but for the paths you know. */
function minesOf(b: Belt) {
  const f = frame(b), out: number[] = [];
  const nudge = (n: number) => { const v = Math.sin(n * 127.1) * 43758.5; return (v - Math.floor(v) - 0.5) * STEP * 0.8; };
  let n = 0;
  for (let p = STEP / 2; p < f.len; p += STEP) for (let q = -b.half + STEP / 2; q < b.half; q += STEP) {
    const at = f.from(p + nudge(++n), q + nudge(n + 0.5)), where = inBelt(b, at);
    if (typeof where === "object" && where.known.navy) continue;
    out.push(at.x, 6, at.z);
  }
  return out;
}

export class GroundView {
  private group = new THREE.Group();
  private built = "";
  private of: World | null = null;
  private moons: THREE.Mesh[] = [];
  private swirls: THREE.Object3D[] = [];
  private fans: Record<Side, THREE.Mesh>;
  private blindAt = -1;
  /** The blind spots drawn now, refreshed a few times a second; the minimap draws the same ones. */
  blind: Blind[] = [];

  constructor(scene: THREE.Scene, private seed: number) {
    const fan = (side: Side) => {
      const m = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: SHADE[side].color, transparent: true, opacity: SHADE[side].opacity, depthWrite: false, side: THREE.DoubleSide }));
      m.frustumCulled = false; m.renderOrder = 1; scene.add(m);
      return m;
    };
    this.fans = { navy: fan("navy"), rim: fan("rim") };
    scene.add(this.group);
  }

  private clear() {
    this.group.traverse((o) => {
      if (!(o instanceof THREE.Mesh || o instanceof THREE.Points || o instanceof THREE.LineSegments)) return;
      o.geometry.dispose();
      for (const m of [o.material].flat()) { if (m instanceof THREE.MeshStandardMaterial) m.map?.dispose(); m.dispose(); }
    });
    this.group.clear(); this.moons = []; this.swirls = [];
  }

  private build(w: World) {
    const g = w.ground;
    this.clear();
    if (!g) return;
    const lines = (pts: number[], color: number, opacity: number) => this.group.add(new THREE.LineSegments(new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(pts, 3)), new THREE.LineBasicMaterial({ color, transparent: true, opacity, depthWrite: false })));
    const exits = g.exits;
    if (exits) for (const side of ["navy", "rim"] as const) {
      const flat = (inner: number, outer: number, from: number, arc: number, opacity: number) => {
        const m = new THREE.Mesh(new THREE.RingGeometry(inner, outer, 64, 1, from, arc).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: TINT[side], transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide }));
        m.position.set(exits[side].x, 4, exits[side].z); this.group.add(m);
        return m;
      };
      flat(EXIT.r * 0.95, EXIT.r, 0, Math.PI * 2, 0.8);
      flat(0, EXIT.r * 0.95, 0, Math.PI * 2, 0.07);
      // Three arms turning inside the ring: a mouth, not a zone.
      for (let i = 0; i < 3; i++) this.swirls.push(flat(EXIT.r * (0.3 + i * 0.2), EXIT.r * (0.35 + i * 0.2), i * 2, 2.6, 0.6));
    }
    for (const b of g.belts) {
      const f = frame(b), c = TINT[b.side], pts: number[] = [], safe: number[] = [];
      const seg = (to: number[], p0: number, q0: number, p1: number, q1: number) => { const a = f.from(p0, q0), z = f.from(p1, q1); to.push(a.x, 5, a.z, z.x, 5, z.z); };
      this.group.add(new THREE.Points(new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(minesOf(b), 3)), new THREE.PointsMaterial({ color: c, size: 3.5, sizeAttenuation: false, depthWrite: false })));
      const band = new THREE.Mesh(new THREE.PlaneGeometry(f.len, b.half * 2).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.09, depthWrite: false, side: THREE.DoubleSide }));
      const mid = f.from(f.len / 2, 0);
      band.position.set(mid.x, 2, mid.z); band.rotation.y = -Math.atan2(b.b.z - b.a.z, b.b.x - b.a.x); this.group.add(band);
      seg(pts, 0, -b.half, f.len, -b.half); seg(pts, 0, b.half, f.len, b.half); seg(pts, 0, -b.half, 0, b.half); seg(pts, f.len, -b.half, f.len, b.half);
      lines(pts, c, 0.5);
      for (const p of known(b)) {
        const at = p.at * f.len, out = b.half * 1.6;
        for (const s of [-1, 1]) seg(safe, at + s * p.half, -out, at + s * p.half, out);
        for (const q of [-0.8, 0, 0.8]) for (const s of [-1, 1]) seg(safe, at + s * p.half * 0.35, q * b.half - 120, at, q * b.half + 120);
      }
      if (safe.length) lines(safe, SAFE, 0.95);
    }
    g.bodies.forEach((b, i) => {
      const m = new THREE.Mesh(new THREE.SphereGeometry(b.r, 40, 24), new THREE.MeshStandardMaterial({ map: planetTexture(this.seed + 17 + i * 31), roughness: 1 }));
      m.position.set(b.x, -b.r * 0.4, b.z); this.moons.push(m); this.group.add(m);
    });
  }

  draw(w: World, now: number, holo: boolean) {
    const key = w.ground ? w.ground.belts.flatMap((b) => b.paths.map((p) => (p.known.navy ? 1 : 0))).join("") : "none";
    if (this.of !== w || this.built !== key) { this.build(w); this.of = w; this.built = key; this.blindAt = -1; }
    for (const m of this.moons) { m.rotation.y = now * 0.01; if (m.material instanceof THREE.MeshStandardMaterial) m.material.wireframe = holo; }
    this.swirls.forEach((s, i) => { s.rotation.y = now * (0.5 - i % 3 * 0.12); });
    if (this.blindAt >= 0 && now - this.blindAt < 0.25) return;
    this.blindAt = now;
    this.blind = blindSpots(w);
    for (const side of ["navy", "rim"] as const) {
      const pos: number[] = [];
      for (const b of this.blind) if (b.side === side) b.rim.forEach((p, i) => {
        const n = b.rim[(i + 1) % b.rim.length];
        if (p.out <= b.r && n.out <= b.r) return;
        const at = (a: number, r: number) => [b.x + Math.cos(a) * r, 3, b.z + Math.sin(a) * r];
        pos.push(...at(p.a, b.r), ...at(p.a, p.out), ...at(n.a, n.out), ...at(p.a, b.r), ...at(n.a, n.out), ...at(n.a, b.r));
      });
      const old = this.fans[side].geometry;
      this.fans[side].geometry = new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
      old.dispose();
    }
  }
}

/** The same ground on the minimap: `u`, `v` and `k` turn a sim point and length into canvas pixels. */
export function mapGround(c: CanvasRenderingContext2D, w: World, blind: Blind[], u: (x: number) => number, v: (z: number) => number, k: (r: number) => number, dpr: number) {
  const g = w.ground;
  if (!g) return;
  const css = (n: number) => `#${n.toString(16).padStart(6, "0")}`;
  for (const b of blind) {
    c.fillStyle = SHADE[b.side].css; c.beginPath();
    b.rim.forEach((p, i) => { const x = u(b.x + Math.cos(p.a) * p.out), y = v(b.z + Math.sin(p.a) * p.out); if (i) c.lineTo(x, y); else c.moveTo(x, y); });
    c.closePath(); c.fill();
  }
  mapAnomalies(c, w, u, v, k, dpr);
  for (const b of g.bodies) { c.fillStyle = "#4d6474"; c.beginPath(); c.arc(u(b.x), v(b.z), k(b.r), 0, Math.PI * 2); c.fill(); }
  for (const b of g.belts) {
    const f = frame(b), bar = (p0: number, p1: number, color: string, alpha: number) => {
      const p = f.from(p0, 0), q = f.from(p1, 0);
      c.globalAlpha = alpha; c.strokeStyle = color; c.lineWidth = Math.max(2.5 * dpr, k(b.half * 2)); c.beginPath(); c.moveTo(u(p.x), v(p.z)); c.lineTo(u(q.x), v(q.z)); c.stroke(); c.globalAlpha = 1;
    };
    bar(0, f.len, css(TINT[b.side]), 0.45);
    for (const p of known(b)) bar(p.at * f.len - p.half, p.at * f.len + p.half, css(SAFE), 1);
  }
  const exits = g.exits;
  if (exits) for (const side of ["navy", "rim"] as const) {
    c.strokeStyle = css(TINT[side]); c.lineWidth = 1.5 * dpr;
    for (const r of [5, 2.5]) { c.beginPath(); c.arc(u(exits[side].x), v(exits[side].z), r * dpr, 0, Math.PI * 2); c.stroke(); }
  }
}

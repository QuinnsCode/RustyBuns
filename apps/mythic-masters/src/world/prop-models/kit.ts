// The kit the region props (props.ts) are made with: timbers with worn edges, logs with sawn ends, plank walls, shingled
// roofs, rough stone, ropes and soft animal bodies, all as triangles with colours in one geometry a prop.
// A prop is a function of the kit, called once a detail level: `k.d` is 0 up close, 1 across a clearing, 2 far off. Every
// piece already spends fewer triangles as `d` rises; `k.fine` and `k.mid` leave whole pieces out.
//
// A vertex's colour carries its glow in alpha (0 lit by the sun, 1 a lamp), `spin` turns it round a wheel's hub (x, y,
// radians a second), and on a creature `limb` says what it is part of: which joint it moves about, and how (LIMB).
import * as THREE from "three";
import { clamp01, mulberry32 } from "@rustybuns/util";

export type V3 = readonly [number, number, number];
/** What a creature's vertex belongs to; critterMaterial (../props-view.ts) moves each kind. */
export const LIMB = { body: 0, leg: 1, wing: 2, head: 3, tail: 4, jaw: 5 } as const;
export type Limb = keyof typeof LIMB;
/** A colour, or one worked out for each point of a piece in its own metres: stripes, spots, a pale belly. */
export type Paint = number | ((x: number, y: number, z: number) => number);
/** A piece of a soft body: a round limb from `a` to `b`, `r` thick at one end and `r1` at the other, squashed by `sy` and `sz`. */
export interface Lump { a: V3; b?: V3; r: number; r1?: number; sy?: number; sz?: number }
export interface Turn { rx?: number; ry?: number; rz?: number }

/** A cell's twelve edges, by its corners' bits (x 1, y 2, z 4). */
const EDGES = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]] as const;
const UP = new THREE.Vector3(0, 1, 0);

export class Kit {
  private pos: number[] = []; private nor: number[] = []; private col: number[] = []; private aux: number[] = [];
  private m = new THREE.Matrix4(); private stack: THREE.Matrix4[] = [];
  private rnd: () => number;
  private glow = 0;
  private hub: V3 = [0, 0, 0];
  private joint: [number, number, number, number] = [0, 0, 0, 0];
  /** Colour that settles on what faces up (moss, dust), and how much. */
  top: [hex: number, much: number] = [0xffffff, 0];
  /** `living`: a creature, whose vertices carry a joint in place of a wheel. */
  constructor(readonly d: 0 | 1 | 2, seed: number, readonly living = false) { this.rnd = mulberry32(seed); }

  /** A seeded roll in [lo, hi): the same at every detail level only for pieces every level has. */
  roll(lo = 0, hi = 1) { return lo + (hi - lo) * this.rnd(); }
  fine(f: () => void) { if (this.d === 0) f(); }
  mid(f: () => void) { if (this.d < 2) f(); }
  /** `n` round segments at this detail. */
  seg(n: number) { return Math.max(4, Math.round(n * [1, 0.6, 0.4][this.d]!)); }

  /** Everything `f` adds stands at (x, y, z), turned. */
  at(x: number, y: number, z: number, t: Turn & { s?: number }, f: () => void) {
    this.stack.push(this.m.clone());
    this.m.multiply(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(t.rx ?? 0, t.ry ?? 0, t.rz ?? 0, "YXZ")), new THREE.Vector3().setScalar(t.s ?? 1)));
    f();
    this.m = this.stack.pop()!;
  }
  /** Everything `f` adds glows after dark. */
  lit(f: () => void, much = 1) { const g = this.glow; this.glow = much; f(); this.glow = g; }
  /** Everything `f` adds turns about the z axis through (x, y), `rate` radians a second. */
  spin(x: number, y: number, rate: number, f: () => void) { const h = new THREE.Vector3(x, y, 0).applyMatrix4(this.m); this.hub = [h.x, h.y, rate]; f(); this.hub = [0, 0, 0]; }
  /** Everything `f` adds is a creature's `limb`, moving about `at`; `off` (0 to 1) is where in the stride it starts. */
  limb(l: Limb, at: V3, off: number, f: () => void) { const p = new THREE.Vector3(...at).applyMatrix4(this.m); this.joint = [p.x, p.y, p.z, LIMB[l] + Math.min(0.99, off)]; f(); this.joint = [0, 0, 0, 0]; }

  /** Adds a geometry in one colour, each piece a shade of its own. */
  add(g: THREE.BufferGeometry, hex: Paint, shade = 0.07) {
    const p = g.index ? g.toNonIndexed() : g, own = p.getAttribute("position"), mix = 1 + (this.rnd() - 0.5) * 2 * shade;
    const hues = typeof hex === "number" ? [] : Array.from({ length: own.count }, (_, i) => hex(own.getX(i), own.getY(i), own.getZ(i)));
    p.applyMatrix4(this.m);
    const P = p.getAttribute("position"), N = p.getAttribute("normal"), c = new THREE.Color(), t = new THREE.Color(this.top[0]);
    for (let i = 0; i < P.count; i++) {
      c.set(typeof hex === "number" ? hex : hues[i]!).multiplyScalar(mix);
      this.pos.push(P.getX(i), P.getY(i), P.getZ(i));
      const ny = N.getY(i), up = this.glow ? 0 : this.top[1] * clamp01((ny - 0.35) * 2);
      this.nor.push(N.getX(i), ny, N.getZ(i));
      this.col.push(c.r + (t.r - c.r) * up, c.g + (t.g - c.g) * up, c.b + (t.b - c.b) * up, this.glow);
      if (this.living) this.aux.push(...this.joint); else this.aux.push(...this.hub);
    }
  }

  /** A box with its edges taken off (plain past the nearest detail). `w` along x, `h` up, `d` along z, centred. */
  box(w: number, h: number, d: number, x: number, y: number, z: number, hex: number, t: Turn & { b?: number } = {}) {
    const b = Math.min(t.b ?? 0.04, Math.min(w, h, d) * 0.3);
    this.at(x, y, z, t, () => this.add(this.d === 0 && b > 0.012 && Math.min(w, h, d) > 0.09 ? chamfer(w, h, d, b) : new THREE.BoxGeometry(w, h, d), hex));
  }
  private between(a: V3, b: V3, f: (len: number) => void) {
    const p = new THREE.Vector3(...a), q = new THREE.Vector3(...b), dir = q.clone().sub(p), len = dir.length();
    this.stack.push(this.m.clone());
    this.m.multiply(new THREE.Matrix4().compose(p.add(q).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(UP, dir.normalize()), new THREE.Vector3(1, 1, 1)));
    f(len);
    this.m = this.stack.pop()!;
  }
  /** A squared timber from `a` to `b`, `w` thick (`h` the other way). */
  beam(a: V3, b: V3, w: number, hex: number, h = w) { this.between(a, b, (len) => this.box(w, len, h, 0, 0, 0, hex, { b: w * 0.12 })); }
  /** A round log from `a` to `b`, its sawn ends in `end`. */
  log(a: V3, b: V3, r: number, hex: number, o: { r1?: number; end?: number; seg?: number } = {}) {
    this.between(a, b, (len) => {
      const n = this.seg(o.seg ?? 9), r1 = o.r1 ?? r;
      this.add(new THREE.CylinderGeometry(r1, r, len, n, 1, true), hex);
      for (const [y, s] of [[len / 2, 1], [-len / 2, -1]] as const) {
        const R = s > 0 ? r1 : r;
        this.at(0, y, 0, { rx: s > 0 ? -Math.PI / 2 : Math.PI / 2 }, () => {
          this.add(new THREE.CircleGeometry(R, n), o.end ?? hex);
          if (o.end !== undefined && R > 0.12) this.fine(() => this.at(0, 0, 0.004, {}, () => { this.add(new THREE.RingGeometry(R * 0.45, R * 0.62, n), hex, 0); this.add(new THREE.CircleGeometry(R * 0.14, 6), hex, 0); }));
        });
      }
    });
  }
  /** A round post or drum on its foot at (x, y, z): `r0` at the bottom, `r1` at the top. */
  cyl(r0: number, r1: number, h: number, x: number, y: number, z: number, hex: number, t: Turn & { seg?: number; open?: boolean } = {}) {
    this.at(x, y, z, t, () => this.add(new THREE.CylinderGeometry(r1, r0, h, this.seg(t.seg ?? 12), 1, t.open ?? false).translate(0, h / 2, 0), hex));
  }
  /** A turned shape: [radius, height] from the foot up. */
  lathe(prof: readonly (readonly [number, number])[], x: number, y: number, z: number, hex: Paint, t: Turn & { seg?: number } = {}) {
    this.at(x, y, z, t, () => this.add(new THREE.LatheGeometry(prof.map(([r, h]) => new THREE.Vector2(Math.max(0.001, r), h)), this.seg(t.seg ?? 16)), hex));
  }
  /** A tube along `pts`, `r` thick, or as thick as `r` says at each point: rope, pipe, a neck, a tail. */
  tube(pts: readonly V3[], r: number | readonly number[], hex: Paint, o: { seg?: number; steps?: number; flat?: number } = {}) {
    const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), n = Math.max(pts.length - 1, Math.round((o.steps ?? (pts.length - 1) * 3) * [1, 0.6, 0.34][this.d]!)), m = Math.max(3, this.seg(o.seg ?? 6));
    const g = new THREE.TubeGeometry(curve, n, 1, m, false), P = g.getAttribute("position"), N = g.getAttribute("normal"), c = new THREE.Vector3(), flat = o.flat ?? 1;
    for (let i = 0; i <= n; i++) {
      curve.getPointAt(i / n, c);
      const u = curve.getUtoTmapping(i / n, 0) * (pts.length - 1), a = Math.min(pts.length - 2, Math.floor(u)), R = typeof r === "number" ? r : r[a]! + (r[a + 1]! - r[a]!) * (u - a);
      for (let j = 0; j <= m; j++) { const q = i * (m + 1) + j; P.setXYZ(q, c.x + N.getX(q) * R, c.y + N.getY(q) * R, c.z + N.getZ(q) * R * flat); }
    }
    this.add(g, hex);
  }
  /** A soft ball, `rx` by `ry` by `rz`. */
  ball(rx: number, ry: number, rz: number, x: number, y: number, z: number, hex: number, t: Turn & { seg?: number } = {}) {
    const n = this.seg(t.seg ?? 12);
    this.at(x, y, z, t, () => { const g = new THREE.SphereGeometry(1, n, Math.max(3, Math.round(n * 0.6))); g.scale(rx, ry, rz); g.computeVertexNormals(); this.add(g, hex); });
  }
  /** One smooth skin over `lumps`, which run into each other over about `soft` metres, so a haunch grows out of a back. `cell`
   *  is how fine it is close up; `paint` colours each point. A net is drawn through the cells its surface crosses. */
  flesh(lumps: readonly Lump[], paint: Paint, cell: number, soft = 0.03) {
    const s = cell * [1, 1.7, 3.2][this.d]!, lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (const l of lumps) for (const [p, r] of [[l.a, l.r], [l.b ?? l.a, l.r1 ?? l.r]] as const) for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i]!, p[i]! - r - soft - s * 2); hi[i] = Math.max(hi[i]!, p[i]! + r + soft + s * 2); }
    const far = (x: number, y: number, z: number) => {
      let sum = 0;
      for (const l of lumps) {
        const [ax, ay, az] = l.a, [bx, by, bz] = l.b ?? l.a, dx = bx - ax, dy = by - ay, dz = bz - az, u = clamp01(((x - ax) * dx + (y - ay) * dy + (z - az) * dz) / (dx * dx + dy * dy + dz * dz || 1)), sy = l.sy ?? 1, sz = l.sz ?? 1;
        sum += Math.exp(-((Math.hypot(x - ax - dx * u, (y - ay - dy * u) / sy, (z - az - dz * u) / sz) - l.r - ((l.r1 ?? l.r) - l.r) * u) * Math.min(1, sy, sz)) / soft);
      }
      return -soft * Math.log(sum + 1e-30);
    };
    const nx = Math.ceil((hi[0]! - lo[0]!) / s) + 1, ny = Math.ceil((hi[1]! - lo[1]!) / s) + 1, nz = Math.ceil((hi[2]! - lo[2]!) / s) + 1, at = (i: number, j: number, k: number) => (k * ny + j) * nx + i;
    const f = new Float32Array(nx * ny * nz), net = new Map<number, V3>();
    for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) f[at(i, j, k)] = far(lo[0]! + i * s, lo[1]! + j * s, lo[2]! + k * s);
    for (let k = 0; k + 1 < nz; k++) for (let j = 0; j + 1 < ny; j++) for (let i = 0; i + 1 < nx; i++) {
      let n = 0, x = 0, y = 0, z = 0;
      for (const [a, b] of EDGES) {
        const p = f[at(i + (a & 1), j + ((a >> 1) & 1), k + (a >> 2))]!, q = f[at(i + (b & 1), j + ((b >> 1) & 1), k + (b >> 2))]!;
        if (p < 0 === q < 0) continue;
        const u = p / (p - q); n++;
        x += (a & 1) + ((b & 1) - (a & 1)) * u; y += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * u; z += (a >> 2) + ((b >> 2) - (a >> 2)) * u;
      }
      if (n) net.set(at(i, j, k), [lo[0]! + (i + x / n) * s, lo[1]! + (j + y / n) * s, lo[2]! + (k + z / n) * s]);
    }
    // each point's normal once, for the six or so corners that share it
    const pos: number[] = [], nor: number[] = [], step = [1, nx, nx * ny], e = s * 0.5, v = new THREE.Vector3(), out = new Map<V3, V3>();
    const facing = (p: V3) => { let n = out.get(p); if (!n) { const [x, y, z] = p; v.set(far(x + e, y, z) - far(x - e, y, z), far(x, y + e, z) - far(x, y - e, z), far(x, y, z + e) - far(x, y, z - e)).normalize(); out.set(p, n = [v.x, v.y, v.z]); } return n; };
    for (const c of net.keys()) for (let a = 0; a < 3; a++) {
      const u = step[(a + 1) % 3]!, w = step[(a + 2) % 3]!, inside = f[c]! < 0;
      if (inside === f[c + step[a]!]! < 0) continue;
      const q = [net.get(c), net.get(c - u), net.get(c - u - w), net.get(c - w)];
      if (!q[0] || !q[1] || !q[2] || !q[3]) continue;
      for (const i of inside ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]) { pos.push(...q[i]!); nor.push(...facing(q[i]!)); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
    this.add(g, paint, 0.03);
  }
  /** A rough stone about `r` across, squashed by `sy`; `cut` is how finely, when a pile of them must stay cheap. */
  rock(r: number, x: number, y: number, z: number, hex: number, o: { sy?: number; sx?: number; cut?: number } = {}) {
    const g = new THREE.IcosahedronGeometry(r, o.cut ?? (this.d === 0 && r > 0.5 ? 2 : this.d < 2 && r > 0.25 ? 1 : 0)), P = g.getAttribute("position"), s = this.roll(0, 99), sy = o.sy ?? 0.75, sx = o.sx ?? 1;
    for (let i = 0; i < P.count; i++) {
      const X = P.getX(i) / r, Y = P.getY(i) / r, Z = P.getZ(i) / r, k = 0.86 + 0.14 * Math.sin(X * 3.1 + s) + 0.12 * Math.sin(Y * 4.3 + Z * 2.7 + s * 2) + 0.07 * Math.sin(Z * 7 + X * 5 + s * 3);
      P.setXYZ(i, X * r * k * sx, Y * r * k * sy, Z * r * k);
    }
    g.computeVertexNormals(); // no index, so each face keeps its own edge
    this.at(x, y, z, { ry: this.roll(0, 6) }, () => this.add(g, hex, 0.12));
  }
  /** Trodden earth the thing stands on: a low uneven mound that also hides where it meets the ground. */
  apron(r: number, hex: number, h = 0.14, sx = 1) {
    const n = this.seg(30), pos: number[] = [];
    const ring = (q: number, y: number) => Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2, R = q * (0.9 + 0.1 * Math.sin(a * 3 + r) + 0.06 * Math.sin(a * 7) + 0.05 * Math.sin(a * 13 + r * 2)); return [Math.cos(a) * R * sx, y, Math.sin(a) * R] as V3; });
    const rs = [ring(r * 0.7, h), ring(r, -0.04), ring(r * 1.06, -0.9 - r * 0.13)];
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      pos.push(0, h, 0, ...rs[0]![j]!, ...rs[0]![i]!);
      for (let k = 0; k < 2; k++) { const a = rs[k]![i]!, b = rs[k]![j]!, c = rs[k + 1]![i]!, d = rs[k + 1]![j]!; pos.push(...a, ...b, ...c, ...b, ...d, ...c); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
    this.add(g, hex);
  }
  /** A flat shape through `pts` (a fan from the first), seen from both sides, `thick` through. */
  sheet(pts: readonly V3[], hex: number, thick = 0.02) {
    const pos: number[] = [], a = new THREE.Vector3(...pts[0]!), n = new THREE.Vector3(...pts[1]!).sub(a).cross(new THREE.Vector3(...pts[2]!).sub(a)).normalize().multiplyScalar(thick / 2);
    for (const s of [1, -1]) for (let i = 1; i + 1 < pts.length; i++) {
      const f = [pts[0]!, s > 0 ? pts[i]! : pts[i + 1]!, s > 0 ? pts[i + 1]! : pts[i]!];
      for (const p of f) pos.push(p[0] + n.x * s, p[1] + n.y * s, p[2] + n.z * s);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
    this.add(g, hex);
  }
  /** A wall of boards in the x-y plane at `z`, from (x0, y0), `w` wide and `h` high: `n` boards, upright unless `lie`, a few
   *  short or slipped. `gable` lifts the boards' tops to a ridge that much higher at the middle. Far off it is one slab. */
  boards(w: number, h: number, x0: number, y0: number, z: number, hex: number, o: { n?: number; lie?: boolean; gable?: number; th?: number; ragged?: number } = {}) {
    const th = o.th ?? 0.06, full = o.n ?? Math.max(3, Math.round((o.lie ? h : w) / 0.32)), n = this.d === 0 ? full : this.d === 1 ? Math.max(2, Math.round(full / 2.5)) : o.gable ? 4 : 1, rag = o.ragged ?? 0.05;
    for (let i = 0; i < n; i++) {
      const u = (i + 0.5) / n, s = (o.lie ? h : w) / n, gap = this.d === 0 ? 0.02 : 0;
      if (o.lie) this.box(w * (1 - this.roll(0, rag) * 0.4), s - gap, th, x0 + w / 2, y0 + u * h, z + this.roll(-0.4, 0.4) * th * 0.5, hex, { b: 0.012, rz: this.roll(-0.4, 0.4) * rag * 0.1 });
      else { const top = h + (o.gable ?? 0) * (1 - Math.abs(u - 0.5) * 2) - this.roll(0, rag); this.box(s - gap, top, th, x0 + u * w, y0 + top / 2, z + this.roll(-0.4, 0.4) * th * 0.5, hex, { b: 0.012, rz: this.roll(-0.4, 0.4) * rag * 0.1 }); }
    }
  }
  /** Four walls of boards round the origin, `w` by `d`, `h` to the eaves, gabled over the x ends by `gable`. */
  shed(w: number, d: number, h: number, y: number, hex: number, o: { gable?: number; lie?: boolean; ragged?: number } = {}) {
    const { gable, ...rest } = o;
    for (const s of [1, -1]) {
      this.at(0, 0, 0, { ry: s > 0 ? 0 : Math.PI }, () => this.boards(w, h, -w / 2, y, d / 2, hex, rest));
      this.at(0, 0, 0, { ry: (s * Math.PI) / 2 }, () => this.boards(d, h, -d / 2, y, w / 2, hex, { ...rest, ...(gable ? { gable, lie: false } : {}) }));
    }
  }
  /** A pitched roof with its ridge along x over a `w` by `d` plan, eaves at `y`, rising `rise`, in courses of `hex`. */
  roof(w: number, d: number, y: number, rise: number, hex: number, o: { over?: number; rows?: number; tin?: boolean; missing?: number } = {}) {
    const ov = o.over ?? 0.35, half = d / 2 + ov, len = Math.hypot(half, rise * (half / (d / 2))), tilt = Math.atan2(rise, d / 2), rows = this.d === 2 ? 1 : this.d === 1 ? 3 : (o.rows ?? 7);
    for (const s of [1, -1]) this.at(0, y + rise, 0, { ry: s > 0 ? 0 : Math.PI }, () => this.at(0, 0, 0, { rx: tilt }, () => {
      if (o.tin) { // sheets with standing seams
        const n = this.d === 2 ? 1 : this.d === 1 ? 3 : Math.max(3, Math.round(w / 0.9)), W = w + ov * 2;
        for (let i = 0; i < n; i++) { this.box(W / n - 0.015, 0.05, len, -W / 2 + ((i + 0.5) * W) / n, 0.02 + this.roll(0, 0.03), len / 2, hex, { b: 0.01 }); this.fine(() => this.box(0.05, 0.06, len, -W / 2 + (i * W) / n, 0.07, len / 2, hex, { b: 0.01 })); }
        return;
      }
      for (let r = 0; r < rows; r++) {
        const L = len / rows, n = this.d === 0 ? Math.max(3, Math.round((w + ov * 2) / 0.75)) : 1, W = w + ov * 2;
        for (let i = 0; i < n; i++) {
          if (this.d === 0 && r > 0 && this.roll() < (o.missing ?? 0.03)) continue;
          this.box(W / n - (n > 1 ? 0.025 : 0), 0.07, L * 1.25, -W / 2 + ((i + 0.5) * W) / n, 0.03 + (rows - r) * 0.004, (r + 0.5) * L + this.roll(-0.03, 0.03), hex, { b: 0.012, rx: this.d < 2 ? -0.035 : 0 });
        }
      }
    }));
    this.log([-w / 2 - ov, y + rise + 0.06, 0], [w / 2 + ov, y + rise + 0.06, 0], 0.09, hex, { seg: 6 });
  }
  /** A tower's four legs from `r0` out at `y0` to `r1` out at `y1`, with `bays` of crossed braces. */
  legs(r0: number, r1: number, y0: number, y1: number, bays: number, w: number, hex: number, brace = hex) {
    const at = (c: number, u: number): V3 => { const a = Math.PI / 4 + (c * Math.PI) / 2, r = (r0 + (r1 - r0) * u) * Math.SQRT2; return [Math.cos(a) * r, y0 + (y1 - y0) * u, Math.sin(a) * r]; };
    for (let c = 0; c < 4; c++) {
      this.beam(at(c, -0.05), at(c, 1), w, hex);
      const n = this.d === 2 ? Math.max(1, Math.ceil(bays / 2)) : bays;
      for (let b = 0; b < n; b++) {
        const u = b / n, v = (b + 1) / n;
        this.beam(at(c, v), at(c + 1, v), w * 0.6, brace);
        this.beam(at(c, u), at(c + 1, v), w * 0.45, brace);
        this.mid(() => this.beam(at(c + 1, u), at(c, v), w * 0.45, brace));
      }
    }
  }
  /** A wheel in the x-y plane at (x, y, z). */
  wheel(r: number, x: number, y: number, z: number, wood: number, tyre: number, spokes = 10, w = 0.12) {
    this.at(x, y, z, {}, () => {
      this.add(new THREE.TorusGeometry(r, w * 0.55, this.d === 0 ? 6 : 4, this.seg(26)), tyre);
      this.add(new THREE.TorusGeometry(r - w * 0.8, w * 0.6, this.d === 0 ? 5 : 3, this.seg(26)), wood);
      const n = this.d === 0 ? spokes : this.d === 1 ? Math.ceil(spokes / 2) * 2 : 4;
      for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; this.beam([0, 0, 0], [Math.cos(a) * r * 0.95, Math.sin(a) * r * 0.95, 0], w * 0.5, wood); }
      this.log([0, 0, -w * 1.2], [0, 0, w * 1.2], w * 1.1, wood, { end: tyre, seg: 10 });
    });
  }
  /** A pane that glows after dark, in a frame, facing +z. */
  window(w: number, h: number, x: number, y: number, z: number, frame: number, glass = 0xffc766) {
    this.lit(() => this.box(w, h, 0.04, x, y, z, glass, { b: 0 }), 0.9);
    this.mid(() => { for (const s of [1, -1]) { this.box(0.09, h + 0.18, 0.1, x + (s * w) / 2, y, z + 0.03, frame); this.box(w + 0.24, 0.09, 0.12, x, y + (s * h) / 2, z + 0.03, frame); } });
    this.fine(() => { this.box(0.04, h, 0.06, x, y, z + 0.03, frame, { b: 0 }); this.box(w, 0.04, 0.06, x, y, z + 0.03, frame, { b: 0 }); });
  }
  /** Two eyes at (x, y, ±z), each a pale ball, a dark pupil and a catchlight, looking out and forward. */
  eyes(r: number, x: number, y: number, z: number, iris: number) {
    for (const s of [1, -1]) {
      this.ball(r, r, r * 0.8, x, y, z * s, iris, { seg: 9 });
      this.ball(r * 0.62, r * 0.68, r * 0.5, x + r * 0.42, y + r * 0.05, (z + r * 0.42) * s, 0x14100c, { seg: 8 });
      this.fine(() => this.ball(r * 0.22, r * 0.22, r * 0.2, x + r * 0.75, y + r * 0.45, (z + r * 0.72) * s, 0xffffff, { seg: 5 }));
    }
  }
  /** A two-boned leg from the hip down to a foot on the ground, bending at `knee`. */
  leg(hip: V3, knee: V3, foot: V3, r: number, hex: number, off: number, toes?: () => void) {
    this.limb("leg", hip, off, () => { this.tube([hip, knee, foot], [r * 1.35, r, r * 0.85], hex, { seg: 6, steps: 6 }); this.at(...foot, {}, () => toes?.()); });
  }

  /** A small bird's folding wing on side `s`: overlapping feathers from the shoulder at (x, y, z), `reach` long, `chord` deep. */
  smallWing(s: number, [x, y, z]: V3, reach: number, chord: number, cover: number, quill: number, off = 0) {
    this.limb("wing", [x, y, s * z], off, () => {
      const n = this.d === 0 ? 7 : 4;
      for (let i = 0; i < n; i++) { const u = i / (n - 1), a = z + u * reach * 0.8, w = (reach * 1.5) / n; this.sheet([[x + 0.02 - u * u * chord * 0.3, y, s * a], [x - chord * (1 - u * 0.2), y - 0.012, s * (a + u * reach * 0.2)], [x - chord * (1.04 - u * 0.2), y - 0.012, s * (a + w * 0.6 + u * reach * 0.2)], [x + 0.02 - u * u * chord * 0.3, y + 0.004, s * (a + w)]], quill, 0.012); }
      this.at(x - chord * 0.22, y + 0.008, s * (z + reach * 0.3), { ry: s * 0.25 }, () => this.ball(chord * 0.42, 0.02, reach * 0.42, 0, 0, 0, cover, { seg: 10 }));
    });
  }

  get triangles() { return this.pos.length / 9; }

  /** The finished geometry: edges a little uneven (`wear` metres), corners and undersides darker, the foot muddied. */
  done(wear = 0.02, mud = 0.8): THREE.BufferGeometry {
    const { pos, nor, col } = this, n = pos.length / 3, live = this.living;
    if (!live) shadeIn(pos, nor, col, this.d);
    for (let i = 0; i < n; i++) {
      const o = i * 3, x = pos[o]!, y = pos[o + 1]!, z = pos[o + 2]!;
      if (!live && !col[i * 4 + 3]) { const k = 1 - 0.3 * clamp01(1 - y / mud) ; for (let j = 0; j < 3; j++) col[i * 4 + j]! *= k; }
      // the same push for the same place, so a corner's three faces stay joined
      if (wear && this.d < 2) { const q = Math.round(x * 50) * 0.37 + Math.round(y * 50) * 0.73 + Math.round(z * 50) * 1.19; pos[o]! += Math.sin(q * 12.9) * wear; pos[o + 1]! += Math.sin(q * 7.7) * wear * 0.6; pos[o + 2]! += Math.sin(q * 17.3) * wear; }
    }
    const g = new THREE.BufferGeometry(), c = new Uint16Array(n * 4);
    for (let i = 0; i < c.length; i++) c[i] = Math.round(clamp01(col[i]!) * 65535);
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute("color", new THREE.BufferAttribute(c, 4, true));
    g.setAttribute(live ? "limb" : "spin", new THREE.Float32BufferAttribute(this.aux, live ? 4 : 3));
    return g;
  }
}

/** A box with its twelve edges cut at 45 degrees by `b`: 44 triangles, each face flat. */
function chamfer(w: number, h: number, d: number, b: number): THREE.BufferGeometry {
  const H = [w / 2, h / 2, d / 2] as const, pos: number[] = [], nor: number[] = [];
  const face = (ps: number[][], n: number[]) => {
    const l = Math.hypot(n[0]!, n[1]!, n[2]!), [a, q, c] = [ps[0]!, ps[1]!, ps[2]!];
    const e = [q[0]! - a[0]!, q[1]! - a[1]!, q[2]! - a[2]!], f = [c[0]! - a[0]!, c[1]! - a[1]!, c[2]! - a[2]!];
    const out = (e[1]! * f[2]! - e[2]! * f[1]!) * n[0]! + (e[2]! * f[0]! - e[0]! * f[2]!) * n[1]! + (e[0]! * f[1]! - e[1]! * f[0]!) * n[2]!;
    const o = out > 0 ? ps : [...ps].reverse();
    for (let i = 1; i + 1 < o.length; i++) for (const p of [o[0]!, o[i]!, o[i + 1]!]) { pos.push(p[0]!, p[1]!, p[2]!); nor.push(n[0]! / l, n[1]! / l, n[2]! / l); }
  };
  const v = (ax: number, s: readonly number[]) => [0, 1, 2].map((i) => s[i]! * (H[i]! - (i === ax ? 0 : b))); // the corner of face `ax` at signs s
  const S = [1, -1];
  for (let ax = 0; ax < 3; ax++) for (const s of S) {
    const [i, j] = [(ax + 1) % 3, (ax + 2) % 3], c = (p: number, q: number) => { const g = [0, 0, 0]; g[ax] = s; g[i] = p; g[j] = q; return v(ax, g); }, n = [0, 0, 0];
    n[ax] = s; face([c(1, 1), c(-1, 1), c(-1, -1), c(1, -1)], n);
  }
  for (let ax = 0; ax < 3; ax++) for (const p of S) for (const q of S) { // the edge along `ax`
    const i = (ax + 1) % 3, j = (ax + 2) % 3, g = (e: number) => { const r = [0, 0, 0]; r[ax] = e; r[i] = p; r[j] = q; return r; }, n = [0, 0, 0];
    n[i] = p; n[j] = q; face([v(i, g(1)), v(i, g(-1)), v(j, g(-1)), v(j, g(1))], n);
  }
  for (const x of S) for (const y of S) for (const z of S) face([v(0, [x, y, z]), v(1, [x, y, z]), v(2, [x, y, z])], [x, y, z]);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  return g;
}

// Which way the light can come from, for the shade in corners.
const RAYS: V3[] = [[0, 1, 0], [0.8, 0.6, 0], [-0.8, 0.6, 0], [0, 0.6, 0.8], [0, 0.6, -0.8], [0.7, 0.1, 0.7], [-0.7, 0.1, 0.7], [0.7, 0.1, -0.7], [-0.7, 0.1, -0.7]];
/** Darkens each vertex by how much of the thing itself stands between it and the sky: the open world casts no shadows,
 *  so without this a porch is as bright as its roof. The thing is dropped into coarse cells and a few rays walked out. */
function shadeIn(pos: number[], nor: number[], col: number[], d: number) {
  let R = 1;
  for (const p of pos) R = Math.max(R, Math.abs(p));
  const cell = Math.max(0.22, R / 34), W = 256, cells = new Set<number>(), key = (x: number, y: number, z: number) => ((Math.round(x / cell) + 128) * W + Math.round(y / cell) + 128) * W + Math.round(z / cell) + 128;
  for (let i = 0; i < pos.length; i += 9) {
    const [ax, ay, az, bx, by, bz, cx, cy, cz] = pos.slice(i, i + 9) as [number, number, number, number, number, number, number, number, number];
    const n = Math.min(24, Math.ceil(Math.max(Math.hypot(bx - ax, by - ay, bz - az), Math.hypot(cx - ax, cy - ay, cz - az), Math.hypot(cx - bx, cy - by, cz - bz)) / cell));
    for (let u = 0; u <= n; u++) for (let v = 0; v <= n - u; v++) { const p = u / (n || 1), q = v / (n || 1); cells.add(key(ax + (bx - ax) * p + (cx - ax) * q, ay + (by - ay) * p + (cy - ay) * q, az + (bz - az) * p + (cz - az) * q)); }
  }
  const memo = new Map<number, number>(), reach = d === 0 ? 7 : 4;
  for (let i = 0, v = 0; i < pos.length; i += 3, v += 4) {
    if (col[v + 3]) continue;
    const nx = nor[i]!, ny = nor[i + 1]!, nz = nor[i + 2]!, x = pos[i]! + nx * cell * 1.5, y = pos[i + 1]! + ny * cell * 1.5, z = pos[i + 2]! + nz * cell * 1.5;
    const id = key(x, y, z) * 27 + (Math.round(nx) + 1) * 9 + (Math.round(ny) + 1) * 3 + Math.round(nz) + 1;
    let k = memo.get(id);
    if (k === undefined) {
      let open = 0, all = 0;
      for (const [rx, ry, rz] of RAYS) {
        const w = Math.max(0, rx * nx + ry * ny + rz * nz) + 0.15; all += w;
        let hit = 0;
        for (let s = 1; s <= reach; s++) if (cells.has(key(x + rx * s * cell, y + ry * s * cell, z + rz * s * cell))) { hit = 1 - (s - 1) / (reach + 2); break; }
        open += w * (1 - hit);
      }
      k = 0.42 + 0.58 * Math.min(1, (open / all) * 1.15);
      memo.set(id, k);
    }
    for (let j = 0; j < 3; j++) col[v + j]! *= k;
  }
}

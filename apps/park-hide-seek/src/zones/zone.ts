// A drop zone in game units. The terrain is the real ground shrunk SCALE times
// in every direction (El Capitan stays a sheer wall, just shorter); people,
// trees and tents stay life-size, which is what makes the park feel big but playable.
//
// Coordinates: x east, y north (metres in game), h = height above the zone's lowest point.

import { hashString, rng } from "../geo.ts";
import type { Landmark } from "../parks/types.ts";
import { ZoneData } from "./types.ts";
import { ZONE_DATA, loadZone, regionOf, type Region } from "@rustybuns/terrain";
import { NATIONAL_PARKS } from "../parks/nps.ts";
import { PARK_STATES, ZONE_INDEX, type ZoneMeta } from "./index.ts";

export type { ZoneMeta };

/** The surveyed zones (Yosemite and Yellowstone: landmarks, a park map), bundled, so there's always ground to stand on. */
const SURVEYED = ZONE_DATA.map((z) => ZoneData(z));
/** The ground that's here: the surveyed zones from the start, the rest as loadZoneData brings them. */
const ground = new Map<string, ZoneData>(SURVEYED.map((z) => [z.id, z]));
const meta = ({ id, park, name, blurb, trees, rocks }: ZoneData): ZoneMeta => ({ id, park, name, blurb, trees, rocks });

/** Every drop zone, surveyed ones first in lobby order, then one per park. */
export const ZONES: ZoneMeta[] = [...SURVEYED.map(meta), ...ZONE_INDEX];

/** The parks with zones (all 64), in the lobby's order: the surveyed ones first, then by name. */
export const PARKS: { code: string; name: string; region: Region }[] = [...new Set(ZONES.map((z) => z.park))]
  .map((code) => ({ code, name: NATIONAL_PARKS.find((p) => p.code === code)?.name ?? code, region: regionOf(PARK_STATES[code] ?? "") }));
/** The parks whose zones were surveyed (landmarks, a park map): the rest can be voted for. */
export const SURVEYED_PARKS = new Set(SURVEYED.map((z) => z.park));

/**
 * The zones a lobby pick can drop into: "random" is any zone, "random:YELL" any
 * in that park, otherwise the one zone. Empty when the pick names nothing.
 */
export function zonesFor(pick: string): ZoneMeta[] {
  if (pick === "random") return ZONES;
  if (pick.startsWith("random:")) return ZONES.filter((z) => z.park === pick.slice(7));
  return ZONES.filter((z) => z.id === pick);
}

/** Whether this zone's ground is here, so zoneById can build it. */
export const zoneLoaded = (id: string): boolean => ground.has(id);

const loading = new Map<string, Promise<void>>();
/** Fetches a zone's ground (once; the surveyed ones are already here) so a round can land on it. */
export function loadZoneData(id: string): Promise<void> {
  if (ground.has(id)) return Promise.resolve();
  let p = loading.get(id);
  if (!p) {
    const row = ZONE_INDEX.find((z) => z.id === id);
    p = row ? loadZone(id).then((json) => { ground.set(id, ZoneData({ ...json, ...row })); }) : Promise.reject(new Error(`no zone ${id}`));
    p.catch(() => loading.delete(id));
    loading.set(id, p);
  }
  return p;
}

/** The first zone of a pool whose ground is here (the surveyed ones always are), to stand in while the rest loads. */
export const readyZone = (pool: ZoneMeta[]): string => pool.find((z) => ground.has(z.id))?.id ?? SURVEYED[0].id;

export const SCALE = 6;

export type PropKind = "pine" | "sequoia" | "saguaro" | "cactus" | "bush" | "boulder" | "tent" | "log" | "cabin" | "outhouse" | "table" | "sign" | "geyser" | "pool" | "column" | "balanced" | "oak" | "juniper" | "agave";

export interface Prop {
  kind: PropKind;
  x: number;
  y: number;
  /** Collision radius (0: you can walk into it, like a bush). */
  r: number;
  /** How tall it is; things taller than an eye line block sight. */
  tall: number;
  rot: number;
  size: number;
  /** For signposts, and the name of a geyser. */
  label?: string;
}

/** Above this rise per metre the ground is a cliff: nobody walks up it. */
export const CLIFF = 0.85;

export class Zone {
  readonly data: ZoneData;
  readonly n: number;
  /** Game radius of the playable circle. */
  readonly R: number;
  /** Game metres between height samples. */
  readonly step: number;
  readonly h: Float32Array;
  readonly lowest: number;
  readonly props: Prop[] = [];
  readonly landmarks: (Landmark & { gx: number; gy: number })[];
  readonly station: { x: number; y: number; yaw: number };
  /** 1 where you can walk to from the ranger cabin and back (the largest region not cut off by cliffs). */
  readonly reach: Uint8Array;
  private buckets = new Map<number, Prop[]>();
  private static BUCKET = 8;

  constructor(data: ZoneData) {
    this.data = data;
    this.n = data.n;
    this.R = data.realRadius / SCALE;
    this.step = (2 * this.R) / (this.n - 1);
    const raw = new Int16Array(Uint8Array.from(atob(data.heights), (c) => c.charCodeAt(0)).buffer);
    let lo = Infinity;
    for (const v of raw) lo = Math.min(lo, v);
    this.lowest = lo;
    this.h = Float32Array.from(raw, (v) => (v - lo) / SCALE);
    this.landmarks = data.landmarks.map((m) => ({ ...m, gx: m.x / SCALE, gy: m.y / SCALE }));
    this.reach = this.largestRegion();
    this.station = this.findStation();
    this.populate();
  }

  /** Ground height, bilinear between samples; clamps outside the grid. */
  height(x: number, y: number): number {
    const n = this.n;
    const fx = Math.max(0, Math.min(n - 1.001, (x + this.R) / this.step));
    const fy = Math.max(0, Math.min(n - 1.001, (y + this.R) / this.step));
    const c = Math.floor(fx), r = Math.floor(fy), tx = fx - c, ty = fy - r;
    const i = r * n + c, h = this.h;
    return h[i] * (1 - tx) * (1 - ty) + h[i + 1] * tx * (1 - ty) + h[i + n] * (1 - tx) * ty + h[i + n + 1] * tx * ty;
  }

  /** Steepness as rise per metre. */
  slope(x: number, y: number): number {
    const e = this.step;
    return Math.hypot(this.height(x + e, y) - this.height(x - e, y), this.height(x, y + e) - this.height(x, y - e)) / (2 * e);
  }

  inside(x: number, y: number, margin = 0): boolean { return x * x + y * y <= (this.R - margin) ** 2; }

  /** On the main walkable ground (not a ledge cut off by cliffs). */
  reachable(x: number, y: number): boolean {
    const c = Math.round((x + this.R) / this.step), r = Math.round((y + this.R) / this.step);
    return c >= 0 && r >= 0 && c < this.n && r < this.n && this.reach[r * this.n + c] === 1;
  }

  /** Flood fill over sample points joined by slopes gentle enough to walk both ways. */
  private largestRegion(): Uint8Array {
    const n = this.n, lab = new Int32Array(n * n).fill(-1);
    const ok = (i: number) => this.inside(-this.R + (i % n) * this.step, -this.R + Math.floor(i / n) * this.step, 1);
    let best = -1, bestSize = 0, id = 0;
    for (let s = 0; s < n * n; s++) {
      if (lab[s] >= 0 || !ok(s)) continue;
      let size = 0;
      const st = [s];
      lab[s] = id;
      while (st.length) {
        const i = st.pop()!, c = i % n, r = (i / n) | 0;
        size++;
        for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const cc = c + dc, rr = r + dr;
          if (cc < 0 || rr < 0 || cc >= n || rr >= n) continue;
          const j = rr * n + cc;
          if (lab[j] >= 0 || !ok(j) || Math.abs(this.h[j] - this.h[i]) / this.step >= CLIFF) continue;
          lab[j] = id;
          st.push(j);
        }
      }
      if (size > bestSize) { bestSize = size; best = id; }
      id++;
    }
    return Uint8Array.from(lab, (l) => (l === best ? 1 : 0));
  }

  /** Props near (x, y), from a coarse spatial hash. */
  near(x: number, y: number, reach: number): Prop[] {
    const B = Zone.BUCKET, out: Prop[] = [];
    const c0 = Math.floor((x - reach) / B), c1 = Math.floor((x + reach) / B);
    const r0 = Math.floor((y - reach) / B), r1 = Math.floor((y + reach) / B);
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
      const b = this.buckets.get(r * 4096 + c);
      if (b) out.push(...b);
    }
    return out;
  }

  /** The bush you're standing in, if any. */
  bushAt(x: number, y: number): Prop | null {
    for (const p of this.near(x, y, 3)) if (p.kind === "bush" && Math.hypot(p.x - x, p.y - y) < p.size * 1.1) return p;
    return null;
  }

  private add(p: Prop) {
    this.props.push(p);
    const B = Zone.BUCKET, key = Math.floor(p.y / B) * 4096 + Math.floor(p.x / B);
    let b = this.buckets.get(key);
    if (!b) this.buckets.set(key, (b = []));
    b.push(p);
  }

  private free(x: number, y: number, r: number): boolean {
    if (!this.inside(x, y, r + 2)) return false;
    for (const p of this.near(x, y, r + 6)) if (Math.hypot(p.x - x, p.y - y) < r + Math.max(p.r, p.kind === "bush" ? p.size : 0) + 0.6) return false;
    return true;
  }

  /**
   * The ranger cabin: flat ground near the edge, at about the zone's typical
   * height. A cabin on the valley floor under a rim a kilometre up would leave
   * rangers climbing for the whole hunt.
   */
  private findStation() {
    const hs: number[] = [];
    for (let i = 0; i < this.reach.length; i++) if (this.reach[i]) hs.push(this.h[i]);
    hs.sort((a, b) => a - b);
    const median = hs[Math.floor(hs.length / 2)] ?? 0;
    const relief = (hs[hs.length - 1] ?? 1) - (hs[0] ?? 0) || 1;
    let best = { x: 0, y: -this.R * 0.8, yaw: 0, s: Infinity };
    for (let k = 0; k < 72; k++) {
      const a = (k / 72) * Math.PI * 2, d = this.R * 0.8;
      const x = Math.cos(a) * d, y = Math.sin(a) * d;
      if (!this.reachable(x, y)) continue;
      let s = 0;
      for (const [dx, dy] of [[0, 0], [6, 0], [-6, 0], [0, 6], [0, -6]]) s += this.slope(x + dx, y + dy);
      s += (Math.abs(this.height(x, y) - median) / relief) * 4;
      if (s < best.s) best = { x, y, yaw: Math.atan2(-y, -x), s };
    }
    return { x: best.x, y: best.y, yaw: best.yaw };
  }

  /**
   * Columns and balanced rocks, in lines along the two ways the rock cracks, some lines side by side with a passage
   * between them. A person always fits between two rocks (they are 0.7 m across), and brush grows at their feet.
   */
  private raiseColumns(r: () => number) {
    const joint = r() * Math.PI, GAP = 1.5;
    const raise = (x: number, y: number) => {
      const top = r() < 0.16, size = top ? 0.9 + r() * 0.7 : 0.9 + r() ** 2 * 1.1, rad = (top ? 1.05 : 1) * size;
      if (Math.hypot(x - this.station.x, y - this.station.y) < 16 || this.slope(x, y) > 1.3 || !this.free(x, y, rad + GAP - 0.6)) return;
      this.add({ kind: top ? "balanced" : "column", x, y, r: rad, tall: top ? 5 * size : 6 + r() * 6 + size * 3, rot: r() * Math.PI * 2, size });
    };
    for (let k = 0; k < 64; k++) {
      const a = r() * Math.PI * 2, d = Math.sqrt(r()) * this.R * 0.94, x0 = Math.cos(a) * d, y0 = Math.sin(a) * d;
      const way = joint + (r() < 0.65 ? 0 : Math.PI / 2) + (r() - 0.5) * 0.3, ux = Math.cos(way), uy = Math.sin(way);
      const long = 4 + Math.floor(r() * 5), rows = r() < 0.4 ? 2 : 1;
      for (let row = 0; row < rows; row++) for (let i = 0; i < long; i++) {
        const along = (i - long / 2) * (3.9 + r() * 0.8), off = row * 6.5 + (r() - 0.5) * 1.2;
        raise(x0 + ux * along - uy * off, y0 + uy * along + ux * off);
      }
      const size = 1.1 + r() * 0.5, bx = x0 - uy * 3.2, by = y0 + ux * 3.2;
      if (this.slope(bx, by) < 0.7 && this.free(bx, by, size)) this.add({ kind: "bush", x: bx, y: by, r: 0, tall: 1.3 * size, rot: r() * Math.PI * 2, size });
    }
  }

  /** Scatter the props. Seeded by the zone, so every player gets the same park. */
  private populate() {
    const r = rng(hashString(this.data.id));
    const R = this.R, st = this.station;
    this.add({ kind: "cabin", x: st.x, y: st.y, r: 4.2, tall: 5, rot: st.yaw, size: 1 });
    // A little campground near the cabin: tents, tables, an outhouse.
    const camp = { x: st.x * 0.55, y: st.y * 0.55 };
    for (let k = 0, placed = 0; k < 200 && placed < 9; k++) {
      const a = r() * Math.PI * 2, d = 6 + r() * 18;
      const x = camp.x + Math.cos(a) * d, y = camp.y + Math.sin(a) * d;
      if (this.slope(x, y) > 0.25 || !this.free(x, y, 2)) continue;
      const kind: PropKind = placed === 0 ? "outhouse" : placed % 3 === 0 ? "table" : "tent";
      this.add({ kind, x, y, r: kind === "tent" ? 1.4 : kind === "outhouse" ? 0.9 : 1.1, tall: kind === "table" ? 0.8 : 2.2, rot: r() * Math.PI * 2, size: 1 });
      placed++;
    }
    // Geyser basins: a cone at each named geyser, a hot pool at each spring.
    // Neither hides you (they're low), but you can't walk into them.
    const hot: Prop[] = [];
    for (const m of this.landmarks) {
      if ((m.kind !== "geyser" && m.kind !== "spring") || !this.inside(m.gx, m.gy, 6) || !this.free(m.gx, m.gy, 2)) continue;
      const pool = /pool|spring/i.test(m.name);
      const size = /grand prismatic|excelsior/i.test(m.name) ? 3 : /old faithful|castle|grand geyser|beehive/i.test(m.name) ? 1.6 : 0.8 + r() * 0.5;
      const p: Prop = pool ? { kind: "pool", x: m.gx, y: m.gy, r: 2.6 * size, tall: 0, rot: r() * Math.PI * 2, size }
        : { kind: "geyser", x: m.gx, y: m.gy, r: 1.1 * size, tall: 1.2 * size, rot: r() * Math.PI * 2, size, label: m.name };
      this.add(p);
      hot.push(p);
    }
    // Signposts at the named places, beside the geyser if there is one.
    for (const m of this.landmarks) {
      const by = hot.find((p) => p.x === m.gx && p.y === m.gy);
      const x = by ? m.gx + by.r + 1.5 : m.gx, y = m.gy;
      if (!this.inside(x, y, 2) || this.slope(x, y) > CLIFF) continue;
      this.add({ kind: "sign", x, y, r: 0.2, tall: 2, rot: r() * Math.PI, size: 1, label: m.name });
    }
    // Nothing grows on the hot ground round them.
    const scalded = (x: number, y: number) => hot.some((p) => Math.hypot(p.x - x, p.y - y) < p.r + 10);
    if (this.data.rocks) this.raiseColumns(r);
    // Trees, bushes, boulders and logs, thinning out on steep rock. In the desert the trees are saguaros, standing
    // apart, with barrel cacti and prickly pear between them; among oaks and junipers it's agaves.
    const sequoia = this.data.trees === "sequoia", desert = this.data.trees === "desert", oaks = this.data.trees === "oak";
    const target = { tree: sequoia ? 160 : desert ? 150 : oaks ? 340 : 520, cactus: desert ? 220 : oaks ? 130 : 0, bush: 320, boulder: 140, log: desert ? 0 : 50 };
    const tries = (kind: keyof typeof target, place: (x: number, y: number, s: number) => boolean) => {
      for (let k = 0, n = 0; k < target[kind] * 12 && n < target[kind]; k++) {
        const a = r() * Math.PI * 2, d = Math.sqrt(r()) * R;
        if (place(Math.cos(a) * d, Math.sin(a) * d, this.slope(Math.cos(a) * d, Math.sin(a) * d))) n++;
      }
    };
    // Forest grows in patches: a low-frequency mask from a few random clumps.
    const clumps = Array.from({ length: 14 }, () => { const a = r() * Math.PI * 2, d = Math.sqrt(r()) * R; return [Math.cos(a) * d, Math.sin(a) * d, 25 + r() * 45] as const; });
    const forest = (x: number, y: number) => clumps.reduce((m, [cx, cy, cr]) => Math.max(m, 1 - Math.hypot(x - cx, y - cy) / cr), 0);
    tries("tree", (x, y, s) => {
      if (s > 0.9 || r() > 0.15 + forest(x, y) * 0.85 || scalded(x, y)) return false;
      if (desert) {
        const size = 0.75 + r() * 0.45;
        if (!this.free(x, y, 3)) return false;
        this.add({ kind: "saguaro", x, y, r: 0.35 * size, tall: 7 * size, rot: r() * Math.PI * 2, size });
        return true;
      }
      const low = oaks ? r() : 1;
      if (low < 0.72) {
        const kind = low < 0.45 ? "oak" : "juniper", size = 0.8 + r() * 0.5;
        if (!this.free(x, y, 1.4)) return false;
        this.add({ kind, x, y, r: 0.3 * size, tall: (kind === "oak" ? 4.6 : 3.5) * size, rot: r() * Math.PI * 2, size });
        return true;
      }
      const big = sequoia && r() < 0.55;
      const kind: PropKind = big ? "sequoia" : "pine";
      const size = big ? 0.8 + r() * 0.6 : 0.7 + r() * 0.6;
      const rad = big ? 1.6 * size : 0.35 * size;
      if (!this.free(x, y, rad + 1)) return false;
      this.add({ kind, x, y, r: rad, tall: big ? 40 * size : 14 * size, rot: r() * Math.PI * 2, size });
      return true;
    });
    tries("cactus", (x, y, s) => {
      if (s > 0.6) return false;
      const size = 0.8 + r() * 0.6;
      if (!this.free(x, y, size)) return false;
      this.add({ kind: oaks ? "agave" : "cactus", x, y, r: 0.45 * size, tall: 0.8 * size, rot: r() * Math.PI * 2, size });
      return true;
    });
    tries("bush", (x, y, s) => {
      if (s > 0.7 || scalded(x, y)) return false;
      const size = 1.1 + r() * 0.7;
      if (!this.free(x, y, size)) return false;
      this.add({ kind: "bush", x, y, r: 0, tall: 1.3 * size, rot: r() * Math.PI * 2, size });
      return true;
    });
    tries("boulder", (x, y, s) => {
      if (s > CLIFF) return false;
      const size = 0.6 + r() ** 2 * 2.6;
      if (!this.free(x, y, size)) return false;
      this.add({ kind: "boulder", x, y, r: size * 0.9, tall: size * 1.4, rot: r() * Math.PI * 2, size });
      return true;
    });
    tries("log", (x, y, s) => {
      if (s > 0.4 || scalded(x, y) || !this.free(x, y, 2.5)) return false;
      this.add({ kind: "log", x, y, r: 0.6, tall: 0.7, rot: r() * Math.PI, size: 0.8 + r() * 0.6 });
      return true;
    });
  }
}

const cache = new Map<string, Zone>();
/** The built zone with this id. Ground that isn't here yet (see zoneLoaded) stands in the first surveyed zone until it is. */
export function zoneById(id: string): Zone {
  let z = cache.get(id);
  if (!z) {
    const data = ground.get(id) ?? SURVEYED[0];
    z = new Zone(data);
    cache.set(data.id, z);
  }
  return z;
}

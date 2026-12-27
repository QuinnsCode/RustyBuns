// Where a ship's fire comes from. Every heavy weapon has a place on the hull: a turret that swings round to its mark, a
// pair of rails, a bay whose doors open, and an armoured trunk that brings it power from the reactors amidships. A
// volley says roughly where on the ship it wants to come from, and gets the nearest mount of the right kind that can
// see its mark. The mounts are seated on the hull's own deck, wherever that is. All of it is worked out from the second asked for.
import * as THREE from "three";
import type { ShipKind } from "../names.ts";
import { SHEETS } from "../view/sheets.ts";
import { V, beam, loft, merge, rod } from "../view/piece.ts";
import type { Fire, Vec } from "./fx.ts";
import { type FineGuns, fineSpec, gameKind } from "./fine.ts";
import { charge, recoil } from "./ships/firing.ts";
import type { FilmKind, FilmSpec } from "./ships/specs.ts";
import { TIPS } from "./missiles.ts";
import { chance, smooth, type Tip, type Volley } from "./staging.ts";

/** Three beams that meet on the mark; a pair of long rails; a pair of heavy barrels; a missile bay under doors; four small barrels; a box of torpedo tubes; one very long ribbed gun with a bell for a mouth, that is only there on a ship that uses it. */
export type Works = "phase" | "rail" | "heavy" | "bay" | "guard" | "slag" | "box" | "horn";
/** What throws each kind of shot. The lance has the whole ship for a barrel. */
export const WORKS: { readonly [G in Volley["gun"]]: Works | null } = { phase: "phase", ballista: "rail", heat: "heavy", bolt: "heavy", missile: "bay", pdc: "guard", flak: "slag", torp: "box", boom: "horn", lance: null };

/** A seat: how far along the hull and out from its middle (metres, one to each side unless `z` is 0), on its back or its belly. */
type Seat = readonly [works: Works, x: number, z: number, belly?: true];
const NAVY = 0.62;
/** How big a ship's mounts are, and where they sit. */
const FITS: { readonly [K in ShipKind]?: { size: number; seats: readonly Seat[] } } = {
  dreadnought: { size: 1.15, seats: [["rail", 1080, 178], ["phase", 700, 262], ["heavy", 330, 345], ["phase", -40, 430], ["bay", -430, 440], ["rail", -780, 600], ["heavy", -1180, 660], ["guard", 1330, 120], ["guard", 520, 385], ["guard", -250, 560], ["guard", -960, 760], ["phase", 760, 0, true], ["rail", 1080, 0, true], ["heavy", 420, 250, true], ["bay", 380, 0, true], ["guard", 900, 230, true], ["guard", -100, 480, true], ["box", 1400, 0, true]] },
  destroyer: { size: NAVY, seats: [["rail", 230, 108], ["phase", 20, 170], ["heavy", -190, 235], ["bay", -400, 210], ["guard", 420, 78], ["guard", -90, 262], ["guard", -480, 330], ["phase", 330, 0, true], ["rail", 480, 0, true], ["heavy", 160, 120, true], ["bay", 90, 0, true], ["guard", 300, 90, true], ["guard", -100, 230, true], ["box", 560, 0, true]] },
  frigate: { size: 0.4, seats: [["phase", 150, 0], ["rail", 40, 60], ["heavy", -40, 95], ["bay", -190, 90], ["guard", 210, 40], ["guard", -110, 150], ["box", 180, 0, true], ["guard", 60, 60, true]] },
  carrier: { size: 0.85, seats: [["heavy", 330, 0], ["heavy", -80, 190], ["bay", 90, 120], ["guard", 420, 90], ["guard", -330, 190], ["phase", 180, 0], ["rail", -180, 0], ["box", 300, 0, true], ["guard", 100, 160, true], ["heavy", -120, 0, true]] },
  bulwark: { size: 0.8, seats: [["heavy", 360, 0], ["heavy", -120, 170], ["bay", 120, 0], ["guard", 460, 110], ["guard", -330, 200], ["box", 380, 0, true]] },
  cruiser: { size: 0.5, seats: [["heavy", 170, 0], ["heavy", -230, 0], ["bay", 20, 0], ["guard", 440, 40], ["guard", -90, 60], ["phase", 390, 0], ["rail", -330, 0], ["box", 430, 0, true], ["heavy", 60, 0, true], ["horn", 150, 0]] },
  corvette: { size: 0.32, seats: [["heavy", 60, 0], ["bay", -40, 0], ["guard", 140, 0], ["box", 90, 0, true]] },
};

export type Mount = {
  works: Works; /** On the hull's own frame, metres. */ at: THREE.Vector3; /** 1 on its back, -1 on its belly. */ up: 1 | -1; size: number; /** The ship is built round it: she turns to aim it. */ fixed?: true;
  /** What it is told to do, first to last: from when to when, and which way its mark is, in its own frame. */
  jobs: { start: number; end: number; way: (t: number) => THREE.Vector3 }[];
  /** Every second it lets go of something, and what the next in its bay carries. */
  shots: number[]; tip: Tip;
  /** Its power's way out from the middle of the ship. */
  feed: THREE.Vector3[];
  root: THREE.Group; head: THREE.Group; arms: THREE.Group; doors: THREE.Object3D[];
  /** On a film ship: how full its barrel is, and what runs back when it fires (nothing: all of it does). */
  film: { lit: { value: number }; slide: THREE.Object3D | null } | null;
};

const PAINT = { navy: { hull: 0x77838f, dark: 0x232930, trim: 0x9aa6b2 }, rim: { hull: 0x6e4a34, dark: 0x26201c, trim: 0xa87a3c } } as const;
type Part = readonly [THREE.BufferGeometry, keyof (typeof PAINT)["navy"]];
const box = (x: number, y: number, z: number, l: number, h: number, w: number) => new THREE.BoxGeometry(l, h, w).translate(x, y, z);
const drum = (r: number, h: number, y: number, seg = 28, top = r) => new THREE.CylinderGeometry(top, r, h, seg).translate(0, y + h / 2, 0);
const tube = (from: number, to: number, y: number, z: number, r: number, seg = 14) => rod(V(from, y, z), V(to, y, z), r, seg);
const both = (f: (s: 1 | -1) => Part[]): Part[] => [...f(1), ...f(-1)];

/** How far up the hinge is, and where the barrels end, in metres of a full-size mount. */
const HINGE: { readonly [W in Works]: number } = { phase: 52, rail: 58, heavy: 50, bay: 0, guard: 20, slag: 34, box: 46, horn: 78 };
export const ENDS: { readonly [W in Works]: readonly Vec[] } = {
  phase: [[176, 0, -30], [184, 12, 0], [176, 0, 30]], rail: [[352, 0, 0]], heavy: [[226, 0, -24], [226, 0, 24]], guard: [[58, 4, -5], [58, 4, 5], [58, -4, -5], [58, -4, 5]], slag: [[86, 0, -15], [86, 0, 15]], box: [[92, 14, -24], [92, 14, 24], [92, -14, -24], [92, -14, 24]],
  horn: [[1010, 0, 0]],
  bay: Array.from({ length: 8 }, (_, i): Vec => [(i % 4) * 38 - 57, 0, i < 4 ? -21 : 21]),
};
/** Its ring, what turns, and what tilts. */
const BUILDS: { readonly [W in Works]: { foot: Part[]; head: Part[]; arms: Part[] } } = {
  phase: {
    foot: [[drum(74, 14, -6), "dark"], [drum(64, 16, 6), "hull"], [drum(68, 5, 18), "trim"]],
    head: [[loft([[-78, 34, 34, 0], [-52, 50, 52, 0], [30, 50, 50, 0], [70, 40, 26, 0]], 8).translate(0, 20, 0), "hull"], ...both((s) => [[box(4, 50, s * 52, 74, 44, 12), "trim"], [box(-62, 44, s * 24, 40, 22, 26), "dark"]])],
    arms: [[box(18, 0, 0, 56, 36, 78), "dark"], ...ENDS.phase.flatMap(([x, y, z]): Part[] => [[tube(20, x - 12, y, z, 6.5), "hull"], [tube(x - 34, x - 4, y, z, 10.5), "trim"], ...[52, 72, 92, 112].map((at): Part => [tube(at, at + 7, y, z, 11), "dark"]), [tube(x - 8, x, y, z, 8), "dark"]])],
  },
  rail: {
    foot: [[drum(80, 14, -6), "dark"], [drum(70, 18, 6), "hull"]],
    head: [[box(-10, 34, 0, 150, 22, 96), "hull"], ...both((s) => [[box(0, 58, s * 44, 92, 52, 14), "hull"], [tube(-104, -34, 50, s * 32, 17), "trim"], [tube(-112, -104, 50, s * 32, 19), "dark"]])],
    arms: [[box(-46, 0, 0, 92, 44, 54), "dark"], [box(110, -17, 0, 330, 8, 34), "dark"], ...both((s) => [[box(150, 0, s * 13, 404, 26, 9), "hull"]]), ...Array.from({ length: 9 }, (_, i): Part[] => [[box(-4 + i * 40, 17, 0, 12, 12, 46), "trim"], [box(-4 + i * 40, 0, 21, 12, 40, 8), "trim"], [box(-4 + i * 40, 0, -21, 12, 40, 8), "trim"]]).flat()],
  },
  heavy: {
    foot: [[drum(70, 14, -6), "dark"], [drum(60, 14, 6), "hull"]],
    head: [[loft([[-84, 40, 36, 0], [-50, 56, 50, 0], [24, 56, 46, 0], [64, 44, 22, 0]], 8).translate(0, 18, 0), "hull"], [box(-92, 40, 0, 26, 26, 64), "dark"]],
    arms: ENDS.heavy.flatMap(([x, y, z]): Part[] => [[tube(6, x, y, z, 9), "hull"], [tube(6, 96, y, z, 14), "dark"], [tube(x - 30, x - 6, y, z, 13), "trim"], [tube(x - 4, x + 0.5, y, z, 6), "dark"]]),
  },
  horn: {
    foot: [[drum(116, 16, -6), "dark"], [drum(102, 24, 8), "hull"], [drum(108, 6, 28), "trim"]],
    head: [[loft([[-190, 50, 70, 0], [-120, 84, 92, 0], [40, 84, 88, 0], [96, 60, 60, 0]], 8).translate(0, 38, 0), "hull"], ...both((s) => [[box(10, 78, s * 66, 120, 84, 20), "trim"], [tube(-210, -70, 74, s * 44, 24), "dark"]])],
    arms: [[tube(-60, 965, 0, 0, 23, 20), "hull"], [tube(-90, 120, 0, 0, 42, 20), "dark"], ...Array.from({ length: 13 }, (_, i): Part => [tube(170 + i * 58, 192 + i * 58, 0, 0, 37 - i * 0.7, 20), i % 3 ? "dark" : "trim"]), ...both((s) => [[box(430, -30, s * 16, 760, 12, 8), "trim"]]),
      ...[0, 1, 2, 3].map((i): Part => [tube(930 + i * 20, 951 + i * 20, 0, 0, 30 + i * 8, 24), i === 3 ? "trim" : "hull"])],
  },
  // Only the film ships carry one, and guns.ts draws it.
  slag: { foot: [], head: [], arms: [] },
  guard: { foot: [[drum(22, 12, -5, 18), "dark"], [drum(18, 10, 5, 18), "hull"]], head: [[new THREE.SphereGeometry(17, 18, 12).translate(0, 18, 0), "trim"], [box(-16, 20, 0, 18, 18, 22), "dark"]], arms: [[box(12, 0, 0, 20, 16, 18), "dark"], ...ENDS.guard.map(([x, y, z]): Part => [tube(16, x, y, z, 2.2, 8), "hull"])] },
  box: { foot: [[drum(50, 12, -6), "dark"], [drum(42, 14, 5), "hull"]], head: [...both((s): Part[] => [[box(-6, 36, s * 52, 70, 46, 10), "hull"]])], arms: [[box(10, 0, 0, 150, 62, 90), "hull"], [box(86, 0, 0, 6, 68, 96), "trim"], ...ENDS.box.map(([x, y, z]): Part => [tube(x - 6, x - 1, y, z, 11), "dark"])] },
  bay: {
    foot: [[box(0, 2, 0, 204, 20, 126), "dark"], ...both((s) => [[box(0, 10, s * 66, 222, 26, 14), "hull"], [box(s * 106, 10, 0, 14, 26, 132), "hull"]]), ...ENDS.bay.map(([x, , z]): Part => [new THREE.CylinderGeometry(16.5, 16.5, 3, 18, 1).translate(x, 13, z), "trim"])],
    head: [], arms: [],
  },
};
/** One leaf of a bay's doors, its hinge along the outside edge. */
const LEAF: Part[] = [[box(0, 5, -30, 200, 9, 60), "hull"], ...[-66, -22, 22, 66].map((x): Part => [box(x, 11, -30, 12, 5, 54), "trim"])];

/** Its pieces in one, each in its own paint. */
function painted(parts: readonly Part[], side: "navy" | "rim"): THREE.BufferGeometry {
  const geo = merge(parts.map(([g]) => g)), tint = new Float32Array(geo.getAttribute("position").count * 3), c = new THREE.Color();
  let at = 0;
  for (const [g, coat] of parts) { c.setHex(PAINT[side][coat]); for (let i = 0, n = (g.index ?? g.getAttribute("position")).count; i < n; i++) c.toArray(tint, 3 * at++); }
  geo.setAttribute("color", new THREE.BufferAttribute(tint, 3));
  return geo;
}
const STEEL = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.52, metalness: 0.5 });
const built = new Map<string, THREE.BufferGeometry>();
const once = (key: string, make: () => THREE.BufferGeometry) => { let g = built.get(key); if (!g) built.set(key, (g = make())); return g; };
const solidIn = (metal: THREE.Material) => (geo: THREE.BufferGeometry) => { const m = new THREE.Mesh(geo, metal); m.castShadow = m.receiveShadow = true; return m; };

/** Seconds a mount takes to come round, and a bay's doors to open. */
const SLEW = 4.5, OPENS = 2.4;
const near = (a: number, b: number, k: number) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;

/** A ship's weapons, seated on her. */
export class Mounts {
  readonly all: Mount[] = [];
  /** Her trunks and capacitor banks: they are part of the deck. */
  readonly deck = new THREE.Group();
  private seated = new Map<Volley, Mount>();
  /** Where each kind of gun's barrels end: the film guns have their own. */
  ends = ENDS;
  /** When they are all brought round, and to where. */
  ready: { at: number; way: (t: number) => THREE.Vector3 } | null = null;
  constructor(readonly kind: FilmKind, hull: THREE.Object3D, guns?: FineGuns | null, own?: FilmSpec["guns"]) {
    const sheet = SHEETS[gameKind(kind)], fits = FITS[gameKind(kind)], solid = solidIn(guns?.metal ?? STEEL), made = own && guns ? guns : null;
    const fit = own ? { size: own.size, seats: own.seats.map((s) => ({ ...s, feed: s.feed as readonly (readonly [number, number])[] | undefined })) } : fits && { size: fits.size, seats: fits.seats.map(([works, x, z, belly]) => ({ works, x, z, belly: !!belly, feed: undefined, size: undefined, alone: undefined, fixed: undefined })) }, side = sheet.side, tall = sheet.height * 2, ray = new THREE.Raycaster();
    if (made) this.ends = made.ENDS;
    if (!fit) return;
    hull.updateMatrixWorld(true);
    /** The deck at a place, seen from straight above it (or below). */
    const deck = (x: number, z: number, up: 1 | -1) => { ray.set(V(x, up * tall, z), V(0, -up, 0)); const hit = ray.intersectObject(hull, true)[0]; return hit ? hit.point.y : null; };
    const trunks: Part[] = [];
    for (const { works, x, z: out, belly, feed: runs, size: own1, alone, fixed } of fit.seats) for (const z of alone ? [out] : out ? [out, -out] : [0]) {
      const k = own1 ?? fit.size;
      // The gun a ship is built round: all of it that moves is its barrel, running back.
      if (fixed !== undefined && made) {
        const root = new THREE.Group(), head = new THREE.Group(), arms = new THREE.Group(), skin = made.skin(), barrel = made.slung(k, [x, fixed, z]), slide = barrel && solidIn(skin.material)(barrel);
        root.position.set(x, fixed, z); root.scale.setScalar(k); arms.position.y = HINGE[works]; if (slide) arms.add(slide); head.add(arms); root.add(head);
        this.all.push({ works, at: root.position.clone(), up: 1, size: k, jobs: [], shots: [], tip: "breach", feed: [], root, head, arms, doors: [], film: { lit: skin.charge, slide }, fixed: true });
        continue;
      }
      const up = belly ? -1 : 1, r = 46 * k, feet = [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]].flatMap(([a, b]) => deck(x + a!, z + b!, up) ?? []);
      if (!feet.length) continue;
      // Level on its highest corner: a ring of its own fills the rest.
      const y = up * Math.max(...feet.map((v) => v * up)), root = new THREE.Group(), head = new THREE.Group(), arms = new THREE.Group(), b = BUILDS[works], doors: THREE.Object3D[] = [];
      root.position.set(x, y, z); root.rotation.x = belly ? Math.PI : 0; root.scale.setScalar(k);
      const sunk = Math.max(0, ...feet.map((v) => Math.abs(v - y))) / k;
      const skin = made?.skin() ?? null, lay = skin && solidIn(skin.material);
      let slide: THREE.Object3D | null = null;
      if (made && lay) {
        const g = made.gun(works, k), under = sunk > 2 ? made.plinth(works, k, sunk) : null;
        root.add(lay(g.foot), head);
        if (under) root.add(lay(under));
        if (g.head) head.add(lay(g.head));
        if (g.arms) { arms.position.y = HINGE[works]; arms.add(lay(g.arms)); head.add(arms); }
        if (g.slide) arms.add((slide = lay(g.slide)));
        if (g.leaf) for (const s of [1, -1] as const) { const leaf = lay(g.leaf), hinge = new THREE.Group(); hinge.position.set(0, 18, s * 60); hinge.rotation.y = s > 0 ? 0 : Math.PI; hinge.add(leaf); root.add(hinge); doors.push(leaf); }
      } else {
      root.add(solid(once(`${side}-${works}-foot`, () => painted(b.foot, side))), head);
      if (sunk > 6) root.add(solid(painted([[works === "bay" ? box(0, -sunk / 2 - 4, 0, 226, sunk + 10, 138) : drum((works === "guard" ? 24 : 78) * 1.04, sunk + 8, -sunk - 6), "hull"]], side)));
      if (b.head.length) head.add(solid(once(`${side}-${works}-head`, () => painted(b.head, side))));
      if (b.arms.length) { arms.position.y = HINGE[works]; arms.add(solid(once(`${side}-${works}-arms`, () => painted(b.arms, side)))); head.add(arms); }
      if (works === "bay") for (const s of [1, -1] as const) { const leaf = solid(once(`${side}-leaf`, () => painted(LEAF, side))), hinge = new THREE.Group(); hinge.position.set(0, 18, s * 60); hinge.rotation.y = s > 0 ? 0 : Math.PI; hinge.add(leaf); root.add(hinge); doors.push(leaf); }
      }
      // Power: from the reactors, amidships and aft, out along the deck to it, and a bank beside it that holds the next shot.
      const feed: THREE.Vector3[] = [], from = V(-sheet.length * 0.12, 0, Math.sign(z) * Math.min(Math.abs(z), 70 * k));
      if (runs ? runs.length : works !== "guard" && works !== "slag" && works !== "horn") {
        for (const [px, pz] of runs?.map(([a, b]) => [a, b * (Math.sign(z) || 1)] as const) ?? ([[from.x, from.z], [x - 130 * k, from.z], [x - 130 * k, z], [x - 66 * k, z]] as const)) { const last = feed.at(-1), steps = last ? Math.max(1, Math.round(Math.hypot(px - last.x, pz - last.z) / (110 * k))) : 1; for (let i = 1; i <= steps; i++) { const qx = last ? last.x + ((px - last.x) * i) / steps : px, qz = last ? last.z + ((pz - last.z) * i) / steps : pz, dy = deck(qx, qz, up); if (dy !== null) feed.push(V(qx, dy + up * 7 * k, qz)); } }
        if (made && lay) {
          const line = made.trunk(feed.map((p) => [p.x, p.y - up * 7 * k, p.z] as const), k, up);
          if (line) this.deck.add(lay(line));
          for (const s of [1, -1]) { const bx = x - 118 * k, bz = z + s * 48 * k, by = deck(bx, bz, up); if (by !== null) { const m = lay(made.bank(k)); m.position.set(bx, by, bz); m.rotation.x = up < 0 ? Math.PI : 0; m.scale.setScalar(k); this.deck.add(m); } }
        } else {
        feed.slice(1).forEach((p, i) => { const q = feed[i]!; if (p.distanceTo(q) > 4 && Math.abs(p.y - q.y) < 70 * k) { trunks.push([beam(q, p, 19 * k, 14 * k), "dark"]); trunks.push([beam(q.clone().lerp(p, 0.42).add(V(0, up * 3 * k, 0)), q.clone().lerp(p, 0.58).add(V(0, up * 3 * k, 0)), 27 * k, 17 * k), "trim"]); } });
        for (const s of [1, -1]) { const bx = x - 118 * k, bz = z + s * 48 * k, by = deck(bx, bz, up); if (by !== null) { trunks.push([box(bx, by + up * 11 * k, bz, 62 * k, 28 * k, 40 * k), "hull"]); for (let i = 0; i < 5; i++) trunks.push([box(bx + (i - 2) * 11 * k, by + up * 27 * k, bz, 4 * k, 12 * k, 36 * k), "trim"]); } }
        }
      }
      this.all.push({ works, at: V(x, y, z), up, size: k, jobs: [], shots: [], tip: "breach", feed, root, head, arms, doors, film: skin && { lit: skin.charge, slide } });
    }
    if (trunks.length) this.deck.add(solid(painted(trunks, side)));
  }
  /** Nothing to do, before another film is laid down. */
  rest() { this.seated.clear(); this.ready = null; for (const m of this.all) { m.jobs = []; m.shots = []; } }

  /** The mount a volley comes from: of the right kind, on a side that can see its mark, nearest where it was asked to be
   *  and with the least else to do. `way`: which way the mark is, in the ship's own frame. */
  seat(v: Volley, where: Vec, way: (t: number) => THREE.Vector3): Mount | null {
    const had = this.seated.get(v), s = fineSpec(this.kind)?.size ?? SHEETS[gameKind(this.kind)], asked = WORKS[v.gun], works = asked === "slag" && !this.all.some((m) => m.works === "slag") ? "guard" : asked;
    if (had) return had;
    const to = way(v.start).normalize(), cost = (m: Mount) => Math.abs(m.at.x / (s.length / 2) - where[0]) + Math.abs(m.at.z / (s.beam / 2) - where[2]) * 0.8 + (to.y * m.up < -0.03 ? 6 : 0) + (where[1] * m.up < 0 ? 2 : 0) + (m.works === "bay" ? 0 : Math.max(0, -to.z * Math.sign(m.at.z)) * 0.5) + m.jobs.filter((j) => v.start < j.end + 0.6 && v.end > j.start - 0.6).length * 0.7;
    const m = this.all.filter((m) => m.works === works).sort((a, b) => cost(a) - cost(b))[0];
    if (!m) return null;
    m.jobs.push({ start: v.start, end: v.end, way }); m.jobs.sort((a, b) => a.start - b.start); if (v.tip) m.tip = v.tip;
    this.seated.set(v, m);
    return m;
  }

  /** Which way it points at second `t`: it comes round before its first shot, follows its mark, and stays there. */
  points(m: Mount, t: number): { yaw: number; pitch: number } {
    if (m.fixed) return { yaw: 0, pitch: 0 };
    let yaw = m.at.x < -SHEETS[gameKind(this.kind)].length * 0.26 && m.works !== "guard" && m.works !== "slag" ? Math.PI * 0.06 * Math.sign(m.at.z || 1) : 0, pitch = 0.05;
    // Standing to: slowly, one after the next, so nothing shows.
    const early = this.ready ? { start: this.ready.at + 7 + Math.abs(m.at.x) * 0.0012, end: this.ready.at, way: this.ready.way, slow: 7 } : null;
    for (const j of early ? [early, ...m.jobs] : m.jobs) {
      const over = "slow" in j ? 7 : SLEW, k = smooth((t - j.start + over) / (over - 0.5));
      if (!k) { if (j === early) continue; break; }
      const w = j.way(Math.max(j.start, Math.min(t, j.end + 1))), y = w.y * m.up, z = w.z * m.up;
      yaw = near(yaw, Math.atan2(-z, w.x), k); pitch += (Math.min(1.35, Math.max(-0.06, Math.atan2(y, Math.hypot(w.x, z)))) - pitch) * k;
    }
    return { yaw, pitch };
  }
  /** How far back its last shot has thrown it, 0 to 1. */
  private kick(m: Mount, t: number) { const last = m.shots.findLast((s) => s <= t); return last === undefined ? 0 : Math.exp(-(t - last) * 2.6) * Math.min(1, (t - last) * 24); }
  /** The mouth of barrel `n` in the hull's frame, metres; and for a bay, the way out of it. */
  mouth(m: Mount, t: number, n = 0): THREE.Vector3 {
    const all = this.ends[m.works], [x, y, z] = all[n % all.length]!, p = V(x, y, z);
    if (m.works === "bay") p.y = 16; else { const { yaw, pitch } = this.points(m, t); p.applyEuler(new THREE.Euler(0, 0, pitch)); p.y += HINGE[m.works]; p.applyAxisAngle(V(0, 1, 0), yaw); }
    if (m.up < 0) p.set(p.x, -p.y, -p.z);
    return p.multiplyScalar(m.size).add(m.at);
  }

  /** A place on one of its parts, in the hull's frame, metres. `way`: `at` is a direction, not a place. */
  part(m: Mount, t: number, on: "arms" | "head", at: Vec, way = false): THREE.Vector3 {
    const p = V(...at), { yaw, pitch } = this.points(m, t);
    if (on === "arms") { p.applyEuler(new THREE.Euler(0, 0, pitch)); if (!way) p.y += HINGE[m.works]; }
    p.applyAxisAngle(V(0, 1, 0), yaw);
    if (m.up < 0) p.set(p.x, -p.y, -p.z);
    return way ? p : p.multiplyScalar(m.size).add(m.at);
  }
  /** A film gun at second `t`: its barrel filling before a shot and dying back after, and the whole of it thrown back. */
  private fires(m: Mount, film: NonNullable<Mount["film"]>, t: number, live: boolean, yaw: number, pitch: number) {
    const beamed = m.works === "phase", job = beamed ? m.jobs.findLast((j) => j.start <= t) : undefined;
    const next = beamed ? m.jobs.find((j) => j.start > t)?.start : m.shots.find((s) => s > t), was = beamed ? job && Math.min(t, job.end) : m.shots.findLast((s) => s <= t), fired = beamed ? job?.start : was;
    film.lit.value = live ? Math.max(next === undefined ? 0 : charge(m.works, next - t), was === undefined ? 0 : charge(m.works, was - t - 1e-6)) : 0;
    const kick = recoil(m.works, fired === undefined ? -1 : t - fired), body = film.slide && !m.fixed ? 0.16 * kick.back : 0;
    m.head.rotation.y = yaw; m.arms.rotation.z = m.fixed ? 0 : pitch + kick.rear;
    m.head.position.set(-Math.cos(yaw) * body, 0, Math.sin(yaw) * body);
    (film.slide ?? m.arms).position.x = -kick.back * (film.slide ? 1 : Math.cos(pitch));
  }
  /** Everything swung to where it is at second `t`, and its power on its way to it. `place`: from the hull's frame to the world's. */
  at(t: number, fire: Fire, place: (p: THREE.Vector3) => THREE.Vector3, unit: number, live: boolean) {
    for (const m of this.all) {
      if (m.works === "horn" && !m.film) m.root.visible = m.jobs.length > 0;
      if (m.works === "bay") { let open = 0; const from = this.ready?.at ?? Infinity; for (const j of m.jobs) open = Math.max(open, t < j.start ? smooth((t - from) / 5) : 0, smooth((t - j.start + OPENS + 0.4) / OPENS) * (1 - smooth((t - j.end - 1.6) / OPENS))); for (const d of m.doors) d.rotation.x = open * 1.9; if (live && open > 0.1) this.glow(m, t, fire, place, unit, open); continue; }
      const { yaw, pitch } = this.points(m, t), back = this.kick(m, t);
      if (m.film) this.fires(m, m.film, t, live, yaw, pitch);
      else { m.head.rotation.y = yaw; m.arms.rotation.z = pitch; m.arms.position.x = -(m.works === "horn" ? 120 : m.works === "rail" ? 46 : m.works === "heavy" ? 26 : 0) * back * Math.cos(pitch); }
      if (live && this.ready && m.works !== "guard" && m.works !== "slag" && t > this.ready.at && t < this.ready.at + 14) this.flow(m, t, fire, place, m.size * unit, 0x4f8ad0, 0.4 * smooth((t - this.ready.at) / 3) * (1 - smooth((t - this.ready.at - 10) / 4)));
      if (live && m.works !== "guard" && m.works !== "slag" && m.jobs.length) this.charge(m, t, fire, place, unit);
    }
  }
  /** Red working lamps down inside an open bay. */
  private glow(m: Mount, t: number, fire: Fire, place: (p: THREE.Vector3) => THREE.Vector3, unit: number, open: number) {
    for (const n of [0, 3, 4, 7]) { const p = place(this.mouth(m, t, n)); fire.trail([p.x, p.y, p.z], [0.01, 0, 0], 16 * m.size * unit, 0xff4a20, 0.7 * open); }
    for (let n = 0; n < 8; n++) { const p = place(this.mouth(m, t, n)); fire.trail([p.x, p.y, p.z], [0.01, 0, 0], 5 * m.size * unit, TIPS[m.tip].glow, 1.6 * open); }
  }
  /** Light running out along its trunk. */
  private flow(m: Mount, t: number, fire: Fire, place: (p: THREE.Vector3) => THREE.Vector3, w: number, tint: number, full: number) {
    const run = m.feed.length - 1;
    if (run > 0) for (let i = 0; i < 3; i++) { const u = ((t * 0.7 + i / 3) % 1) * run, n = Math.min(run - 1, Math.floor(u)), p = m.feed[n]!.clone().lerp(m.feed[n + 1]!, u - n), q = m.feed[n]!.clone().lerp(m.feed[n + 1]!, Math.max(0, u - n - 0.6)); p.y += m.up * 9 * m.size; q.y += m.up * 9 * m.size; const a = place(p), b = place(q); fire.trail([a.x, a.y, a.z], [b.x - a.x, b.y - a.y, b.z - a.z], 11 * w, tint, 2.4 * full); }
  }
  /** Before it fires, light runs out along its trunk and gathers: at a beam's three lenses, or coil by coil up the rails. */
  private charge(m: Mount, t: number, fire: Fire, place: (p: THREE.Vector3) => THREE.Vector3, unit: number) {
    const beamed = m.works === "phase", next = beamed ? m.jobs.find((j) => j.end > t) : undefined, shot = beamed ? next?.start : m.shots.find((s) => s > t), wait = shot === undefined ? Infinity : shot - t, lead = beamed ? 2.6 : 1.7;
    if (wait > lead) return;
    const full = wait < 0 ? 1 : 1 - wait / lead, tint = beamed ? 0x6fb0ff : m.works === "rail" ? 0xbfe0ff : 0xffa860, w = m.size * unit;
    this.flow(m, t, fire, place, w, tint, full);
    if (m.film) return;
    if (beamed) for (let n = 0; n < 3; n++) { const p = place(this.mouth(m, t, n)); fire.trail([p.x, p.y, p.z], [0.01, 0, 0], (16 + 26 * full) * w, tint, 3 * full ** 2); fire.trail([p.x, p.y, p.z], [0.01, 0, 0], 11 * w, 0xffffff, 7 * full ** 2); }
    else if (m.works === "rail" || m.works === "horn") { const tip = this.mouth(m, t), root = this.mouth(m, t).sub(m.at).multiplyScalar(0.14).add(m.at); for (let i = 0; i < 8; i++) { const on = Math.min(1, Math.max(0, full * 9 - i)); if (on) { const p = place(root.clone().lerp(tip, 0.1 + i * 0.12)); fire.trail([p.x, p.y, p.z], [0.01, 0, 0], 30 * w, tint, 1.5 * on); } } }
  }
}
/** The lance's mouth: the end of the gun the ship is built round, in metres. */
export const lanceMouth = (kind: FilmKind, i: number): Vec => { const s = SHEETS[gameKind(kind)], own = fineSpec(kind)?.lance; return own?.length ? own[i % own.length]! : kind === "dreadnought" ? [1800, 60, i % 2 ? 90 : -90] : kind === "destroyer" ? [740, 30, 0] : [s.length * 0.49, 0, (chance(i, 3) - 0.5) * s.beam * 0.1]; };

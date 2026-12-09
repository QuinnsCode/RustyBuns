// A town (towns.ts) drawn: its kit's three rooms inside (town-kits.ts), and its row of fronts on the open ground. The
// inside is its own small scene, lit by its own lamps, shown while you are in it and dropped when you walk out
// (view.ts). Walls face in, so a camera behind one still sees into the room, like a doll's house. No words on any of
// it: a room's sign is a lit shape in its colour, the same inside and out.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { CEILING, DEEP, FRONT, type Prop, type Room, type Town, type TownKit } from "./towns.ts";
import type { Extra, Look } from "./town-kits.ts";

const PROP_COLOR: Record<string, number> = {
  counter: 0xd8d0c0, booth: 0x9a2a2a, shelf: 0x6a7a8a, cooler: 0xb8d8e8, till: 0x3a3a3a, desk: 0x6a4a2a, couch: 0x5a6a3a,
  table: 0x7a5a3a, bench: 0x6a4a30, barrel: 0x7a5030, stove: 0x2a2a2a, rack: 0x5a4a3a, crate: 0x9a7a4a, bunk: 0x6a5038,
  tank: 0x4a7a8a, case: 0xc8dce0, boat: 0x8a3a2a, rockbin: 0x8a7a6a, pot: 0x8a8a8a, stage: 0x5a3a28,
};
const WITNESS = 0x8a6a3a;

/** A room's sign as a flat shape about `w` wide, centred on x = 0 with its top at y = `top`, facing +z: a long bar,
 *  a disc, a tall blade, a diamond or an arrow. */
function signShape(kind: Look["sign"], w: number, top: number): THREE.BufferGeometry {
  let g: THREE.BufferGeometry;
  if (kind === "disc") g = new THREE.CircleGeometry(w * 0.16, 24);
  else if (kind === "blade") g = new THREE.PlaneGeometry(w * 0.15, w * 0.45);
  else if (kind === "diamond") g = new THREE.PlaneGeometry(w * 0.22, w * 0.22).rotateZ(Math.PI / 4);
  else if (kind === "arrow") {
    const s = new THREE.Shape(), a = w / 2, b = w * 0.06;
    s.moveTo(-a, -b); s.lineTo(a * 0.45, -b); s.lineTo(a * 0.45, -b * 2.2); s.lineTo(a, 0); s.lineTo(a * 0.45, b * 2.2); s.lineTo(a * 0.45, b); s.lineTo(-a, b); s.closePath();
    g = new THREE.ShapeGeometry(s);
  } else g = new THREE.PlaneGeometry(w, w * 0.25);
  g.computeBoundingBox();
  return g.translate(0, top - (g.boundingBox?.max.y ?? 0), 0);
}
/** How tall a sign of that shape and width stands. */
const signHeight = (kind: Look["sign"], w: number) => ({ disc: 0.32, blade: 0.45, diamond: 0.31, arrow: 0.26, bar: 0.25 })[kind] * w;
const glow = new Map<number, THREE.MeshBasicMaterial>();
const glowMat = (color: number) => {
  let m = glow.get(color);
  if (!m) { m = new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide }); glow.set(color, m); }
  return m;
};

/** The gaps in a room's front wall, each [from, to, top] in x: the middle room's door with a window either side, one
 *  wide window in each of the others. */
function frontGaps(r: Room, middle: boolean): [number, number, number][] {
  if (!middle) return [[r.x0 + 2, r.x1 - 2, WINDOW_TOP]];
  const gaps: [number, number, number][] = [[FRONT.x0, FRONT.x1, 2.3]];
  if (r.x0 + 1.4 < -2.8) gaps.unshift([r.x0 + 1.4, -2.2, WINDOW_TOP]);
  if (r.x1 - 1.4 > 2.8) gaps.push([2.2, r.x1 - 1.4, WINDOW_TOP]);
  return gaps;
}
const WINDOW_TOP = 2.6; // a window's head; the door's is 2.3

/** A wall from (x0, z0) to (x1, z1), `h` tall, facing the side its normal `n` points to (into the room). */
function wall(x0: number, z0: number, x1: number, z1: number, y0: number, y1: number, n: [number, number]) {
  const len = Math.hypot(x1 - x0, z1 - z0), g = new THREE.PlaneGeometry(len, y1 - y0);
  g.rotateY(Math.atan2(n[0], n[1]));
  return g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
}
/** A wall along x at z with gaps (each [from, to] in x, `top` the gap's height), facing `n`. */
function wallWithGaps(x0: number, x1: number, z: number, gaps: [number, number, number][], n: 1 | -1) {
  const parts: THREE.BufferGeometry[] = [];
  let at = x0;
  for (const [a, b, top] of gaps) { if (a > at) parts.push(wall(at, z, a, z, 0, CEILING, [0, n])); parts.push(wall(a, z, b, z, top, CEILING, [0, n])); at = b; }
  if (x1 > at) parts.push(wall(at, z, x1, z, 0, CEILING, [0, n]));
  return parts;
}
/** The same along z at x. */
function sideWithGaps(x: number, z0: number, z1: number, gaps: [number, number, number][], n: 1 | -1) {
  const parts: THREE.BufferGeometry[] = [];
  let at = z0;
  for (const [a, b, top] of gaps) { if (a > at) parts.push(wall(x, at, x, a, 0, CEILING, [n, 0])); parts.push(wall(x, a, x, b, top, CEILING, [n, 0])); at = b; }
  if (z1 > at) parts.push(wall(x, at, x, z1, 0, CEILING, [n, 0]));
  return parts;
}
const box = (p: Prop) => new THREE.BoxGeometry(p.x1 - p.x0, p.h, p.z1 - p.z0).translate((p.x0 + p.x1) / 2, p.h / 2, (p.z0 + p.z1) / 2);

/** The inside of town `t`, in its own local metres (the front door at the origin, the street toward +z), and the tick
 * that hums its lights. */
export function buildTown(t: Town): { group: THREE.Group; tick: (time: number) => void; dispose: () => void } {
  const group = new THREE.Group(), lamps: THREE.PointLight[] = [], k = t.kit;
  group.add(new THREE.HemisphereLight(0xfff4e0, 0x2a2420, 0.6));
  k.rooms.forEach((r, i) => {
    const l = r.look, mat = (color: number) => new THREE.MeshStandardMaterial({ color, roughness: 0.85 });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(r.x1 - r.x0, r.z1 - r.z0).rotateX(-Math.PI / 2).translate((r.x0 + r.x1) / 2, 0, (r.z0 + r.z1) / 2), mat(l.floor));
    floor.receiveShadow = true;
    const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(r.x1 - r.x0, r.z1 - r.z0).rotateX(Math.PI / 2).translate((r.x0 + r.x1) / 2, CEILING, (r.z0 + r.z1) / 2), mat(0xe8e4d8));
    // walls: the back, the front (the middle room's with its door, all of them with a window), and the two sides with their doorways
    const door = frontGaps(r, i === 1);
    const through = (x: number): [number, number, number][] => k.doorways.filter((d) => d.x === x).map((d) => [d.z0, d.z1, 2.3]);
    const walls = mergeGeometries([
      wall(r.x0, -DEEP, r.x1, -DEEP, 0, CEILING, [0, 1]),
      ...wallWithGaps(r.x0, r.x1, 0, door, -1),
      ...sideWithGaps(r.x0, -DEEP, 0, through(r.x0), 1),
      ...sideWithGaps(r.x1, -DEEP, 0, through(r.x1), -1),
    ]);
    // windows' sills: a low wall under each front gap
    const sills = door.filter(([, , top]) => top > WINDOW_TOP - 0.1).map(([a, b]) => wall(a, 0, b, 0, 0, 0.9, [0, -1]));
    group.add(floor, ceiling, new THREE.Mesh(walls ?? new THREE.BufferGeometry(), mat(l.wall)));
    if (sills.length) group.add(new THREE.Mesh(mergeGeometries(sills) ?? new THREE.BufferGeometry(), mat(l.wall)));
    // the night outside the windows
    group.add(new THREE.Mesh(new THREE.PlaneGeometry(r.x1 - r.x0, CEILING).translate((r.x0 + r.x1) / 2, CEILING / 2, 0.6), new THREE.MeshBasicMaterial({ color: 0x0c1220, side: THREE.BackSide })));
    // its sign, over the inside of the front wall's widest window
    const wide = door.reduce((a, b) => (b[1] - b[0] > a[1] - a[0] ? b : a));
    group.add(new THREE.Mesh(signShape(l.sign, 2.4, CEILING - 0.08).rotateY(Math.PI).translate((wide[0] + wide[1]) / 2, 0, -0.05), glowMat(l.neon)));
    const lamp = new THREE.PointLight(l.light, l.power, 16, 1.4);
    lamp.position.set((r.x0 + r.x1) / 2, CEILING - 0.3, -DEEP / 2);
    group.add(lamp); lamps.push(lamp);
    const tube = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.06, 0.25), new THREE.MeshBasicMaterial({ color: l.light }));
    tube.position.copy(lamp.position).setY(CEILING - 0.04);
    group.add(tube);
  });
  // the furniture
  const byKind = new Map<string, THREE.BufferGeometry[]>();
  for (const p of k.props) byKind.set(p.what, [...(byKind.get(p.what) ?? []), box(p)]);
  for (const [what, gs] of byKind) {
    const lit = what === "cooler" || what === "tank" || what === "case";
    const m = new THREE.Mesh(mergeGeometries(gs) ?? gs[0]!, new THREE.MeshStandardMaterial({ color: PROP_COLOR[what] ?? 0x888888, roughness: 0.7, emissive: lit ? 0x3a5a6a : 0 }));
    m.castShadow = m.receiveShadow = true;
    group.add(m);
  }
  // the board on the middle room's back wall: cork in a frame, with the reports pinned on it
  const B = k.board, board = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.4, 0.08), new THREE.MeshStandardMaterial({ color: 0xc89b5e, roughness: 1 }));
  board.position.set(B.x, 1.6, B.z + 0.05);
  const papers = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.42, 0.55), new THREE.MeshStandardMaterial({ color: 0xf2eee0, roughness: 1 }), 5);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  for (let i = 0; i < papers.count; i++) papers.setMatrixAt(i, m4.compose(new THREE.Vector3(B.x - 0.8 + i * 0.4, 1.6 + ((i * 37) % 5 - 2) * 0.1, B.z + 0.1), q.setFromEuler(e.set(0, 0, ((i * 53) % 7 - 3) * 0.05)), new THREE.Vector3(1, 1, 1)));
  group.add(board, papers);
  // the people: a body and a head, in their work colours
  for (const p of t.people) {
    const color = k.staff.find((s) => s.id === p.id)?.coat ?? WITNESS, figure = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.26, 0.9, 4, 10), new THREE.MeshStandardMaterial({ color, roughness: 0.8 }));
    body.position.y = 0.75;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 10), new THREE.MeshStandardMaterial({ color: 0xc89a78, roughness: 0.8 }));
    head.position.y = 1.55;
    figure.add(body, head);
    figure.position.set(p.at.x, 0, p.at.z);
    for (const o of [body, head]) o.castShadow = true;
    group.add(figure);
  }
  const shared = new Set<THREE.Material>(glow.values());
  return {
    group,
    // the strip lights hum: a flicker you only half see
    tick: (time) => { lamps.forEach((l, i) => { l.intensity = k.rooms[i]!.look.power * (0.96 + 0.04 * Math.sin(time * 40 + i * 7) * Math.sin(time * 3.3 + i)); }); },
    dispose: () => group.traverse((o) => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); const ms = Array.isArray(o.material) ? o.material : [o.material]; for (const m of ms) if (!shared.has(m)) m.dispose(); } }),
  };
}

/** What stands on the street side of a room: a gas canopy over a pump, a porch, a lighthouse, a chimney, a dock. Each
 *  part with its colour (`basic`: lit, unshaded). */
function extra(x: Extra, r: Room, look: Look): { geo: THREE.BufferGeometry; color: number; basic?: boolean }[] {
  const cx = (r.x0 + r.x1) / 2, w = r.x1 - r.x0;
  const post = (x0: number, z: number, h: number) => new THREE.BoxGeometry(0.3, h, 0.3).translate(x0, h / 2, z);
  if (x.kind === "canopy") return [{ geo: mergeGeometries([new THREE.BoxGeometry(8, 0.4, 6).translate(cx, 4.6, 4), post(cx - 3, 4, 4.6), post(cx + 3, 4, 4.6), new THREE.BoxGeometry(0.7, 1.5, 0.5).translate(cx, 0.75, 4)]) ?? new THREE.BoxGeometry(), color: 0xe8e4dc }];
  if (x.kind === "porch") return [
    { geo: mergeGeometries([new THREE.BoxGeometry(w - 0.6, 0.2, 2.4).translate(cx, 2.9, 1.2), post(r.x0 + 0.6, 2.3, 2.9), post(r.x1 - 0.6, 2.3, 2.9), post(cx, 2.3, 2.9)]) ?? new THREE.BoxGeometry(), color: look.roofColor },
    { geo: new THREE.BoxGeometry(w - 0.6, 0.3, 2.4).translate(cx, 0.15, 1.2), color: 0x7a5a3a },
  ];
  if (x.kind === "chimney") return [{ geo: new THREE.BoxGeometry(1, look.h + 2.6, 1).translate(r.x0 + 1.4, (look.h + 2.6) / 2, -DEEP / 2 - 1), color: 0x7a3a2a }];
  if (x.kind === "dock") return [
    { geo: new THREE.BoxGeometry(w - 1, 0.25, 4.5).translate(cx, 0.12, 4.2), color: 0x8a6a48 },
    { geo: mergeGeometries([post(r.x0 + 0.8, 6.3, 1.2), post(r.x1 - 0.8, 6.3, 1.2), post(cx, 6.3, 1.2)]) ?? new THREE.BoxGeometry(), color: 0x4a3a2a },
  ];
  // a lighthouse at the back corner, white with a red band, the lamp room lit
  const tx = r.x1 - 2, tz = -DEEP + 1;
  return [
    { geo: new THREE.CylinderGeometry(1.2, 1.7, 11, 12).translate(tx, 5.5, tz), color: 0xf0ece4 },
    { geo: new THREE.CylinderGeometry(1.25, 1.3, 1.2, 12).translate(tx, 8, tz), color: 0xb8302a },
    { geo: new THREE.CylinderGeometry(1.0, 1.0, 1.4, 12).translate(tx, 11.7, tz), color: 0xfff0a0, basic: true },
    { geo: new THREE.ConeGeometry(1.4, 1.4, 12).translate(tx, 13.1, tz), color: 0x2a2a2a },
  ];
}

/** A room's roof over walls `h` high: a slab (flat), a ridge running along the street (gable), a slope down to the
 *  back (shed), or a slab behind a tall square front (false-front). */
function roof(r: Room, look: Look): THREE.BufferGeometry {
  const cx = (r.x0 + r.x1) / 2, w = r.x1 - r.x0, d = r.z1 - r.z0, cz = (r.z0 + r.z1) / 2, h = look.h, half = Math.SQRT1_2;
  if (look.roof === "gable") return new THREE.BoxGeometry(w + 0.4, 1, 1).rotateX(Math.PI / 4).scale(1, 1.6 / half, (d / 2 + 0.4) / half).translate(cx, h, cz);
  if (look.roof === "shed") return new THREE.BoxGeometry(w + 0.4, 0.25, d + 1).rotateX(-Math.atan2(1.2, d)).translate(cx, h + 0.6, cz);
  const slab = new THREE.BoxGeometry(w + 0.3, 0.3, d + 0.3).translate(cx, h + 0.15, cz);
  if (look.roof === "flat") return slab;
  return mergeGeometries([slab, new THREE.BoxGeometry(w, 1.8, 0.3).translate(cx, h + 0.9, -0.15)]) ?? slab;
}

/** Kit k's row of fronts on the open ground, in a town's local metres (poi-view.ts lays them once per town of that
 *  kit, turned to face its street): the three buildings on a footing that runs down into the ground, their roofs, the
 *  door, the lit windows, a sign of its own shape and colour over each, and the kit's extras. Parts of one colour are
 *  merged, so a kit is a handful of draw calls. */
export function townFronts(k: TownKit): { geo: THREE.BufferGeometry; color: number; basic?: boolean; mat?: THREE.Material }[] {
  const FOOT = 2.5; // the walls run down this far, so a town on a slope never floats
  const parts: { geo: THREE.BufferGeometry; color: number; basic?: boolean }[] = [];
  k.rooms.forEach((r, i) => {
    const l = r.look, cx = (r.x0 + r.x1) / 2;
    parts.push({ geo: new THREE.BoxGeometry(r.x1 - r.x0, l.h + FOOT, r.z1 - r.z0).translate(cx, (l.h - FOOT) / 2, (r.z0 + r.z1) / 2), color: l.front });
    parts.push({ geo: roof(r, l), color: l.roofColor });
    for (const [a, b, top] of frontGaps(r, i === 1)) if (top > WINDOW_TOP - 0.1) parts.push({ geo: new THREE.BoxGeometry(b - a, 1.6, 0.1).translate((a + b) / 2, 1.7, 0.03), color: 0xffd890, basic: true });
    // the sign high on the front, its foot clear of the windows: a tall one stands up over a low roof
    parts.push({ geo: signShape(l.sign, 3.2, Math.max(l.h - 0.15, WINDOW_TOP + 0.1 + signHeight(l.sign, 3.2))).translate(cx, 0, 0.08), color: l.neon, basic: true });
  });
  parts.push({ geo: new THREE.BoxGeometry(1.8, 2.3, 0.12).translate(0, 1.15, 0.02), color: 0x2a1a14 }); // the door
  for (const x of k.extras) parts.push(...extra(x, k.rooms[x.room], k.rooms[x.room].look));
  // one mesh per colour and shading
  const by = new Map<string, { geos: THREE.BufferGeometry[]; color: number; basic?: boolean }>();
  for (const p of parts) {
    const key = `${p.color}:${p.basic ? 1 : 0}`, g = p.geo.index ? p.geo.toNonIndexed() : p.geo;
    g.deleteAttribute("uv");
    const e = by.get(key);
    if (e) e.geos.push(g); else by.set(key, { geos: [g], color: p.color, basic: p.basic });
  }
  return [...by.values()].map((e) => ({ geo: mergeGeometries(e.geos) ?? e.geos[0]!, color: e.color, basic: e.basic, mat: e.basic ? glowMat(e.color) : undefined }));
}

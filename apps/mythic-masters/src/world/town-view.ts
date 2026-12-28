// A town (towns.ts) drawn: its kit's three rooms inside (town-kits.ts), and its row of fronts on the open ground. The
// inside is its own small scene, lit by its own lamps, shown while you are in it and dropped when you walk out
// (view.ts). Walls face in, so a camera behind one still sees into the room, like a doll's house; what stands between it
// and you in the next room (that room's own wall, a shelf) isn't drawn (clearSight, #8505). No words on any of it: a room's sign is a lit pictogram of what it is (a pump, a plate, a bed, a hook), the same inside and out.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { CEILING, DEEP, FRONT, type Prop, type Room, type Town, type TownKit } from "./towns.ts";
import type { Extra, Look, Pictogram } from "./town-kits.ts";
import { folkInto, type Folk } from "./people.ts";
import { hash } from "./poi.ts";

const PROP_COLOR: Record<string, number> = {
  counter: 0xd8d0c0, booth: 0x9a2a2a, shelf: 0x6a7a8a, cooler: 0xb8d8e8, till: 0x3a3a3a, desk: 0x6a4a2a, couch: 0x5a6a3a,
  table: 0x7a5a3a, bench: 0x6a4a30, barrel: 0x7a5030, stove: 0x2a2a2a, rack: 0x5a4a3a, crate: 0x9a7a4a, bunk: 0x6a5038,
  tank: 0x4a7a8a, case: 0xc8dce0, boat: 0x8a3a2a, rockbin: 0x8a7a6a, pot: 0x8a8a8a, stage: 0x5a3a28,
};
const WITNESS = 0x8a6a3a;

// The pictograms, each drawn in a square from -1 to 1 out of flat shapes (holes cut where a line should show dark).
const rect = (x0: number, y0: number, x1: number, y1: number) => new THREE.Shape([new THREE.Vector2(x0, y0), new THREE.Vector2(x1, y0), new THREE.Vector2(x1, y1), new THREE.Vector2(x0, y1)]);
const poly = (...p: number[]) => new THREE.Shape(Array.from({ length: p.length / 2 }, (_, i) => new THREE.Vector2(p[i * 2]!, p[i * 2 + 1]!)));
const hole = (s: THREE.Shape, ...h: THREE.Path[]) => { s.holes.push(...h); return s; };
/** A band of a circle from angle a0 to a1 (counter-clockwise), radii ro and ri. */
const arc = (x: number, y: number, ro: number, ri: number, a0: number, a1: number) => { const s = new THREE.Shape(); s.absarc(x, y, ro, a0, a1, false); s.absarc(x, y, ri, a1, a0, true); return s; };
const disc = (x: number, y: number, rx: number, ry = rx) => { const s = new THREE.Shape(); s.absellipse(x, y, rx, ry, 0, Math.PI * 2, false, 0); return s; };
const dot = (x: number, y: number, r: number) => new THREE.Path().absarc(x, y, r, 0, Math.PI * 2, true);
const PI = Math.PI;
const PICTOGRAMS: Record<Pictogram, () => THREE.Shape[]> = {
  pump: () => [hole(rect(-0.75, -0.85, 0.2, 0.75), rect(-0.55, 0.2, 0, 0.55)), rect(-0.9, -1, 0.35, -0.85), arc(0.45, 0.35, 0.4, 0.27, 0, PI), rect(0.72, -0.35, 0.85, 0.35), rect(0.62, -0.7, 0.95, -0.35)],
  plate: () => [arc(0, 0, 0.62, 0.5, 0, PI * 2), disc(0, 0, 0.36), rect(-0.92, -0.9, -0.8, 0.15), rect(-1, 0.15, -0.72, 0.3), rect(-1, 0.3, -0.95, 0.85), rect(-0.885, 0.3, -0.835, 0.85), rect(-0.77, 0.3, -0.72, 0.85), rect(0.8, -0.9, 0.92, 0.05), poly(0.78, 0.05, 0.97, 0.05, 0.97, 0.55, 0.86, 0.88, 0.78, 0.88)],
  cup: () => [poly(-0.75, 0.3, 0.25, 0.3, 0.18, -0.4, 0.02, -0.5, -0.52, -0.5, -0.68, -0.4), arc(0.3, -0.05, 0.3, 0.16, -PI / 2, PI / 2), rect(-0.95, -0.68, 0.5, -0.56), rect(-0.55, 0.45, -0.45, 0.85), rect(-0.3, 0.45, -0.2, 0.95), rect(-0.05, 0.45, 0.05, 0.85)],
  bowl: () => [(() => { const s = new THREE.Shape(); s.absarc(0, -0.05, 0.8, PI, PI * 2, false); return s; })(), rect(-0.95, -0.05, 0.95, 0.08), rect(-0.3, -0.98, 0.3, -0.84), rect(-0.4, 0.25, -0.3, 0.7), rect(-0.05, 0.25, 0.05, 0.85), rect(0.3, 0.25, 0.4, 0.7)],
  bed: () => [rect(-0.95, -0.7, -0.78, 0.5), rect(-0.78, -0.35, 0.95, 0.02), rect(0.8, -0.7, 0.95, -0.35), rect(-0.7, 0.08, -0.3, 0.3), poly(-0.2, 0.02, 0.9, 0.02, 0.9, 0.2, -0.1, 0.32)],
  fish: () => [hole(disc(-0.15, 0, 0.65, 0.38), dot(-0.5, 0.08, 0.08)), poly(0.4, 0, 0.95, 0.42, 0.85, 0, 0.95, -0.42)],
  hook: () => [hole(disc(0.225, 0.72, 0.2), dot(0.225, 0.72, 0.09)), rect(0.15, -0.3, 0.3, 0.56), arc(-0.15, -0.3, 0.45, 0.3, PI, PI * 2), poly(-0.6, -0.3, -0.45, -0.3, -0.45, 0.05, -0.3, -0.12, -0.525, 0.3, -0.6, 0.05)],
  boat: () => [poly(-0.95, -0.25, 0.95, -0.25, 0.65, -0.7, -0.65, -0.7), rect(-0.04, -0.25, 0.04, 0.9), poly(0.12, -0.1, 0.12, 0.85, 0.75, -0.1), poly(-0.12, -0.05, -0.12, 0.65, -0.6, -0.05), rect(-1, -0.92, 1, -0.84)],
  bag: () => [rect(-0.65, -0.9, 0.65, 0.3), arc(0, 0.3, 0.42, 0.29, 0, PI)],
  star: () => [poly(...Array.from({ length: 10 }, (_, i) => { const a = PI / 2 + (i * PI) / 5, r = i % 2 ? 0.4 : 0.95; return [Math.cos(a) * r, Math.sin(a) * r - 0.05]; }).flat())],
  tent: () => [hole(poly(-0.95, -0.8, 0.95, -0.8, 0, 0.8), new THREE.Path([new THREE.Vector2(-0.22, -0.72), new THREE.Vector2(0, -0.12), new THREE.Vector2(0.22, -0.72)])), poly(-0.08, 0.7, 0.08, 0.7, 0.2, 0.98, 0.08, 0.98), poly(-1, -0.92, 1, -0.92, 1, -0.84, -1, -0.84)],
  gem: () => [hole(poly(-0.9, 0.3, 0, -0.9, 0.9, 0.3, 0.5, 0.75, -0.5, 0.75), new THREE.Path([new THREE.Vector2(-0.55, 0.64), new THREE.Vector2(-0.72, 0.4), new THREE.Vector2(0.72, 0.4), new THREE.Vector2(0.55, 0.64)]), new THREE.Path([new THREE.Vector2(-0.62, 0.24), new THREE.Vector2(0, -0.6), new THREE.Vector2(0.62, 0.24)]))],
  note: () => [disc(-0.5, -0.62, 0.3, 0.21), disc(0.45, -0.47, 0.3, 0.21), rect(-0.3, -0.6, -0.19, 0.62), rect(0.65, -0.45, 0.76, 0.78), poly(-0.3, 0.5, 0.76, 0.66, 0.76, 0.92, -0.3, 0.76)],
};
/** A room's sign, `s` metres square, centred on x = 0 with its top at y = `top`, facing +z: a dark board (`board`)
 *  and, lit on it (`lit`), a neon frame round the room's pictogram. */
export function sign(kind: Pictogram, s: number, top: number): { board: THREE.BufferGeometry; lit: THREE.BufferGeometry } {
  const frame = hole(rect(-0.94, -0.94, 0.94, 0.94), new THREE.Path([new THREE.Vector2(-0.86, -0.86), new THREE.Vector2(0.86, -0.86), new THREE.Vector2(0.86, 0.86), new THREE.Vector2(-0.86, 0.86)]));
  const lit = mergeGeometries([new THREE.ShapeGeometry(frame), new THREE.ShapeGeometry(PICTOGRAMS[kind](), 12).scale(0.62, 0.62, 1)]) ?? new THREE.ShapeGeometry(frame);
  const half = s / 2, y = top - half;
  return { board: new THREE.BoxGeometry(s, s, 0.12).translate(0, y, 0), lit: lit.scale(half, half, 1).translate(0, y, 0.065) };
}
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
/** The parts of you a camera has to see: [to the side, up], in metres. */
const SEEN = [[0, 0.5], [0, 1.2], [0, 1.8], [-0.4, 1.2], [0.4, 1.2]] as const;
const box = (p: Prop) => new THREE.BoxGeometry(p.x1 - p.x0, p.h, p.z1 - p.z0).translate((p.x0 + p.x1) / 2, p.h / 2, (p.z0 + p.z1) / 2);

/** The inside of town `t`, in its own local metres (the front door at the origin, the street toward +z), and the tick
 * that hums its lights. */
export function buildTown(t: Town): { group: THREE.Group; clearSight: (from: { x: number; y: number; z: number }, you: { x: number; z: number }) => void; tick: (time: number, dt: number, you: { x: number; z: number }) => void; dispose: () => void } {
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
    // its sign, hung in the top of the front wall's widest window
    const wide = door.reduce((a, b) => (b[1] - b[0] > a[1] - a[0] ? b : a)), sx = (wide[0] + wide[1]) / 2, s = sign(l.sign, 0.9, CEILING - 0.1);
    group.add(new THREE.Mesh(s.board.rotateY(Math.PI).translate(sx, 0, -0.15), mat(0x1c1a18)), new THREE.Mesh(s.lit.rotateY(Math.PI).translate(sx, 0, -0.15), glowMat(l.neon)));
    const lamp = new THREE.PointLight(l.light, l.power, 16, 1.4);
    lamp.position.set((r.x0 + r.x1) / 2, CEILING - 0.3, -DEEP / 2);
    group.add(lamp); lamps.push(lamp);
    const tube = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.06, 0.25), new THREE.MeshBasicMaterial({ color: l.light }));
    tube.position.copy(lamp.position).setY(CEILING - 0.04);
    group.add(tube);
  });
  // the furniture, each piece its own so one in the camera's way can go without the rest
  const looks = new Map<string, THREE.Material>();
  for (const p of k.props) {
    const { what } = p, lit = what === "cooler" || what === "tank" || what === "case";
    let look = looks.get(what);
    if (!look) looks.set(what, (look = new THREE.MeshStandardMaterial({ color: PROP_COLOR[what] ?? 0x888888, roughness: 0.7, emissive: lit ? 0x3a5a6a : 0 })));
    const m = new THREE.Mesh(box(p), look);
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
  const inTheWay = group.children.filter((o) => o instanceof THREE.Mesh);
  // the people, dressed for their work in their coat's colour (people.ts)
  const folks: { f: Pick<Folk, "update" | "dispose">; at: { x: number; z: number }; yaw: number }[] = [];
  for (const p of t.people) {
    const f = folkInto(group, p.id === "witness" ? "fisher" : p.id, hash(`${t.id}:${p.id}`) % 997, { coat: k.staff.find((s) => s.id === p.id)?.coat ?? WITNESS });
    folks.push({ f, at: p.at, yaw: 0 });
  }
  const shared = new Set<THREE.Material>(glow.values()), ray = new THREE.Raycaster(), eye = new THREE.Vector3(), way = new THREE.Vector3();
  return {
    group,
    /** Leaves out whatever a camera at `from` (in the town's metres) would see in front of you, from your knees to your
     *  head and at either shoulder: it stands in the next room, whose own wall faces it. */
    clearSight: (from, you) => {
      const out = new Set<THREE.Object3D>(), off = Math.hypot(from.x - you.x, from.z - you.z) || 1, sx = (from.z - you.z) / off, sz = (you.x - from.x) / off;
      group.updateMatrixWorld();
      eye.set(from.x, from.y, from.z).applyMatrix4(group.matrixWorld);
      for (const [side, y] of SEEN) {
        way.set(you.x + sx * side, y, you.z + sz * side).applyMatrix4(group.matrixWorld).sub(eye);
        ray.far = way.length(); ray.set(eye, way.normalize());
        for (const h of ray.intersectObjects(inTheWay, false)) out.add(h.object);
      }
      for (const o of inTheWay) o.visible = !out.has(o);
    },
    // the strip lights hum: a flicker you only half see
    tick: (time, dt, you) => { for (const p of folks) { const d = Math.hypot(you.x - p.at.x, you.z - p.at.z); p.f.update(dt, { ...p.at, y: 0, yaw: d < 4 ? Math.atan2(you.x - p.at.x, you.z - p.at.z) : p.yaw, speed: 0 }, d); } lamps.forEach((l, i) => { l.intensity = k.rooms[i]!.look.power * (0.96 + 0.04 * Math.sin(time * 40 + i * 7) * Math.sin(time * 3.3 + i)); }); },
    dispose: () => { for (const p of folks) p.f.dispose(); group.traverse((o) => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); const ms = Array.isArray(o.material) ? o.material : [o.material]; for (const m of ms) if (!shared.has(m)) m.dispose(); } }); },
  };
}

const FOOT = 2.5; // the walls run down this far, so a town on a slope never floats
type Part = { geo: THREE.BufferGeometry; color: number; basic?: boolean };

/** What is built onto a room: a gas canopy over a pump or a porch out front, a chimney, a lighthouse joined to the
 *  back wall on its own stone base, or a dock out back on the water side with the boat doors it serves. Each part
 *  with its colour (`basic`: lit, unshaded). */
function extra(x: Extra, r: Room, look: Look): Part[] {
  const cx = (r.x0 + r.x1) / 2, w = r.x1 - r.x0;
  const post = (x0: number, z: number, h: number) => new THREE.BoxGeometry(0.3, h, 0.3).translate(x0, h / 2, z);
  if (x.kind === "canopy") return [{ geo: mergeGeometries([new THREE.BoxGeometry(8, 0.4, 6).translate(cx, 4.6, 4), post(cx - 3, 4, 4.6), post(cx + 3, 4, 4.6), new THREE.BoxGeometry(0.7, 1.5, 0.5).translate(cx, 0.75, 4)]) ?? new THREE.BoxGeometry(), color: 0xe8e4dc }];
  if (x.kind === "porch") return [
    { geo: mergeGeometries([new THREE.BoxGeometry(w - 0.6, 0.2, 2.4).translate(cx, 2.9, 1.2), post(r.x0 + 0.6, 2.3, 2.9), post(r.x1 - 0.6, 2.3, 2.9), post(cx, 2.3, 2.9)]) ?? new THREE.BoxGeometry(), color: look.roofColor },
    { geo: new THREE.BoxGeometry(w - 0.6, 0.3, 2.4).translate(cx, 0.15, 1.2), color: 0x7a5a3a },
  ];
  if (x.kind === "chimney") return [{ geo: new THREE.BoxGeometry(1, look.h + 2.6, 1).translate(r.x0 + 1.4, (look.h + 2.6) / 2, -DEEP / 2 - 1), color: 0x7a3a2a }];
  if (x.kind === "dock") {
    const len = 5.5, dw = Math.min(w - 2, 6), zc = -DEEP - len / 2, piles: THREE.BufferGeometry[] = [];
    for (const z of [-DEEP - 0.5, zc, -DEEP - len + 0.3]) for (const px of [cx - dw / 2 + 0.25, cx + dw / 2 - 0.25]) piles.push(new THREE.BoxGeometry(0.4, FOOT + 1.5, 0.4).translate(px, (1.5 - FOOT) / 2, z));
    return [
      { geo: new THREE.BoxGeometry(dw, 0.25, len).translate(cx, 1, zc), color: 0x8a6a48 },
      { geo: mergeGeometries(piles) ?? piles[0]!, color: 0x4a3a2a },
      { geo: new THREE.BoxGeometry(Math.min(w - 2, 5), 3.4, 0.1).translate(cx, 1.7, -DEEP - 0.05), color: 0x2a1e16 },
    ];
  }
  // the lighthouse, its foot sunk into the middle of the back wall on a stone base: white with a band and a cap in the
  // roof's colour, a gallery round the lit lamp room
  const tz = -DEEP - 0.9;
  return [
    { geo: new THREE.CylinderGeometry(2.3, 2.5, FOOT + 2, 8).translate(cx, (2 - FOOT) / 2, tz), color: 0x8a8580 },
    { geo: new THREE.CylinderGeometry(1.2, 1.7, 10, 12).translate(cx, 7, tz), color: 0xf0ece4 },
    { geo: mergeGeometries([new THREE.CylinderGeometry(1.42, 1.48, 1.2, 12).translate(cx, 8.8, tz), new THREE.ConeGeometry(1.4, 1.4, 12).translate(cx, 14.3, tz)]) ?? new THREE.BoxGeometry(), color: look.roofColor },
    { geo: new THREE.CylinderGeometry(1.75, 1.75, 0.18, 12).translate(cx, 12.1, tz), color: 0x2a2a2a },
    { geo: new THREE.CylinderGeometry(1.0, 1.0, 1.4, 12).translate(cx, 12.9, tz), color: 0xfff0a0, basic: true },
  ];
}

const SHED_RISE = 1.2; // a shed roof's back stands this much higher than its front
/** A room's roof over walls `h` high: a slab with a lip (flat), a ridge running along the street (gable), a slope down
 *  to the street resting on the walls (shed), or a slab behind a tall square front (false-front). */
function roof(r: Room, look: Look): THREE.BufferGeometry {
  const cx = (r.x0 + r.x1) / 2, w = r.x1 - r.x0, d = r.z1 - r.z0, cz = (r.z0 + r.z1) / 2, h = look.h, half = Math.SQRT1_2;
  if (look.roof === "gable") return new THREE.BoxGeometry(w + 0.8, 1, 1).rotateX(Math.PI / 4).scale(1, 1.6 / half, (d / 2 + 0.4) / half).translate(cx, h, cz);
  if (look.roof === "shed") {
    // its underside lies on the front wall's top and on the raised side walls (shedEnds), overhanging all round
    const o = 0.5, t = 0.3, a = Math.atan2(SHED_RISE, d), c = Math.cos(a);
    return new THREE.BoxGeometry(w + 2 * o, t, (d + 2 * o) / c).rotateX(a).translate(cx, h + SHED_RISE / 2 + t / 2 / c, cz);
  }
  const slab = new THREE.BoxGeometry(w + 0.6, 0.35, d + 0.6).translate(cx, h + 0.175, cz);
  if (look.roof === "flat") return slab;
  return mergeGeometries([slab, new THREE.BoxGeometry(w, 1.8, 0.3).translate(cx, h + 0.9, -0.15)]) ?? slab;
}
/** Under a shed roof, the wedge of wall from the walls' top up to the slope, so the sides rise to meet it. */
function shedEnds(r: Room, look: Look): THREE.BufferGeometry {
  const h = look.h, s = new THREE.Shape([new THREE.Vector2(-r.z1, h), new THREE.Vector2(-r.z0, h), new THREE.Vector2(-r.z0, h + SHED_RISE)]);
  return new THREE.ExtrudeGeometry(s, { depth: r.x1 - r.x0, bevelEnabled: false }).rotateY(Math.PI / 2).translate(r.x0, 0, 0);
}

/** A window's frame from x = a to b on the front: the head, the foot, the jambs, a transom bar and upright mullions
 *  about every 1.3 m, and a sill standing out under it. */
function windowFrame(a: number, b: number): THREE.BufferGeometry {
  const y0 = 0.9, y1 = 2.5, t = 0.12, z = 0.09;
  const bar = (x0: number, x1: number, ya: number, yb: number) => new THREE.BoxGeometry(x1 - x0, yb - ya, 0.1).translate((x0 + x1) / 2, (ya + yb) / 2, z);
  const n = Math.max(1, Math.round((b - a) / 1.3));
  const parts = [bar(a - t, b + t, y1, y1 + t), bar(a - t, b + t, y0 - t, y0), bar(a - t, a, y0, y1), bar(b, b + t, y0, y1), bar(a, b, 2.02, 2.1)];
  for (let j = 1; j < n; j++) { const x = a + (j * (b - a)) / n; parts.push(bar(x - 0.045, x + 0.045, y0, y1)); }
  parts.push(new THREE.BoxGeometry(b - a + 0.5, 0.1, 0.3).translate((a + b) / 2, y0 - t - 0.05, 0.15));
  return mergeGeometries(parts) ?? parts[0]!;
}
/** Trim that shows against a front of that colour: dark on a pale front, cream on a dark one. */
const trimFor = (front: number) => (0.299 * (front >> 16) + 0.587 * ((front >> 8) & 255) + 0.114 * (front & 255)) / 255 > 0.55 ? 0x3a3430 : 0xf0ece0;
const SIGN = 2.2; // a sign's side from the street, in metres

/** Kit k's row of fronts on the open ground, in a town's local metres (poi-view.ts lays them once per town of that
 *  kit, turned to face its street): the three buildings on a footing that runs down into the ground, their roofs, the
 *  door, the lit windows in their frames, a lit pictogram sign over each (on top of the gas canopy where there is one),
 *  and the kit's extras. Parts of one colour are merged, so a kit is a handful of draw calls. */
export function townFronts(k: TownKit): { geo: THREE.BufferGeometry; color: number; basic?: boolean; mat?: THREE.Material }[] {
  const parts: Part[] = [];
  k.rooms.forEach((r, i) => {
    const l = r.look, cx = (r.x0 + r.x1) / 2, has = (kind: Extra["kind"]) => k.extras.some((e) => e.kind === kind && e.room === i);
    parts.push({ geo: new THREE.BoxGeometry(r.x1 - r.x0, l.h + FOOT, r.z1 - r.z0).translate(cx, (l.h - FOOT) / 2, (r.z0 + r.z1) / 2), color: l.front });
    parts.push({ geo: roof(r, l), color: l.roofColor });
    if (l.roof === "shed") parts.push({ geo: shedEnds(r, l), color: l.front });
    for (const [a, b, top] of frontGaps(r, i === 1)) if (top > WINDOW_TOP - 0.1) {
      parts.push({ geo: new THREE.BoxGeometry(b - a, 1.6, 0.1).translate((a + b) / 2, 1.7, 0.03), color: 0xffd890, basic: true });
      parts.push({ geo: windowFrame(a, b), color: trimFor(l.front) });
    }
    // the sign high on the front, its foot clear of the windows and any porch roof, held out past the eaves on a bracket:
    // a tall one stands up over a low roof
    const canopy = has("canopy"), top = canopy ? 4.8 + SIGN : Math.max(l.h - 0.1, (has("porch") ? 3.1 : WINDOW_TOP + 0.2) + SIGN);
    const s = sign(l.sign, SIGN, top), z = canopy ? 6.6 : 0.75;
    if (!canopy) parts.push({ geo: new THREE.BoxGeometry(0.25, 0.25, 0.7).translate(cx, top - SIGN * 0.7, 0.35), color: 0x1c1a18 });
    parts.push({ geo: s.board.translate(cx, 0, z), color: 0x1c1a18 }, { geo: s.lit.translate(cx, 0, z), color: l.neon, basic: true });
  });
  // the door, in a frame
  const t = 0.14, trim = trimFor(k.rooms[1].look.front);
  parts.push({ geo: new THREE.BoxGeometry(1.8, 2.3, 0.12).translate(0, 1.15, 0.02), color: 0x2a1a14 });
  parts.push({ geo: mergeGeometries([new THREE.BoxGeometry(t, 2.3 + t, 0.16).translate(FRONT.x0 - t / 2, (2.3 + t) / 2, 0.06), new THREE.BoxGeometry(t, 2.3 + t, 0.16).translate(FRONT.x1 + t / 2, (2.3 + t) / 2, 0.06), new THREE.BoxGeometry(FRONT.x1 - FRONT.x0 + 2 * t, t, 0.16).translate(0, 2.3 + t / 2, 0.06)]) ?? new THREE.BoxGeometry(), color: trim });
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

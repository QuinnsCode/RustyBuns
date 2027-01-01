// A cave (caves.ts) drawn: one hollow in the rock (cavity.ts) over ground that rises and falls, what has grown in it
// (formations.ts), its light worked out once as you walk in (cave-light.ts), still water that gives the lamps back, the
// day down a hole in the roof, the region's props, the wild ones at the bottom and the cache. Its own small scene, shown
// while you are in it and dropped when you walk out (view.ts), as a town's rooms are.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { mulberry32 } from "@rustybuns/util";
import { creature } from "../roster.ts";
import { Walker3d } from "./walker3d.ts";
import { bake, caveUniforms, gather, lampsOf, stone, type Lamp } from "./cave-light.ts";
import { alongTunnel, chamberFloor, OUT_Z, type Cave, type P3, type Rock, type Tunnel } from "./caves.ts";
import { GRID, hollow, HOLE_R, holesOf, skin, type Cavity } from "./cavity.ts";
import { formationsOf, grown, KITS, lobe, type Formation } from "./formations.ts";
import { STONE_GLSL } from "./stony.ts";

const CELL = 0.6; // the ground's grid, metres

/** A box from a to b (`w` wide, `h` tall, its top `lift` over the line), as a geometry. */
function beam(a: P3, b: P3, w: number, h: number, lift = 0): THREE.BufferGeometry {
  const len = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z), g = new THREE.BoxGeometry(w, h, len);
  const m = new THREE.Matrix4().lookAt(new THREE.Vector3(a.x, a.y, a.z), new THREE.Vector3(b.x, b.y, b.z), new THREE.Vector3(0, 1, 0));
  g.applyMatrix4(m.setPosition((a.x + b.x) / 2, (a.y + b.y) / 2 + lift - h / 2, (a.z + b.z) / 2));
  return g;
}
/** Points every `every` metres along a tunnel's line, with which way it runs there. */
function spaced(t: Tunnel, every: number): { p: P3; dir: number }[] {
  const out: { p: P3; dir: number }[] = [];
  for (let i = 1; i < t.pts.length; i++) {
    const a = t.pts[i - 1]!, b = t.pts[i]!, len = Math.hypot(b.x - a.x, b.z - a.z), dir = Math.atan2(b.x - a.x, b.z - a.z);
    for (let d = every / 2; d < len; d += every) { const u = d / len; out.push({ p: { x: a.x + (b.x - a.x) * u, z: a.z + (b.z - a.z) * u, y: a.y + (b.y - a.y) * u }, dir }); }
  }
  return out;
}

let glowTex: THREE.DataTexture | null = null;
/** A soft white spot fading to nothing at its edge, made once. */
export function glowMap(): THREE.DataTexture {
  if (glowTex) return glowTex;
  const n = 64, px = new Uint8Array(n * n * 4).fill(255);
  for (let i = 0; i < n * n; i++) { const d = Math.hypot((i % n) - n / 2 + 0.5, Math.floor(i / n) - n / 2 + 0.5) / (n / 2); px[i * 4 + 3] = 255 * Math.max(0, 1 - d) ** 2.2; }
  glowTex = new THREE.DataTexture(px, n, n); glowTex.magFilter = glowTex.minFilter = THREE.LinearFilter; glowTex.needsUpdate = true;
  return glowTex;
}
/** The hour, as what is lit by the day needs it: how far into night (0 to 1), and the clock (0 to 24). */
export interface Day { night: number; hour: number }
const NOON: Day = { night: 0, hour: 12 };
/** Bats leave between these hours, in the caves that have them. */
const DUSK = [17.5, 20.5] as const, BATS = new Set([6]);
const none = () => undefined;

/** How far into the rock or under the floor a corner is before it can't be seen, metres. */
const BURIED = 0.2;
/** One of `shape` put at `m`: lit from `lo` at its foot to `hi` at its top, the light coming `from` one way, and without
 *  the triangles that are wholly inside the rock or under the floor. */
function settle(shape: THREE.BufferGeometry, m: THREE.Matrix4, cave: Cavity, lo: Float32Array, hi: Float32Array, from: Float32Array): THREE.BufferGeometry {
  const g = shape.clone(), up = g.getAttribute("position"), lit = new Float32Array(up.count * 4), dir = new Float32Array(up.count * 4);
  for (let i = 0; i < up.count; i++) { const u = Math.min(1, Math.abs(up.getY(i))); for (let k = 0; k < 4; k++) lit[i * 4 + k] = lo[k]! + (hi[k]! - lo[k]!) * u; dir.set(from, i * 4); }
  g.setAttribute("aLit", new THREE.BufferAttribute(lit, 4)); g.setAttribute("aDir", new THREE.BufferAttribute(dir, 4)); g.applyMatrix4(m);
  const p = g.getAttribute("position"), hid = Array.from({ length: p.count }, (_, i) => p.getY(i) < cave.ground(p.getX(i), p.getZ(i)) - BURIED || cave.at(p.getX(i), p.getY(i), p.getZ(i)) > BURIED);
  const index = g.getIndex()!.array, seen: number[] = [];
  for (let i = 0; i < index.length; i += 3) { const a = index[i]!, b = index[i + 1]!, d = index[i + 2]!; if (!hid[a] || !hid[b] || !hid[d]) seen.push(a, b, d); }
  g.setIndex(seen);
  return g;
}

/** The bare rock of `c`, in its own local metres (the mouth at the origin, the open ground toward +z): its walls, ground,
 *  formations, water, lamps and props. A lair's dungeon is drawn on it too (lock-view.ts): `doors` keeps its walls close
 *  and what hangs well clear of its devices. */
export function buildRock(c: Rock, doors = false) {
  const kit = KITS[c.n]!, th = c.theme, bright = doors ? 1 : th.bright ?? 1, rnd = mulberry32(c.n * 977 + 5), group = new THREE.Group(), U = caveUniforms(kit), T = { value: 0 };
  const cave = hollow(c, kit, doors), forms = formationsOf(c, kit, cave, doors), lamps = lampsOf(c, kit, cave, forms, doors);
  const mat = (color: number, extra: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.92, ...extra });
  const lit = (color: number, extra: THREE.MeshStandardMaterialParameters = {}) => stone(mat(color, extra), U, "plain");
  const add = (gs: THREE.BufferGeometry[], m: THREE.Material) => { if (!gs.length) return; const mesh = new THREE.Mesh(bake(mergeGeometries(gs) ?? gs[0]!, cave, lamps), m); group.add(mesh); return mesh; };
  // a breath of light everywhere, cool from above: the dark is dark, not black
  const air = new THREE.HemisphereLight(0x7f93b8, th.floor, doors ? 0.85 : 0.5 * bright); group.add(air);

  // --- the walls and the roof, in lengths so what is behind you is not drawn. The camera is kept off them by the hollow
  // itself, not by their triangles: a walk along its line, and round what stands on the bank.
  const wall = stone(mat(th.rock), U, "wall"), s = skin(cave), SLAB = 22, slabs = new Map<number, number[]>();
  for (let i = 0; i < s.index.length; i += 3) {
    const a = s.index[i]!, x = s.pos[a * 3]!, y = s.pos[a * 3 + 1]!, z = s.pos[a * 3 + 2]!;
    if (y < cave.ground(x, z) - 0.7 && !c.tunnels.some((t) => t.kind === "drop" && alongTunnel(t, x, z).off < t.w + 1)) continue; // under the ground
    const k = Math.floor(z / SLAB); let l = slabs.get(k); if (!l) slabs.set(k, (l = [])); l.push(a, s.index[i + 1]!, s.index[i + 2]!);
  }
  const back = new THREE.Matrix4(), ray = new THREE.Ray(), p3 = new THREE.Vector3(), standing = forms.filter((f) => !f.hangs && f.shape !== "rimstone");
  const blocks = (x: number, y: number, z: number) => cave.at(x, y, z) > -0.25 || standing.some((f) => y < f.y + f.h && Math.hypot(x - f.x, z - f.z) < f.r * 0.62 + 0.2);
  let first = true;
  const lengths: THREE.Mesh[] = [];
  for (const faces of slabs.values()) {
    const used = new Map<number, number>(), pos: number[] = [], normal: number[] = [], index = faces.map((v) => { let k = used.get(v); if (k === undefined) { k = used.size; used.set(v, k); pos.push(s.pos[v * 3]!, s.pos[v * 3 + 1]!, s.pos[v * 3 + 2]!); normal.push(s.normal[v * 3]!, s.normal[v * 3 + 1]!, s.normal[v * 3 + 2]!); } return k; });
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(normal, 3)); g.setIndex(index);
    const mesh = new THREE.Mesh(bake(g, cave, lamps), wall);
    mesh.raycast = first ? (r, hits) => {
      ray.copy(r.ray).applyMatrix4(back.copy(group.matrixWorld).invert());
      for (let d = r.near; d < Math.min(r.far, 12); d += 0.15) { ray.at(d, p3); if (blocks(p3.x, p3.y, p3.z)) { hits.push({ distance: d, point: r.ray.at(d, new THREE.Vector3()), object: whole.visible ? whole : mesh }); return; } }
    } : none;
    first = false; group.add(mesh); lengths.push(mesh);
  }
  // stood in the great room you see the lot, so there it is drawn as one
  const whole = new THREE.Mesh(mergeGeometries(lengths.map((m) => m.geometry)), wall); whole.raycast = none; group.add(whole);

  // --- the ground: a height grid under the whole hollow, and the ledge's top as a sheet of its own over it
  const [bx, , bz] = cave.from, nx = Math.ceil((cave.size[0] * GRID) / CELL), nz = Math.ceil((cave.size[2] * GRID) / CELL) + 1;
  const ground = stone(mat(th.floor), U, "ground");
  const sheet = (yAt: (x: number, z: number) => number | undefined) => {
    const pos: number[] = [], index: number[] = [], ids = new Int32Array(nx * nz).fill(-1);
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const x = bx + i * CELL, z = bz + j * CELL, y = yAt(x, z); if (y === undefined) continue; ids[j * nx + i] = pos.length / 3; pos.push(x, y, z); }
    for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) { const a = ids[j * nx + i]!, b = ids[j * nx + i + 1]!, d = ids[(j + 1) * nx + i]!, e = ids[(j + 1) * nx + i + 1]!; if (a >= 0 && b >= 0 && d >= 0) index.push(a, d, b); if (b >= 0 && d >= 0 && e >= 0) index.push(b, d, e); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(index); g.computeVertexNormals();
    return bake(g, cave, lamps);
  };
  const floor = new THREE.Mesh(mergeGeometries([
    sheet((x, z) => { const y = cave.ground(x, z); return cave.at(x, y + 0.2, z) < 0.75 || cave.at(x, y + 1.1, z) < 0.5 ? y : undefined; }),
    ...c.tunnels.filter((t) => t.kind === "drop").map((t) => sheet((x, z) => { const a = alongTunnel(t, x, z), over = a.off - t.w / 2; return over > 0.7 || c.chambers.some((h) => !h.great && Math.hypot(x - h.x, z - h.z) < h.r - 0.4) ? undefined : a.y - 0.02 - Math.max(0, over + 0.15) * 0.75; })),
  ]), ground); floor.raycast = none; group.add(floor);

  // --- what has grown, all of it still: one mesh of new stone and one of loose rock, each corner put and lit where it
  // stands. Only the rooms you can see into are drawn: yours, and those a tunnel away
  const nearest = (x: number, z: number) => c.chambers.reduce((best, h, i) => { const d = Math.hypot(x - h.x, z - h.z) - h.r; return d < best.d ? { d, i } : best; }, { d: Infinity, i: 0 });
  const ends = c.tunnels.map((t) => [...new Set([t.pts[0]!, t.pts[t.pts.length - 1]!].map((p) => nearest(p.x, p.z).i))]);
  const shapes = new Map<string, THREE.BufferGeometry>(), placed: { f: Formation; room: number; g: THREE.BufferGeometry }[] = [];
  const e3 = new THREE.Euler(), q = new THREE.Quaternion(), v3 = new THREE.Vector3(), s3 = new THREE.Vector3(), one = new Float32Array(4), two = new Float32Array(4), was = new Float32Array(4), spare = new Float32Array(4);
  for (const f of forms) {
    const room = nearest(f.x, f.z).i, h = c.chambers[room]!, a = Math.atan2(h.z - f.z, h.x - f.x), ox = Math.cos(a), oz = Math.sin(a), tall = f.hangs ? -f.h : f.h, wide = f.r * 0.8;
    gather(cave, lamps, f.x + ox * wide, f.y + tall * 0.12, f.z + oz * wide, ox, 0, oz, one, spare, 0, 0.7);
    gather(cave, lamps, f.x + ox * wide * 0.6, f.y + tall * 0.9, f.z + oz * wide * 0.6, ox, 0, oz, two, spare, 0, 0.7);
    gather(cave, lamps, f.x + ox * wide, f.y + tall * 0.5, f.z + oz * wide, ox, 0, oz, spare, was, 0, 0.7);
    const key = `${f.shape}:${f.v}`, flat = f.shape === "rock" ? 0.5 : 0; let shape = shapes.get(key); if (!shape) shapes.set(key, (shape = grown(f.shape, f.v)));
    const m = new THREE.Matrix4().compose(v3.set(f.x, f.y, f.z), q.setFromEuler(e3.set((rnd() - 0.5) * flat, f.yaw, (rnd() - 0.5) * flat)), s3.set(f.r, f.h, f.r));
    placed.push({ f, room, g: settle(shape, m, cave, one, two, was) });
  }
  for (const g of shapes.values()) g.dispose();
  // loose rock is the wall's own colour, not new stone
  const rubble = stone(mat(th.rock), { ...U, uLook: { value: new THREE.Vector4(kit.layers * 0.4, 0, kit.knobs * 0.4, kit.wet * 0.7) } }, "rubble");
  const batches = [{ rock: false, m: stone(mat(0xffffff, { vertexColors: true, roughness: 0.75 }), U, "grown") }, { rock: true, m: rubble }].flatMap(({ rock, m }) => {
    const list = placed.filter((o) => (o.f.shape === "rock") === rock);
    if (!list.length) return [];
    const g = mergeGeometries(list.map((o) => o.g))!, all = Uint32Array.from(g.getIndex()!.array), index = new THREE.BufferAttribute(all.slice(), 1);
    let at = 0;
    const parts = list.map((o) => { const from = at; at += o.g.getIndex()!.count; o.g.dispose(); return { ...o, from, to: at }; });
    g.setIndex(index);
    const mesh = new THREE.Mesh(g, m); mesh.name = rock ? "rubble" : "grown"; mesh.frustumCulled = false; mesh.raycast = none; group.add(mesh);
    return [{ mesh, all, index, parts }];
  });
  let shown = "";
  /** Draws what grows in the rooms seen from (x, z). */
  const look = (x: number, z: number) => {
    const here = nearest(x, z), rooms = new Set([here.i]), by = here.d < 0 ? [] : c.tunnels.flatMap((t, i) => (alongTunnel(t, x, z).off < t.w ? ends[i]! : []));
    for (const i of by) rooms.add(i);
    const vast = !!c.chambers[here.i]!.great && here.d < 0, near = [...rooms].some((i) => c.chambers[i]!.great);
    whole.visible = vast; for (const m of lengths) m.visible = !vast;
    if (here.d < 0 && !vast) for (const l of ends) if (l.includes(here.i)) for (const i of l) rooms.add(i);
    // down the low way to the great room you see only what stands in it
    const drawn = (o: { f: Formation; room: number }) => rooms.has(o.room) && (near || !o.f.hangs || !c.chambers[o.room]!.great);
    const key = `${[...rooms].sort().join()}${near}`;
    if (key === shown) return;
    shown = key;
    for (const b of batches) { let n = 0; for (const o of b.parts) if (drawn(o)) { b.index.array.set(b.all.subarray(o.from, o.to), n); n += o.to - o.from; } b.mesh.geometry.setDrawRange(0, n); b.mesh.visible = n > 0; b.index.needsUpdate = true; }
  };
  look(0, 0);

  // --- still water, in the pool you wade and in every rimmed one: what is over it, upside down and faint
  {
    const gs: THREE.BufferGeometry[] = [], round = (x: number, y: number, z: number, r: (a: number) => number, yaw: number) => {
      const i = nearest(x, z).i, h = c.chambers[i]!, g = new THREE.CircleGeometry(1, 30).rotateX(-Math.PI / 2), p = g.getAttribute("position"), n = p.count, room = new Float32Array(n * 4), top = new Float32Array(n);
      for (let k = 0; k < n; k++) { const a = Math.atan2(p.getZ(k), p.getX(k)), d = Math.hypot(p.getX(k), p.getZ(k)) * r(a); p.setXYZ(k, x + Math.cos(a - yaw) * d, y, z + Math.sin(a - yaw) * d); room.set([h.x, h.y, h.z, h.great ? h.r * 1.5 : h.r + 1], k * 4); top[k] = h.roof; }
      g.setAttribute("aRoom", new THREE.BufferAttribute(room, 4)); g.setAttribute("aTop", new THREE.BufferAttribute(top, 1)); gs.push(g);
    };
    // a skim of it lies in the hollows of the great room's floor
    for (const h of c.chambers) if (h.great && kit.wet > 0.6) round(h.x, h.y - 0.14, h.z, () => h.r * 0.98, 0);
    for (const h of c.chambers) if (h.pool) { const r = h.pool.r + 0.1; round(h.x, h.y - 0.12, h.z, () => r, 0); }
    for (const f of forms) if (f.shape === "rimstone") round(f.x, f.y + f.h * 0.72, f.z, (a) => lobe(a, f.v) * f.r * 0.98, f.yaw);
    if (gs.length) { const w = new THREE.Mesh(mergeGeometries(gs), water(lamps, U, T, th.water, th.rock)); w.raycast = none; w.renderOrder = 1; group.add(w); }
  }

  // --- the lamps you can see: a small flame behind iron, warm and never white, and the air round it
  const wood = lit(0x6e5238), iron = lit(0x6a625a, { metalness: 0.4, roughness: 0.6 }), fixtures = lamps.filter((l) => l.shown !== "none");
  let flames: THREE.PointsMaterial | null = null;
  if (fixtures.length) {
    add(fixtures.flatMap((l) => { const g = [new THREE.CylinderGeometry(0.1, 0.13, 0.05, 8).translate(l.x, l.y + 0.17, l.z), new THREE.CylinderGeometry(0.12, 0.12, 0.04, 8).translate(l.x, l.y - 0.15, l.z), ...[0, 1, 2, 3].map((k) => new THREE.CylinderGeometry(0.008, 0.008, 0.32, 4).translate(l.x + Math.cos(k * 1.57) * 0.1, l.y, l.z + Math.sin(k * 1.57) * 0.1))];
      const top = l.shown === "hung" ? cave.roof(l.x, l.z, l.y) - l.y + 0.2 : 0; return [...g, l.shown === "hung" ? new THREE.CylinderGeometry(0.012, 0.012, top, 4).translate(l.x, l.y + 0.17 + top / 2, l.z) : new THREE.CylinderGeometry(0.04, 0.06, 1.7, 6).translate(l.x, l.y - 1, l.z)]; }), iron);
    const hot = new THREE.Color(th.lamp).lerp(new THREE.Color(0xff9a3c), 0.45), bulbs = new THREE.Mesh(mergeGeometries(fixtures.map((l) => new THREE.SphereGeometry(0.06, 8, 6).scale(1, 1.5, 1).translate(l.x, l.y, l.z))), new THREE.MeshBasicMaterial({ color: hot, fog: false })); bulbs.raycast = none; group.add(bulbs);
    flames = new THREE.PointsMaterial({ map: glowMap(), color: hot, size: 1.5, transparent: true, opacity: 0.32, blending: THREE.AdditiveBlending, depthWrite: false });
    const halo = new THREE.Points(new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(fixtures.flatMap((l) => [l.x, l.y, l.z]), 3)), flames); halo.raycast = none; group.add(halo);
  }

  // --- the day: the way out, and a hole in the roof with its shaft, and the dust that hangs in it
  // seen from inside only: as you step in, the camera is still outside, and must see past the daylight to you
  const sky = new THREE.MeshBasicMaterial({ color: 0xaebfcc, fog: false }), holes = doors ? [] : holesOf(c, kit), motes: THREE.Points[] = [];
  const panes = [new THREE.PlaneGeometry(9, 9).rotateY(Math.PI).translate(0, 3, OUT_Z + 1.5), ...holesOf(c, kit).map((h) => new THREE.CircleGeometry(4.5, 20).rotateX(Math.PI / 2).translate(h.x, h.y + h.roof + 4.6, h.z))];
  const outside = new THREE.Mesh(mergeGeometries(panes), sky); outside.raycast = none; group.add(outside);
  const beam3 = new THREE.MeshBasicMaterial({ color: 0xcfdcf0, transparent: true, opacity: 0.13, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
  if (holes.length) {
    const shafts = new THREE.Mesh(mergeGeometries(holes.map((h) => new THREE.CylinderGeometry(HOLE_R * 0.8, HOLE_R * 2, h.roof + 2, 28, 1, true).translate(h.x, h.y + (h.roof + 2) / 2, h.z))), shaft(beam3, T)); shafts.raycast = none; shafts.renderOrder = 2; group.add(shafts);
    const dust = new THREE.PointsMaterial({ map: glowMap(), color: 0xdfe8f6, size: 0.06, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending });
    for (const h of holes) { const at: number[] = []; for (let i = 0; i < 130; i++) { const y = rnd() * h.roof, a = rnd() * 6.283, r = Math.sqrt(rnd()) * HOLE_R * (1.5 - (0.8 * y) / h.roof); at.push(Math.cos(a) * r, y, Math.sin(a) * r); } const o = new THREE.Points(new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(at, 3)), dust); o.position.set(h.x, h.y, h.z); o.raycast = none; group.add(o); motes.push(o); }
  }
  const great = c.chambers.find((h) => h.great), bats = great && BATS.has(c.n) ? batsOut(great.x, great.y, great.z, great.r, great.roof, T) : null;
  if (bats) group.add(bats);
  const deep = c.chambers[c.chambers.length - 1]!;

  // --- the region's props
  const props = new Set(th.props);
  const ways = c.tunnels.filter((t) => t.kind !== "drop");
  if (props.has("timbers")) add(ways.filter((t) => t.kind !== "squeeze").flatMap((t) => spaced(t, 3).filter(({ p }) => c.chambers.every((h) => Math.hypot(p.x - h.x, p.z - h.z) > h.r)).flatMap(({ p, dir }) => {
    const sx = Math.cos(dir) * (t.w / 2 - 0.15), sz = -Math.sin(dir) * (t.w / 2 - 0.15), h = t.h - 0.1;
    return [new THREE.BoxGeometry(0.22, h, 0.22).translate(p.x + sx, p.y + h / 2, p.z + sz), new THREE.BoxGeometry(0.22, h, 0.22).translate(p.x - sx, p.y + h / 2, p.z - sz),
      beam({ x: p.x + sx, z: p.z + sz, y: p.y + h }, { x: p.x - sx, z: p.z - sz, y: p.y + h }, 0.25, 0.25)];
  })), wood);
  if (props.has("rails")) add(ways.filter((t) => t.kind !== "squeeze").flatMap((t) => t.pts.slice(1).flatMap((b, i) => {
    const a = t.pts[i]!, dir = Math.atan2(b.x - a.x, b.z - a.z), ox = Math.cos(dir) * 0.45, oz = -Math.sin(dir) * 0.45;
    return [beam({ x: a.x + ox, z: a.z + oz, y: a.y }, { x: b.x + ox, z: b.z + oz, y: b.y }, 0.08, 0.1, 0.1), beam({ x: a.x - ox, z: a.z - oz, y: a.y }, { x: b.x - ox, z: b.z - oz, y: b.y }, 0.08, 0.1, 0.1)];
  })), iron);
  if (props.has("carts")) add(c.chambers.slice(1, 3).map((h) => new THREE.BoxGeometry(1.1, 0.8, 1.6).translate(h.x + h.r * 0.6, h.y + 0.6, h.z)), iron);
  if (props.has("fence")) add(ways.flatMap((t) => spaced(t, 2).flatMap(({ p, dir }) => {
    const sx = Math.cos(dir) * (t.w / 2 - 0.25), sz = -Math.sin(dir) * (t.w / 2 - 0.25);
    return [new THREE.BoxGeometry(0.08, 0.9, 0.08).translate(p.x + sx, p.y + 0.45, p.z + sz)];
  })), iron);
  if (props.has("wreck")) {
    // a hull on its side by the deepest chamber's far rim, ribs showing
    const x = deep.x, z = deep.z - deep.r * 0.65;
    const hull = new THREE.CylinderGeometry(1.6, 1.6, 6, 12, 1, true, 0, Math.PI).rotateZ(Math.PI / 2).rotateX(0.35).rotateY(0.4).translate(x, deep.y + 1.2, z);
    add([hull], lit(0x6a4a2c, { side: THREE.DoubleSide }));
  }
  if (props.has("roots")) add(c.chambers.flatMap((h) => Array.from({ length: 10 }, () => {
    const a = rnd() * Math.PI * 2, r = h.r * (0.5 + rnd() * 0.6), x = h.x + Math.cos(a) * r, z = h.z + Math.sin(a) * r, top = cave.roof(x, z, h.y + 2) + 0.2, len = Math.min(top - h.y - 2.4, 0.8 + rnd() * (h.great ? 6 : 2)), p = rnd() * 6;
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 6 }, (_, k) => new THREE.Vector3(x + Math.sin(p + k * 1.3) * 0.05 * k, top - (Math.max(0.3, len) * k) / 5, z + Math.cos(p * 2 + k * 1.1) * 0.05 * k))), 10, 0.025 + rnd() * 0.035, 5);
  })), lit(0x3a2a1a));


  // --- the light on what moves, and on a dungeon's devices: one lamp by you, one in the middle of the room, as bright and
  // as warm as the lamps make it there
  const mine = new THREE.PointLight(0xffffff, 0, 9, 1.4), room = new THREE.PointLight(0xffffff, 0, 16, 1.2); group.add(mine, room);
  const now = new THREE.Color(), want = new THREE.Color(), here = new Float32Array(4), from = new Float32Array(4), day = new THREE.Color();
  let level = 0;
  return {
    group, mat,
    /** The lamps flicker; `dim` (0 to 1) takes their light down; `at` is where you stand, and `when` the hour outside. */
    tick(time: number, dim = 0, at: P3 = { x: 0, y: 0, z: 0 }, when: Day = NOON) {
      T.value = time;
      const flicker = bright * (1 - dim) * (th.light === "lamps" ? 0.95 + 0.05 * Math.sin(time * 9) * Math.sin(time * 2.3) : 1), dusk = Math.max(0, 1 - Math.abs(when.hour - 18.5) / 2);
      U.uLamp.value = flicker; day.set(0xdfeaff).lerp(new THREE.Color(0xffa060), dusk * 0.7).multiplyScalar(bright * (1 - 0.93 * when.night)); U.uSun.value.copy(day);
      sky.color.set(0xaebfcc).multiply(day); beam3.opacity = 0.13 * (1 - 0.9 * when.night); beam3.color.copy(day); if (flames) flames.opacity = 0.32 * flicker;
      look(at.x, at.z);
      gather(cave, lamps, at.x, at.y + 1.2, at.z, 0, 1, 0, here, from, 0, 1);
      want.setRGB(here[0]! * flicker + day.r * here[3]!, here[1]! * flicker + day.g * here[3]!, here[2]! * flicker + day.b * here[3]!);
      const top = Math.max(want.r, want.g, want.b, 0.05), k = Math.min(1.6, 0.45 + top); now.lerp(want.multiplyScalar(1 / top), 0.12); level += (k - level) * 0.12;
      mine.color.copy(now); mine.intensity = level * 20; mine.position.set(at.x + from[0]! * 1.6, at.y + 3.5, at.z + from[2]! * 1.6); // well over your head: any nearer and a pale coat burns out
      const h = c.chambers[nearest(at.x, at.z).i]!; room.color.set(th.lamp); room.position.set(h.x, h.y + (doors ? 3.6 : 4), h.z); room.intensity = 20 * flicker;
      for (const [i, m] of motes.entries()) { m.rotation.y = time * 0.05 * (i % 2 ? -1 : 1); m.position.y = c.chambers[c.chambers.indexOf(holes[i]!)]!.y + Math.sin(time * 0.17 + i) * 0.3; m.visible = when.night < 0.8; }
      if (bats) bats.visible = when.hour > DUSK[0] && when.hour < DUSK[1];
    },
    dispose() { group.traverse((o) => { if (o instanceof THREE.Mesh || o instanceof THREE.Points) { o.geometry.dispose(); const ms: THREE.Material[] = Array.isArray(o.material) ? o.material : [o.material]; for (const m of ms) m.dispose(); } }); },
  };
}

/** Still water: each spot looks back up at the roof and walls of its room (a bowl over it), lit by the same lamps. */
function water(lamps: readonly Lamp[], U: ReturnType<typeof caveUniforms>, T: { value: number }, color: number, rock: number): THREE.MeshBasicMaterial {
  const N = 10, best = [...lamps].filter((l) => !l.down && l.chamber >= 0).sort((a, b) => b.power - a.power).slice(0, N), m = new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false });
  const at = Array.from({ length: N }, (_, i) => { const l = best[i]; return new THREE.Vector4(l?.x ?? 0, l?.y ?? -999, l?.z ?? 0, l?.sky ? 1 : 0); }), rgb = Array.from({ length: N }, (_, i) => { const l = best[i]; return new THREE.Vector3(l?.r ?? 0, l?.g ?? 0, l?.b ?? 0).multiplyScalar(l?.power ?? 0); });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uT: T, uAt: { value: at }, uRgb: { value: rgb }, uRock: { value: new THREE.Color(rock).lerp(U.uStone.value, 0.5) }, uSun: U.uSun, uLamp: U.uLamp });
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute vec4 aRoom; attribute float aTop; varying vec4 vRoom; varying float vTop; varying vec3 vP; varying vec3 vEye;").replace("#include <project_vertex>", "#include <project_vertex>\n  vRoom = aRoom; vTop = aTop; vP = transformed; vEye = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz;");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", `#include <common>
  varying vec4 vRoom; varying float vTop; varying vec3 vP; varying vec3 vEye;
  uniform float uT; uniform float uLamp; uniform vec4 uAt[${N}]; uniform vec3 uRgb[${N}]; uniform vec3 uRock; uniform vec3 uSun;
  ${STONE_GLSL}
  vec3 lampsAt(vec3 q) { vec3 sum = vec3(0.012); for (int i = 0; i < ${N}; i++) { vec3 d = uAt[i].xyz - q; sum += uRgb[i] * mix(vec3(uLamp), uSun, uAt[i].w) / (1.0 + dot(d, d) / 9.0); } return sum; }`)
      .replace("#include <map_fragment>", `#include <map_fragment>
  vec3 look = normalize(vP - vEye), n = normalize(vec3(0.035 * (sNoise(vec3(vP.xz * 1.8, uT * 0.3)) - 0.5), 1.0, 0.035 * (sNoise(vec3(vP.zx * 1.8 + 9.0, uT * 0.3)) - 0.5))), up = reflect(look, n);
  vec3 k = vec3(vRoom.w, vTop, vRoom.w), a = (vP - vRoom.xyz) / k, b = up / k; float A = dot(b, b), B = dot(a, b), t = (-B + sqrt(max(0.0, B * B - A * (dot(a, a) - 1.0)))) / A;
  vec3 q = vP + up * t; float drip = 0.12 + 1.5 * smoothstep(0.35, 0.8, sNoise(vec3(q.xz * 1.5, q.y * 0.22))) * sNoise(q * 0.6 + 5.0);
  float skim = 0.08 + 0.92 * pow(1.0 - max(0.0, -look.y), 3.0);
  vec3 glint = vec3(0.0); for (int i = 0; i < ${N}; i++) glint += uRgb[i] * mix(vec3(uLamp), uSun, uAt[i].w) * pow(max(0.0, dot(up, normalize(uAt[i].xyz - vP))), 900.0) * 0.4;
  diffuseColor = vec4(mix(diffuseColor.rgb * lampsAt(vP) * 0.16, (uRock * 0.7 + diffuseColor.rgb * 0.5) * drip * lampsAt(q) * 1.5, min(0.92, 0.18 + skim * 1.5)) + min(glint, vec3(0.7)), mix(0.8, 0.97, skim));`);
  };
  m.customProgramCacheKey = () => "cave-water";
  return m;
}
/** A shaft of day: brightest where you look through the most of it, fading as it falls, with slow dust in it. */
function shaft(m: THREE.MeshBasicMaterial, T: { value: number }): THREE.MeshBasicMaterial {
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uT = T;
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vP; varying vec3 vN; varying vec3 vV; varying float vUp;").replace("#include <project_vertex>", "#include <project_vertex>\n  vP = transformed; vUp = uv.y; vN = normalize(normalMatrix * normal); vV = mvPosition.xyz;").replace("void main() {", "void main() {\n#ifndef USE_UV\n#endif");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", `#include <common>\nvarying vec3 vP; varying vec3 vN; varying vec3 vV; varying float vUp; uniform float uT;${STONE_GLSL}`)
      .replace("#include <map_fragment>", "#include <map_fragment>\n  float edge = abs(dot(normalize(vN), normalize(vV))); diffuseColor.a *= edge * edge * edge * (0.2 + 0.8 * vUp) * smoothstep(0.0, 0.3, vUp) * (0.65 + 0.7 * sNoise(vP * vec3(0.7, 0.35, 0.7) + vec3(0.0, uT * 0.12, uT * 0.05)));");
  };
  m.customProgramCacheKey = () => "cave-shaft";
  return m;
}
/** A cloud of bats going round and up and out of the hole over (x, z), in one mesh: each flaps and climbs by itself. */
function batsOut(x: number, y: number, z: number, r: number, roof: number, T: { value: number }): THREE.InstancedMesh {
  const N = 220, g = new THREE.BufferGeometry(), m = new THREE.MeshBasicMaterial({ color: 0x6e5a4c, side: THREE.DoubleSide }), rnd = mulberry32(66), seeds = new Float32Array(N * 3).map(() => rnd());
  g.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, 0.09, 0, 0, -0.07, 0.3, 0, 0.02, 0, 0, 0.09, -0.3, 0, 0.02, 0, 0, -0.07, 0.3, 0, 0.02, 0, 0, -0.07, 0.17, 0, -0.1, -0.3, 0, 0.02, -0.17, 0, -0.1, 0, 0, -0.07], 3)); g.setAttribute("seed", new THREE.InstancedBufferAttribute(seeds, 3));
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uT = T;
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute vec3 seed; uniform float uT;").replace("#include <begin_vertex>", `
  float go = fract(seed.x + uT * 0.055), turn = seed.y * 6.283 + uT * (1.1 + 0.5 * seed.z), wide = mix(${(r * 0.95).toFixed(2)}, 0.7, smoothstep(0.1, 0.85, go)) * (0.55 + 0.6 * seed.z);
  vec3 transformed = position * 1.5; transformed.y += abs(position.x) * sin(uT * (17.0 + 6.0 * seed.z) + seed.x * 40.0) * 1.1;
  float c = cos(turn), s = sin(turn); transformed = vec3(transformed.x * c - transformed.z * s, transformed.y, transformed.x * s + transformed.z * c);
  transformed += vec3(${x.toFixed(2)} + c * wide, ${(y + 3).toFixed(2)} + go * ${(roof + 1.5).toFixed(2)} + sin(turn * 2.0 + seed.x * 9.0) * 0.5, ${z.toFixed(2)} + s * wide);`);
  };
  m.customProgramCacheKey = () => `cave-bats-${x}-${z}`;
  const o = new THREE.InstancedMesh(g, m, N), id = new THREE.Matrix4(); for (let i = 0; i < N; i++) o.setMatrixAt(i, id);
  o.frustumCulled = false; o.raycast = none; o.visible = false;
  return o;
}

const RAILS = [0.45, 1.05, 1.65], POST_H = 1.9, STAKES = 22, GATE = 4;
/** A pen's fence: steel stakes and three rails round it, the gate a quarter turn of it that stands open once you win. */
function fence(p: NonNullable<Cave["pen"]>, open: boolean): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [], step = (Math.PI * 2) / STAKES;
  const run = (from: number, to: number, into: (g: THREE.BufferGeometry) => THREE.BufferGeometry) => {
    for (let i = from; i <= to; i++) parts.push(into(new THREE.CylinderGeometry(0.045, 0.045, POST_H, 6).translate(Math.sin(i * step) * p.r, POST_H / 2, Math.cos(i * step) * p.r)));
    for (const y of RAILS) parts.push(into(new THREE.TorusGeometry(p.r, 0.022, 5, (to - from) * 2, (to - from) * step).rotateX(Math.PI / 2).rotateY(from * step - Math.PI / 2 + (to - from) * step).translate(0, y, 0)));
  };
  // +z is the way the gate looks
  run(GATE / 2, STAKES - GATE / 2, (g) => g);
  const hx = Math.sin((GATE / 2) * step) * p.r, hz = Math.cos((GATE / 2) * step) * p.r;
  run(-GATE / 2, GATE / 2, (g) => (open ? g.translate(-hx, 0, -hz).rotateY(1.9).translate(hx, 0, hz) : g));
  return mergeGeometries(parts)!;
}

/** The inside of cave `c`: its rock, the cache, and the wild ones at the bottom, or the pen, `open` or with its cryptids in it. `shroud` says which of them are still
 *  unknowns (a dark shape). */
export function buildCave(c: Cave, shroud: (id: string) => boolean, open = false) {
  const rock = buildRock(c), { group, mat } = rock, deep = c.chambers[c.chambers.length - 1]!;
  // --- the cache: a tin with a tape glowing on it, until you take it
  const cache = new THREE.Group();
  const tin = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.4, 0.5), mat(0x7a6a5a, { metalness: 0.4 })), tape = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.1, 0.3), new THREE.MeshBasicMaterial({ color: 0xf2e27a }));
  tin.position.y = 0.2; tape.position.y = 0.5; cache.add(tin, tape);
  cache.position.set(c.cache.at.x, chamberFloor(deep, c.cache.at.x, c.cache.at.z), c.cache.at.z); group.add(cache);

  // --- the wild ones waiting at the bottom, turned toward the ledge
  const ledge = c.tunnels.find((t) => t.kind === "drop")?.pts[1] ?? { x: deep.x, z: deep.z };
  const pen = c.pen;
  if (pen) {
    const mesh = new THREE.Mesh(fence(pen, open), mat(0x9aa0a6, { metalness: 0.5, roughness: 0.5 }));
    mesh.position.set(pen.at.x, chamberFloor(deep, pen.at.x, pen.at.z) - 0.1, pen.at.z); mesh.rotation.y = pen.yaw; mesh.castShadow = true; group.add(mesh);
  }
  const wild = [...c.wilds, ...(pen && !open ? pen.beasts : [])].map((w) => {
    const cr = creature(w.id), b = new Walker3d(cr, group, cr.archetype === "flyer", shroud(w.id));
    return { w, b, y: chamberFloor(deep, w.at.x, w.at.z), yaw: Math.atan2(ledge.z - w.at.z, ledge.x - w.at.x) };
  });

  return {
    group,
    /** The lamps flicker; the wild ones breathe where they stand; the tape on the cache turns. */
    tick(time: number, dt: number, at: P3, when: Day) {
      rock.tick(time, 0, at, when);
      for (const x of wild) x.b.update(x.w.at.x, x.y, x.w.at.z, x.yaw, dt);
      tape.rotation.y = time * 0.8;
    },
    /** The cache is taken: the tape goes from the tin. */
    took() { tape.visible = false; },
    dispose() {
      for (const x of wild) x.b.dispose();
      rock.dispose();
    },
  };
}
export type CaveRoom = ReturnType<typeof buildCave>;

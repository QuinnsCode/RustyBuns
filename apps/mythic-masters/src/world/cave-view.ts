// A cave (caves.ts) drawn: its floor as real ground that rises and falls, rock heaped along every edge, the ledge as a
// shelf of rock over the deepest chamber, the pool, the region's props and lights, the wild ones at the bottom and the
// cache. Its own small scene, shown while you are in it and dropped when you walk out (view.ts), as a town's rooms are.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { mulberry32 } from "@rustybuns/util";
import { creature } from "../roster.ts";
import { Walker3d } from "./walker3d.ts";
import { alongTunnel, chamberFloor, type Cave, type P3, type Rock, type Tunnel } from "./caves.ts";
import { crag, stony } from "./stony.ts";

const CELL = 0.5; // the floor's grid, metres

/** The floor as drawn: the highest floor of every chamber and tunnel there, bar the ledge (drawn as its own shelf). */
function drawnFloor(c: Rock, x: number, z: number, pad: number): number | undefined {
  let y: number | undefined;
  for (const h of c.chambers) if (Math.hypot(x - h.x, z - h.z) < h.r + pad) { const f = chamberFloor(h, x, z); if (y === undefined || f > y) y = f; }
  for (const t of c.tunnels) {
    if (t.kind === "drop") continue;
    const a = alongTunnel(t, x, z);
    if (a.off < t.w / 2 + pad && (y === undefined || a.y > y)) y = a.y;
  }
  return y;
}
/** How high the rock stands over (x, z): a chamber's roof, or a tunnel's height (a squeeze is low). */
function roofAt(c: Rock, x: number, z: number): number {
  let h = 2.2;
  for (const ch of c.chambers) if (Math.hypot(x - ch.x, z - ch.z) < ch.r + 1.5) h = Math.max(h, ch.roof);
  for (const t of c.tunnels) if (alongTunnel(t, x, z).off < t.w / 2 + 1.5) h = Math.max(h, t.h);
  return h;
}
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
/** The bare rock of `c`, in its own local metres (the mouth at the origin, the open ground toward +z): its floor, walls,
 *  pools, lamps and props. A lair's dungeon is drawn on it too (lock-view.ts): `doors`
 *  stands the walls upright and further back, so none leans over a doorway. */
export function buildRock(c: Rock, doors = false) {
  const clear = doors ? 1.35 : 0.9, lean = doors ? 0.3 : 3;
  const group = new THREE.Group(), th = c.theme, rnd = mulberry32(c.n * 977 + 5), lamps: { l: THREE.PointLight; power: number }[] = [];
  const mat = (color: number, extra: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.92, ...extra });
  const add = (gs: THREE.BufferGeometry[], m: THREE.Material) => { if (!gs.length) return; const mesh = new THREE.Mesh(mergeGeometries(gs) ?? gs[0]!, m); mesh.castShadow = mesh.receiveShadow = true; group.add(mesh); return mesh; };
  group.add(new THREE.HemisphereLight(th.light === "sky" ? 0xd8e8ff : th.lamp, th.floor, th.light === "sky" ? 1.3 : 0.9));

  // --- the floor: a height grid over the whole cave, a triangle wherever all three corners are on floor
  const all = [...c.chambers.map((h) => [h.x - h.r, h.x + h.r, h.z - h.r, h.z + h.r]), ...c.tunnels.flatMap((t) => t.pts.map((p) => [p.x - t.w, p.x + t.w, p.z - t.w, p.z + t.w]))];
  const x0 = Math.min(...all.map((b) => b[0]!)) - 2, x1 = Math.max(...all.map((b) => b[1]!)) + 2, z0 = Math.min(...all.map((b) => b[2]!)) - 2, z1 = Math.max(...all.map((b) => b[3]!)) + 2;
  const nx = Math.ceil((x1 - x0) / CELL) + 1, nz = Math.ceil((z1 - z0) / CELL) + 1;
  const ys: (number | undefined)[] = [];
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) ys.push(drawnFloor(c, x0 + i * CELL, z0 + j * CELL, 0.3));
  const pos: number[] = [], idx: number[] = [], at = (i: number, j: number) => j * nx + i;
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) pos.push(x0 + i * CELL, ys[at(i, j)] ?? 0, z0 + j * CELL);
  for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const a = at(i, j), b = at(i + 1, j), d = at(i, j + 1), e = at(i + 1, j + 1);
    if (ys[a] !== undefined && ys[d] !== undefined && ys[b] !== undefined) idx.push(a, d, b);
    if (ys[b] !== undefined && ys[d] !== undefined && ys[e] !== undefined) idx.push(b, d, e);
  }
  const floorGeo = new THREE.BufferGeometry();
  floorGeo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); floorGeo.setIndex(idx); floorGeo.computeVertexNormals();
  const floor = new THREE.Mesh(floorGeo, stony(mat(th.floor), true)); floor.receiveShadow = true; group.add(floor);

  // --- the rock: a boulder on every other edge of the floor, as tall as the roof there
  const edges: { x: number; z: number; y: number; h: number }[] = [];
  const OUT = [[-1, 0], [1, 0], [0, -1], [0, 1]] as const;
  for (let j = 1; j < nz - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const y = ys[at(i, j)];
    if (y === undefined || (i + j) % 2) continue;
    const out = OUT.filter(([di, dj]) => ys[at(i + di, j + dj)] === undefined);
    if (!out.length) continue;
    const ox = out.reduce((a, [di]) => a + di, 0), oz = out.reduce((a, [, dj]) => a + dj, 0), d = Math.hypot(ox, oz) || 1;
    edges.push({ x: x0 + i * CELL + (ox / d) * clear, z: z0 + j * CELL + (oz / d) * clear, y, h: roofAt(c, x0 + i * CELL, z0 + j * CELL) });
  }
  const rock = new THREE.InstancedMesh(crag(c.n * 31 + 7), stony(mat(th.rock, { flatShading: true })), edges.length);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e3 = new THREE.Euler(), v = new THREE.Vector3(), s3 = new THREE.Vector3();
  edges.forEach((p, i) => {
    const r = 0.8 + rnd() * 0.5;
    rock.setMatrixAt(i, m4.compose(v.set(p.x, p.y + p.h * 0.45, p.z), q.setFromEuler(e3.set(rnd() * lean, rnd() * 3, rnd() * lean)), s3.set(r, p.h * (0.55 + rnd() * 0.25), r)));
  });
  rock.castShadow = rock.receiveShadow = true; group.add(rock);

  // --- the ledge: a shelf of rock out over the deepest chamber, standing on the floor below
  const deep = c.chambers[c.chambers.length - 1]!;
  for (const t of c.tunnels.filter((x) => x.kind === "drop")) {
    const [a, b] = t.pts as [P3, P3];
    add([beam({ ...a, y: a.y }, { ...b, y: b.y }, t.w, a.y - deep.y + 0.4)], stony(mat(th.rock, { flatShading: true })));
  }

  // --- the pool, filled to just under its rim
  for (const h of c.chambers) if (h.pool) {
    const water = new THREE.Mesh(new THREE.CircleGeometry(h.pool.r + 0.1, 28).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: th.water, roughness: 0.15, metalness: 0.2, transparent: true, opacity: 0.82 }));
    water.position.set(h.x, h.y - 0.12, h.z); group.add(water);
  }

  // --- the light: a lamp in each chamber (hung on a timber, or a glow in the rock); daylight down a hole for a "sky" cave
  c.chambers.forEach((h, i) => {
    const sky = th.light === "sky" && i === 1, color = sky ? 0xfff4dc : th.lamp, power = sky ? 260 : th.light === "glow" ? 70 : 110;
    const l = new THREE.PointLight(color, power, h.r * 4.5, 1.3);
    l.position.set(h.x + (sky ? 0 : h.r * 0.5), h.y + (sky ? h.roof : 2.4), h.z); group.add(l); lamps.push({ l, power });
    if (!sky) { const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).lerp(new THREE.Color(0xffffff), 0.6).multiplyScalar(5) })); bulb.position.copy(l.position); group.add(bulb);
      // the air round it takes the light: a soft ball of its colour
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowMap(), color, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false })); halo.position.copy(l.position); halo.scale.setScalar(3.2); halo.raycast = () => undefined; group.add(halo); }
  });
  if (th.light === "glow") {
    // glowing specks all over the rock
    const specks = new THREE.InstancedMesh(new THREE.SphereGeometry(0.05, 5, 4), new THREE.MeshBasicMaterial({ color: th.lamp }), Math.min(400, edges.length));
    for (let i = 0; i < specks.count; i++) { const p = edges[Math.floor(rnd() * edges.length)]!; specks.setMatrixAt(i, m4.compose(v.set(p.x + rnd() - 0.5, p.y + 0.5 + rnd() * p.h * 0.8, p.z + rnd() - 0.5), q.identity(), s3.set(1, 1, 1))); }
    group.add(specks);
  }

  // --- the region's props
  const props = new Set(th.props), wood = mat(0x5a3e24), iron = mat(0x4a4440, { metalness: 0.5, roughness: 0.6 });
  const ways = c.tunnels.filter((t) => t.kind !== "drop");
  if (props.has("timbers")) add(ways.flatMap((t) => spaced(t, 3).flatMap(({ p, dir }) => {
    const sx = Math.cos(dir) * (t.w / 2 - 0.15), sz = -Math.sin(dir) * (t.w / 2 - 0.15), h = t.h - 0.1;
    return [new THREE.BoxGeometry(0.22, h, 0.22).translate(p.x + sx, p.y + h / 2, p.z + sz), new THREE.BoxGeometry(0.22, h, 0.22).translate(p.x - sx, p.y + h / 2, p.z - sz),
      beam({ x: p.x + sx, z: p.z + sz, y: p.y + h }, { x: p.x - sx, z: p.z - sz, y: p.y + h }, 0.25, 0.25)];
  })), wood);
  if (props.has("rails")) add(ways.filter((t) => t.kind !== "squeeze").flatMap((t) => t.pts.slice(1).flatMap((b, i) => {
    const a = t.pts[i]!, dir = Math.atan2(b.x - a.x, b.z - a.z), ox = Math.cos(dir) * 0.45, oz = -Math.sin(dir) * 0.45;
    return [beam({ x: a.x + ox, z: a.z + oz, y: a.y }, { x: b.x + ox, z: b.z + oz, y: b.y }, 0.08, 0.1, 0.1), beam({ x: a.x - ox, z: a.z - oz, y: a.y }, { x: b.x - ox, z: b.z - oz, y: b.y }, 0.08, 0.1, 0.1)];
  })), iron);
  if (props.has("carts")) add(c.chambers.slice(1, 3).map((h) => new THREE.BoxGeometry(1.1, 0.8, 1.6).translate(h.x + h.r * 0.6, h.y + 0.6, h.z)), iron);
  if (props.has("boulders") || props.has("formations")) {
    // talus boulders, or columns and teeth of stone up from the floor and down from the roof, out by each chamber's rim
    const up = props.has("formations");
    add(c.chambers.flatMap((h) => Array.from({ length: 6 }, () => {
      const a = rnd() * Math.PI * 2, r = h.r * (0.72 + rnd() * 0.2), x = h.x + Math.cos(a) * r, z = h.z + Math.sin(a) * r, y = chamberFloor(h, x, z);
      return up ? [new THREE.ConeGeometry(0.35 + rnd() * 0.3, 1.4 + rnd() * 2, 7).translate(x, y + 0.9, z), new THREE.ConeGeometry(0.3, 1.2 + rnd(), 7).rotateX(Math.PI).translate(x + 0.4, h.y + h.roof - 0.8, z)]
        : [new THREE.DodecahedronGeometry(0.8 + rnd() * 0.9, 0).translate(x, y + 0.5, z)];
    }).flat()), mat(up ? 0xd8c8a8 : th.rock, { flatShading: true }));
  }
  if (props.has("fence")) add(ways.flatMap((t) => spaced(t, 2).flatMap(({ p, dir }) => {
    const sx = Math.cos(dir) * (t.w / 2 - 0.25), sz = -Math.sin(dir) * (t.w / 2 - 0.25);
    return [new THREE.BoxGeometry(0.08, 0.9, 0.08).translate(p.x + sx, p.y + 0.45, p.z + sz)];
  })), iron);
  if (props.has("skylight")) {
    const h = c.chambers[1] ?? deep, shaft = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 2.4, h.roof + 6, 18, 1, true), new THREE.MeshBasicMaterial({ color: 0xfff8e0, transparent: true, opacity: 0.12, side: THREE.DoubleSide, depthWrite: false }));
    shaft.position.set(h.x, h.y + (h.roof + 6) / 2, h.z); group.add(shaft);
  }
  if (props.has("wreck")) {
    // a hull on its side by the deepest chamber's far rim, ribs showing
    const x = deep.x, z = deep.z - deep.r * 0.65;
    const hull = new THREE.CylinderGeometry(1.6, 1.6, 6, 12, 1, true, 0, Math.PI).rotateZ(Math.PI / 2).rotateX(0.35).rotateY(0.4).translate(x, deep.y + 1.2, z);
    add([hull], mat(0x6a4a2c, { side: THREE.DoubleSide }));
  }
  if (props.has("roots")) add(c.chambers.flatMap((h) => Array.from({ length: 10 }, () => {
    const a = rnd() * Math.PI * 2, r = rnd() * h.r, len = 1.5 + rnd() * 2.5;
    return new THREE.CylinderGeometry(0.03, 0.12, len, 5).translate(h.x + Math.cos(a) * r, h.y + h.roof - len / 2, h.z + Math.sin(a) * r);
  })), mat(0x3a2a1a));

  return {
    group, mat,
    /** The lamps flicker; `dim` (0 to 1) takes their light down. */
    tick(time: number, dim = 0) {
      lamps.forEach(({ l, power }, i) => { l.intensity = power * (1 - dim) * (th.light === "lamps" ? 0.9 + 0.1 * Math.sin(time * 9 + i * 5) * Math.sin(time * 2.3 + i) : 1); });
    },
    dispose() { group.traverse((o) => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); const ms = Array.isArray(o.material) ? o.material : [o.material]; for (const m of ms) m.dispose(); } }); },
  };
}

/** The inside of cave `c`: its rock, the cache, and the wild ones at the bottom. `shroud` says which of them are still
 *  unknowns (a dark shape). */
export function buildCave(c: Cave, shroud: (id: string) => boolean) {
  const rock = buildRock(c), { group, mat } = rock, deep = c.chambers[c.chambers.length - 1]!;
  // --- the cache: a tin with a tape glowing on it, until you take it
  const cache = new THREE.Group();
  const tin = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.4, 0.5), mat(0x7a6a5a, { metalness: 0.4 })), tape = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.1, 0.3), new THREE.MeshBasicMaterial({ color: 0xf2e27a }));
  tin.position.y = 0.2; tape.position.y = 0.5; cache.add(tin, tape);
  cache.position.set(c.cache.at.x, chamberFloor(deep, c.cache.at.x, c.cache.at.z), c.cache.at.z); group.add(cache);

  // --- the wild ones waiting at the bottom, turned toward the ledge
  const ledge = c.tunnels.find((t) => t.kind === "drop")?.pts[1] ?? { x: deep.x, z: deep.z };
  const wild = c.wilds.map((w) => {
    const cr = creature(w.id), b = new Walker3d(cr, group, cr.archetype === "flyer", shroud(w.id));
    return { w, b, y: chamberFloor(deep, w.at.x, w.at.z), yaw: Math.atan2(ledge.z - w.at.z, ledge.x - w.at.x) };
  });

  return {
    group,
    /** The lamps flicker; the wild ones breathe where they stand; the tape on the cache turns. */
    tick(time: number, dt: number) {
      rock.tick(time);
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

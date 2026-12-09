// A secret society's lodge (lodges.ts) drawn: on the open ground, what it looks like from outside (a boarded root
// cellar, an old well) and the pieces of its puzzle round it, each lighting up as you use it in the right order; and
// inside, its one room, lit by its own lamp, with the members standing at the back. Like a town's rooms (town-view.ts)
// the room is its own small scene, shown while you are in it and dropped when you walk out (view.ts).
import * as THREE from "three";
import { CEILING, ROOM, TABLE, type Lodge, type Piece } from "./lodges.ts";
import { FRONT } from "./towns.ts";

const mat = (color: THREE.ColorRepresentation, o: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, ...o });
const WOOD = 0x6a4a2c, STONE = 0x8a8478, IRON = 0x3a3a3e, BRONZE = 0xb08a3e;
const GLOW: Record<Piece["kind"], number> = { crock: 0xfff4e0, brazier: 0xff6a20, plate: 0xffd890, bell: 0xffe0a0, crank: 0xffe0a0, lantern: 0xffc060 };

function dispose(group: THREE.Object3D) {
  group.traverse((o) => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); const ms = Array.isArray(o.material) ? o.material : [o.material]; for (const m of ms) m.dispose(); } });
}
const at = (m: THREE.Mesh, x: number, y: number, z: number) => { m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; return m; };

/** The outside: what it looks like, in its own metres (the door at the origin, the open ground toward +z). */
function disguise(l: Lodge): THREE.Group {
  const g = new THREE.Group();
  if (l.s.disguise.kind === "well") {
    g.add(at(new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.2, 0.9, 16, 1, true), mat(STONE, { side: THREE.DoubleSide })), 0, 0.45, 0));
    g.add(at(new THREE.Mesh(new THREE.CircleGeometry(1.05, 16).rotateX(-Math.PI / 2), mat(0x0a0a0c)), 0, 0.3, 0));
    for (const x of [-1, 1]) g.add(at(new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.1, 0.14), mat(WOOD)), x, 1.05, 0));
    g.add(at(new THREE.Mesh(new THREE.ConeGeometry(1.7, 0.8, 4).rotateY(Math.PI / 4).scale(1, 1, 0.6), mat(0x5a3a2a)), 0, 2.4, 0));
    g.add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 2.2, 8).rotateZ(Math.PI / 2), mat(WOOD)), 0, 1.6, 0));
  } else if (l.s.disguise.kind === "blind") {
    for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) g.add(at(new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.4, 0.14), mat(WOOD)), x!, 1.2, z!));
    g.add(at(new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.4, 2.4), mat(0x5a5a3a)), 0, 3.1, 0));
  } else {
    // a root cellar: a mound of earth with a slanted pair of doors in it, boarded across
    g.add(at(new THREE.Mesh(new THREE.SphereGeometry(2.4, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.45, 1), mat(0x5a4a32)), 0, -0.1, -0.6));
    const doors = at(new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.1, 1.5), mat(WOOD)), 0, 0.55, 0.5);
    doors.rotation.x = -0.45; g.add(doors);
    for (const dz of [0.15, 0.85]) { const b = at(new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.08, 0.18), mat(0x8a6a44)), 0, 0.68 - dz * 0.42, dz); b.rotation.x = -0.45; g.add(b); }
  }
  return g;
}
/** One piece of the puzzle, and the part of it that lights when it is used. */
function piece(p: Piece): { g: THREE.Group; glow: THREE.MeshStandardMaterial } {
  const g = new THREE.Group(), glow = mat(0x5a4a3a, { emissive: 0x000000 });
  if (p.kind === "bell" || p.kind === "crank" || p.kind === "lantern") {
    g.add(at(new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.2, 0.16), mat(WOOD)), 0, 1.1, 0));
    g.add(at(new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.12, 0.12), mat(WOOD)), 0.35, 2.15, 0));
  }
  if (p.kind === "bell") { glow.color.setHex(BRONZE); g.add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.42, 0.6, 14), glow), 0.7, 1.75, 0)); }
  else if (p.kind === "lantern") g.add(at(new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.4, 0.3), glow), 0.7, 1.8, 0));
  else if (p.kind === "crank") { g.add(at(new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.05, 6, 16), mat(IRON)), 0, 1.2, 0.12)); g.add(at(new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), glow), 0.4, 1.2, 0.2)); }
  else if (p.kind === "brazier") { g.add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.25, 0.8, 12), mat(IRON)), 0, 0.4, 0)); g.add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.08, 12), glow), 0, 0.82, 0)); }
  else if (p.kind === "plate") { g.add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.4, 0.6, 10), mat(WOOD)), 0, 0.3, 0)); glow.color.setHex(0xe8e0d0); g.add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.24, 0.05, 16), glow), 0, 0.63, 0)); }
  else { glow.color.setHex(0xd8d0c0); g.add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 0.6, 12), glow), 0, 0.3, 0)); }
  g.position.set(p.at.x, 0, p.at.z);
  return { g, glow };
}

/** A lodge's front on the open ground, turned to its yaw: `place` stands it (and each piece) on the ground; `lit` lights
 *  the pieces used so far (all of them once it is open). */
export function lodgeFront(l: Lodge) {
  const group = new THREE.Group(), front = disguise(l), parts = l.s.pieces.map((p) => ({ p, ...piece(p) }));
  group.add(front, ...parts.map((x) => x.g));
  group.rotation.y = l.yaw; group.position.set(l.door.x, 0, l.door.z);
  return {
    group,
    /** Sets it on the ground: `y(x, z)` the ground's height at a local spot turned into the world. */
    place(y: (x: number, z: number) => number) {
      const c = Math.cos(l.yaw), s = Math.sin(l.yaw), wy = (lx: number, lz: number) => y(l.door.x + lx * c + lz * s, l.door.z - lx * s + lz * c);
      const base = wy(0, 0);
      group.position.y = base;
      for (const x of parts) x.g.position.y = wy(x.p.at.x, x.p.at.z) - base;
    },
    lit(done: readonly string[] | "all") {
      for (const x of parts) { const on = done === "all" || done.includes(x.p.id); x.glow.emissive.setHex(on ? GLOW[x.p.kind] : 0); x.glow.emissiveIntensity = on ? 1.4 : 0; }
    },
    dispose: () => dispose(group),
  };
}
export type LodgeFront = ReturnType<typeof lodgeFront>;

/** The inside of lodge `l`, in its own metres (the door at the origin, the open ground toward +z), and the tick that
 *  flickers its lamp. */
export function buildLodge(l: Lodge): { group: THREE.Group; tick: (time: number) => void; dispose: () => void } {
  const group = new THREE.Group(), r = ROOM, w = r.x1 - r.x0, d = r.z1 - r.z0, cx = (r.x0 + r.x1) / 2, cz = (r.z0 + r.z1) / 2;
  const look = l.s.room;
  group.add(new THREE.HemisphereLight(0xfff0d8, 0x201810, 0.5));
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2).translate(cx, 0, cz), mat(look.floor));
  floor.receiveShadow = true;
  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(Math.PI / 2).translate(cx, CEILING, cz), mat(0x2a2018));
  const walls = mat(look.wall);
  const plane = (len: number, h: number, x: number, y: number, z: number, ry: number) => new THREE.Mesh(new THREE.PlaneGeometry(len, h).rotateY(ry).translate(x, y, z), walls);
  group.add(floor, ceiling,
    plane(w, CEILING, cx, CEILING / 2, r.z0, 0),                                             // the back wall, facing in
    plane(d, CEILING, r.x0, CEILING / 2, cz, Math.PI / 2), plane(d, CEILING, r.x1, CEILING / 2, cz, -Math.PI / 2), // the sides
    plane(FRONT.x0 - r.x0, CEILING, (r.x0 + FRONT.x0) / 2, CEILING / 2, r.z1, Math.PI),      // the front, either side of the door
    plane(r.x1 - FRONT.x1, CEILING, (FRONT.x1 + r.x1) / 2, CEILING / 2, r.z1, Math.PI),
    plane(FRONT.x1 - FRONT.x0, CEILING - 2.1, 0, (CEILING + 2.1) / 2, r.z1, Math.PI));       // over the door
  // the long table, a stool or two, and the society's token on it
  group.add(at(new THREE.Mesh(new THREE.BoxGeometry(TABLE.x1 - TABLE.x0, 0.08, TABLE.z1 - TABLE.z0), mat(WOOD)), (TABLE.x0 + TABLE.x1) / 2, TABLE.h, (TABLE.z0 + TABLE.z1) / 2));
  for (const x of [TABLE.x0 + 0.1, TABLE.x1 - 0.1]) for (const z of [TABLE.z0 + 0.1, TABLE.z1 - 0.1]) group.add(at(new THREE.Mesh(new THREE.BoxGeometry(0.08, TABLE.h, 0.08), mat(WOOD)), x, TABLE.h / 2, z));
  group.add(at(new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 8), mat(BRONZE, { emissive: look.light, emissiveIntensity: 0.4 })), 0, TABLE.h + 0.12, (TABLE.z0 + TABLE.z1) / 2));
  // the members, at the back, each a body and a head
  l.s.members.forEach((m, i) => {
    const f = new THREE.Group(), hue = new THREE.Color().setHSL(((i * 0.29) + 0.05) % 1, 0.35, 0.35);
    f.add(at(new THREE.Mesh(new THREE.CapsuleGeometry(0.26, 0.9, 4, 10), mat(hue)), 0, 0.75, 0), at(new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 10), mat(0xc89a78)), 0, 1.55, 0));
    f.position.set(m.at.x, 0, m.at.z);
    group.add(f);
  });
  const lamp = new THREE.PointLight(look.light, 18, 12, 1.4);
  lamp.position.set(0, CEILING - 0.4, cz);
  group.add(lamp);
  return {
    group,
    tick: (time) => { lamp.intensity = 18 * (0.92 + 0.08 * Math.sin(time * 7.1) * Math.sin(time * 2.3)); },
    dispose: () => dispose(group),
  };
}

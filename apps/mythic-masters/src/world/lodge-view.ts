// A secret society's lodge (lodges.ts) drawn: on the open ground its front (a boarded cellar, a well, a hunting blind)
// and the puzzle's lanterns or bells round it, lit or rung as you solve it; inside, one low room with a table, a hearth
// and the members, a pocket shown while you are in it like a town's (town-view.ts), and dropped when you walk out.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { CEILING, FRONT, LODGES, PROPS, ROOM, type Lodge } from "./lodges.ts";
import { person, wall } from "./town-view.ts";

const WOOD = 0x5a4632, PLANK = 0x7a6248, STONE = 0x8a8578, BRONZE = 0x9a7a3a, DARK = 0x060504, FLAME = 0xffb04a;
const MEMBER = [0x7a3a2a, 0x3a5a7a, 0x5a6a3a];
const lambert = (color: number) => new THREE.MeshLambertMaterial({ color });

/** The inside of lodge `l`, in its own metres (the door at the origin, the room toward -z), and the tick that flickers
 * its hearth. */
export function buildLodge(l: Lodge): { group: THREE.Group; tick: (time: number) => void; dispose: () => void } {
  const group = new THREE.Group(), w = ROOM.x1 - ROOM.x0, d = ROOM.z1 - ROOM.z0, cx = (ROOM.x0 + ROOM.x1) / 2, cz = (ROOM.z0 + ROOM.z1) / 2;
  const mat = (color: number) => new THREE.MeshStandardMaterial({ color, roughness: 0.9 });
  group.add(new THREE.HemisphereLight(0xffe8c8, 0x1a1410, 0.45));
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2).translate(cx, 0, cz), mat(0x4a3a2a));
  floor.receiveShadow = true;
  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(Math.PI / 2).translate(cx, CEILING, cz), mat(0x3a2e24));
  const walls = mergeGeometries([
    wall(ROOM.x0, ROOM.z0, ROOM.x1, ROOM.z0, 0, CEILING, [0, 1]),
    wall(ROOM.x0, ROOM.z0, ROOM.x0, ROOM.z1, 0, CEILING, [1, 0]),
    wall(ROOM.x1, ROOM.z0, ROOM.x1, ROOM.z1, 0, CEILING, [-1, 0]),
    wall(ROOM.x0, 0, FRONT.x0, 0, 0, CEILING, [0, -1]),
    wall(FRONT.x1, 0, ROOM.x1, 0, 0, CEILING, [0, -1]),
    wall(FRONT.x0, 0, FRONT.x1, 0, 2.1, CEILING, [0, -1]),
  ]);
  group.add(floor, ceiling, new THREE.Mesh(walls ?? new THREE.BufferGeometry(), mat(l.society.front === "well" ? STONE : 0x6a5640)));
  // beams across the ceiling, low enough to duck
  for (let z = -1.5; z > ROOM.z0; z -= 2) group.add(new THREE.Mesh(new THREE.BoxGeometry(w, 0.18, 0.2).translate(cx, CEILING - 0.09, z), mat(WOOD)));
  for (const p of PROPS) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(p.x1 - p.x0, p.h, p.z1 - p.z0).translate((p.x0 + p.x1) / 2, p.h / 2, (p.z0 + p.z1) / 2), p.what === "hearth" ? mat(STONE) : mat(PLANK));
    m.castShadow = m.receiveShadow = true;
    group.add(m);
  }
  // the society's token on the table, and the hearth's fire
  const hearth = PROPS.find((p) => p.what === "hearth")!;
  const fire = new THREE.Mesh(new THREE.BoxGeometry(1, 0.45, 0.1).translate((hearth.x0 + hearth.x1) / 2, 0.45, hearth.z1 + 0.02), new THREE.MeshBasicMaterial({ color: FLAME }));
  const glow = new THREE.PointLight(FLAME, 14, 10, 1.6);
  glow.position.set((hearth.x0 + hearth.x1) / 2, 0.9, hearth.z1 + 0.6);
  const candle = new THREE.PointLight(0xffd8a0, 6, 8, 1.6);
  candle.position.set(0, 1.4, -4);
  group.add(fire, glow, candle, new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.25, 8).translate(0, 0.92, -4), new THREE.MeshBasicMaterial({ color: 0xfff0d0 })));
  for (const [i, m] of l.members.entries()) group.add(person(MEMBER[i % MEMBER.length]!, m.at.x, m.at.z));
  return {
    group,
    tick: (time) => { glow.intensity = 14 * (0.85 + 0.15 * Math.sin(time * 11) * Math.sin(time * 4.3)); candle.intensity = 6 * (0.94 + 0.06 * Math.sin(time * 17)); },
    dispose: () => group.traverse((o) => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); const ms = Array.isArray(o.material) ? o.material : [o.material]; for (const m of ms) m.dispose(); } }),
  };
}

/** The front: nothing much. A boarded hatch over a cellar, a dry well with its crank, a blind on stilts. `open` is the
 *  part that changes once the puzzle is solved (shown then). */
function front(kind: Lodge["society"]["front"]): { shut: THREE.Object3D; open: THREE.Object3D; still: THREE.Object3D } {
  const still = new THREE.Group(), shut = new THREE.Group(), open = new THREE.Group();
  if (kind === "cellar") {
    // a low frame of stone round the hole, boards nailed over it on a slant; open, the boards stand up and the steps show
    still.add(new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.5, 2.4).translate(0, 0.05, -1.4), lambert(STONE)));
    const boards = new THREE.Group();
    for (let i = 0; i < 4; i++) boards.add(new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.08, 2.3).translate(-0.84 + i * 0.56, 0, 0), lambert(i % 2 ? PLANK : WOOD)));
    boards.add(new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.1, 0.14).translate(0, 0.06, -0.6), lambert(WOOD)), new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.1, 0.14).translate(0, 0.06, 0.6), lambert(WOOD)));
    boards.position.set(0, 0.42, -1.4); boards.rotation.x = -0.25;
    shut.add(boards);
    const up = boards.clone(); up.position.set(0, 1.4, -2.6); up.rotation.x = -1.35;
    open.add(up, new THREE.Mesh(new THREE.PlaneGeometry(2.1, 1.9).rotateX(-Math.PI / 2).translate(0, 0.31, -1.4), new THREE.MeshBasicMaterial({ color: DARK })));
  } else if (kind === "well") {
    const ring = new THREE.CylinderGeometry(1.1, 1.2, 0.9, 16, 1, true).translate(0, 0.45, -1.4);
    still.add(new THREE.Mesh(ring, new THREE.MeshLambertMaterial({ color: STONE, side: THREE.DoubleSide })),
      new THREE.Mesh(new THREE.CircleGeometry(1.05, 16).rotateX(-Math.PI / 2).translate(0, 0.3, -1.4), new THREE.MeshBasicMaterial({ color: DARK })),
      new THREE.Mesh(new THREE.BoxGeometry(0.16, 2, 0.16).translate(-1.2, 1, -1.4), lambert(WOOD)), new THREE.Mesh(new THREE.BoxGeometry(0.16, 2, 0.16).translate(1.2, 1, -1.4), lambert(WOOD)),
      new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 2.6, 8).rotateZ(Math.PI / 2).translate(0, 1.85, -1.4), lambert(WOOD)));
    shut.add(new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.5, 0.1).translate(1.5, 1.6, -1.4), lambert(WOOD)));
    // open: the ladder's top over the rim, and a light far down the shaft
    open.add(new THREE.Mesh(new THREE.BoxGeometry(0.6, 1.2, 0.08).translate(0, 0.7, -0.5), lambert(PLANK)), new THREE.Mesh(new THREE.CircleGeometry(0.3, 12).rotateX(-Math.PI / 2).translate(0, 0.32, -1.4), new THREE.MeshBasicMaterial({ color: FLAME })));
  } else {
    still.add(new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.6, 2).translate(0, 2.8, -1.4), lambert(WOOD)), new THREE.Mesh(new THREE.ConeGeometry(1.8, 0.8, 4).rotateY(Math.PI / 4).translate(0, 4, -1.4), lambert(PLANK)));
    for (const [x, z] of [[-0.9, -0.5], [0.9, -0.5], [-0.9, -2.3], [0.9, -2.3]] as const) still.add(new THREE.Mesh(new THREE.BoxGeometry(0.14, 2, 0.14).translate(x, 1, z), lambert(WOOD)));
    shut.add(new THREE.Mesh(new THREE.BoxGeometry(0.8, 1.1, 0.06).translate(0, 2.6, -0.38), lambert(PLANK)));
    open.add(new THREE.Mesh(new THREE.BoxGeometry(0.8, 1.1, 0.06).translate(0, 2.6, -0.38), new THREE.MeshBasicMaterial({ color: FLAME })));
  }
  return { shut, open, still };
}

/** One puzzle thing, standing at its own spot: its mesh, and how it shows `on` (lit, rung). */
function thing(kind: string, size: number): { obj: THREE.Group; set: (on: boolean, time: number, since: number) => void } {
  const obj = new THREE.Group();
  if (kind === "lantern") {
    const head = new THREE.MeshStandardMaterial({ color: 0x3a3428, emissive: FLAME, emissiveIntensity: 0, roughness: 0.6 });
    obj.add(new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.7, 0.12).translate(0, 0.85, 0), lambert(WOOD)), new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.42, 0.34).translate(0, 1.9, 0), head),
      new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.2, 4).rotateY(Math.PI / 4).translate(0, 2.2, 0), lambert(0x2a2620)));
    return { obj, set: (on) => { head.emissiveIntensity = on ? 2.2 : 0; } };
  }
  if (kind === "bell") {
    const bell = new THREE.Mesh(new THREE.CylinderGeometry(size * 0.35, size * 0.6, size, 14, 1, true).translate(0, -size / 2 - 0.08, 0), new THREE.MeshStandardMaterial({ color: BRONZE, metalness: 0.7, roughness: 0.4, side: THREE.DoubleSide, emissive: 0x4a3010, emissiveIntensity: 0 }));
    const swing = new THREE.Group(); swing.position.y = 2.1; swing.add(bell);
    obj.add(new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.3, 0.12).translate(-0.55, 1.15, 0), lambert(WOOD)), new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.3, 0.12).translate(0.55, 1.15, 0), lambert(WOOD)),
      new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.14, 0.14).translate(0, 2.2, 0), lambert(WOOD)), swing);
    return { obj, set: (on, time, since) => { (bell.material as THREE.MeshStandardMaterial).emissiveIntensity = on ? 1 : 0; swing.rotation.x = on ? Math.sin((time - since) * 9) * 0.5 * Math.exp(-(time - since) * 1.2) : 0; } };
  }
  const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.05, 6, 14), lambert(0x4a4a48));
  wheel.position.y = 1.1;
  obj.add(new THREE.Mesh(new THREE.BoxGeometry(0.2, 1.1, 0.2).translate(0, 0.55, 0), lambert(STONE)), wheel);
  return { obj, set: (on, time) => { wheel.rotation.z = on ? time * 2 : 0; } };
}

const SHOW_R = 400; // metres: a lodge farther than this isn't drawn

/** Every lodge's front and things on the open ground. `update` stands them on the ground near you and shows what the
 *  puzzle has lit or rung (`done`, by lodge id) and which lodges are open. */
export function lodgeGrounds(parent: THREE.Group, groundY: (x: number, z: number) => number) {
  const all = [...LODGES.values()].map((l) => {
    const g = new THREE.Group(), f = front(l.society.front), sizes = [0.62, 0.5, 0.4, 0.32];
    g.add(f.still, f.shut, f.open);
    g.rotation.y = l.yaw; g.visible = false;
    const things = l.things.map((t, i) => { const p = thing(t.kind, sizes[i] ?? 0.4); p.obj.rotation.y = l.yaw; parent.add(p.obj); p.obj.visible = false; return { t, p, since: 0, was: false }; });
    parent.add(g);
    return { l, g, f, things };
  });
  return {
    update(me: { x: number; z: number }, time: number, done: ReadonlyMap<string, readonly string[]>, open: (l: Lodge) => boolean) {
      for (const a of all) {
        // stood on the ground as it is drawn now (it streams in), as poi-view.ts stands the other places
        const y = groundY(a.l.door.x, a.l.door.z), near = Number.isFinite(y) && Math.hypot(a.l.door.x - me.x, a.l.door.z - me.z) < SHOW_R;
        a.g.visible = near;
        for (const x of a.things) x.p.obj.visible = near;
        if (!near) continue;
        a.g.position.set(a.l.door.x, Math.max(0, y), a.l.door.z);
        for (const x of a.things) { const ty = groundY(x.t.x, x.t.z); x.p.obj.position.set(x.t.x, Math.max(0, Number.isFinite(ty) ? ty : y), x.t.z); }
        const isOpen = open(a.l), lit = done.get(a.l.id) ?? [];
        a.f.shut.visible = !isOpen; a.f.open.visible = isOpen;
        for (const x of a.things) {
          const on = isOpen || lit.includes(x.t.id);
          if (on && !x.was) x.since = time;
          x.was = on;
          x.p.set(on, time, x.since);
        }
      }
    },
  };
}

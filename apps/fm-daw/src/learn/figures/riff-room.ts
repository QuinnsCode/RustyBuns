// The 3D half of `riff-five` (the Tour's "Every dimension", #7509): a small room with a speaker cabinet, and two of the
// studio's own avatars (studio/figure.ts on @rustybuns/util/avatar's defaults): you on guitar and a friend nodding to the
// beat. The cone pumps with the riff (one swing slowed down, as the Circuit view), each note sends a ring of pressure
// out across the floor (slowed: sound would cross this room in a hundredth of a second), and the walls warm with how
// loud it is. Room and Players switch their halves on and off. Loaded only once one of the two is on, so three.js and
// the bodies are fetched only then.
import * as THREE from "three";
import { defaultAvatar } from "@rustybuns/util/avatar";
import { figure, type Figure } from "../../studio/figure.ts";
import { HOLE } from "./figure-ui.ts";
import type { Frame } from "./figure-ui.ts";
import { noWebgl, stage3d } from "./stage3d.ts";

const FLOOR = -0.9, RING_S = 1.6;

export function riffRoom(f: Frame) {
  const s = stage3d(f, "A room with a speaker and two players: the riff pumps the cone, sends rings of air out and warms the walls", 5.2, (w) => Math.round(Math.min(280, Math.max(190, w * 0.52))));
  if (!s) { noWebgl(f, "This browser can't draw 3D: the room holds a speaker and two players, you on guitar and a friend."); return null; }
  s.turn.yaw = 0.5; s.turn.pitch = 0.28;

  const room = new THREE.Group();
  const wallMat = new THREE.MeshStandardMaterial({ color: 0x2a2724, emissive: new THREE.Color(HOLE), emissiveIntensity: 0, roughness: 0.9 });
  const floor = new THREE.Mesh(new THREE.BoxGeometry(5, 0.05, 4), new THREE.MeshStandardMaterial({ color: 0x3b2e24, roughness: 0.8 }));
  floor.position.y = FLOOR - 0.025;
  const back = new THREE.Mesh(new THREE.BoxGeometry(5, 2.4, 0.06), wallMat);
  back.position.set(0, FLOOR + 1.2, -2);
  const side = new THREE.Mesh(new THREE.BoxGeometry(0.06, 2.4, 4), wallMat);
  side.position.set(-2.5, FLOOR + 1.2, 0);
  // the cabinet and its cone, against the back wall
  const cab = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.8, 0.4), new THREE.MeshStandardMaterial({ color: 0x17191b, roughness: 0.7 }));
  cab.position.set(-1.2, FLOOR + 0.4, -1.7);
  const cone = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.12, 32, 1, true), new THREE.MeshStandardMaterial({ color: 0x9a8f86, side: THREE.DoubleSide, roughness: 0.6 }));
  cone.rotation.x = -Math.PI / 2;
  cab.add(cone);
  room.add(floor, back, side, cab);
  s.scene.add(room);

  // the rings: one per note, out from the cabinet over the floor
  const ringGeo = new THREE.RingGeometry(0.96, 1, 64);
  const rings = Array.from({ length: 6 }, () => {
    const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0xffd696, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false }));
    m.rotation.x = -Math.PI / 2;
    m.position.set(cab.position.x, FLOOR + 0.02, cab.position.z + 0.3);
    room.add(m);
    return { m, born: -1 };
  });

  const players = new THREE.Group();
  const you: Figure = figure(defaultAvatar("You"), "You", true);
  you.group.position.set(0.1, FLOOR, -0.2);
  you.group.rotation.y = Math.PI - 0.5;
  const friend: Figure = figure(defaultAvatar("Your friend"), "Your friend", true);
  friend.group.position.set(1.3, FLOOR, -0.6);
  friend.group.rotation.y = Math.PI + 0.1;
  players.add(you.group, friend.group);
  s.scene.add(players);
  f.onDispose(() => { you.dispose(); friend.dispose(); });

  let lastNote = -1, ring = 0, age = 0, lastT = 0;
  return {
    draw(o: { t: number; level: number; v: number; note: number; beat: number; room: boolean; players: boolean }) {
      room.visible = o.room;
      players.visible = o.players;
      const dt = Math.max(0, Math.min(0.1, o.t - lastT));
      lastT = o.t; age += dt;
      if (o.note !== lastNote) { lastNote = o.note; rings[ring]!.born = age; ring = (ring + 1) % rings.length; }
      cone.position.z = 0.21 + 0.05 * o.v;
      wallMat.emissiveIntensity = 0.35 * o.level;
      for (const r of rings) {
        const k = r.born < 0 ? 1 : (age - r.born) / RING_S, mat = r.m.material;
        r.m.scale.setScalar(0.2 + 3.2 * Math.min(1, k));
        if (mat instanceof THREE.MeshBasicMaterial) mat.opacity = k < 1 ? 0.6 * (1 - k) : 0;
      }
      you.pose({ speed: 0, seated: false, play: null, note: o.level > 0.1, t: o.t, guitar: o.level, look: friend.group.position });
      friend.pose({ speed: 0, seated: false, play: null, note: false, t: o.t, beat: o.beat, look: you.group.position });
      s.render();
    },
  };
}

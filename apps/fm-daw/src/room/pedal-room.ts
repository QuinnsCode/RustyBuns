// The gear room's pedal room (lounge-plan.ts PEDAL_ROOM): white ledges floor to ceiling on the back brick and the left
// block, meeting in the corner, packed with display pedals of our own (@rustybuns/models/pedals, instanced: a few
// draw calls for every pedal), a white counter of big units against the left wall, and guitars hung on the brick
// beside the shelves. Nothing here can be picked
// up: the playable pedals stand on the pedal wall (frame.ts PEDAL_WALL, models.ts), lit, in front of these. Browser only.
import * as THREE from "three";
import { pedalShelves } from "@rustybuns/models/pedals";
import { gear, guitarFinish } from "@rustybuns/models/gear";
import { BAY, PEDAL_ROOM } from "./lounge-plan.ts";

export interface PedalRoom { group: THREE.Group; pedals: number }

export function pedalRoom(high: boolean): PedalRoom {
  const g = new THREE.Group(), quality = high ? "high" : "low", P = PEDAL_ROOM;
  g.name = "pedal-room";
  const back = pedalShelves({ width: P.back.x1 - P.back.x0, ledges: P.back.ledges, seed: 1907, quality });
  back.group.position.set(P.back.x0, 0, P.back.z);
  const leftW = P.left.z1 - P.left.z0, left = pedalShelves({ width: leftW, ledges: P.left.ledges, seed: 2211, quality });
  // its +z out from the block (+x in the room), its x along the wall from the door's end toward the corner (-z)
  left.group.rotation.y = Math.PI / 2;
  left.group.position.set(P.left.x, 0, P.left.z1);
  // the counter: a white cabinet with a pale top, big units standing along it against the wall
  const c = P.counter, cw = c.z1 - c.z0, white = new THREE.MeshStandardMaterial({ color: 0xf1efe9, roughness: 0.75 });
  const cab = new THREE.Mesh(new THREE.BoxGeometry(c.depth, c.top - 0.03, cw), white);
  cab.position.set(BAY.x0 + c.depth / 2, (c.top - 0.03) / 2, (c.z0 + c.z1) / 2);
  const top = new THREE.Mesh(new THREE.BoxGeometry(c.depth + 0.02, 0.03, cw + 0.02), new THREE.MeshStandardMaterial({ color: 0xd9d3c4, roughness: 0.55 }));
  top.position.set(BAY.x0 + c.depth / 2, c.top - 0.015, (c.z0 + c.z1) / 2);
  const kick = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.08, cw - 0.02), new THREE.MeshStandardMaterial({ color: 0x2a2b2d, roughness: 0.9 }));
  kick.position.set(BAY.x0 + c.depth - 0.035, 0.04, (c.z0 + c.z1) / 2);
  const units = pedalShelves({ width: cw, ledges: [{ y: c.top, family: "utility", big: true, depth: c.depth * 0.6 }], seed: 3301, quality, shelves: false });
  units.group.rotation.y = Math.PI / 2;
  units.group.position.set(BAY.x0, 0, c.z1);
  g.add(back.group, left.group, cab, top, kick, units.group);
  // guitars on hangers, flat to the brick
  const hanger = new THREE.MeshStandardMaterial({ color: 0x1b1c1e, roughness: 0.5, metalness: 0.6 });
  for (const [x, seed] of P.guitars) {
    const gtr = gear("guitar", { look: guitarFinish(seed) });
    gtr.position.set(x, 1.0, BAY.z0 + 0.06);
    gtr.rotation.z = 0.02 * Math.sin(seed);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.02, 0.07), hanger);
    arm.position.set(x, 2.02, BAY.z0 + 0.035);
    g.add(gtr, arm);
  }
  g.traverse((o) => { o.castShadow = false; });
  return { group: g, pedals: back.count + left.count + units.count };
}

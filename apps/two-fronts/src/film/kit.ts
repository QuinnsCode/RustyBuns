// The battle's model kit, for parts with no texture laid on them: the film's surfaces are worked out in space (surface.ts).
import type * as THREE from "three";
import { Kit } from "../battle/models.ts";

export class Bench extends Kit {
  override add(on: THREE.Object3D, geo: THREE.BufferGeometry, ...rest: Parameters<Kit["add"]> extends [unknown, unknown, ...infer R] ? R : never) {
    geo.deleteAttribute("uv");
    return super.add(on, geo, ...rest);
  }
}

// The sources the room had no thing for (#6664, src/studio/sources.ts): the guitar rig, the aux input's DI box and the
// plugin rack. Front toward +z, centred on the spot's thing, for the jam room and the builder alike.
import * as THREE from "three";
import { gear } from "@rustybuns/models/gear";
import { surface } from "./look.ts";
import type { Spot } from "./room.ts";

export function sourceModel(s: Spot): THREE.Group {
  const g = new THREE.Group(), t = s.thing;
  const put = <T extends THREE.Object3D>(o: T, x: number, y: number, z: number) => { o.position.set(x, y, z); g.add(o); return o; };
  const box = (w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number) => {
    const o = put(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m), x, y, z); o.castShadow = o.receiveShadow = true; return o;
  };
  if (s.kind === "guitar") {
    // a half stack, the guitar leaning on its front and three pedals on the floor
    put(gear("cab-4x12"), t.w * 0.16, 0, -0.04);
    put(gear("amp-head"), t.w * 0.16, 0.755, -0.04);
    put(gear("guitar"), -t.w * 0.33, 0.02, 0.14).rotation.set(-0.18, 0, 0.12);
    ["#c2452e", "#2f7d5a", "#3763a8"].forEach((c, i) => box(0.08, 0.05, 0.12, surface("steel", c), -0.2 + i * 0.13, 0.025, t.d / 2 - 0.06));
  } else {
    // a road case for the DI box to sit on, or the rack unit to stand on
    const h = s.kind === "aux" ? t.h - 0.05 : 0.18;
    box(t.w, h, t.d, surface("tolex", t.color), 0, h / 2, 0);
    const unit = put(gear(s.kind === "aux" ? "di-box" : "amp-rack-4u"), 0, h, 0);
    // a DI box is a hand wide: three times its size, so you can find it across a room
    if (s.kind === "aux") unit.scale.setScalar(2.5);
  }
  return g;
}

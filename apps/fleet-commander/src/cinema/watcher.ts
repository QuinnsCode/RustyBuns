// The bridge as everyone who follows the commander sees it: him from behind, over his right shoulder, dark against the
// window. Never his face. It goes where the camera goes, so he is there in any shot from the ship. Who else stands
// there, and how near the glass he is, is the film's to say (`Staging.bridge`).
import * as THREE from "three";
import { crewIn, stand } from "../story/crew.ts";
import { dressOf, personOf, wardrobe } from "../story/wardrobe.ts";
import type { Bridge, Stood } from "./staging.ts";

const HIM = "cast.strategist";
function figure({ who = HIM, wears }: Partial<Stood>): THREE.Group {
  const p = personOf(wardrobe, who), dress = p && dressOf(wardrobe, wears ? { ...p, wears } : p);
  if (!dress) throw new Error(`the bridge: nobody called ${who} in the wardrobe`);
  const g = stand(dress);
  // Only the window lights them.
  g.traverse((o) => { if (o instanceof THREE.Mesh && o.material instanceof THREE.MeshStandardMaterial) { const m = o.material.clone(); m.color.multiplyScalar(0.4); m.envMapIntensity = 0.15; m.roughness = 0.75; o.material = m; o.frustumCulled = false; } });
  g.rotation.y = Math.PI + 0.14;
  return g;
}

export class Watcher {
  readonly root = new THREE.Group();
  private people = new Map<string, THREE.Group>();
  private alarm = new THREE.PointLight(0xff2414, 0, 9, 2);
  constructor() {
    const iron = new THREE.MeshStandardMaterial({ color: 0x0b0d12, roughness: 0.55, metalness: 0.6, envMapIntensity: 0.25 });
    const bar = (w: number, h: number, x: number, y: number, lean = 0) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.22), iron); m.position.set(x, y, -1.5); m.rotation.z = lean; m.frustumCulled = false; this.root.add(m); };
    bar(14, 0.5, 0, 0.62); bar(14, 0.4, 0, 2.62); for (const x of [-3.3, -1.15, 1.95, 4.4]) bar(0.13, 2.4, x, 1.6, x * -0.02);
    this.alarm.position.set(0.5, 2.5, 0.7); this.root.add(this.alarm);
  }
  /** In front of `camera` at second `t`. */
  at(camera: THREE.PerspectiveCamera, on: Bridge | undefined, t: number) {
    this.root.visible = !!on;
    // Its lamp is always lit in the count: a light that comes and goes makes every material build itself again.
    this.alarm.intensity = 0;
    if (!on) return;
    const k = (t - on.from) / (on.to - on.from), e = k * k * (3 - 2 * k), tall = typeof on.tall === "number" ? on.tall : on.tall[0] + (on.tall[1] - on.tall[0]) * e, side = typeof on.side === "number" ? on.side : on.side[0] + (on.side[1] - on.side[0]) * e;
    const far = tall / 2 / Math.tan((camera.fov * Math.PI) / 360);
    this.root.quaternion.copy(camera.quaternion);
    this.root.position.set(0, -1.5 + 0.02 * Math.sin(t * 0.31), -far).applyQuaternion(camera.quaternion).add(camera.position);
    if (on.alarm !== undefined && t > on.alarm) this.alarm.intensity = 5 * (0.25 + 0.75 * Math.max(0, Math.sin((t - on.alarm) * 2.1)) ** 2);
    for (const g of this.people.values()) g.visible = false;
    for (const [i, s] of [{ ...on, side, ahead: on.ahead ?? 0 }, ...(on.others ?? [])].entries()) {
      const key = `${i} ${s.who} ${s.wears}`;
      let g = this.people.get(key);
      if (!g) { g = figure(s); this.people.set(key, g); this.root.add(g); }
      g.visible = true;
      g.position.set(s.side + 0.01 * Math.sin(t * 0.23 + i), 0, -s.ahead);
      crewIn(g)?.at(() => ({ x: 0, y: 0, z: 0 }), t + i * 3.7);
    }
  }
}

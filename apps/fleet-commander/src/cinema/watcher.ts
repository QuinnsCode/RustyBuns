// The fleet commander, as everyone who follows him sees him: from behind, over his right shoulder, dark against the
// window of his own bridge. Never his face. He goes where the camera goes, so he is there in any shot from the ship.
import * as THREE from "three";
import { crewIn, stand } from "../story/crew.ts";
import { dressOf, personOf, wardrobe } from "../story/wardrobe.ts";

export class Watcher {
  readonly root = new THREE.Group();
  private him: THREE.Group | null = null;
  constructor() {
    const who = personOf(wardrobe, "cast.commander"), dress = who && dressOf(wardrobe, { ...who, wears: "uni.navy.flag" });
    if (dress) {
      const him = stand(dress);
      // Only the window lights him.
      him.traverse((o) => { if (o instanceof THREE.Mesh && o.material instanceof THREE.MeshStandardMaterial) { const m = o.material.clone(); m.color.multiplyScalar(0.4); m.envMapIntensity = 0.15; m.roughness = 0.75; o.material = m; o.frustumCulled = false; } });
      him.rotation.y = Math.PI + 0.14;
      this.him = him; this.root.add(him);
    }
    const iron = new THREE.MeshStandardMaterial({ color: 0x0b0d12, roughness: 0.55, metalness: 0.6, envMapIntensity: 0.25 });
    const bar = (w: number, h: number, x: number, y: number, lean = 0) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.22), iron); m.position.set(x, y, -1.5); m.rotation.z = lean; m.frustumCulled = false; this.root.add(m); };
    bar(14, 0.5, 0, 0.62); bar(14, 0.4, 0, 2.62); for (const x of [-3.3, -1.15, 1.95, 4.4]) bar(0.13, 2.4, x, 1.6, x * -0.02);
  }
  /** In front of `camera` at second `t`: `tall` is how many metres of the bridge the picture's height takes in. */
  at(camera: THREE.PerspectiveCamera, on: { tall: number; side: number } | undefined, t: number) {
    this.root.visible = !!on;
    if (!on) return;
    const far = on.tall / 2 / Math.tan((camera.fov * Math.PI) / 360);
    this.root.quaternion.copy(camera.quaternion);
    this.root.position.set(0, -1.5 + 0.02 * Math.sin(t * 0.31), -far).applyQuaternion(camera.quaternion).add(camera.position);
    if (this.him) { this.him.position.set(on.side + 0.01 * Math.sin(t * 0.23), 0, 0); crewIn(this.him)?.at(() => ({ x: 0, y: 0, z: 0 }), t); }
  }
}

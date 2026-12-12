// The Lakeside Gathering's canopy: kites of two-way stretch lycra tied corner to corner, 45 m across, on bamboo poles
// 40 ft tall. The model is Blender's (blender/canopy.py, draped there by the cloth solver, public/canopy/canopy.glb);
// here it is painted and moved by the wind. A tie holds, so a kite's corners never move; its belly lifts when a gust
// comes through and its free edges flutter. The wind is a function of place and the clock it's given, so everyone
// sees the same gust and a trailer frame comes out the same every time.
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

/** How free a point of a kite is, 0 at a tie to 1 along the middle of an edge and across the belly: (u, v) is the
 *  kite's own, 0 or 1 at each corner. */
export function free(u: number, v: number): number {
  return 1 - (1 - 4 * u * (1 - u)) * (1 - 4 * v * (1 - v));
}

/** The wind at (x, z) metres, `t` seconds: 0 still to 1 a full gust. Fronts roll across the floor, and now and then
 *  it drops. */
export function gust(x: number, z: number, t: number): number {
  const front = Math.sin(0.11 * x + 0.07 * z - 0.9 * t), cross = Math.sin(-0.05 * x + 0.13 * z - 0.53 * t + 1.7);
  return Math.min(1, Math.max(0, 0.35 + 0.3 * (0.5 + 0.5 * Math.sin(0.21 * t)) + 0.25 * front + 0.2 * cross));
}

/** How far a point of a kite stands off where it hangs, metres along its normal: the belly filling with the gust, and
 *  a quick flutter wherever it is free. `phase` (0 to 1) is the kite's own, `span` its length in metres. */
export function lift(u: number, v: number, phase: number, span: number, x: number, z: number, t: number): number {
  const g = gust(x, z, t), belly = 16 * u * (1 - u) * v * (1 - v);
  return span * g * (0.06 * belly + 0.012 * free(u, v) * Math.sin(t * 7 + phase * Math.PI * 2 + u * 5 + v * 3));
}

export interface Canopy {
  group: THREE.Group;
  /** Move the cloth to where the wind has it at `t` seconds. */
  sway(t: number): void;
}

/** What the rig is made of: colour, roughness, metalness, and a glow for the lamps. */
const RIG: Record<string, [number, number, number, number]> = {
  bamboo: [0xb08a4e, 0.55, 0, 0], rope: [0xd8cba8, 0.95, 0, 0], steel: [0x8a8f98, 0.4, 0.8, 0], lamp: [0xffe2a0, 0.3, 0, 2],
};

/** The canopy from its file, standing on y = 0 with its middle at the origin. */
export async function loadCanopy(url: string): Promise<Canopy> {
  const gl = await new GLTFLoader().loadAsync(url), group = gl.scene;
  const cloth: { geometry: THREE.BufferGeometry; pos: THREE.BufferAttribute; rest: Float32Array; up: Float32Array; uv: THREE.BufferAttribute; panel: THREE.BufferAttribute }[] = [];
  group.traverse((o) => {
    if (!(o instanceof THREE.Mesh) || !(o.material instanceof THREE.MeshStandardMaterial)) return;
    const name = o.material.name, rig = RIG[name];
    if (rig) {
      o.material = new THREE.MeshStandardMaterial({ color: rig[0], roughness: rig[1], metalness: rig[2], emissive: rig[0], emissiveIntensity: rig[3] });
      return;
    }
    if (!name.startsWith("lycra-")) return;
    // lit from both sides, and a little of the sun comes through it: from underneath the dye glows
    const dye = o.material.color;
    o.material = new THREE.MeshStandardMaterial({ color: dye, roughness: 0.9, side: THREE.DoubleSide, emissive: dye, emissiveIntensity: 0.3 });
    const g = o.geometry, pos = g.getAttribute("position"), normal = g.getAttribute("normal"), uv = g.getAttribute("uv"), panel = g.getAttribute("uv1");
    if (!(pos instanceof THREE.BufferAttribute && normal instanceof THREE.BufferAttribute && uv instanceof THREE.BufferAttribute && panel instanceof THREE.BufferAttribute)) return;
    // the cloth is pushed along the normals it hangs with (`up`); the light then reads the shape the wind gives it, so
    // a filling belly brightens and darkens as it turns to the sun, which is how you see wind on cloth from below
    cloth.push({ geometry: g, pos, rest: Float32Array.from(pos.array), up: Float32Array.from(normal.array), uv, panel });
  });
  const sway = (t: number) => {
    for (const { geometry, pos, rest, up, uv, panel } of cloth) {
      for (let i = 0; i < pos.count; i++) {
        const x = rest[i * 3]!, y = rest[i * 3 + 1]!, z = rest[i * 3 + 2]!;
        const d = lift(uv.getX(i), uv.getY(i), panel.getX(i), panel.getY(i) * 10, x, z, t);
        pos.setXYZ(i, x + up[i * 3]! * d, y + up[i * 3 + 1]! * d, z + up[i * 3 + 2]! * d);
      }
      pos.needsUpdate = true;
      geometry.computeVertexNormals();
    }
  };
  return { group, sway };
}

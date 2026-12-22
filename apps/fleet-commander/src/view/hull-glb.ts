// The Blender hulls (blender/hulls.py, built by `bun scripts/hulls.ts`): public/ships/<kind>.glb holds two objects,
// `near` (every piece) and `far` (the silhouette, cut coarse), in the sheet's frame and metres. A hull that has one
// wears it in place of its sheet-built pieces, near and far; one that has none (or a page that can't fetch it) keeps
// the pieces `ships.ts` builds. A material named `glow-…` is lit: its meshes stay lit in the holo look, like the drives.
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import type { ShipKind } from "../names.ts";
import { glbBytes } from "../story/stage.ts";

type Hull = { near: THREE.Object3D; far: THREE.Object3D };

/** Where a hull's GLB is served. */
export const hullUrl = (kind: ShipKind, base: string = import.meta.env?.BASE_URL ?? "/") => `${base}ships/${kind}.glb`;

/** A lit material in its own flat colour. Blender's glow strength has no bloom to go to here: it would clip every drive
 *  to white, and the colour is what says whose ship it is. */
const flat = (m: THREE.MeshStandardMaterial) => new THREE.MeshBasicMaterial({ name: m.name, color: m.emissive });

/** A GLB's two levels, each lit mesh flagged and in its flat colour. Throws when either level is missing. */
export async function parseHull(bytes: ArrayBuffer, loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)): Promise<Hull> {
  const { scene } = await loader.parseAsync(bytes, "");
  const near = scene.getObjectByName("near"), far = scene.getObjectByName("far");
  if (!near || !far) throw new Error(`a hull GLB needs objects named near and far, and has ${scene.children.map((c) => c.name).join(", ")}`);
  const glows = new Map<string, THREE.MeshBasicMaterial>();
  for (const level of [near, far]) {
    level.position.set(0, 0, 0);
    level.traverse((o) => {
      if (!(o instanceof THREE.Mesh) || !(o.material instanceof THREE.MeshStandardMaterial) || !o.material.name.startsWith("glow-")) return;
      const lit = glows.get(o.material.name) ?? flat(o.material);
      glows.set(lit.name, lit);
      o.material = lit;
      o.userData.engine = true;
    });
  }
  return { near, far };
}

/** A kind's hull once it is in, or null when there is none: shared, so clone it before changing it. */
export const hullOf = (kind: ShipKind) => load(kind);

const loads = new Map<ShipKind, Promise<Hull | null>>();
function load(kind: ShipKind): Promise<Hull | null> {
  let p = loads.get(kind);
  if (!p) {
    p = glbBytes(hullUrl(kind))
      .then((bytes) => (bytes ? parseHull(bytes) : null))
      .catch((e: unknown) => { console.warn(`hull ${kind}: ${e instanceof Error ? e.message : String(e)}`); return null; });
    loads.set(kind, p);
  }
  return p;
}

/** Dresses a `sheetModel` hull in its Blender GLB when there is one: true once it wears it. */
export async function wearHull(g: THREE.Group, kind: ShipKind): Promise<boolean> {
  const hull = await load(kind), lod = g.getObjectByName(`${kind}~lod`);
  if (!hull || !(lod instanceof THREE.LOD)) return false;
  for (const [i, level] of [hull.near, hull.far].entries()) {
    const slot = lod.levels[i]!.object;
    slot.clear();
    slot.add(level.clone());
  }
  g.userData.from = "glb";
  return true;
}

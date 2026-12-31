// The Blender hulls (blender/hulls.py, built by `bun scripts/hulls.ts`): public/ships/<kind>.glb holds two objects,
// `near` (every piece) and `far` (the silhouette, cut coarse), in the sheet's frame and metres. A hull that has one
// wears it in place of its sheet-built pieces, near and far; one that has none (or a page that can't fetch it) keeps
// the pieces `ships.ts` builds. A material named `glow-…` is lit: its meshes stay lit in the holo look, like the drives.
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import type { ShipKind } from "../names.ts";
import { FAR_AT } from "./ships.ts";
import { glbBytes } from "../story/stage.ts";

type Hull = { near: THREE.Object3D; middle?: THREE.Object3D; far: THREE.Object3D };

/** The kinds whose battle wears the ship the films wear, cut light (`scripts/battle-hulls.ts`). The films still load the other file. */
export const BATTLE: readonly ShipKind[] = ["dreadnought", "destroyer", "carrier", "cruiser", "corvette"];
/** How far off (battle units, for a hull drawn life size) the near level gives way to the middle one. */
export const MIDDLE_AT = 1400;

/** Where a hull's GLB is served. */
export const hullUrl = (kind: string, base: string = import.meta.env?.BASE_URL ?? "/") => `${base}ships/${kind}.glb`;

/** A lit material in its own flat colour. Blender's glow strength has no bloom to go to here: it would clip every drive
 *  to white, and the colour is what says whose ship it is. */
const flat = (m: THREE.MeshStandardMaterial) => new THREE.MeshBasicMaterial({ name: m.name, color: m.emissive });

/** A GLB's levels (`middle` only in a battle hull), each lit mesh flagged and in its flat colour. Throws when near or far is missing. */
export async function parseHull(bytes: ArrayBuffer, loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)): Promise<Hull> {
  const { scene } = await loader.parseAsync(bytes, "");
  const near = scene.getObjectByName("near"), middle = scene.getObjectByName("middle"), far = scene.getObjectByName("far");
  if (!near || !far) throw new Error(`a hull GLB needs objects named near and far, and has ${scene.children.map((c) => c.name).join(", ")}`);
  const glows = new Map<string, THREE.MeshBasicMaterial>();
  for (const level of [near, middle, far]) {
    if (!level) continue;
    // Blender lays its two levels side by side. A battle hull's sit in place, and its node's own offset undoes the packing.
    if (!middle) level.position.set(0, 0, 0);
    level.traverse((o) => {
      if (!(o instanceof THREE.Mesh) || !(o.material instanceof THREE.MeshStandardMaterial) || !o.material.name.startsWith("glow-")) return;
      const lit = glows.get(o.material.name) ?? flat(o.material);
      glows.set(lit.name, lit);
      o.material = lit;
      o.userData.engine = true;
    });
  }
  return { near, ...(middle && { middle }), far };
}

/** A kind's hull once it is in, or null when there is none: shared, so clone it before changing it. */
export const hullOf = (kind: ShipKind) => load(kind);

const loads = new Map<string, Promise<Hull | null>>();
function load(kind: ShipKind, file: string = kind): Promise<Hull | null> {
  let p = loads.get(file);
  if (!p) {
    p = glbBytes(hullUrl(file))
      .then((bytes) => (bytes ? parseHull(bytes) : null))
      .catch((e: unknown) => { console.warn(`hull ${kind}: ${e instanceof Error ? e.message : String(e)}`); return null; });
    loads.set(file, p);
  }
  return p;
}

/** Dresses a `sheetModel` hull in its Blender GLB when there is one: true once it wears it. */
export async function wearHull(g: THREE.Group, kind: ShipKind): Promise<boolean> {
  const hull = (BATTLE.includes(kind) && (await load(kind, `battle/${kind}`))) || (await load(kind)), lod = g.getObjectByName(`${kind}~lod`);
  if (!hull || !(lod instanceof THREE.LOD)) return false;
  for (const [slot, level] of [[lod.levels[0]!.object, hull.near], [lod.levels.at(-1)!.object, hull.far]] as const) {
    slot.clear();
    slot.add(level.clone());
  }
  if (hull.middle) lod.addLevel(new THREE.Group().add(hull.middle.clone()), MIDDLE_AT);
  g.userData.from = "glb"; delete g.userData.swaps;
  return true;
}

/** Where a hull with three levels swaps them: further out the bigger she is drawn, so a swap is never seen. As wire, she
 *  wears the middle level up close too: the near one has so many lines that it fills in. */
export function swapAt(g: THREE.Group, size: number, wire: boolean) {
  const key = wire ? -size : size;
  if (g.userData.swaps === key) return;
  const lod = g.children[0];
  g.userData.swaps = key;
  if (!(lod instanceof THREE.LOD) || lod.levels.length < 3) return;
  lod.levels[1]!.distance = wire ? 0 : MIDDLE_AT * size;
  lod.levels[2]!.distance = FAR_AT * size;
}

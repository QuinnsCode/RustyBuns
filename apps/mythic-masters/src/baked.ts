// The baked beasts (`bun run bake mythic-masters --go`, scripts/bake.ts): public/baked/models/<id>.glb squeezed (meshopt,
// KTX2 textures) and <id>.lod1.glb / .lod2.glb with about half and a fifth of the triangles, each with its own rig
// sidecar (`bun scripts/baked-rigs.ts`, which says why). loadBeast (beasts.ts) reads them once main.ts hands over its
// renderer (`useBaked`), and the originals in public/models/ until then, or for a beast rebuilt since the page opened.
// The bearer loads its own through `gltfOf`. The flora keep their originals: flora.ts moves their geometry in place, and a
// baked copy's positions are quantised to 16-bit integers that a move past ±1 would clip.
import type * as THREE from "three";
import type { GLTF, GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { gltfLoader } from "@rustybuns/models/glb";

/** The copies the bake writes (scripts/bake.ts LODS): 0 is the full copy, 1 and 2 the lower-detail ones. */
export const DETAILS = [0, 1, 2] as const;
export type Detail = (typeof DETAILS)[number];
/** A baked copy's path under public/, without .glb or .rig.json. */
export const bakedPath = (id: string, detail: Detail) => `baked/models/${id}${detail ? `.lod${detail}` : ""}`;

let loader: GLTFLoader | null = null;
/** Once, with the page's renderer: KTX2 needs it to pick the GPU's format. */
export function useBaked(renderer: THREE.WebGLRenderer) { loader ??= gltfLoader(renderer); }
/** The loader for baked copies, or null before `useBaked` (a test, a script, or a page with no renderer yet). */
export const bakedLoader = (): GLTFLoader | null => loader;

let plain: GLTFLoader | null = null;
/** A model by its path under public/ (`models/bearer.glb`): its baked copy once the page reads them, else the original,
 *  which also stands in if the baked one fails. */
export function gltfOf(path: string): Promise<GLTF> {
  const original = () => (plain ??= gltfLoader()).loadAsync(`/${path}`);
  return loader ? loader.loadAsync(`/baked/${path}`).catch(original) : original();
}

/** Which copy a beast this far away (m) draws, given the one it draws now: it steps down past 30 m and 70 m, and back up
 *  5 m nearer than that, so a beast pacing on a line doesn't swap copies every frame. */
export function detailAt(d: number, now: Detail): Detail {
  const down = [30, 70] as const, back = 5;
  const want: Detail = d > down[1] ? 2 : d > down[0] ? 1 : 0;
  if (want > now) return want;
  if (want < now && d < down[now - 1]! - back) return want;
  return now;
}

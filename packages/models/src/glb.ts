// A model out to a file another tool opens, in a page or under Bun. Which file for which tool:
// - GLB (glTF, metres): Blender, game engines, VR viewers, three.js. Keeps colours and materials.
// - STL (binary) and OBJ, in millimetres: CAD tools, which read a bare number as mm, so 1 m here is 1000 there. SolidCraft
//   opens both as mesh bodies to build on (extrude off a flat face, cut into it); so do FreeCAD and slicers. Shape only.
// three's GLTFExporter reads its binary chunk with the browser's FileReader, which Bun doesn't have, so a small one
// stands in while it runs. STLExporter and OBJExporter write every mesh whether it's visible or not: pass `bare(o)`.
import * as THREE from "three";
import { GLTFExporter } from "three/examples/jsm/exporters/GLTFExporter.js";
import { OBJExporter } from "three/examples/jsm/exporters/OBJExporter.js";
import { STLExporter } from "three/examples/jsm/exporters/STLExporter.js";

export type ModelFile = "glb" | "stl" | "obj";
const MIME: Record<ModelFile, string> = { glb: "model/gltf-binary", stl: "model/stl", obj: "model/obj" };

class BlobReader {
  result: ArrayBuffer | null = null;
  onloadend: (() => void) | null = null;
  readAsArrayBuffer(blob: Blob) {
    void blob.arrayBuffer().then((b) => { this.result = b; this.onloadend?.(); });
  }
}

export async function toGlb(o: THREE.Object3D): Promise<ArrayBuffer> {
  const g = globalThis as { FileReader?: unknown };
  const had = g.FileReader;
  g.FileReader ??= BlobReader;
  try {
    const out = await new GLTFExporter().parseAsync(o, { binary: true });
    if (!(out instanceof ArrayBuffer)) throw new Error("GLTFExporter gave JSON, not a GLB");
    return out;
  } finally {
    if (!had) delete g.FileReader;
  }
}

/** A copy of `o` (sharing its geometry) without what only marks things up on screen: lines, points, sprites, and
 *  anything with `userData.overlay`. */
export function bare(o: THREE.Object3D): THREE.Object3D {
  const copy = o.clone(true), drop: THREE.Object3D[] = [];
  copy.traverse((c) => {
    const p = c as THREE.Object3D & { isLine?: boolean; isPoints?: boolean; isSprite?: boolean };
    if (c !== copy && (c.userData.overlay === true || p.isLine || p.isPoints || p.isSprite)) drop.push(c);
  });
  for (const c of drop) c.removeFromParent();
  return copy;
}

/** `o` in millimetres, as its own root: a copy scaled by 1000 (the copy's own place and turn kept). */
function inMm(o: THREE.Object3D): THREE.Object3D {
  const g = new THREE.Group();
  g.scale.setScalar(1000);
  g.add(o.clone(true));
  g.updateMatrixWorld(true);
  return g;
}

/** `o` as a binary STL in millimetres. */
export function toStl(o: THREE.Object3D): ArrayBuffer {
  const view = new STLExporter().parse(inMm(o), { binary: true });
  const out = new ArrayBuffer(view.byteLength);
  new Uint8Array(out).set(new Uint8Array(view.buffer, view.byteOffset, view.byteLength));
  return out;
}

/** `o` as an OBJ in millimetres. */
export function toObj(o: THREE.Object3D): ArrayBuffer {
  const bytes = new TextEncoder().encode(new OBJExporter().parse(inMm(o)));
  const out = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(out).set(bytes);
  return out;
}

/** `o` as the bytes of a `kind` file. */
export async function modelFile(o: THREE.Object3D, kind: ModelFile): Promise<ArrayBuffer> {
  return kind === "glb" ? toGlb(o) : kind === "stl" ? toStl(o) : toObj(o);
}

/** Save `o` (a model, or the file's bytes already made) from a page as `<name>.<kind>`. Hands back the file's name
 *  and bytes. */
export async function saveModel(o: THREE.Object3D | ArrayBuffer, name: string, kind: ModelFile = "glb"): Promise<{ name: string; bytes: ArrayBuffer }> {
  const bytes = o instanceof ArrayBuffer ? o : await modelFile(o, kind), a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([bytes], { type: MIME[kind] }));
  a.download = name.endsWith(`.${kind}`) ? name : `${name}.${kind}`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  return { name: a.download, bytes };
}

/** The first four bytes of a GLB: "glTF" when it is one. */
export const glbMagic = (bytes: ArrayBuffer): string => new TextDecoder().decode(new Uint8Array(bytes, 0, 4));

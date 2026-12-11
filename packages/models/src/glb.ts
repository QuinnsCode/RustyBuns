// An object to GLB bytes, for scripts that write a model file under Bun, and saveGlb for a page's Download GLB. three's GLTFExporter reads its binary
// chunk with the browser's FileReader, which Bun doesn't have, so a small one stands in while it runs.
import type * as THREE from "three";
import { GLTFExporter } from "three/examples/jsm/exporters/GLTFExporter.js";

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

/** Save `o` (a model, or GLB bytes already made) from a page as `<name>.glb`: glTF, the file Blender, CAD tools with
 *  glTF import, game engines and VR viewers all open. Hands back the file's name and bytes. */
export async function saveGlb(o: THREE.Object3D | ArrayBuffer, name: string): Promise<{ name: string; bytes: ArrayBuffer }> {
  const bytes = o instanceof ArrayBuffer ? o : await toGlb(o), a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([bytes], { type: "model/gltf-binary" }));
  a.download = name.endsWith(".glb") ? name : `${name}.glb`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  return { name: a.download, bytes };
}

/** The first four bytes of a GLB: "glTF" when it is one. */
export const glbMagic = (bytes: ArrayBuffer): string => new TextDecoder().decode(new Uint8Array(bytes, 0, 4));

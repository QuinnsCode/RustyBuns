// A model out to a file another tool opens, and a file from another tool back in, in a page or under Bun. Which file:
// - GLB (glTF, metres, Y up): Blender, game engines, VR viewers, three.js. Keeps colours and materials.
// - STL (binary) and OBJ, in millimetres with Z up: CAD tools (SolidCraft, FreeCAD) and slicers, which read a bare
//   number as mm and stand things on the XY plane. So 1 m here is 1000 there, and our up (+y) is their +z. SolidCraft
//   opens both as mesh bodies to build on (extrude off a flat face, cut into it). Shape only.
// Reading one back undoes the same: mm to metres, Z up to Y up, so a round trip lands where it left.
// A GLB squeezed by `bun run bake` (EXT_meshopt_compression) reads back too; in a page, its KTX2 textures need
// `gltfLoader(renderer)`, with three's Basis transcoder served by `basisTranscoder()` (@rustybuns/models/basis-vite).
// three's GLTFExporter reads its binary chunk with the browser's FileReader, which Bun doesn't have, so a small one
// stands in while it runs. STLExporter and OBJExporter write every mesh whether it's visible or not: pass `bare(o)`.
import * as THREE from "three";
import { GLTFExporter } from "three/examples/jsm/exporters/GLTFExporter.js";
import { OBJExporter } from "three/examples/jsm/exporters/OBJExporter.js";
import { STLExporter } from "three/examples/jsm/exporters/STLExporter.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { KTX2Loader } from "three/examples/jsm/loaders/KTX2Loader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { OBJLoader } from "three/examples/jsm/loaders/OBJLoader.js";
import { STLLoader } from "three/examples/jsm/loaders/STLLoader.js";

export type ModelFile = "glb" | "stl" | "obj";
/** What a file can be read from: the three we write, and a glTF with its buffers inside. */
export type ModelIn = ModelFile | "gltf";
const MIME: Record<ModelFile, string> = { glb: "model/gltf-binary", stl: "model/stl", obj: "model/obj" };
/** The most a model file read in may weigh and draw: past these a page stalls. */
export const MODEL_LIMITS = { bytes: 25 * 1024 * 1024, tris: 500_000 } as const;

/** Where a page serves three's Basis transcoder (basis_transcoder.js and .wasm): basisTranscoder() puts them there. */
export const TRANSCODER = "/basis/";

/** A GLTFLoader for baked GLBs (`bun run bake`): meshopt geometry always; given the page's renderer, KTX2 textures too,
 *  transcoded to whatever its GPU takes. Make one a page and share it: each KTX2Loader starts its own workers. */
export function gltfLoader(renderer?: THREE.WebGLRenderer, transcoder = TRANSCODER): GLTFLoader {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  if (renderer) loader.setKTX2Loader(new KTX2Loader().setTranscoderPath(transcoder).detectSupport(renderer));
  return loader;
}

/** Bun has no GPU: a KTX2 texture comes back empty, so a baked GLB's shape still reads (scripts, tests). */
class NoGpuTextures extends KTX2Loader {
  override load(_url: string, onLoad?: (t: THREE.CompressedTexture) => void) {
    onLoad?.(new THREE.CompressedTexture([], 1, 1));
  }
}
/** A loader for baked GLBs where there is no renderer (under Bun): meshopt, with KTX2 textures left empty. */
export const shapeLoader = (): GLTFLoader => gltfLoader().setKTX2Loader(new NoGpuTextures());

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

/** `o` as CAD wants it, as its own root: a copy in millimetres, turned so our +y is +z. */
function forCad(o: THREE.Object3D): THREE.Object3D {
  const g = new THREE.Group();
  g.scale.setScalar(1000);
  g.rotation.x = Math.PI / 2;
  g.add(o.clone(true));
  g.updateMatrixWorld(true);
  return g;
}

const own = (b: Uint8Array): ArrayBuffer => { const out = new ArrayBuffer(b.byteLength); new Uint8Array(out).set(b); return out; };

/** `o` as a binary STL in millimetres, Z up. */
export function toStl(o: THREE.Object3D): ArrayBuffer {
  const view = new STLExporter().parse(forCad(o), { binary: true });
  return own(new Uint8Array(view.buffer, view.byteOffset, view.byteLength));
}

/** `o` as an OBJ in millimetres, Z up. */
export function toObj(o: THREE.Object3D): ArrayBuffer {
  return own(new TextEncoder().encode(new OBJExporter().parse(forCad(o))));
}

/** `o` as the bytes of a `kind` file. */
export async function modelFile(o: THREE.Object3D, kind: ModelFile): Promise<ArrayBuffer> {
  return kind === "glb" ? toGlb(o) : kind === "stl" ? toStl(o) : toObj(o);
}

/** Save `o` (a model, or the file's bytes already made) from a page as `<name>.<kind>`. Hands back the file's name
 *  and bytes. */
export async function saveModel(o: THREE.Object3D | ArrayBuffer, name: string, kind: ModelFile = "glb"): Promise<{ name: string; bytes: ArrayBuffer }> {
  const bytes = o instanceof ArrayBuffer ? o : await modelFile(o, kind);
  return { name: saveFile(bytes, name.endsWith(`.${kind}`) ? name : `${name}.${kind}`, MIME[kind]), bytes };
}

/** Hand the page's visitor a file to save (a model, or a SolidCraft script). Its name back. */
export function saveFile(bytes: ArrayBuffer | string, name: string, type: string): string {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([bytes], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  return name;
}

/** The first four bytes of a GLB: "glTF" when it is one. */
export const glbMagic = (bytes: ArrayBuffer): string => new TextDecoder().decode(new Uint8Array(bytes, 0, Math.min(4, bytes.byteLength)));

/** Which kind a file name says it is, or null for one we don't read. */
export function kindOf(name: string): ModelIn | null {
  const ext = name.toLowerCase().split(".").pop();
  return ext === "glb" || ext === "gltf" || ext === "stl" || ext === "obj" ? ext : null;
}

/** A model read in: standing on y = 0, centred over the origin, its size in metres and how many triangles it draws. */
export type ReadModel = { object: THREE.Group; size: { w: number; d: number; h: number }; tris: number };

const trisOf = (o: THREE.Object3D) => {
  let n = 0;
  o.traverse((c) => { const g = (c as THREE.Mesh).isMesh ? (c as THREE.Mesh).geometry : null; if (g) n += (g.index?.count ?? g.getAttribute("position")?.count ?? 0) / 3; });
  return Math.round(n);
};

/** Read a model file (`kind` from `kindOf`). Throws, in words a person reads, when it is too big, too detailed, empty,
 *  or not what its name says. A baked GLB with KTX2 textures needs `gltfLoader(renderer)` passed as `loader`. */
export async function readModelFile(bytes: ArrayBuffer, kind: ModelIn, loader: GLTFLoader = gltfLoader()): Promise<ReadModel> {
  if (bytes.byteLength > MODEL_LIMITS.bytes) throw new Error(`that file is ${(bytes.byteLength / 2 ** 20).toFixed(0)} MB; the most is ${MODEL_LIMITS.bytes / 2 ** 20} MB`);
  if (kind === "glb" && glbMagic(bytes) !== "glTF") throw new Error("that isn't a GLB file inside");
  let inner: THREE.Object3D;
  if (kind === "glb" || kind === "gltf") {
    inner = (await loader.parseAsync(kind === "glb" ? bytes : new TextDecoder().decode(bytes), "")).scene;
  } else {
    inner = kind === "stl"
      ? new THREE.Mesh(new STLLoader().parse(bytes), new THREE.MeshStandardMaterial({ color: 0xb8bcc4, roughness: 0.6 }))
      : new OBJLoader().parse(new TextDecoder().decode(bytes));
    // CAD's millimetres and Z up, back to metres and Y up
    const cad = new THREE.Group();
    cad.scale.setScalar(0.001);
    cad.rotation.x = -Math.PI / 2;
    cad.add(inner);
    inner = cad;
  }
  const tris = trisOf(inner);
  if (!tris) throw new Error("there is nothing to draw in that file");
  if (tris > MODEL_LIMITS.tris) throw new Error(`that model has ${tris.toLocaleString("en")} triangles; the most is ${MODEL_LIMITS.tris.toLocaleString("en")}`);
  inner.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(inner), mid = box.getCenter(new THREE.Vector3());
  inner.position.sub(new THREE.Vector3(mid.x, box.min.y, mid.z));
  const object = new THREE.Group();
  object.add(inner);
  const size = box.getSize(new THREE.Vector3());
  return { object, size: { w: size.x, d: size.z, h: size.y }, tris };
}

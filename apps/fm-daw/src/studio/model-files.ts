// Models brought in from files (#7907): a GLB, glTF, STL or OBJ made in Blender, SolidCraft or any 3D tool, set down in a
// build like a stack. @rustybuns/models/glb reads the file (sizes, limits, CAD's mm and Z up); this keeps the file in
// this browser's IndexedDB by its hash, so the build itself (room.ts `models`) holds only the hash, name, place and size,
// and draws a placed one: a box its size until the file is read, or for good where this browser hasn't got the file.
import * as THREE from "three";
import { hex } from "@rustybuns/util/bytes";
import { Bad, check, obj, oneOf, type Guard } from "@rustybuns/util/guard";
import type { ModelIn, ReadModel } from "@rustybuns/models/glb";
import type { ModelPiece } from "./room.ts";

const DB = "qollab-models", FILES = "files";
type Kept = { kind: ModelIn; bytes: ArrayBuffer };
const BYTES: Guard<ArrayBuffer> = (v) => { if (v instanceof ArrayBuffer) return v; throw new Bad("bytes"); };
/** What this page keeps under a key: the file's kind and bytes. */
const KEPT = obj({ kind: oneOf(["glb", "gltf", "stl", "obj"] as const), bytes: BYTES });
const req = <T,>(r: IDBRequest<T>) => new Promise<T>((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
let opened: Promise<IDBDatabase> | null = null;
function db(): Promise<IDBDatabase> {
  if (!globalThis.indexedDB) return Promise.reject(new Error("no IndexedDB"));
  if (!opened) {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => { r.result.createObjectStore(FILES); };
    opened = req(r).catch((e: unknown) => { opened = null; throw e; });
  }
  return opened;
}

/** Files read this visit, by key: kept in memory too, so a private window still draws what it brought in. */
const memory = new Map<string, Kept>();
const read = new Map<string, Promise<ReadModel | null>>();

async function kept(key: string): Promise<Kept | null> {
  const mine = memory.get(key);
  if (mine) return mine;
  try {
    const v: unknown = await req((await db()).transaction(FILES).objectStore(FILES).get(key));
    const k = check(KEPT, v);
    if (k) return k;
  } catch { /* no IndexedDB: only this visit's files */ }
  return null;
}

/** The model a key names, read once a visit (null where this browser hasn't got its file or it won't read). */
function model(key: string): Promise<ReadModel | null> {
  let p = read.get(key);
  if (!p) {
    p = kept(key).then(async (k) => (k ? (await import("@rustybuns/models/glb")).readModelFile(k.bytes, k.kind) : null)).catch(() => null);
    read.set(key, p);
  }
  return p;
}

/** Bring a file in: read it (or say why not, in words), keep it, and hand back the piece to place, without its place. */
export async function importModel(name: string, bytes: ArrayBuffer): Promise<{ piece: Omit<ModelPiece, "at" | "yaw"> } | { why: string }> {
  const { kindOf, readModelFile } = await import("@rustybuns/models/glb");
  const kind = kindOf(name);
  if (!kind) return { why: "bring in a .glb, .gltf, .stl or .obj file" };
  let got: ReadModel;
  try { got = await readModelFile(bytes, kind); } catch (e) { return { why: e instanceof Error ? e.message : "that file won't read" }; }
  const key = hex(await crypto.subtle.digest("SHA-256", bytes)).slice(0, 32);
  memory.set(key, { kind, bytes });
  read.set(key, Promise.resolve(got));
  try { await req((await db()).transaction(FILES, "readwrite").objectStore(FILES).put({ kind, bytes }, key)); } catch { /* kept for this visit only */ }
  const round = (v: number) => Math.max(0.01, Math.round(v * 1000) / 1000);
  const label = name.replace(/\.[^.]+$/, "").slice(0, 60) || "model";
  return { piece: { key, name: label, size: { w: round(got.size.w), d: round(got.size.d), h: round(got.size.h) } } };
}

/** A placed model: a group at its place and turn, holding a box its size until the file is read, then the model.
 *  `ready` is told when the model takes the box's place, so the view draws again. */
export function placedModel(m: Pick<ModelPiece, "key" | "size"> & Partial<Pick<ModelPiece, "at" | "yaw">>, ready: () => void = () => {}): THREE.Group {
  const g = new THREE.Group();
  g.position.set(m.at?.[0] ?? 0, 0, m.at?.[1] ?? 0);
  g.rotation.y = m.yaw ?? 0;
  const box = new THREE.Mesh(new THREE.BoxGeometry(m.size.w, m.size.h, m.size.d), new THREE.MeshStandardMaterial({ color: 0x8b9099, roughness: 0.8, transparent: true, opacity: 0.6 }));
  box.position.y = m.size.h / 2;
  g.add(box);
  void model(m.key).then((got) => {
    if (!got) return;
    box.geometry.dispose();
    g.remove(box);
    g.add(got.object.clone(true));
    g.traverse((c) => { if ((c as THREE.Mesh).isMesh) c.castShadow = c.receiveShadow = true; });
    ready();
  });
  return g;
}

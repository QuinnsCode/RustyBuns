// Gets a set's shaders through the GPU before its film plays (#8385). A program costs twice: when it is compiled, off the
// page, and at its first use, when the page waits for the graphics process. Both happen here, while you are still walking.
import * as THREE from "three";
import { field } from "@rustybuns/util/guard";

const nextFrame = () => new Promise((ok) => requestAnimationFrame(ok));
export const nextTask = () => new Promise((ok) => setTimeout(ok, 0));

/** Uses every program made since `had` for the first time, each once the GPU has it, a few a task. The first in a task waits
 *  for the frame the page has just sent, and those after it don't: one a task had each of them wait for a frame of its own.
 *  `over` says to stop: what they were made for is gone, or can't wait. */
export async function firstUses(renderer: THREE.WebGLRenderer, had: ReadonlySet<unknown>, over = () => false) {
  let clear = 0;
  for (const p of (renderer.info.programs ?? []).filter((x) => !had.has(x))) {
    const ready = field(p, "isReady"), uniforms = field(p, "getUniforms");
    for (let n = 0; n < 300 && !over() && typeof ready === "function" && !ready.call(p); n++) { await nextFrame(); clear = 0; }
    if (over()) return;
    if (typeof uniforms === "function") uniforms.call(p);
    clear ||= performance.now();
    if (performance.now() - clear > 4) { await nextTask(); clear = 0; }
  }
}

const SIDE = { [THREE.FrontSide]: THREE.BackSide, [THREE.BackSide]: THREE.FrontSide, [THREE.DoubleSide]: THREE.DoubleSide } as const;
/** Gives everything in `scene` that throws a shadow a depth material shared only with its own kind. three has one for all of
 *  them, and looks its program up again at each change of kind, by how many lamps are lit: so every cut that lit another
 *  number of lamps compiled the shadows afresh. `stand` is one of each kind, to compile. */
export function ownShadows(scene: THREE.Scene): { stand: THREE.Group; dispose: () => void } {
  const stand = new THREE.Group(), kinds = new Map<string, THREE.MeshDepthMaterial>();
  scene.traverse((o) => {
    if (!(o instanceof THREE.Mesh) || !o.castShadow || o.customDepthMaterial) return;
    const m: unknown = o.material, g: unknown = o.geometry;
    if (!(m instanceof THREE.Material) || !(g instanceof THREE.BufferGeometry)) return;
    // three puts the caster's own pictures on it when it draws, and having one is part of the program, holes or no holes
    const map = field(m, "map"), alphaMap = field(m, "alphaMap"), pictured = [map, alphaMap].map((x) => x instanceof THREE.Texture);
    const cut = m.alphaTest > 0 || m.alphaToCoverage, side = m.shadowSide ?? SIDE[m.side], bends = Object.entries(g.morphAttributes).map(([k, v]) => k + (v?.length ?? 0));
    const kind = [o instanceof THREE.InstancedMesh && `many ${!!o.instanceColor} ${!!o.morphTexture}`, o instanceof THREE.SkinnedMesh, side, bends, pictured, cut && m.uuid].join();
    let depth = kinds.get(kind);
    if (!depth) {
      kinds.set(kind, depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side, alphaTest: m.alphaToCoverage ? 0.5 : m.alphaTest }));
      if (map instanceof THREE.Texture) depth.map = map;
      if (alphaMap instanceof THREE.Texture) depth.alphaMap = alphaMap;
      const one = o.clone(false); one.material = depth; stand.add(one);
    }
    o.customDepthMaterial = depth;
  });
  return { stand, dispose: () => { for (const m of kinds.values()) m.dispose(); } };
}

/** Compiles `what`, as `by` sees it by the lamps lit in `lit`, for the target it will be drawn into (tone mapping and colour space are part of a program). */
export function compileInto(renderer: THREE.WebGLRenderer, into: THREE.WebGLRenderTarget | null, what: THREE.Object3D, by: THREE.Camera, lit: THREE.Scene) {
  const was = renderer.getRenderTarget();
  renderer.setRenderTarget(into);
  try { renderer.compile(what, by, lit); } finally { renderer.setRenderTarget(was); }
}

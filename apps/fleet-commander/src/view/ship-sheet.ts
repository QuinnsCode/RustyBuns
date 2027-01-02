// The texture sheet the plain hulls share (#8576): 4 x 4 cells, each a surface that repeats. scripts/ship-sheet.ts paints it
// or bakes a painting into it; scripts/hull-cells.ts gives a hull's faces their cells. A dressed hull is one mesh with one
// material named "sheet": `uv` is the place in the repeat, `uv1` the cell and which of the hull's flat paints it was
// (`paints` in the material's extras). Until the sheet is in, or where it can't load, a hull wears those paints.
import * as THREE from "three";
import { KTX2Loader } from "three/examples/jsm/loaders/KTX2Loader.js";
import { arr, num, obj, str } from "@rustybuns/util/guard";

export const GRID = 4;
/** The share of a cell at each side that is its own repeat, so a small mip doesn't pick up the cell next door. */
export const BORDER = 1 / 32;
/** The sheet's widths: the small one is for a phone. */
export const WIDTHS = { big: 2048, small: 1024 } as const;
export const MAPS = ["colour", "normal", "metal"] as const;
export const mapFile = (map: (typeof MAPS)[number], px: number) => `${map}.${px}.ktx2`;

const unit = num(0, 1);
/** A hull's flat paints, as Blender named them: linear colour, roughness, metal. */
export const Paints = obj({ paints: arr(obj({ name: str(40), rgb: arr(unit, 3, { min: 3 }), rough: unit, metal: unit }), 16, { min: 1 }) });
export type Paint = ReturnType<typeof Paints>["paints"][number];

/** A look-up inside a cell, repeating there; the mip is chosen from before the repeat, so no line shows where it wraps. */
const CELL = /* glsl */ `varying float vCell;
vec4 cellTex(sampler2D s, vec2 uv) {
  float c = floor(vCell + .5); vec2 at = vec2(mod(c, ${GRID}.), floor(c / ${GRID}.)), in1 = fract(uv) * ${(1 - 2 * BORDER).toFixed(5)} + ${BORDER.toFixed(5)};
  float k = ${((1 - 2 * BORDER) / GRID).toFixed(6)};
  return textureGrad(s, (at + in1) / ${GRID}., dFdx(uv) * k, dFdy(uv) * k);
}
`;
/** Every dressed hull wears this one. */
const sheet = new THREE.MeshStandardMaterial({ name: "sheet", vertexColors: true, roughness: 0.6, metalness: 0.25, side: THREE.DoubleSide });
sheet.onBeforeCompile = (sh) => {
  sh.vertexShader = `attribute vec2 uv1;\nvarying float vCell;\n${sh.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\nvCell = uv1.x;")}`;
  let f = CELL + sh.fragmentShader;
  for (const c of ["map_fragment", "normal_fragment_maps", "roughnessmap_fragment", "metalnessmap_fragment"] as const) f = f.replace(`#include <${c}>`, THREE.ShaderChunk[c].replaceAll("texture2D(", "cellTex("));
  sh.fragmentShader = f;
};

let asked: Promise<boolean> | undefined;
/** Puts the sheet on every dressed hull, once a page: a phone gets the small one. True once it is on. */
export const loadSheet = (renderer: THREE.WebGLRenderer, base: string = import.meta.env?.BASE_URL ?? "/"): Promise<boolean> => (asked ??= (async () => {
  const px = Math.min(innerWidth, innerHeight) < 600 || renderer.capabilities.maxTextureSize < 4096 ? WIDTHS.small : WIDTHS.big;
  const loader = new KTX2Loader().setTranscoderPath(`${base}basis/`).detectSupport(renderer);
  try {
    const [map, normalMap, metal] = await Promise.all(MAPS.map(async (m) => {
      const t = await loader.loadAsync(`${base}ships/sheet/${mapFile(m, px)}`);
      t.colorSpace = m === "colour" ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = 4;
      return t;
    }));
    sheet.setValues({ map, normalMap, roughnessMap: metal, metalnessMap: metal, roughness: 1, metalness: 1, vertexColors: false });
    sheet.normalScale.setScalar(0.6);
    sheet.needsUpdate = true;
    return true;
  } catch (e) {
    console.warn(`the ships' sheet: ${e instanceof Error ? e.message : String(e)}`);
    return false;
  } finally { loader.dispose(); }
})());

/** A dressed mesh as the game draws it: the shared material, and its flat paints as its vertex colours. */
export function dress(o: THREE.Mesh<THREE.BufferGeometry, THREE.Material>) {
  const { paints } = Paints(o.material.userData), of = o.geometry.getAttribute("uv1"), rgb = new Float32Array(of.count * 3);
  for (let i = 0; i < of.count; i++) rgb.set(paints[Math.round(of.getY(i))]!.rgb, i * 3);
  o.geometry.setAttribute("color", new THREE.BufferAttribute(rgb, 3));
  o.userData.paints = paints;
  o.material = sheet;
}
/** A level with every dressed mesh taken apart again into its flat paints, each a mesh of its own named material, as Blender
 *  made it: what the films shade by name (src/cinema/hull.ts). Geometry is shared; `level` is left as it is. */
export function undressed(level: THREE.Object3D): THREE.Object3D {
  const out = level.clone(true), worn: THREE.Mesh[] = [];
  out.traverse((o) => { if (o instanceof THREE.Mesh && o.material === sheet) worn.push(o); });
  for (const o of worn) {
    const { paints } = Paints(o.userData), g: THREE.BufferGeometry = o.geometry, ix = g.index!, of = g.getAttribute("uv1"), tris = paints.map((): number[] => []);
    for (let t = 0; t < ix.count; t += 3) tris[Math.round(of.getY(ix.getX(t)))]!.push(ix.getX(t), ix.getX(t + 1), ix.getX(t + 2));
    paints.forEach((p, i) => {
      if (!tris[i]!.length) return;
      const part = new THREE.BufferGeometry().setIndex(tris[i]!);
      for (const k of ["position", "normal"]) part.setAttribute(k, g.getAttribute(k));
      const m = new THREE.Mesh(part, new THREE.MeshStandardMaterial({ name: p.name, color: new THREE.Color(...(p.rgb as [number, number, number])), roughness: p.rough, metalness: p.metal, side: THREE.DoubleSide }));
      m.position.copy(o.position); m.quaternion.copy(o.quaternion); m.scale.copy(o.scale);
      o.parent!.add(m);
    });
    o.removeFromParent();
  }
  return out;
}

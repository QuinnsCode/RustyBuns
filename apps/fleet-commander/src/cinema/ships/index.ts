// The film ships: what a ship wears when a lens is on her. `filmShip(kind)` builds one, once; `specs.ts` has her numbers
// without waiting for that. A kind that has none wears the game's own hull.
//
//   model   what the lens sees, metres, middle at 0: two levels of it, the far one for when she is small in the frame
//   deck    the same ship in a few plain faces: for finding where a gun stands or a shot lands, and for ships far off
//   dress   puts new materials on a copy of `model`, one set for each piece she is in
import * as THREE from "three";
import type { ShipKind } from "../../names.ts";
import { SHEETS } from "../../view/sheets.ts";
import { hull, pod } from "./carriers.ts";
import { type Coat, Kit, type Lit, SOLID } from "./kit.ts";
import { type FilmSpec, HULL_OF, type Hull, filmSpec } from "./specs.ts";
import { type Skin, coats, scorches } from "./surface.ts";

export type FilmShip = FilmSpec & { model: THREE.Object3D; deck: THREE.Mesh; dress: (copy: THREE.Object3D, skin: Skin) => void };

/** Everything `draw` lays, one mesh for each kind of stuff, named after it. */
function meshes(draw: (k: Kit) => void, detail: 1 | 2): THREE.Group {
  const k = new Kit(41, detail), g = new THREE.Group(); draw(k);
  for (const [c, geo] of k.geometry()) { const m = new THREE.Mesh(geo); m.name = c; if (c === "lamp") m.frustumCulled = false; g.add(m); }
  return g;
}

/** From far off, and to a ray: plain faces in the ship's own colours. */
const PLAIN: { readonly [C in Coat]?: number } = { armour: 0x838b95, band: 0x1f2b44, dark: 0x3a3e44, metal: 0x7d7a76, radiator: 0x2a2220, burn: 0x574f48, works: 0x34373b };
function plain(size: Hull, spec: FilmSpec): THREE.Mesh {
  const k = new Kit(41, 0); hull(k, size); for (const b of spec.bays) if (b.full) k.at(b.x, 0, b.z, () => pod(k, size));
  const geo = k.geometry().get("solid")!, coat = geo.getAttribute("aSize"), tint = new Float32Array(coat.count * 3), c = new THREE.Color();
  for (let i = 0; i < coat.count; i++) c.setHex(PLAIN[SOLID[coat.getZ(i)] ?? "armour"] ?? 0x838b95).toArray(tint, i * 3);
  geo.setAttribute("color", new THREE.BufferAttribute(tint, 3)); for (const a of ["aSize", "aTone", "uv"]) geo.deleteAttribute(a);
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ name: "far", vertexColors: true, roughness: 0.55, metalness: 0.2 })); m.name = "deck"; m.castShadow = m.receiveShadow = true;
  return m;
}

function build(kind: ShipKind, size: Hull, spec: FilmSpec): FilmShip {
  const burns = scorches(spec);
  const level = (detail: 1 | 2) => {
    const g = new THREE.Group(), one = meshes((k) => pod(k, size), detail); g.add(meshes((k) => hull(k, size), detail));
    // Every pod is the one pod: copies share what it is drawn from.
    for (const b of spec.bays) if (b.full) { const p = one.clone(); p.position.set(b.x, 0, b.z); g.add(p); }
    return g;
  };
  // Told from her middle, so her near end can be half a ship closer: by here a bevel anywhere on her is less than a pixel.
  const model = new THREE.LOD(); model.addLevel(level(2), 0); model.addLevel(level(1), SHEETS[kind].gameLength * 1.15);
  return { ...spec, model, deck: plain(size, spec), dress(copy, skin) {
    const of = coats(skin, "navy", burns);
    copy.traverse((o) => { if (!(o instanceof THREE.Mesh)) return; const c = o.name as "solid" | Lit; o.material = of(c); o.castShadow = c === "solid"; o.receiveShadow = c === "solid" || c === "sign"; });
  } };
}

const built = new Map<ShipKind, Promise<FilmShip | null>>();
/** A kind's film ship, built the first time it is asked for, or null when she has none. Shared: copy `model` before changing it. */
export function filmShip(kind: ShipKind): Promise<FilmShip | null> {
  let p = built.get(kind);
  if (!p) { const size = HULL_OF[kind], spec = filmSpec(kind); built.set(kind, (p = Promise.resolve(size && spec ? build(kind, size, spec) : null))); }
  return p;
}

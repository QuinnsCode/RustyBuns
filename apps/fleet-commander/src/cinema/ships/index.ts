// The film ships: what a ship wears when a lens is on her. `filmShip(kind)` builds one, once; `specs.ts` has her numbers
// without waiting for that. A kind that has none wears the game's own hull.
//
//   model   what the lens sees, metres, middle at 0: two levels of it, the far one for when she is small in the frame
//   deck    the same ship in a few plain faces: for finding where a gun stands or a shot lands, and for ships far off
//   dress   puts new materials on a copy of `model`, one set for each piece she is in
import * as THREE from "three";
import type { Side } from "../../names.ts";
import { SHEETS } from "../../view/sheets.ts";
import { graft, runt } from "./graft.ts";
import { hive } from "./hive.ts";
import { lean } from "./lean.ts";
import { type Coat, Kit, type Lit, SOLID } from "./kit.ts";
import { canopied } from "./canopy.ts";
import { sniper } from "./sniper.ts";
import { type FilmKind, type FilmSpec, filmSpec, wedgeOf } from "./specs.ts";
import { type Skin, coats, scorches } from "./surface.ts";

export type FilmShip = FilmSpec & { model: THREE.Object3D; deck: THREE.Mesh; dress: (copy: THREE.Object3D, skin: Skin) => void; /** On a phone: lets go of all of it. The next to ask builds her again. */ free: () => void };

/** Everything `draw` lays, one mesh for each kind of stuff, named after it. */
function meshes(draw: (k: Kit) => void, detail: 1 | 2): THREE.Group {
  const k = new Kit(41, detail), g = new THREE.Group(); draw(k);
  for (const [c, geo] of k.geometry()) { const m = new THREE.Mesh(geo); m.name = c; if (c === "lamp") m.frustumCulled = false; g.add(m); }
  return g;
}

/** From far off, and to a ray: plain faces in the ship's own colours. */
const PLAIN: { readonly [C in Coat]?: number } = { armour: 0x838b95, band: 0x1f2b44, dark: 0x3a3e44, metal: 0x7d7a76, radiator: 0x2a2220, burn: 0x574f48, works: 0x34373b };
const PLAIN_RIM: typeof PLAIN = { armour: 0x574437, band: 0x8a7a60, dark: 0x2f2a27, metal: 0x7d746a, burn: 0x574f48, works: 0x3a332d, frame: 0x40342b, weld: 0x4d443c, primer: 0x5a1613, haze: 0x545c64, olive: 0x50523f };
/** What is drawn of her: the hull, and the one pod that every full bay holds a copy of. */
type Lines = { side: Side; hull: (k: Kit) => void; pod?: (k: Kit) => void };
function plain(draw: Lines, spec: FilmSpec): THREE.Mesh {
  const k = new Kit(41, 0), { pod } = draw, colours = draw.side === "navy" ? PLAIN : PLAIN_RIM; draw.hull(k); if (pod) for (const b of spec.bays) if (b.full) k.at(b.x, 0, b.z, () => pod(k));
  const geo = k.geometry().get("solid")!, coat = geo.getAttribute("aSize"), tint = new Float32Array(coat.count * 3), c = new THREE.Color();
  for (let i = 0; i < coat.count; i++) c.setHex(colours[SOLID[coat.getZ(i)] ?? "armour"] ?? colours.armour ?? 0x838b95).toArray(tint, i * 3);
  geo.setAttribute("color", new THREE.BufferAttribute(tint, 3)); for (const a of ["aSize", "aTone", "uv"]) geo.deleteAttribute(a);
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ name: "far", vertexColors: true, roughness: 0.55, metalness: 0.2 })); m.name = "deck"; m.castShadow = m.receiveShadow = true;
  return m;
}

function build(kind: FilmKind, draw: Lines, spec: FilmSpec, light: boolean): Omit<FilmShip, "free"> {
  const burns = scorches(spec);
  const level = (detail: 1 | 2) => {
    const g = new THREE.Group(), one = draw.pod && meshes(draw.pod, detail); g.add(meshes(draw.hull, detail));
    // Every pod is the one pod: copies share what it is drawn from.
    if (one) for (const b of spec.bays) if (b.full) { const p = one.clone(); p.position.set(b.x, 0, b.z); g.add(p); }
    return g;
  };
  // Told from her middle, so her near end can be half a ship closer: by here a bevel anywhere on her is less than a pixel.
  const model = new THREE.LOD(); if (light) model.addLevel(level(1), 0); else model.addLevel(level(2), 0).addLevel(level(1), SHEETS[kind === "sniper" ? "cruiser" : kind].gameLength * 1.15);
  return { ...spec, model, deck: plain(draw, spec), dress(copy, skin) {
    const of = coats(skin, draw.side, burns);
    copy.traverse((o) => { if (!(o instanceof THREE.Mesh)) return; const c = o.name as "solid" | Lit; o.material = of(c); o.castShadow = c === "solid"; o.receiveShadow = c === "solid" || c === "sign" || c === "mark"; });
  } };
}

function linesOf(kind: FilmKind): Lines | null {
  const theirs = kind === "sniper" ? sniper : kind === "carrier" ? hive : kind === "cruiser" ? graft : kind === "corvette" ? runt : null; if (theirs) return { side: "rim", hull: theirs };
  const wedge = wedgeOf(kind); return wedge ? { side: "navy", hull: (k) => canopied(k, wedge) } : null;
}

const built = new Map<string, Promise<FilmShip | null>>();
/** A kind's film ship, built the first time it is asked for, or null when she has none. Shared: copy `model` before changing it.
 *  `light`: her plainer level alone (lean.ts). */
export function filmShip(kind: FilmKind, light = lean()): Promise<FilmShip | null> {
  const key = `${kind} ${light}`, had = built.get(key); if (had) return had;
  const draw = linesOf(kind), spec = filmSpec(kind), ship = draw && spec && build(kind, draw, spec, light), p: Promise<FilmShip | null> = Promise.resolve(ship ? { ...ship, free() {
    if (!light) return;
    if (built.get(key) === p) built.delete(key);
    for (const o of [ship.model, ship.deck]) o.traverse((m) => { if (m instanceof THREE.Mesh) m.geometry.dispose(); });
  } } : null);
  built.set(key, p); return p;
}

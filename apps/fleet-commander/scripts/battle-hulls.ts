// The battle's copies of the approved film ships (src/cinema/ships): the same lines, plates and colours in a few thousand
// triangles, written to public/ships/battle/<kind>.glb, which the battle and ships.html wear before any other hull
// (src/view/hull-glb.ts). The films never load these. No Blender: it runs here, in seconds.
//
//   bun scripts/battle-hulls.ts               every ship in SHIPS (from apps/fleet-commander)
//   bun scripts/battle-hulls.ts destroyer     only the ones named
//
// Each file holds `near`, `middle` and `far`, in metres, nose along +x. A level is one mesh of plain faces that carry their
// own colour, shade included, and a few lit ones (`glow-…`). No normals are kept: a mesh without them is drawn flat. A shared texture sheet can take the colour's place later:
// it needs a uv on `hull` and nothing else here to change.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { Document, NodeIO } from "@gltf-transform/core";
import { EXTMeshoptCompression, KHRMeshQuantization } from "@gltf-transform/extensions";
import { meshopt, prune, weld } from "@gltf-transform/functions";
import { MeshoptEncoder, MeshoptSimplifier } from "meshoptimizer";
import * as THREE from "three";
import { help } from "../../../scripts/help.ts";
import { canopied } from "../src/cinema/ships/canopy.ts";
import { graft, runt } from "../src/cinema/ships/graft.ts";
import { hive } from "../src/cinema/ships/hive.ts";
import { filmShip } from "../src/cinema/ships/index.ts";
import { ENDS, HINGE } from "../src/cinema/ships/guns.ts";
import { Kit, SOLID } from "../src/cinema/ships/kit.ts";
import type { FilmSeat, FilmSpec, Works } from "../src/cinema/ships/specs.ts";
import type { ShipKind, Side } from "../src/names.ts";

/** Who is ready, and how many triangles her middle and far levels may keep. */
const SHIPS: { readonly [K in ShipKind]?: { side: Side; draw: (k: Kit) => void; middle: number; far: number } } = {
  dreadnought: { side: "navy", draw: (k) => canopied(k, "dreadnought"), middle: 5000, far: 520 },
  destroyer: { side: "navy", draw: (k) => canopied(k, "destroyer"), middle: 3200, far: 420 },
  carrier: { side: "rim", draw: hive, middle: 3200, far: 520 },
  cruiser: { side: "rim", draw: graft, middle: 2000, far: 420 },
  corvette: { side: "rim", draw: runt, middle: 1000, far: 300 },
};
export const NAVY: Record<string, number> = { armour: 0xbcc1c7, band: 0x24428c, dark: 0x474c54, metal: 0xa3a09b, radiator: 0x232528, burn: 0x6f675f, works: 0x5a5e64, gun: 0xa08c70, bore: 0x1c1b1a };
export const RIM: Record<string, number> = { armour: 0x845c42, band: 0xbca680, dark: 0x3c342e, metal: 0x9c9184, radiator: 0x1f1c1a, burn: 0x6a6057, works: 0x574c42, frame: 0x5f4636, weld: 0x6b5d52, primer: 0x94231b, haze: 0x788798, olive: 0x7c8767, gun: 0x937a60, bore: 0x1c1917 };
const GLOW = { navy: { engine: ["glow-engine", 0xb4e2ff], port: ["glow-window", 0xffecc4] }, rim: { engine: ["glow-fire", 0xff963c], port: ["glow-lamp", 0xffcf8a] } } as const;
/** What a stolen, overfed drive spills round its orange: the navy's own blue, short and wide. */
const SPILL = ["glow-spill", 0x3f86e6] as const;

export type Tris = { at: number[]; tint: number[] };
export const fresh = (): Tris => ({ at: [], tint: [] });
const col = new THREE.Color();

/** What a kit laid, as loose triangles in their coat's colour: each plate a little its own shade, darker where little sky reaches it. */
export function solid(out: Tris, geo: THREE.BufferGeometry, colours: Record<string, number>, m = new THREE.Matrix4(), coat?: string) {
  const p = geo.getAttribute("position"), size = geo.getAttribute("aSize"), tone = geo.getAttribute("aTone"), idx = geo.index!, v = new THREE.Vector3(), flip = m.determinant() < 0;
  for (let t = 0; t < idx.count; t += 3) for (const c of flip ? [0, 2, 1] : [0, 1, 2]) {
    const i = idx.getX(t + c); v.fromBufferAttribute(p, i).applyMatrix4(m); out.at.push(v.x, v.y, v.z);
    const sky = tone.getW(i), hot = tone.getZ(i), k = (0.78 + 0.4 * tone.getX(i)) * (0.42 + 0.58 * sky) * (1 - 0.45 * hot);
    col.setHex(colours[coat ?? SOLID[size.getZ(i)] ?? "armour"] ?? colours.armour!).multiplyScalar(k); out.tint.push(col.r, col.g, col.b);
  }
}

/** A gun in a few blocks: square, its hinge and the ends of its barrels where the film's gun has them. `fine` 0 is a house and a slab for a barrel. */
export function lowGun(k: Kit, works: Works, fine: boolean) {
  const h = HINGE[works], ends = ENDS[works];
  if (works === "bay") { k.block("armour", 0, 9, 0, 190, 18, 120); if (fine) for (let i = 0; i < 4; i++) k.block("radiator", i * 42 - 63, 19, 0, 30, 3, 92); return; }
  const far = Math.max(...ends.map((e) => e[0])), wide = Math.max(...ends.map((e) => Math.abs(e[2]))) + (works === "guard" ? 7 : 15), r = { phase: 48, rail: 54, heavy: 46, guard: 14, slag: 24, box: 42, horn: 90 }[works];
  if (fine) k.block("works", 0, h * 0.14, 0, r * 1.9, h * 0.32, r * 1.9);
  if (works === "horn") {
    k.block("armour", -60, h, 0, 330, h * 1.3, 190); for (const s of fine ? [1, -1] : []) k.block("works", 390, h - 48, s * 40, 720, 22, 22);
    k.block("dark", far / 2, h, 0, far - 20, 74, 74); if (fine) for (let i = 0; i < 6; i++) k.block("armour", 250 + i * 104, h, 0, 66, 104, 104);
    k.block("metal", far - 40, h, 0, 90, 118, 118); if (fine) k.block("radiator", far + 3, h, 0, 6, 62, 62); return;
  }
  const back = -r * 1.15, front = Math.min(far * 0.45, r * 1.05); k.block("armour", (back + front) / 2, h + 3, 0, front - back, h * 1.15, wide * 2 + 8);
  if (!fine) { k.block("dark", (front + far) / 2, h + (ends.length > 2 ? 0 : ends[0]![1]), 0, far - front, 14, wide * 1.3); return; }
  k.block("works", back + 5, h + h * 0.68, 0, r * 0.7, h * 0.24, wide * 1.2);
  for (const [x, y, z] of ends) { const b = works === "guard" ? 4 : works === "box" ? 20 : works === "phase" ? 13 : works === "rail" ? 24 : 15; k.block("dark", (front + x) / 2, h + y, z, x - front, b, b); if (works !== "guard") { k.block("metal", x - b * 0.9, h + y, z, b * 1.8, b * 1.45, b * 1.45); k.block("radiator", x + 0.6, h + y, z, 1.2, b * 0.75, b * 0.75); } }
}

/** Every gun on her deck, let down where it stands, as the films seat them. */
function guns(out: Tris, s: FilmSpec & { deck: THREE.Mesh }, colours: Record<string, number>, fine: boolean) {
  const ray = new THREE.Raycaster(), dressed = { ...colours, armour: colours.gun!, radiator: colours.bore! }; s.deck.updateMatrixWorld();
  const seat = (g: FilmSeat, z: number) => {
    const up = g.belly ? -1 : 1; let y = g.fixed;
    if (y === undefined) { ray.set(new THREE.Vector3(g.x, up * 4000, z), new THREE.Vector3(0, -up, 0)); y = ray.intersectObject(s.deck)[0]?.point.y; } if (y === undefined) throw new Error(`no deck under the ${g.works} at ${g.x}, ${z}`);
    const k = new Kit(9, 0); lowGun(k, g.works, fine); const n = g.size ?? s.guns.size;
    solid(out, k.geometry().get("solid")!, dressed, new THREE.Matrix4().compose(new THREE.Vector3(g.x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(g.belly ? Math.PI : 0, 0, 0)), new THREE.Vector3(n, n, n)));
  };
  for (const g of s.guns.seats) { if (!fine && (g.works === "guard" || g.works === "slag")) continue; for (const z of g.alone || !g.z ? [g.z] : [g.z, -g.z]) seat(g, z); }
}

/** The same ship in fewer triangles: her corners joined, then faces folded away, each one left taking the colour of what it lies on. */
export function fewer(t: Tris, target: number): Tris {
  const at = new Float32Array(t.at), n = at.length / 3, idx = new Uint32Array(n), remap = new Map<string, number>(), first: number[] = [], pos: number[] = [];
  for (let i = 0; i < n; i++) { const key = `${Math.round(at[i * 3]! * 4)},${Math.round(at[i * 3 + 1]! * 4)},${Math.round(at[i * 3 + 2]! * 4)}`; let j = remap.get(key); if (j === undefined) { j = first.length; remap.set(key, j); first.push(i); pos.push(at[i * 3]!, at[i * 3 + 1]!, at[i * 3 + 2]!); } idx[i] = j; }
  const p = new Float32Array(pos), whole = idx.filter((_, i) => { const a = i - (i % 3); return idx[a] !== idx[a + 1] && idx[a + 1] !== idx[a + 2] && idx[a] !== idx[a + 2]; });
  let kept: Uint32Array = whole; for (let error = 0.002; kept.length > target * 3.3 && error < 0.2; error *= 1.6) [kept] = MeshoptSimplifier.simplify(whole, p, 3, target * 3, error, ["Prune"]);
  // A face's colour: the nearest old one that looks the same way.
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), way = new THREE.Vector3(), face = (get: (i: number, v: THREE.Vector3) => void) => { get(0, a); get(1, b); get(2, c); way.copy(b).sub(a).cross(c.clone().sub(a)); const area = way.length(); way.divideScalar(area || 1); return { x: (a.x + b.x + c.x) / 3, y: (a.y + b.y + c.y) / 3, z: (a.z + b.z + c.z) / 3, nx: way.x, ny: way.y, nz: way.z, area }; };
  const old = Array.from({ length: n / 3 }, (_, f) => ({ f, ...face((i, v) => v.fromArray(at, (f * 3 + i) * 3)) })).filter((f) => f.area > 1), out = fresh();
  for (let f = 0; f < kept.length; f += 3) {
    const g = face((i, v) => v.fromArray(p, kept[f + i]! * 3)); if (g.area < 0.5) continue;
    let r = 0, gr = 0, bl = 0, w = 0; for (const o of old) { const look = o.nx * g.nx + o.ny * g.ny + o.nz * g.nz; if (look < 0.6) continue; const d = (o.x - g.x) ** 2 + (o.y - g.y) ** 2 + (o.z - g.z) ** 2, k = (o.area * look) / (d + g.area * 0.15 + 4) ** 2, i = o.f * 9; r += t.tint[i]! * k; gr += t.tint[i + 1]! * k; bl += t.tint[i + 2]! * k; w += k; }
    for (const i of [0, 1, 2]) { out.at.push(p[kept[f + i]! * 3]!, p[kept[f + i]! * 3 + 1]!, p[kept[f + i]! * 3 + 2]!); out.tint.push(...(w ? [r / w, gr / w, bl / w] : [0.1, 0.1, 0.1])); }
  }
  return out;
}

/** A drive's light: the glowing plate in her throat, and a short flame behind it. `spill`: only the blue round a stolen drive's flame. */
function fire(s: FilmSpec, seg: number, spill = false): number[] {
  const at: number[] = []; if (spill) { for (const { x, y, z, r, forced } of s.nozzles) if (forced) for (let i = 0; i < seg; i++) { const p = (j: number, k: number, back: number) => [x - back, y + Math.cos((j / seg) * Math.PI * 2) * r * k, z + Math.sin((j / seg) * Math.PI * 2) * r * k], a = p(i, 0.99, 0), b = p(i + 1, 0.99, 0), c = p(i + 1, 0.8, r * 0.34), d = p(i, 0.8, r * 0.34); at.push(...b, ...a, ...d, ...b, ...d, ...c); } return at; }
  for (const { x, y, z, r } of s.nozzles) for (let i = 0; i < seg; i++) { const p = (j: number, k: number, back: number) => [x + 2 - back, y + Math.cos((j / seg) * Math.PI * 2) * r * k, z + Math.sin((j / seg) * Math.PI * 2) * r * k]; at.push(x + 2, y, z, ...p(i, 0.92, 0), ...p(i + 1, 0.92, 0)); at.push(...p(i + 1, 0.8, 0), ...p(i, 0.8, 0), x - r * 1.5, y, z); }
  return at;
}
const loose = (g: THREE.BufferGeometry) => { const p = g.toNonIndexed().getAttribute("position"), at: number[] = []; for (let i = 0; i < p.count; i++) at.push(p.getX(i), p.getY(i), p.getZ(i)); return at; };

async function make(kind: ShipKind) {
  const want = SHIPS[kind], s = await filmShip(kind); if (!want || !s) throw new Error(`no approved ship for ${kind}: ${Object.keys(SHIPS).join(", ")}`);
  const { side } = want, colours = side === "navy" ? NAVY : RIM, near = fresh(), bare = fresh(), glow = GLOW[side], ports: number[] = [];
  // Her plain faces keep no coat once they are the film's `deck`, so they are laid here again from the lines.
  const k = new Kit(41, 0); want.draw(k); const geo = k.geometry().get("solid")!; for (const t of [near, bare]) solid(t, geo, colours);
  s.model.updateMatrixWorld(true); const l1 = s.model.children[1]!; l1.traverse((o) => { if (o instanceof THREE.Mesh && o.name === "port") ports.push(...loose(o.geometry.clone().applyMatrix4(o.matrixWorld))); });
  guns(near, s, colours, true); guns(bare, s, colours, false);
  const middle = fewer(bare, want.middle), far = fewer(bare, want.far), doc = new Document(), buffer = doc.createBuffer(), scene = doc.createScene(kind);
  const metal = doc.createMaterial("hull").setRoughnessFactor(0.62).setMetallicFactor(0.15), lit = ([name, hex]: readonly [string, number]) => doc.createMaterial(name).setBaseColorFactor([0, 0, 0, 1]).setEmissiveFactor(col.setHex(hex).toArray() as [number, number, number]);
  const engine = lit(glow.engine), port = lit(glow.port), spill = lit(SPILL), vec = (a: number[], name: string) => doc.createAccessor(name).setType("VEC3").setArray(new Float32Array(a)).setBuffer(buffer);
  const level = (name: string, t: Tris, seg: number, windows: boolean) => {
    const mesh = doc.createMesh(name), add = (at: number[], m: typeof metal, tint?: number[]) => { if (!at.length) return; const p = doc.createPrimitive().setMaterial(m).setAttribute("POSITION", vec(at, "p")); if (tint) p.setAttribute("COLOR_0", doc.createAccessor("c").setType("VEC4").setNormalized(true).setArray(Uint8Array.from({ length: (tint.length / 3) * 4 }, (_, i) => (i % 4 === 3 ? 255 : Math.min(255, Math.round(tint[Math.floor(i / 4) * 3 + (i % 4)]! * 255))))).setBuffer(buffer)); mesh.addPrimitive(p); };
    add(t.at, metal, t.tint); add(fire(s, seg), engine); if (seg > 4) add(fire(s, seg, true), spill); if (windows) add(ports, port); scene.addChild(doc.createNode(name).setMesh(mesh));
    return t.at.length / 9;
  };
  const n = [level("near", near, 12, true), level("middle", middle, 8, true), level("far", far, 4, false)];
  await doc.transform(weld(), prune(), meshopt({ encoder: MeshoptEncoder, level: "medium" }));
  const bytes = await new NodeIO().registerExtensions([EXTMeshoptCompression, KHRMeshQuantization]).registerDependencies({ "meshopt.encoder": MeshoptEncoder }).writeBinary(doc), dir = join(import.meta.dir, "../public/ships/battle"); mkdirSync(dir, { recursive: true }); writeFileSync(join(dir, `${kind}.glb`), bytes);
  console.log(`${kind}: near ${n[0]}, middle ${n[1]}, far ${n[2]} triangles, ${Math.round(bytes.length / 1024)} KB`);
}

await Promise.all([MeshoptEncoder.ready, MeshoptSimplifier.ready]); MeshoptSimplifier.useExperimentalFeatures = true;
if (import.meta.main) {
  help(import.meta.path);
  const asked = process.argv.slice(2); for (const k of Object.keys(SHIPS) as ShipKind[]) if (!asked.length || asked.includes(k)) await make(k);
}

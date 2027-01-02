// Light game models of the six small craft the owner picked (Slice, Gate, Strongback and Dragster on 2026-12-30, Long back legs
// and Drum and shield on 2027-01-01), cut from their study drawings (study/craft-navy.ts, craft-rim.ts, craft-asked.ts) into public/ships/craft/<role>-<side>.glb. Nothing in the game loads them yet.
//
//   bun scripts/craft-models.ts               every craft (from apps/fleet-commander)
//   bun scripts/craft-models.ts Slice         only the ones named
//
// A file holds `near`, `middle` and `far`, in metres, nose along +x: each is one mesh in one material with its paint in the
// corners, because a wing is drawn as one instanced mesh a level. A craft whose wings fold also has `folded` (the near level,
// wings up) and `body`, `port` and `starboard`, each wing about its own hinge line, for a wing that is seen to move.
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { Document, NodeIO } from "@gltf-transform/core";
import { EXTMeshoptCompression, KHRMeshQuantization } from "@gltf-transform/extensions";
import { meshopt, prune, weld } from "@gltf-transform/functions";
import { MeshoptEncoder, MeshoptSimplifier } from "meshoptimizer";
import * as THREE from "three";
import { help } from "../../../scripts/help.ts";
import { bar } from "../src/cinema/ships/graft.ts";
import { Kit, type P } from "../src/cinema/ships/kit.ts";
import type { Idea } from "../study/craft-parts.ts";
import { RIM_ASKED } from "../study/craft-asked.ts";
import { NAVY_IDEAS } from "../study/craft-navy.ts";
import { RIM_IDEAS } from "../study/craft-rim.ts";
import { NAVY, RIM, type Tris, fewer, fresh, lowGun, solid } from "./battle-hulls.ts";

/** A wing's hinge on the starboard side, back to front, and how far it swings (radians, up is plus). What is outboard of the line is the wing. */
type Draw = (k: Kit, fine: boolean) => void;
type Fold = { a: P; b: P; swing: number; below?: number; ahead?: number };
/** The bomber's drum, eight chambers about the x axis: a point on it, `a` chambers round from the one at the bottom. */
const spot = (x: number, a: number, d: number): P => { const t = (a / 8) * Math.PI * 2 - Math.PI / 2; return [x, Math.sin(t) * d, Math.cos(t) * d]; };
const rim = (k: Kit) => { for (let i = 0; i < 8; i++) { k.quad("frame", [spot(-8, i - 0.5, 62), spot(-8, i + 0.5, 62), spot(24, i + 0.5, 62), spot(24, i - 0.5, 62)]); k.quad("frame", [spot(-8, i - 0.5, 16), spot(-8, i + 0.5, 16), spot(-8, i + 0.5, 62), spot(-8, i - 0.5, 62)]); } };
/** Her shield: a coloured plate over every chamber but the open one, and with `cups` the cup on each. */
const shield = (k: Kit, cups: boolean) => (["haze", "olive", "haze", "armour", "band", "olive", "haze", "primer"] as const).forEach((coat, i) => { if (!i) return;
  k.quad(cups ? "frame" : coat, [spot(27, i - 0.5, 18), spot(27, i + 0.5, 18), spot(27, i + 0.5, 64), spot(27, i - 0.5, 64)]); if (!cups) return;
  const [, y, z] = spot(0, i, 45), at = (n: number, r: number, x: number): P => [x, y + Math.sin((n * Math.PI) / 3) * r, z + Math.cos((n * Math.PI) / 3) * r];
  for (let n = 0; n < 6; n++) k.quad(coat, [at(n, 18, 27.5), at(n + 1, 18, 27.5), at(n + 1, 10, 37), at(n, 10, 37)]); for (const n of [0, 3]) k.quad(coat, [at(n, 10, 37), at(n + 1, 10, 37), at(n + 2, 10, 37), at(n + 3, 10, 37)]); });
/** What throws a rock: four rails and a few square hoops. */
const cage = (k: Kit, hoops: number) => { for (const a of [13, -13]) for (const b of [13, -13]) k.block("metal", 68, a - 45, b, 84, 3.4, 3.4); for (let i = 0; i < hoops; i++) { const x = 28 + (80 * i) / (hoops - 1); for (const s of [17, -17]) { k.block("dark", x, s - 45, 0, 5, 4, 38); k.block("dark", x, -45, s, 5, 38, 4); } } };
const IDEAS: readonly Idea[] = [...NAVY_IDEAS, ...RIM_IDEAS, ...RIM_ASKED];
/** Which craft, how many triangles its middle and far levels may keep, and the guns the plainest drawing leaves out: [from x, to x, y, z, thick]. */
const CRAFT: readonly { id: string; middle: number; far: number; barrels: readonly (readonly [number, number, number, number, number])[]; fold?: Fold; /** Her far shape in a few blocks, and the middle one too when `both`: thin frames don't live through having their faces folded away. */ rough?: { both?: true; draw: Draw }; /** Near, when it can't all be cut from her own drawing: what it is cut from, how many of those triangles it keeps, what to leave out, and what is drawn in its place. */ near?: { from: string; most: number; drop: (x: number, y: number) => boolean; draw: Draw } }[] = [
  { id: "navy-fighter-1", middle: 170, far: 44, barrels: [[24, 92, 0, 13.5, 3.4]], fold: { a: [-68, 0.4, 39], b: [-4, 0.4, 30], swing: 1.75 } },
  { id: "navy-escort-1", middle: 240, far: 60, barrels: [[50, 100, -1, 34, 4], [50, 100, -1, 42, 4]], rough: { draw: (k) => {
    for (const s of [1, -1]) { k.block("armour", -2, 0, s * 38, 116, 22, 18); k.block("dark", 76, -1, s * 38, 48, 4, 12); k.quad("band", [[-60, 9, s * 38], [-26, 11, s * 38], [-48, 30, s * 41], [-64, 30, s * 41]]); }
    k.block("armour", -10, 2, 0, 96, 23, 28); k.block("dark", -18, 0, 0, 48, 10, 58); k.block("metal", -28, 22, 0, 26, 16, 18); } } },
  { id: "navy-bomber-1", middle: 280, far: 60, barrels: [] },
  { id: "rim-fighter-1", middle: 240, far: 56, barrels: [[34, 122, -4.5, 10.5, 4]], fold: { a: [-54, -9, 18], b: [-10, -9, 18], swing: -1.2, below: -4, ahead: 0 }, rough: { both: true, draw: (k, fine) => {
    // Engine, the blower on it, the seat, the long frame with a gun down each side, and blades off two wrecks.
    k.block("haze", -34, 0, 0, 46, 34, 33); k.block("frame", 45, -5, 0, 112, 12, fine ? 13 : 24); k.block("olive", 9, 7, 0, 36, 17, 18);
    k.quad("haze", [[-50, -9, 18], [-12, -9, 18], [-34, -19, 56], [-56, -19, 56]]); k.quad("olive", [[-52, -9, -18], [-16, -9, -18], [-26, -18, -50], [-50, -18, -50]]);
    if (!fine) return;
    k.block("primer", -34, 3, 0, 34, 14, 36); k.block("armour", -26, 24, 0, 22, 14, 18); k.block("dark", 9, 13, 0, 24, 8, 15); k.block("primer", 102, -5, 0, 7, 15, 15); for (const s of [1, -1]) { k.block("armour", 47, -4.5, s * 10.5, 26, 7, 7); k.quad(s > 0 ? "primer" : "band", [[78, -7, s * 7], [98, -7, s * 7], [90, -8, s * 27], [78, -8, s * 27]]); } } } },
  { id: "rim-escort-5", middle: 280, far: 110, barrels: [], rough: { both: true, draw: (k, fine) => {
    // The engine and the box, then four legs, the back pair long and high, with a turret on the end of each.
    k.block("haze", -76, 0, 0, 44, 36, 37); k.block("olive", 8, 0, 0, 100, 34, 42); if (fine) { k.block("primer", 60, -7, 0, 5, 15, 30); k.block("dark", 30, 20, 0, 34, 9, 26); k.block("armour", -56, 24, 0, 24, 13, 20); }
    for (const s of [1, -1]) for (const [hip, knee, foot, coat] of [[[28, -4, 23], [40, 2, 44], [50, -12, 66], s > 0 ? "olive" : "haze"], [[-28, 6, 23], [-50, 44, 58], [-56, 38, 106], s > 0 ? "band" : "armour"]] as const) {
      const at = (p: readonly [number, number, number]): P => [p[0], p[1], p[2] * s]; if (!fine) { bar(k, at(hip), at(foot), 15, 12, coat, [0, 1, 0], 0); continue; }
      bar(k, at(hip), at(knee), 13, 10, "frame", [0, 1, 0], 0); bar(k, at(knee), at(foot), 11, 9, "frame", [0, 1, 0], 0);
      k.block(coat, foot[0] - 2, foot[1] + 8, foot[2] * s, 26, 17, 22); k.block("dark", foot[0] + 34, foot[1] + 10, foot[2] * s, 48, 5, 5);
    } } } },
  // Folding her faces away eats the coloured cups and the thin thrower, so those two are drawn plainly and the rest is cut from
  // the same bomber without her shield.
  { id: "rim-bomber-5", middle: 300, far: 110, barrels: [], near: { from: "rim-bomber-4", most: 720, drop: (x, y) => x > 30 && y < -28, draw: (k) => { shield(k, true); cage(k, 5); } }, rough: { both: true, draw: (k, fine) => {
    // The engine, the spine through the drum, the seat and the thrower below it.
    k.block("haze", -80, 0, 0, 50, 36, 37); k.block("armour", -18, 0, 0, 90, 29, 29); k.block("olive", 62, 0, 0, 62, 28, 27); rim(k); shield(k, fine);
    if (fine) { cage(k, 3); k.block("primer", 54, 18, 0, 34, 9, 24); k.block("armour", -62, 24, 0, 24, 12, 20); for (const s of [1, -1]) k.quad(s > 0 ? "band" : "haze", [[-70, -4, s * 20], [-46, -4, s * 20], [-58, -8, s * 50], [-76, -8, s * 50]]); } else k.block("frame", 68, -45, 0, 84, 26, 26);
  } } },
];
/** The most a near level keeps. */
const MOST = 1100;
const LIT = { navy: 0xbfe8ff, rim: 0xffb060 } as const, SPILL = 0x3f86e6, GLASS = 0x16222b;

const put = (t: Tris, g: THREE.BufferGeometry, hex: number) => { const p = (g.index ? g.toNonIndexed() : g).getAttribute("position"), c = new THREE.Color(hex); for (let n = 0; n < p.count; n++) { t.at.push(p.getX(n), p.getY(n), p.getZ(n)); t.tint.push(c.r, c.g, c.b); } };
const paints = (i: Idea) => (i.side === "navy" ? NAVY : RIM);
const joined = (...all: Tris[]): Tris => ({ at: all.flatMap((t) => t.at), tint: all.flatMap((t) => t.tint) });
/** The craft at its plainest, turret and glass on. Tenths of a metre. */
function plain(i: Idea): Tris {
  const t = fresh(), colours = paints(i), k = new Kit(41, 0); i.draw(k); const laid = k.geometry(), glass = laid.get("bay"); solid(t, laid.get("solid")!, colours); if (glass) put(t, glass, GLASS);
  for (const g of i.guns ?? []) { const gun = new Kit(9, 0); lowGun(gun, g.works, true); solid(t, gun.geometry().get("solid")!, { ...colours, armour: colours.gun!, radiator: colours.bore! }, new THREE.Matrix4().compose(new THREE.Vector3(...g.at), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, g.yaw ?? 0, 0)), new THREE.Vector3(g.size, g.size, g.size))); }
  return t;
}
/** Blocks and nothing else. */
function blocks(i: Idea, draw: (k: Kit) => void): Tris { const t = fresh(), k = new Kit(9, 0); draw(k); const g = k.geometry().get("solid"); if (g) solid(t, g, paints(i)); return t; }
const barrels = (i: Idea, all: (typeof CRAFT)[number]["barrels"]) => blocks(i, (k) => { for (const [x0, x1, y, z, w] of all) for (const s of [1, -1]) k.block("dark", (x0 + x1) / 2, y, z * s, x1 - x0, w, w); });
/** Every drive: a bell of `seg` sides (none for `far`) and the light in it. */
function drives(i: Idea, seg: number, far = false): Tris {
  const t = fresh();
  for (const [x, y, z, r] of i.fires) {
    const bell = r * 1.5; if (!far) put(t, new THREE.CylinderGeometry(r * 0.72, r, bell, seg, 1, true).rotateZ(Math.PI / 2).translate(x + bell / 2, y, z), paints(i).burn!);
    if (i.side === "rim") put(t, new THREE.RingGeometry(r * 0.62, r * 0.9, seg).rotateY(-Math.PI / 2).translate(x + 0.4, y, z), SPILL); put(t, new THREE.CircleGeometry(r * (i.side === "rim" ? 0.62 : 0.86), seg).rotateY(-Math.PI / 2).translate(x + 0.5, y, z), LIT[i.side]);
  }
  return t;
}

/** The body, and each wing about its hinge. A triangle is a wing's when all of it is outboard of the hinge line. */
function part(t: Tris, f: Fold) {
  const body = fresh(), wings = { starboard: fresh(), port: fresh() }, slope = (f.b[2] - f.a[2]) / (f.b[0] - f.a[0]);
  for (let n = 0; n < t.at.length; n += 9) {
    const c = [0, 3, 6].map((j) => [t.at[n + j]!, t.at[n + j + 1]!, t.at[n + j + 2]!] as const), s = c[0]![2] > 0 ? 1 : -1;
    const out = c.every(([x, y, z]) => z * s > f.a[2] + (x - f.a[0]) * slope - 0.6 && y < (f.below ?? 8) && x < (f.ahead ?? 1e3)), to = out ? wings[s > 0 ? "starboard" : "port"] : body;
    for (let j = 0; j < 9; j++) { to.at.push(out ? t.at[n + j]! - (j % 3 === 2 ? f.a[2] * s : f.a[j % 3]!) : t.at[n + j]!); to.tint.push(t.tint[n + j]!); }
  }
  return { body, ...wings };
}
/** A wing's turn about its hinge, and where the hinge starts. */
function swung(f: Fold, s: 1 | -1): THREE.Matrix4 {
  const axis = new THREE.Vector3(f.b[0] - f.a[0], f.b[1] - f.a[1], (f.b[2] - f.a[2]) * s).normalize();
  return new THREE.Matrix4().makeRotationAxis(axis, -f.swing * s).setPosition(f.a[0], f.a[1], f.a[2] * s);
}
function add(out: Tris, t: Tris, m: THREE.Matrix4) { const v = new THREE.Vector3(); for (let n = 0; n < t.at.length; n += 3) { v.fromArray(t.at, n).applyMatrix4(m); out.at.push(v.x, v.y, v.z); out.tint.push(t.tint[n]!, t.tint[n + 1]!, t.tint[n + 2]!); } }

/** Leaves out every triangle that lies wholly where `drop` says. */
function without(t: Tris, drop: (x: number, y: number) => boolean): Tris { const out = fresh(); for (let n = 0; n < t.at.length; n += 9) if (![0, 3, 6].every((j) => drop(t.at[n + j]!, t.at[n + j + 1]!))) { out.at.push(...t.at.slice(n, n + 9)); out.tint.push(...t.tint.slice(n, n + 9)); } return out; }

/** About so many triangles: folding faces away can fall right through a small number, so ask for a few more until it doesn't. */
function about(t: Tris, target: number): Tris { let got = fewer(t, target); for (let ask = target; got.at.length / 9 < target * 0.65 && ask < target * 4; ask *= 1.25) got = fewer(t, Math.round(ask * 1.25)); return got; }

async function make(want: (typeof CRAFT)[number]) {
  const i = IDEAS.find((x) => x.id === want.id)!, base = plain(i), guns = barrels(i, want.barrels), own = want.near, near = own ? joined(about(without(plain(IDEAS.find((x) => x.id === own.from)!), own.drop), own.most), blocks(i, (k) => own.draw(k, true)), drives(i, 10)) : joined(base.at.length / 9 > MOST ? about(base, MOST) : base, guns, drives(i, 10)), r = want.rough,
    middle = r?.both ? joined(blocks(i, (k) => r.draw(k, true)), guns, drives(i, 6)) : joined(about(base, want.middle), guns, drives(i, 6)), far = r ? joined(blocks(i, (k) => r.draw(k, false)), drives(i, 4, true)) : joined(about(base, want.far), drives(i, 4, true)), levels: Record<string, Tris> = { near, middle, far };
  const doc = new Document(), buffer = doc.createBuffer(), scene = doc.createScene(i.name), paint = doc.createMaterial("craft").setRoughnessFactor(0.6).setMetallicFactor(0.3).setDoubleSided(true), nodes = new Map<string, ReturnType<typeof doc.createNode>>();
  if (want.fold) { const p = part(near, want.fold), folded = fresh(); add(folded, p.body, new THREE.Matrix4()); add(folded, p.starboard, swung(want.fold, 1)); add(folded, p.port, swung(want.fold, -1)); Object.assign(levels, { folded, ...p }); }
  for (const [name, t] of Object.entries(levels)) {
    const vec = (a: number[], k: number) => doc.createAccessor().setType("VEC3").setArray(new Float32Array(a.map((x) => x * k))).setBuffer(buffer);
    const node = doc.createNode(name).setMesh(doc.createMesh(name).addPrimitive(doc.createPrimitive().setMaterial(paint).setAttribute("POSITION", vec(t.at, 0.1)).setAttribute("COLOR_0", vec(t.tint, 1)))); scene.addChild(node); nodes.set(name, node);
  }
  if (want.fold) for (const [name, s] of [["starboard", 1], ["port", -1]] as const) { const { a, b, swing } = want.fold; nodes.get(name)!.setExtras({ hinge: [[a[0] / 10, a[1] / 10, (a[2] * s) / 10], [b[0] / 10, b[1] / 10, (b[2] * s) / 10]], swing: -swing * s }); }
  await doc.transform(weld(), prune({ keepExtras: true }), meshopt({ encoder: MeshoptEncoder, level: "medium" }));
  const bytes = await new NodeIO().registerExtensions([EXTMeshoptCompression, KHRMeshQuantization]).registerDependencies({ "meshopt.encoder": MeshoptEncoder }).writeBinary(doc), dir = join(import.meta.dir, "../public/ships/craft");
  mkdirSync(dir, { recursive: true }); await Bun.write(join(dir, `${i.role}-${i.side}.glb`), bytes);
  const size = (t: Tris) => { const b = new THREE.Box3().setFromArray(t.at).getSize(new THREE.Vector3()); return [b.x, b.y, b.z].map((n) => (n / 10).toFixed(1)).join(" x "); };
  console.log(`${i.name}: near ${near.at.length / 9}, middle ${levels.middle!.at.length / 9}, far ${levels.far!.at.length / 9} triangles, ${Math.round(bytes.length / 1024)} KB, ${size(near)} m${want.fold ? `, folded ${size(levels.folded!)} m (each wing ${levels.port!.at.length / 9} triangles)` : ", nothing to fold"}`);
}

if (import.meta.main) {
  help(import.meta.path);
  await Promise.all([MeshoptEncoder.ready, MeshoptSimplifier.ready]); MeshoptSimplifier.useExperimentalFeatures = true;
  const asked = process.argv.slice(2); for (const c of CRAFT) if (!asked.length || asked.some((a) => IDEAS.find((i) => i.id === c.id)?.name === a)) await make(c);
}

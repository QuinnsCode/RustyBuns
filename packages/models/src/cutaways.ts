// Learn's parts-and-boards models (#7381): a diode, a transistor, a vacuum tube and a circuit board's layer stack, each
// one whole, cut away or pulled apart. Each is a seeded, pure function that returns a three.js Group with every part
// named, so a lesson can light, hide or label it, plus the numbers a lesson animates (the tube's radii for electrons
// running cathode to grid to plate, the board's layers in stack order). Plain colours, no textures; the house colours
// (LEARN_COLORS, atoms.ts) are the defaults and every one can be passed in.
//
//   const d = diode({ kind: "led", view: "cutaway", seed: 1 });        // 1 unit = 1 mm
//   const t = transistor({ die: "mosfet", view: "exploded", seed: 2 });  // 1 unit = 1 mm; the die is drawn 4x size
//   const v = tube({ kind: "pentode", view: "cutaway", seed: 3 });       // 1 unit = 1 mm
//   const b = boardStack({ layers: 4, explode: 0.6, seed: 4 });          // 1 unit = 1 mm; thin layers drawn thicker
//
// A cut is not a boolean: shells are lathed or extruded over part of a turn (three quarters, so the inside shows), and
// the board's via and through-hole pad sit on the piece's front edge, so the edge cuts them in half. Proportions are
// the real ones in millimetres except where a doc line says the part is drawn bigger to be seen (a die, a layer).
import * as THREE from "three";
import { mulberry32 } from "@rustybuns/util";
import { LEARN_COLORS, type LearnColors, at, instanced, solid, vec } from "./atoms.ts";

/** Whole: as you hold it. Cut-away: a quarter of the shell taken off so the inside shows. Exploded: pulled apart. */
export type CutawayView = "whole" | "cutaway" | "exploded";
/** The house colours, plus the materials these parts are made of. */
export interface CutawayColors extends LearnColors {
  copper: number;
  /** Glass and clear epoxy (drawn see-through). */
  glass: number;
  /** A moulded body: epoxy, phenolic. */
  body: number;
  /** FR-4, the board's woven glass core. */
  fr4: number;
  /** Solder mask. */
  mask: number;
}
export const CUTAWAY_COLORS: CutawayColors = { ...LEARN_COLORS, copper: 0xc27a45, glass: 0xcfe3ea, body: 0x24272b, fr4: 0xc9b77a, mask: 0x1f5e4f };
interface Base {
  seed: number;
  view?: CutawayView;
  colors?: Partial<CutawayColors>;
}

/** The share of a turn a cut-away shell keeps. */
const KEEP = 1.5 * Math.PI;
/** Where a cut-away shell starts (three.js lathes put θ = 0 on +z, x = r·sin θ), so the open quarter is θ in
 *  (−π/4, π/4): it faces +z, a three-quarter camera's side. */
const CUT_START = Math.PI / 4;
const turn = (view: CutawayView) => (view === "whole" ? { start: 0, length: Math.PI * 2 } : { start: CUT_START, length: KEEP });
/** Metal that reads as metal with plain lights, no environment map (full metalness renders near black without one). */
const metal = (color: number, roughness = 0.35) => solid(color, { metalness: 0.45, roughness });
const glass = (color: number, opacity = 0.28) =>
  solid(color, { transparent: true, opacity, roughness: 0.05, metalness: 0, depthWrite: false, side: THREE.DoubleSide });
function mesh(name: string, geo: THREE.BufferGeometry, mat: THREE.Material, p = vec(), parent?: THREE.Object3D): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  m.name = name;
  m.position.copy(p);
  parent?.add(m);
  return m;
}
const named = (name: string, ...kids: THREE.Object3D[]) => { const g = new THREE.Group(); g.name = name; if (kids.length) g.add(...kids); return g; };
/** A wire along these points (a lead, a bond wire, a whisker). */
const wire = (name: string, pts: THREE.Vector3[], r: number, mat: THREE.Material) =>
  mesh(name, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), Math.max(8, pts.length * 6), r, 8), mat);
/** A shell of revolution about y from a profile of [radius, height] points, over the view's share of a turn. */
const lathe = (profile: [number, number][], view: CutawayView, segments = 40) => {
  const t = turn(view);
  return new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), segments, t.start, t.length);
};
const tubeShell = (r: number, h: number, view: CutawayView, segments = 32) => {
  const t = turn(view);
  return new THREE.CylinderGeometry(r, r, h, segments, 1, true, t.start, t.length);
};
const colorsOf = (c?: Partial<CutawayColors>): CutawayColors => ({ ...CUTAWAY_COLORS, ...c });
/** Draw calls and triangles as the GPU sees them, for a PR or a frame budget. */
export function cost(o: THREE.Object3D): { draws: number; triangles: number } {
  let draws = 0, triangles = 0;
  o.traverse((c) => {
    if (!(c instanceof THREE.Mesh)) return;
    const g = c.geometry as THREE.BufferGeometry, t = (g.index ? g.index.count : (g.attributes.position?.count ?? 0)) / 3;
    const k = c instanceof THREE.InstancedMesh ? c.count : 1;
    if (k) draws++, (triangles += t * k);
  });
  return { draws, triangles };
}

// ---------------------------------------------------------------------------------------------------------------------
// The diode

/** Silicon signal diode (glass body), germanium point contact (glass, a whisker on the die), LED, Schottky (moulded). */
export type DiodeKind = "silicon" | "germanium" | "led" | "schottky";
export interface DiodeOptions extends Base {
  kind?: DiodeKind;
}
export interface DiodeModel {
  group: THREE.Group;
  kind: DiodeKind;
  /** The parts by name: every one is also a named child of `group`. */
  parts: Record<string, THREE.Object3D>;
  /** The forward drop at a small signal current, in volts: why each kind clips at its own level. */
  forwardDrop: number;
  /** Which way conventional current flows through the part: from the anode lead to the cathode lead (+y to −y). */
  flow: { from: THREE.Vector3; to: THREE.Vector3 };
  unit: "mm";
}
/** Typical forward drops at about 1 mA: silicon, germanium, a red LED, a Schottky. */
export const FORWARD_DROP: Record<DiodeKind, number> = { silicon: 0.65, germanium: 0.3, led: 1.8, schottky: 0.3 };

/** A through-hole diode standing on its leads along y, anode up, 1 unit = 1 mm. The die is drawn 3x size. */
export function diode(opts: DiodeOptions): DiodeModel {
  const kind = opts.kind ?? "silicon", view = opts.view ?? "whole", c = colorsOf(opts.colors), rnd = mulberry32(opts.seed);
  const group = new THREE.Group();
  group.name = `diode-${kind}`;
  const parts: Record<string, THREE.Object3D> = {};
  const add = (o: THREE.Object3D, parent: THREE.Object3D = group) => { parts[o.name] = o; parent.add(o); return o; };
  const lead = metal(c.metal), lean = (rnd() - 0.5) * 0.6; // the seed bends the leads a little, as a real one is
  const spread = view === "exploded" ? 1 : 0;
  if (kind === "led") {
    // A 5 mm LED: a clear epoxy dome over two posts. The cathode post is the anvil with the reflector cup and the die
    // in it; a bond wire runs from the die's top to the anode post. The flat on the rim marks the cathode side.
    const lens = lathe([[0, 8.6], [1.6, 8.3], [2.4, 7.4], [2.5, 6], [2.5, 1], [2.9, 1], [2.9, 0], [0, 0]], view, 48);
    add(mesh("lens", lens, glass(0xf2c9c0, 0.32), vec(0, spread * 4, 0)));
    add(mesh("cathode-flat", new THREE.BoxGeometry(0.12, 1, 2.2), solid(c.paper), vec(-2.92, 0.5 + spread * 4, 0)));
    const cup = mesh("cup", new THREE.CylinderGeometry(0.75, 0.45, 0.6, 24, 1, true, turn(view).start, turn(view).length),
      solid(c.metal, { metalness: 0.45, roughness: 0.2, side: THREE.DoubleSide }), vec(-0.5, 4.6, 0));
    add(cup);
    add(mesh("anvil", new THREE.BoxGeometry(1.4, 3.6, 0.5), metal(c.metal), vec(-0.5, 2.5, 0)));
    add(mesh("post", new THREE.BoxGeometry(0.6, 3.4, 0.5), metal(c.metal), vec(0.9, 2.4, 0)));
    const die = add(named("die",
      mesh("n-region", new THREE.BoxGeometry(0.42, 0.14, 0.42), solid(c.teal), vec(0, -0.07, 0)),
      mesh("p-region", new THREE.BoxGeometry(0.42, 0.1, 0.42), solid(c.clay), vec(0, 0.05, 0))));
    die.position.set(-0.5, 4.5 + spread * 1.5, 0);
    for (const n of ["n-region", "p-region"]) parts[n] = die.getObjectByName(n)!;
    add(wire("bond-wire", [vec(-0.5, 4.62 + spread * 1.5, 0), vec(-0.1, 5.6 + spread * 0.75, 0), vec(0.9, 4.1, 0)], 0.03, metal(0xe8c76a, 0.25)));
    add(wire("lead-cathode", [vec(-0.5, 0.7, 0), vec(-1.27, -2, 0), vec(-1.27 + lean, -22, 0)], 0.25, lead));
    add(wire("lead-anode", [vec(0.9, 0.7, 0), vec(1.27, -2, 0), vec(1.27 - lean, -24, 0)], 0.25, lead));
    parts["bond-anode"] = parts["bond-wire"]!;
    parts["bond-cathode"] = parts["cup"]!; // the die sits on the cathode's cup, bonded by its back face
    parts["body"] = parts["lens"]!;
    return { group, kind, parts, forwardDrop: FORWARD_DROP[kind], flow: { from: vec(1.27, -20, 0), to: vec(-1.27, -20, 0) }, unit: "mm" };
  }
  // The axial ones: a body along y, the cathode band at the bottom, a lead out of each end.
  const glassy = kind !== "schottky", len = glassy ? 3.8 : 5.0, r = glassy ? 0.9 : 1.3;
  const shell = mesh("body", tubeShell(r, len, view, 32), glassy ? glass(c.glass) : solid(c.body, { side: THREE.DoubleSide }));
  shell.position.y = spread * 2.5;
  add(shell);
  const t = turn(view);
  add(mesh("band", new THREE.CylinderGeometry(r * 1.02, r * 1.02, 0.6, 32, 1, true, t.start, t.length), solid(glassy ? 0x1b1d20 : c.paper, { side: THREE.DoubleSide }), vec(0, -len / 2 + 0.55 + spread * 2.5, 0)));
  // Inside: a metal slug (the bond) on each lead, the die between them.
  const slugH = glassy ? 1.2 : 1.6;
  add(mesh("bond-anode", new THREE.CylinderGeometry(r * 0.55, r * 0.55, slugH, 20), metal(c.metal, 0.3), vec(0, len / 2 - slugH / 2 - 0.15 + spread * 1.2, 0)));
  add(mesh("bond-cathode", new THREE.CylinderGeometry(r * 0.55, r * 0.55, slugH, 20), metal(c.metal, 0.3), vec(0, -len / 2 + slugH / 2 + 0.15 - spread * 1.2, 0)));
  const dieH = len - 2 * slugH - 0.3, side = r * 0.9;
  const die = named("die");
  if (kind === "schottky") {
    // Metal straight on lightly doped N silicon: the barrier is the metal–semiconductor contact, no P region at all.
    die.add(mesh("n-region", new THREE.BoxGeometry(side, dieH * 0.7, side), solid(c.teal), vec(0, -dieH * 0.15, 0)));
    die.add(mesh("metal-contact", new THREE.BoxGeometry(side, dieH * 0.3, side), metal(0xd6d8db, 0.25), vec(0, dieH * 0.35, 0)));
  } else if (kind === "germanium") {
    // An N-type germanium chip on the cathode slug; a fine wire (the whisker) presses on its top, and a tiny P region
    // forms under the point when the part is made.
    die.add(mesh("n-region", new THREE.BoxGeometry(side, dieH * 0.45, side), solid(c.teal), vec(0, -dieH * 0.28, 0)));
    die.add(mesh("p-region", new THREE.SphereGeometry(side * 0.16, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), solid(c.clay), vec(0, -dieH * 0.055, 0)));
  } else {
    die.add(mesh("n-region", new THREE.BoxGeometry(side, dieH * 0.5, side), solid(c.teal), vec(0, -dieH * 0.25, 0)));
    die.add(mesh("p-region", new THREE.BoxGeometry(side, dieH * 0.5, side), solid(c.clay), vec(0, dieH * 0.25, 0)));
  }
  die.position.x = spread * 2.2;
  add(die);
  for (const k of die.children) parts[k.name] = k;
  if (kind === "germanium") {
    const top = len / 2 - slugH - 0.15, tip = -dieH * 0.055;
    add(wire("whisker", [vec(0, top, 0), vec(0.3, (top + tip) / 2 + 0.2, 0), vec(-0.2, (top + tip) / 2 - 0.1, 0), vec(spread * 2.2, tip + 0.05, 0)], 0.035, metal(0xe8c76a, 0.25)));
  }
  const end = len / 2 + spread * 4.5;
  add(wire("lead-anode", [vec(0, len / 2 - 0.2, 0), vec(0, end + 1, 0), vec(lean, end + 26, 0)], glassy ? 0.25 : 0.4, lead));
  add(wire("lead-cathode", [vec(0, -len / 2 + 0.2, 0), vec(0, -end - 1, 0), vec(-lean, -end - 26, 0)], glassy ? 0.25 : 0.4, lead));
  return { group, kind, parts, forwardDrop: FORWARD_DROP[kind], flow: { from: vec(0, end + 20, 0), to: vec(0, -end - 20, 0) }, unit: "mm" };
}

// ---------------------------------------------------------------------------------------------------------------------
// The transistor

export type TransistorDie = "bjt" | "mosfet";
export interface TransistorOptions extends Base {
  /** An NPN bipolar die (default) or an N-channel MOSFET's. */
  die?: TransistorDie;
}
export interface TransistorModel {
  group: THREE.Group;
  die: TransistorDie;
  parts: Record<string, THREE.Object3D>;
  /** The leads left to right, facing the flat: emitter, base, collector (BJT) or source, gate, drain (MOSFET). */
  leads: string[];
  unit: "mm";
}

/** A three-lead plastic transistor (the small D-shaped package) standing on its leads, flat face to +z; 1 unit = 1 mm.
 *  The die sits on the middle lead's paddle and is drawn 4x size so its layers read. */
export function transistor(opts: TransistorOptions): TransistorModel {
  const kind = opts.die ?? "bjt", view = opts.view ?? "whole", c = colorsOf(opts.colors), rnd = mulberry32(opts.seed);
  const group = new THREE.Group();
  group.name = `transistor-${kind}`;
  const parts: Record<string, THREE.Object3D> = {};
  const add = (o: THREE.Object3D, parent: THREE.Object3D = group) => { parts[o.name] = o; parent.add(o); return o; };
  const spread = view === "exploded" ? 1 : 0;
  // The body: a D, round at the back and flat at the front, 4.6 mm wide, 3.6 deep, 4.6 tall. The die sits just behind
  // the flat face; cut away (or pulled apart), the face is left off and the die faces the camera.
  const w = 4.6, h = 4.6, round = 3.0, faceT = 0.6, dieZ = 0.1;
  const bodyMat = solid(c.body, { side: THREE.DoubleSide, roughness: 0.7 });
  const shell = new THREE.CylinderGeometry(w / 2, w / 2, h, 28, 1, false, Math.PI / 2, Math.PI); // the back half (z ≤ 0)
  shell.scale(1, 1, round / (w / 2));
  const body = mesh("body", shell, bodyMat, vec(0, h / 2, -spread * 5));
  add(body);
  if (view === "whole") add(mesh("face", new THREE.BoxGeometry(w, h, faceT), bodyMat, vec(0, h / 2, faceT / 2)));
  // Left to right facing the flat. The middle lead carries the paddle the die's back sits on: the collector (BJT) or
  // the drain (MOSFET); the outer two are bonded to the die's top.
  const names = kind === "bjt" ? ["emitter", "collector", "base"] : ["source", "drain", "gate"];
  const lead = metal(c.metal);
  names.forEach((n, i) => {
    const x = (i - 1) * 1.27, kink = (rnd() - 0.5) * 0.4;
    add(wire(`lead-${n}`, [vec(x, h * 0.55, dieZ - 0.45), vec(x, 0, dieZ - 0.45), vec(x * 2 + kink, -3, 0), vec(x * 2 + kink, -14, 0)], 0.22, lead));
  });
  // The die-attach paddle on the middle lead's top; the die on it; a bond wire from each outer lead to the die.
  add(mesh("paddle", new THREE.BoxGeometry(1.6, 0.25, 0.9), metal(c.metal), vec(0, h * 0.55, dieZ - 0.45)));
  const die = named("die"); // drawn about 4x a real 0.4 mm die, in the sizes below
  die.position.set(0, h * 0.55 + 0.13 + spread * 2, dieZ - 0.45 + spread * 3);
  add(die);
  const box = (name: string, sx: number, sy: number, sz: number, color: number, p: THREE.Vector3, o: THREE.MeshStandardMaterialParameters = {}) =>
    mesh(name, new THREE.BoxGeometry(sx, sy, sz), solid(color, o), p, die);
  let topOf: Record<string, THREE.Vector3>;
  if (kind === "bjt") {
    // Vertical NPN: the collector is the bulk at the bottom, the base a thin P layer over it, the emitter an N+ well
    // in the base's top. The base is thin on purpose: that is what lets most of the emitter's electrons cross it.
    box("layer-collector", 1.4, 0.5, 0.8, c.teal, vec(0, 0.25, 0));
    box("layer-base", 1.4, 0.12, 0.8, c.clay, vec(0, 0.56, 0));
    box("layer-emitter", 0.6, 0.1, 0.5, c.teal, vec(-0.25, 0.67, 0), { emissive: c.teal, emissiveIntensity: 0.15 });
    topOf = { emitter: vec(-0.25, 0.72, 0), base: vec(0.45, 0.62, 0) };
  } else {
    // N-channel enhancement MOSFET: N+ source and drain wells in a P body, a thin oxide over the gap, the gate on the
    // oxide. The channel is its own part, dark until a lesson lights it (a gate voltage pulls electrons into it).
    box("body", 1.6, 0.5, 0.8, c.clay, vec(0, 0.25, 0));
    box("source", 0.45, 0.14, 0.8, c.teal, vec(-0.55, 0.43, 0));
    box("drain", 0.45, 0.14, 0.8, c.teal, vec(0.55, 0.43, 0));
    box("channel", 0.65, 0.04, 0.8, c.teal, vec(0, 0.48, 0), { transparent: true, opacity: 0.15 });
    box("oxide", 0.75, 0.05, 0.8, c.paper, vec(0, 0.525 + spread * 0.15, 0), { transparent: true, opacity: 0.85 });
    box("gate", 0.7, 0.12, 0.8, c.metal, vec(0, 0.61 + spread * 0.35, 0), { metalness: 0.8, roughness: 0.3 });
    // The die's own body is named "body" in the semiconductor sense; the package is renamed so the two don't clash.
    body.name = "package";
    parts["package"] = body;
    delete parts["body"];
    topOf = { source: vec(-0.55, 0.5, 0), gate: vec(0, 0.67 + spread * 0.35, 0) };
  }
  for (const k of die.children) parts[k.name] = k;
  const gold = metal(0xe8c76a, 0.25);
  [names[0]!, names[2]!].forEach((n, i) => {
    const p = topOf[n]!.clone().add(die.position), end = vec(i === 0 ? -1.27 : 1.27, h * 0.6, dieZ - 0.45);
    add(wire(`bond-${n}`, [p, vec((p.x + end.x) / 2, Math.max(p.y, end.y) + 0.6, (p.z + end.z) / 2), end], 0.03, gold));
  });
  return { group, die: kind, parts, leads: names, unit: "mm" };
}

// ---------------------------------------------------------------------------------------------------------------------
// The vacuum tube

/** A small dual triode (a preamp tube), or a power tube: a pentode or a beam tetrode. */
export type TubeKind = "triode" | "pentode" | "beam-tetrode";
export interface TubeOptions extends Base {
  kind?: TubeKind;
}
/** One set of electrodes, centred on its axis: the radii a lesson's electrons fly between, cathode out to plate. */
export interface TubeUnit {
  group: THREE.Group;
  axis: THREE.Vector3;
  radii: { heater: number; cathode: number; grid: number; screen?: number; suppressor?: number; plate: number };
  height: number;
}
export interface TubeModel {
  group: THREE.Group;
  kind: TubeKind;
  parts: Record<string, THREE.Object3D>;
  units: TubeUnit[];
  pins: number;
  unit: "mm";
}

/** A glass tube standing on its pins along y; 1 unit = 1 mm. The triode is the small 9-pin preamp size with two units
 *  side by side; a power tube is one bigger unit on an 8-pin base. Parts inside a unit are named the same in each
 *  (`unit-1` > `cathode`); `parts` holds the first unit's, the electrodes a lesson runs electrons through. */
export function tube(opts: TubeOptions): TubeModel {
  const kind = opts.kind ?? "triode", view = opts.view ?? "whole", c = colorsOf(opts.colors), rnd = mulberry32(opts.seed);
  const power = kind !== "triode", group = new THREE.Group();
  group.name = `tube-${kind}`;
  const parts: Record<string, THREE.Object3D> = {};
  const add = (o: THREE.Object3D, parent: THREE.Object3D = group) => { parts[o.name] ??= o; parent.add(o); return o; };
  const spread = view === "exploded" ? 1 : 0;
  const R = power ? 15 : 10.5, H = power ? 78 : 48, baseH = power ? 16 : 0;
  // The envelope: a straight glass bulb, domed on top, with the pinched tip where it was sealed.
  const env: [number, number][] = [[R * 0.75, baseH], [R, baseH + 3], [R, H - R * 0.7], [R * 0.85, H - R * 0.25], [R * 0.45, H - 1.2], [0.9, H], [0.6, H + 2], [0, H + 2.2]];
  add(mesh("envelope", lathe(env, view, 48), glass(c.glass, 0.22), vec(0, spread * 30, 0)));
  // The getter: a small ring near the top; when the tube was pumped it was flashed, and its metal coats the dome.
  // The seed sets how far down the glass the flash reaches, as it varies tube to tube.
  const flashLow = H - R * (0.7 + (0.2 + rnd() * 0.4));
  add(mesh("getter-flash", lathe([[R * 0.985, flashLow], [R * 0.985, H - R * 0.7], [R * 0.84, H - R * 0.25], [R * 0.44, H - 1.3]], view, 48), metal(0x9aa0a6, 0.15), vec(0, spread * 30, 0)));
  add(mesh("getter", new THREE.TorusGeometry(R * 0.28, 0.5, 8, 24), metal(c.metal), vec(0, H - R - 3 + spread * 18, 0)));
  // The base and pins: a 9-pin glass button, or an 8-pin moulded base with a key post.
  const pins = power ? 8 : 9, pinR = power ? 8.5 : 6;
  const pinMats: THREE.Matrix4[] = [];
  for (let i = 0; i < pins; i++) {
    const a = ((i + (power ? 0.5 : 0)) / (power ? pins : pins + 1)) * Math.PI * 2;
    pinMats.push(at(vec(Math.cos(a) * pinR, (power ? -6 : -4) - spread * 8, Math.sin(a) * pinR)));
  }
  add(instanced("pins", new THREE.CylinderGeometry(power ? 1.2 : 0.5, power ? 1.2 : 0.5, power ? 12 : 8, 10), metal(c.metal), pinMats));
  if (power) {
    add(mesh("base", lathe([[0, 0], [R * 1.05, 0], [R * 1.05, baseH], [0, baseH]], view, 40), solid(c.body, { side: THREE.DoubleSide, roughness: 0.75 }), vec(0, -spread * 8, 0)));
    add(mesh("key", new THREE.CylinderGeometry(2.4, 2.4, 8, 12), solid(c.body), vec(0, -4 - spread * 8, 0)));
  }
  // Mica spacers hold the electrodes at top and bottom.
  const lo = baseH + (power ? 10 : 8), hi = H - R - (power ? 8 : 6), uh = hi - lo;
  const axes = power ? [vec(0, 0, 0)] : [vec(-R * 0.45, 0, 0), vec(R * 0.45, 0, 0)];
  const micaGeo = new THREE.CylinderGeometry(R * 0.92, R * 0.92, 0.3, 32, 1, false, turn(view).start, turn(view).length);
  add(mesh("mica-bottom", micaGeo, solid(c.paper, { transparent: true, opacity: 0.55, side: THREE.DoubleSide }), vec(0, lo - 1, 0)));
  add(mesh("mica-top", micaGeo, solid(c.paper, { transparent: true, opacity: 0.55, side: THREE.DoubleSide }), vec(0, hi + 1, 0)));
  const scale = power ? 1.6 : 1;
  const units: TubeUnit[] = axes.map((axis, ui) => {
    const u = new THREE.Group();
    u.name = `unit-${ui + 1}`;
    u.position.copy(axis);
    group.add(u);
    const mid = lo + uh / 2;
    const radii: TubeUnit["radii"] = { heater: 0.35 * scale, cathode: 0.9 * scale, grid: 1.9 * scale, plate: power ? 6.8 : 3.4 };
    // Explode a unit by moving each electrode out to the side, cathode first, in the order electrons meet them.
    let slot = 0;
    const out = () => vec(spread * (slot++ * (power ? 14 : 9) - (power ? 18 : 12)) * (ui === 0 ? 1 : -1), 0, spread * 10);
    // The heater: a folded hot wire inside the cathode sleeve; it warms the cathode, it does not give the electrons.
    const hp: THREE.Vector3[] = [];
    for (let k = 0; k <= 8; k++) hp.push(vec(Math.cos(k * Math.PI) * radii.heater * 0.6, lo + 1 + (uh - 2) * (k / 8), Math.sin(k * Math.PI) * 0.1));
    const heater = wire("heater", hp, 0.12, solid(0xff8a3d, { emissive: 0xff6a1a, emissiveIntensity: 0.6 }));
    heater.position.add(out());
    add(heater, u);
    // The cathode: a nickel sleeve coated with oxide that boils off electrons when it is hot.
    const cathode = mesh("cathode", new THREE.CylinderGeometry(radii.cathode, radii.cathode, uh * 0.92, 20, 1, view !== "whole", turn(view).start, turn(view).length),
      solid(0xd9d3c6, { roughness: 0.9, side: THREE.DoubleSide }), vec(0, mid, 0).add(out()));
    add(cathode, u);
    const helix = (name: string, r: number, turns: number, color: number) => {
      const pts: THREE.Vector3[] = [];
      const n = turns * 12;
      for (let k = 0; k <= n; k++) { const a = (k / 12) * Math.PI * 2; pts.push(vec(Math.cos(a) * r, lo + 1 + (uh - 2) * (k / n), Math.sin(a) * r)); }
      const g = named(name, mesh(`${name}-wire`, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), n * 2, 0.08 * scale, 5), metal(color, 0.4)));
      // Two side rods hold the winding, as in a real grid.
      for (const s of [-1, 1]) g.add(mesh(`${name}-rod`, new THREE.CylinderGeometry(0.18 * scale, 0.18 * scale, uh + 2, 6), metal(c.metal), vec(s * r, mid, 0)));
      g.position.add(out());
      return add(g, u);
    };
    helix("control-grid", radii.grid, power ? 26 : 22, 0xc9ccd0);
    if (power) {
      radii.screen = 3.1 * scale;
      helix("screen-grid", radii.screen, 14, 0xb6babf);
      if (kind === "pentode") {
        radii.suppressor = 3.4 * scale;
        helix("suppressor-grid", radii.suppressor, 7, 0x9fa4aa);
      } else {
        // A beam tetrode has no third grid: two plates at cathode potential squeeze the electrons into beams instead.
        const bp = named("beam-plates");
        for (const s of [-1, 1]) bp.add(mesh("beam-plate", new THREE.CylinderGeometry(radii.screen + 1.2, radii.screen + 1.2, uh * 0.9, 16, 1, true, s > 0 ? -0.6 : Math.PI - 0.6, 1.2), metal(0x8e949a), vec(0, mid, 0)));
        bp.position.add(out());
        add(bp, u);
      }
    }
    // The plate (anode): a grey box round it all that collects the electrons; cut away with the envelope.
    const plate = mesh("plate", tubeShell(radii.plate, uh * 0.85, view, 28), solid(0x5b6168, { metalness: 0.6, roughness: 0.6, side: THREE.DoubleSide }), vec(0, mid, 0).add(out()));
    plate.scale.set(1, 1, power ? 0.8 : 0.55); // flattened, as a real plate is
    add(plate, u);
    return { group: u, axis: axis.clone().setY(mid), radii, height: uh };
  });
  for (const n of ["cathode", "control-grid", "plate", "heater"]) parts[n] = units[0]!.group.getObjectByName(n)!;
  parts["grid"] = parts["control-grid"]!;
  return { group, kind, parts, units, pins, unit: "mm" };
}

// ---------------------------------------------------------------------------------------------------------------------
// The board's layer stack

export interface BoardStackOptions {
  seed: number;
  /** 2 (default) or 4 copper layers. */
  layers?: 2 | 4;
  /** 0: the stack as it is made; 1: every layer pulled apart. */
  explode?: number;
  /** How much thicker than real the thin layers (copper, mask, silkscreen) are drawn, so they show (default 6). */
  exaggeration?: number;
  colors?: Partial<CutawayColors>;
}
/** One layer, top first. `real` is its true thickness in mm; it is drawn `drawn` mm thick. */
export interface BoardLayer {
  name: string;
  kind: "silkscreen" | "mask" | "copper" | "core" | "prepreg";
  real: number;
  drawn: number;
  /** The layer's mesh or group. Its y is the middle of the layer as drawn now. */
  object: THREE.Object3D;
}
export interface BoardStackModel {
  group: THREE.Group;
  /** Top to bottom, the order they are laminated. */
  layers: BoardLayer[];
  parts: Record<string, THREE.Object3D>;
  /** The board's real thickness, mm (1.6). */
  thickness: number;
  exaggeration: number;
  /** Pull the layers apart (0..1) without rebuilding. */
  setExplode(t: number): void;
  unit: "mm";
}
/** Real thicknesses in mm: 1 oz copper is 35 µm; a 1.6 mm board. */
export const BOARD_THICKNESS = { board: 1.6, copper: 0.035, mask: 0.025, silkscreen: 0.015, prepreg: 0.2 } as const;

/** A 20 by 12 mm piece of a board, its front edge cut through one plated via and one through-hole pad, so both show
 *  their barrels; 1 unit = 1 mm. */
export function boardStack(opts: BoardStackOptions): BoardStackModel {
  const n = opts.layers ?? 2, ex = opts.exaggeration ?? 6, c = colorsOf(opts.colors), rnd = mulberry32(opts.seed);
  const W = 20, D = 12, T = BOARD_THICKNESS;
  const group = new THREE.Group();
  group.name = `board-${n}-layer`;
  const parts: Record<string, THREE.Object3D> = {};
  // The holes, on the front edge (z = D/2), so the edge halves them: a via (0.3 mm drill) and a pad (1.0 mm drill).
  const via = { x: -4 + (rnd() - 0.5) * 2, drill: 0.3, ring: 0.3 }, pad = { x: 5 + (rnd() - 0.5) * 2, drill: 1.0, ring: 0.5 };
  const holes = [via, pad];
  /** A slab D deep and `th` thick, with a half hole notched into its front edge at each of `notches` (x, radius). */
  function slab(th: number, notches: { x: number; r: number }[]): THREE.BufferGeometry {
    // Drawn in the shape's (x, y) with the notches on its y = −D/2 edge; turned flat, that edge is the front (z = +D/2).
    const s = new THREE.Shape();
    s.moveTo(-W / 2, D / 2);
    s.lineTo(-W / 2, -D / 2);
    for (const h of [...notches].sort((a, b) => a.x - b.x)) {
      s.lineTo(h.x - h.r, -D / 2);
      s.absarc(h.x, -D / 2, h.r, Math.PI, 0, true); // over the top: the notch goes into the board
    }
    s.lineTo(W / 2, -D / 2);
    s.lineTo(W / 2, D / 2);
    s.lineTo(-W / 2, D / 2);
    const g = new THREE.ExtrudeGeometry(s, { depth: th, bevelEnabled: false, curveSegments: 16 });
    g.rotateX(-Math.PI / 2); // shape y → −z, depth → +y
    return g;
  }
  const drill = holes.map((h) => ({ x: h.x, r: h.drill / 2 }));
  const ringed = holes.map((h) => ({ x: h.x, r: h.drill / 2 + h.ring }));
  const thin = (real: number) => real * ex;
  const spec: Omit<BoardLayer, "object" | "drawn">[] = [
    { name: "silkscreen-top", kind: "silkscreen", real: T.silkscreen },
    { name: "mask-top", kind: "mask", real: T.mask },
    { name: "copper-top", kind: "copper", real: T.copper },
  ];
  const coreReal = T.board - 2 * T.copper - (n === 4 ? 2 * T.prepreg + 2 * T.copper : 0);
  if (n === 4) spec.push(
    { name: "prepreg-top", kind: "prepreg", real: T.prepreg },
    { name: "copper-inner-1", kind: "copper", real: T.copper },
    { name: "core", kind: "core", real: coreReal },
    { name: "copper-inner-2", kind: "copper", real: T.copper },
    { name: "prepreg-bottom", kind: "prepreg", real: T.prepreg });
  else spec.push({ name: "core", kind: "core", real: coreReal });
  spec.push({ name: "copper-bottom", kind: "copper", real: T.copper }, { name: "mask-bottom", kind: "mask", real: T.mask });
  const mats = {
    silkscreen: solid(c.paper, { roughness: 0.8 }),
    mask: solid(c.mask, { transparent: true, opacity: 0.82, roughness: 0.35 }),
    copper: metal(c.copper, 0.3),
    core: solid(c.fr4, { roughness: 0.85 }),
    prepreg: solid(c.fr4, { roughness: 0.9, color: new THREE.Color(c.fr4).multiplyScalar(0.85).getHex() }),
  };
  const layers: BoardLayer[] = spec.map((l) => {
    const drawn = l.kind === "core" || l.kind === "prepreg" ? l.real : thin(l.real);
    let object: THREE.Object3D;
    if (l.name === "copper-top") {
      // Top copper is the signals: traces and pads, not a full sheet. Two pads round the holes, traces between parts.
      const g = named(l.name);
      for (const h of holes) {
        const r = h.drill / 2 + h.ring;
        g.add(mesh("pad", new THREE.CylinderGeometry(r, r, drawn, 24, 1, false, Math.PI / 2, Math.PI), mats.copper, vec(h.x, 0, D / 2)));
      }
      const tw = 0.25 + Math.round(rnd() * 2) * 0.125, run = (x0: number, z0: number, x1: number, z1: number) => {
        const len = Math.hypot(x1 - x0, z1 - z0), m = mesh("trace", new THREE.BoxGeometry(len, drawn, tw), mats.copper, vec((x0 + x1) / 2, 0, (z0 + z1) / 2), g);
        m.rotation.y = -Math.atan2(z1 - z0, x1 - x0);
      };
      // The via's trace runs back and off to the left at 45°; the pad's back and off to the right; a three-line bus
      // between them. None cross: one copper layer can't.
      const bend = -0.5 - rnd() * 1.5;
      run(via.x, D / 2 - 0.3, via.x, bend);
      run(via.x, bend, via.x - 3, bend - 3);
      run(via.x - 3, bend - 3, -W / 2, bend - 3);
      const back = -D / 2 + 2 + rnd() * 0.5;
      run(pad.x, D / 2 - 0.5, pad.x, back);
      run(pad.x, back, W / 2, back);
      for (let k = 0; k < 3; k++) { const z = -3 + k * 1.2 + rnd() * 0.3; run(via.x + 1.5, z, pad.x - 1.5, z); }
      object = g;
    } else if (l.name === "silkscreen-top") {
      const g = named(l.name);
      // A part outline and a pin-1 mark, as white ink on the mask.
      for (const [x, z, sx, sz] of [[pad.x - 2.5, -1, 0.15, 5], [pad.x + 2.5, -1, 0.15, 5], [pad.x, -3.5, 5, 0.15], [pad.x, 1.5, 5, 0.15]] as const) mesh("ink", new THREE.BoxGeometry(sx, drawn, sz), mats.silkscreen, vec(x, 0, z), g);
      mesh("pin-1", new THREE.CylinderGeometry(0.25, 0.25, drawn, 12), mats.silkscreen, vec(pad.x - 3.2, 0, -3.3), g);
      object = g;
    } else {
      const notches = l.kind === "mask" ? ringed : l.kind === "copper" ? holes.map((h) => ({ x: h.x, r: h.drill / 2 + (h === via ? 0 : h.ring + 0.3) })) : drill;
      // Planes clear a gap (the anti-pad) round the through-hole pad; the via joins the planes, so they reach its barrel.
      object = mesh(l.name, slab(drawn, notches).translate(0, -drawn / 2, 0), mats[l.kind]);
    }
    object.name = l.name;
    group.add(object);
    parts[l.name] = object;
    return { ...l, drawn, object };
  });
  const stackH = layers.reduce((s, l) => s + l.drawn, 0), gap = 1.2;
  // The barrels: the plating down each hole's wall, a half cylinder each (the edge cut the other half off), and the
  // through-hole pad's bottom ring. They span the whole stack, so they stretch as it explodes.
  const barrelMat = solid(c.copper, { metalness: 0.45, roughness: 0.25, side: THREE.DoubleSide });
  const barrels = holes.map((h, i) => {
    const r = h.drill / 2, b = mesh(i === 0 ? "via" : "through-hole", new THREE.CylinderGeometry(r + 0.03 * ex, r + 0.03 * ex, 1, 20, 1, true, Math.PI / 2, Math.PI), barrelMat, vec(h.x, 0, D / 2));
    group.add(b);
    parts[b.name] = b;
    return b;
  });
  const bottomRing = mesh("pad-bottom", new THREE.CylinderGeometry(pad.drill / 2 + pad.ring, pad.drill / 2 + pad.ring, thin(T.copper), 24, 1, false, Math.PI / 2, Math.PI), mats.copper, vec(pad.x, 0, D / 2));
  group.add(bottomRing);
  parts["pad-bottom"] = bottomRing;
  const layer = (name: string) => layers.find((l) => l.name === name)!;
  function setExplode(t: number) {
    const e = Math.min(1, Math.max(0, t)), mid = (layers.length - 1) / 2;
    // Stacked, then spread about the middle: layer i moves gap · e · (middle − i), the top ones up, the bottom ones down.
    let y = stackH / 2;
    layers.forEach((l, i) => {
      l.object.position.y = y - l.drawn / 2 + e * gap * (mid - i);
      y -= l.drawn;
    });
    // The plating runs from the top copper to the bottom copper, so it stretches with the stack.
    const top = layer("copper-top"), bottom = layer("copper-bottom");
    const y0 = top.object.position.y + top.drawn / 2, y1 = bottom.object.position.y - bottom.drawn / 2;
    for (const b of barrels) { b.scale.y = y0 - y1; b.position.y = (y0 + y1) / 2; }
    bottomRing.position.y = bottom.object.position.y;
  }
  setExplode(opts.explode ?? 0);
  return { group, layers, parts, thickness: T.board, exaggeration: ex, setExplode, unit: "mm" };
}

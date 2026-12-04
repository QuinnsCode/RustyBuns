// A band's inputs as Load In's band night sets them out (#7084, lane 2): a dynamic vocal mic, a kick drum mic, a
// 12-input stage box and the snake's fan of XLR tails at the desk. Each is one real product at its published size
// (`GEAR_SIZES` in gear.ts holds the numbers; the builders read them as `size`), no maker's name or badge on any.
// Metres, feet on the floor at y = 0, centred on x and z, the front facing +z.
//   dynamicMic  a handheld cardioid dynamic: 51 mm across the ball grille, 162 mm long, 298 g, set on its tail
//   kickMic     a large-diaphragm kick drum dynamic with its stand clamp built in: a 95 mm grille, 163 mm long, 113 mm
//               from the clamp's foot to the top of the body, 605 g, lying on the clamp, its nose to +z
//   stageBox    a 12-in, 4-return stage box: 252 long, 117 wide, 79 tall; the sixteen XLRs on its top in two rows of
//               eight (inputs 1 to 8 at the front, 9 to 12 and the four returns, blanked, at the back), the snake's
//               multipin on its right end
//   snakeFan    a 12-channel fantail: a multipin plug, the 1.5 m tails coiled in a 0.2 m loop, the twelve XLR males
//               (19 mm across, 69 mm long) laid out on the coil, numbered by their place round it
import * as THREE from "three";
import { type Piece, R, along, box, loft } from "./shapes.ts";

type Mark = { name: string; at: THREE.Vector3Tuple; out: THREE.Vector3Tuple };
type Size = readonly [number, number, number];
export type Inputs = { pieces: Piece[]; marks: Mark[] };

const disc = (slot: string, r: number, len: number, axis: "x" | "y" | "z", at: THREE.Vector3Tuple, seg = 10): Piece =>
  loft(slot, [R(-len / 2, r), R(len / 2, r)], { seg, m: axis === "y" ? new THREE.Matrix4().makeTranslation(...at) : along(axis, at) });

const Y = new THREE.Vector3(0, 1, 0);
/** A round rod from a to b. */
function rod(slot: string, a: THREE.Vector3, b: THREE.Vector3, r: number, seg = 6, smooth = false): Piece {
  const len = a.distanceTo(b), m = new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(0.5),
    new THREE.Quaternion().setFromUnitVectors(Y, b.clone().sub(a).normalize()), new THREE.Vector3(1, 1, 1));
  return loft(slot, [R(-len / 2, r), R(len / 2, r)], { seg, m, smooth });
}

/** The handheld dynamic standing on its tail: a tapered matte handle, a chrome band, the ball grille; the XLR in the
 * tail, a plug comes up into it from below. */
export function dynamicMic([w, h]: Size): Inputs {
  const r = w / 2, band = 0.1, pieces: Piece[] = [];
  // the handle: 23 mm across at the tail, 35 mm under the band
  pieces.push(loft("knob", [R(0, 0.0105), R(0.004, 0.0115), R(0.05, 0.0145), R(0.092, 0.0172), R(band, 0.018)], { seg: 16, smooth: true }));
  pieces.push(disc("metal", 0.0205, 0.008, "y", [0, band + 0.002, 0], 16));
  // the ball: its widest 51 mm a third of the way up it, flattened a little at the top
  const g0 = band + 0.006, gl = h - g0;
  pieces.push(loft("grille", [R(g0, 0.019), R(g0 + gl * 0.15, r * 0.94), R(g0 + gl * 0.38, r), R(g0 + gl * 0.62, r * 0.94),
    R(g0 + gl * 0.82, r * 0.74), R(g0 + gl * 0.95, r * 0.42), R(h, 0)], { seg: 16, smooth: true }));
  pieces.push(disc("knob", 0.0085, 0.002, "y", [0, 0.001, 0], 12));
  return { pieces, marks: [{ name: "jack:xlr-out", at: [0, -0.008, 0], out: [0, -1, 0] }, { name: "grab", at: [0, h * 0.35, 0], out: [1, 0, 0] }] };
}

/** The kick mic on its built-in clamp: an egg of a body narrowing to the XLR at the back, a chrome band, the domed grille
 * at the front, the clamp's yoke under it on a rubber foot with its locking knob at the side. */
export function kickMic([w, h, d]: Size): Inputs {
  const r = w / 2, yc = h - r, f = d / 2, pieces: Piece[] = [];
  const onAxis = new THREE.Matrix4().compose(new THREE.Vector3(0, yc, 0), new THREE.Quaternion().setFromUnitVectors(Y, new THREE.Vector3(0, 0, 1)), new THREE.Vector3(1, 1, 1));
  const gs = f * 0.43;
  pieces.push(loft("paint", [R(-f, 0.0105), R(-f + 0.01, 0.0135), R(-f * 0.55, 0.022), R(-f * 0.18, r * 0.72), R(f * 0.18, r * 0.9), R(gs, r)], { seg: 18, smooth: true, m: onAxis }));
  pieces.push(loft("chrome", [R(gs - 0.002, r + 0.0006), R(gs + 0.004, r + 0.0006)], { seg: 18, m: onAxis }));
  pieces.push(loft("grille", [R(gs + 0.004, r * 0.99), R(f * 0.7, r * 0.97), R(f * 0.88, r * 0.82), R(f * 0.97, r * 0.55), R(f, 0)], { seg: 18, smooth: true, m: onAxis }));
  pieces.push(loft("knob", [R(-f - 0.002, 0.0085), R(-f + 0.001, 0.0085)], { seg: 12, m: onAxis }));
  // the clamp: a rubber foot, the yoke up to the body's underside, its knob out to the right
  const zc = -f * 0.12, under = yc - r * 0.74;
  pieces.push(box("rubber", [0.034, 0.006, 0.058], [0, 0.003, zc], { bevel: 0.002 }));
  pieces.push(box("metal", [0.024, under - 0.006 + 0.004, 0.034], [0, 0.006 + (under - 0.002) / 2, zc], { bevel: 0.003 }));
  pieces.push(disc("knob", 0.009, 0.014, "x", [0.019, 0.02, zc], 10));
  return { pieces, marks: [{ name: "jack:xlr-out", at: [0, yc, -f - 0.008], out: [0, 0, -1] }, { name: "grab", at: [0, h, 0], out: [0, 1, 0] }] };
}

/** A panel XLR on a box's top: its square flange, the ring and the face (a female's dark insert, a male's pins). */
function topXlr(x: number, top: number, z: number, male: boolean): Piece[] {
  const out: Piece[] = [box("metal", [0.026, 0.0016, 0.031], [x, top + 0.0008, z]), disc("metal", 0.0115, 0.004, "y", [x, top + 0.002, z], 12)];
  if (!male) out.push(disc("knob", 0.0088, 0.0044, "y", [x, top + 0.0022, z], 12));
  else for (const [px, pz] of [[-0.0045, 0.002], [0.0045, 0.002], [0, -0.004]] as const) out.push(disc("chrome", 0.0012, 0.006, "y", [x + px, top + 0.003, z + pz], 5));
  out.push(box("ink", [0.016, 0.0006, 0.004], [x, top + 0.0003, z + (z > 0 ? 0.019 : -0.019)]));
  return out;
}

/** The stage box: a folded steel case with chamfered edges on rubber feet, sixteen XLRs on top, the multipin on its
 * right end under a hinged cover's hood. Inputs 1 to 8 run left to right along the front row, 9 to 12 along the back
 * row's left half; the back row's right half is the four returns, male, which the game does not use. */
export function stageBox([w, h, d]: Size): Inputs {
  const feet = 0.004, top = h - 0.003, pitch = 0.028, x0 = -3.5 * pitch, rowZ = 0.026, pieces: Piece[] = [], marks: Mark[] = [];
  pieces.push(box("paint", [w, top - feet, d], [0, feet + (top - feet) / 2, 0], { bevel: 0.006 }));
  for (const x of [-1, 1]) for (const z of [-1, 1]) pieces.push(disc("rubber", 0.009, feet, "y", [x * (w / 2 - 0.02), feet / 2, z * (d / 2 - 0.02)], 8));
  for (let i = 0; i < 16; i++) {
    const front = i < 8, x = x0 + (i % 8) * pitch, z = front ? rowZ : -rowZ, male = i >= 12;
    pieces.push(...topXlr(x, top, z, male));
    if (!male) marks.push({ name: `jack:xlr-in-${i + 1}`, at: [x, top + 0.008, z], out: [0, 1, 0] });
  }
  // the multipin: a rectangular housing with its locking lever, standing 8 mm off the right end
  const px = w / 2, py = h / 2;
  pieces.push(box("metal", [0.008, 0.05, 0.07], [px + 0.004, py, 0], { bevel: 0.002 }));
  pieces.push(box("knob", [0.002, 0.036, 0.054], [px + 0.0085, py, 0]));
  pieces.push(box("chrome", [0.004, 0.006, 0.08], [px + 0.006, py + 0.028, 0]));
  marks.push({ name: "jack:multi-out", at: [px + 0.016, py, 0], out: [1, 0, 0] });
  marks.push({ name: "grab", at: [0, h, 0], out: [0, 1, 0] });
  return { pieces, marks };
}

/** The fan: the tails coiled flat in an over-under loop, the multipin plug and its boot off the back of the coil, the
 * twelve XLR males laid round the coil's front, each pointing out, a velcro tie across the coil. */
export function snakeFan([w, h, d]: Size): Inputs {
  const R0 = w / 2 - 0.013, tube = 0.013, layer = 0.013, zc = d / 2 - 0.128, pieces: Piece[] = [], marks: Mark[] = [];
  // the coil: two layers of the bundled tails, as a ring of short rods
  const n = 28, at = (a: number, y: number, rr = R0) => new THREE.Vector3(Math.sin(a) * rr, y, zc + Math.cos(a) * rr);
  for (const y of [layer, layer * 2 + 0.002]) for (let i = 0; i < n; i++) {
    const a0 = ((i - 0.08) / n) * Math.PI * 2, a1 = ((i + 1.08) / n) * Math.PI * 2, rr = y > layer ? R0 - 0.006 : R0;
    pieces.push(rod("rubber", at(a0, y, rr), at(a1, y, rr), tube * (y > layer ? 0.8 : 1), 8, true));
  }
  pieces.push(box("lid", [0.022, 0.034, 0.012], [-R0, layer + 0.006, zc], { bevel: 0.002 }));
  // the multipin plug lying along z off the back, its boot into the coil
  const mr = 0.0225, back = -d / 2;
  pieces.push(disc("metal", mr, 0.07, "z", [0, mr, back + 0.035], 14));
  pieces.push(disc("chrome", mr * 1.05, 0.012, "z", [0, mr, back + 0.006], 14));
  pieces.push(loft("rubber", [R(0, mr * 0.8), R(0.04, 0.012)], { seg: 10, m: along("z", [0, mr, back + 0.07 + 0.02]) }));
  pieces.push(rod("rubber", new THREE.Vector3(0, mr, back + 0.11), at(Math.PI, layer * 2, R0), 0.012, 6));
  marks.push({ name: "jack:multi-in", at: [0, mr, back - 0.008], out: [0, 0, -1] });
  // the XLR males: laid on the coil's top round its front, 69 mm long, 19 mm across, the pins outward
  const plug = 0.069, pr = 0.0095, py = layer * 2 + 0.002 + tube * 0.8 + pr - 0.004;
  for (let i = 0; i < 12; i++) {
    const a = -0.95 + (i * 1.9) / 11, dir = new THREE.Vector3(Math.sin(a), 0, Math.cos(a)), mid = R0 + plug * 0.02;
    const c = at(a, py, mid), tip = c.clone().addScaledVector(dir, plug / 2), tail = c.clone().addScaledVector(dir, -plug / 2);
    pieces.push(rod("metal", tail.clone().addScaledVector(dir, 0.016), tip, pr, 10, true));
    pieces.push(rod("rubber", tail, tail.clone().addScaledVector(dir, 0.016), pr * 0.7, 6));
    pieces.push(rod("ink", c.clone().addScaledVector(dir, -0.01), c.clone().addScaledVector(dir, 0.0), pr + 0.0006, 8));
    marks.push({ name: `jack:xlr-out-${i + 1}`, at: tip.clone().addScaledVector(dir, 0.008).toArray(), out: dir.toArray() });
  }
  marks.push({ name: "grab", at: [0, h, zc], out: [0, 1, 0] });
  return { pieces, marks };
}

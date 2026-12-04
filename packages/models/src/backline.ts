// A band's backline as Load In's band night sets it up (#7084, lane 1): a bass combo, a guitar combo and the drum kit,
// the two combos each at one real product's published size (`GEAR_SIZES` in gear.ts holds the numbers; they read them as
// `size`), the kit at the size drums.ts builds it to.
// Metres, feet on the floor at y = 0, centred on x and z, the front facing +z, no maker's name or badge text.
//   bassCombo     the Ampeg BA-210 V2 (2x10, 508 wide, 630 tall, 381 deep, 21.8 kg)
//   guitarCombo   the Fender Blues Junior IV (1x12, 457 wide, 406 tall, 249 deep, 14.3 kg)
//   backlineKit   drums.ts's studio kit and its throne, turned so the kick faces the room, the studio's mics and cymbal
//                 bag left off (the player mics it; the bar's stage is tight): a 22" kick, three toms, a snare and
//                 five cymbals on their stands, 2.28 wide, 1.84 deep
import * as THREE from "three";
import { drumKit } from "./drums.ts";
import { type Piece, R, along, box, loft } from "./shapes.ts";

type Mark = { name: string; at: THREE.Vector3Tuple; out: THREE.Vector3Tuple };
type Size = readonly [number, number, number];
export type Backline = { pieces: Piece[]; marks: Mark[] };

const disc = (slot: string, r: number, len: number, axis: "y" | "z", at: THREE.Vector3Tuple, seg = 10): Piece =>
  loft(slot, [R(-len / 2, r), R(len / 2, r)], { seg, m: axis === "y" ? new THREE.Matrix4().makeTranslation(...at) : along("z", at) });

/** Rubber feet under the four corners and metal corner caps on the eight. */
function corners(w: number, h: number, d: number, cap: number): Piece[] {
  const out: Piece[] = [];
  for (const x of [-1, 1]) for (const z of [-1, 1]) {
    out.push(disc("rubber", 0.014, 0.012, "y", [x * (w / 2 - 0.04), 0.006, z * (d / 2 - 0.04)], 8));
    for (const y of [0.012 + cap / 2, h - cap / 2]) out.push(box("metal", [cap, cap, cap], [x * (w / 2 - cap / 2 + 0.002), y, z * (d / 2 - cap / 2 + 0.002)], { bevel: 0.004 }));
  }
  return out;
}

/** A strap handle across the top: two end caps and a leather strap bowed up between them. */
function strap(y: number, span: number): Piece[] {
  return [
    box("metal", [0.03, 0.01, 0.045], [-span / 2, y + 0.005, 0]),
    box("metal", [0.03, 0.01, 0.045], [span / 2, y + 0.005, 0]),
    box("rubber", [span, 0.012, 0.032], [0, y + 0.022, 0], { bevel: 0.005 }),
  ];
}

/** The bass combo: a closed tolex box, its control strip across the top of the front, the black grille cloth over the
 * two 10" below it in a 25 mm tolex frame, a plain badge plate on the cloth, corner caps and a strap on top. */
export function bassCombo([w, h, d]: Size): Backline {
  const lift = 0.012, body = h - lift, f = d / 2, panelH = 0.075, pieces: Piece[] = [];
  pieces.push(box("tolex", [w - 0.004, body, d - 0.004], [0, lift + body / 2, 0], { bevel: 0.012 }));
  // the control strip: a dark plate, eleven knobs, an input jack at the left and a power light at the right
  const py = h - 0.02 - panelH / 2;
  pieces.push(box("panel", [w - 0.05, panelH, 0.006], [0, py, f]));
  for (let i = 0; i < 11; i++) pieces.push(disc("knob", 0.009, 0.016, "z", [-w * 0.33 + i * w * 0.06, py, f + 0.008], 8));
  pieces.push(disc("chrome", 0.007, 0.006, "z", [-w * 0.42, py, f + 0.004], 8));
  pieces.push(disc("light", 0.004, 0.006, "z", [w * 0.43, py, f + 0.004], 6));
  // the grille: cloth over the speakers in a tolex frame, a white piping round it
  const gh = body - panelH - 0.065, gy = lift + 0.025 + gh / 2;
  pieces.push(box("grille", [w - 0.05, gh, 0.004], [0, gy, f + 0.001]));
  pieces.push(box("badge", [w * 0.28, 0.03, 0.003], [0, gy + gh / 2 - 0.05, f + 0.004]));
  // the back: a ported panel with the power inlet and the speaker plate
  pieces.push(box("panel", [w - 0.06, body - 0.06, 0.004], [0, lift + body / 2, -f - 0.001]));
  for (const x of [-1, 1]) pieces.push(disc("rubber", 0.03, 0.006, "z", [x * w * 0.25, lift + 0.09, -f - 0.003], 12));
  pieces.push(box("chrome", [0.06, 0.03, 0.004], [w * 0.2, h - 0.12, -f - 0.003]));
  pieces.push(...corners(w, h, d, 0.04), ...strap(h, 0.16));
  return { pieces, marks: [{ name: "grab", at: [0, h + 0.03, 0], out: [0, 1, 0] }] };
}

/** The guitar combo: a tolex box, the cloth across the front with the 12" behind it, the chrome control panel set in
 * the top at the back with its pointer knobs standing up, an open back below a closed strip, corner caps and a strap. */
export function guitarCombo([w, h, d]: Size): Backline {
  const lift = 0.012, body = h - lift, f = d / 2, pieces: Piece[] = [];
  // the shell: sides, a bottom and a top, open at the back below a strip, with a dark inside
  pieces.push(box("tolex", [w - 0.004, body, d - 0.004], [0, lift + body / 2, 0], { bevel: 0.01 }));
  // the cloth: a 30 mm tolex frame round it, a thin pale piping inside that, a badge plate low on the left
  const gh = body - 0.12, gy = lift + 0.03 + gh / 2;
  pieces.push(box("badge", [w - 0.056, gh + 0.006, 0.002], [0, gy, f]));
  pieces.push(box("grille", [w - 0.06, gh, 0.004], [0, gy, f + 0.001]));
  pieces.push(box("badge", [0.08, 0.018, 0.003], [-w * 0.3, lift + 0.06, f + 0.004]));
  // the control panel: chrome, set into the top's back edge, nine pointer knobs, the input jacks at the left, a jewel light
  const top = h, pz = -f + 0.045;
  pieces.push(box("chrome", [w - 0.06, 0.004, 0.06], [0, top + 0.001, pz]));
  for (let i = 0; i < 9; i++) pieces.push(disc("knob", 0.009, 0.02, "y", [-w * 0.3 + i * w * 0.07, top + 0.012, pz], 8));
  for (const x of [-0.4, -0.35]) pieces.push(disc("metal", 0.007, 0.006, "y", [w * x, top + 0.004, pz], 8));
  pieces.push(disc("light", 0.006, 0.008, "y", [w * 0.42, top + 0.005, pz], 8));
  // the back: a closed strip under the panel and one at the foot, the open middle dark, the speaker's magnet in it
  pieces.push(box("panel", [w - 0.04, 0.09, 0.004], [0, h - 0.06, -f - 0.001]));
  pieces.push(box("panel", [w - 0.04, 0.06, 0.004], [0, lift + 0.04, -f - 0.001]));
  pieces.push(box("rubber", [w - 0.04, body - 0.17, 0.002], [0, lift + 0.07 + (body - 0.17) / 2, -f + 0.008]));
  pieces.push(disc("metal", 0.05, 0.05, "z", [0, gy, -f + 0.045], 12));
  pieces.push(...corners(w, h, d, 0.03), ...strap(h, 0.14));
  return { pieces, marks: [{ name: "grab", at: [0, h + 0.03, 0], out: [0, 1, 0] }] };
}

/** The slots of gear.ts's look the kit borrows, so it sits in a venue's light with the rest of the gear. */
export type KitLook = { chrome: THREE.Material; metal: THREE.Material; rubber: THREE.Material; tolex: THREE.Material; grille: THREE.Material };

/** The drum kit set up as a band brings it: drums.ts's kit (phone quality: it is one prop on a stage) and its throne
 * at the drummer's seat, turned so the kick's front head faces +z, centred on its footprint, a grab over the kick. */
export function backlineKit(look: KitLook): THREE.Group {
  const kit = drumKit({ quality: "low", studio: false, look: { chrome: look.chrome, steel: look.metal, rubber: look.rubber, vinyl: look.tolex, fabric: look.grille } });
  const turned = new THREE.Group();
  kit.throne.position.set(0, 0, 0.65);
  turned.add(kit.group, kit.throne);
  turned.rotation.y = Math.PI;
  turned.updateMatrixWorld(true);
  const b = new THREE.Box3().setFromObject(turned), c = b.getCenter(new THREE.Vector3());
  turned.position.set(-c.x, 0, -c.z);
  const g = new THREE.Group();
  g.add(turned);
  const grab = new THREE.Object3D();
  grab.name = "grab";
  grab.position.set(-c.x, 0.65, 0.2 - c.z);
  grab.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 1, 0));
  g.add(grab);
  return g;
}

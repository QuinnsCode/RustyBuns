// People in the player's own style. The player (bearer.ts, dressed by bearer-dress.ts) sets how everybody in this game is
// drawn, so a person here is that same figure in other clothes, refitted onto the shared human's bones: whatever moves the
// person (people.ts, a habit in road-people.ts) moves this one just the same.
//
// WHAT MAKES THE STYLE, for whoever draws the next person:
//  - Proportions: a loose beanpole. Long thin legs and arms, a short trunk, a head held a little forward. Fat, small or tall
//    changes the trunk and the bones' lengths; wrists, knees and neck stay thin.
//  - Below the knee it flares: bell-bottoms over big shoes with thick pale soles. Big mitten hands.
//  - Hair is one big mop of thick locks, wider than the face, in two tones of one colour. It is the first thing you know them by.
//  - Clothes stand off the body like stiff cloth: a swollen top, gathered at the waist, with a skirt that hangs in five to seven folds.
//  - Colours are flat and strong: one bright coat, one darker trouser, one odd piece. No patterns, no shine. Cloth keeps a tenth
//    of its colour in the dark, so nobody is a black shape at night.
//  - One big thing you can read from thirty metres: a pack, a moustache, a hat. Straps and buttons are thick, or left out.
//  - The face is the player's: in shadow, two small ember eyes. (Until the owner picks, `?faces=plain` gives other people a face
//    you can read: one skin colour, white eyes with a black bead, a big nose, thick brows, a short line for a mouth.)
import * as THREE from "three";
import { BONES, type BoneName, type Human } from "@rustybuns/models/human";
import { cloth, sew, skirt, smooth, spine, type Bone, type Paint, type Piece, type Rack, type Suit, type Weights } from "./bearer-dress.ts";

export const STORIES = ["photo", "pedlar", "level", "delve"] as const;
export type Story = (typeof STORIES)[number];
/** What is being tried on: `?faces=old`, `shadow` or `plain`. */
const asked = typeof location === "undefined" ? null : new URLSearchParams(location.search).get("faces");
export const FACES: "old" | "shadow" | "plain" = asked === "old" || asked === "plain" ? asked : "shadow";

const HEAD: Bone = "Head", CROWN: [number, number, number] = [0.005, 1.88, 0.15];
const lathe = (pts: [number, number][]) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), 28);
const lump = (w: number, h: number, d: number) => { const g = new THREE.SphereGeometry(1, 18, 14), p = g.getAttribute("position"), q = (v: number) => Math.sign(v) * Math.abs(v) ** 0.45; for (let i = 0; i < p.count; i++) p.setXYZ(i, q(p.getX(i)) * w, q(p.getY(i)) * h, q(p.getZ(i)) * d); return g; };
const ball = (r: Rack, rad: number, paint: Paint, on: Bone | ((p: THREE.Vector3) => Weights), at: [number, number, number], size: [number, number, number] = [1, 1, 1]) => r.add(new THREE.SphereGeometry(rad, 12, 9), paint, on, { at, size });
/** Hair under a hat: what would come through its crown is pressed down. */
/** The player's fringe hangs into their eyes; other people's stops above them, and only the Captain keeps the tuft on the chin. */
const trimmed = (q: THREE.Vector3, piece: Piece, beard: boolean) => { if (piece === "tuft" && q.z > 0.19) q.y += 0.024; if (piece === "chin" && !beard) q.set(0.005, 1.72, 0.17); };
const pressed = (top: number) => (q: THREE.Vector3, _: THREE.Vector3, piece: Piece) => { if ((piece === "mop" || piece === "tuft") && q.y > top) q.y = top + (q.y - top) * 0.15; };

interface Person extends Suit {
  skin: number; brow: number;
  /** How thick the trunk is, and the arms and legs, against the player's; and the head's size. */
  trunk?: number; limb?: number; head?: number;
}
const PEOPLE: Record<Story, Person> = {
  /** A teal smock, a white mop under a flat cap, a red bag of film. */
  photo: { coat: 0x2f8f8a, trousers: 0x5e3350, boots: 0x3a2a24, sole: 0xe8e0cc, hair: 0xb4aca4, hairTip: 0xe6e0d8, gloves: 0x2e2a2c, face: 0x0c0a10, thick: 0.024, skin: 0x754730, brow: 0xcfc8c0, move: pressed(1.87),
    kit(r) {
      skirt(r, (p) => ({ hex: p.y < 0.83 ? 0x226c68 : 0x2f8f8a }), { hem: 0.79, wide: 0.22, folds: 6 });
      r.add(lathe([[0.13, 0], [0.175, 0.025], [0.17, 0.055], [0.1, 0.075], [0, 0.08]]), { hex: 0xd8a02c }, HEAD, { at: CROWN, turn: [0.14, 0, 0], size: [1, 1, 1.08] });
      r.add(new THREE.CylinderGeometry(0.15, 0.16, 0.016, 20, 1, false, -1, 2), { hex: 0xa87818 }, HEAD, { at: [0.005, 1.872, 0.205], turn: [0.25, 0, 0] });
      r.strap([[0.12, 1.5, 0.03], [0.09, 1.44, -0.1], [0, 1.3, -0.128], [-0.11, 1.16, -0.1], [-0.19, 1.04, -0.02]], 0.014, { hex: 0x4a2c1c }, spine);
      r.strap([[0.12, 1.5, 0.03], [0.09, 1.42, 0.13], [0, 1.3, 0.155], [-0.11, 1.16, 0.15], [-0.19, 1.04, 0.08]], 0.014, { hex: 0x4a2c1c }, spine);
      r.add(lump(0.06, 0.1, 0.13), { hex: 0xb8382a }, "Hips", { at: [-0.25, 0.95, 0.03], turn: [0, 0.1, -0.1] });
      r.add(lump(0.066, 0.045, 0.136), { hex: 0x86261c }, "Hips", { at: [-0.255, 1.02, 0.03], turn: [0, 0.1, -0.1] });
    } },
  /** A plum coat to the knee, a wide straw hat, and a pack taller than their head with pans on it. */
  pedlar: { coat: 0x96468a, trousers: 0x4d6a34, boots: 0x6a3a20, sole: 0xd8ccb0, hair: 0x4a2c1c, hairTip: 0x7a4c2c, gloves: 0x2c2226, face: 0x0c0a10, thick: 0.026, skin: 0x7c4c30, brow: 0x24140c, move: pressed(1.86),
    kit(r) {
      skirt(r, (p) => ({ hex: p.y < 0.68 ? 0x6c2f64 : 0x96468a }), { hem: 0.63, wide: 0.27, gap: 0.35, folds: 7 });
      r.add(lathe([[0.3, -0.03], [0.29, -0.012], [0.15, 0.012], [0.135, 0.02], [0.125, 0.13], [0.07, 0.165], [0, 0.16]]), { hex: 0xe0b85c }, HEAD, { at: CROWN, turn: [-0.06, 0, 0.05] });
      r.add(lathe([[0.139, 0.02], [0.135, 0.062]]), { hex: 0xc8402e }, HEAD, { at: CROWN, turn: [-0.06, 0, 0.05] });
      const back = (): Weights => [["Spine", 0.6], ["Spine01", 0.4]], tan: Paint = { hex: 0xb87c38 }, dark: Paint = { hex: 0x7a4c20 };
      r.add(lump(0.2, 0.27, 0.12), tan, back, { at: [0, 1.33, -0.235], turn: [0.08, 0, 0] }); r.add(lump(0.21, 0.06, 0.135), dark, back, { at: [0, 1.6, -0.215], turn: [0.1, 0, 0] });
      for (const [y, hex, len] of [[1.71, 0x3a7a9a, 0.5], [1.82, 0xc8402e, 0.4]] as const) r.add(new THREE.CylinderGeometry(0.06, 0.06, len, 14).rotateZ(Math.PI / 2), { hex }, back, { at: [0, y, -0.215] });
      for (const s of [-1, 1]) { r.strap([[s * 0.11, 1.88, -0.21], [s * 0.11, 1.8, -0.29], [s * 0.11, 1.5, -0.365], [s * 0.11, 1.15, -0.35]], 0.011, dark, back); r.strap([[s * 0.1, 1.5, -0.12], [s * 0.115, 1.56, 0], [s * 0.115, 1.48, 0.13], [s * 0.125, 1.32, 0.165], [s * 0.15, 1.18, 0.04], [s * 0.13, 1.12, -0.13]], 0.017, dark, spine); }
      r.add(lathe([[0, 0], [0.085, 0], [0.1, 0.05]]), { hex: 0xc4ccd0 }, back, { at: [0.225, 1.3, -0.25], turn: [0, 0, -1.4] }); r.strap([[0.24, 1.38, -0.25], [0.24, 1.54, -0.25]], 0.01, { hex: 0x5a5450 }, back);
      r.add(new THREE.CylinderGeometry(0.06, 0.075, 0.13, 14), { hex: 0xc86a2c }, back, { at: [-0.25, 1.24, -0.25] });
    } },
  /** The tallest: a sea-blue coat with brass buttons, a captain's cap, and the moustache. */
  level: { coat: 0x1f6f8c, trousers: 0xe4d8ba, boots: 0x2a221e, sole: 0xcfc3a6, hair: 0x3a2216, hairTip: 0x6a4026, gloves: 0x241c1c, face: 0x0c0a10, thick: 0.02, skin: 0xb0744c, brow: 0x2a1810, limb: 1, trunk: 0.98, move: pressed(1.85),
    kit(r) {
      skirt(r, (p) => ({ hex: p.y < 0.6 ? 0x154e64 : 0x1f6f8c }), { hem: 0.55, wide: 0.29, gap: 0.45, folds: 7 });
      for (const s of [-1, 1]) for (let i = 0; i < 4; i++) ball(r, 0.018, { hex: 0xf0c04a }, spine, [s * (0.05 + i * 0.008), 1.19 + i * 0.075, 0.163 - Math.abs(i - 1.3) * 0.006], [1, 1, 0.6]);
      r.add(new THREE.TorusGeometry(0.092, 0.03, 8, 20).rotateX(Math.PI / 2), { hex: 0x1a5a72 }, () => [["Spine", 0.7], ["neck", 0.3]], { at: [0, 1.56, 0.03], turn: [0.3, 0, 0], size: [1, 1.5, 1] });
      r.add(lathe([[0.138, 0], [0.142, 0.045]]), { hex: 0x16242e }, HEAD, { at: CROWN, turn: [-0.1, 0, 0] });
      r.add(lathe([[0.142, 0.045], [0.2, 0.09], [0.19, 0.12], [0, 0.135]]), { hex: 0xf4eedc }, HEAD, { at: CROWN, turn: [-0.1, 0, 0] });
      r.add(new THREE.CylinderGeometry(0.17, 0.178, 0.014, 20, 1, false, -1.05, 2.1), { hex: 0x10181e }, HEAD, { at: [0.005, 1.885, 0.19], turn: [0.38, 0, 0] });
      ball(r, 0.03, { hex: 0xf0c04a }, HEAD, [0.005, 1.92, 0.3], [1, 1, 0.4]);
      // you could hang two coats on it
      for (const s of [-1, 1]) for (let i = 0; i < 16; i++) { const u = i / 15, x = s * (0.012 + u * 0.14), y = 1.672 - Math.sin(u * 2.4) * 0.03 + u ** 3 * 0.1; ball(r, 0.03 * (1 - u * 0.6), { hex: i % 3 ? 0x4a2c1a : 0x3a2216 }, HEAD, [x, y, 0.29 - u * u * 0.09], [1.15, 1, 0.8]); }
    } },
  /** Small and round: a cream field coat, white hair in all directions, round glasses, the Earth on a string. */
  delve: { coat: 0xe6c876, trousers: 0x7a4630, boots: 0xa83a28, sole: 0xe8e0cc, hair: 0xdedad0, hairTip: 0xffffff, gloves: 0x3a2a26, face: 0x0c0a10, thick: 0.03, skin: 0xeab08c, brow: 0xe8e4da, trunk: 1.28, head: 1.12,
    move(q, w, piece, bone) {
      if (piece === "mop") { const a = Math.atan2(q.x, q.z - 0.14), spike = Math.max(0, Math.sin(a * 6 + 1) * 0.6 + Math.sin(a * 3 + q.y * 30) * 0.6), front = smooth(0.2, 0.26, q.z); if (q.y < 1.74) q.y = 1.74 - (1.74 - q.y) * 0.45; const out = (0.03 + 0.1 * spike) * (1 - 0.8 * front); q.x += Math.sin(a) * out; q.z += Math.cos(a) * out * 0.8; q.y += out * (0.5 + smooth(1.75, 1.95, q.y)); }
      else if (piece === "trunk" && /Spine|Hips/.test(bone)) q.addScaledVector(w, 0.075 * Math.exp(-(((q.y - 1.16) / 0.13) ** 2)));
    },
    kit(r) {
      skirt(r, (p) => ({ hex: p.y < 0.78 ? 0xb8964a : 0xe6c876 }), { hem: 0.73, wide: 0.29, gap: 0.2, folds: 6, top: 0.225 });
      r.add(new THREE.TorusGeometry(0.222, 0.02, 7, 32).rotateX(Math.PI / 2), { hex: 0x6a3a22 }, spine, { at: [0, 1.12, 0.055], size: [1.02, 1.3, 0.9] }); r.add(new THREE.BoxGeometry(0.075, 0.07, 0.03), { hex: 0xf0c04a }, spine, { at: [0, 1.12, 0.268] });
      for (const s of [-1, 1]) { r.add(new THREE.TorusGeometry(0.044, 0.008, 7, 20), { hex: 0x3a2418 }, HEAD, { at: [0.005 + s * 0.05, 1.768, 0.292] }); r.strap([[0.1 * s, 1.775, 0.28], [0.115 * s, 1.78, 0.18]], 0.006, { hex: 0x3a2418 }, HEAD); }
      r.strap([[-0.02, 1.775, 0.297], [0.03, 1.775, 0.297]], 0.006, { hex: 0x3a2418 }, HEAD);
      for (const s of [-1, 1]) r.strap([[s * 0.085, 1.54, 0.09], [s * 0.06, 1.42, 0.17], [0, 1.33, 0.2]], 0.008, { hex: 0x5a3420 }, spine);
      ball(r, 0.045, { hex: 0x3f9a78 }, spine, [0, 1.3, 0.215]); r.add(new THREE.TorusGeometry(0.047, 0.007, 6, 20), { hex: 0xf0c04a }, spine, { at: [0, 1.3, 0.215], turn: [0, 0.4, 0] });
    } },
};
/** The face: two embers in the dark, or a few plain shapes. */
function face(r: Rack, p: Person, plain: boolean) {
  for (const s of [-1, 1]) {
    if (!plain) { ball(r, 0.0145, { hex: 0xff8a3a, lit: 1.6 }, HEAD, [0.005 + s * 0.033, 1.76, 0.272]); continue; }
    ball(r, 0.021, { hex: 0xf6f0e4 }, HEAD, [0.005 + s * 0.042, 1.765, 0.266], [1, 1.2, 0.6]); ball(r, 0.0125, { hex: 0x1a1210 }, HEAD, [0.005 + s * 0.04, 1.764, 0.276], [1, 1.2, 0.6]);
    r.strap([[0.005 + s * 0.018, 1.806, 0.274], [0.005 + s * 0.046, 1.815, 0.268], [0.005 + s * 0.074, 1.802, 0.248]], 0.0095, { hex: p.brow }, HEAD);
  }
  if (!plain) return;
  const warm = new THREE.Color(p.skin).lerp(new THREE.Color(0xd8503a), 0.28).getHex();
  ball(r, 0.03, { hex: warm }, HEAD, [0.005, 1.722, 0.288], [0.85, 1.1, 1.15]);
  r.strap([[-0.03, 1.66, 0.262], [0.005, 1.652, 0.27], [0.04, 1.664, 0.262]], 0.0065, { hex: new THREE.Color(p.skin).multiplyScalar(0.45).getHex() }, HEAD);
}

// --- onto the shared human's bones ---------------------------------------------------------------------------------------
const TO: Record<string, BoneName> = { Hips: "hips", Spine02: "spine", Spine01: "chest", Spine: "chest", neck: "neck", Head: "head" };
for (const [S, s] of [["Left", "L"], ["Right", "R"]] as const) Object.assign(TO, { [`${S}Shoulder`]: "chest", [`${S}Arm`]: `arm${s}`, [`${S}ForeArm`]: `fore${s}`, [`${S}Hand`]: `hand${s}`, [`${S}UpLeg`]: `thigh${s}`, [`${S}Leg`]: `shin${s}`, [`${S}Foot`]: `foot${s}`, [`${S}ToeBase`]: `foot${s}` });
/** What people.ts makes a head, a hand and a foot bigger by. */
const GROWN: Partial<Record<BoneName, number>> = { head: 1.24, handL: 1.18, handR: 1.18, footL: 1.12, footR: 1.12 };
const cuts = new Map<string, THREE.BufferGeometry>();

/** `who` as a body for `h`: the player's figure in their clothes, each limb laid along that bone of theirs. */
export function storyBody(rest: THREE.Object3D, who: Story, h: Human): THREE.BufferGeometry | undefined {
  const key = `${who}:${FACES}`, old = cuts.get(key); if (old) return old;
  const p = PEOPLE[who], plain = FACES === "plain", made = sew(rest, { ...p, face: plain ? p.skin : p.face, gloves: plain ? p.skin : p.gloves, cuff: new THREE.Color(p.coat).multiplyScalar(0.6).getHex(), move(q, w, piece, bone) { p.move?.(q, w, piece, bone); trimmed(q, piece, who === "level"); }, kit(r) { p.kit(r); face(r, p, plain); } });
  if (!made) return;
  const { rack, bones } = made, from = new Map(bones.map((b) => [b.name, b.getWorldPosition(new THREE.Vector3())])), m = new THREE.Matrix4();
  const to = new Map(BONES.map((n, i) => [n, new THREE.Vector3().setFromMatrixPosition(m.copy(h.mesh.skeleton.boneInverses[i]!).invert())])), at = (n: BoneName) => to.get(n)!, was = (n: string) => from.get(n)!;
  const wide = p.trunk ?? 1, thin = p.limb ?? 1, big = (p.head ?? 1) * 1.08, sx = (at("armL").x / was("LeftArm").x);
  // the trunk goes by height: hip to hip, shoulder to shoulder, neck to neck
  const marks: [number, number, number, number][] = [[was("LeftUpLeg").y, at("thighL").y, 0.07, at("hips").z], [was("LeftArm").y, at("armL").y, 0.02, at("chest").z], [was("neck").y, at("neck").y, 0.04, at("neck").z], [was("Head").y, at("head").y, 0.08, at("head").z]];
  const trunk = (v: THREE.Vector3) => { let i = 0; while (i < marks.length - 2 && v.y > marks[i + 1]![0]) i++; const [a, A, za, ZA] = marks[i]!, [b, B, zb, ZB] = marks[i + 1]!, k = (v.y - a) / (b - a), kz = Math.min(1, Math.max(0, k)); return v.set(v.x * mixed(sx, wide, v.y), A + (B - A) * k, (v.z - (za + (zb - za) * kz)) * wide + ZA + (ZB - ZA) * kz); };
  const mixed = (s: number, w: number, y: number) => { const k = smooth(1.2, 1.42, y); return w * (1 - k) + s * k; };
  const limb = (a: string, b: string, A: BoneName, B: BoneName, thick: number) => {
    const p0 = was(a), d0 = was(b).clone().sub(p0), P0 = at(A), D = at(B).clone().sub(P0), len = D.length() / d0.length(), q = new THREE.Quaternion().setFromUnitVectors(d0.clone().normalize(), D.clone().normalize()), dir = d0.clone().normalize(), t = new THREE.Vector3();
    return (v: THREE.Vector3) => { v.sub(p0); const along = v.dot(dir); t.copy(dir).multiplyScalar(along); v.sub(t).multiplyScalar(thick).addScaledVector(dir, along * len).applyQuaternion(q); return v.add(P0); };
  };
  const way: Record<string, (v: THREE.Vector3) => THREE.Vector3> = {};
  for (const n of ["Hips", "Spine02", "Spine01", "Spine", "neck", "LeftShoulder", "RightShoulder"]) way[n] = trunk;
  const skull = new THREE.Vector3(0.005, was("Head").y, 0.17);
  way.Head = (v) => v.sub(skull).multiplyScalar(big / GROWN.head!).add(at("head")).add(new THREE.Vector3(0, -0.01, 0.022));
  for (const [S, s] of [["Left", "L"], ["Right", "R"]] as const) {
    way[`${S}Arm`] = limb(`${S}Arm`, `${S}ForeArm`, `arm${s}`, `fore${s}`, thin); way[`${S}ForeArm`] = limb(`${S}ForeArm`, `${S}Hand`, `fore${s}`, `hand${s}`, thin);
    const turn = new THREE.Quaternion().setFromUnitVectors(was(`${S}Hand`).clone().sub(was(`${S}ForeArm`)).normalize(), at(`hand${s}`).clone().sub(at(`fore${s}`)).normalize()), wrist = was(`${S}Hand`);
    way[`${S}Hand`] = (v) => v.sub(wrist).multiplyScalar(1 / GROWN[`hand${s}`]!).applyQuaternion(turn).add(at(`hand${s}`));
    way[`${S}UpLeg`] = limb(`${S}UpLeg`, `${S}Leg`, `thigh${s}`, `shin${s}`, thin); way[`${S}Leg`] = limb(`${S}Leg`, `${S}Foot`, `shin${s}`, `foot${s}`, thin);
    const ankle = was(`${S}Foot`), foot = at(`foot${s}`), low = foot.y / ankle.y / GROWN[`foot${s}`]!;
    way[`${S}Foot`] = way[`${S}ToeBase`] = (v) => v.sub(ankle).set(v.x / GROWN[`foot${s}`]!, v.y * low, v.z / GROWN[`foot${s}`]!).add(foot);
  }
  const g = rack.geometry(), pos = g.getAttribute("position"), nor = g.getAttribute("normal"), si = g.getAttribute("skinIndex"), sw = g.getAttribute("skinWeight"), names = bones.map((b) => b.name), v = new THREE.Vector3(), n = new THREE.Vector3(), t = new THREE.Vector3(), sum = new THREE.Vector3(), tip = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i); n.fromBufferAttribute(nor, i); sum.set(0, 0, 0); tip.set(0, 0, 0);
    const on = new Map<number, number>();
    for (let j = 0; j < 4; j++) {
      const w = sw.getComponent(i, j); if (w <= 0) continue;
      const name = names[si.getComponent(i, j)]!, go = way[name] ?? way.Head!, b = BONES.indexOf(TO[name] ?? "head");
      sum.addScaledVector(go(t.copy(v)), w); tip.addScaledVector(go(t.copy(v).addScaledVector(n, 2e-3)), w); on.set(b, (on.get(b) ?? 0) + w);
    }
    pos.setXYZ(i, sum.x, sum.y, sum.z); tip.sub(sum).normalize(); nor.setXYZ(i, tip.x, tip.y, tip.z);
    const all = [...on]; for (let j = 0; j < 4; j++) { si.setComponent(i, j, all[j]?.[0] ?? 0); sw.setComponent(i, j, all[j]?.[1] ?? 0); }
  }
  cuts.set(key, g);
  return g;
}
export const storyCloth = () => cloth({ hex: 0xffffff, room: false });

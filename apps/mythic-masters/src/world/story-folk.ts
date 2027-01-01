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
//  - The player's own face stays in shadow. Everybody else's you can read: one skin colour, white eyes with a black bead, a big
//    nose, thick brows, a short line for a mouth.
// Their clothes are in road-clothes.ts.
import * as THREE from "three";
import { BONES, type BoneName, type Human } from "@rustybuns/models/human";
import { apart, cloth, sew, smooth, type Piece, type Rack } from "./bearer-dress.ts";
import { ball, HEAD, type Person, type Story } from "./road-clothes.ts";

/** The player's fringe hangs into their eyes; other people's stops above them, and only a beard keeps the tuft on the chin. */
const trimmed = (q: THREE.Vector3, piece: Piece, beard?: boolean) => { if (piece === "tuft" && q.z > 0.19) q.y += 0.024; if (piece === "chin" && !beard) q.set(0.005, 1.72, 0.17); };
/** A few plain shapes, big enough to read from where you stand and talk. */
function face(r: Rack, p: Person) {
  const [wide, long, out] = p.nose ?? [1, 1, 1], up = p.smile ?? 0;
  for (const s of [-1, 1]) {
    ball(r, 0.021, { hex: 0xf6f0e4 }, HEAD, [0.005 + s * 0.042, 1.765, 0.266], [1, 1.2, 0.6]); ball(r, 0.0125, { hex: 0x1a1210 }, HEAD, [0.005 + s * 0.04, 1.764, 0.276], [1, 1.2, 0.6]);
    if (p.lids) ball(r, 0.0235, { hex: new THREE.Color(p.skin).multiplyScalar(0.8).getHex() }, HEAD, [0.005 + s * 0.042, 1.779, 0.267], [1.05, 0.75, 0.75]);
    else r.strap([[0.005 + s * 0.018, 1.806, 0.274], [0.005 + s * 0.046, 1.815, 0.268], [0.005 + s * 0.074, 1.802, 0.248]], 0.0095, { hex: p.brow }, HEAD);
  }
  ball(r, 0.03, { hex: new THREE.Color(p.skin).lerp(new THREE.Color(0xd8503a), p.lids ? 0.08 : 0.28).getHex() }, HEAD, [0.005, 1.722, 0.288], [0.85 * wide, 1.1 * long, 1.15 * out]);
  r.strap([[-0.03, 1.66 + up, 0.262 + Math.abs(up) * 0.8], [0.005, 1.652, 0.27 + Math.abs(up) * 0.4], [0.04, 1.664 + up, 0.262 + Math.abs(up) * 0.8]], 0.0065, { hex: new THREE.Color(p.skin).multiplyScalar(0.45).getHex() }, HEAD);
}

// --- onto the shared human's bones ---------------------------------------------------------------------------------------
const TO: Record<string, BoneName> = { Hips: "hips", Spine02: "spine", Spine01: "chest", Spine: "chest", neck: "neck", Head: "head" };
for (const [S, s] of [["Left", "L"], ["Right", "R"]] as const) Object.assign(TO, { [`${S}Shoulder`]: "chest", [`${S}Arm`]: `arm${s}`, [`${S}ForeArm`]: `fore${s}`, [`${S}Hand`]: `hand${s}`, [`${S}UpLeg`]: `thigh${s}`, [`${S}Leg`]: `shin${s}`, [`${S}Foot`]: `foot${s}`, [`${S}ToeBase`]: `foot${s}` });
/** What people.ts makes a head, a hand and a foot bigger by. */
const GROWN: Partial<Record<BoneName, number>> = { head: 1.24, handL: 1.18, handR: 1.18, footL: 1.12, footR: 1.12 };
const cuts = new Map<string, THREE.BufferGeometry>();

/** Somebody as a body for `h`: the player's figure in their clothes, each limb laid along that bone of theirs. Stops often, so it can be spread over frames. */
function* cut(rest: THREE.Object3D, { key, person: p }: Story, h: Human): Generator<undefined, void> {
  apart(rest); yield;
  const made = sew(rest, { ...p, face: p.skin, gloves: p.skin, cuff: new THREE.Color(p.coat).multiplyScalar(0.6).getHex(), move(q, w, piece, bone) { p.move?.(q, w, piece, bone); trimmed(q, piece, p.beard); }, kit() {} });
  if (!made) return;
  yield; p.kit(made.rack); yield; face(made.rack, p);
  const { rack, bones } = made, from = new Map(bones.map((b) => [b.name, b.getWorldPosition(new THREE.Vector3())])), m = new THREE.Matrix4();
  const to = new Map(BONES.map((n, i) => [n, new THREE.Vector3().setFromMatrixPosition(m.copy(h.mesh.skeleton.boneInverses[i]!).invert())])), at = (n: BoneName) => to.get(n)!, was = (n: string) => from.get(n)!;
  const wide = p.trunk ?? 1, big = (p.head ?? 1) * 1.08, sx = (at("armL").x / was("LeftArm").x);
  // the trunk goes by height: hip to hip, shoulder to shoulder, neck to neck
  const marks: [number, number, number, number][] = [[was("LeftUpLeg").y, at("thighL").y, 0.07, at("hips").z], [was("LeftArm").y, at("armL").y, 0.02, at("chest").z], [was("neck").y, at("neck").y, 0.04, at("neck").z], [was("Head").y, at("head").y, 0.08, at("head").z]];
  const trunk = (v: THREE.Vector3) => { let i = 0; while (i < marks.length - 2 && v.y > marks[i + 1]![0]) i++; const [a, A, za, ZA] = marks[i]!, [b, B, zb, ZB] = marks[i + 1]!, k = (v.y - a) / (b - a), kz = Math.min(1, Math.max(0, k)); return v.set(v.x * mixed(sx, wide, v.y), A + (B - A) * k, (v.z - (za + (zb - za) * kz)) * wide + ZA + (ZB - ZA) * kz); };
  const mixed = (s: number, w: number, y: number) => { const k = smooth(1.2, 1.42, y); return w * (1 - k) + s * k; };
  const limb = (a: string, b: string, A: BoneName, B: BoneName) => {
    const p0 = was(a), d0 = was(b).clone().sub(p0), P0 = at(A), D = at(B).clone().sub(P0), len = D.length() / d0.length(), q = new THREE.Quaternion().setFromUnitVectors(d0.clone().normalize(), D.clone().normalize()), dir = d0.clone().normalize(), t = new THREE.Vector3();
    return (v: THREE.Vector3) => { v.sub(p0); const along = v.dot(dir); t.copy(dir).multiplyScalar(along); v.sub(t).addScaledVector(dir, along * len).applyQuaternion(q); return v.add(P0); };
  };
  const way: Record<string, (v: THREE.Vector3) => THREE.Vector3> = {};
  for (const n of ["Hips", "Spine02", "Spine01", "Spine", "neck", "LeftShoulder", "RightShoulder"]) way[n] = trunk;
  const skull = new THREE.Vector3(0.005, was("Head").y, 0.17);
  way.Head = (v) => v.sub(skull).multiplyScalar(big / GROWN.head!).add(at("head")).add(new THREE.Vector3(0, -0.01, 0.022));
  for (const [S, s] of [["Left", "L"], ["Right", "R"]] as const) {
    way[`${S}Arm`] = limb(`${S}Arm`, `${S}ForeArm`, `arm${s}`, `fore${s}`); way[`${S}ForeArm`] = limb(`${S}ForeArm`, `${S}Hand`, `fore${s}`, `hand${s}`);
    const turn = new THREE.Quaternion().setFromUnitVectors(was(`${S}Hand`).clone().sub(was(`${S}ForeArm`)).normalize(), at(`hand${s}`).clone().sub(at(`fore${s}`)).normalize()), wrist = was(`${S}Hand`);
    way[`${S}Hand`] = (v) => v.sub(wrist).multiplyScalar(1 / GROWN[`hand${s}`]!).applyQuaternion(turn).add(at(`hand${s}`));
    way[`${S}UpLeg`] = limb(`${S}UpLeg`, `${S}Leg`, `thigh${s}`, `shin${s}`); way[`${S}Leg`] = limb(`${S}Leg`, `${S}Foot`, `shin${s}`, `foot${s}`);
    const ankle = was(`${S}Foot`), foot = at(`foot${s}`), low = foot.y / ankle.y / GROWN[`foot${s}`]!;
    way[`${S}Foot`] = way[`${S}ToeBase`] = (v) => v.sub(ankle).set(v.x / GROWN[`foot${s}`]!, v.y * low, v.z / GROWN[`foot${s}`]!).add(foot);
  }
  const g = rack.geometry(), pos = g.getAttribute("position"), nor = g.getAttribute("normal"), si = g.getAttribute("skinIndex"), sw = g.getAttribute("skinWeight"), names = bones.map((b) => b.name), v = new THREE.Vector3(), n = new THREE.Vector3(), t = new THREE.Vector3(), sum = new THREE.Vector3(), tip = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    if (i % 500 === 499) yield;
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
}
/** The body, made now if it isn't yet. */
export function storyBody(rest: THREE.Object3D, story: Story, h: Human): THREE.BufferGeometry | undefined {
  if (!cuts.has(story.key)) for (const _ of cut(rest, story, h));
  return cuts.get(story.key);
}
const making = new Map<string, Generator<undefined, void>>();
/** Works at it for a few milliseconds, once a frame; true when `storyBody` has it ready. */
export function storyMade(rest: THREE.Object3D, story: Story, h: () => Human): boolean {
  if (cuts.has(story.key)) return true;
  const g = making.get(story.key) ?? cut(rest, story, h()), until = performance.now() + 3; making.set(story.key, g);
  do if (g.next().done) { making.delete(story.key); return true; } while (performance.now() < until);
  return false;
}
export const storyCloth = () => cloth({ hex: 0xffffff, room: false });

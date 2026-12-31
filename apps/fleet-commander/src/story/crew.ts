// The cast, as people: each one the shared human (@rustybuns/models/human) in the heroic build their line in
// wardrobe.json names, wearing their uniform's cut and colours. What the human's own clothes lack (a long coat, a high
// collar, shoulder boards, the tab, the armband, a helmet, a hood) is hung on its bones here, so it moves with them.
import * as THREE from "three";
import { HEROES, human, measure, type BoneName, type Build, type Dims, type Human, type Palette } from "@rustybuns/models/human";
import { wear } from "./faces.ts";
import { gripOf, hold } from "./stances.ts";
import type { dressOf } from "./wardrobe.ts";

export type Dress = NonNullable<ReturnType<typeof dressOf>>;
type At = { x: number; y: number; z: number };

const shade = (c: string, k: number) => `#${new THREE.Color(c).multiplyScalar(k).getHexString()}`;
const cloth = (color: string, side: THREE.Side = THREE.FrontSide) => new THREE.MeshStandardMaterial({ color, roughness: 0.82, metalness: 0, side });
const metal = (color: string) => new THREE.MeshStandardMaterial({ color, roughness: 0.4, metalness: 0.35 });

/** Flight gear is padded; plates and an apron go over a plain shirt. */
const padded = (u: Dress["uniform"]) => u.kit && u.id.endsWith(".flight");

export const buildOf = ({ body }: Dress): Build => {
  const b: Build = HEROES[body.build];
  return { ...b, height: body.height ?? b.height, frame: body.frame ?? b.frame, bust: body.bust ?? b.bust };
};

function colours({ uniform: u, body }: Dress): Palette {
  const navy = u.side === "navy", c = u.body, legs = navy ? (u.coat ? "#1a1d26" : shade(c, 0.5)) : shade(c, 0.5), boot = navy ? "#14161b" : "#4a3222";
  return {
    skin: body.skin, lips: `#${new THREE.Color(body.skin).lerp(new THREE.Color("#8a2f2f"), 0.35).getHexString()}`, hair: body.hairColor, brow: shade(body.hairColor, 0.75),
    top: c, topDark: shade(c, 0.7), trim: u.mark, bottom: legs, bottomDark: shade(legs, 0.7), boot, bootDark: shade(boot, 0.7), sole: "#0d0d10",
    belt: navy ? "#14161b" : "#5a3b24", kit: "#2a2f38", metal: u.mark, hat: u.mark, hatDark: shade(u.mark, 0.6), band: shade(u.mark, 0.5),
  };
}

/** A sheet round the body, open at the front by `gap` radians at its hem and `shut` at its top: rings of [height, half-width, front, back]. */
function wrap(rings: [number, number, number, number][], gap: number, shut = gap, seg = 36): THREE.BufferGeometry {
  const pos: number[] = [], index: number[] = [];
  rings.forEach(([y, w, f, b], r) => {
    const open = shut + (gap - shut) * (r / (rings.length - 1));
    for (let i = 0; i <= seg; i++) {
      const a = Math.PI / 2 + open / 2 + (i / seg) * (Math.PI * 2 - open);
      pos.push(Math.cos(a) * w, y, (f + b) / 2 + (Math.sin(a) * (f - b)) / 2);
      if (r && i < seg) { const p = r * (seg + 1) + i, q = p - seg - 1; index.push(q, p, q + 1, q + 1, p, p + 1); }
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/** A band round the arm on `bone`, cut out of the sleeve itself between two heights and lifted off it, so it fits any arm. */
function sleeve(h: Human, bone: BoneName, y: number, half: number, lift: number): THREE.BufferGeometry {
  const g = h.mesh.geometry, pos = g.getAttribute("position"), nor = g.getAttribute("normal"), index = g.getIndex()!, out: number[] = [], soft: number[] = [];
  const on = g.getAttribute("skinIndex"), share = g.getAttribute("skinWeight"), arm = h.mesh.skeleton.bones.indexOf(h.bones[bone]);
  const held = (v: number) => (on.getX(v) === arm ? share.getX(v) : 0) + (on.getY(v) === arm ? share.getY(v) : 0) > 0.5;
  type P = [THREE.Vector3, THREE.Vector3];
  const cut = (poly: P[], level: number, up: number): P[] => poly.flatMap((a, i) => {
    const b = poly[(i + 1) % poly.length]!, da = (a[0].y - level) * up, db = (b[0].y - level) * up, keep: P[] = da >= 0 ? [a] : [];
    if (da >= 0 !== db >= 0) { const t = da / (da - db); keep.push([a[0].clone().lerp(b[0], t), a[1].clone().lerp(b[1], t)]); }
    return keep;
  });
  for (let i = 0; i < index.count; i += 3) {
    const three = [0, 1, 2].map((n) => index.getX(i + n));
    if (!three.every(held)) continue;
    let poly = three.map((v): P => [new THREE.Vector3().fromBufferAttribute(pos, v), new THREE.Vector3().fromBufferAttribute(nor, v)]);
    poly = cut(cut(poly, y - half, 1), y + half, -1);
    for (let n = 1; n + 1 < poly.length; n++) for (const [p, m] of [poly[0]!, poly[n]!, poly[n + 1]!]) { out.push(p.x + m.x * lift, p.y, p.z + m.z * lift); soft.push(m.x, m.y, m.z); }
  }
  const band = new THREE.BufferGeometry();
  band.setAttribute("position", new THREE.Float32BufferAttribute(out, 3));
  band.setAttribute("normal", new THREE.Float32BufferAttribute(soft, 3));
  return band;
}

/** Everything over the human's own clothes, placed on the body at rest and hung on the bone it moves with. */
function dressed(h: Human, d: Dims, dress: Dress): void {
  const { uniform: u, body } = dress, k = d.k, t = d.torso, navy = u.side === "navy";
  const hang = (bone: BoneName, geo: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0, name = "") => {
    const out = new THREE.Mesh(geo, m), j = d.joints[bone];
    out.position.set(x - j[0], y - j[1], z - j[2]);
    out.name = name;
    out.castShadow = true;
    h.bones[bone].add(out);
    return out;
  };
  const box = (w: number, hh: number, dd: number) => new THREE.BoxGeometry(w * k, hh * k, dd * k);
  const thick = (padded(u) ? 0.034 : 0.012) * k, mark = cloth(u.mark);

  if (u.coat) {
    // belted at the waist, flaring to a hem under the knee (to the boots for state dress and the Speaker), open in front
    const hem = d.height * (u.insignia === 4 ? 0.09 : 0.2), top = t.crest.y - 0.004 * k, w = t.crest.w + 0.02 * k, f = t.crest.f + 0.02 * k, b = t.crest.b - 0.02 * k;
    const leg = k * (1 + 0.2 * d.fat + 0.1 * d.mu) * (1 + d.style.thighs);   // the coat clears the thighs, however thick
    const hip = Math.max(t.hip.w + 0.03 * k, d.hipX + 0.1 * leg), hf = Math.max(t.hip.f + 0.05 * k, 0.126 * leg), hb = Math.min(t.hip.b - 0.035 * k, -0.112 * leg), low = hip * 1.28;
    hang("hips", wrap([[top, w, f, b], [t.hip.y, hip, hf, hb], [(t.hip.y + hem) / 2, (hip + low) / 2, Math.max(0.165 * k, hf + 0.035 * k), Math.min(-0.2 * k, hb - 0.03 * k)], [hem, low, Math.max(0.2 * k, hf + 0.06 * k), -0.27 * k]], 0.3, 0), cloth(u.body, THREE.DoubleSide), 0, 0, 0, "coat");
    const nb = t.neckBase, nm = t.neckMid;
    hang("chest", wrap([[nb.y - 0.012 * k, nb.w + 0.02 * k, nb.f + 0.02 * k, nb.b - 0.012 * k], [nm.y - 0.012 * k, nm.w + 0.024 * k, nm.f + 0.02 * k, nm.b - 0.026 * k]], 1.1), cloth(shade(u.body, 0.85), THREE.DoubleSide), 0, 0, 0, "collar");
    // two rows of buttons down a double-breasted front
    if (navy) for (const [y, z] of [[t.chest.y, t.chest.f], [t.ribs.y, t.ribs.f], [t.waist.y, t.waist.f - 0.006 * k]] as const) for (const s of [-1, 1]) hang(y > t.waist.y ? "chest" : "spine", new THREE.SphereGeometry(0.009 * k, 8, 6), metal(u.mark), s * 0.05 * k, y, z + thick - 0.004 * k);
  }
  // rank: boards on a flag officer's shoulders, a tab with its chevrons on the left breast, or a cord of rings and an armband
  if (navy && u.insignia >= 3) for (const s of [-1, 1]) {
    const board = hang("chest", box(0.12, 0.016, 0.085), mark, s * d.shoulderX * 0.8, t.shoulder.y + 0.034 * k, -0.018 * k, "board");
    board.rotation.z = -s * 0.33;
  }
  const pip = metal(navy ? (u.id === "uni.navy.state" ? "#7a5a14" : "#1c2a55") : "#ffd877");
  if (navy) {
    const x = 0.085 * k, y = t.armpit.y - 0.035 * k;
    // on the chest where it curves away, between the chest's ring and the armpits'
    const up = (y - t.chest.y) / (t.armpit.y - t.chest.y), mid = (n: "w" | "f" | "b") => t.chest[n] + (t.armpit[n] - t.chest[n]) * up;
    const z = (mid("f") + mid("b")) / 2 + ((mid("f") - mid("b")) / 2) * (1 - (x / mid("w")) ** 2.3) ** (1 / 2.3) + thick + (0.005 + 0.014 * d.style.cut) * k + 0.012 * (body.bust ?? 0) * k;
    hang("chest", box(0.062, 0.05, 0.012), mark, x, y, z, "mark").rotation.set(-0.12, 0.42, 0);
    for (let i = 0; i < u.insignia; i++) hang("chest", box(0.042, 0.006, 0.006), pip, x + 0.003 * k, y + (0.014 - i * 0.011) * k, z + 0.007 * k).rotation.set(-0.12, 0.42, 0);
  } else {
    hang("armL", sleeve(h, "armL", d.shoulderY - 0.5 * d.upper, 0.032 * k, 0.005 * k), cloth(u.mark), 0, 0, 0, "mark");
    for (let i = 0; i < u.insignia; i++) hang("chest", new THREE.TorusGeometry(0.011 * k, 0.0035 * k, 6, 12), pip, d.shoulderX * (0.52 + i * 0.13), t.shoulder.y + (0.012 - i * 0.008) * k, t.shoulder.f * 0.8 + thick);
  }
  if (dress.band) for (const bone of ["foreR", "foreL"] as const) hang(bone, sleeve(h, bone, d.shoulderY - d.upper - 0.8 * d.fore, 0.016 * k, 0.004 * k), cloth(dress.band), 0, 0, 0, "band");
  if (u.id === "uni.navy.armor") for (const [n, s] of [["R", -1], ["L", 1]] as const) {
    // a plate over each shoulder and one round each forearm
    const x = s * d.shoulderX, r = 0.074 * k * (1 + 0.6 * d.style.upperArms), f = 0.045 * k * (1 + 0.8 * d.style.forearms);
    hang(`arm${n}`, new THREE.SphereGeometry(r, 20, 10, 0, Math.PI * 2, 0, 1.75), metal(u.body), x, d.shoulderY - 0.012 * k, -0.012 * k, "plate").scale.set(1, 0.95, 1.05);
    hang(`fore${n}`, new THREE.CylinderGeometry(f * 1.25, f, d.fore * 0.6, 14, 1, true), metal(shade(u.body, 0.85)), x, d.shoulderY - d.upper - 0.5 * d.fore, -0.012 * k, "plate");
  }
  if (body.hat === "helmet") {
    const y = d.eye + 0.012 * d.hs, z = d.headZ - 0.005 * k;
    hang("head", new THREE.SphereGeometry(0.142 * d.hs, 28, 20), metal(u.body), 0, y, z, "helmet").scale.set(0.92, 1.08, 1.04);
    hang("head", new THREE.SphereGeometry(0.144 * d.hs, 24, 8, 0.25, Math.PI - 0.5, 1.25, 0.55), new THREE.MeshStandardMaterial({ color: u.mark, emissive: u.mark, emissiveIntensity: 0.35, roughness: 0.15 }), 0, y, z).scale.set(0.93, 1.08, 1.06);
  } else if (body.hat === "hood") {
    const geo = new THREE.SphereGeometry(0.15 * d.hs, 28, 18, Math.PI / 2 + 0.85, Math.PI * 2 - 1.7, 0, 2.5);
    hang("head", geo, cloth(shade(u.body, 0.75), THREE.DoubleSide), 0, d.eye + 0.01 * d.hs, d.headZ - 0.012 * k, "hood").scale.set(0.9, 1.1, 1.05);
  }
  wear(h, d, { body, marks: body.marks ?? [] }, hang);
}

/** One of the cast on the stage: `at` stands or walks them at second `t` of a path, the same every time it is asked. */
interface Crew { at(path: (t: number) => At, t: number): void }
const crews = new WeakMap<THREE.Object3D, Crew>();
/** The person drawn in `root`, if there is one. */
export const crewIn = (root: THREE.Object3D): Crew | undefined => {
  let found: Crew | undefined;
  root.traverse((o) => { found ??= crews.get(o); });
  return found;
};

/** A person in their build and uniform, feet at the origin, facing +z. `pushed` false leaves the build's proportions as
 *  people measure (the lineup's "before"). */
export function stand(dress: Dress, pushed = true): THREE.Group {
  const { style, ...plain } = buildOf(dress), { uniform: u, body } = dress, [gripR, gripL] = body.stance ? gripOf(body.stance) : [0.3, 0.3];
  const build: Build = style && pushed ? { ...plain, style: { ...style, gripR, gripL } } : plain, d = measure(build);
  const h = human(build, { top: padded(u) ? "puffer" : "shirt", hair: body.hat === "helmet" ? "bald" : body.hair, hat: body.hat === "cap" && !body.marks?.includes("bandana") ? "cap" : "none" }, colours(dress), body.seed);
  h.mesh.name = "uniform";
  dressed(h, d, dress);
  crews.set(h.root, {
    at(path, t) {
      // the stride from the ground covered so far, so the feet land where they are and any second can be asked for
      const STEP = 0.1, pace = (s: number) => { const a = path(Math.max(0, s - STEP)), b = path(s); return Math.hypot(b.x - a.x, b.z - a.z) / STEP; };
      let phase = 0;
      for (let s = STEP; s <= t; s += STEP) phase += (Math.sqrt(pace(s)) * STEP) / (h.height * 0.7);
      h.stride(phase);
      const speed = pace(t);
      h.pose({ speed }, 0);
      // the stance lets go as they set off, and takes hold again as they stop
      if (body.stance) hold(h, d, body.stance, 1 - THREE.MathUtils.smoothstep(speed, 0, 0.6), u.coat);
      const breath = Math.sin(t * 1.25 + body.seed), glance = Math.sin(t * 0.43 + body.seed * 2);
      h.bones.chest.rotation.x -= 0.012 * breath;
      h.bones.head.rotation.y += 0.05 * glance;
    },
  });
  return h.root;
}

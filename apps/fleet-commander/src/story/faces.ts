// What tells one of the cast from another across a room: a beard, a scar, a burn, glasses, goggles, a circlet, and what
// they carry. Beards and marks are lifted off the person's own face (its triangles, pushed out a little), so they fit
// whichever face the seed gives. Each person's list is `marks` on their line in wardrobe.json.
import * as THREE from "three";
import type { BoneName, Dims, Human } from "@rustybuns/models/human";
import type { Body } from "./wardrobe.ts";

export type Mark = NonNullable<Body["marks"]>[number];
type Hang = (bone: BoneName, geo: THREE.BufferGeometry, m: THREE.Material, x?: number, y?: number, z?: number, name?: string) => THREE.Mesh;

const smooth = (a: number, b: number, x: number) => { const t = THREE.MathUtils.clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const bell = (x: number, wide: number) => Math.exp(-(x * x) / (2 * wide * wide));
const flat = (color: string, side: THREE.Side = THREE.FrontSide) => new THREE.MeshStandardMaterial({ color, roughness: 0.9, side });
const steel = (color: string) => new THREE.MeshStandardMaterial({ color, roughness: 0.35, metalness: 0.5 });
const lit = (color: string) => new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.9, roughness: 0.3 });
const glass = (color: string) => new THREE.MeshStandardMaterial({ color, roughness: 0.1, metalness: 0.2, transparent: true, opacity: 0.45 });

export function wear(h: Human, d: Dims, { body, marks }: { body: Body; marks: readonly Mark[] }, hang: Hang): void {
  if (!marks.length) return;
  const geo = h.mesh.geometry, pos = geo.getAttribute("position"), nor = geo.getAttribute("normal"), index = geo.getIndex()!;
  const S = d.hs, k = d.k, J = d.joints.head;
  // the face's own space: x across, y up from the eyes, z ahead of the head's middle, on a head of the usual size
  const X = (i: number) => pos.getX(i) / S, Y = (i: number) => (pos.getY(i) - d.eye) / S, Z = (i: number) => (pos.getZ(i) - d.headZ) / S;
  const faces: number[] = [];
  for (let i = 0; i < index.count; i += 3) if (Y(index.getX(i)) > -0.17 && Math.abs(X(index.getX(i))) < 0.12) faces.push(i);

  /** The part of the face where `thick(x, y, z)` is above nothing, pushed out that far. */
  const lift = (thick: (x: number, y: number, z: number) => number, m: THREE.Material, name: string) => {
    const out: number[] = [];
    for (const i of faces) {
      const three = [0, 1, 2].map((n) => index.getX(i + n)), by = three.map((v) => thick(X(v), Y(v), Z(v)));
      if (Math.max(...by) <= 0) continue;
      // a point outside the edge goes just under the skin, so the edge has no gap
      three.forEach((v, n) => { const t = (by[n]! > 0 ? by[n]! + 0.0006 : -0.0015) * S; out.push(pos.getX(v) + nor.getX(v) * t, pos.getY(v) + nor.getY(v) * t, pos.getZ(v) + nor.getZ(v) * t); });
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(out, 3));
    g.computeVertexNormals();
    hang("head", g, m, 0, 0, 0, name).position.set(-J[0], -J[1], -J[2]);
  };
  /** How far ahead the face is at (x, y). */
  const front = (x: number, y: number) => {
    let best = 0, near = Infinity;
    for (const i of faces) { const v = index.getX(i); if (Z(v) < 0.02) continue; const far = Math.hypot(X(v) - x, Y(v) - y); if (far < near) { near = far; best = Z(v); } }
    return best;
  };
  const put = (g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, name = "") => {
    const o = hang("head", g, m, x * S, d.eye + y * S, d.headZ + z * S, name);
    o.scale.setScalar(S);
    return o;
  };
  /** A band round the head at height y, tipped back by `tip`. */
  const round = (y: number, thick: number, m: THREE.Material, name: string, tip = 0.12) => {
    let w = 0, b = 0;
    for (const i of faces) { const v = index.getX(i); if (Math.abs(Y(v) - y) < 0.012) { if (Math.abs(Z(v)) < 0.03) w = Math.max(w, Math.abs(X(v))); b = Math.min(b, Z(v)); } }
    const f = front(0, y), o = put(new THREE.TorusGeometry(1, thick / 0.095, 8, 40).rotateX(Math.PI / 2), m, 0, y, (f + b) / 2, name);
    o.scale.set(w * 0.95 * S, 0.095 * S, ((f - b) / 2 + 0.004) * S);
    o.rotation.x = tip;
  };
  /** Two round lenses in rims, joined over the nose, with arms back to the ears. */
  const lenses = (y: number, z: number, r: number, rim: string, tint: string, name: string, tilt = 0) => {
    const g = new THREE.Group(), add = (geo: THREE.BufferGeometry, m: THREE.Material, x: number, yy: number, zz: number) => { const o = new THREE.Mesh(geo, m); o.position.set(x, yy, zz); g.add(o); return o; };
    for (const s of [-1, 1]) {
      add(new THREE.TorusGeometry(r, 0.0028, 8, 28), steel(rim), s * 0.032, 0, 0);
      add(new THREE.CircleGeometry(r, 24), glass(tint), s * 0.032, 0, 0);
      add(new THREE.BoxGeometry(0.0035, 0.004, z + 0.01), steel(rim), s * (0.033 + r + 0.012), 0.004, -(z + 0.01) / 2).rotation.y = s * 0.08;
    }
    add(new THREE.BoxGeometry(0.016, 0.0035, 0.0035), steel(rim), 0, 0.004, 0);
    const o = put(new THREE.BufferGeometry(), steel(rim), 0, y, z, name);
    o.rotation.x = tilt; o.add(g);
  };

  const beard = (long: number, shaggy: boolean) => lift((x, y, z) => {
    const ax = Math.abs(x);
    // over the lip, down round the cheek, up to the ear
    const line = -0.047 - 0.022 * bell(ax - 0.045, 0.014) + 0.05 * smooth(0.06, 0.078, ax);
    const on = smooth(line + 0.002, line - 0.012, y) * smooth(-0.03, 0.005, z) * smooth(-0.134, -0.12, y) * (y < -0.08 ? smooth(0.03, 0.055, z) : 1);   // the jaw and the chin, not the neck
    const lips = bell(x / 2.4, 0.0085) * bell(y + 0.07, 0.0062);
    const tuft = shaggy ? 0.75 + 0.35 * Math.sin(x * 210 + y * 60) * Math.sin(y * 170 + 1) : 1;
    const t = on * long * tuft * (0.55 + 0.45 * smooth(-0.07, -0.11, y) + (shaggy ? 0.5 * bell(ax, 0.03) * smooth(-0.09, -0.115, y) : 0)) * (1 - Math.min(1, lips * 1.6));
    return on > 0.06 && lips < 0.45 ? t : 0;
  }, flat(body.hairColor), "beard");
  /** A raised line down the face through the points given. */
  const scar = (points: [number, number][], thick: number) => {
    const at = points.map(([x, y]) => new THREE.Vector3(x, y, front(x, y) + 0.0008));
    put(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(at), 24, thick, 6), flat(`#${new THREE.Color(body.skin).lerp(new THREE.Color("#ffd9cc"), 0.42).getHexString()}`), 0, 0, 0, "scar");
  };
  const skin = (to: string, by: number) => flat(`#${new THREE.Color(body.skin).lerp(new THREE.Color(to), by).getHexString()}`);
  /** A stain on the skin, ragged at its edge. */
  const stain = (cx: number, cy: number, w: number, t: number, m: THREE.Material, name: string) => lift((x, y, z) => {
    const far = Math.hypot((x - cx) / w, (y - cy) / t) + 0.16 * Math.sin(x * 260 + cy * 90) + 0.14 * Math.sin(y * 230 + cx * 70);
    return z > 0 ? 0.0024 * (1 - far) : 0;
  }, m, name);

  const draw: Record<Mark, () => void> = {
    beard: () => beard(0.0075, false),
    shaggyBeard: () => beard(0.03, true),
    browScar: () => scar([[0.043, 0.05], [0.04, 0.032], [0.045, 0.016]], 0.0022),
    burn: () => {
      stain(0.058, -0.03, 0.034, 0.066, skin("#8e2f26", 0.55), "burn");
      scar([[0.05, 0.028], [0.058, -0.02], [0.05, -0.075]], 0.0028);
      scar([[0.07, 0.01], [0.072, -0.035], [0.064, -0.08]], 0.0024);
    },
    soot: () => { stain(-0.05, -0.035, 0.03, 0.02, skin("#0c0908", 0.72), "soot"); stain(0.03, 0.055, 0.034, 0.014, skin("#0c0908", 0.72), "soot"); },
    grease: () => { stain(0.05, -0.04, 0.026, 0.012, flat("#1e1a17"), "grease"); stain(0.046, -0.064, 0.02, 0.008, flat("#1e1a17"), "grease"); },
    glasses: () => lenses(-0.002, front(0, 0.004) + 0.012, 0.025, "#22252b", "#cfe6f2", "glasses"),
    glassesUp: () => lenses(0.074, front(0, 0.07) + 0.014, 0.022, "#b98a3a", "#e8f1f5", "glasses", -0.5),
    goggles: () => {
      round(0.062, 0.011, flat("#3a2a1e"), "strap");
      for (const s of [-1, 1]) {
        const z = front(s * 0.032, 0.062) + 0.012;
        put(new THREE.CylinderGeometry(0.03, 0.032, 0.026, 24).rotateX(Math.PI / 2), steel("#6b4a2a"), s * 0.034, 0.064, z, "goggles").rotation.set(-0.25, s * 0.28, 0);
        put(new THREE.CylinderGeometry(0.024, 0.024, 0.03, 24).rotateX(Math.PI / 2), lit("#d9822b"), s * 0.034, 0.064, z).rotation.set(-0.25, s * 0.28, 0);
      }
    },
    monocle: () => {
      const z = front(0.032, 0) + 0.014;
      put(new THREE.CylinderGeometry(0.026, 0.029, 0.03, 24).rotateX(Math.PI / 2), steel("#b98a3a"), 0.032, 0, z, "monocle");
      put(new THREE.CylinderGeometry(0.018, 0.018, 0.034, 20).rotateX(Math.PI / 2), lit("#ff7a2b"), 0.032, 0, z);
      round(0.012, 0.004, flat("#3a2a1e"), "strap", 0);
    },
    circlet: () => { round(0.052, 0.0065, steel("#8f949c"), "circlet", 0.08); put(new THREE.OctahedronGeometry(0.012), steel("#c9ced8"), 0, 0.05, front(0, 0.05) + 0.008); },
    bandana: () => {
      const o = put(new THREE.SphereGeometry(1, 28, 12, 0, Math.PI * 2, 0, 1.45), flat("#c9a227", THREE.DoubleSide), 0, 0.036, -0.004, "bandana");
      o.scale.set(0.096 * S, 0.094 * S, 0.114 * S); o.rotation.x = -0.12;
      for (const s of [-1, 1]) put(new THREE.ConeGeometry(0.014, 0.07, 6), flat("#c9a227"), s * 0.014, 0.0, -0.122).rotation.set(0.35, 0, s * 0.35);
    },
    earDefenders: () => {
      for (const s of [-1, 1]) put(new THREE.CylinderGeometry(0.036, 0.036, 0.034, 24).rotateZ(Math.PI / 2), flat("#e8782a"), s * 0.1, -0.008, -0.008, "defenders");
      put(new THREE.TorusGeometry(0.104, 0.007, 8, 28, Math.PI), flat("#22252b"), 0, 0.006, -0.008).scale.set(S, 1.13 * S, S);
    },
    headset: () => {
      put(new THREE.CylinderGeometry(0.018, 0.018, 0.018, 18).rotateZ(Math.PI / 2), flat("#e6eaf0"), -0.092, -0.008, -0.004, "headset");
      const at = [[-0.1, -0.015, 0.0], [-0.088, -0.055, 0.045], [-0.045, -0.074, 0.098]].map((p) => new THREE.Vector3(p[0], p[1], p[2]));
      put(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(at), 16, 0.0028, 6), flat("#e6eaf0"), 0, 0, 0);
    },
    weldingMask: () => {
      const o = put(new THREE.CylinderGeometry(0.105, 0.088, 0.17, 24, 1, true, -1.25, 2.5), flat("#5a5f66", THREE.DoubleSide), 0, 0.036, -0.004, "mask");
      o.rotation.x = -1.3;
      const slot = new THREE.Mesh(new THREE.CylinderGeometry(0.106, 0.103, 0.034, 20, 1, true, -0.55, 1.1), lit("#2f6b4a"));
      slot.position.y = 0.02; o.add(slot);
      round(0.05, 0.008, flat("#2a2f38"), "strap");
    },
    braid: () => {
      // from behind the ear, over their right shoulder and down the front
      const t = d.torso, way = [[-0.066, d.eye - 0.035 * S, d.headZ - 0.03 * S], [-0.078, d.chin - 0.01 * S, d.headZ], [-0.088, t.neckBase.y, 0.02 * k], [-0.09, t.shoulder.y + 0.012 * k, t.shoulder.f * 0.75], [-0.084, t.armpit.y, t.armpit.f + 0.022 * k], [-0.078, t.chest.y + 0.01 * k, t.chest.f + 0.026 * k]];
      const line = new THREE.CatmullRomCurve3(way.map(([x, y, z]) => new THREE.Vector3(x! * k, y, z)));
      for (let i = 0; i < 26; i++) { const p = line.getPoint(i / 25); hang("chest", new THREE.SphereGeometry(0.017 * k, 10, 8), flat(body.hairColor), p.x + (i % 2 ? 0.004 : -0.004) * k, p.y, p.z, "braid").scale.set(1.05, 1.15, 0.9); }
    },
    // what they carry, in the stance made for it
    wands: () => {
      for (const n of ["R", "L"] as const) {
        const [x, y, z] = d.joints[`hand${n}`];
        const palm = x + (n === "R" ? 0.024 : -0.024) * k, down = y - 0.1 * k;
        hang(`hand${n}`, new THREE.CylinderGeometry(0.013 * k, 0.013 * k, 0.15 * k, 12).rotateX(Math.PI / 2), flat("#22252b"), palm, down, z, "wand");
        hang(`hand${n}`, new THREE.CylinderGeometry(0.022 * k, 0.019 * k, 0.3 * k, 14).rotateX(Math.PI / 2), lit("#ff8a2b"), palm, down, z - 0.21 * k, "wand");
      }
    },
    helmetInHand: () => {
      const y = d.torso.waist.y + 0.17 * k, x = d.torso.ribs.w + 0.1 * k;
      hang("chest", new THREE.SphereGeometry(0.13 * k, 26, 18), steel("#eef2f7"), x, y, 0.06 * k, "helmet");
      hang("chest", new THREE.SphereGeometry(0.132 * k, 22, 8, 0.35, Math.PI - 0.7, 1.2, 0.6), lit("#5fa8d8"), x, y, 0.062 * k);
    },
    datapad: () => { hang("chest", new THREE.BoxGeometry(0.022 * k, 0.25 * k, 0.19 * k), flat("#2a2f38"), d.torso.ribs.w + 0.016 * k, d.torso.waist.y + 0.07 * k, 0.06 * k, "datapad").rotation.z = -0.06; },
    torch: () => {
      const [x, y, z] = d.joints.handR;
      hang("handR", new THREE.CylinderGeometry(0.018 * k, 0.018 * k, 0.24 * k, 14).rotateX(Math.PI / 2), steel("#8a6a3a"), x + 0.024 * k, y - 0.1 * k, z + 0.06 * k, "torch");
      hang("handR", new THREE.CylinderGeometry(0.026 * k, 0.026 * k, 0.05 * k, 14).rotateX(Math.PI / 2), steel("#5a5f66"), x + 0.024 * k, y - 0.1 * k, z + 0.17 * k);
      hang("handR", new THREE.CylinderGeometry(0.007 * k, 0.009 * k, 0.09 * k, 10).rotateX(Math.PI / 2 - 0.7), steel("#c9ced8"), x + 0.024 * k, y - 0.073 * k, z + 0.225 * k);
      hang("handR", new THREE.ConeGeometry(0.009 * k, 0.05 * k, 12).rotateX(Math.PI / 2 - 0.7), lit("#7fc8ff"), x + 0.024 * k, y - 0.03 * k, z + 0.277 * k);
    },
  };
  for (const m of marks) draw[m]();
}

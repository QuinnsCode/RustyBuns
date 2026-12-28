// The Blue Ox: 90 m of shaggy blue ox with a hill on its back, pines and snow and somebody's cabin. Lying down it is a
// hill. It gets up the way cattle do, hind end first, and walks one hoof at a time: a slow lift, a fast drop, and then
// the whole of it sinks and settles on the leg that landed.
import * as THREE from "three";
import { clamp, lerp, mulberry32 } from "@rustybuns/util";
import { carry, clouds, gulls } from "./extras.ts";
import { blend, Clay, cone, curve, ellipsoid, ramp, skin as skinned, titanSkin, type Field, type Paint, type Rig, type V3 } from "./skin.ts";
import { disposeAll, ease, type Hoof, type Titan } from "./titan.ts";

const HEIGHT = 90, STRIDE = 40, LIFT = 6.5, HIND_LIFT = 11; // a back hoof is picked up higher: its stifle and hock fold a long way
// Bones, each resting unturned at its joint. A leg is an upper, a lower and a foot; front-left, front-right, back-left, back-right.
const BODY = 0, NECK = 1, HEAD = 2, JAW = 3, EARS = 4, TAIL = 6, LEGS = 9;
const JOINT: V3[] = [[0, 50, 0], [38, 60, 0], [58, 58, 0], [61, 46, 0], [56, 62, -10], [56, 62, 10], [-53, 66, 0], [-57, 52, 0], [-58, 38, 0]];
const LEG = ([[1, -1], [1, 1], [-1, -1], [-1, 1]] as const).map(([fore, side]) => fore > 0
  ? { fore, side, hip: [36, 62, 12 * side] as V3, knee: [35, 25, 13 * side] as V3, ankle: [34, 10, 13 * side] as V3 }
  : { fore, side, hip: [-40, 63, 13 * side] as V3, knee: [-40.5, 26, 13 * side] as V3, ankle: [-34, 10, 13 * side] as V3 }); // behind, the "knee" is the hock
for (const l of LEG) JOINT.push(l.hip, l.knee, l.ankle);
// A front leg has an elbow too, up against the ribs: it gives, so that the knee under it can stay straight while it holds the ox up.
const ELBOWS = JOINT.length;
for (const side of [-1, 1]) JOINT.push([31, 43, 12.6 * side]);
// A back leg has its true knee, the stifle, up at the flank: it bends forward, and the hock under it bends back.
const STIFLES = JOINT.length;
for (const side of [-1, 1]) JOINT.push([-26, 44, 13 * side]);
const on = (bone: number): Rig => [bone + 1, 0, 0, 0]; // held by one bone; 0 is worked out from where the vertex is

const HIDE: Paint = { color: 0x5079a0, rough: 0.92, kind: 0 }, TUFT: Paint = { ...HIDE, kind: 6 };
const HORN: Paint = { color: 0xb9a888, rough: 0.55, kind: 2 }, HOOF: Paint = { color: 0x2b282c, rough: 0.5, kind: 3 };

/** A tube along a curve of [t, x, y, z, r] rows. */
function tube(clay: Clay, rows: readonly (readonly number[])[], nu: number, nv: number, paint: Paint, rig: Rig | ((u: number) => Rig)) {
  const p = new THREE.Vector3(), q = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3();
  clay.grid(nu, nv, (u, v) => {
    const c = curve(rows, u), n = curve(rows, Math.min(u + 0.01, 1)), o = curve(rows, Math.max(u - 0.01, 0)), g = v * Math.PI * 2;
    p.set(c[0]!, c[1]!, c[2]!); q.set(n[0]! - o[0]!, n[1]! - o[1]!, n[2]! - o[2]!).normalize();
    a.set(Math.abs(q.x) > 0.8 ? 0 : 1, 0, Math.abs(q.x) > 0.8 ? 1 : 0).cross(q).normalize(); b.crossVectors(q, a);
    p.addScaledVector(a, Math.cos(g) * c[3]!).addScaledVector(b, Math.sin(g) * c[3]!);
    return [p.x, p.y, p.z];
  }, paint, typeof rig === "function" ? (u) => rig(u) : rig);
}

interface Tree { x: number; y: number; z: number; tall: number }
function body(): { geometry: THREE.BufferGeometry; trees: Tree[]; chimney: V3 } {
  const clay = new Clay(), rnd = mulberry32(90), S = [1, -1] as const;
  const legs = LEG.map(({ fore, side: s }) => fore > 0
    ? blend([ellipsoid([32, 53, 12 * s], [12, 20, 8.5], 0.12), ellipsoid([25, 43.5, 12.8 * s], [4.6, 4.2, 4]), cone([32.5, 43, 13 * s], [35, 28, 13 * s], 10.4, 6.3), ellipsoid([36.2, 25.2, 13 * s], [6.3, 5.4, 6.5]), ellipsoid([30.4, 25.6, 13 * s], [2.6, 3, 3.2]), cone([35, 22, 13 * s], [34.3, 13, 13 * s], 5.1, 4.9), ellipsoid([33.6, 11, 13 * s], [5.8, 4, 5.9]), ...S.map((toe) => cone([34, 10.5, 13 * s + toe], [34.4, 6.4, 13 * s + 3.4 * toe], 4.9, 4.1))], 1.9)
    // the rump runs down into the thigh, the thigh forward to the stifle, the gaskin back to the hock with the cord standing out behind it, and a short straight cannon
    : blend([ellipsoid([-33, 53, 11 * s], [14.5, 20, 8.5], -0.18), cone([-37, 52, 11.5 * s], [-27, 45, 13.4 * s], 9, 7.2), cone([-44, 49, 10 * s], [-38.5, 41, 12.4 * s], 6.6, 4.4), ellipsoid([-23.4, 44.4, 14.2 * s], [4.6, 5.8, 5.4]),
      cone([-29, 42, 13.4 * s], [-39, 29, 13 * s], 7.8, 4.1), cone([-41, 40, 12.6 * s], [-45.4, 29.5, 13 * s], 2.6, 1.7), ellipsoid([-46, 28.6, 13 * s], [2.3, 2.9, 2.6]), ellipsoid([-40.8, 25.6, 13 * s], [4.4, 4.6, 4.8]),
      cone([-40.2, 23, 13 * s], [-35.2, 13, 13 * s], 4, 3.8), ellipsoid([-34.6, 11, 13 * s], [4.6, 3.4, 4.9]), ...S.map((toe) => cone([-34, 10.5, 13 * s + toe], [-33.6, 6.4, 13 * s + 3.2 * toe], 4.2, 3.8))], 1.9));
  const trunk = blend([
    // chest, ribs, a belly that hangs, the rump falling away behind
    ellipsoid([24, 54, 0], [22, 25, 17]), ellipsoid([-4, 54, 0], [34, 21, 20]), ellipsoid([-2, 44, 0], [23, 13, 16.5]), ellipsoid([-36, 59, 0], [18, 17, 14.5]),
    // the hump over the shoulders, the back dipping behind it, the hip bones and the pin bones that stand out of an old ox
    ellipsoid([20, 75, 0], [17, 13, 8.5], -0.1), ellipsoid([-14, 71, 0], [24, 6, 9]), ...S.map((s) => ellipsoid([-31, 73, 10.5 * s], [6.5, 4, 3.8], 0.25)), ...S.map((s) => ellipsoid([-51, 66, 5.5 * s], [4.5, 4.5, 3.4])),
    ...S.map((s) => ellipsoid([25, 63, 12.5 * s], [8, 16, 5.5], 0.25)),
    // a thick neck, and the dewlap swinging under it down to the brisket
    cone([32, 63, 0], [56, 60, 0], 17, 11.5, 0.86), ellipsoid([48, 45, 0], [13, 13, 3], -0.55), ellipsoid([35, 33, 0], [13, 8, 5], -0.35),
    // a long heavy head: skull, a straight face, jaw, muzzle
    ellipsoid([58.5, 59.5, 0], [9, 9, 9]), cone([64, 57.5, 0], [78, 44.5, 0], 8.2, 5.7, 0.98), ellipsoid([79.6, 43, 0], [4.6, 5, 6.6]),
    ...S.map((s) => ellipsoid([61.5, 52.5, 6 * s], [7.5, 7, 3.6], -0.4)), ...S.map((s) => ellipsoid([67, 63.2, 7 * s], [4.2, 1.9, 2.9], -0.45)), ellipsoid([58, 67.3, 0], [6.6, 5.4, 11.5]),
  ], 4.4);
  /** How far out from the middle the hide is at (x, y): where an eye or a nostril is set. */
  const side = (x: number, y: number) => { for (let z = 24; z > 0; z -= 0.05) if (trunk(x, y, z) < 0) return z; return 0; };
  const all: Field = (x, y, z) => {
    const d = trunk(x, y, z) + 9 * ramp(-7, -21, x) * ramp(50, 37, y); // tucked up at the flank, so the back leg stands clear of the belly
    if (y > 72) return d;
    const l = legs[(x > 0 ? 0 : 2) + (z > 0 ? 1 : 0)]!(x, y, z), h = Math.max(7 - Math.abs(d - l), 0) / 7;
    return Math.min(d, l) - h * h * 1.75;
  };
  const [from, to] = skinned(clay, all, [-58, 3, -26], [87, 90, 26], 1.75, () => HIDE);
  // the hill: where the back is flat enough, pines, but for a clearing round the cabin
  const g0 = clay.bake(), n = g0.getAttribute("normal"), spots: V3[] = [], trees: Tree[] = [], home = [-27, 3] as const;
  const off = (p: V3) => Math.hypot(p[0] - home[0], p[2] - home[1]);
  for (let i = from; i < to; i++) { const x = clay.pos[i * 3]!, y = clay.pos[i * 3 + 1]!, z = clay.pos[i * 3 + 2]!; if (y > 66 && n.getY(i) > 0.62 && x < 44 && x > -53) spots.push([x, y, z]); }
  const stand = (x: number, z: number) => Math.sin(x * 0.19 + 1.3) * Math.cos(z * 0.33 - x * 0.07) + 0.4 * Math.sin(x * 0.47 + z * 0.4);
  const pond = [-12, 1] as const;
  for (let tries = 0; tries < 6000 && trees.length < 150; tries++) {
    const p = spots[Math.floor(rnd() * spots.length)]!, wood = stand(p[0], p[2]);
    if (wood < -0.25 + rnd() * 0.3 || off(p) < 8.5 || Math.hypot(p[0] - pond[0], p[2] - pond[1]) < 8) continue;
    const tall = clamp(3 + rnd() ** 1.8 * 11 + wood * 4, 2.4, 17);
    if (trees.some((t) => Math.hypot(t.x - p[0], t.y - p[1], t.z - p[2]) < 0.9 + (t.tall + tall) * 0.075)) continue;
    trees.push({ x: p[0], y: p[1] - 0.5, z: p[2], tall });
  }
  const shore = spots.reduce((a, p) => (Math.hypot(p[0] - pond[0], p[2] - pond[1]) < Math.hypot(a[0] - pond[0], a[2] - pond[1]) ? p : a), spots[0]!);
  clay.ball([shore[0], shore[1] - 0.05, shore[2]], [6.5, 0.45, 4.2], { color: 0x7fb0c4, rough: 0.06, kind: 5 }, 4, 18, on(BODY));
  // the lower jaw, the wet nose, the tongue
  skinned(clay, blend([cone([57, 51.5, 0], [74, 40.3, 0], 5.6, 2.9, 1.25), ellipsoid([75.6, 39.9, 0], [3, 2.1, 4.6])], 3), [50, 28, -12], [84, 56, 12], 1.5, () => TUFT, () => on(JAW));
  clay.ball([71, 42.2, 0], [7.5, 1.5, 3.6], { color: 0x6d4650, rough: 0.35, kind: 1 }, 6, 10, on(JAW));
  clay.ball([67.5, 46, 0], [9.5, 4.2, 5.4], { color: 0x1d0d11, rough: 0.5, kind: 1 }, 6, 12, on(HEAD));
  clay.ball([82.0, 44.3, 0], [2.5, 3.3, 5.6], { color: 0x22262e, rough: 0.34, kind: 3 }, 12, 22, on(HEAD));
  for (const s of S) {
    clay.ball([83.9, 45, 3.2 * s], [0.75, 1.1, 1.35], { color: 0x030304, rough: 0.7, kind: 3 }, 6, 10, on(HEAD));
    // the eye: small in all that head, dark and wet, sunk under a heavy lid
    const ex = 67.2, ey = 58.6, ez = side(ex, ey);
    clay.ball([ex, ey, (ez - 0.75) * s], [2.1, 1.8, 1.6], { color: 0x1a100b, rough: 0.04, kind: 3 }, 10, 16, on(HEAD));
    clay.ball([ex - 0.1, ey + 1.35, (ez - 0.75) * s], [3.3, 1.05, 1.75], { ...TUFT, color: 0x2c4258 }, 7, 14, on(HEAD));
    clay.ball([ex - 0.2, ey - 1.55, (ez - 0.95) * s], [3, 0.7, 1.5], { ...TUFT, color: 0x2c4258 }, 6, 14, on(HEAD));
    clay.ball([ex + 0.55, ey + 0.35, (ez + 0.66) * s], [0.2, 0.2, 0.14], { color: 0xffffff, rough: 0.1, glow: 0.3, kind: 3 }, 4, 8, on(HEAD));
    // the horns: out, forward and up, as thick as a house where they leave the skull
    tube(clay, [[0, 58.5, 66.5, 5 * s, 4.6], [0.2, 57.5, 67, 15 * s, 4.2], [0.45, 59.5, 68, 27 * s, 3.4], [0.72, 66.5, 74, 35.5 * s, 2.3], [0.9, 72.5, 83, 36 * s, 1.15], [1, 74.5, 88.5, 34 * s, 0.2]], 26, 12, HORN, on(HEAD));
    // the ear: thick, furred, cupped forward, drooping out from under the horn
    const mid = (z: number) => { const u = clamp((z * s - 8) / 15, 0, 1); return { u, y: 60.5 - u * 6.5 - u * u * 3, w: 0.9 + 3.5 * Math.sin(Math.PI * (0.1 + 0.88 * u) ** 0.75), thick: 1.5 - 0.75 * u }; };
    const cup = (x: number, y: number, z: number) => { const m = mid(z), a = x - 55.5 + m.u * 2, b = a * 0.35 + (y - m.y) * 0.94; return { ...m, across: b / m.w, out: a * 0.94 - (y - m.y) * 0.35 - 1.7 * (b / m.w) ** 2 }; };
    skinned(clay, (x, y, z) => { const c = cup(x, y, z), past = (Math.abs((z * s - 15.5) / 7.5) - 1) * 7.5; return Math.max((Math.hypot(c.across, c.out / c.thick) - 1) * c.thick, past); },
      [47, 44, s > 0 ? 7 : -24], [64, 68, s > 0 ? 24 : -7], 0.95, (p) => { const c = cup(p[0], p[1], p[2]); return c.out > 0.1 && Math.abs(c.across) < 0.62 && c.u > 0.12 ? { color: 0x5a4650, rough: 0.95, kind: 1 } : TUFT; }, () => on(EARS + (s > 0 ? 1 : 0)));
  }
  LEG.forEach(({ ankle: [ax, , az], fore }, i) => { // a cloven hoof, the front pair broader: they carry the hump and the head
    const big = fore > 0 ? 1.17 : 1.1;
    for (const s of S) clay.grid(5, 12, (u, v) => {
      const a = v * Math.PI * 2, down = Math.min(u / 0.8, 1), r = u === 1 ? 0 : lerp(3.5, 5.7, down) * big, z = Math.sin(a) * r * 0.62;
      return [ax + Math.cos(a) * r * 1.08 + 0.2 + u * 1.9, 6.4 - down * 6.4, az + s * 3.0 * big + (s * z < 0 ? z * 0.78 : z)];
    }, HOOF, on(LEGS + i * 3 + 2), true);
    // the dewclaws, high on the back of the foot
    for (const s of S) clay.ball([ax - 4.4 * (fore > 0 ? 1.3 : 1.05), 9.6, az + s * 2.1 * big], [1.1, 1.5, 0.95], HOOF, 5, 8, on(LEGS + i * 3 + 2));
  });
  tube(clay, [[0, -51, 68, 0, 3.0], [0.15, -55.5, 63, 0, 2.4], [0.5, -58, 45, 0, 1.6], [0.72, -58, 33, 0, 1.7], [0.86, -58.5, 25, 0, 4.0], [1, -59, 14, 0, 0.3]], 26, 10, TUFT, (u) => on(TAIL + (u < 0.3 ? 0 : u < 0.62 ? 1 : 2)));
  // boulders on the hill, icicles under the belly
  for (let i = 0; i < 26; i++) { const p = spots[Math.floor(rnd() * spots.length)]!, r = 0.8 + rnd() ** 2 * 2.2; if (off(p) > 6) clay.ball(p, [r * 1.2, r, r], { color: 0x8a8a92, rough: 0.9, kind: 4 }, 4, 7, on(BODY)); }
  for (let tries = 0, made = 0; tries < 4000 && made < 7; tries++) {
      const k = (from + Math.floor(rnd() * (to - from))) * 3, x = clay.pos[k]!, y = clay.pos[k + 1]!, z = clay.pos[k + 2]!;
      if (y > 36.5 || y < 31 || Math.abs(x) > 24) continue;
      made++; clay.spike([x, y + 0.4, z], [0, -1, 0], 2 + rnd() * 5, 0.34 + rnd() * 0.3, { color: 0xcfe9f5, rough: 0.1, kind: 5 }, { sides: 5, rig: on(BODY) });
  }
  // the cabin, its windows lit
  const [hx, hy, hz] = spots.reduce((a, p) => (off(p) < off(a) ? p : a), spots[0]!), turned = new THREE.Matrix4().makeRotationY(0.5).setPosition(hx, hy + 0.2, hz);
  const put = (g: THREE.BufferGeometry, x: number, y: number, z: number, paint: Paint) => clay.add(g, turned.clone().multiply(new THREE.Matrix4().makeTranslation(x, y, z)), paint, on(BODY));
  const lit: Paint = { color: 0xffb84a, glow: 1.6, kind: 3 };
  put(new THREE.BoxGeometry(5.4, 4.2, 4.2), 0, 1, 0, { color: 0x7a5236, rough: 0.9, kind: 4 });
  put(new THREE.CylinderGeometry(0.1, 3.7, 2.3, 4, 1).rotateY(Math.PI / 4).scale(1.25, 1, 1), 0, 4.2, 0, { color: 0xeef4fa, rough: 0.8, kind: 4 });
  put(new THREE.BoxGeometry(0.8, 3, 0.8), 1.7, 4.4, 0.8, { color: 0x77706c, rough: 0.9, kind: 4 });
  for (const s of S) {
    for (const x of S) put(new THREE.BoxGeometry(0.9, 0.9, 0.1), 1.6 * x, 1.7, 2.12 * s, lit);
    put(new THREE.BoxGeometry(0.95, 1.9, 0.12), 0, 1.0, 2.12 * s, { color: 0x4a2f1f, rough: 0.9, kind: 4 });
  }
  const locks = shag(clay, n, from, to, rnd), geometry = clay.bake();
  g0.dispose();
  comb(geometry, locks);
  weigh(geometry, locks);
  return { geometry, trees, chimney: [hx + 1.8, hy + 6.6, hz - 0.1] };
}

/** A lock of hair's vertices all hang off one vertex of the hide: `root` for each vertex from `from` on. */
interface Locks { from: number; root: number[] }
/** The winter coat: hair in long locks where a shaggy ox wears it. Thick on the brow, the cheeks, the throat, the belly and
 *  the backs of the legs, thin on the flanks. Each is a thin bent strip, and the ones that
 *  start near each other lean the same way, so they hang in clumps and not in a comb. */
function shag(clay: Clay, n: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, from: number, to: number, rnd: () => number): Locks {
  const root: number[] = [], start = clay.count;
  const p = new THREE.Vector3(), nn = new THREE.Vector3(), across = new THREE.Vector3(), q = new THREE.Vector3(), dark = new THREE.Color(), tip = new THREE.Color();
  for (let tries = 0, made = 0; tries < 40000 && made < LOCKS; tries++) {
    const i = from + Math.floor(rnd() * (to - from)); p.fromArray(clay.pos, i * 3); nn.fromBufferAttribute(n, i);
    const foot = p.y < 13.5, leg = !foot && p.y < 36 && Math.abs(p.x) > 24 && p.x < 44, brow = p.x > 55 && p.x < 67 && p.y > 64.5, face = p.x > 57 && !brow, throat = p.x > 26 && p.y < 48 && !leg, belly = !leg && p.y < 44;
    if (made < FORELOCK && !brow) continue;
    if (p.y < 8.5 || (nn.y > 0.72 && !brow)) continue; // nothing hangs off a level back
    if (!brow && p.y > 45 && Math.abs(nn.z) > 0.55) continue; // on the flanks a lock lies flush with the hide and the two flicker through each other: the coat there is drawn
    const want = foot ? 1 : face ? 0 : leg && nn.x > -0.2 ? 0 : brow ? 1 : throat ? 0.95 : belly ? 0.9 : leg ? (p.x > 0 ? 0.3 : 0.1) : p.x > 8 ? 0.55 : 0.3;
    if (rnd() > want) continue;
    const long = (foot ? 3.4 : brow ? 7 : throat ? 9 : belly ? 8.5 : leg ? 4.6 : 6) * (0.35 + rnd() * rnd() * 1.25), thin = brow || belly || throat || foot, wide = thin ? 0.22 + long * (0.032 + rnd() * 0.05) : 0.3 + long * (0.13 + rnd() * 0.1);
    across.set(-nn.z, 0, nn.x); if (across.lengthSq() < 1e-4) across.set(1, 0, 0); across.normalize();
    // it leaves the hide the way the hair lies, back and down, and then only its weight counts
    const fall = brow ? 0.62 : 1, back = brow ? 1.75 : foot ? 0 : -0.3 - rnd() * 0.25, clump = Math.sin(p.x * 0.9 + p.y * 0.37) + Math.sin(p.x * 0.41 - p.y * 0.8 + 2), stray = clump * 0.24 + (rnd() - 0.5) * 0.25, at = clay.count, SEG = 3;
    const shade = 0.75 + rnd() * 0.5; dark.setHex(HIDE.color).multiplyScalar(0.62 * shade); tip.setHex(HIDE.color).multiplyScalar(1.12 * shade);
    for (let k = 0; k < SEG; k++) {
      const t = k / SEG, w = wide * (1 - t * 0.45) * (0.75 + t * 0.5), c = dark.clone().lerp(tip, t).getHex();
      q.copy(p).addScaledVector(nn, -0.25 + Math.sin(t * 2) * (brow ? 0.2 : 0.12) * long); q.x += (back * t + stray * t * t) * long * 0.5; q.y -= fall * long * t ** 1.15;
      for (const e of [-1, 1]) clay.vertex([q.x + across.x * w * e, q.y, q.z + across.z * w * e], { ...HIDE, color: c });
    }
    q.copy(p).addScaledVector(nn, 0.1 * long); q.x += (back + stray) * long * 0.5; q.y -= fall * long;
    clay.vertex([q.x, q.y, q.z], { ...HIDE, color: tip.getHex() });
    for (let k = 0; k < SEG - 1; k++) { const a = at + k * 2; clay.tri(a, a + 2, a + 1); clay.tri(a + 1, a + 2, a + 3); }
    clay.tri(at + SEG * 2 - 2, at + SEG * 2, at + SEG * 2 - 1);
    for (let k = at; k < clay.count; k++) root.push(i);
    made++;
  }
  return { from: start, root };
}
const LOCKS = 2700, FORELOCK = 330;
/** The locks take most of their light from the hide they lie on, or the coat would glitter like scales. */
function comb(g: THREE.BufferGeometry, l: Locks) {
  const n = g.getAttribute("normal"), a = new THREE.Vector3(), b = new THREE.Vector3();
  l.root.forEach((r, k) => { const i = l.from + k; a.fromBufferAttribute(n, i); b.fromBufferAttribute(n, r); if (a.dot(b) < 0) a.negate(); a.lerp(b, 0.62).normalize(); n.setXYZ(i, a.x, a.y, a.z); });
}

/** Which bones each vertex follows: the one it was given, else by where it is on the ox. */
function weigh(g: THREE.BufferGeometry, locks: Locks) {
  const p = g.getAttribute("position"), rig = g.getAttribute("aRig"), idx = new Uint16Array(p.count * 4), w = new Float32Array(p.count * 4);
  for (let i = 0; i < p.count; i++) {
    const r = locks.root[i - locks.from] ?? i, x = p.getX(r), y = p.getY(r), z = p.getZ(r), given = rig.getX(i), to: [number, number][] = [];
    if (given > 0) to.push([given - 1, 1]);
    else {
      const l = (x > 0 ? 0 : 2) + (z > 0 ? 1 : 0), leg = LEG[l]!, at = LEGS + l * 3, mid = l < 2 ? 35.5 : -34;
      const pull = ramp(60, l < 2 ? 37 : 42, y) * Math.max(ramp(2.5, 7.5, Math.abs(z)), ramp(26, 22, y)) * (1 - ramp(12, 21, Math.abs(x - mid)) * ramp(24, 32, y)), front = l < 2, low = front ? ramp(27.6, 22.4, y) : ramp(30.5, 22, y), foot = ramp(12, 7.5, y), bend = front ? ramp(51, 36, y) : ramp(50, 37, y);
      const limb: [number, number][] = [[at, pull * (1 - bend)], [ELBOWS + l, pull * bend * (1 - low)], [at + 1, pull * bend * low * (1 - foot)], [at + 2, pull * low * foot]];
      // ahead of the shoulder what is left goes to the neck, then the head
      const neck = ramp(35, 53, x), head = ramp(53, 63, x), own = 1 - pull;
      to.push([BODY, own * (1 - neck)], [NECK, own * neck * (1 - head)], [HEAD, own * neck * head], ...limb);
    }
    // the four that hold it most, sharing the whole of it
    const held = to.filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).slice(0, 4), sum = held.reduce((a, [, v]) => a + v, 0);
    held.map(([b, v]) => [b, v / sum] as const).forEach(([b, v], k) => { idx[i * 4 + k] = b; w[i * 4 + k] = v; });
  }
  g.setAttribute("skinIndex", new THREE.BufferAttribute(idx, 4)); g.setAttribute("skinWeight", new THREE.BufferAttribute(w, 4));
}

/** Pines, one instanced draw: three snowy skirts on a trunk, bending more toward the tip when a hoof lands. */
function pines(trees: readonly Tree[], pivot: V3) {
  const clay = new Clay(), rnd = mulberry32(12);
  clay.spike([0, -0.1, 0], [0, 1, 0], 1.05, 0.026, { color: 0x4a3a30 }, { sides: 3, tip: 0.004 });
  const SKIRTS = 6, BOUGHS = 7;
  for (let k = 0; k < SKIRTS; k++) {
    const t = k / (SKIRTS - 1), y = lerp(0.3, 0.99, t), r = lerp(0.215, 0.05, t ** 0.85), drop = lerp(0.2, 0.09, t), top = clay.vertex([0, y, 0], { color: 0x9fb3bd }), ring = clay.count;
    for (let b = 0; b < BOUGHS * 2; b++) { // a bough's tip, then the gap to the next one, further in and higher
      const out = b % 2 === 0, g = (b / (BOUGHS * 2)) * Math.PI * 2 + k * 1.9, far = r * (out ? 0.8 + rnd() * 0.4 : 0.5);
      clay.vertex([Math.cos(g) * far, y - drop * (out ? 0.85 + rnd() * 0.3 : 0.62), Math.sin(g) * far], { color: out ? (rnd() < 0.45 ? 0x8fa8ae : 0x3c5a4a) : 0x16281f });
    }
    for (let b = 0; b < BOUGHS * 2; b++) clay.tri(top, ring + ((b + 1) % (BOUGHS * 2)), ring + b);
  }
  const g = clay.bake(); for (const a of ["aMat", "aRig"]) g.deleteAttribute(a);
  const uniforms = { uTime: { value: 0 }, uShake: { value: new THREE.Vector2() } }, material = new THREE.MeshLambertMaterial({ vertexColors: true });
  material.customProgramCacheKey = () => "titan-pines";
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nuniform float uTime; uniform vec2 uShake;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nfloat own = instanceMatrix[3].x * 0.7 + instanceMatrix[3].z; transformed.xz += position.y * position.y * ( uShake * ( 0.8 + 0.4 * sin( own ) ) + 0.02 * vec2( sin( uTime * 1.6 + own ), cos( uTime * 1.3 + own ) ) );");
  };
  const mesh = new THREE.InstancedMesh(g, material, trees.length), m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), lean = new THREE.Quaternion(), E = new THREE.Euler(), tone = new THREE.Color();
  trees.forEach((t, i) => mesh.setMatrixAt(i, m.compose(new THREE.Vector3(t.x - pivot[0], t.y - pivot[1], t.z - pivot[2]), q.setFromAxisAngle(up, rnd() * 6.28).multiply(lean.setFromEuler(E.set((rnd() - 0.5) * 0.16, 0, (rnd() - 0.5) * 0.16))), new THREE.Vector3(t.tall * (0.75 + rnd() * 0.5), t.tall, t.tall * (0.75 + rnd() * 0.5)))));
  trees.forEach((_, i) => mesh.setColorAt(i, tone.setScalar(0.65 + rnd() * 0.6)));
  mesh.frustumCulled = false; mesh.name = "pines";
  return { mesh, uniforms };
}

const PELT = `
  if ( kind > 2.5 && kind < 3.5 ) { if ( rough > 0.3 && rough < 0.55 ) { float g = tFbm( p * vec3( 1.0, 3.0, 1.0 ), 0.4, px ); col *= 0.7 + 0.6 * g; h = g * 0.1; } return; }
  if ( kind > 5.5 ) kind = 0.0;
  if ( kind > 4.5 ) { col *= 0.85 + 0.3 * tNoise( p ); return; }
  if ( kind > 3.5 ) { float g = tFbm( p, 0.9, px ); col *= 0.7 + 0.55 * g; col = mix( col, vec3( 0.86, 0.91, 0.97 ), smoothstep( 0.55, 0.8, n.y + 0.4 * ( g - 0.5 ) ) ); h = g * 0.12; return; }
  if ( kind > 1.5 ) { float g = tFbm( p, 0.5, px ), ring = 0.5 + 0.5 * sin( abs( p.z ) * 4.6 + p.y * 1.6 + g * 7.0 ); col *= ( 0.5 + 0.12 * ring * smoothstep( 32.0, 12.0, abs( p.z ) ) + 0.75 * g ) * mix( 0.55, 1.0, smoothstep( 8.0, 17.0, abs( p.z ) ) ); col = mix( col, vec3( 0.035, 0.03, 0.03 ), smoothstep( 71.0, 85.0, p.y ) * 0.92 ); h = ring * 0.06 + g * 0.16; col = mix( col, vec3( 0.88, 0.93, 0.98 ), smoothstep( 0.6, 0.85, n.y + 0.5 * ( g - 0.5 ) ) ); return; }
  if ( kind > 0.5 ) { col *= 0.8 + 0.4 * tFbm( p, 0.8, px ); return; }
  // the coat: hair in locks that hang, strands in the locks, hairs in the strands; dark in the partings, frosted at the ends
  float big = tFbm( p, 0.045, px ); // it lies back along the ribs, one steady slope: a slope that changes from place to place draws the coat in contour lines
  vec3 hang = vec3( p.x + p.y * 0.3 + ( big - 0.5 ) * 7.0, p.y * 0.15, p.z + ( big - 0.5 ) * 7.0 );
  float face = smoothstep( 58.0, 66.0, p.x ), shank = smoothstep( 27.0, 19.0, p.y ), sleek = max( face, shank * 0.8 );
  float lock = mix( tFbm( hang, 0.62, px ), tFbm( p * vec3( 1.0, 0.4, 1.0 ), 1.1, px ), sleek ), strand = tNoise( hang * vec3( 4.6, 2.2, 4.6 ) ) * ( 1.0 - smoothstep( 0.08, 0.22, px ) ), hair = tNoise( hang * vec3( 19.0, 6.0, 19.0 ) ) * ( 1.0 - smoothstep( 0.02, 0.06, px ) );
  float comb_ = tNoise( vec3( hang.x * 0.5, p.y * 0.04, hang.z * 0.5 ) ) + 0.3 * tNoise( vec3( hang.x * 1.5, p.y * 0.07, hang.z * 1.5 ) );
  float tier = 1.0 - fract( p.y * 0.075 + comb_ * 0.95 + big * 1.2 ), row = smoothstep( 0.0, 0.55, tier ) * ( 1.0 - smoothstep( 0.8, 1.0, tier ) );
  col *= mix( 1.0, 0.7 + 0.42 * row, ( 1.0 - sleek ) * ( 1.0 - smoothstep( 0.35, 1.0, px ) ) );
  float part_ = smoothstep( 0.22, 0.72, lock );
  col *= mix( 0.62, 1.1, part_ ) * ( 0.84 + 0.32 * strand ) * ( 0.9 + 0.2 * hair ) * ( 0.72 + 0.56 * big );
  // a roan: grey hairs through the blue on the ribs and shoulders, near black on the shanks, the belly, the neck's crest and round the eyes
  col = mix( col, vec3( dot( col, vec3( 0.3, 0.5, 0.2 ) ) ) * vec3( 1.05, 1.12, 1.2 ), 0.14 + 0.16 * smoothstep( 0.35, 0.85, big ) );
  col = mix( col, vec3( 0.022, 0.034, 0.055 ) * ( 0.7 + 0.8 * lock ), 0.72 * smoothstep( 34.0, 14.0, p.y ) + 0.4 * smoothstep( 0.0, -0.8, n.y ) );
  col = mix( col, vec3( 0.02, 0.03, 0.05 ), 0.6 * ( 1.0 - smoothstep( 2.0, 6.0, length( ( p.xy - vec2( 67.0, 58.4 ) ) * vec2( 0.8, 1.0 ) ) ) ) * step( 5.0, abs( p.z ) ) );
  // mud and ice, balled in the hair low down
  float clag = smoothstep( 0.4, 0.8, tFbm( p * vec3( 1.0, 0.35, 1.0 ) + 40.0, 0.8, px ) ) * smoothstep( 30.0, 12.0, p.y ); col = mix( col, vec3( 0.11, 0.12, 0.13 ), clag * 0.4 );
  // a pale ring behind the wet nose, and a star on the brow, worn thin
  float muzzle = smoothstep( 71.5, 77.0, p.x - ( p.y - 44.0 ) * 0.3 ); col = mix( col, mix( vec3( 0.27, 0.3, 0.33 ), vec3( 0.03, 0.035, 0.045 ), smoothstep( 77.0, 81.0, p.x - ( p.y - 44.0 ) * 0.2 ) ) * ( 0.6 + 0.7 * lock ), 0.85 * muzzle );
  col = mix( col, vec3( 0.6, 0.66, 0.7 ), 0.7 * ( 1.0 - smoothstep( 2.0, 3.6, length( vec2( p.z * 1.3, ( p.y - 60.5 ) * 0.7 ) ) + lock * 1.6 ) ) * smoothstep( 66.0, 69.0, p.x ) );
  h = lock * mix( 0.6, 0.12, sleek ) + strand * 0.1 + hair * 0.018;
  // the hill: earth and moss where the back is flat, snow over it, snow blown onto the brow, the flanks and the fetlocks
  float flat_ = n.y + ( big - 0.5 ) * 0.7 + ( lock - 0.5 ) * 0.35, hill = smoothstep( 0.3, 0.62, flat_ + ( tFbm( p + 70.0, 0.22, px ) - 0.5 ) * 0.9 ) * smoothstep( 60.0, 69.0, p.y ) * ( 1.0 - smoothstep( 40.0, 50.0, p.x ) );
  float ground = tFbm( p, 0.35, px ); vec3 earth = mix( vec3( 0.13, 0.17, 0.07 ), vec3( 0.24, 0.17, 0.1 ), smoothstep( 0.42, 0.6, ground ) ) * ( 0.7 + 0.6 * tFbm( p + 9.0, 1.6, px ) );
  col = mix( col, earth, hill ); h = mix( h, ground * 0.8, hill );
  float snow = max( hill * smoothstep( 0.5, 0.62, flat_ + ( ground - 0.5 ) * 0.9 ), smoothstep( 0.86, 1.1, flat_ ) * 0.85 * smoothstep( 0.45, 0.7, n.y ) ); snow = max( snow, smoothstep( 12.0, 7.5, p.y + ( lock - 0.5 ) * 9.0 ) * 0.05 );
  col = mix( col, vec3( 0.84, 0.9, 0.97 ) * ( 0.9 + 0.12 * ground ), snow ); h = mix( h, ground * 0.35, snow ); rough = mix( rough, 0.6, snow );`;

/** Its shape takes a moment to work out, and two can be up at once (the one in the world and the one in its film): made once. */
let shape: ReturnType<typeof body> | null = null;
export function blueOx(): Titan {
  const group = new THREE.Group(), skin = titanSkin({ pelt: PELT, length: HEIGHT, sea: false }), made = shape ??= body(), mesh = new THREE.SkinnedMesh(made.geometry, skin.material);
  const bones = JOINT.map((p, i) => { const b = new THREE.Bone(); b.position.set(...p); b.name = `ox-${i}`; group.add(b); return b; });
  const wood = pines(made.trees, JOINT[BODY]!), puff = clouds(150, 91), birds = gulls(26, [0, 104, 0], [60, 14, 34], 92, 0x2a2a30), mouth = new THREE.Object3D();
  group.add(mesh, puff.mesh, birds.mesh, mouth); bones[BODY]!.add(wood.mesh);
  group.updateMatrixWorld(true); mesh.bind(new THREE.Skeleton(bones)); mesh.frustumCulled = false;
  mesh.name = "blue ox"; mouth.name = "mouth"; group.name = "titan blue-ox";

  const V = () => new THREE.Vector3(), E = new THREE.Euler(), rest = JOINT.map((p) => new THREE.Vector3(...p));
  const feet = LEG.map((l) => ({ x: l.ankle[0], z: l.ankle[2], up: 0, k: -1, fromX: 0, fromZ: 0, high: 0 }));
  let time = 0, next = 0, wait = 0, front = 30, back = 30, dy = 0, vy = 0, lean = 0, nod = 0, vn = 0, breath = 0, gape = 0, turn = 0, shiver = 0;
  const a = V(), b = V(), c = V(), d = V(), q = new THREE.Quaternion(), qb = new THREE.Quaternion(), r = puff.rnd;
  /** A hoof lands: the body drops onto it, the pines whip, snow and dust go up in a ring. */
  const land = (i: number, x: number, z: number, high: number) => {
    const hard = clamp(high, 0.2, 1), l = LEG[i]!;
    vy -= 14 * hard; vn -= 0.34 * hard; shiver = Math.max(shiver, 0.22 * hard);
    for (let k = 0; k < 16; k++) { const g = r() * 6.28, s = 7 + r() * 9; puff.throwUp([x + Math.cos(g) * 5, 1 + r() * 2, z + Math.sin(g) * 5], [Math.cos(g) * s, 1.5 + r() * 4, Math.sin(g) * s], { life: 3 + r() * 2.5, from: 2, to: 8 + r() * 6, fall: 1.2, drag: 0.9, alpha: 0.6 }); }
    // and what was lying on its back comes off that side
    for (let k = 0; k < 7; k++) puff.throwUp([l.hip[0] + (r() - 0.5) * 26, 70 - r() * 10, l.side * (15 + r() * 5)], [0, -1, l.side * (1 + r() * 2)], { life: 3.4, from: 1, to: 4 + r() * 3, fall: 6, drag: 0.3, alpha: 0.5 });
  };
  /** Turns and moves one bone: its joint at `at`, turned by `turned`. */
  const pose = (i: number, at: THREE.Vector3, turned: THREE.Quaternion) => { bones[i]!.position.copy(at); bones[i]!.quaternion.copy(turned); };
  /** Hangs bone i on another, turned a little of its own. */
  const child = (i: number, parent: number, x: number, y: number, z: number) => {
    const p = bones[parent]!;
    pose(i, a.copy(rest[i]!).sub(rest[parent]!).applyQuaternion(p.quaternion).add(p.position), q.copy(p.quaternion).multiply(qb.setFromEuler(E.set(x, y, z))));
  };
  /** A place on the head as it rests, where it is now. */
  const onHead = (x: number, y: number, z: number, out: THREE.Vector3) => out.set(x, y, z).applyQuaternion(bones[HEAD]!.quaternion).add(bones[HEAD]!.position);

  const walk = (dt: number, v: number, w: number) => {
    const T = STRIDE / Math.max(v, 3.2), swing = T * 0.235, moving = v > 0.4 || Math.abs(w) > 0.01, up = front < 4 && back < 4;
    // getting up, its hooves come in under it; after that a planted hoof stays where it is
    feet.forEach((f, i) => { if (f.k >= 0) return; if (up) carry(f, v, w, dt); else { f.x = ease(f.x, LEG[i]!.ankle[0], dt, 0.8); f.z = ease(f.z, LEG[i]!.ankle[2], dt, 0.8); } });
    if (up && moving && !feet.some((f) => f.k >= 0) && (wait -= dt) <= 0) { // back-left, front-left, back-right, front-right
      const f = feet[[2, 0, 3, 1][next]!]!;
      next = (next + 1) % 4; f.k = 0; f.fromX = f.x; f.fromZ = f.z; wait = T * 0.25 - swing;
    }
    feet.forEach((f, i) => {
      if (f.k < 0) return;
      const l = LEG[i]!, from = { x: f.fromX, z: f.fromZ };
      f.k += dt / swing; carry(from, v, w, dt); f.fromX = from.x; f.fromZ = from.z;
      // it comes down where the leg will be straight half a stance from now, and hangs before it falls
      const k = clamp(f.k, 0, 1), to = { x: l.ankle[0], z: l.ankle[2] }, s = ramp(0.08, 0.86, k);
      carry(to, -v, -w, T * 0.38 + swing * (1 - k));
      f.x = lerp(f.fromX, to.x, s); f.z = lerp(f.fromZ, to.z, s);
      f.up = k < 0.64 ? Math.sin((k / 0.64) * Math.PI / 2) ** 1.3 : 1 - ((k - 0.64) / 0.36) ** 2.2;
      if (f.k >= 1) { f.k = -1; f.up = 0; land(i, f.x, f.z, 1); }
    });
  };
  const follow = (dt: number, given: readonly Hoof[]) => given.forEach((g, i) => {
    const f = feet[i]; if (!f) return;
    const down = f.up > 0.03 && g.up <= 0.03;
    if (g.up > 0.03) f.high = Math.max(f.high, g.up);
    f.x = ease(f.x, g.x, dt, 0.05); f.z = ease(f.z, g.z, dt, 0.05); f.up = clamp(g.up, 0, 1); f.k = -1;
    if (down) { land(i, g.x, g.z, f.high); f.high = 0; }
  });

  const aimed = (from: number, to: number, start: THREE.Vector3, end: THREE.Vector3) => q.setFromUnitVectors(a.copy(rest[to]!).sub(rest[from]!).normalize(), d.copy(end).sub(start).normalize());
  /** `p` moved to where a joint goes between it and `to`: `l1` from it, `l2` from `to`, bent toward `way` (1 forward, -1 back). */
  const joint = (p: THREE.Vector3, to: THREE.Vector3, l1: number, l2: number, way: number) => {
    const line = to.clone().sub(p), far = Math.max(line.length(), 1e-3), along = (l1 * l1 - l2 * l2 + far * far) / (2 * far);
    line.divideScalar(far);
    const pole = new THREE.Vector3(way, 0, 0); pole.addScaledVector(line, -pole.dot(line)).normalize();
    return p.clone().addScaledVector(line, along).addScaledVector(pole, Math.sqrt(Math.max(l1 * l1 - along * along, 0)));
  };
  const span = (from: number, to: number) => rest[from]!.distanceTo(rest[to]!);
  /** The hoof: `follow` 0 flat to 1 square to the bone above it, then `toe` radians toe down. */
  const hang = (at: number, foot: THREE.Vector3, follow: number, toe: number) => pose(at + 2, foot, q.identity().slerp(bones[at + 1]!.quaternion, clamp(follow, 0, 1)).multiply(qb.setFromEuler(E.set(0, 0, -toe))));
  /** A front leg. Lying down and getting up, it kneels, as cattle do. With weight on it, it is a post: the knee is locked and what slack there is goes into the elbow, behind. Only
   *  a lifted hoof folds the knee, back and under. A hoof past its reach pulls the shoulder along the ribs, so no bone ever stretches. */
  const foreleg = (i: number, hip: THREE.Vector3, foot: THREE.Vector3, up: number, fold: number) => {
    const at = LEGS + i * 3, elbow = ELBOWS + i, arm = span(at, elbow), upper = span(elbow, at + 1), shin = span(at + 1, at + 2);
    const ahead = ramp(2, 18, foot.x - hip.x), knee = 0.06 + Math.max(up * 1.2 * (1 - 0.55 * ahead), fold * 2.1), longest = Math.sqrt(upper ** 2 + shin ** 2 + 2 * upper * shin * Math.cos(0.06));
    let far = hip.distanceTo(foot); const past = far - (arm + longest) * 0.998;
    if (past > 0) { hip.addScaledVector(d.copy(foot).sub(hip).normalize(), past); far -= past; }
    const post = clamp(Math.sqrt(upper ** 2 + shin ** 2 + 2 * upper * shin * Math.cos(knee)), far - arm * 0.998, Math.min(longest, far + arm * 0.998));
    const e = joint(hip, foot, arm, post, -1), k = joint(e, foot, upper, shin, 1);
    pose(at, hip, aimed(at, elbow, hip, e)); pose(elbow, e, aimed(elbow, at + 1, e, k)); pose(at + 1, k, aimed(at + 1, at + 2, k, foot));
    // it hangs off the shin while it is up, and is flat again before it lands
    hang(at, foot, Math.max(up * 0.9 * (1 - 0.6 * ahead), fold), up * 0.3 * (1 - 0.8 * ahead) + fold * 0.3);
  };
  const turnOf = (from: number, by: number, to: number) => Math.PI - a.copy(rest[from]!).sub(rest[by]!).angleTo(b.copy(rest[to]!).sub(rest[by]!));
  const HIND = LEGS + 6, thigh = span(HIND, STIFLES), gaskin = span(STIFLES, HIND + 1), cannon = span(HIND + 1, HIND + 2);
  // the cords of a back leg tie its stifle to its hock: they fold and open together, so the thigh and the cannon always keep the
  // same angle, and the two of them reach as one bone would
  const tied = turnOf(HIND, STIFLES, HIND + 1) - turnOf(STIFLES, HIND + 1, HIND + 2), both = Math.hypot(thigh + cannon * Math.cos(tied), cannon * Math.sin(tied)), skew = Math.atan2(cannon * Math.sin(tied), thigh + cannon * Math.cos(tied));
  const OPEN = 0.5, reachOf = (bent: number) => Math.sqrt(both ** 2 + gaskin ** 2 + 2 * both * gaskin * Math.cos(bent - skew));
  /** A back leg, `bent` radians at the stifle: never less than OPEN, for an ox never stands with it straight. Past its reach the hip gives, as a shoulder does. */
  const hindleg = (i: number, hip: THREE.Vector3, foot: THREE.Vector3, up: number, fold: number) => {
    const at = LEGS + i * 3, knee = STIFLES + i - 2, past = hip.distanceTo(foot) - reachOf(OPEN);
    if (past > 0) hip.addScaledVector(d.copy(foot).sub(hip).normalize(), past);
    const line = foot.clone().sub(hip), far = line.length(); line.divideScalar(far);
    const bent = skew + Math.acos(clamp((far * far - both ** 2 - gaskin ** 2) / (2 * both * gaskin), -1, 1)), fore = new THREE.Vector3(1, 0, 0); fore.addScaledVector(line, -fore.dot(line)).normalize();
    const lead = Math.atan2(gaskin * Math.sin(bent) + cannon * Math.sin(tied), thigh + gaskin * Math.cos(bent) + cannon * Math.cos(tied)); // how far the thigh points ahead of the line from hip to hoof
    const k = hip.clone().addScaledVector(line, thigh * Math.cos(lead)).addScaledVector(fore, thigh * Math.sin(lead)), hock = k.clone().addScaledVector(line, gaskin * Math.cos(bent - lead)).addScaledVector(fore, -gaskin * Math.sin(bent - lead));
    pose(at, hip, aimed(at, knee, hip, k)); pose(knee, k, aimed(knee, at + 1, k, hock)); pose(at + 1, hock, aimed(at + 1, at + 2, hock, foot));
    // the cannon swings forward as the leg folds, so the fetlock curls the hoof under it, toe down, and opens again as it reaches out
    hang(at, foot, fold, up * 0.8 * (1 - 0.5 * ramp(6, 24, foot.x - hip.x)) + fold * 0.3);
  };

  return {
    group, length: HEIGHT, mouth: 80,
    update(dt, s) {
      dt = Math.min(dt, 0.1); time += dt;
      const v = Math.max(s.speed, 0), lying = s.phase === "omen";
      // lying is a hill; it gets up hind end first
      back = lying ? ease(back, 30, dt, 2.5) : Math.max(0, back - dt * (0.6 + 6.7 * ramp(-3, 8, back)));
      front = lying ? ease(front, 30, dt, 2) : back > 9 ? front : Math.max(0, front - dt * (0.6 + 7.5 * ramp(-3, 8, front)));
      if (!lying && (front > 0.5 || back > 0.5) && r() < dt * 16) puff.throwUp([(r() - 0.5) * 80, 70 - Math.max(front, back), (r() < 0.5 ? -1 : 1) * 16], [0, -1, (r() - 0.5) * 6], { life: 3.6, from: 1.5, to: 6 + r() * 4, fall: 5, drag: 0.3, alpha: 0.55 });
      if (s.feet && !lying) follow(dt, s.feet); else walk(dt, v, s.turn);
      // the body: carried over the feet that are down, sinking on a landing and coming back up slowly
      vy += (-dy * 4.4 - vy * 1.5) * dt; dy += vy * dt;
      let reach = 0, tip = 0, rock = 0;
      feet.forEach((f, i) => { const l = LEG[i]!; reach = Math.max(reach, Math.abs(f.x - l.ankle[0]) * (1 - f.up)); tip += f.up * l.fore; rock += f.up * l.side; });
      lean = ease(lean, rock, dt, 0.5); turn = ease(turn, clamp(s.turn * 3, -0.35, 0.35), dt, 1.5);
      const breathing = Math.sin(time * 0.7), sink = Math.min(reach, 26) ** 2 * 0.0065, drop = (front + back) / 2;
      qb.setFromEuler(E.set(-lean * 0.08, 0, Math.atan2(back - front, 68) + tip * 0.024 + vy * 0.0022));
      pose(BODY, a.set(0, 50 - drop - sink + dy + breathing * 0.35, -lean * 4), qb);
      bones[BODY]!.scale.set(1, 1, 1 + 0.018 * breathing);
      // the head hangs from the neck and arrives late
      gape = ease(gape, clamp(s.jaw, 0, 1), dt, 0.25);
      vn += (-nod * 3 - vn * 1.4) * dt; nod += vn * dt;
      const low = drop / 30, call = gape * 0.42;
      child(NECK, BODY, turn * 0.2, -turn * 0.6, nod + call - low * 0.42 + Math.sin(time * 0.5) * 0.025);
      child(HEAD, NECK, 0, -turn * 0.7 + Math.sin(time * 0.31) * 0.06, nod * 0.7 + call * 0.5 + low * 0.3 - 0.05);
      child(JAW, HEAD, 0, 0, -gape * 0.12 - Math.max(0, Math.sin(time * 1.1)) * 0.03 * (1 - gape));
      for (const k of [0, 1]) child(EARS + k, HEAD, (k ? -1 : 1) * (nod * 1.5 + Math.max(0, Math.sin(time * 0.9 + k * 2.4) - 0.93) * 3 * Math.sin(time * 22) - 0.1), 0, 0);
      for (let k = 0; k < 3; k++) child(TAIL + k, k ? TAIL + k - 1 : BODY, Math.sin(time * 0.62 - k * 0.9) * (0.1 + k * 0.05) + lean * 0.05, 0, low * (k ? -0.1 : 0.5));
      // the legs, hip to hoof
      feet.forEach((f, i) => {
        const l = LEG[i]!, at = LEGS + i * 3, fold = (l.fore > 0 ? front : back) / 30, hold = bones[BODY]!;
        const hip = rest[at]!.clone().sub(rest[BODY]!).applyQuaternion(hold.quaternion).add(hold.position);
        const foot = new THREE.Vector3(lerp(f.x, l.ankle[0] + (l.fore > 0 ? -9 : -5), fold), 10 + f.up * (l.fore > 0 ? LIFT : HIND_LIFT) - fold * 4, lerp(f.z, l.ankle[2] + l.side * 5, fold));
        (l.fore > 0 ? foreleg : hindleg)(i, hip, foot, f.up, fold);
      });
      onHead(24, -14, 0, mouth.position);
      // breath like weather: out for three seconds, in for six
      breath = (breath + dt / 9) % 1;
      const calling = gape > 0.4;
      if ((breath < 0.34 || calling) && r() < dt * (calling ? 26 : 13)) {
        const z = (r() < 0.5 ? -1 : 1) * 3.4; onHead(29, -13, z, a);
        puff.throwUp([a.x, a.y, a.z], [11 + v, -5 + r() * 2, z * 0.9], { life: 6 + r() * 3, from: 1.6, to: 13 + r() * 9, drag: 0.55, fall: -0.35, alpha: 0.27 });
      }
      if (r() < dt * 1.6) { // the cabin's stove
        a.set(...made.chimney).sub(rest[BODY]!).applyQuaternion(bones[BODY]!.quaternion).add(bones[BODY]!.position);
        puff.throwUp([a.x, a.y, a.z], [v * 0.4, 1.6, 0], { life: 6, from: 0.35, to: 2.4, drag: 0.4, fall: -0.4, alpha: 0.4 });
      }
      shiver *= Math.exp(-dt * 1.1);
      wood.uniforms.uTime.value = time; wood.uniforms.uShake.value.set(shiver * Math.sin(time * 5.2) - v * 0.002, shiver * 0.7 * Math.sin(time * 4.3 + 1)); skin.uniforms.uTime!.value = time;
      puff.update(dt, v, s.turn); birds.update(dt);
    },
    dispose() { mesh.skeleton.dispose(); disposeAll(group); },
  };
}

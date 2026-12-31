// The Shay (#8430), drawn: its trestle, the engine and the flatcar in front of it, built from the road's parts kit
// (road-view.ts) the first time you come near. A Shay is a geared engine: three upright cylinders on its right side turn
// one long shaft, and the shaft turns every wheel. That side is modelled as it is, because it is what makes a Shay.
import * as THREE from "three";
import { kit, type Kit } from "./road-view.ts";
import { hash } from "./seed.ts";
import { beside, HALT, LENGTH, lineAt, railY, type Train } from "./shay.ts";

const BLACK = 0x26272a, IRON = 0x4a4c50, RED = 0x8a2f22, TIMBER = 0x6b5138, OLD = 0x82664a, PALE = 0xb08d62, BRASS = 0xc9a24a, RUST = 0x6e4430;
/** The flatcar's floor over the rails, half its length, and how far behind its middle the engine's is. */
export const FLOOR = 1.12, HALF = 6.6, BEHIND = 13.2;
const SEE_R = 700, GAUGE = 0.72;

function truck(k: Kit, x: number) {
  for (const dx of [-0.62, 0.62]) { for (const s of [-1, 1]) { k.tube(0.4, 0.4, 0.12, IRON, [x + dx, 0.4, s * GAUGE], [Math.PI / 2, 0, 0], 20); k.tube(0.14, 0.14, 0.18, BLACK, [x + dx, 0.4, s * (GAUGE + 0.04)], [Math.PI / 2, 0, 0]); } k.tube(0.07, 0.07, 1.5, IRON, [x + dx, 0.4, 0], [Math.PI / 2, 0, 0], 8); }
  for (const s of [-1, 1]) k.box(1.75, 0.2, 0.14, BLACK, [x, 0.5, s * (GAUGE + 0.2)]);
  k.box(0.4, 0.24, 1.5, BLACK, [x, 0.66, 0]);
}
/** Along +x is uphill. The rails are at y 0. */
function flatcar(): THREE.BufferGeometry {
  const k = kit();
  truck(k, -4.4); truck(k, 4.4);
  for (const s of [-1, 1]) k.box(HALF * 2, 0.28, 0.2, TIMBER, [0, 0.88, s * 1.15]);
  for (let i = 0; i < 40; i++) k.box(0.31, 0.09, 2.9, [OLD, PALE, TIMBER][Math.floor(hash(i, 3, 5) * 3)]!, [-HALF + 0.17 + i * 0.33, FLOOR - 0.045, (hash(i, 7, 5) - 0.5) * 0.06]);
  for (const x of [-1, 1]) { k.box(0.24, 0.34, 2.7, RUST, [x * HALF, 0.88, 0]); k.box(0.5, 0.18, 0.24, IRON, [x * (HALF + 0.3), 0.72, 0]); }
  // stakes and one chain along each side: something to hold on to, and nothing to stop you falling
  for (const s of [-1, 1]) { for (let i = 0; i < 7; i++) k.box(0.1, 0.8, 0.1, TIMBER, [-6 + i * 2, FLOOR + 0.35, s * 1.42]); for (let i = 0; i < 6; i++) { k.limb([-6 + i * 2, FLOOR + 0.66, s * 1.42], [-5 + i * 2, FLOOR + 0.52, s * 1.42], 0.02, IRON); k.limb([-5 + i * 2, FLOOR + 0.52, s * 1.42], [-4 + i * 2, FLOOR + 0.66, s * 1.42], 0.02, IRON); } }
  // the box: CHEESE
  k.box(1.1, 0.9, 1.1, PALE, [4.9, FLOOR + 0.45, 0]);
  for (const y of [0.1, 0.8]) for (const s of [-1, 1]) { k.box(1.16, 0.1, 0.04, TIMBER, [4.9, FLOOR + y, s * 0.56]); k.box(0.04, 0.1, 1.16, TIMBER, [4.9 + s * 0.56, FLOOR + y, 0]); }
  k.box(1.2, 0.07, 1.2, OLD, [4.92, FLOOR + 0.94, 0.05], [0, 0.07, 0]); k.box(0.02, 0.3, 0.76, 0xf0e4c0, [4.34, FLOOR + 0.46, 0]);
  return k.done();
}
export function engine(): THREE.BufferGeometry {
  const k = kit(), lie: [number, number, number] = [0, 0, Math.PI / 2];
  for (const x of [3.7, -0.4, -4.4]) truck(k, x);
  for (const s of [-1, 1]) k.box(11.4, 0.3, 0.2, BLACK, [-0.3, 0.95, s * 0.62]);
  // the boiler sits to the left of the middle, to leave room for the cylinders on the right
  const z = -0.26;
  k.tube(0.66, 0.66, 4.9, BLACK, [2.45, 1.95, z], lie, 26); k.tube(0.7, 0.7, 0.9, 0x34353a, [4.9, 1.95, z], lie, 26); k.tube(0.6, 0.6, 0.06, IRON, [5.38, 1.95, z], lie, 26); k.tube(0.1, 0.1, 0.1, BRASS, [5.42, 1.95, z], lie);
  for (const x of [0.5, 1.7, 2.9, 4.1]) k.tube(0.675, 0.675, 0.06, BRASS, [x, 1.95, z], lie, 26);
  k.box(1.7, 1.3, 1.5, BLACK, [-0.2, 1.85, z]); // the firebox
  k.turn([[0.2, 0], [0.2, 0.75], [0.5, 1.2], [0.52, 1.32], [0.3, 1.62], [0.27, 1.62], [0, 1.5]], BLACK, [4.7, 2.5, z]); // the diamond stack
  k.turn([[0.3, 0], [0.3, 0.35], [0.2, 0.52], [0, 0.56]], RED, [3.2, 2.5, z]); k.turn([[0.32, 0], [0.32, 0.4], [0.18, 0.6], [0, 0.62]], BRASS, [1.5, 2.5, z]);
  k.turn([[0.16, 0], [0.13, 0.12], [0.08, 0.2], [0, 0.22]], BRASS, [2.35, 2.72, z]); for (const s of [-1, 1]) k.limb([2.35, 2.55, z + s * 0.2], [2.35, 2.98, z + s * 0.1], 0.025, IRON);
  k.box(0.34, 0.4, 0.4, BLACK, [5.1, 2.85, z]); k.tube(0.17, 0.17, 0.12, BRASS, [5.32, 2.85, z], lie);
  // three upright cylinders, their rods, and the shaft down that side
  for (const i of [0, 1, 2]) { const x = 0.55 + i * 0.52; k.tube(0.21, 0.21, 0.72, IRON, [x, 1.98, 0.82]); k.tube(0.25, 0.25, 0.08, BRASS, [x, 2.36, 0.82]); k.tube(0.05, 0.05, 0.85, 0xb9b2a4, [x, 1.25, 0.86], [0.05, 0, 0]); k.box(0.12, 0.95, 0.1, RED, [x + 0.26, 1.2, 0.8]); }
  k.box(1.9, 0.12, 0.3, RED, [1.07, 1.6, 0.8]);
  for (const x of [3.08, 4.32, -1.02, 0.22, -5.02, -3.78]) { k.tube(0.34, 0.2, 0.14, BRASS, [x, 0.42, GAUGE + 0.2], [Math.PI / 2, 0, 0], 18); k.box(0.3, 0.3, 0.26, RED, [x + 0.24, 0.42, GAUGE + 0.42]); }
  // the cab, open at the sides
  k.box(2.1, 0.12, 2.5, TIMBER, [-2.1, 1.16, 0]); for (const x of [-3.08, -1.12]) for (const s of [-1, 1]) k.box(0.12, 1.95, 0.12, RED, [x, 2.15, s * 1.15]);
  for (const s of [-1, 1]) k.box(2.0, 0.8, 0.08, RED, [-2.1, 1.6, s * 1.18]); k.box(0.08, 1.1, 0.5, RED, [-1.12, 2.4, 0.9]); k.box(0.08, 1.1, 0.4, RED, [-1.12, 2.4, -1]);
  for (const s of [-1, 1]) k.box(2.7, 0.08, 1.5, BLACK, [-2.1, 3.26, s * 0.68], [s * 0.2, 0, 0]);
  // the bunker behind: coal over water
  k.box(2.6, 1.35, 2.3, BLACK, [-4.75, 1.75, 0]); k.box(2.62, 0.07, 2.36, BRASS, [-4.75, 2.05, 0]);
  for (let i = 0; i < 46; i++) k.add(new THREE.DodecahedronGeometry(0.14 + hash(i, 1, 9) * 0.13, 0), i % 3 ? 0x1c1c1f : 0x2c2d31, [-4.75 + (hash(i, 2, 9) - 0.5) * 2.2, 2.45 + hash(i, 4, 9) * 0.22, (hash(i, 3, 9) - 0.5) * 1.9]);
  for (const x of [5.6, -6.2]) { k.box(0.2, 0.34, 2.3, RED, [x, 0.86, 0]); k.box(0.4, 0.18, 0.24, IRON, [x + Math.sign(x) * 0.25, 0.72, 0]); }
  return k.done();
}
/** The shaft that turns along the engine's right side: square joints on it, so you can see it turn. */
function shaft(): THREE.BufferGeometry {
  const k = kit();
  k.tube(0.06, 0.06, 9.6, 0xb9b2a4, [-0.35, 0, 0], [0, 0, Math.PI / 2], 8);
  for (const x of [3.7, 2.1, 0.0, -1.4, -4.4]) k.box(0.3, 0.2, 0.2, IRON, [x, 0, 0]);
  return k.done();
}
/** Bents under the line every few metres, braced where they are tall; stringers, ties and rails; Cass's platform and the top's. */
function trestle(ground: (x: number, z: number) => number): THREE.BufferGeometry {
  const k = kit(), at = (s: number, off: number, y: number): [number, number, number] => { const p = beside(s, off); return [p.x - ORIGIN.x, y, p.z - ORIGIN.z]; }, rail = (s: number) => railY(s, ground);
  const bar = (a: [number, number, number], b: [number, number, number], w: number, h: number, hex: number) => {
    const va = new THREE.Vector3(...a), d = new THREE.Vector3(...b).sub(va), l = d.length(), along = d.clone().normalize(), side = along.clone().cross(Math.abs(along.y) > 0.99 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0)).normalize(), e = new THREE.Euler().setFromRotationMatrix(new THREE.Matrix4().makeBasis(along, side.clone().cross(along), side));
    const m = va.addScaledVector(d, 0.5); k.box(l + 0.02, h, w, hex, [m.x, m.y, m.z], [e.x, e.y, e.z]);
  };
  const FROM = -16, TO = LENGTH + 3;
  for (let s = FROM; s < TO; s += 0.62) { const p = lineAt(s); k.box(0.2, 0.15, 2.4 + hash(Math.round(s * 10), 1, 2) * 0.3, [TIMBER, OLD, RUST][Math.floor(hash(Math.round(s * 10), 2, 2) * 3)]!, at(s, 0, rail(s) - 0.22), [0, -p.yaw, 0]); }
  for (let s = FROM; s < TO; s += 2.5) for (const o of [-1, 1]) {
    bar(at(s, o * GAUGE, rail(s) - 0.07), at(s + 2.5, o * GAUGE, rail(s + 2.5) - 0.07), 0.08, 0.14, 0x8d8a86);
    if (rail(s + 1.25) - ground(lineAt(s + 1.25).x, lineAt(s + 1.25).z) > 0.7) bar(at(s, o * 0.8, rail(s) - 0.48), at(s + 2.5, o * 0.8, rail(s + 2.5) - 0.48), 0.26, 0.38, TIMBER);
  }
  for (let s = 0; s < LENGTH; s += 5) {
    const p = lineAt(s), y = rail(s) - 0.67, low = ground(p.x, p.z), tall = y - low;
    if (tall < 0.3) continue;
    k.box(0.32, 0.34, 3, OLD, at(s, 0, y - 0.17), [0, -p.yaw, 0]);
    for (const o of [-1.1, -0.38, 0.38, 1.1]) { const lean = o * (1 + tall * 0.13), foot = at(s, lean, 0), q = beside(s, lean); bar([foot[0], ground(q.x, q.z) - 0.6, foot[2]], at(s, o, y - 0.3), 0.26, 0.26, Math.abs(o) > 1 ? TIMBER : OLD); }
    for (let h = 0; h + 2 < tall; h += 3.2) { const w = (v: number) => 1.1 * (1 + (tall - v) * 0.13) + 0.1, top = Math.min(tall - 0.3, h + 3.2); bar(at(s, -w(h), low + h + 0.2), at(s, w(top), low + top), 0.1, 0.2, PALE); bar(at(s, w(h), low + h + 0.2), at(s, -w(top), low + top), 0.1, 0.2, PALE); }
  }
  // a plank platform beside the flatcar at each end, and the board that says where you are
  for (const [s, side] of [[HALT, -1], [LENGTH - 5, -1]] as const) {
    const y = rail(s) + 0.5, yaw = -lineAt(s).yaw;
    for (let i = 0; i < 22; i++) k.box(0.33, 0.08, 1.7, [OLD, PALE][i % 2]!, at(s - 3.7 + i * 0.35, side * 2.55, y), [0, yaw, 0]);
    for (const a of [-3.4, 0, 3.4]) for (const o of [1.9, 3.2]) { const q = beside(s + a, side * o); bar(at(s + a, side * o, ground(q.x, q.z) - 0.5), at(s + a, side * o, y), 0.18, 0.18, TIMBER); }
    for (const [n, h] of [[1, 0.17], [2, 0.34]] as const) k.box(1.4, 0.1, 0.4, OLD, at(s, side * (3.4 + n * 0.36), y - h), [0, yaw, 0]);
  }
  // the water tank at Cass
  { const s = 2, o = 5, q = beside(s, o), g = ground(q.x, q.z), c = at(s, o, 0); for (const a of [0, 1, 2, 3]) k.limb([c[0] + (a % 2 ? 1 : -1), g - 0.4, c[2] + (a > 1 ? 1 : -1)], [c[0] + (a % 2 ? 0.9 : -0.9), g + 3.4, c[2] + (a > 1 ? 0.9 : -0.9)], 0.13, TIMBER); k.tube(1.6, 1.7, 2.2, RUST, [c[0], g + 4.6, c[2]], undefined, 22); for (const y of [3.8, 4.6, 5.4]) k.ring(1.68, 0.04, IRON, [c[0], g + y, c[2]], [Math.PI / 2, 0, 0]); k.add(new THREE.ConeGeometry(1.9, 0.9, 22), TIMBER, [c[0], g + 6.1, c[2]]); }
  return k.done();
}
const ORIGIN = lineAt(LENGTH / 2);
/** The far snallygaster's shadow: two wings and a neck, flat on the boards. */
function shadow(): THREE.BufferGeometry {
  const s = new THREE.Shape([[0.9, 0], [0.35, 0.16], [0.2, 0.75], [0.35, 1.7], [-0.1, 1.2], [-0.35, 0.7], [-0.3, 0.16], [-1, 0], [-0.3, -0.16], [-0.35, -0.7], [-0.1, -1.2], [0.35, -1.7], [0.2, -0.75], [0.35, -0.16]].map(([x, y]) => new THREE.Vector2(x, y)));
  return new THREE.ShapeGeometry(s).rotateX(-Math.PI / 2);
}

/** A puff's soft round picture. */
function puffMap(): THREE.DataTexture {
  const N = 48, d = new Uint8Array(N * N * 4);
  for (let i = 0; i < N * N; i++) { const x = (i % N) / (N - 1) * 2 - 1, y = Math.floor(i / N) / (N - 1) * 2 - 1, a = Math.max(0, 1 - Math.hypot(x, y) * (1 + 0.16 * Math.sin(Math.atan2(y, x) * 5))); d.set([255, 255, 255, Math.round(255 * a * a * (3 - 2 * a))], i * 4); }
  const t = new THREE.DataTexture(d, N, N); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}
const PUFFS = 16;
export function shayView(scene: THREE.Scene, ground: (x: number, z: number) => number) {
  const group = new THREE.Group(); group.visible = false; scene.add(group);
  const paint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0.05, side: THREE.DoubleSide });
  let built: { car: THREE.Mesh; engine: THREE.Group; shaft: THREE.Mesh; smoke: THREE.Sprite[]; shade: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; lamp: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; fire: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial> } | undefined;
  let line: THREE.Mesh | undefined, stoodOn = NaN, looked = 0, last = 0;
  const puffs = Array.from({ length: PUFFS }, () => ({ at: new THREE.Vector3(), age: 9 }));
  let due = 0, next = 0;
  const stack = new THREE.Vector3();
  const mesh = (g: THREE.BufferGeometry) => { const o = new THREE.Mesh(g, paint); o.castShadow = o.receiveShadow = true; return o; };
  function build() {
    const car = mesh(flatcar()), eng = new THREE.Group(), sh = mesh(shaft()); sh.position.set(0, 0.42, 0.72 + 0.42);
    const lamp = new THREE.Mesh(new THREE.CircleGeometry(0.15, 18).rotateY(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffe2a0 })); lamp.position.set(5.39, 2.85, -0.26);
    const fire = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.4).rotateY(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xff7a2a })); fire.position.set(-1.07, 1.7, -0.26);
    eng.add(mesh(engine()), sh, lamp, fire);
    const map = puffMap(), smoke = puffs.map((_, i) => new THREE.Sprite(new THREE.SpriteMaterial({ map, color: 0xa8a6a4, transparent: true, depthWrite: false, rotation: i * 2.4 })));
    const shade = new THREE.Mesh(shadow(), new THREE.MeshBasicMaterial({ color: 0x0a0c12, transparent: true, opacity: 0, depthWrite: false })); shade.visible = false;
    car.add(shade); group.add(car, eng, ...smoke);
    return { car, engine: eng, shaft: sh, smoke, shade, lamp, fire };
  }
  /** Stands o on the rails s metres up, tipped with the grade. */
  function stand(o: THREE.Object3D, s: number) {
    const p = lineAt(s), y = railY(s, ground), up = Math.atan2(railY(s + 3, ground) - railY(s - 3, ground), 6);
    o.position.set(p.x, y, p.z); o.rotation.set(0, -p.yaw, up, "YZX");
  }
  return {
    /** `over`: how near the thing in the sky is, 0 to 1, for its shadow on the boards. */
    update(t: Train, me: { x: number; z: number }, now: number, over = 0) {
      const dt = Math.min(0.1, Math.max(0, now - last)); last = now;
      group.visible = Math.hypot(me.x - ORIGIN.x, me.z - ORIGIN.z) < SEE_R;
      if (!group.visible) return;
      // the land may still be rising under it: the line is laid again when the ground at its ends has moved
      if (now - looked > 1) {
        looked = now;
        const a = lineAt(0), b = lineAt(LENGTH), y = ground(a.x, a.z) * 1000 + ground(b.x, b.z);
        if (!(Math.abs(y - stoodOn) < 60)) { stoodOn = y; line?.removeFromParent(); line?.geometry.dispose(); line = mesh(trestle(ground)); line.position.set(ORIGIN.x, 0, ORIGIN.z); group.add(line); }
      }
      const b = (built ??= build());
      stand(b.car, t.s); stand(b.engine, t.s - BEHIND);
      b.shaft.rotation.x = -(t.s / 0.4) * 2.2; // geared down: the shaft turns over twice for each turn of a wheel
      b.fire.material.color.setRGB(1, 0.42 + 0.1 * Math.sin(now * 9) + 0.06 * Math.sin(now * 23), 0.14);
      b.shade.visible = over > 0;
      if (over > 0) { b.shade.position.set(-7 + over * 8, FLOOR + 0.02, Math.sin(over * 9) * 0.5 * (1 - over)); b.shade.scale.setScalar(2.4 - over * 1.2); b.shade.material.opacity = 0.5 * over; }
      // a puff for each beat of the engine: quick when it runs, a slow breath when it stands
      due -= dt * (0.5 + Math.abs(t.v) * 0.9);
      if (due <= 0) { due = 0.6; const p = puffs[next++ % PUFFS]!; p.age = 0; b.engine.updateMatrixWorld(); p.at.copy(b.engine.localToWorld(stack.set(4.7, 4.1, -0.26))); }
      puffs.forEach((p, i) => { p.age += dt; p.at.y += dt * (1.9 - Math.min(1.3, p.age * 0.3)); p.at.x += dt * 0.5; const o = b.smoke[i]!; o.visible = p.age < 5; o.position.copy(p.at); o.scale.setScalar(1 + p.age * 1.1); o.material.opacity = 0.6 * Math.min(1, p.age * 4) * (1 - p.age / 5); });
    },
    hide() { group.visible = false; },
    /** Where you stand on the flatcar, on its boards: for the world to carry you (view.ts `ride`). */
    aboard(t: Train) { const p = lineAt(t.s); return { x: p.x, z: p.z, yaw: p.yaw, y: railY(t.s, ground) + FLOOR, rise: (railY(t.s + 3, ground) - railY(t.s - 3, ground)) / 6 }; },
    /** The driver's place in the cab, and how far that is off the ground. */
    cab(t: Train) { const p = beside(t.s - BEHIND - 2.1, -0.5); return { x: p.x, z: p.z, yaw: Math.PI / 2 - lineAt(t.s - BEHIND).yaw, up: railY(t.s - BEHIND - 2.1, ground) + 1.24 - ground(p.x, p.z) }; },
  };
}

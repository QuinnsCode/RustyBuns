// The Ozark Howler (#8258): a howl first, for a long time, over the hills, until the one lit window goes dark, and
// nothing on the hilltop. Then there is something on the hilltop. Bound, the howl goes in first. Lost, it only shouts at you.
import * as THREE from "three";
import { box, gable, group, Kit, lerp, mix, mulberry32, over, type Film, type P, post, solid } from "./kit.ts";

const YOU: P = [-1.5, 0, 6], TOP: P = [7.5, 0, -17], BOOK: P = [0, 0.05, 1.5];

export function set(env: THREE.Texture | null, low: boolean) {
  const kit = new Kit({ top: 0x0b1024, low: 0x46506e, fog: [20, 130], key: [11, 14, -24], keyColor: 0xc4d2ff, keyPower: 3, fill: 1, fillColor: 0x7482ac, stars: true, disc: { at: [66, 58, -190], size: 46, color: 0xf6ecd0, glow: 0.45 } }, env, low);
  const hill = (x: number, z: number, cx: number, cz: number, r: number, h: number) => h * Math.exp(-((x - cx) ** 2 + (z - cz) ** 2) / (r * r));
  const land = (x: number, z: number) => hill(x, z, TOP[0], TOP[2], 8.5, 4.6) + hill(x, z, -17, -22, 11, 4) + hill(x, z, 26, -8, 10, 3) + Math.sin(x * 0.25) * 0.12 + Math.sin(z * 0.3 + x * 0.12) * 0.12 - 0.12;
  const on = (x: number, z: number, y = 0): P => [x, land(x, z) + y, z], crown = land(TOP[0], TOP[2]);
  kit.ground("turf", 0x4c5638, land); kit.ridge(150, 30, 0x2a3350, "hills", 2); kit.ridge(105, 19, 0x1b2238, "hills", 9); kit.ridge(72, 10, 0x121828, "trees", 5);
  kit.grow("eastern-redcedar", kit.scatter(26, [14, 48], [4, 8], 6, (x, z) => Math.hypot(x - TOP[0], z - TOP[2]) > 8 && !(z > 0 && Math.abs(x) < 9)), land, 0x7a86a0);
  // the grass: what the howl goes through on its way to you
  const r = mulberry32(5), blades = low ? 2600 : 7000, blade = new THREE.ConeGeometry(0.022, 1, 3).translate(0, 0.5, 0), grass = new THREE.InstancedMesh(blade, new THREE.MeshStandardMaterial({ color: 0x7d8450, roughness: 1 }), blades), o = new THREE.Object3D(), tufts = Array.from({ length: blades }, () => { const a = r() * 6.28, d = Math.sqrt(r()) * 21, x = Math.cos(a) * d, z = 1 + Math.sin(a) * d; return { x, z, y: land(x, z), h: 0.35 + r() * 0.55, a: r() * 6.28 }; });
  grass.receiveShadow = true; grass.frustumCulled = false; kit.add(grass);
  /** Lays the grass over by `k`, away from the hilltop, in waves. */
  const blow = (t: number, k: number) => { tufts.forEach(({ x, y, z, h, a }, i) => { const dx = x - TOP[0], dz = z - TOP[2], d = Math.hypot(dx, dz), w = k * (0.75 + 0.45 * Math.sin(d * 0.9 - t * 9)) + 0.12 * Math.sin(t * 1.4 + a); o.position.set(x, y - 0.03, z); o.rotation.set((dz / d) * w, a * 0.2, (-dx / d) * w); o.scale.set(1, h, 1); o.updateMatrix(); grass.setMatrixAt(i, o.matrix); }); grass.instanceMatrix.needsUpdate = true; };
  // the farm: a barn, the house's one lit window, a fence line up to the lens
  const barn = gable(7, 5.6, 2.3, 0x2c2a30); barn.position.y = 3.5; kit.add(group(box(6.6, 3.6, 5, 0x5a2a26, [0, 1.75, 0]), box(2, 2.6, 0.1, 0x3a1a18, [0, 1.3, 2.53]), barn), on(-11, -6), 0.5);
  const pane = box(0.8, 0.9, 0.12, 0xffb050, [0.9, 1.5, 1.92], { emissive: 0xff9a38, emissiveIntensity: 2 }), eaves = gable(4.6, 4.2, 1.5, 0x2a2830); eaves.position.y = 2.6; kit.add(group(box(4.2, 2.7, 3.8, 0x6a665e, [0, 1.3, 0]), pane, eaves, box(0.6, 2, 0.6, 0x5a4a44, [-1.3, 3.6, 0])), on(-5.2, -9.5), 0.25);
  const sill = kit.lamp(0xff9a3c, 16, 11, 1.2); sill.position.set(-4, land(-5, -7) + 1.6, -7.1); const lit = (k: number) => { sill.power(k); pane.material.emissiveIntensity = 2 * k; pane.material.color.setHex(k > 0.5 ? 0xffb050 : 0x1c1a20); };
  for (let i = 0; i < 9; i++) kit.add(post(0.07, 1.2, 0x40372f, on(-7.6 + i * 1.8, 8.4 - Math.sin(i) * 0.1))); for (const y of [0.5, 0.95]) for (let i = 0; i < 8; i++) kit.add(box(1.82, 0.07, 0.05, 0x40372f, on(-6.7 + i * 1.8, 8.4, y)));
  const hay = kit.add(solid(new THREE.CylinderGeometry(1.1, 1.1, 1.5, 22).rotateX(Math.PI / 2), 0xb39a58, { roughness: 1 }), on(-7.4, -0.4, 1)); hay.rotation.y = 0.6; for (let i = 1; i < 6; i++) hay.add(solid(new THREE.TorusGeometry(i * 0.2, 0.018, 5, 28).translate(0, 0, 0.75), 0x7d6a38)); for (const z of [-0.45, 0, 0.45]) hay.add(solid(new THREE.TorusGeometry(1.1, 0.016, 5, 40).translate(0, 0, z), 0x6b5a30));
  const mist = kit.mist(0x8090b8, 0.13, [[-9, 0.7, -5], [3, 0.6, -8], [12, 1, -5], [-3, 0.6, 2]], 18);
  // birds, going the other way
  const wing = new THREE.BufferGeometry(); wing.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, 0, -0.35, 0.16, 0.1, -0.1, 0, 0.14, 0, 0, 0, 0.35, 0.16, 0.1, 0.1, 0, 0.14], 3)); const flock = kit.prop(new THREE.InstancedMesh(wing, new THREE.MeshBasicMaterial({ color: 0x05070e, side: THREE.DoubleSide }), 26)); flock.frustumCulled = false;
  const birds = (t: number) => { if (t < 0) return; flock.on(); for (let i = 0; i < 26; i++) { const s = 0.7 + ((i * 7) % 10) * 0.06; o.position.set(-11 - t * 3.4 * s + Math.sin(i * 9) * 2, 5 + t * 1.9 * s + Math.sin(i * 5) * 1.4, -7 + t * 2.6 + Math.cos(i * 3) * 2); o.rotation.set(0, 1, 0); o.scale.set(1, Math.sin(t * 15 + i) * 1.6, 1).multiplyScalar(0.8); o.updateMatrix(); flock.setMatrixAt(i, o.matrix); } flock.instanceMatrix.needsUpdate = true; };
  // rings on the air
  const rings = Array.from({ length: 7 }, () => kit.prop(new THREE.Mesh(new THREE.TorusGeometry(1, 0.018, 6, 60), new THREE.MeshBasicMaterial({ color: 0xffb27a, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }))));
  const eyes = [-1, 1].map(() => kit.lamp(0xff6a1a, 3, 6, 0.45)), out = () => eyes.forEach((e) => e.power(0));
  const howler = kit.beast("ozark-howler", 2.2), you = kit.you(), book = kit.book(1.7), summit: P = [TOP[0], crown, TOP[2]];
  const thud = kit.puffs(0x9aa6c8, [[0.32, on(-0.2, -3.6)], [0.72, on(-0.4, -1.4)], [1.12, on(-0.6, 0.6)]], 1.1, 0.8), chaff = kit.puffs(0xd8c078, [[0.02, on(-7, 0, 1.4)], [0.12, on(-6.6, 0.4, 0.8)], [0.24, on(-7.4, 0.5, 1.6)]], 1.3, 1.8);

  const film: Film = {
    entrance: [
      // the long one: nothing happens in it but the sound
      { cam: (u) => ({ from: mix([-4.6, 1.65, 13.6], [-4, 1.6, 11.8], u), at: mix([2.2, 3.6, -14], [2.7, 3.7, -14], u), fov: 40 }), act: (u, s) => { kit.lit([-2, 1, 0], 14); mist(s); const k = over(s, 0.3, 1.4) * (1 - over(s, 3.9, 4.9)); blow(s, 0.55 * k); lit(s < 2.7 ? 1 : 0); birds(s - 1.2); you.at(YOU, -1.05, "idle", s); out(); } },
      { cam: (u) => ({ from: mix([-3, 1.55, 4.1], [-2.8, 1.55, 4.3], u), at: [-1.4, 1.45, 6.2], fov: 36 }), act: (u, s) => { kit.lit(YOU, 7); mist(5 + s); blow(5 + s, 0.22 * (1 - u)); lit(0); you.at(YOU, -1.05 - 0.8 * over(s, 0.6, 1.4) + 0.7 * over(s, 2, 2.7), "look", 0.6 + s * 0.8); out(); } },
      { cam: (u) => ({ from: mix([-3.1, 1.35, 9], [-2.95, 1.35, 8.2], u), at: mix([6.1, 5.7, -17], [6.3, 5.9, -17], u), fov: 24 }), act: (u, s, dt) => {
        kit.lit(summit, 9); blow(8 + s, 0); lit(0); you.at(YOU, -1.05, "idle", s); // it is done, and it looks round to see who heard
        const k = over(s, 0.8, 2); howler.at(summit, lerp(0.75, 1.95, k), s, dt, { look: k > 0.3 ? [YOU[0], 1.6, YOU[2]] : [TOP[0] + 5, crown + 9, TOP[2] + 3], pitch: 0.42 * (1 - k) }); out();
      } },
      { cam: (u, s) => ({ from: mix([-0.2, 0.75, 8.25], [-0.25, 0.66, 8.05], u), at: mix([0.2, 1.7, -4], [-0.6, 2.4, 0], over(s, 0.2, 2)), fov: 55 }), act: (u, s, dt) => {
        kit.lit([-1, 0, 2], 11); mist(10 + s); thud(s - 0.9); blow(10 + s, 0.25 + 0.5 * over(s, 2, 2.6)); lit(0); you.at([YOU[0], 0, YOU[2] + 0.5 * over(s, 1.6, 2.2)], -1.2, s > 1.6 && s < 2.2 ? "walk" : "idle", s);
        const k = over(s, -0.6, 2.1), [x, y, z] = on(lerp(1.6, -0.5, k), lerp(-8, 1.7, k)), yaw = 1.75; howler.at([x, y, z], yaw, s, dt, { look: YOU, ...(s > 2 && { throws: ["ultimate", 0.1 + (s - 2) * 0.2] }) }); out();
      } },
    ],
    bind: [
      { cam: (u) => ({ from: mix([-3.8, 1.05, 6.9], [-2.9, 0.9, 5], u), at: mix([0.3, 2, -1.6], [0.2, 0.9, 0.6], over(u, 0.35, 1)), fov: 50 }), act: (u, s, dt) => {
        kit.lit(BOOK, 9); mist(s); blow(s, -0.5); lit(0); out(); book.draw(null); book.at(BOOK, 0.05, 1 - over(s, 2.42, 2.56), 1);
        rings.forEach((g, i) => { const v = (s * 1.3 + i / 7) % 1; if (s > 1.6 + i * 0.05) return; g.on(mix(on(0.3, -2.4, 2), BOOK, v)); g.rotation.x = lerp(0.1, 1.5, v); g.scale.setScalar(lerp(0.9, 0.12, v)); g.material.opacity = 0.35 * Math.sin(v * Math.PI); });
        const k = over(s, 1.3, 2.4); if (k < 0.99) howler.at(on(0.3 + 0.05 * Math.sin(s * 20), lerp(-3.6, -1.2, over(s, 0.9, 2.2))), Math.PI / 2 + 0.1, s, dt, { look: BOOK, pitch: -0.2 * over(s, 0.6, 1.6), into: { p: BOOK, k: k ** 1.3 } });
      } },
      { cam: (u) => ({ from: mix([-1.3, 0.42, 3.7], [-1.45, 0.45, 4], u), at: [0.7, 1.05, -2], fov: 46 }), act: (u, s) => {
        kit.lit(BOOK, 6); mist(3 + s); blow(3 + s, 0); lit(s > 1.7 ? 1 : 0); out(); // shut, and then one more, very small, from inside
        const j = s > 1.25 && s < 1.6 ? Math.sin(((s - 1.25) / 0.35) * Math.PI) : 0; book.at([BOOK[0], BOOK[1] + 0.09 * j, BOOK[2]], 0.05 + 0.12 * j, 0.05 * j, 1);
        const g = rings[0]!, v = (s - 1.3) / 0.7; if (v > 0 && v < 1) { g.on([BOOK[0], 0.25 + v * 0.5, BOOK[2]]); g.rotation.x = Math.PI / 2; g.scale.setScalar(0.1 + v * 0.5); g.material.opacity = 0.6 * (1 - v); }
      } },
    ],
    loss: [
      { cam: (u, s) => ({ from: mix([-4.4, 1.05, 10.6], [-4.7, 1.15, 10.9], u), at: mix([-0.2, 2.2, 1], [-1.7, 2.3, 2], over(s, 0.6, 1.4)), fov: 52, roll: 0.05 * Math.sin(s * 19) * over(s, 0.3, 0.6) }), act: (u, s, dt) => {
        kit.lit([0, 1, 3], 10); blow(s, 1.15 * over(s, 0.25, 0.6)); lit(0); out(); howler.at(on(0.9, 0.4), 1.9, s, dt, { look: [YOU[0], 1.4, 5], throws: ["ultimate", Math.min(0.6, 0.15 + s * 0.5)] });
        rings.forEach((g, i) => { const v = s * 1.5 - 0.5 - i * 0.16; if (v <= 0 || v >= 1.3) return; g.on(mix(on(0.7, 1.4, 2), [-2.6, 1.6, 8], v)); g.rotation.set(0, -0.5, 0); g.scale.setScalar(0.4 + v * 2.4); g.material.opacity = 0.2 * (1 - v / 1.3); });
        const go = over(s, 0.7, 2.2); you.at([lerp(-1.6, -8, go ** 1.3), 0.1 + 2.7 * Math.sin(go * 2.2), lerp(4.6, 7.5, go)], -1, go ? "run" : "idle", s, go * 0.8);
      } },
      // over the farm and across the moon, end over end
      { cam: (u) => ({ from: [-4.4,1.6,10.6], at: mix([-1.6600000000000001, 3.39, 4.22], [-2.66, 3.39, 4.22], u), fov: 40 }), act: (u, s) => {
        kit.lit([-2.16, 3.39, 4.22], 8); blow(3 + s, 0.5); lit(0); out(); howler.hide();
        you.at([lerp(0.43999999999999995, -4.76, u), 3.39 - 0.6 + 1.2 * Math.sin(u * 3.1), 4.22], -1, "run", s * 2, 0.6 + u * 3.4);
      } },
      { cam: (u) => ({ from: mix([-4.6, 2.6, 3.4], [-4.1, 2.7, 5.2], u), at: mix([-7.1, 1.9, -0.6], [-6.1, 2.3, -4.4], over(u, 0.2, 1)), fov: 44 }), act: (u, s, dt) => {
        kit.lit([-6, 0, -1], 11); mist(s); chaff(s - 0.3); blow(2 + s, 0.15 * (1 - u)); lit(s > 1.5 ? 1 : 0); out();
        // you come down head first, and the hay has you to the waist: all there is to see is legs
        const fall = over(s, 0, 0.32) ** 2, sunk = over(s, 0.32, 0.5); you.at([lerp(-5.6, -7.35, fall), land(-7.4, -0.4) + lerp(7, 2.95, fall) - 0.1 * sunk, lerp(1.4, -0.4, fall)], 0.9, s < 2.4 ? "run" : "idle", s * (s < 2.4 ? 0.8 : 0.5), 2);
        void dt;
      } },
    ],
  };
  return { kit, film };
}

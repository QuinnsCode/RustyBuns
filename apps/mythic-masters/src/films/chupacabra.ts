// The Chupacabra (#8258): a pen of goats at sundown, and the goats all look the same way. Then they look at you.
// Bound, it goes over the fence and into the Book the way you count to fall asleep. Lost, you are in the pen, with a bell on.
import * as THREE from "three";
import { box, group, Kit, lerp, mix, mulberry32, over, type Film, type P, post, solid } from "./kit.ts";

const YOU: P = [0.4, 0, 4.6], BOOK: P = [1.2, 0.04, 1.6];

/** A goat: a barrel, four legs, a tail that goes up, and a head that turns. A piece of the set, not a beast of the game's. */
function goat(coat: number, seed: number) {
  const r = mulberry32(seed), dark = new THREE.Color(coat).multiplyScalar(0.45).getHex(), g = new THREE.Group(), horn = 0x8d7f6a;
  const hide = { roughness: 1 }, at = (m: THREE.Mesh, p: P, z = 0) => { m.position.set(...p); m.rotation.z = z; return m; };
  g.add(at(solid(new THREE.CapsuleGeometry(0.2, 0.44, 6, 14).rotateZ(Math.PI / 2).scale(1, 1.12, 0.92), coat, hide), [0, 0.66, 0]), at(solid(new THREE.CapsuleGeometry(0.125, 0.22, 4, 10), coat, hide), [0.36, 0.84, 0], -0.65), at(solid(new THREE.ConeGeometry(0.045, 0.2, 6), dark), [-0.43, 0.86, 0], 0.5));
  for (const x of [-0.24, 0.24]) for (const z of [-0.11, 0.11]) g.add(post(0.038, 0.5, coat, [x, 0.06, z], 0.055), post(0.044, 0.08, 0x241c16, [x, 0, z]));
  const head = new THREE.Group(); head.position.set(0.46, 1, 0);
  head.add(at(solid(new THREE.SphereGeometry(0.115, 14, 10).scale(1.1, 1.05, 0.88), coat, hide), [0.02, 0.05, 0]), at(solid(new THREE.CapsuleGeometry(0.062, 0.14, 4, 10).rotateZ(Math.PI / 2), coat, hide), [0.15, 0, 0], -0.32), at(solid(new THREE.SphereGeometry(0.058, 8, 6), dark), [0.25, -0.045, 0]), at(solid(new THREE.ConeGeometry(0.032, 0.17, 6), 0xd8cfc0), [0.16, -0.14, 0], Math.PI - 0.2));
  for (const s of [-1, 1]) {
    const ear = solid(new THREE.SphereGeometry(0.07, 8, 6).scale(0.55, 0.3, 1.5), coat, hide); ear.position.set(-0.02, 0.06, s * 0.17); ear.rotation.x = s * 0.35;
    const h = solid(new THREE.TorusGeometry(0.13, 0.021, 6, 12, 1.9), horn); h.position.set(-0.12, 0.13, s * 0.055); h.rotation.set(s * 0.18, 0, 0.1);
    // slot pupils, sideways: the part of a goat that is never quite right
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.024, 10, 8), new THREE.MeshStandardMaterial({ color: 0xe8b83a, emissive: 0xc88a20, emissiveIntensity: 0.55, roughness: 0.2 })); eye.position.set(0.085, 0.075, s * 0.088);
    const slot = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.009, 0.012), new THREE.MeshBasicMaterial({ color: 0x050302 })); slot.position.set(0.09, 0.075, s * 0.108);
    head.add(ear, h, eye, slot);
  }
  g.add(head); g.scale.setScalar(0.95 + r() * 0.3);
  return { g, head, off: r() * 6 };
}

export function set(env: THREE.Texture | null, low: boolean) {
  const kit = new Kit({ top: 0x35305c, low: 0xe08a58, fog: [22, 150], key: [-20, 7, -13], keyColor: 0xffa860, keyPower: 4.2, fill: 1.9, fillColor: 0xd0a0a8, disc: { at: [-150, 19, -178], size: 30, color: 0xffdca0, glow: 0.6 } }, env, low);
  const land = (x: number, z: number) => Math.sin(x * 0.18 + 1) * 0.12 + Math.sin(z * 0.22) * 0.1 - 0.08 + Math.max(0, Math.hypot(x, z) - 24) * 0.05;
  kit.ground("sand", 0x9a6844, land); kit.ridge(175, 21, 0xb8695a, "mesas", 6); kit.ridge(120, 9, 0x824450, "mesas", 11);
  kit.grow("saguaro", [[-9, -9, 5.5], [13, -13, 6.5], [-17, 3, 5], [9.5, 8, 4.5], [-24, -22, 6], [25, -30, 7]], land, 0xb09a90);
  kit.grow("sage", kit.scatter(70, [6.5, 34], [0.4, 0.9], 3), land, 0xb49a8c); kit.grow("prickly-pear", kit.scatter(16, [7, 24], [0.6, 1.2], 13), land, 0xb4a090); kit.grow("agave", [[-3.6, 6.5, 0.8], [3.5, 7, 0.7], ...kit.scatter(12, [7, 22], [0.5, 0.9], 17)], land, 0xb4a090); kit.grow("rock", kit.scatter(16, [8, 30], [0.4, 1.5], 23), land, 0xc08a68);
  // the pen: crooked posts and rails, 10 m by 7, you leaning on the near side
  const rail = 0x6a5140; for (const z of [-4, 3.4]) { for (let i = 0; i <= 6; i++) kit.add(post(0.07, 1.25 + (i % 3) * 0.08, rail, [-5 + i * 1.67, -0.1, z])); for (const y of [0.45, 0.95]) { const b = box(10.2, 0.08, 0.06, rail, [0, y, z]); b.rotation.z = 0.008 * (z > 0 ? 1 : -1); kit.add(b); } }
  for (const x of [-5, 5]) { for (let i = 1; i < 4; i++) kit.add(post(0.07, 1.3, rail, [x, -0.1, -4 + i * 1.85])); for (const y of [0.45, 0.95]) kit.add(box(0.06, 0.08, 7.4, rail, [x, y, -0.3])); }
  // a windmill, a trough, the mud house with its lamp on
  const vane = new THREE.Group(); for (let i = 0; i < 12; i++) { const b = box(0.24, 1.15, 0.03, 0x8f8a84, [0, 0.78, 0]); b.rotation.y = 0.5; const arm = group(b); arm.rotation.z = (i / 12) * Math.PI * 2; vane.add(arm); } vane.position.set(0, 7.3, 0.35);
  const tower = new THREE.Group(); for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) { const l = post(0.05, 7.3, 0x51423a, [x * 0.55, 0, z * 0.55], 0.04); l.rotation.set(z * -0.075, 0, x * 0.075); tower.add(l); } for (const y of [1.6, 3.4, 5.2]) { const w = 1.6 - y * 0.2; tower.add(box(w, 0.05, 0.05, 0x51423a, [0, y, w / 2]), box(w, 0.05, 0.05, 0x51423a, [0, y, -w / 2])); }
  kit.add(group(tower, vane), [7.4, 0, -10.5], 0.35); kit.add(box(1.7, 0.4, 0.55, 0x7a7470, [-3.4, 0.2, -2.9], { metalness: 0.6, roughness: 0.5 }));
  kit.add(group(box(5, 2.7, 4, 0x9a6448, [0, 1.3, 0], { roughness: 1 }), box(0.95, 1.9, 0.1, 0x3a2820, [-0.9, 0.95, 2.02]), box(0.8, 0.7, 0.1, 0xffb050, [1.2, 1.5, 2.02], { emissive: 0xff9030, emissiveIntensity: 1.5 }), ...[-1.8, -0.6, 0.6, 1.8].map((x) => { const v = post(0.09, 0.9, 0x4a382c, [x, 2.2, 2]); v.rotation.x = Math.PI / 2; return v; })), [-10.5, 0, -12], 0.5);
  const herd = ([[-2.7, -1.2, 0xd9cdbb], [-1.3, 0.5, 0x8a6a4c], [0.3, -0.7, 0xece4d6], [1.9, 0.9, 0x5a4a40], [2.9, -1.5, 0xb89a74], [-0.7, -2.5, 0x6d5644], [1.4, -2.7, 0xd0bfa6], [-3.6, 1.3, 0xa88a6a], [3.9, 0.6, 0xe4d8c4], [0.5, 2, 0x9a7a58]] as const).map(([x, z, c], i) => ({ ...goat(c, i + 2), p: [x, 0, z] as P, yaw: i * 1.9 }));
  for (const { g, p, yaw } of herd) kit.add(g, p, -yaw);
  /** Every goat's head: chewing at whatever it likes, or (`k` 1, one after another from `t0`) all of them on one spot. */
  const turn = (t: number, to: P, t0: number, from?: P) => herd.forEach(({ g, head, p, yaw, off }, i) => {
    g.visible = true; const k = over(t, t0 + i * 0.055, t0 + 0.28 + i * 0.055), aim = (q: P) => { const a = Math.atan2(q[2] - p[2], q[0] - p[0]) - yaw; return Math.max(-2.5, Math.min(2.5, Math.atan2(Math.sin(a), Math.cos(a)))); };
    const idle = from ? aim(from) : Math.sin(t * 0.5 + off) * 0.9, a = lerp(idle, aim(to), k);
    head.rotation.set(0, -a, (from ? 0 : lerp(-0.5 + 0.35 * Math.sin(t * 0.7 + off * 2), 0.08, k)) + (k < 0.5 && !from ? 0.05 * Math.sin(t * 11 + off) : 0));
  });
  const dust = kit.mist(0xe8a878, 0.12, [[-9, 0.6, -7], [6, 0.5, -9], [0, 0.6, 9], [-4, 1, -18]], 18), it = kit.beast("chupacabra", 1.9), you = kit.you(), book = kit.book(1.7);
  const rock = kit.prop(solid(new THREE.IcosahedronGeometry(1, 1).scale(1.15, 0.75, 0.95), 0x8a5038, { roughness: 1, flatShading: true }));
  const kick = kit.puffs(0xe0a070, [[9.25, [0.7, 0.1, 6.4]], [9.4, [0.2, 0.1, 6.2]]], 0.9, 1), hop = kit.puffs(0xe0a070, [[0.65, [-0.4, 0.1, 4.6]], [1.85, [1.2, 0.1, 1.6]]], 0.8, 0.9), fall = kit.puffs(0xe0a070, [[0.62, [0.2, 0.1, 4.6]]], 1.3, 1.2);
  const bell = kit.prop(solid(new THREE.CylinderGeometry(0.05, 0.085, 0.13, 10), 0xc9973a, { metalness: 0.8, roughness: 0.3 })), WEST: P = [-40, 1, 2];

  const film: Film = {
    entrance: [
      { cam: (u) => ({ from: mix([3.3, 1.5, 7.4], [2.7, 1.5, 6.8], u), at: [-0.8, 1.05, -1], fov: 42 }), act: (u, s) => { kit.lit([0, 0, 1], 11); dust(s); vane.rotation.z = s * 0.7; turn(s, WEST, 99); you.at(YOU, -Math.PI / 2 - 0.2, "idle", s); } },
      { cam: (u) => ({ from: mix([1.6, 1.12, 3.1], [1.3, 1.1, 2.7], u), at: [-0.6, 0.95, -0.8], fov: 40 }), act: (u, s) => { kit.lit([0, 0, 0], 7); dust(3 + s); vane.rotation.z = 2.1 + s * 0.7; turn(s, WEST, 0.75); } },
      { cam: (u) => ({ from: mix([-1.5, 1.35, -3.3], [-1.2, 1.4, -3], u), at: mix([0.2, 1.15, 4.6], [0.6, 1.2, 5], u), fov: 40 }), act: (u, s, dt) => {
        kit.lit([0, 0, 2], 10); dust(5.6 + s); you.at(YOU, lerp(-Math.PI / 2 - 0.2, -Math.PI, over(s, 0.1, 0.7)), "look", 1 + s);
        // whatever it is, it is walking. They follow it round. They stop at you.
        const a = lerp(Math.PI, Math.PI / 2 - 0.07, over(s, 0.5, 2.1)); turn(9, [Math.cos(a) * 9, 1, 3 + Math.sin(a) * 6], 0); void dt;
      } },
      { cam: (u, s) => ({ from: mix([-0.5, 0.75, 9.9], [-0.3, 0.65, 9.6], u), at: mix([0.9, 1.6, 5.6], [0.9, 2.3, 6.4], over(s, 1.2, 2.2)), fov: 54 }), act: (u, s, dt) => {
        kit.lit([0, 0, 5], 7); kick(8 + s); rock.on([2.4, 0.1, 6.2]); turn(9, [0.5, 1, 5.5], 0); you.at([-1.1, 0, 4.7], lerp(-Math.PI, -Math.PI * 1.8, over(s, 1.3, 1.9)), "idle", s);
        const up = over(s, 0.3, 1), go = over(s, 1.9, 2.85) ** 1.6; it.at([lerp(2.4, 0.5, go), lerp(0.72, -0.35, go), lerp(6.2, 7.6, go)], lerp(-2.7, -4.3, over(s, 1.45, 2)), s, dt, { look: s < 1.45 ? [-1.1, 1.4, 4.7] : [-0.3, 0.9, 9.6], pitch: lerp(-0.45, -0.15, up), throws: ["ultimate", Math.min(0.5, s * 0.17)] });
      } },
    ],
    bind: [
      { cam: (u) => ({ from: mix([0.95, 1.1, -0.35], [1.1, 1.15, 0], u), at: mix([-0.3, 1.6, 5], [1, 0.6, 2], over(u, 0.4, 0.95)), fov: 58 }), act: (u, s, dt) => {
        kit.lit([0.5, 0, 3], 9); dust(s); hop(s); turn(9, mix([-1, 1, 5], BOOK, over(s, 0.6, 1.8)), 0); herd[9]!.g.visible = false; book.draw(null); book.at(BOOK, -0.4, 1 - over(s, 1.95, 2.1), 0.8);
        const run = over(s, -0.4, 0.7), j = over(s, 0.65, 1.8), p: P = j > 0 ? [lerp(-0.4, 1.2, j), Math.sin(j * Math.PI) * 1.35, lerp(4.6, 1.6, j)] : [lerp(-4, -0.4, run), 0, lerp(6.6, 4.6, run)];
        if (j < 0.99) it.at(p, j > 0 ? -1.08 : -0.5, s, dt, { fly: j > 0, pitch: j > 0 ? lerp(0.6, -0.9, j) : 0, into: { p: BOOK, k: over(j, 0.55, 1) } });
      } },
      { cam: (u) => ({ from: mix([2.9, 1.75, 4.1], [2.7, 1.6, 3.8], u), at: [0.9, 0.55, 1], fov: 44 }), act: (u, s) => { kit.lit(BOOK, 6); dust(2.5 + s); book.at(BOOK, -0.4, 0); turn(s, BOOK, s > 0.2 ? -9 : 0); if (s > 1.1) herd.forEach(({ head, off }, i) => { if (i !== 9) head.rotation.set(0, Math.sin(s + off) * 0.8 * over(s, 1.1, 1.6), 0.05 * Math.sin(s * 11 + off)); }); const nod = herd[9]!; nod.head.rotation.z = -0.5 + 0.04 * Math.sin(s * 10); } },
    ],
    loss: [
      { cam: (u) => ({ from: [-3, 0.7, 4.1], at: mix([0.7, 1.6, 5.2], [0.6, 1.4, 5], u), fov: 56, roll: 0.09 * u }), act: (u, s, dt) => { kit.lit([0, 0, 4], 7); fall(s); turn(9, YOU, 0); you.at(YOU, -Math.PI * 0.65, "idle", s, over(s, 0.3, 0.65)); it.at(mix([2.6, 0.2, 7], [1.5, 0.1, 5.5], over(s, 0, 0.5)), -Math.PI / 2 - 0.1, s, dt, { look: YOU, throws: ["heavy", 0.2 + u * 0.5] }); } },
      { cam: (u) => ({ from: mix([-0.85, 1.35, 3], [-1.25, 1.65, 5.9], u), at: mix([-0.3, 1.15, 0.2], [-0.5, 1, -0.5], u), fov: 42 }), act: (u, s, dt) => {
        kit.lit([0, 0, 0], 8); dust(s); vane.rotation.z = s * 0.7; const me: P = [-0.35, 0, 0.35]; you.at(me, 1.9, "idle", s); bell.on([me[0] + 0.14, 1.36, me[2] + 0.23]); bell.rotation.z = 0.35 * Math.sin(s * 9) * Math.exp(-((s * 1) % 1.6) * 2);
        turn(s, me, -9); it.at([-6 - s * 3.4, 0, -9 - s * 1.2], Math.PI + 0.34, s, dt);
      } },
    ],
  };
  return { kit, film };
}

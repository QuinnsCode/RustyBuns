// The Rougarou (#8258): a Saturday dance on the bayou, and a man who counts his steps, because it cannot count past
// twelve. Tonight he takes a thirteenth. Bound, it is still counting. Lost, you are still going when the
// band has gone home.
import * as THREE from "three";
import { box, group, Kit, lerp, mix, over, type Film, type P, post, solid } from "./kit.ts";
import { STEPS } from "./script.ts";

const FLOOR = 0.6, BOOK: P = [0, FLOOR, 0.6];

export function set(env: THREE.Texture | null, low: boolean) {
  const kit = new Kit({ top: 0x0c1220, low: 0x2c3b40, fog: [12, 62], key: [10, 14, -16], keyColor: 0xb0c8d8, keyPower: 2, fill: 0.75, fillColor: 0x66787c, stars: true, disc: { at: [46, 62, -180], size: 28, color: 0xf0e8cc, glow: 0.4 } }, env, low);
  kit.ground("mud", 0x3a3f2e, (x, z) => (Math.hypot(x, z) < 11 ? -0.1 : -0.5) + Math.sin(x * 0.5 + z * 0.3) * 0.08); kit.ridge(80, 19, 0x141c20, "trees", 4);
  const wet = solid(new THREE.PlaneGeometry(170, 170).rotateX(-Math.PI / 2), 0x18262a, { roughness: 0.12, metalness: 0.35 }); wet.castShadow = false; kit.add(wet, [0, -0.34, 0]);
  kit.grow("bald-cypress", kit.scatter(26, [13, 48], [9, 15], 7), () => -0.5, 0x8a9a90); kit.grow("cypress-knees", kit.scatter(24, [9.5, 26], [0.5, 1.2], 9), () => -0.5, 0x9aa294); kit.grow("palmetto", [...kit.scatter(26, [8.6, 20], [0.8, 1.5], 12), [-3.4, 9, 1.5], [3.9, 9.4, 1.3]], () => -0.3, 0x9aa890);
  // the hall: a floor over the water, posts, a tin roof with nothing under it but lanterns
  const plank = 0x7a5638; for (let i = 0; i < 30; i++) { const b = box(0.49, 0.12, 13, i % 4 === 1 ? 0x6d4b30 : i % 4 === 3 ? 0x86603f : plank, [-7.25 + i * 0.5, FLOOR - 0.06, 0], { roughness: 0.55 }); b.castShadow = false; kit.add(b); }
  for (const x of [-7.2, -3.6, 0, 3.6, 7.2]) for (const z of [-6.3, 6.3]) if (!(x === 0 && z > 0)) kit.add(group(post(0.13, 4.2, 0x57402e, [x, -0.6, z]), box(0.7, 0.1, 0.1, 0x57402e, [x, 3.3, z])));
  for (const z of [-6.3, 6.3]) kit.add(box(15, 0.22, 0.2, 0x57402e, [0, 3.6, z])); for (const x of [-7.2, -2.4, 2.4, 7.2]) kit.add(box(0.16, 0.2, 13, 0x4a3626, [x, 3.72, 0]));
  for (const x of [-7.2, 7.2]) kit.add(box(0.08, 0.1, 12.6, 0x57402e, [x, 1.5, 0])); kit.add(box(15, 0.1, 0.08, 0x57402e, [0, 1.5, -6.3]));
  const lights = ([[-4.6, -3.2], [0, -4.4], [4.6, -3.2], [-4.6, 2.2], [4.6, 2.2], [0, 0.4]] as const).map(([x, z], i) => { const l = kit.lamp(0xffb45c, i < 4 && low ? 0 : 13, 12, 0.95); l.position.set(x, 3.05, z); return l; });
  for (let i = 0; i < 26; i++) { const g = kit.glow(i % 3 ? 0xffc46a : 0xff7a4a, 0.3, 0.9); kit.add(g, [-6.5 + (i % 13) * 1.08, 3.35 - Math.sin(((i % 13) / 12) * Math.PI) * 0.4, i < 13 ? -5.9 : 5.6]); }
  const glow = (k: number) => lights.forEach((l) => l.power(k));
  const mist = kit.mist(0x8fa49c, 0.13, [[-10, 0.5, -10], [8, 0.4, -12], [0, 0.4, 11], [13, 0.8, 2]], 16);

  // the dancers, in pairs, and the man on his own
  const dress = ["#b8443c", "#3d7f8a", "#c98f3a", "#7a4a78", "#4f7d50"], suit = ["#33363f", "#4a3a30", "#2f4048", "#54443a", "#3a3a44"], skins = ["#8a5636", "#d9a077", "#6a4028", "#c68a5e", "#a86c44"];
  const pairs = dress.slice(0, low ? 3 : 5).map((d, i) => ({ her: kit.person(i % 2 ? "curvy" : "slender", { top: "shirt", hair: i % 2 ? "curly" : "long", hat: "none" }, { top: d, topDark: d, trim: "#f0e6d0", bottom: d, bottomDark: d, skin: skins[i]!, hair: "#2a1b12" }, i + 3), him: kit.person(i % 2 ? "stocky" : "average", { top: "shirt", hair: "short", hat: i % 3 ? "none" : "bucket" }, { top: "#d8cdb8", topDark: "#b8ab92", trim: suit[i]!, bottom: suit[i]!, bottomDark: suit[i]!, skin: skins[(i + 2) % 5]!, hair: "#1a1614", hat: suit[i]! }, i + 13), a: (i / 5) * 6.28 }));
  const skirt = pairs.map(({ her }, i) => { const m = solid(new THREE.CylinderGeometry(0.15, 0.36, 0.62, 18, 1, true), new THREE.Color(dress[i]).getHex(), { side: THREE.DoubleSide }); m.position.y = -0.24; her.h.bones.hips.add(m); return m; }); void skirt;
  const man = kit.person("lanky", { top: "puffer", hair: "short", hat: "campaign" }, { top: "#26242c", topDark: "#17161c", trim: "#6a2026", bottom: "#1e1c22", bottomDark: "#141318", skin: "#b98a68", hair: "#1a1410", hat: "#1c1a20", hatDark: "#100f14", band: "#7a2a2a" }, 41);
  /** The floor at second `t`: they turn about each other and all of it turns round the middle, until `halt`. */
  const dance = (t: number, dt: number, wide = 4.2, halt = 1, back = 0) => pairs.forEach(({ her, him, a }) => {
    const b = a + t * 0.32 * halt, spin = t * 1.9 * halt + a * 3, r = wide + back, c: P = [Math.cos(b) * r * 1.25, FLOOR, Math.sin(b) * r - 0.4], d = 0.24, v = 0.9 * halt;
    her.at([c[0] + Math.cos(spin) * d, FLOOR, c[2] + Math.sin(spin) * d], halt ? spin + Math.PI : Math.atan2(-c[2], -c[0]), v, dt); him.at([c[0] - Math.cos(spin) * d, FLOOR, c[2] - Math.sin(spin) * d], halt ? spin : Math.atan2(-c[2], -c[0]), v, dt);
  });
  // chalk on the boards: a mark for every step
  const chalk = STEPS.map((_, i) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(0.05, 0.34).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: i === 12 ? 0xc23a28 : 0xf0ead8, transparent: true, opacity: 0.85 })); m.position.set(-1.05 + (i % 6) * 0.2 + Math.floor(i / 6) * 0.03, FLOOR + 0.008, 1.3 + Math.floor(i / 6) * 0.5); m.rotation.y = 0.12 * Math.sin(i * 5); return kit.prop(m); });
  const marks = (t: number) => STEPS.forEach((s, i) => { if (t >= s) chalk[i]!.on(); });
  /** Where his step has taken him by second `t`: a pace to the side for each, and back. */
  const paces = (t: number) => STEPS.slice(0, 12).reduce((x, s, i) => x + (i % 6 < 3 ? 1 : -1) * 0.26 * over(t, s - 0.2, s + 0.05), -0.4);
  const wolf = kit.beast("rougarou", 1.45), you = kit.you(), book = kit.book(1.7), hat = kit.prop(group(solid(new THREE.CylinderGeometry(0.27, 0.27, 0.02, 24), 0x1c1a20), solid(new THREE.CylinderGeometry(0.11, 0.14, 0.15, 16).translate(0, 0.08, 0), 0x1c1a20), solid(new THREE.CylinderGeometry(0.145, 0.145, 0.035, 16).translate(0, 0.03, 0), 0x7a2a2a)));
  const me: P = [-2.6, FLOOR, 4.6];

  const film: Film = {
    entrance: [
      { cam: (u) => ({ from: mix([-2.1, 1.7, 9.9], [-1.7, 1.75, 8.9], u), at: [0, 1.7, -0.5], fov: 44 }), act: (u, s, dt) => { kit.lit([0, 1, 0], 11); mist(s); glow(1); you.at(me, -0.9, "idle", s); dance(s, dt); man.at([paces(s), FLOOR, 0.6], Math.PI / 2, 0, dt); } },
      { cam: (u) => ({ from: mix([-1.9, 0.98, 3], [-1.3, 0.94, 2.75], u), at: mix([-0.35, 0.95, 0.7], [-0.25, 0.8, 0.9], u), fov: 40 }), act: (u, s, dt) => { const t = 2.6 + s; kit.lit([0, 0.6, 1], 6); glow(1); marks(t); dance(t, dt, 4.4); man.at([paces(t), FLOOR, 0.6], Math.PI / 2, STEPS.some((x) => t > x - 0.2 && t < x + 0.05) ? 1 : 0, dt); } },
      { cam: (u) => ({ from: mix([-1.5, 2.15, 3.5], [-1, 2.1, 2.9], u), at: mix([-0.2, 1.95, 0.5], [-0.3, 2.05, 0.6], u), fov: 36 }), act: (u, s, dt) => {
        const t = 6 + s, halt = t < 7.7 ? 1 : 0; kit.lit([0, 1, 1], 7); marks(t); glow(1 - 0.45 * over(s, 1.6, 2.4)); // twelve. The band stops, and so do they
        dance(halt ? t : 7.7, dt, 4.4, halt || 0.0001); man.at([paces(t), FLOOR, 0.6], Math.PI / 2 + 0.25, halt && STEPS.some((x) => t > x - 0.2 && t < x + 0.05) ? 1 : 0, dt); man.h.bones.head.rotation.x = 0.5 * over(s, 0, 0.8) - 0.6 * over(s, 1.9, 2.5);
      } },
      // his boots, the twelve marks, and one more
      { cam: (u) => ({ from: mix([-0.35, 1.5, 4.1], [-0.45, 1.35, 3.7], u), at: [-0.6, 0.75, 1.7], fov: 44 }), act: (u, s, dt) => {
        const t = 7.9 + s, step = over(t, 8.5, 8.9); kit.lit([-0.5, 0.6, 1.5], 5); marks(t); glow(0.55); dance(7.7, dt, 4.4, 0.0001); man.at([lerp(-0.4, -0.75, step), FLOOR, lerp(0.75, 1.95, step)], Math.PI / 2, step > 0 && step < 1 ? 1 : 0, dt);
      } },
      { cam: (u, s) => ({ from: mix([-0.35, 0.95, 6.1], [-0.45, 0.95, 5.6], u), at: mix([-0.3, 1.7, 0.4], [-0.35, 2.35, 0.4], over(s, 0.6, 1.4)), fov: 50, roll: -0.03 * u }), act: (u, s, dt) => {
        const t = 9.3 + s, on = s < 0.4 ? 0 : 0.42 + 0.1 * Math.sin(s * 23); kit.lit([0, 1, 1], 9); marks(t); glow(on); you.at([-1.75, FLOOR, 3.1], -0.95, "idle", s);
        dance(7.7, dt, 4.4, 0.0001, 1.5 * over(s, 0.8, 1.6)); { hat.on([-0.75, FLOOR + 0.01, 1.7], 0); wolf.at([0.1, FLOOR, 0.3], Math.PI / 2 + 0.35, s, dt, { look: [-1.75, 2, 3.1], pitch: lerp(-0.4, 0.06, over(s, 0.75, 1.5)), ...(s > 1.5 && { throws: ["ultimate", Math.min(0.55, (s - 1.5) * 0.38)] }) }); }
      } },
    ],
    bind: [
      { cam: (u) => ({ from: mix([2.6, 1.55, 5.2], [1.6, 1.9, 3.4], over(u, 0.15, 1)), at: mix([-0.1, 2, -0.4], [0, 1, 0.4], over(u, 0.35, 1)), fov: 54 }), act: (u, s, dt) => {
        kit.lit(BOOK, 7); mist(s); glow(0.55); dance(10.4, dt, 4.4, 0.0001, 1.5); const n = Math.min(13, Math.floor((s - 0.3) / 0.2) + 1);
        book.draw((x) => { x.lineWidth = 13; for (let i = 0; i < n; i++) { x.strokeStyle = i === 12 ? "#a02018" : "#3a1c0c"; const c = i % 6, row = Math.floor(i / 6), px = i === 12 ? 780 : (row ? 610 : 100) + c * 58; x.beginPath(); x.moveTo(px, (i === 12 ? 480 : 220) + (c % 2) * 8); x.lineTo(px - 8, i === 12 ? 620 : 390); x.stroke(); } });
        book.at(BOOK, 0, 1 - over(s, 3.05, 3.2), 0.9); // bent double over it, a claw on the page, and the page is winning
        const k = over(s, 1.9, 3.05); lights[5]!.power(0); if (k < 0.99) wolf.at([0.1, FLOOR, -0.75], Math.PI / 2, s, dt, { look: BOOK, pitch: -0.5 * over(s, 0, 0.7) - 0.04 * Math.sin(s * 15.7), into: { p: BOOK, k: k ** 1.4 } });
      } },
      { cam: (u) => ({ from: mix([-1.3, 1.45, 2.4], [-1.5, 1.6, 2.9], u), at: [0.3, 0.95, -0.3], fov: 42 }), act: (u, s, dt) => { kit.lit(BOOK, 7); glow(lerp(0.55, 1, u)); book.at(BOOK, 0, 0); hat.on([0.62, FLOOR + 0.01, 0.9], 0.4); dance(7.7 + Math.max(0, s - 0.6) * 0.8, dt, 4.4, s > 0.6 ? 1 : 0.0001, 1.5 * (1 - u)); } },
    ],
    loss: [
      { cam: (u, s) => { const a = s * 2.9 - 1.3; return { from: [Math.cos(a) * 4, 1.6, Math.sin(a) * 4], at: [0, 2, 0], fov: 50, roll: 0.08 * Math.sin(s * 2) }; }, act: (u, s, dt) => { kit.lit([0, 1, 0], 8); glow(1); dance(s * 2.4, dt, 4.7); const a = s * 3.4; wolf.at([Math.cos(a) * 0.62, FLOOR, Math.sin(a) * 0.62], a + Math.PI, s, dt, { look: [0, 2, 0], pitch: 0.12 }); you.at([-Math.cos(a) * 0.42, FLOOR, -Math.sin(a) * 0.42], a, "walk", s * 1.4); } },
      { cam: (u) => ({ from: mix([0.9, 1, 4.9], [0.6, 1.45, 6.2], u), at: [0.6, 1.5, 0], fov: 46 }), act: (u, s, dt) => { kit.lit([0, 1, 0], 9); mist(s); glow(0.3); const a = s * 1.7; you.at([Math.cos(a) * 0.5, FLOOR, Math.sin(a) * 0.5], a + Math.PI / 2, "walk", s); hat.on([1.9, FLOOR + 0.01, 2.2], 0.7); void dt; } },
    ],
  };
  return { kit, film };
}

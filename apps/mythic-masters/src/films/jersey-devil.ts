// The Jersey Devil (#8258): snow on the roof at Leeds Point, and hoofprints that nobody is standing in. They come down
// the slope one at a time, towards you, and stop. Bound, its own prints walk it onto the page. Lost, it leaves you up there.
import * as THREE from "three";
import { box, gable, group, Kit, lerp, mix, over, type Film, type P, post, solid } from "./kit.ts";
import { PRINTS } from "./script.ts";

const EAVE = 3, RISE = 2.7, DEEP = 6.8, SLOPE = Math.atan2(RISE, DEEP / 2);
/** A spot on the near side of the roof: `x` along it, `v` 0 at the ridge to 1 at the eave. */
const roof = (x: number, v: number): P => [x, EAVE + RISE * (1 - v) + 0.35, v * (DEEP / 2)];
const DOOR: P = [-2.4, 0, 9.4], RIDGE: P = [0.5, EAVE + RISE + 0.25, 0], STACK: P = [2.7, 7.1, -0.2];

export function set(env: THREE.Texture | null, low: boolean) {
  const kit = new Kit({ top: 0x0a1226, low: 0x3a4a66, fog: [14, 95], key: [17, 9, -4], keyColor: 0xbcd0ff, keyPower: 3.4, fill: 1.15, fillColor: 0x7088b8, stars: true, disc: { at: [58, 66, -190], size: 34, color: 0xf4ecd4, glow: 0.4 } }, env, low);
  const land = (x: number, z: number) => Math.sin(x * 0.21) * 0.18 + Math.sin(z * 0.17 + x * 0.1) * 0.2 - 0.25 + (Math.abs(x) + Math.abs(z) > 26 ? 0.4 : 0);
  kit.ground("snow", 0x9fb0cc, land);
  kit.ridge(120, 17, 0x1c2740, "trees", 2); kit.ridge(78, 13, 0x121b30, "trees", 5);
  kit.grow("pitch-pine", [...kit.scatter(46, [15, 52], [7, 13], 4, (x, z) => !(Math.abs(x) < 9 && z > -3 && z < 24)), [-7.5, 3, 9], [8.2, -2.5, 11]], land, 0x9aa6c0);
  kit.grow("blueberry", kit.scatter(26, [8, 24], [0.5, 1], 8, (x) => Math.abs(x) > 5), land, 0x8a96b0);
  // the house: boards, a lit window, snow on the roof and the sills
  const wood = 0x4a3f3a, snow = 0xdfe8fa;
  const house = group(box(8.4, EAVE + 0.3, 6, wood, [0, EAVE / 2 - 0.1, 0]), box(1.3, 2.2, 0.14, 0x2a1c16, [-1.4, 1, 3.03]));
  for (let i = 0; i < 10; i++) house.add(box(8.5, 0.05, 0.06, 0x2e2622, [0, 0.3 + i * 0.3, 3.03]));
  for (const x of [1.2, 3]) house.add(box(1.1, 1.2, 0.1, 0x201814, [x, 1.7, 3.03]), box(0.9, 1, 0.12, 0xffb45a, [x, 1.7, 3.05], { emissive: 0xff9a3a, emissiveIntensity: 1.6 }), box(0.05, 1, 0.16, 0x201814, [x, 1.7, 3.05]), box(0.9, 0.05, 0.16, 0x201814, [x, 1.7, 3.05]), box(1.3, 0.14, 0.3, snow, [x, 1.06, 3.12]));
  const ends = new THREE.Shape([new THREE.Vector2(-3, 0), new THREE.Vector2(3, 0), new THREE.Vector2(0, RISE - 0.1)]);
  const end = solid(new THREE.ExtrudeGeometry(ends, { depth: 8.3, bevelEnabled: false }).rotateY(Math.PI / 2).translate(-4.15, EAVE, 0), wood); house.add(end);
  const boards = gable(9.4, DEEP, RISE, 0x2c2624); boards.position.y = EAVE; const white = gable(9.5, DEEP + 0.1, RISE, snow); white.position.y = EAVE + 0.17; const drift = kit.layer("snow", 0xb4c4e2, 3); white.traverse((m) => { if (m instanceof THREE.Mesh) m.material = drift; });
  house.add(boards, white, box(1, 3.4, 1, 0x6a4a40, [STACK[0], 5.3, STACK[2]], { roughness: 1 }), box(1.25, 0.24, 1.25, 0x57392f, [STACK[0], 6.95, STACK[2]]));
  for (let i = 0; i < 26; i++) { const l = 0.18 + ((i * 7) % 5) * 0.09, ice = new THREE.Mesh(new THREE.ConeGeometry(0.035, l, 6).rotateX(Math.PI), new THREE.MeshStandardMaterial({ color: 0xcfe4ff, roughness: 0.1, transparent: true, opacity: 0.75 })); ice.position.set(-4.5 + i * 0.36, EAVE - 0.05 - l / 2, 3.68); house.add(ice); }
  kit.add(house); const window = kit.add(new THREE.PointLight(0xff9a4a, 26, 11, 1.7), [2, 1.7, 4.6]);
  // the fence you look over
  for (let i = -3; i < 6; i++) kit.add(group(post(0.07, 1.25, 0x3a302a, [i * 1.7 - 2.4, -0.2, 12.9]), box(0.2, 0.1, 0.2, snow, [i * 1.7 - 2.4, 1.07, 12.9])));
  kit.add(box(15, 0.09, 0.06, 0x3a302a, [0, 0.8, 12.9])); kit.add(box(15, 0.07, 0.12, snow, [0, 0.87, 12.9]));
  const mist = kit.mist(0x8fa4cc, 0.1, [[-12, 1, -6], [10, 1.2, 3], [-4, 0.7, 5], [16, 2, -14]]);

  // the prints: a cloven pair each, pressed as its second comes
  const at = PRINTS.map((_, i): P => roof(lerp(1.7, 0.35, i / 11) + (i % 2 ? 0.17 : -0.17), [0.05, 0.12, 0.2, 0.3, 0.39, 0.48, 0.56, 0.65, 0.73, 0.81, 0.9, 0.955][i]!));
  const hoof = new THREE.SphereGeometry(0.1, 12, 8).scale(0.5, 0.16, 1.2), pressed = new THREE.MeshBasicMaterial({ color: 0x1b2740, fog: true });
  const prints = at.map((p) => { const g = group(...[-1, 1].map((s) => { const m = new THREE.Mesh(hoof, pressed); m.position.x = s * 0.075; m.rotation.y = s * -0.12; return m; })); g.position.set(...p); g.rotation.x = SLOPE; g.scale.setScalar(0.95); return kit.prop(g); });
  const flurry = kit.puffs(0xeaf2ff, PRINTS.map((t, i) => [t, at[i]!]), 0.42), leap = kit.puffs(0xeaf2ff, [[8.9, RIDGE], [10.35, RIDGE], [10.4, roof(0.2, 0.3)]], 1.6, 1.2);
  const show = (t: number) => { PRINTS.forEach((p, i) => { if (t >= p) prints[i]!.on(); }); flurry(t); };
  const devil = kit.beast("jersey-devil", 2.1), you = kit.you(), book = kit.book(1.5);
  const slam = kit.puffs(0xeaf2ff, [[4.25, [0, 0.1, 8]]], 1.1, 1.1), drag = kit.puffs(0xeaf2ff, [0.3, 0.7, 1, 1.3, 1.6, 1.9].map((t, i) => [t, [0.1 * (i % 3), 0.1, 3.6 + i * 0.6]]), 0.9);
  const BOOK: P = [0, -0.05, 8];

  const film: Film = {
    entrance: [
      { cam: (u) => ({ from: mix([-4.6, 1.35, 16], [-3.9, 1.35, 14.4], u), at: [0.5, 3.1, 0], fov: 42 }), act: (u, s) => { kit.lit([0, 3, 2], 13); mist(s); show(s); you.at(DOOR, -Math.PI / 2 + 0.25, "idle", s); window.intensity = 26; } },
      { cam: (u) => ({ from: mix([-0.9, 3.62, 5.5], [-0.35, 3.72, 5], u), at: mix([1.2, 5.3, 0], [0.9, 4.7, 1.4], u), fov: 46 }), act: (u, s) => { kit.lit([0, 4, 1], 7); show(3.2 + s); } },
      { cam: (u) => ({ from: mix([1.5, 5.95, 0.7], [1.2, 5.75, 1], u), at: mix([-0.7, 2.7, 5], [-1.1, 2.1, 6], u), fov: 48 }), act: (u, s) => { kit.lit([-1, 2, 5], 9); show(6.4 + s); you.at(DOOR, -Math.PI / 2 + 0.25, "look", 1 + s); } },
      { cam: (u, s) => ({ from: mix([-3.5, 1.1, 12.7], [-3.3, 1, 12.3], u), at: mix([-0.6, 4.4, 0], mix([-0.4, 5, 0], [-1.4, 4.4, 6], over(s, 1.8, 2.6)), over(s, 0, 0.9)), fov: 47, roll: 0.03 * u }), act: (u, s, dt) => {
        kit.lit([0, 5, 3], 11); show(99); leap(8.5 + s); you.at([DOOR[0], 0, DOOR[2] + 0.5 * over(s, 0.9, 1.7)], -Math.PI / 2 + 0.25, "idle", s);
        // it was behind the ridge all along: up over it, wings out, and down the roof at you
        const up = over(s, 0.1, 0.8), dive = over(s, 1.7, 2.95), p = mix([0.4, 3.4 + 2.3 * up, -0.9], [-2.3, -0.7, 10.6], dive ** 1.1);
        devil.at(p, Math.PI / 2 + 0.15, s, dt, { fly: true, look: [-2.4, 1.6, 9.4], pitch: 0.15 * (1 - dive), ...(s > 1 && s < 1.9 && { throws: ["heavy", (s - 1) * 0.7] }) });
      } },
    ],
    bind: [
      { cam: (u) => ({ from: mix([-2.2, 1.05, 11.6], [-1.8, 0.85, 11.1], u), at: [0.1, 1.85, 6], fov: 54 }), act: (u, s, dt) => {
        kit.lit(BOOK, 9); drag(s); book.draw(null); book.at(BOOK, 0, 1, 0.6 + 0.4 * u);
        // it pulls for the house, and goes backwards
        devil.at([0.3 + Math.sin(s * 9) * 0.12, 0.5 + Math.sin(s * 5) * 0.15, lerp(3.2, 7, over(s, 0.2, 2.1))], -Math.PI / 2 + Math.sin(s * 6) * 0.2, s, dt, { fly: true, pitch: 0.45, into: { p: BOOK, k: 0.55 * over(s, 1.1, 2.1) } });
      } },
      { cam: (u) => ({ from: mix([0.35, 1.75, 9.05], [0.15, 1.45, 8.85], u), at: [0, 0, 8.02], fov: 40 }), act: (u, s, dt) => {
        kit.lit(BOOK, 4); const n = Math.min(9, Math.floor((s - 0.1) / 0.2) + 1);
        book.draw((x) => { for (let i = 0; i < n; i++) for (const d of [-1, 1]) { x.save(); x.translate(110 + i * 98, 400 - Math.sin(i * 0.75) * 120 + (i % 2 ? 44 : -44)); x.rotate(1.35 + Math.cos(i * 0.75) * 0.5); x.beginPath(); x.ellipse(d * 15, 0, 11, 28, d * -0.12, 0, 7); x.fill(); x.restore(); } });
        book.at(BOOK, 0, 1 - over(s, 1.95, 2.1), 0.9);
        const k = over(s, 0, 0.55); if (k < 0.99) devil.at([0, 0.5, 7], -Math.PI / 2, s, dt, { fly: true, pitch: 0.6, into: { p: [-0.35, 0.1, 8], k: lerp(0.6, 1, k) } });
      } },
      { cam: (u) => ({ from: mix([-1.2, 0.5, 9.9], [-1.35, 0.58, 10.15], u), at: [0.55, 0.85, 5], fov: 42 }), act: (u, s) => { kit.lit(BOOK, 9); slam(4.2 + s); show(99); book.at([BOOK[0], BOOK[1] + 0.07 * Math.max(0, Math.sin((s - 0.55) * 14)) * (s > 0.55 && s < 0.78 ? 1 : 0), BOOK[2]], 0.1, 0); } },
    ],
    loss: [
      { cam: (u) => ({ from: [-3.6, 0.8, 12.2], at: mix([-0.8, 2.8, 7], [0, 6, 5], u), fov: 56, roll: -0.04 * u }), act: (u, s, dt) => {
        kit.lit([0, 2, 6], 10); const y = 5.2 * u ** 1.7; devil.at([-1 + u, 1.7 + y, 7.4 - 2 * u], -Math.PI / 2, s, dt, { fly: true }); you.at([-1 + u, y + 0.2, 7.5 - 2 * u], Math.PI / 2, "look", s * 2, -0.18);
      } },
      { cam: (u) => ({ from: mix([-2.6, 5.3, 9.4], [-4.2, 5, 12.4], over(u, 0, 1)), at: mix([2.5, 7.5, 0], [2, 7, 0], u), fov: 36 }), act: (u, s, dt) => {
        kit.lit([2, 6, 0], 9); you.at([STACK[0], 7.07, STACK[2]], Math.PI * 0.62, "look", 1 + s);
        devil.at(mix([4.4, 9.4, -3], [22, 27, -70], over(s, 0, 3.7)), -1.25, s, dt, { fly: true });
      } },
    ],
  };
  return { kit, film };
}

// The Mothman (#8258): a wet road past the old bunkers, and two red lights a long way down it. You take them for a car.
// Bound, it circles the lit page like any moth, closer each time, and is pinned there. Lost, you are found on a bridge.
import * as THREE from "three";
import { box, group, Kit, lerp, mix, over, type Film, type P, post, solid } from "./kit.ts";

const YOU: P = [1, 0.02, 0], BOOK: P = [0, 0.02, -2.4], DECK = 9;

export function set(env: THREE.Texture | null, low: boolean) {
  const kit = new Kit({ top: 0x090b16, low: 0x2b2f42, fog: [10, 82], key: [-14, 16, -10], keyColor: 0xb4c0e8, keyPower: 2.2, fill: 0.95, fillColor: 0x6a7296, stars: true, disc: { at: [-26, 78, -190], size: 26, color: 0xe8dfca, glow: 0.35 } }, env, low);
  const land = (x: number, z: number) => Math.abs(x) < 3.4 ? -0.06 : -0.06 + Math.min(1.4, (Math.abs(x) - 3.4) * 0.12) + Math.sin(z * 0.3 + x) * 0.12;
  kit.ground("leaves", 0x3c4038, land);
  kit.ridge(125, 24, 0x171a2a, "hills", 4); kit.ridge(80, 14, 0x0e111d, "trees", 7);
  // the road: wet, so the red runs down it to you
  const wet = solid(new THREE.PlaneGeometry(6, 170).rotateX(-Math.PI / 2), 0x14161c, { roughness: 0.28, metalness: 0.25 }); wet.castShadow = false; kit.add(wet, [0, 0, -50]);
  for (let i = 0; i < 26; i++) kit.add(box(0.13, 0.015, 2, 0xb8a24a, [0, 0.008, 10 - i * 5]));
  for (const x of [-2.8, 2.8]) kit.add(box(0.1, 0.015, 170, 0x8a8c90, [x, 0.008, -50]));
  for (let i = 0; i < 12; i++) kit.add(post(0.06, 0.8, 0x7a6a58, [-3.4, -0.05, 6 - i * 2.4]));
  kit.add(box(0.08, 0.28, 29, 0x8d9096, [-3.33, 0.62, -7.4], { metalness: 0.7, roughness: 0.4 }));
  // the bunkers, turfed over, a steel door in each
  for (const [x, z, r] of [[9.5, -11, 4.6], [-10.5, -19, 5], [11, -30, 5], [-11, -40, 5]] as const) {
    const dome = solid(new THREE.SphereGeometry(r, 24, 12, 0, 6.3, 0, 1.57), 0x39402f); dome.scale.y = 0.72; const s = Math.sign(x);
    kit.add(group(dome, box(1.4, 3, 3.4, 0x74746c, [-s * (r - 0.6), 1.2, 0]), box(0.2, 2.1, 1.7, 0x3a2f2a, [-s * (r + 0.12), 1.05, 0], { metalness: 0.5, roughness: 0.6 })), [x, 0, z]);
  }
  kit.add(group(post(0.06, 2.5, 0x84868a), box(1.5, 0.95, 0.06, 0x2f5c44, [0, 2.2, 0.05]), box(1.36, 0.8, 0.07, 0x3b7153, [0, 2.2, 0.055]), ...[0.18, -0.02, -0.22].map((y, i) => box([0.9, 1.05, 0.6][i]!, 0.1, 0.08, 0xd6dccf, [0, 2.2 + y, 0.06]))), [3.5, 0, -13], -0.08);
  kit.grow("sugar-maple", kit.scatter(34, [9, 55], [7, 12], 6, (x) => Math.abs(x) > 7), land, 0x6d7080);
  kit.grow("hemlock", kit.scatter(18, [12, 45], [8, 13], 9, (x) => Math.abs(x) > 8), land, 0x6d7488);
  kit.grow("grass", [...kit.scatter(150, [3, 26], [0.35, 0.8], 12, (x) => Math.abs(x) > 3.7), [-2.95, 2.6, 0.7], [-3.1, 3.1, 0.8], [3.2, 2.3, 0.75]], land, 0x7e8468);
  const mist = kit.mist(0x7f8bb0, 0.13, [[-6, 0.8, -14], [5, 0.7, -22], [0, 1, -36], [-9, 1.4, -6], [8, 1, -5]], 20);

  // the lights: two of them, as wide apart as a small car's
  const eyes = [-1, 1].map(() => kit.lamp(0xff1a10, 26, 26, 1.5)), run = kit.add(new THREE.Mesh(new THREE.PlaneGeometry(2.6, 26).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xff1a10, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })));
  const beam = (p: P, gap: number, k: number, size = 1) => { eyes.forEach((e, i) => { e.position.set(p[0] + (i ? 1 : -1) * gap / 2, p[1], p[2]); e.scale.setScalar(size); e.power(k); }); run.position.set(p[0], 0.012, p[2] + 13); run.material.opacity = 0.035 * k; };
  /** The lights on its own eyes, a hand's width in front of them (towards `ahead` in z), wherever the wingbeat has put its head. */
  const stare = (k: number, size: number, ahead: number) => { moth.eyes().forEach((p, i) => { const e = eyes[i]!; e.position.copy(p); e.position.z += ahead; e.scale.setScalar(size); e.power(k * 0.18, k); }); run.material.opacity = 0; };
  const dark = () => beam([0, -50, 0], 1, 0);
  const moth = kit.beast("mothman", 2.3), you = kit.you(), book = kit.book(1.6);
  // the bridge you are found on
  const bridge = kit.prop(new THREE.Group()), steel = 0x5a6472;
  bridge.add(box(60, 0.3, 4, 0x33363e, [0, DECK - 0.15, 0]));
  for (const z of [-2, 2]) { for (let i = -10; i <= 10; i++) { bridge.add(box(0.16, 4.4, 0.16, steel, [i * 3, DECK + 2.2, z])); const x = box(0.12, 5.2, 0.12, steel, [i * 3 + 1.5, DECK + 2.2, z]); x.rotation.z = i % 2 ? 0.6 : -0.6; bridge.add(x); } bridge.add(box(62, 0.22, 0.22, steel, [0, DECK + 4.4, z]), box(62, 0.1, 0.1, steel, [0, DECK + 1.1, z])); }
  const bulb = kit.lamp(0xffc080, 16, 13, 0.7); 
  const river = kit.puffs(0x8fa0c8, [[0, [0, 6, 20]]], 4, 6);

  const film: Film = {
    entrance: [
      { cam: (u) => ({ from: mix([-2.35, 0.62, 5.6], [-1.75, 0.66, 4.6], u), at: [0.5, 1.15, -10], fov: 36 }), act: (u, s) => { kit.lit([0, 0, -2], 11); mist(s); you.at(YOU, -Math.PI / 2 - 0.1, "idle", s); beam([0, 0.85, lerp(-64, -28, u ** 1.4)], 1.5, 0.75 + 0.25 * u, 1.5); } },
      { cam: (u) => ({ from: [-2, 0.75, 3.2], at: mix([1.1, 1.35, -20], [1.3, 2.3, -20], over(u, 0.3, 1)), fov: 17 }), act: (u, s) => {
        kit.lit([0, 0, -12], 14); mist(4 + s); // they pass the sign, and then they are over it
        beam([lerp(0, 0.7, u), lerp(0.9, 4.1, over(u, 0.35, 1)), lerp(-38, -25, u)], 1.5, 1, 1.4);
      } },
      { cam: (u) => ({ from: mix([-0.55, 1.62, -2.5], [-0.35, 1.6, -2.2], u), at: [1, 1.5, 0.3], fov: 34 }), act: (u, s) => { kit.lit(YOU, 6); you.at([1 + 0.012 * Math.sin(s * 60), 0.02, 0.9 * over(s, 0.05, 0.4) ** 0.5], -Math.PI / 2 - 0.35, "idle", s, -0.1 * over(s, 0.05, 0.4)); /* a jump back, and then you can't move for shaking */ beam([0.6, lerp(3, 4.4, u), lerp(-9, -5, u)], 1.1, 1 + u); run.material.opacity = 0; } },
      { cam: (u, s) => ({ from: mix([2.35, 0.55, 5.2], [2.1, 0.5, 4.8], u), at: mix([0.4, 2.7, -4], [0.3, 3.9, -4], over(s, 0, 1)), fov: 46, roll: -0.04 * u }), act: (u, s, dt) => {
        kit.lit([0, 3, -2], 11); mist(8 + s); you.at([1, 0.02, 0.7], -Math.PI / 2 - 0.1, "look", 2 + s);
        const y = lerp(0.9, 1.9, over(s, 0, 1)) + Math.sin(s * 3) * 0.12, z = lerp(-6.5, -5, over(s, 0, 1)) + 5.4 * over(s, 2.5, 3.2) ** 2, p: P = [0.1, y, z];
        moth.at(p, Math.PI / 2, s, dt, { fly: true, look: YOU, ...(s > 0.9 && { throws: ["ultimate", Math.min(0.55, (s - 0.9) * 0.4)] }) });
        stare(1, 0.34, 0.2);
      } },
    ],
    bind: [
      { cam: (u) => ({ from: mix([-2.9, 0.75, 2.2], [-2.2, 0.6, 1.1], u), at: mix([0.1, 2.4, -3], [0.1, 1.45, -3], over(u, 0.1, 0.6)), fov: 52 }), act: (u, s, dt) => {
        kit.lit(BOOK, 9); mist(s); book.draw(null); book.at(BOOK, 0, 1, 1);
        // round the light, and round it closer
        const a = 1 + s * 2.9, r = lerp(3.6, 0.7, over(u, 0, 1)), p: P = [Math.cos(a) * r, lerp(1, 0.6, u), BOOK[2] + Math.sin(a) * r];
        moth.at(p, a + Math.PI / 2, s, dt, { fly: true, roll: 0.35, look: BOOK, into: { p: BOOK, k: lerp(0.25, 0.72, u) } }); dark();
      } },
      { cam: (u) => ({ from: mix([0.3, 1.7, -1.35], [0.12, 1.4, -1.55], u), at: [0, 0, -2.38], fov: 42 }), act: (u, s, dt) => {
        kit.lit(BOOK, 4); const k = over(s, 0.35, 1.1);
        book.draw((x) => { // spread flat, and pinned
          x.globalAlpha = k; x.translate(512, 350);
          for (const d of [-1, 1]) { x.beginPath(); x.moveTo(d * 14, -70); x.bezierCurveTo(d * 150, -260, d * 400, -270, d * 430, -190); x.bezierCurveTo(d * 410, -60, d * 250, 10, d * 150, 20); x.bezierCurveTo(d * 260, 60, d * 250, 230, d * 170, 245); x.bezierCurveTo(d * 90, 200, d * 40, 90, d * 14, 60); x.closePath(); x.globalAlpha = k * 0.82; x.fill(); x.globalAlpha = k; x.fillStyle = "#e9d9b0"; x.beginPath(); x.ellipse(d * 280, -150, 34, 26, 0, 0, 7); x.fill(); x.fillStyle = "#3a1c0c"; x.beginPath(); x.ellipse(d * 280, -150, 15, 12, 0, 0, 7); x.fill(); }
          x.beginPath(); x.ellipse(0, 10, 34, 130, 0, 0, 7); x.fill(); x.fillStyle = "#c81a10"; for (const d of [-1, 1]) { x.beginPath(); x.arc(d * 16, -92, 12, 0, 7); x.fill(); }
        });
        book.at(BOOK, 0, 1, 1); if (k < 0.95) { const a = 8.9 + s * 5; moth.at([Math.cos(a) * 0.5, 0.6 * (1 - k), BOOK[2] + Math.sin(a) * 0.5], a, s, dt, { fly: true, into: { p: BOOK, k: lerp(0.74, 0.97, k) } }); } dark();
      } },
      { cam: (u) => ({ from: mix([-1.5, 0.5, -0.2], [-1.7, 0.6, 0.1], u), at: [0.3, 0.45, -4], fov: 42 }), act: (u, s) => { kit.lit(BOOK, 9); mist(5 + s); const o = 1 - over(s, 0, 0.16); book.at(BOOK, 0, o, o); beam([0, 0.3, -2.4], 0.26, s > 0.16 ? 0.35 * (1 - over(s, 0.3, 1)) : 0, 0.24); run.material.opacity = 0; } },
    ],
    loss: [
      // it comes down the road at you, takes you by the shoulders without slowing, and you go up kicking
      { cam: (u, s) => ({ from: mix([-2.5, 0.8, -4.3], [-2.1, 1.4, -4.7], u), at: mix([0.9, 2.1, 0.4], [0.8, 5, 0], over(s, 0.65, 1.6)), fov: 60 }), act: (u, s, dt) => {
        kit.lit([0, 1, 0], 9); mist(s); bulb.position.set(-3.6, 2.4, -5.6); bulb.power(1.6);
        const got = over(s, 0.1, 0.65), y = 3.4 * over(s, 0.65, 1.9) ** 1.3, kick = s > 0.62;
        you.at([0.8, y, 0], kick ? -Math.PI / 2 : lerp(-Math.PI / 2, 0.4, over(s, 0, 0.4)), kick ? "run" : "look", kick ? s * 1.4 : 1 + s, kick ? -0.16 : 0);
        moth.at([0.8, lerp(2.6, 0.95, got) + y, lerp(9, 0.3, got)], -Math.PI / 2, s, dt, { fly: true }); stare(1, 0.34, -0.2);
      } },
      // from the deck: in it comes with you, and lets go. You land flat and stay there, where you will be found, while it shrinks to a speck on the moon
      { cam: (u, s) => ({ from: mix([3.1, DECK + 0.95, 1.75], [2.5, DECK + 0.6, 1.6], over(s, 0.9, 3)), at: mix([0.75, DECK + 1.45, -1.1], [0.2, DECK + 1.55, -2.2], over(s, 1.4, 3)), fov: 66 }), act: (u, s, dt) => {
        kit.lit([0, DECK, 0], 11); bridge.on(); river(s); bulb.position.set(1.9, DECK + 2.7, 1.9); bulb.power(2.4);
        const inn = over(s, 0, 0.6), drop = over(s, 0.6, 0.95) ** 2, hung = s < 0.6, x = lerp(-1.6, 0.9, inn), y = DECK + 1.15 + 0.4 * (1 - inn);
        you.at([x, lerp(y, DECK, drop), -1.1], -Math.PI * 0.4, hung ? "run" : "look", hung ? s * 1.4 : 1.4, hung ? -0.16 : over(s, 0.6, 0.9));
        moth.at(hung ? [x, y + 0.95, -1.35] : mix([0.9, DECK + 2.1, -1.35], [-14, DECK + 40, -100], over(s, 0.6, 3.3) ** 1.7), hung ? 0 : -Math.PI / 2 - 0.15, s, dt, { fly: true }); if (s < 1.6) stare(1 - s / 1.6, 0.26, -0.15); else dark();
      } },
    ],
  };
  return { kit, film };
}

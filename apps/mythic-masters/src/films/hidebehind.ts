// The Hidebehind (#8258): every shot shows you, and it is behind you in every one of them, nearer each time. You turn
// round, the camera goes round with you, and it has gone round as well. Bound, it hides behind the wrong book. Lost,
// you walk behind a tree and it is the one that comes out.
import * as THREE from "three";
import { group, Kit, lerp, mix, over, type Film, type P, post, solid } from "./kit.ts";

const STUMP: P = [0, 0.72, 0];

export function set(env: THREE.Texture | null, low: boolean) {
  const kit = new Kit({ top: 0x39424a, low: 0x8a8a78, fog: [5, 46], key: [-12, 15, -9], keyColor: 0xffd9a0, keyPower: 3.4, fill: 1.2, fillColor: 0xa8b4a4 }, env, low);
  const land = (x: number, z: number) => Math.sin(x * 0.35 + z * 0.2) * 0.1 + Math.sin(z * 0.4) * 0.08 + Math.max(0, Math.hypot(x, z) - 22) * 0.06;
  kit.ground("needles", 0x5c4d3a, land); kit.ridge(70, 22, 0x6b6e62, "trees", 3); kit.ridge(46, 19, 0x565a50, "trees", 8);
  // tall bare trunks: the crowns are out of frame, as they are when you stand under them
  const clear = (x: number, z: number) => !(Math.abs(z) < 2.6 && x > -5 && x < 14) && !(z > 0 && Math.abs(x) < 7) && !(x > 8 && Math.abs(z) < 5);
  const bark = kit.layer("dirt", 0x4e4438, 3), stem = (x: number, z: number, r: number) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.72, r, 17, 11, 6), bark); m.position.set(x, 8.2 + land(x, z), z); m.castShadow = m.receiveShadow = true; const foot = new THREE.Mesh(new THREE.ConeGeometry(r * 1.7, r * 3, 9), bark); foot.position.set(x, land(x, z) + r * 0.7, z); foot.castShadow = foot.receiveShadow = true; return kit.add(group(m, foot)); };
  for (const [x, z, h] of kit.scatter(58, [3.4, 34], [0.16, 0.42], 21, clear)) stem(x, z, h);
  stem(-6.4, -5.2, 0.42); stem(-3.4, 1.5, 0.36); stem(5.2, -1.7, 0.36); stem(-3.6, -3, 0.3); stem(-8, 2.4, 0.4);
  kit.grow("white-pine", kit.scatter(18, [13, 34], [10, 15], 31, clear), land, 0xb0ac98);
  kit.grow("fern", [...kit.scatter(80, [2.4, 20], [0.4, 0.9], 5, (x, z) => Math.abs(z) > 1.5), [3.5, 6.3, 0.95], [-0.4, 6.7, 0.8], [2.7, 1.1, 0.7], [-2.2, -1.1, 0.7]], land, 0xa9a77c);
  kit.grow("log", [[4, -3.4, 4], [-7, 6, 5]], land); kit.grow("mushroom", kit.scatter(14, [1.6, 8], [0.1, 0.2], 11), land);
  const mist = kit.mist(0xc9c4a8, 0.16, [[-8, 1.2, -7], [5, 1, -9], [-3, 0.8, -13], [10, 1.2, 4], [-13, 1.5, 3]], 15), lantern = kit.lamp(0xffb25a, 14, 9, 0.7);
  const it = kit.beast("hidebehind", 1.45), you = kit.you(), book = kit.book(1.9), stump = kit.prop(group(post(0.5, 0.72, 0x5a4632, [0, 0, 0], 0.42), solid(new THREE.CylinderGeometry(0.42, 0.42, 0.02, 18).translate(0, 0.72, 0), 0xb08a5c)));
  // the tree you go behind, and the ones that cross the lens
  const near = [kit.prop(stem(0.2, 1.2, 0.95)), kit.prop(stem(-3.1, 6.3, 0.32)), kit.prop(stem(3.6, 6.7, 0.28))];
  const go = (x: number, z: number): P => [x, land(x, z), z];

  /** You with the lantern, and it, both on their marks. */
  const pair = (me: P, yaw: number, clip: "walk" | "look" | "run" | "idle", ms: number, its: P, look: number, s: number, dt: number) => { you.at(me, yaw, clip, ms); lantern.position.set(me[0] + Math.cos(yaw + 0.9) * 0.42, me[1] + 0.78, me[2] + Math.sin(yaw + 0.9) * 0.42); lantern.power(0.9 + 0.1 * Math.sin(s * 13)); it.at(its, look, s, dt, { look: me }); };
  const film: Film = {
    entrance: [
      { cam: (u) => ({ from: mix([2.7, 1.45, 8.6], [2.2, 1.5, 7.9], u), at: mix([-1.4, 1.5, 0], [-0.6, 1.5, 0], u), fov: 36 }), act: (u, s, dt) => { kit.lit([-2, 0, -1], 12); mist(s); near[2]!.on(); pair(go(lerp(-2.9, 0.4, u), 0), 0, "walk", s, go(-5.7, -5.5), 0.5, s, dt); } },
      { cam: (u) => ({ from: mix([5.1, 1.35, 1], [4.6, 1.38, 0.9], u), at: [0.4, 1.75, 0.1], fov: 40 }), act: (u, s, dt) => { kit.lit([-1, 0, 0], 9); mist(3 + s); pair(go(0.5, 0), over(s, 1.6, 2.3) * 1.4, "look", 0.4 + s, go(-3.9, lerp(1.95, 1.72, over(s, 0.5, 1.2))), 0, s, dt); } },
      { cam: (u) => ({ from: mix([-3.5, 1.3, -0.35], [-3.1, 1.32, -0.3], u), at: [0.5, 1.8, -0.1], fov: 42 }), act: (u, s, dt) => { kit.lit([1, 0, 0], 9); mist(5 + s); pair(go(0.5, 0), Math.PI, "look", 0.6 + s, go(3.6, -1.15), Math.PI, s, dt); } },
      { cam: (u) => ({ from: mix([2.5, 1.2, 0.95], [2.25, 1.2, 0.85], u), at: mix([0.2, 1.85, -0.45], [0.1, 2, -0.5], u), fov: 50 }), act: (u, s, dt) => { kit.lit([0, 0, 0], 6); mist(7 + s); pair(go(0.5, 0), 0, "idle", s, go(lerp(-1.7, -1.05, over(s, 0.4, 1.7)), -1.2), 0.1, s, dt); } },
      { cam: (u, s) => { const x = lerp(0.8, 6.4, over(s, 0, 1.5)); return { from: [x + 3.1, 0.95, 0.75], at: [x, 1.65 + 0.35 * over(s, 1.5, 2.2), -0.45], fov: 46 }; }, act: (u, s, dt) => {
        kit.lit([4, 0, 0], 11); mist(9 + s); const x = lerp(0.8, 6.4, over(s, 0, 1.5)), stop = over(s, 1.5, 2.1);
        // it runs when you run and stops when you stop, and then it stands up
        pair(go(x, 0), 0, s < 1.35 ? "run" : "idle", s, go(x - lerp(1.9, 1.15, stop), -1.05), 0.05, s, dt);
        if (stop > 0) it.at(go(x - lerp(1.9, 1.15, stop), -1.05), 0.05, s, dt, { look: [x, 1.7, 0], throws: ["ultimate", 0.42 * over(s, 1.6, 2.5)] });
      } },
    ],
    bind: [
      { cam: (u) => ({ from: mix([1, 0.95, 6.4], [0.5, 1.25, 2.9], over(u, 0.45, 1)), at: mix([-0.8, 1.8, 0], [-0.05, 1.25, 0], over(u, 0.45, 1)), fov: 48 }), act: (u, s, dt) => {
        kit.lit([0, 0, 0], 8); mist(s); stump.on(); const ink = over(s, 2.1, 2.6); book.draw(ink && ((x) => { // one thin tree, and it is behind that now
          x.globalAlpha = ink; x.lineWidth = 9; for (const d of [0, 46]) { x.beginPath(); x.moveTo(690 + d, 660); x.quadraticCurveTo(704 + d, 340, 694 + d, 60); x.stroke(); }
          x.lineWidth = 6; for (let i = 0; i < 9; i++) { x.beginPath(); x.moveTo(500 + i * 48, 662 + (i % 2) * 8); x.lineTo(508 + i * 48, 636); x.stroke(); }
          for (const d of [0, 34]) { x.beginPath(); x.arc(770 + d, 222, 10, 0, 7); x.fill(); } x.lineWidth = 11; x.beginPath(); x.moveTo(742, 330); x.quadraticCurveTo(800, 360, 772, 470); x.stroke();
        }) || null); book.at([0, STUMP[1] + 0.5, 0], 0, 1, 0.2); book.root.rotation.x = Math.PI / 2 - 0.1; book.root.position.z = 0.05;
        // round behind it, where nobody could possibly see, and it is a good deal wider than a book
        const k = over(s, 1, 2.1), p = mix(go(-2.6, -1.5), go(0, -0.7), over(s, 0, 1.5)); if (k < 0.98) it.at(p, lerp(0.2, 0, k), s, dt, { look: [0, 1.4, 3], into: { p: [0, 1.2, -0.1], k } }); lantern.position.set(1.7, 1.2, 1.3); lantern.power(1);
      } },
      { cam: (u) => ({ from: mix([0.9, 1.75, 1.9], [0.75, 1.6, 1.7], u), at: [0, 0.9, 0], fov: 36 }), act: (u, s) => {
        kit.lit([0, 0, 0], 6); mist(3 + s); stump.on(); const o = 1 - over(s, 0, 0.18); lantern.position.set(1.7, 1.2, 1.3); lantern.power(1);
        book.at([0, STUMP[1], 0], 0.2, o, 0.4 * o);
      } },
    ],
    loss: [
      { cam: (u) => ({ from: mix([-2.7, 1.5, 8.5], [2.2, 1.55, 8.1], over(u, 0, 1)), at: mix([-1.3, 1.6, 0], [1.4, 1.7, 0], over(u, 0, 1)), fov: 38 }), act: (u, s, dt) => {
        kit.lit([0, 0, 0], 12); mist(s); for (const n of near) n.on();
        const mine = lerp(-3.4, 0.2, over(s, -0.6, 1.7)), its = lerp(-5.4, 2.4, over(s, 0, 3.1));
        if (s < 1.65) { you.at(go(mine, -0.6), 0, "walk", s); lantern.power(1); lantern.position.set(mine + 0.25, 0.8, -0.2); } else { lantern.power(Math.max(0, 1 - (s - 1.65) * 5)); lantern.position.set(0.2, 0.8, -0.6); }
        it.at(go(its, -0.95), s > 3 ? lerp(0, 1.5, over(s, 3, 3.6)) : 0, s, dt, { look: s > 2.9 ? [1.6, 1.6, 8] : [mine, 1.5, -0.6] });
      } },
    ],
  };
  return { kit, film };
}

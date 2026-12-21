// Champ (#8258): Lake Champlain without a ripple on it, and the calm is wrong. Bound, it goes down into the page hump
// after hump, as into water. Lost, it gives you your boat back, a little high.
import * as THREE from "three";
import { Reflector } from "three/examples/jsm/objects/Reflector.js";
import { box, gable, group, Kit, lerp, mix, over, type Film, type P, post, solid } from "./kit.ts";

const END: P = [0, 0.62, -5.2], BOOK: P = [0.4, 0.02, -10], ROOF: P = [8.5, 5.15, 3];

export function set(env: THREE.Texture | null, low: boolean) {
  const kit = new Kit({ top: 0x4f7296, low: 0xd8c8b4, fog: [30, 190], key: [16, 9, -16], keyColor: 0xffdcb0, keyPower: 2.9, fill: 1.25, fillColor: 0xb4c4da, disc: { at: [96, 26, -250], size: 20, color: 0xfff0d2, glow: 0.5 } }, env, low);
  // a mirror: the one lake in the game with nothing moving on it
  const px = low ? 384 : 900, water = new Reflector(new THREE.PlaneGeometry(420, 420), { textureWidth: px, textureHeight: px, clipBias: 0.002, color: 0x8b98a4 });
  water.rotation.x = -Math.PI / 2; kit.add(water, [0, 0, -150]);
  const deep = kit.add(new THREE.Mesh(new THREE.PlaneGeometry(420, 420).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x1c3444, transparent: true, opacity: 0.3, depthWrite: false })), [0, 0.004, -150]); deep.renderOrder = 1;
  const shore = (x: number, z: number) => (z > 1.5 ? Math.min(1.1, (z - 1.5) * 0.24) : (z - 1.5) * 0.4) + Math.sin(x * 0.5) * 0.06;
  kit.ground("sand", 0x7d7866, (x, z) => shore(x, z) - (z < -4 ? 6 : 0), 110);
  kit.ridge(205, 26, 0x9aa6b4, "hills", 3); kit.ridge(165, 13, 0x6f8090, "trees", 5);
  kit.grow("white-pine", kit.scatter(24, [12, 40], [8, 14], 5, (x, z) => z > 9 && Math.abs(x) > 5), shore, 0xb4b8b0);
  kit.grow("cattail", [...kit.scatter(60, [3, 17], [0.9, 1.7], 6, (x, z) => z > 0.6 && z < 2.7 && Math.abs(x) > 1.6), [-2.75, 1.2, 1.9], [-3, 0.6, 1.7], [-2.5, 1.5, 1.4]], () => -0.1, 0xb8b498);
  kit.grow("boulder", kit.scatter(16, [4, 20], [0.4, 1.1], 7, (x, z) => z > 0 && z < 4 && Math.abs(x) > 2), shore, 0xa8a49c);
  // the dock, its lamp, a boat tied to it
  const wood = 0x7d6a56; for (let i = 0; i < 26; i++) kit.add(box(1.7, 0.07, 0.28, i % 3 ? wood : 0x6d5b49, [Math.sin(i * 5) * 0.02, 0.56, 2.4 - i * 0.32]));
  for (let i = 0; i < 5; i++) for (const x of [-0.92, 0.92]) kit.add(post(0.09, 1.75 + (i % 2) * 0.15, 0x54473a, [x, -0.8, 2 - i * 1.95]));
  const pole = kit.add(group(post(0.05, 1.7, 0x54473a, [0, 0, 0]), box(0.44, 0.05, 0.05, 0x54473a, [0.18, 1.66, 0])), [0.92, 0.9, -3.85]); void pole;
  const lamp = kit.lamp(0xffc070, 9, 9, 0.6); lamp.position.set(1.28, 2.4, -3.85);
  const hull = () => { const g = new THREE.SphereGeometry(1, 20, 10, 0, 6.3, 1.57, 1.57).scale(1.55, 0.55, 0.62), shell = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0xa8432e, roughness: 0.7, side: THREE.DoubleSide })); shell.castShadow = true; const rim = solid(new THREE.TorusGeometry(1, 0.045, 6, 28).rotateX(Math.PI / 2).scale(1.55, 1, 0.62), 0xe6ddc8); return group(shell, rim, box(0.28, 0.05, 1.1, 0xc9b189, [-0.35, -0.12, 0]), box(0.28, 0.05, 0.98, 0xc9b189, [0.6, -0.12, 0])); };
  const boat = kit.prop(hull());
  // the lighthouse across the bay, so you can tell how big the rest is
  const light = kit.add(group(post(1.5, 11, 0xe9e4d8, [0, 0, 0], 1), post(1.2, 0.3, 0x33302c, [0, 11, 0]), solid(new THREE.CylinderGeometry(0.75, 0.75, 1.3, 12).translate(0, 11.9, 0), 0xfff0b8, { emissive: 0xffd880, emissiveIntensity: 1.6 }), solid(new THREE.ConeGeometry(1.1, 1.1, 12).translate(0, 13.1, 0), 0x9c2c22), solid(new THREE.SphereGeometry(5, 16, 8).scale(1.4, 0.22, 1), 0x7a756a)), [-21, 0, -58]); void light;
  // the boathouse on the shore
  const roof = gable(5.4, 5, 1.9, 0x4f4a48); roof.position.y = 2.7; const shed = kit.add(group(box(5, 2.8, 4.2, 0x8c3b2e, [0, 1.35, 0]), box(1.7, 2.1, 0.1, 0xe6ddc8, [-1, 1.05, 2.13]), box(0.9, 0.8, 0.1, 0x2a3440, [1.3, 1.6, 2.13]), roof, box(5.6, 0.14, 0.3, 0x3f3b39, [0, 4.62, 0])), [ROOF[0], 0.45, ROOF[2]]); void shed;

  const rings = Array.from({ length: 5 }, () => kit.prop(new THREE.Mesh(new THREE.RingGeometry(0.93, 1, 64).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xf3f6fa, transparent: true, opacity: 0, depthWrite: false }))));
  /** How far down you can see: hardly at all from the dock, a good way from overhead. */
  const depth = (k: number) => { deep.material.opacity = k; };
  /** Rings widening from `p`, from second `t` 0 on. */
  const ripple = (p: P, t: number, wide = 6) => rings.forEach((r, i) => { const u = (t - i * 0.35) / 3; if (u <= 0 || u >= 1) return; r.on([p[0], 0.02 + i * 0.002, p[2]]); r.scale.setScalar(0.4 + u * wide); r.material.opacity = 0.2 * (1 - u); });
  // what goes by underneath: longer than the dock
  const under = document.createElement("canvas"), x = under.getContext("2d")!; under.width = 1024; under.height = 256; x.filter = "blur(9px)"; x.fillStyle = "#06141d";
  x.beginPath(); x.moveTo(20, 128); x.bezierCurveTo(140, 118, 260, 116, 330, 92); x.bezierCurveTo(480, 40, 640, 52, 740, 104); x.bezierCurveTo(850, 124, 940, 126, 1010, 128); x.bezierCurveTo(940, 134, 850, 138, 740, 152); x.bezierCurveTo(640, 206, 480, 214, 330, 164); x.bezierCurveTo(260, 142, 140, 138, 20, 128); x.fill();
  for (const [fx, d] of [[420, -1], [420, 1], [650, -1], [650, 1]] as const) { x.beginPath(); x.ellipse(fx + 34, 128 + d * 82, 62, 20, d * 0.75, 0, 7); x.fill(); } x.beginPath(); x.ellipse(40, 128, 38, 17, 0, 0, 7); x.fill();
  const shape = new THREE.CanvasTexture(under); shape.colorSpace = THREE.SRGBColorSpace;
  const shadow = kit.prop(new THREE.Mesh(new THREE.PlaneGeometry(18, 4.6).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: shape, transparent: true, opacity: 0.8, depthWrite: false, fog: false }))); shadow.renderOrder = 2;
  const champ = kit.beast("champ", 3.1), you = kit.you(), book = kit.book(2.1), high = champ.tall;
  const spray = kit.puffs(0xf4f8fb, [[8.85, [-4, 0.2, -12]], [9.05, [-4.8, 0.3, -11.4]], [9.5, [0.8, 0.2, -13.4]], [9.75, [3.4, 0.2, -14.8]]], 2.6, 1.6), dive = kit.puffs(0xf4f8fb, [0.6, 1.45, 2.3].map((t) => [t, [BOOK[0], 0.2, BOOK[2]]]), 1.7, 1), shove = kit.puffs(0xf4f8fb, [[0.1, [0, 0.2, -8]], [0.35, [0.6, 0.4, -8]], [0.7, [0, 1, -7]]], 2.6, 1.3);

  const film: Film = {
    entrance: [
      { cam: (u) => ({ from: mix([-3, 1.5, 4.6], [-2.5, 1.5, 3.7], u), at: [0.6, 1.5, -10], fov: 42 }), act: (u, s) => { depth(0.3); kit.lit([0, 0, -2], 12); you.at(END, -Math.PI / 2, "idle", s); boat.on([-2, 0.1, -3.4], 1.3); } },
      { cam: (u) => ({ from: mix([-4.6, 0.42, -1.3], [-4.2, 0.38, -1.6], u), at: [-0.5, 1.15, -4.6], fov: 44 }), act: (u, s) => {
        kit.lit([0, 0, -4], 8); you.at(END, -Math.PI / 2 - 0.4 * over(s, 1.1, 1.8), "idle", 3.6 + s); // the boat knocks, twice, with nothing to push it
        const knock = Math.max(0, Math.sin((s - 0.25) * 3.9)) * (s < 1.7 ? 1 : 0); boat.on([-1.95 + 0.2 * knock, 0.1 + 0.03 * knock, -3.4], 1.3 - 0.06 * knock); boat.rotation.x = 0.07 * knock; } },
      { cam: (u) => ({ from: mix([0.9, 8.4, -2.4], [0.9, 9.4, -2.6], u), at: [0.5, 0, -5.4], fov: 52 }), act: (u, s) => {
        depth(0.86); kit.lit([0, 0, -4], 9); you.at(END, -Math.PI / 2 - 0.4, "look", 1 + s); boat.on([-1.95, 0.1, -3.4], 1.3); shadow.on([lerp(17, -9, u), 0.012, lerp(-9.2, -6.9, u)], 0.09 + 0.08 * Math.sin(s * 1.6)); shadow.material.opacity = 0.95; } },
      { cam: (u, s) => ({ from: mix([0.45, 1.75, 1.3], [0.35, 1.55, 0.8], u), at: mix([-0.4, 1.7, -10], [-0.8, 3, -12], over(s, 0.2, 1.6)), fov: 50 }), act: (u, s, dt) => {
        depth(0.3); kit.lit([0, 3, -9], 14); spray(8.8 + s); ripple([-1.5, 0, -13], s - 0.1, 11); { const jump = over(s, 0.35, 0.6), back = over(s, 1.9, 2.7); you.at([0.85, END[1], END[2] + 0.35 * jump + 0.75 * back], -Math.PI / 2 - 0.25, s > 1.9 && s < 2.7 ? "walk" : "idle", s > 1.9 && s < 2.7 ? 6 - s : s, 0.14 * jump * (1 - over(s, 0.9, 1.5)) + 0.1 * back); } // you start when it breaks the water, and back off when it leans in
        boat.on([-1.95, 0.12 + 0.12 * Math.sin(s * 4) * over(s, 0.4, 1), -3.4], 1.3); boat.rotation.x = 0.12 * Math.sin(s * 4 + 1) * over(s, 0.4, 1);
        // up, and up, side on, so the rest of it comes up past the far side of the dock; and then it looks down
        const rise = over(s, 0, 1.5), lean = over(s, 1.7, 2.8); champ.at([lerp(-1.5, -0.7, lean), lerp(-high * 1.05, -high * 0.08, rise) + 0.1 * Math.sin(s * 2) - 0.1 * high * lean, lerp(-14.5, -12, lean)], lerp(Math.PI - 0.45, Math.PI * 0.62, lean), s, dt, { look: s > 1.2 ? [0.8, 1.6, -4.5] : [2, 9, 6], pitch: 0.12 - 0.3 * lean });
      } },
    ],
    bind: [
      { cam: (u) => ({ from: mix([-3.7, 1.15, -4.6], [-3.1, 0.95, -5.1], u), at: mix([0.9, 2.4, -11.5], [0.5, 0.9, -10.3], over(u, 0.1, 0.8)), fov: 47 }), act: (u, s, dt) => {
        depth(0.3); kit.lit(BOOK, 12); dive(s); ripple(BOOK, s - 0.4, 5); book.draw(null); book.at([BOOK[0], 0.05 + 0.03 * Math.sin(s * 5), BOOK[2]], 0.15, 1, 1);
        // head first, and the rest follows: three humps and a tail
        const k = over(s, 0.3, 3); champ.at([1.3 - k, lerp(-high * 0.42, -high * 0.3, over(s, 0, 0.6)) + Math.abs(Math.sin(s * 3.7)) * 0.6 * (1 - k), lerp(-16.5, -13.6, over(s, 0, 1.4))], Math.PI / 2 + 0.15, s, dt, { look: BOOK, pitch: -0.85 * over(s, 0.3, 1.3), into: { p: BOOK, k: k ** 1.2 } });
      } },
      { cam: (u) => ({ from: mix([0.8, 2.5, -8.2], [0.6, 2.2, -8.5], u), at: [BOOK[0], 0, BOOK[2] + 0.02], fov: 42 }), act: (u, s) => {
        depth(0.75); kit.lit(BOOK, 5); ripple(BOOK, 1.6 + s, 5); if (s < 0.3) book.draw((c) => { // right across both pages, sideways, and it still runs off the edge
          c.lineWidth = 58; c.beginPath(); c.moveTo(1010, 520); for (let i = 1; i <= 40; i++) c.lineTo(1010 - i * 19.6, 470 - Math.abs(Math.sin(i * 0.235)) * 170); c.stroke(); c.lineWidth = 44; c.beginPath(); c.moveTo(228, 440); c.bezierCurveTo(140, 420, 130, 280, 196, 170); c.stroke(); c.beginPath(); c.ellipse(168, 152, 74, 36, -0.12, 0, 7); c.fill();
          c.fillStyle = "#e9d9b0"; c.beginPath(); c.arc(150, 142, 7, 0, 7); c.fill(); c.strokeStyle = "#3a1c0c"; c.lineWidth = 5; for (let j = 0; j < 3; j++) { c.beginPath(); for (let i = 0; i <= 60; i++) c.lineTo(40 + i * 15.8, 580 + j * 30 + Math.sin(i * 0.8 + j) * 7); c.stroke(); }
        });
        book.at([BOOK[0], 0.05 + 0.02 * Math.sin(s * 3), BOOK[2]], 0.15, 1 - over(s, 0.75, 0.92), 0.8); } },
    ],
    loss: [
      { cam: (u) => ({ from: mix([-4.6, 0.9, -2.4], [-4.8, 1.1, -1.8], u), at: mix([0, 1.6, -8.5], [1.8, 4.4, -6.5], over(u, 0.2, 1)), fov: 48, roll: 0.06 * u }), act: (u, s, dt) => {
        kit.lit([0, 1, -7], 12); shove(s); ripple([0, 0, -8], s, 7); champ.at([0.6, -high * 0.3, -12.5], Math.PI / 2, s, dt, { look: [0, 2, -7], throws: ["heavy", clampU(0.25 + u * 0.6)] });
        const up = over(s, 0.35, 1.9), p: P = [lerp(0, 3.6, up), 0.2 + 6 * up, lerp(-8, -4, up)]; boat.on(p, 1.2 + up); boat.rotation.x = 0; boat.rotation.z = 0.5 * Math.sin(up * 5); you.at([p[0], p[1] - 0.25, p[2]], 0.6, "look", s * 3);
      } },
      { cam: (u) => ({ from: mix([2.6, 1.7, 11.6], [1.4, 1.8, 13.4], u), at: mix([8, 4.6, 3], [6.8, 3.9, 2], u), fov: 40 }), act: (u, s, dt) => {
        kit.lit([8, 4, 3], 9); const rock = 0.2 * Math.exp(-s * 1.4) * Math.sin(s * 7); boat.on([ROOF[0] - 0.3, ROOF[1] + 0.42, ROOF[2]], 0.12); boat.rotation.x = 0; boat.rotation.z = rock; you.at([ROOF[0] - 0.4, ROOF[1] + 0.2, ROOF[2]], 1.9, "look", 0.6 + s);
        champ.at([-6, lerp(-high * 0.35, -high * 1.05, over(s, 1.2, 3.3)), -26], -1.9, s, dt, { look: [-40, 3, -60] });
      } },
    ],
  };
  return { kit, film };
}
const clampU = (u: number) => Math.min(0.9, u);

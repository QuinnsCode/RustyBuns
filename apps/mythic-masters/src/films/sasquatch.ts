// The Sasquatch (#8258): rain, moss, trunks wider than a room, and one of them is breathing. Bound, it is pressed like a
// fern. Lost, it carries you home to its own idea of home and puts you to bed.
import * as THREE from "three";
import { group, Kit, lerp, mix, mulberry32, over, type Film, type P, solid } from "./kit.ts";

const TREE: P = [1.7, 0, -2.4], BOOK: P = [0, 0.04, 1.2];
/** In and out, a little slower than yours. */
const breath = (s: number) => (0.5 - 0.5 * Math.cos(s * 3.1)) ** 1.4;

export function set(env: THREE.Texture | null, low: boolean) {
  const kit = new Kit({ top: 0x5c6f6c, low: 0x93a49c, fog: [4, 40], key: [-7, 20, -10], keyColor: 0xdfeee4, keyPower: 2.3, fill: 1.35, fillColor: 0xa9c0b0 }, env, low);
  const land = (x: number, z: number) => Math.sin(x * 0.3) * 0.14 + Math.sin(z * 0.27 + 1) * 0.14 - 0.1 + Math.max(0, Math.hypot(x, z) - 16) * 0.07;
  kit.ground("turf", 0x3c5230, land, 120, 3); kit.ridge(62, 30, 0x82938b, "trees", 6);
  const bark = kit.layer("dirt", 0x59443a, 4), moss = kit.layer("turf", 0x46553a, 5);
  /** A great trunk: fluted at the foot, moss up its weather side. */
  const trunk = (r: number, tall = 24) => {
    const g = new THREE.CylinderGeometry(r * 0.72, r, tall, 44, 56), p = g.getAttribute("position");
    for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)), y = p.getY(i) + tall / 2, k = 1 + 0.06 * Math.sin(a * 9) + 0.45 * Math.exp(-y * 1.1) * (0.6 + 0.4 * Math.sin(a * 5)); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); }
    g.translate(0, tall / 2, 0); g.computeVertexNormals();
    const wood = new THREE.Mesh(g, bark), coat = new THREE.Mesh(g, moss); wood.castShadow = wood.receiveShadow = coat.receiveShadow = true;
    // the moss is the same trunk a finger thicker, cut off ragged
    const c = g.clone(), q = c.getAttribute("position"), seed = r * 40; for (let i = 0; i < q.count; i++) { const a = Math.atan2(q.getZ(i), q.getX(i)), y = q.getY(i), edge = Math.sin(a + seed) + 0.55 * Math.sin(y * 1.9 + a * 2 + seed) + 0.35 * Math.sin(a * 7 + y * 0.8) - Math.max(0, y - 3) * 0.22, k = 0.97 + 0.07 * Math.max(0, Math.min(1, (edge + 0.5) * 2.5)); q.setX(i, q.getX(i) * k); q.setZ(i, q.getZ(i) * k); } coat.geometry = c;
    return group(wood, coat);
  };
  const around = kit.scatter(20, [7.5, 30], [0.9, 1.7], 14, (x, z) => !(z > 1 && Math.abs(x) < 6));
  for (const [x, z, r] of [...around, [-4.6, -4.2, 1.25], [6.4, -5.5, 1.5], [-1.9, -9, 1.4], [5.6, 2.8, 1.1], [-7.8, 2, 1.3]] as const) kit.add(trunk(r), [x, land(x, z), z], x * 3);
  const live = kit.prop(trunk(1.12)), rest = live.children.flatMap((m) => m instanceof THREE.Mesh ? [{ at: m.geometry.getAttribute("position"), was: Float32Array.from(m.geometry.getAttribute("position").array) }] : []);
  kit.grow("sword-fern", [...kit.scatter(110, [1.7, 20], [0.55, 1.2], 9, (x, z) => Math.hypot(x - TREE[0], z - TREE[2]) > 1.5 && !(z > 0 && z < 9 && x > -4 && x < 2.2)), [-3.2, 6.4, 1.2], [2.3, 5.2, 1.1], [-4.4, 5.4, 1.1], [3.2, 0.4, 0.9]], land, 0xb4c4a4);
  kit.grow("skunk-cabbage", kit.scatter(18, [3, 15], [0.4, 0.7], 19), land, 0xb4c4a4); kit.grow("bigleaf-maple", kit.scatter(9, [12, 28], [9, 14], 23), land, 0xa4b8a4);
  kit.grow("log", [[-3.4, -1.2, 5]], land, 0x9aac84);
  const mist = kit.mist(0xc6d4cc, 0.24, [[-6, 1.6, -6], [5, 1.4, -8], [0, 2.4, -13], [-9, 1, 3], [9, 2, 0], [0, 5, -10]], 17);
  // the rain, falling through the shot
  const r = mulberry32(8), n = low ? 260 : 620, drops = Array.from({ length: n }, () => [r() * 22 - 11, r() * 11, r() * 22 - 11, 9 + r() * 4] as const), wetGeo = new THREE.BufferGeometry(), pos = new Float32Array(n * 6);
  wetGeo.setAttribute("position", new THREE.BufferAttribute(pos, 3)); const wet = kit.add(new THREE.LineSegments(wetGeo, new THREE.LineBasicMaterial({ color: 0xdcebe6, transparent: true, opacity: 0.28 }))); wet.frustumCulled = false;
  const rain = (t: number) => { drops.forEach(([x, y0, z, v], i) => { const y = (((y0 - t * v) % 11) + 11) % 11; pos.set([x, y, z, x + 0.02, y + 0.32, z], i * 6); }); wetGeo.getAttribute("position").needsUpdate = true; mist(t); };
  const sas = kit.beast("sasquatch", 2.15), you = kit.you(), book = kit.book(1.6), out = [3.35, 5.4, 7.35].map((t, i) => kit.puffs(0xf0f7f2, [[t + 0.9, [TREE[0] - 1.1, 3.35, TREE[2] + 0.9]], [t + 1.15, [TREE[0] - 1.3, 3.4, TREE[2] + 1.05]]], 0.55 + i * 0.08, 1.5));
  const tree = (t: number) => { const k = breath(t); live.on([TREE[0], -0.1, TREE[2]], 0.7);
    // it swells where a chest would be, and nowhere else
    for (const { at, was } of rest) { for (let i = 0; i < at.count; i++) { const x = was[i * 3]!, y = was[i * 3 + 1]!, z = was[i * 3 + 2]!, w = 1 + 0.2 * k * Math.exp(-(((y - 2.5) / 1.15) ** 2)); at.setXYZ(i, x * w, y, z * w); } at.needsUpdate = true; } };
  const go = (x: number, z: number): P => [x, land(x, z), z], tucked = kit.prop(new THREE.Mesh(new THREE.SphereGeometry(1, 28, 14).scale(0.9, 0.55, 0.6), moss));
  // one eye, in the bark, a hand's width from yours
  const eye = kit.prop(group(solid(new THREE.SphereGeometry(0.085, 18, 12), 0xd8922c, { emissive: 0xc06a10, emissiveIntensity: 1.1, roughness: 0.15 }), solid(new THREE.SphereGeometry(0.04, 12, 10).translate(-0.055, 0, 0), 0x080402, { roughness: 0.1 })));

  const film: Film = {
    entrance: [
      { cam: (u) => ({ from: mix([-4.3, 1.35, 9], [-3.7, 1.4, 8], u), at: mix([0.4, 2.7, -2.4], [0.7, 2.9, -2.4], u), fov: 43 }), act: (u, s) => { kit.lit([0, 1, -1], 13); rain(s); tree(s); you.at(go(lerp(-3.4, -0.5, u), lerp(1.7, 0.6, u)), -0.36, "walk", s * 0.9); } },
      { cam: (u) => ({ from: mix([-2.1, 1.65, 3.1], [-1.75, 1.7, 2.7], u), at: mix([1.2, 2.2, -2.4], [1.3, 2.7, -2.4], u), fov: 42 }), act: (u, s) => { kit.lit([1, 1, -2], 8); rain(3.2 + s); tree(3.2 + s); for (const o of out) o(3.2 + s); you.at(go(-0.5, 0.6), -0.9, "idle", s); } },
      { cam: (u) => ({ from: mix([-1.5, 1.5, -2.9], [-1.2, 1.55, -2.75], u), at: mix([0.6, 1.6, -1.5], [0.5, 1.75, -1.75], over(u, 0.3, 1)), fov: 46 }), act: (u, s) => { const lid = over(s, 1.35, 1.65), r = 1.17 * (1 + 0.166 * breath(6.4 + s)); if (lid) { eye.on([TREE[0] - r * 0.97, 1.95, TREE[2] + r * 0.1], 0); eye.scale.set(1, 0.08 + lid * 0.92, 1.25); } kit.lit([1, 1, -2], 5); rain(6.4 + s); tree(6.4 + s); for (const o of out) o(6.4 + s); you.at(go(0.2, -0.85), -0.85, "cast", 0.35 + s * 0.14); } },
      { cam: (u, s) => ({ from: mix([-0.35, 0.7, 5], [-0.2, 0.62, 4.6], u), at: mix([0.75, 2.6, -2.4], [0.8, 2.95, -2.4], over(s, 0, 1.2)), fov: 52 }), act: (u, s, dt) => {
        kit.lit([1, 2, -1], 9); rain(9 + s); // it had its back to you, and now it hasn't
        you.at(go(-0.8 - 0.4 * over(s, 1, 1.8), 0.5 + 0.4 * over(s, 1, 1.8)), -0.95, s > 1 && s < 1.8 ? "walk" : "idle", s);
        sas.at([TREE[0], land(TREE[0], TREE[2]), TREE[2]], lerp(-1.25, 2.2, over(s, 0.25, 1.35)), s, dt, { look: s > 0.7 ? [-0.8, 1.5, 0.9] : [4, 3, -9], pitch: -0.1 * over(s, 1.2, 1.9) + 0.03 * Math.sin(s * 3) });
      } },
    ],
    bind: [
      { cam: (u) => ({ from: mix([-3.3, 1.15, 8.2], [-2.2, 1.05, 5.4], over(u, 0.2, 1)), at: mix([0.4, 2.35, -0.4], [0.2, 1.1, 0.4], over(u, 0.35, 1)), fov: 52 }), act: (u, s, dt) => {
        kit.lit(BOOK, 8); rain(s); book.draw(null); book.at(BOOK, 0.1, 1, 0.8); // it leans down to look, as you would at a pond
        sas.at([0.5, land(0.5, -0.9), -0.9], 1.75, s, dt, { look: BOOK, pitch: -0.75 * over(s, 0.1, 1.5), into: { p: BOOK, k: over(s, 1.2, 2.6) ** 1.8 } });
      } },
      { cam: (u) => ({ from: mix([0.4, 1.75, 2.3], [0.2, 1.5, 2.15], u), at: [0, 0, 1.22], fov: 40 }), act: (u, s) => {
        kit.lit(BOOK, 4); rain(2.5 + s); const k = over(s, -0.15, 0.12);
        if (s < 1.05) book.draw((x) => { // pressed flat: a fern, and a footprint the size of the page
          x.globalAlpha = k; x.lineWidth = 7; x.beginPath(); x.moveTo(250, 650); x.quadraticCurveTo(225, 380, 270, 80); x.stroke();
          for (let i = 0; i < 15; i++) { const y = 620 - i * 36, l = 150 * Math.sin(((i + 2) / 17) * Math.PI) + 14; for (const d of [-1, 1]) { x.save(); x.translate(246 + Math.sin(i * 0.4) * 8, y); x.rotate(d * -0.42); x.beginPath(); x.ellipse(d * l * 0.52, 0, l * 0.52, 12, 0, 0, 7); x.fill(); x.restore(); } }
          x.beginPath(); x.ellipse(770, 430, 88, 190, 0.05, 0, 7); x.fill(); x.beginPath(); x.ellipse(760, 285, 118, 80, 0, 0, 7); x.fill(); for (let i = 0; i < 5; i++) { x.beginPath(); x.ellipse(672 + i * 47, 176 + Math.abs(i - 1.4) * 15, 27 - i * 2, 36 - i * 2.5, 0, 0, 7); x.fill(); }
        });
        book.at(BOOK, 0.1, 1 - over(s, 1.05, 1.22), 0.6);
      } },
    ],
    loss: [
      { cam: (u) => ({ from: mix([-2.2, 1, 6.3], [-1.9, 1.05, 5.6], u), at: mix([0.5, 2.9, -2], [0.4, 3.3, -2], u), fov: 46 }), act: (u, s, dt) => {
        kit.lit([0, 1, -2], 11); rain(s); const z = lerp(-5.6, -0.9, u), x = lerp(1, 0.3, u), y = land(x, z);
        sas.at([x, y, z], 1.7, s, dt, { cradle: 1 }); const [hx, hy, hz] = sas.hands(); you.at([hx + 0.85, hy + 0.05, hz], 0, "idle", s, 1); // across its arms, like firewood
      } },
      { cam: (u) => ({ from: mix([-2.6, 0.95, 4.9], [-2.35, 0.9, 4.5], u), at: mix([0.5, 1.75, 0.6], [0.6, 1.6, -1], u), fov: 62 }), act: (u, s, dt) => {
        kit.lit([0, 0, 0], 9); rain(3 + s); you.at([1.15, -0.02, 1.5], -0.2, "idle", s, 1); tucked.on([0.85, 0.08, 1.58], 0.2);
        const away = over(s, 1.1, 3); sas.at(go(lerp(1.6, 2.4, away), lerp(-0.9, -7.5, away)), lerp(1.7, -1.5, over(s, 0.7, 1.4)), s, dt, { cradle: 1 - over(s, 0.15, 0.8), look: [0.2, 0.3, 1.5], pitch: -0.35 * (1 - over(s, 0.4, 1)) });
      } },
    ],
  };
  return { kit, film };
}

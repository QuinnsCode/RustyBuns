// The Leviathan: night on the Pacific coast, the fishing fleet out, a lamp on every mast. Two of the lamps have no boat under
// them. They go down, the water stands up, and it comes in through the fleet and shoves the boats out of its way. It swims up to
// the beach and looks at you. Then it goes, and its tail comes down, and the sea gets up in a wall.
// It is the world's own titan (src/world/titan-models/leviathan.ts), at its own size.
import * as THREE from "three";
import { giant, type Walk } from "./giant.ts";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { lantern, water } from "./props.ts";
import { noise } from "../world/cavity.ts";
import { type Film, group, Kit, lerp, mulberry32, over, type P, solid } from "./kit.ts";

/** The lighthouse on its rock: its foot, and how high the lamp is. */
const TOWER: P = [-46, 7, -78], LAMP: P = [-46, 31, -78];
const YOU: P = [1.2, 0, -1.2], MOON: P = [150, 120, -330];
const beach = (x: number, z: number) => { const d = -z - 2; return d < 0 ? Math.min(5, -d * 0.09) : -d * 0.088 + 0.02 * Math.sin(z * 2.6 + Math.sin(x * 0.45) * 1.4) * over(d, 0, 3); };

/** A sea stack: `r` across at the water, `h` high, broken all the way up, trees on top if it is wide enough. */
function stack(r: number, h: number, seed: number) {
  const g = new THREE.CylinderGeometry(r * 0.62, r, h + 8, 22, 14), p = g.getAttribute("position"), rnd = mulberry32(seed), a = rnd() * 6, b = rnd() * 6;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), t = Math.atan2(z, x), k = 1 + 0.16 * Math.sin(t * 3 + a + y * 0.12) + 0.09 * Math.sin(t * 7 + b - y * 0.3) + 0.06 * Math.sin(y * 1.7 + t * 2);
    p.setXYZ(i, x * k, y + (h - 8) / 2 + 0.8 * Math.sin(t * 2 + b) * over(y, 0, h / 2), z * k);
  }
  g.computeVertexNormals();
  return g;
}

/** The tower: 22 m of white with one dark band, a gallery, the lamp room and its cap. Its foot is at 0. */
function tower() {
  const lathe = (pts: [number, number][], color: number, o: THREE.MeshStandardMaterialParameters = {}) => solid(new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), 28), color, o);
  const glass = lathe([[1.35, 22.4], [1.35, 25.2]], 0xffe2a8, { emissive: 0xffcf80, emissiveIntensity: 1.5, transparent: true, opacity: 0.75 });
  const all = group(lathe([[3.2, -2], [3.1, 0], [2.6, 8]], 0xe4dfd2), lathe([[2.6, 8], [2.3, 14]], 0x8e2f26), lathe([[2.3, 14], [1.95, 21.4]], 0xe4dfd2), lathe([[1.95, 21.4], [2.9, 21.8], [2.9, 22.2], [1.4, 22.4]], 0x2c2a2a), glass, lathe([[1.75, 25.2], [1.5, 25.8], [0.5, 27], [0.12, 27.3], [0.1, 28.6], [0, 28.7]], 0x2c2a2a, { metalness: 0.4, roughness: 0.5 }));
  for (const y of [22.8, 23.3]) all.add(solid(new THREE.TorusGeometry(2.8, 0.035, 6, 40).rotateX(Math.PI / 2).translate(0, y, 0), 0x2c2a2a));
  for (let i = 0; i < 14; i++) { const a = (i / 14) * 6.283; all.add(solid(new THREE.CylinderGeometry(0.03, 0.03, 1.1, 5).translate(Math.cos(a) * 2.8, 22.75, Math.sin(a) * 2.8), 0x2c2a2a)); }
  for (const [y, a] of [[4, 0.9], [11, 1.3], [17.5, 0.8]] as const) { const w = solid(new THREE.BoxGeometry(0.5, 1.1, 0.7), 0xffc46a, { emissive: 0xffa040, emissiveIntensity: 1.2 }); const r = 2.75 - y * 0.045; w.position.set(Math.cos(a) * r, y, Math.sin(a) * r); w.rotation.y = -a; all.add(w); }
  return { all, glass };
}

/** Broken cloud over the whole sky, lit round the moon. A flat layer seen from under it, so it closes up toward the horizon. */
function overcast() {
  const W = 512, H = 256, px = new Uint8Array(W * H * 4), moon = new THREE.Vector3(...MOON).normalize(), dir = new THREE.Vector3(), dark = [13, 21, 35], lit = [150, 166, 192];
  for (let j = H / 2; j < H; j++) for (let i = 0; i < W; i++) {
    const a = ((i + 0.5) / W) * Math.PI * 2, b = (1 - (j + 0.5) / H) * Math.PI; dir.set(-Math.cos(a) * Math.sin(b), Math.cos(b), Math.sin(a) * Math.sin(b));
    const k = 1.5 / (dir.y + 0.14), x = dir.x * k, z = dir.z * k * 1.6; let puff = 0;
    for (let o = 0, w = 0.5, s = 1; o < 5; o++, w /= 2, s *= 2.07) puff += w * noise(x * s + o * 7.3, o * 3.1, z * s);
    const near = Math.max(0, dir.dot(moon)), shine = Math.min(1, 0.07 + 0.55 * near ** 40 + 0.22 * near ** 6) * (1.25 - 0.6 * over(puff, 0.5, 0.75)), at = (j * W + i) * 4;
    for (let c = 0; c < 3; c++) px[at + c] = lerp(dark[c]!, lit[c]!, Math.min(1, shine));
    px[at + 3] = 235 * over(puff, 0.44, 0.62) * over(dir.y, 0, 0.09);
  }
  const map = new THREE.DataTexture(px, W, H); map.colorSpace = THREE.SRGBColorSpace; map.wrapS = THREE.RepeatWrapping; map.magFilter = map.minFilter = THREE.LinearFilter; map.needsUpdate = true;
  const sky = new THREE.Mesh(new THREE.SphereGeometry(368, 48, 32), new THREE.MeshBasicMaterial({ map, transparent: true, side: THREE.BackSide, fog: false, depthWrite: false })); sky.renderOrder = -8;
  return sky;
}

/** A fishing boat 8 m long, bow to +x, in one piece: hull, mast, and a sail with some wind in it. */
function sailboat(seed: number) {
  const hull = new THREE.CylinderGeometry(1.25, 0.5, 8, 14, 8).rotateZ(Math.PI / 2), p = hull.getAttribute("position"), r = mulberry32(seed + 40);
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), n = Math.sqrt(Math.max(0, 1 - (Math.abs(x) / 4.2) ** 2.4)); p.setXYZ(i, x, Math.min(0.6, p.getY(i) * 0.9) + 0.35 * (x / 4) ** 2, p.getZ(i) * n); }
  const sail = new THREE.PlaneGeometry(1, 1, 5, 6), q = sail.getAttribute("position");
  for (let i = 0; i < q.count; i++) { const u = q.getX(i) + 0.5, v = q.getY(i) + 0.5, w = u * (1 - v * 0.94); q.setXYZ(i, 0.5 - w * 3.7, 1.7 + v * 5, 0.55 * Math.sin(w * Math.PI) * (1 - v * 0.6)); }
  const paint = (g: THREE.BufferGeometry, hex: number) => { const c = new THREE.Color(hex), n = g.getAttribute("position").count; g.setAttribute("color", new THREE.Float32BufferAttribute(Array.from({ length: n }, () => [c.r, c.g, c.b]).flat(), 3)); g.computeVertexNormals(); return g; };
  return mergeGeometries([paint(hull, [0x6a4a38, 0x3f5a62, 0x7a3a30][Math.floor(r() * 3)]!), paint(new THREE.CylinderGeometry(0.06, 0.09, 6.8, 6).translate(0.6, 3.6, 0), 0x5a4a38), paint(sail, 0xe6dcc6)]);
}

export function set(env: THREE.Texture | null, low: boolean) {
  const HAZE = 0x22364a, kit = new Kit({ top: 0x070d1c, low: HAZE, fog: [90, 620], key: [9, 10, -14], keyColor: 0xb8ccf0, keyPower: 2.1, fill: 0.85, fillColor: 0x5f7fa8, stars: true, disc: { at: MOON, size: 17, color: 0xe8eefc, glow: 0.3 } }, env, low);
  const haze = new THREE.Color(HAZE); kit.add(overcast());
  const sand = kit.ground("sand", 0x6c675f, beach, 180, 5); sand.material.roughness = 0.62; const shore = kit.prop(sand);
  const sea = kit.prop(water(new THREE.PlaneGeometry(1100, 900, low ? 110 : 220, low ? 180 : 360), low ? 512 : 1024, { deep: 0x081a26, chop: 0.12, scale: 7, fog: haze, far: 560 }));
  const swell = (t: number, chop = 0.12) => { sea.on([0, 0, -440]); sea.still(t, chop); };
  // the rocks: the lighthouse's own, and four stacks out in the water
  const rock = kit.layer("rock", 0x59606a, 6);
  const rocks = [[TOWER[0], TOWER[2], 11, 8], [96, -104, 8, 21], [58, -142, 10, 27], [-92, -150, 12, 24], [-14, -196, 6, 14]].map(([x, z, r, h], i) => { const m = kit.prop(new THREE.Mesh(stack(r!, h!, i + 3), rock)); m.castShadow = m.receiveShadow = true; m.position.set(x!, 0, z!); return m; });
  const lit = tower(), house = kit.prop(lit.all);
  // the beam you see, and the light it throws
  const cone = new THREE.CylinderGeometry(13, 0.9, 300, 30, 24, true).rotateZ(-Math.PI / 2).translate(150, 0, 0), at = cone.getAttribute("position"), shade = new Float32Array(at.count * 3);
  for (let i = 0; i < at.count; i++) shade.fill(0.036 * (1 - at.getX(i) / 300) ** 1.7, i * 3, i * 3 + 3);
  cone.setAttribute("color", new THREE.BufferAttribute(shade, 3));
  const air = new THREE.MeshBasicMaterial({ color: 0xffe6b8, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }), beam = kit.prop(group(...Array.from({ length: 16 }, (_, i) => 1 - i / 16.5).map((k) => { const m = new THREE.Mesh(cone, air); m.scale.set(1, k, k); return m; })));
  const spot = new THREE.SpotLight(0xffe6b8, 0, 420, 0.13, 0.6, 0.55), flare = kit.prop(kit.glow(0xffdf9c, 26, 0.9)); spot.position.set(...LAMP); kit.scene.add(spot, spot.target);
  /** The lighthouse, its beam turned to `a` (0 is +x, toward you is +), dipped by `dip`, `k` as bright as it goes, `cast` how much of that lands on what it hits. */
  const shine = (a: number, k = 1, dip = 0.09, cast = 1) => {
    house.on(TOWER); for (const r of rocks) r.on(); beam.on(LAMP); beam.rotation.set(0, -a, -dip, "YXZ"); beam.visible = k > 0.02; air.opacity = k;
    spot.intensity = 260 * k * cast; spot.target.position.set(LAMP[0] + Math.cos(a) * 100, LAMP[1] - 100 * Math.tan(dip), LAMP[2] + Math.sin(a) * 100);
    flare.on(LAMP); flare.material.opacity = 0.85 * k; if (lit.glass.material instanceof THREE.MeshStandardMaterial) lit.glass.material.emissiveIntensity = 0.02 + 1.6 * k;
  };
  const you = kit.you(), lamp = lantern(kit), standing = (s: number) => { const y = beach(YOU[0], YOU[2]); you.at([YOU[0], y, YOU[2]], -Math.PI / 2, "idle", s); lamp.on([YOU[0] + 0.55, y + 0.02, YOU[2] + 0.2]); lamp.shine(2.6, 1); };
  // the fleet: a hull, a mast, a sail each, and a lamp at the masthead
  const FLEET: readonly P[] = [[-6, 0, -74], [34, 0, -72], [-2, 0, -104], [48, 0, -100], [-18, 0, -122], [38, 0, -132], [-3, 0, -150], [54, 0, -160], [-34, 0, -164], [1, 0, -182], [72, 0, -182], [44, 0, -200]];
  const fleet = FLEET.slice(0, low ? 9 : 12).map((at, i) => ({ at, way: 0.5 + 0.7 * Math.sin(i * 2.3), boat: kit.prop(new THREE.Mesh(sailboat(i), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide }))), lamp: kit.prop(kit.glow(0xff9a3a, 3.4, 0.9)) }));
  const spit = mulberry32(9), burst = kit.puffs(0x9fb2c2, Array.from({ length: low ? 24 : 40 }, (): [number, P] => { const x = spit() * 2 - 1; return [3.28 + spit() * 0.35, [22 + 40 * x, 2 + 30 * (1 - x * x) * spit(), -100 + 14 * spit()]]; }), 23, 3);
  const gaze = new THREE.SpotLight(0xffb040, 0, 160, 0.16, 0.8, 0.5); gaze.castShadow = !low; gaze.shadow.mapSize.set(1024, 1024); gaze.shadow.bias = -0.002; kit.scene.add(gaze, gaze.target);

  const beast = giant(kit, "leviathan"), [hide, foam, spray, birds, pool, mouth] = beast.group.children, eyes = [-1, 1].map(() => kit.prop(kit.glow(0xffb63a, 7, 0)));
  const bare = (on: boolean) => { for (const o of [foam, spray]) if (o) o.visible = on; if (hide) hide.visible = true; if (birds) birds.visible = false; };
  /** Its eyes alight, `k` as bright as they go. */
  const stare = (k: number) => { if (!mouth) return; for (const e of eyes) e.scale.setScalar(7); beast.group.updateMatrixWorld(true); eyes.forEach((e, i) => { e.on(); e.position.set(mouth.position.x - 4.2, mouth.position.y + 5, mouth.position.z + (i ? 5.4 : -5.4)).applyMatrix4(beast.group.matrixWorld); e.material.opacity = 0.8 * k; }); };
  // --- where it goes: in through the fleet; at you; up; and away, for its tail
  const swims: Walk = { x: 12, y: 0, z: -186, yaw: Math.PI / 2 + 0.04, v: 13, settle: 16, phase: () => "hunt" };
  const lands: Walk = { x: 4, y: 11.5, z: -150, yaw: Math.PI / 2 + 0.01, v: 20.5, settle: 8, phase: () => "omen", jaw: (s) => over(s, 1.6, 3.2) };
  const looks: Walk = { x: -5, y: 0, z: -96, yaw: Math.PI / 2 - 0.08, v: 1.2, settle: 14, phase: () => "hunt", jaw: (s) => 0.35 * over(s, 2.2, 3.6) };
  /** The second its tail comes down. */
  const SMASH = 3.3;
  const turns: Walk = { x: 186, y: 0, z: -236, yaw: -0.6, v: 1.5, settle: 14, phase: () => "hunt", tail: (s) => over(s, 0, 2.5) * (1 - over(s, SMASH - 0.32, SMASH) ** 2) };
  /** The two lights by themselves, `gap` apart about `at`, `k` as bright as they go, `size` across. */
  const lights = (at: P, gap: number, k: number, size: number) => eyes.forEach((e, i) => { e.on([at[0] + (i ? gap : -gap) / 2, at[1], at[2]]); e.scale.setScalar(size); e.material.opacity = k; });
  /** The fleet at second `s`, once what goes under it has got as far as `z` along x = 12: each boat lies on the water as it stands, and is shoved to its own side as that goes by. */
  const sail = (s: number, z = -999) => fleet.forEach(({ boat, lamp, at: [x, , bz], way }, i) => {
    const by = over(z - bz, -20, 16), side = x < 12 ? -1 : 1, k = Math.exp(-(((x - 12) / 26) ** 2)), px = x + side * 17 * k * by, roll = 0.05 * Math.sin(s * 1.3 + i * 2.1) + side * 0.95 * k * Math.sin(by * Math.PI) + 0.22 * k * by * Math.sin(s * 2.6 + i);
    const y = 0.1 + 0.12 * Math.sin(s * 1.1 + i * 1.7) + sea.up(px, bz); boat.on([px, y, bz], way + side * 0.8 * k * by); boat.rotation.x = roll;
    lamp.on([px + 7.2 * Math.sin(roll) * Math.sin(way), y + 7.2 * Math.cos(roll), bz + 7.2 * Math.sin(roll) * Math.cos(way)]);
  });
  /** The beam goes round: how far, `s` seconds in. It is over the open water in front of you every ten seconds. */
  const round = (s: number) => -2.5 + s * 0.628;
  /** What comes in under the water: a hump of it, with two lights in it. */
  const under = (z: number, high: number, k: number) => { sea.swell(12, z, 24, high); lights([12, high * 0.8 + 0.6, z + 6], 11, k, 15); };

  const film: Pick<Film, "entrance"> = {
    entrance: [
      // the coast at night: you, the light going round, and the fishing fleet out, a lamp on every mast. Nothing happens
      { cam: (u) => ({ from: [lerp(12, 10.8, u), lerp(4.6, 4.2, u), lerp(15, 13, u)], at: [-8, 9, -60], fov: 48 }), act: (_, s) => { gaze.intensity = 0; kit.lit([0, 0, -10], 40); shore.on(); swell(s, 0.09); shine(round(s)); standing(s); sail(s); } },
      // over your shoulder: a line of lamps, all rocking. The beam goes by, and there is a sail under every one but two. Those two go down
      { cam: (u, _, tall) => ({ from: [tall ? 1.85 : 2.4, 1.75, 2], at: [tall ? 7 : 9.5, 3.8, -80], fov: tall ? 32 : lerp(34, 27, u) }), act: (_, s) => {
        gaze.intensity = 0; kit.lit([0, 0, -2], 12); shore.on(); swell(6 + s, 0.07); shine(round(6 + s)); standing(s); const gone = over(s, 7, 8.6); if (gone > 0.4) sea.swell(18, -206, 14, 3.5 * over(s, 7.4, 8.8)); sail(6 + s);
        lights([17, lerp(4.4, -1.5, gone), -210], 11, over(s, 0.8, 1.8) * (1 - over(s, 8, 8.5)), 9);
      } },
      // from the air: the water stands up and comes through them, and shoves every boat out of its way
      { cam: (u, _, tall) => ({ from: [lerp(58, 50, u), lerp(33, 27, u), lerp(-58, -34, u)], at: [tall ? 14 : 8, 0, lerp(-128, -92, u)], fov: tall ? 66 : 50 }), act: (_, s) => { gaze.intensity = 0; kit.lit([12, 0, -110], 110); shore.on(); swell(15 + s, 0.1); shine(round(17 + s * 0.6), 0.8, 0.14); const z = lerp(-205, -50, s / 7); under(z, 6.5, 0.42); sail(15 + s, z); } },
      // and up it comes, swimming, coil after coil
      { cam: (u, _, tall) => ({ from: [lerp(74, 66, u), lerp(7, 9, u), lerp(-76, -52, u)], at: [tall ? 10 : 2, 13, lerp(-150, -104, u)], fov: tall ? 64 : 50 }), act: (_, s) => { gaze.intensity = 0; kit.lit([10, 0, -140], 130); swell(22 + s, 0.14); shine(lerp(-1.6, -0.3, s / 6.5), 1, 0.13); beast.play(swims, s); bare(true); sail(22 + s, -20); stare(0.5); } },
      // from the edge of the water: it does not slow down
      { cam: (u, _, tall) => ({ from: [1.4 + 0.05 * Math.sin(u * 90), lerp(1.05, 0.8, u) + 0.04 * Math.sin(u * 71), 0.6], at: [2, lerp(5, 13, u * u), -60], fov: tall ? 66 : 52 }), act: (_, s) => { gaze.intensity = 0; kit.lit([0, 0, -50], 60); shore.on(); swell(28 + s, 0.16); sea.swell(3, -150 + 20.5 * s + 62, 22, 3.6); shine(2.4, 0.4); beast.play(lands, s); bare(true); stare(1); } },
      // it stops, and it looks at you
      { cam: (u) => ({ from: [lerp(3.3, 2.9, u), lerp(0.95, 0.8, u), lerp(5.4, 4.6, u)], at: [-1.5, lerp(9, 11, u), -50], fov: 58 }), act: (_, s) => {
        kit.lit([0, 0, -2], 14); shore.on(); swell(44 + s, 0.13); shine(2.4, 0.4); standing(s); beast.play(looks, s); bare(true); stare(1); sail(44 + s, -20);
        gaze.position.set(-2, 29, -56); gaze.target.position.set(YOU[0], 0.6, YOU[2]); gaze.intensity = 24 * over(s, 0.4, 1.3);
      } },
      // it goes. Its tail doesn't, yet: it stands up over the bay, and comes down, and the sea gets up
      { cam: (u, _, tall) => { const jolt = 0.12 * Math.max(0, 1 - Math.abs(u * 8 - SMASH - 0.35) * 1.4) * Math.sin(u * 420); return { from: [lerp(3.6, 3, u), 1.5 + jolt, lerp(5.6, 6.6, u)], at: [tall ? lerp(30, 2, over(u, 0.42, 0.56)) : 9, lerp(26, 12, over(u, 0.36, 0.5)), -70], fov: tall ? 72 : 60 }; }, act: (_, s) => {
        gaze.intensity = 0; kit.lit([4, 0, -40], 70); shore.on(); swell(50 + s, 0.16); shine(round(12 + s * 0.8)); standing(s);
        const far = over(s, SMASH + 0.1, 8), high = 25 * over(s, SMASH, SMASH + 1.9); if (high > 0) sea.wall(lerp(-74, -15, far ** 1.25), 13, high);
        beast.play(turns, s); bare(true); sail(50 + s, -20); burst(s);
      } },
    ],
  };
  return { kit, film };
}

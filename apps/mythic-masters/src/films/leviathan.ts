// The Leviathan: night on the Pacific coast. A lighthouse turns its light over the sea, and two lights out there look back.
// They go under and come in. The beam finds one coil, then another, then it runs out of beam. It comes up level with the
// lamp to see what has been staring at it, and the lamp goes out. Then it looks at you.
// It is the world's own titan (src/world/titan-models/leviathan.ts), at its own size.
import * as THREE from "three";
import { giant, type Walk } from "./giant.ts";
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

/** The lamp, `s` seconds into being looked at: it holds, it falters three times, and what is left of it goes red and out. */
const dying = (s: number) => s > 6.2 ? 0.3 * Math.exp(-(s - 6.2) * 6) : Math.max(0.08, 1 - 0.45 * over(s, 4.9, 6.1) - 0.75 * [5.1, 5.5, 5.75].reduce((d, at) => d + Math.exp(-(((s - at) / 0.06) ** 2)), 0));

export function set(env: THREE.Texture | null, low: boolean) {
  const HAZE = 0x22364a, kit = new Kit({ top: 0x070d1c, low: HAZE, fog: [90, 620], key: [9, 10, -14], keyColor: 0xb8ccf0, keyPower: 2.1, fill: 0.85, fillColor: 0x5f7fa8, stars: true, disc: { at: MOON, size: 17, color: 0xe8eefc, glow: 0.3 } }, env, low);
  const haze = new THREE.Color(HAZE); kit.add(overcast());
  const sand = kit.ground("sand", 0x6c675f, beach, 180, 5); sand.material.roughness = 0.62; const shore = kit.prop(sand);
  const sea = kit.prop(water(new THREE.PlaneGeometry(1100, 900), low ? 512 : 1024, { deep: 0x081a26, chop: 0.12, scale: 7, fog: haze, far: 560 }));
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
  // someone fishing late: a hull, a lantern
  const hull = new THREE.CylinderGeometry(1.1, 0.5, 6.4, 14, 6).rotateZ(Math.PI / 2), hp = hull.getAttribute("position");
  for (let i = 0; i < hp.count; i++) { const x = hp.getX(i), n = Math.sqrt(Math.max(0, 1 - (Math.abs(x) / 3.4) ** 2.4)); hp.setXYZ(i, x, Math.min(0.5, hp.getY(i) * 0.8) + 0.25 * (x / 3.2) ** 2, hp.getZ(i) * n); } hull.computeVertexNormals();
  const skiff = kit.prop(group(solid(hull, 0xb9ae98), solid(new THREE.CylinderGeometry(0.05, 0.05, 3.4, 6).translate(0.6, 2, 0), 0x5a4a38))), out = lantern(kit);
  const gaze = new THREE.SpotLight(0xffb040, 0, 160, 0.16, 0.8, 0.5); gaze.castShadow = !low; gaze.shadow.mapSize.set(1024, 1024); gaze.shadow.bias = -0.002; kit.scene.add(gaze, gaze.target);

  const beast = giant(kit, "leviathan"), [hide, foam, spray, birds, , mouth] = beast.group.children, eyes = [-1, 1].map(() => kit.prop(kit.glow(0xffb63a, 7, 0)));
  const bare = (on: boolean) => { for (const o of [foam, spray]) if (o) o.visible = on; if (hide) hide.visible = true; if (birds) birds.visible = false; };
  /** Its eyes alight, `k` as bright as they go. */
  const stare = (k: number) => { if (!mouth) return; beast.group.updateMatrixWorld(true); eyes.forEach((e, i) => { e.on(); e.position.set(mouth.position.x - 4.2, mouth.position.y + 5, mouth.position.z + (i ? 5.4 : -5.4)).applyMatrix4(beast.group.matrixWorld); e.material.opacity = 0.8 * k; }); };
  // --- where it goes: it lies far out, comes in between the stacks, crosses behind them, rears at the tower, turns on you
  const lies: Walk = { x: 30, y: 14.5, z: -236, yaw: Math.PI / 2, v: 0, settle: 8, phase: () => "omen" };
  const comes: Walk = { x: 2, y: -3.5, z: -246, yaw: Math.PI / 2 + 0.25, v: 9, settle: 8, phase: () => "omen" };
  const crosses: Walk = { x: -42, y: 0, z: -150, yaw: Math.PI, v: 9, settle: 14, phase: () => "hunt" };
  const rears: Walk = { x: 26, y: 0, z: -80, yaw: Math.PI, v: 0.6, settle: 6, phase: (s) => (s < 0.2 ? "omen" : "rise") };
  const looks: Walk = { x: -5, y: 0, z: -96, yaw: Math.PI / 2 - 0.08, v: 1.2, settle: 14, phase: () => "hunt", jaw: (s) => 0.35 * over(s, 2.6, 4) };

  const film: Pick<Film, "entrance"> = {
    entrance: [
      // the coast at night, the light going round, you on the sand
      { cam: (u) => ({ from: [lerp(12, 10, u), lerp(4.6, 4, u), lerp(15, 12, u)], at: [-17, 9, -60], fov: 46 }), act: (_, s) => { gaze.intensity = 0; kit.lit([0, 0, -10], 40); shore.on(); swell(s); shine(-2.5 + s * 0.62); standing(s); } },
      // over your shoulder: the beam goes by, and two lights out there don't
      { cam: (u, _, tall) => ({ from: [tall ? 1.85 : lerp(2.5, 2.2, u), 1.75, lerp(2.3, 1.7, u)], at: [tall ? -1 : lerp(6, 9, u), 3.4, -80], fov: tall ? 32 : lerp(34, 27, u) }), act: (_, s) => { gaze.intensity = 0; kit.lit([0, 0, -2], 12); shore.on(); swell(8 + s); shine(-1.75 + s * 0.42); standing(s); beast.play(lies, s); bare(false); if (hide) hide.visible = false; } },
      // from the lighthouse gallery, looking down: they have gone under, and they are coming in
      { cam: (u) => ({ from: [lerp(-38, -36, u), 37, -82], at: [lerp(2, -4, u), lerp(2, -14, u), -172], fov: 50 }), act: (_, s) => { gaze.intensity = 0; kit.lit([0, 0, -120], 90); shore.on(); swell(16 + s, 0.1); shine(lerp(-1.9, -0.75, s / 5), 0.8, 0.2); beast.play(comes, s); bare(false); } },
      // the beam runs along it
      { cam: (u, _, tall) => ({ from: [lerp(14, 22, u), lerp(4, 5, u), lerp(-10, -14, u)], at: [lerp(36, 48, u) - (tall ? 16 : 0), 9, -150], fov: tall ? 58 : 48 }), act: (_, s) => {
        gaze.intensity = 0; kit.lit([30, 0, -160], 150); swell(24 + s, 0.13); shine(lerp(-1.25, -0.62, over(s, 0.6, 7)), 1, 0.13); beast.play(crosses, s); bare(true);
        skiff.on([25, 0.25 + 0.15 * Math.sin(s * 1.6), -52], 0.4); skiff.rotation.z = 0.05 * Math.sin(s * 1.6 + 1); out.on([25, 1.6, -52]); out.shine(14, 4);
      } },
      // it comes up level with the lamp, and the lamp goes out
      { cam: (u, _, tall) => ({ from: [lerp(-18, -20, u), lerp(9, 13, u), lerp(-14, -20, u) + (tall ? 20 : 0)], at: [tall ? -24 : -26, lerp(17, 27, over(u, 0, 0.6)), -80], fov: tall ? 60 : 52 }), act: (_, s) => { gaze.intensity = 0; kit.lit([-20, 16, -80], 60); swell(34 + s, 0.17); shine(lerp(-1.4, 0, over(s, 1, 4.4)), dying(s), 0.03, 0.22); beast.play(rears, s); bare(true); stare(over(s, 6.4, 7)); } },
      // then it looks at you
      { cam: (u) => ({ from: [lerp(3.3, 2.9, u), lerp(0.95, 0.8, u), lerp(5.4, 4.6, u)], at: [-1.5, lerp(9, 11, u), -50], fov: 58 }), act: (_, s) => {
        kit.lit([0, 0, -2], 14); shore.on(); swell(44 + s, 0.13); shine(0, 0); standing(s); beast.play(looks, s); bare(true); stare(1);
        gaze.position.set(-2, 29, -56); gaze.target.position.set(YOU[0], 0.6, YOU[2]); gaze.intensity = 24 * over(s, 0.7, 1.6);
      } },
    ],
  };
  return { kit, film };
}

// The Leviathan: night on the Pacific coast, one take from the beach. The lighthouse turns over a line of dots, the fishing
// fleet's lamps. Two of the dots are quicker than the rest; they blink; they sink. A bump in the water comes in and shoves the
// boats aside. Two eyes, much nearer, and gone. Then it is out of the sea side on, furious, and its tail puts up a wall of water.
// It is the world's own titan (src/world/titan-models/leviathan.ts), at its own size.
import * as THREE from "three";
import { giant, type Walk } from "./giant.ts";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { lantern, water } from "./props.ts";
import { noise } from "../world/cavity.ts";
import { type Film, group, Kit, lerp, mulberry32, over, type P, solid, type Take } from "./kit.ts";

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
  const rocks = [[TOWER[0], TOWER[2], 11, 8], [124, -112, 8, 21], [132, -190, 12, 27], [-104, -160, 12, 24]].map(([x, z, r, h], i) => { const m = kit.prop(new THREE.Mesh(stack(r!, h!, i + 3), rock)); m.castShadow = m.receiveShadow = true; m.position.set(x!, 0, z!); return m; });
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
  const FLEET: readonly P[] = [[-24, 0, -186], [38, 0, -174], [-5, 0, -152], [29, 0, -146], [62, 0, -190], [3, 0, -205], [-46, 0, -198], [46, 0, -208], [28, 0, -200], [-15, 0, -212], [56, 0, -160], [80, 0, -196]];
  const fleet = FLEET.slice(0, low ? 9 : 12).map((at, i) => ({ at, way: 0.5 + 0.7 * Math.sin(i * 2.3), boat: kit.prop(new THREE.Mesh(sailboat(i), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide }))), lamp: kit.prop(kit.glow(0xff9a3a, 3.4, 0.9)) }));
  const spit = mulberry32(9), burst = kit.puffs(0x9fb2c2, [
    ...Array.from({ length: low ? 10 : 16 }, (_, i): [number, P] => { const a = i * 2.4, r = 5 + 9 * spit(); return [31.45 + spit() * 0.45, [2 + Math.cos(a) * r * 1.3, 1 + 12 * spit(), -122 + Math.sin(a) * r]]; }),
    ...Array.from({ length: low ? 12 : 20 }, (): [number, P] => { const x = spit() * 2 - 1; return [37.85 + spit() * 0.35, [88 + 34 * x, 2 + 32 * (1 - x * x) * spit(), -172 + 16 * spit()]]; })], 21, 2.8);
  const gaze = new THREE.SpotLight(0xffb040, 0, 160, 0.16, 0.8, 0.5); gaze.castShadow = !low; gaze.shadow.mapSize.set(1024, 1024); gaze.shadow.bias = -0.002; kit.scene.add(gaze, gaze.target);

  const beast = giant(kit, "leviathan"), [hide, foam, spray, birds, pool, mouth] = beast.group.children, eyes = [-1, 1].map(() => kit.prop(kit.glow(0xffb63a, 7, 0)));
  const bare = (on: boolean) => { for (const o of [foam, spray]) if (o) o.visible = on; if (hide) hide.visible = true; if (birds) birds.visible = false; };
  /** Its eyes alight, `k` as bright as they go, its head looking `h` round to the side. */
  const stare = (k: number, h: number) => { if (!mouth) return; beast.group.updateMatrixWorld(true); eyes.forEach((e, i) => { const w = i ? 5.4 : -5.4; e.on(); e.position.set(mouth.position.x - 4.2 * Math.cos(h) - w * Math.sin(h), mouth.position.y + 5, mouth.position.z - 4.2 * Math.sin(h) + w * Math.cos(h)).applyMatrix4(beast.group.matrixWorld); e.scale.set(5.5, 5.5, 1); e.material.color.set(0xffb63a); e.material.opacity = 0.8 * k; }); };
  // --- it is under the water, then its eyes are, then all of it isn't
  /** Seconds of the film each thing happens at. */
  const T = { drift: 4.5, blink: [12.2, 13.2], sink: 14.3, bump: 17, near: 24.6, gone: 28.3, out: 31.6, roar: 32.9, tail: 34.8, smash: 38 };
  /** Close in, only the top of its head and its eyes out of the water. */
  const peers: Walk = { x: 9, y: 11.5, z: -112, yaw: Math.PI / 2, v: 0.4, settle: 8, phase: () => "omen", sunk: (s) => 15 * (1 - over(s, 0, 1.6)) + 15 * over(s, T.gone - T.near, T.gone - T.near + 1.5) };
  /** Straight up out of it, side on, the body lying round the bay behind, and it turns its head to you. The tail is the last of it. */
  const LOOK = -1.15, rage = (s: number) => over(s, T.roar - T.out - 0.5, T.roar - T.out + 0.2);
  const pops: Walk = { x: 13, y: 0, z: -124, yaw: Math.PI, v: 0.5, settle: 14, bend: 0.0125, phase: () => "rise",
    sunk: (s) => 62 * (1 - over(s, 0, 0.95)) - 7 * Math.sin(Math.PI * over(s, 0.6, 2)), face: (s) => LOOK * rage(s) + 0.1 * Math.sin(s * 9) * rage(s) * (1 - over(s, 2.6, 3.4)), jaw: (s) => rage(s) * (1 - 0.6 * over(s, 3, 3.6)) + 0.6 * over(s, 6.6, 7.4),
    tail: (s) => over(s, T.tail - T.out - 1.4, T.smash - T.out - 0.6) * (1 - over(s, T.smash - T.out - 0.3, T.smash - T.out) ** 2) };
  const BOAT = new THREE.Color(0xff9a3a), EYE = new THREE.Color(0xffc648);
  /** A lamp as big as it looks from `c`: every light on the water is the same dot, however far out it is. */
  const dot = (m: THREE.Sprite, c: THREE.Vector3) => m.scale.setScalar(Math.max(2.6, 0.026 * m.position.distanceTo(c)));
  /** The fleet at film second `t`, with the hump got as far as `z` along x = LANE: each boat lies on the water as it stands, and is shoved to its own side as that goes by. */
  const LANE = 16, sail = (t: number, z: number, c: THREE.Vector3) => fleet.forEach(({ boat, lamp, at: [x, , bz], way }, i) => {
    const by = over(z - bz, -22, 16), side = x < LANE ? -1 : 1, k = Math.exp(-(((x - LANE) / 34) ** 2)), px = x + t * 0.35 * Math.cos(i * 2.6) + side * 17 * k * by, roll = 0.05 * Math.sin(t * 1.3 + i * 2.1) + side * 0.95 * k * Math.sin(by * Math.PI) + 0.22 * k * by * Math.sin(t * 2.6 + i) * (1 - over(t, 26, 31));
    const y = 0.1 + 0.12 * Math.sin(t * 1.1 + i * 1.7) + sea.up(px, bz); boat.on([px, y, bz], way + side * 0.8 * k * by); boat.rotation.x = roll;
    lamp.on([px + 7.2 * Math.sin(roll) * Math.sin(way), y + 7.2 * Math.cos(roll), bz + 7.2 * Math.sin(roll) * Math.cos(way)]); dot(lamp, c);
  });
  /** The two that aren't lamps, far out: they lie among the rest, then they go through them, blink, and sink. */
  const two = (t: number, c: THREE.Vector3) => {
    const x = lerp(-36, LANE, over(t, T.drift, T.blink[0]! - 0.3)), shut = Math.max(...T.blink.map((b) => Math.max(0, 1 - Math.abs(t - b) / 0.2))), down = over(t, T.sink, T.sink + 2.2);
    eyes.forEach((e, i) => { e.on([x + (i ? 5.5 : -5.5), lerp(6.6, -2.5, down) + 0.12 * Math.sin(t * 1.2), -188]); e.material.color.lerpColors(BOAT, EYE, over(t, T.blink[0]! - 1.5, T.blink[0]!)); e.material.opacity = 0.9 * (1 - over(down, 0.8, 1)); dot(e, c); const wide = e.scale.x * lerp(1, 1.35, over(t, T.drift + 3, T.blink[0]!)); e.scale.set(wide, wide * Math.max(0.04, 1 - shut), 1); });
  };
  /** The beam goes round once in ten seconds; it is over the lamps first at 2 s. */
  const round = (t: number) => -2.05 + t * 0.628;

  // --- one take, from the beach, looking out to sea all the way through: where the camera is by the second
  type Key = readonly [t: number, from: P, at: P, fov: number];
  const WIDE: readonly Key[] = [[0, [7.5, 4.2, 13], [-8, 8, -90], 46], [4.5, [6.4, 3.6, 10], [-4, 7.5, -90], 43], [10.6, [2.5, 2.1, 3.4], [15, 5.5, -120], 25], [16.4, [2.4, 2, 3.1], [17, 4, -120], 22], [19.6, [5, 11, 9], [14, 0, -110], 40], [23.4, [4.6, 10, 8.4], [12, -2, -80], 44], [25.4, [2.7, 1.9, 3.6], [8, 4, -60], 40], [31.5, [2.6, 1.8, 3.2], [8, 4, -60], 36], [32.3, [3.6, 1.5, 6.6], [2, 24, -100], 50], [34.6, [3.6, 1.5, 6.4], [0, 25, -100], 44], [36.8, [3.6, 1.5, 7], [18, 27, -100], 60], [43, [3.2, 1.3, 7.6], [11, 21, -100], 62]];
  const TALL: readonly Key[] = [[0, [7.5, 4.2, 13], [-23, 11, -90], 60], [4.5, [6.4, 3.6, 10], [-6, 8, -90], 52], [10.6, [2, 2.1, 3.4], [15, 5.5, -120], 33], [16.4, [1.9, 2, 3.1], [16, 4, -120], 30], [19.6, [5, 13, 9], [14, 0, -110], 50], [23.4, [4.6, 12, 8.4], [12, -2, -80], 56], [25.4, [2, 1.9, 3.6], [8, 4, -60], 46], [31.5, [1.9, 1.8, 3.2], [8, 4, -60], 42], [32.3, [3, 1.5, 6.6], [2, 26, -100], 70], [35.2, [3, 1.5, 6.8], [2, 26, -100], 70], [36.8, [3, 1.5, 7], [58, 32, -100], 74], [38.3, [3, 1.5, 7], [58, 22, -100], 74], [40, [2.8, 1.4, 7.6], [4, 24, -100], 74], [43, [2.6, 1.3, 8], [4, 22, -100], 74]];
  const mix = (a: P, b: P, k: number): P => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
  const shot = (t: number, tall: boolean) => {
    const keys = tall ? TALL : WIDE, i = Math.max(0, Math.min(keys.length - 2, keys.findIndex((k) => k[0] > t) - 1 + (t >= keys.at(-1)![0] ? keys.length : 0))), a = keys[i]!, b = keys[i + 1]!, k = over(t, a[0], b[0]);
    const jolt = 0.16 * Math.max(0, 1 - Math.abs(t - T.out - 0.7) / 0.9) + 0.2 * Math.max(0, 1 - Math.abs(t - T.smash - 0.35) / 0.8), [x, y, z] = mix(a[1], b[1], k);
    return { from: [x, y + jolt * Math.sin(t * 52), z] as const, at: mix(a[2], b[2], k), fov: lerp(a[3], b[3], k) };
  };
  const eye = new THREE.Vector3(); let tallNow = false;
  const all = (t: number) => {
    eye.set(...shot(t, tallNow).from); gaze.intensity = 0; shore.on(); standing(t); burst(t);
    kit.lit(t < T.near ? [0, 0, -2] : [6, 0, -50], t < T.near ? 14 : 90);
    const rough = lerp(0.07, 0.15, over(t, T.bump, T.near)) * (1 - 0.6 * over(t, T.gone, T.out - 0.6)) + 0.1 * over(t, T.out, T.out + 0.5); swell(t, rough); shine(round(t), 1, 0.105);
    const z = lerp(-200, -66, over(t, T.bump - 1, T.near + 0.2)), hump = 6.5 * over(t, T.bump - 0.6, T.bump + 1.6) * (1 - over(t, T.near - 0.8, T.near + 0.8)); if (hump > 0.01) sea.swell(lerp(LANE, 9, over(z, -120, -66)), z, 22, hump);
    // where they went down, and where they go down again
    if (t > T.sink + 1.4 && t < T.sink + 6) sea.ring(0, LANE, -188, t - T.sink - 1.4, 30); if (t > T.gone + 0.7 && t < T.out) sea.ring(0, 9, -66, t - T.gone - 0.7, 26);
    if (t > T.smash) sea.wall(lerp(-84, -13, over(t, T.smash + 0.1, 43.4) ** 1.2), 13, 25 * over(t, T.smash, T.smash + 1.9));
    sail(t, z, eye);
    if (t < T.sink + 2.4) two(t, eye);
    else if (t >= T.near && t < T.gone + 1.6) { beast.play(peers, t - T.near); bare(false); stare(0.62 * (1 - over(t, T.gone + 0.4, T.gone + 1.3)), 0); }
    else if (t >= T.out) { beast.play(pops, t - T.out); bare(t > T.out + 0.7); stare(0.8, LOOK * rage(t - T.out)); }
  };
  let from = 0;
  const film: Pick<Film, "entrance"> = { entrance: [
    7, // 1: the lighthouse, and a line of dots
    4, // two of them move, and blink
    6, // they sink
    7.6, // a bump in the water, and the boats get out of its way
    3.7, // two eyes, much nearer
    3.3, // and gone
    11.8, // out it comes, and down comes its tail
  ].map((long): Take => { const at = from; from += long; return { cam: (_, s, tall) => { tallNow = tall; return shot(at + s, tall); }, act: (_, s) => all(at + s) }; }) };
  return { kit, film };
}

// The Leviathan: night on the Pacific coast, one take from the beach. The lighthouse turns over the fishing fleet's lamps. One
// of them is a little quicker than the rest; it turns, and it is two; they blink; they sink. A bump in the water shoves the
// boats aside. A croc's eyes, right in front of you, and a back that slides by. Then it goes over like a dolphin, and the rest of it
// follows, and there is more of it further out, and more; and its tail stands up like a scorpion's, and comes down. You run.
// It is the world's own titan (src/world/titan-models/leviathan.ts), at its own size.
import * as THREE from "three";
import { giant, type Walk } from "./giant.ts";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { lantern, water } from "./props.ts";
import { noise } from "../world/cavity.ts";
import { leviathan } from "../world/titan-models/leviathan.ts";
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
  const HAZE = 0x22364a, kit = new Kit({ top: 0x070d1c, low: HAZE, fog: [90, 860], key: [9, 10, -14], keyColor: 0xb8ccf0, keyPower: 2.1, fill: 0.85, fillColor: 0x5f7fa8, stars: true, disc: { at: MOON, size: 17, color: 0xe8eefc, glow: 0.3 } }, env, low);
  const haze = new THREE.Color(HAZE); kit.add(overcast());
  const sand = kit.ground("sand", 0x6c675f, beach, 180, 5); sand.material.roughness = 0.62; const shore = kit.prop(sand);
  const sea = kit.prop(water(new THREE.PlaneGeometry(1100, 900, low ? 110 : 220, low ? 180 : 360), low ? 512 : 1024, { deep: 0x081a26, chop: 0.12, scale: 7, fog: haze, far: 560 }));
  const swell = (t: number, chop = 0.12) => { sea.on([0, 0, -440]); sea.still(t, chop); };
  // the rocks: the lighthouse's own, and four stacks out in the water
  const rock = kit.layer("rock", 0x59606a, 6);
  const rocks = [[TOWER[0], TOWER[2], 11, 8], [176, -118, 8, 21], [-150, -230, 12, 27], [-104, -160, 12, 24]].map(([x, z, r, h], i) => { const m = kit.prop(new THREE.Mesh(stack(r!, h!, i + 3), rock)); m.castShadow = m.receiveShadow = true; m.position.set(x!, 0, z!); return m; });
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
  const you = kit.you(), lamp = lantern(kit);
  // the fleet: a hull, a mast, a sail each, and a lamp at the masthead
  const FLEET: readonly P[] = [[-30, 0, -238], [52, 0, -188], [-10, 0, -168], [34, 0, -146], [92, 0, -226], [-4, 0, -262], [30, 0, -214], [70, 0, -152], [118, 0, -190], [-64, 0, -252], [66, 0, -264], [150, 0, -246]];
  const fleet = FLEET.slice(0, low ? 9 : 12).map((at, i) => ({ at, way: 0.5 + 0.7 * Math.sin(i * 2.3), boat: kit.prop(new THREE.Mesh(sailboat(i), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide }))), lamp: kit.prop(kit.glow(0xff9a3a, 3.4, 0.9)) }));
  const spit = mulberry32(9), burst = kit.puffs(0x8fa3b4, [
    ...Array.from({ length: low ? 6 : 10 }, (): [number, P] => [34.1 + spit() * 0.4, [2 + 12 * (spit() - 0.5), 0.5 + 3 * spit(), -86 + 12 * (spit() - 0.5)]]),
    ...Array.from({ length: low ? 10 : 18 }, (): [number, P] => { const x = spit() * 2 - 1; return [44.38 + spit() * 0.16, [2 + 26 * x, 1 + 10 * (1 - x * x) * spit(), -86 - 24 * x + 10 * spit()]]; })], 12, 2);
  const gaze = new THREE.SpotLight(0xffb040, 0, 160, 0.16, 0.8, 0.5); gaze.castShadow = !low; gaze.shadow.mapSize.set(1024, 1024); gaze.shadow.bias = -0.002; kit.scene.add(gaze, gaze.target);

  const beast = giant(kit, "leviathan"), [hide, foam, spray, birds, pool, mouth] = beast.group.children, eyes = [-1, 1].map(() => kit.prop(kit.glow(0xff9a3a, 7, 0)));
  const bare = (on: boolean) => { for (const o of [foam, spray]) if (o) o.visible = on; if (hide) hide.visible = true; if (birds) birds.visible = false; };
  // --- when things happen, in seconds of the film
  const T = { drift: 5.5, turn: [11, 12.6], blink: [13.1, 14], sink: 15, bump: 17.8, croc: 23.4, by: 27, gone: 30.2, out: 32, far: [34.3, 35.9, 37.6], tail: 40.4, snap: 44.4, run: 45.9, end: 51.4 } as const;
  const SEA = -27, LANE = 14, FAR = -225;
  // the croc: the brow and the eyes, no more, with no ripple; then it slides by, and rolls over once like a dolphin as it goes
  const BY = T.by - T.croc, slid = (s: number) => 3 * s + (s < BY ? 0 : s < BY + 0.8 ? 17 * (s - BY) ** 2 : 27.2 * (s - BY - 0.4));
  const croc: Walk = { x: 64, y: 0, z: -72, yaw: Math.PI - 0.06, v: 0.001, settle: 6, phase: () => "hunt", ahead: slid, face: (s) => -0.95 * (1 - over(s, BY - 0.9, BY + 0.5)),
    line: (s, d) => { const up = lerp(-20, -3, over(s, -0.4, 2.6)) * (1 - over(s, BY - 0.2, BY + 0.7)) + SEA * over(s, BY - 0.2, BY + 0.7), roll = over(s, BY - 0.3, BY + 0.4) * (1 - over(s, BY + 2.1, BY + 3.1));
      return lerp(lerp(up, SEA, over(d, 32, 62)), 0.5, roll * Math.exp(-(((slid(s) - d - 14) / 30) ** 2))); } };
  /** A way through the water that stands still while the body runs along it: under, then up over a hump `high` and `wide`, and under again. */
  const hump = (x: number, high: number, wide: number, low = -18) => low + (high - low) * Math.exp(-((x / wide) ** 2));
  /** How far along the sea that way has got by metre `x` of it (it goes up and down as well): counted from the top of the hump. */
  const along = (x: number, high: number, wide: number) => { let m = 0; const step = x / 24; for (let i = 0; i < 24; i++) { const a = step * i, rise = (hump(a + step, high, wide) - hump(a, high, wide)) / Math.max(0.01, Math.abs(step)); m += step * Math.sqrt(Math.max(0.1, 1 - rise * rise)); } return m; };
  // the breach: over like a dolphin, back arched, its head in again at once; and then the rest of it, and the rest of it
  const HIP = 70.2, OVER: P = [12, 0, -112], YAW = 2.3, leap = 2.5, noseAt = (s: number) => s < leap ? -52 + 42 * s : 53 + 112 * (1 - (1 - Math.min(1, (s - leap) / 7.4)) ** 1.35);
  const S = { tail: T.tail - T.out, snap: T.snap - T.out }, highAt = (s: number) => lerp(lerp(27, 14, over(s, leap, leap + 2)), -22, over(s, S.tail + 0.6, S.tail + 2.2));
  /** The tail, by how steeply it stands: up, its tip curled right over like a scorpion's; a breath back; and then all of it at once, forward and flat. */
  const hook = (s: number, d: number) => { const up = over(s, S.tail - 0.4, S.tail + 2.2), hit = over(s, S.snap - 0.3, S.snap), back = 0.2 * over(s, S.snap - 1, S.snap - 0.35) * (1 - hit);
    return lerp(1.42 * up - back, 3.16, hit) * over(d, 200, 226) + lerp(2.5 * over(s, S.tail + 0.5, S.tail + 3) + back, 0, hit) * over(d, 236, 304); };
  const breach: Walk = { x: OVER[0], y: 0, z: OVER[2], yaw: YAW, v: 0.001, settle: 4, phase: () => "hunt", ahead: (s) => along(noseAt(s) - HIP, highAt(s), 39), sunk: (s) => 60 * over(s, S.snap + 0.35, S.snap + 2.2), jaw: (s) => over(s, 0.3, 0.8) * (1 - over(s, 1.3, 1.9)),
    line: (s, d) => hump(noseAt(s) - d, highAt(s), 39), hook };
  // and further out, and further, and further than that: more of it, each hump the same back running through. The last one up is the first one done
  const rest = ([[112, -196, 25, 2.4], [214, -282, 28, 2.45], [338, -372, 34, 2.5]] as const).slice(0, low ? 2 : 3).map(([x, z, high, yaw], i) => {
    const more = giant(kit, "leviathan", leviathan(beast.model)), at = T.far[i]!, gone = T.tail + 0.9 - i * 0.75, up = (s: number) => lerp(-18, high, over(s, 0, 1.5) * (1 - over(s, gone - at, gone - at + 1.5))), p = (s: number) => 92 + 21 * s;
    const walk: Walk = { x, y: 0, z, yaw, v: 0.001, settle: 3, phase: () => "hunt", ahead: (s) => along(p(s) - HIP, up(s), 40), line: (s, d) => hump(p(s) - d, up(s), 40) };
    return (t: number) => { if (t < at || t > gone + 1.5) return; more.play(walk, t - at); for (const o of more.group.children.slice(3, 5)) o.visible = false; };
  });

  /** A light as big as it looks from the camera: every one on the water is the same dot, however far out it is. */
  const eye = new THREE.Vector3(), dot = (m: THREE.Sprite) => m.scale.setScalar(Math.max(2.4, 0.022 * m.position.distanceTo(eye)));
  /** How much of an eye you can see: it looks out and forward from the side of a head turned to `a` (toward you is PI / 2), so one side on is hidden by the head. */
  const seen = (a: number, side: number, at: THREE.Vector3) => { const x = 0.62 * Math.cos(a) - 0.78 * side * Math.sin(a), z = 0.62 * Math.sin(a) + 0.78 * side * Math.cos(a), dx = eye.x - at.x, dz = eye.z - at.z; return over((x * dx + z * dz) / Math.hypot(dx, dz), 0.02, 0.32); };
  const open = (t: number) => 1 - Math.max(...T.blink.map((b) => Math.max(0, 1 - Math.abs(t - b) / 0.2)));
  /** Far out. Side on it is one light, a little quicker than the rest. Then it turns to look, and there are two. */
  const two = (t: number) => {
    const x = lerp(-46, LANE, over(t, T.drift, T.turn[0] + 0.6)), a = (Math.PI / 2) * over(t, ...T.turn), down = over(t, T.sink, T.sink + 2);
    eyes.forEach((e, i) => { const side = i ? 1 : -1; e.on([x - side * 3.6 * Math.sin(a), lerp(6.8, -2.5, down) + 0.12 * Math.sin(t * 1.2), FAR + side * 3.6 * Math.cos(a)]); dot(e); e.material.opacity = 0.9 * seen(a, side, e.position) * (1 - over(down, 0.8, 1)); e.scale.y *= Math.max(0.04, open(t)); });
  };
  /** Close to: its own two eyes alight, `k` as bright as they go, `size` across, its head turned to `a`. */
  const stare = (k: number, a: number, size: number) => { if (!mouth) return; beast.group.updateMatrixWorld(true); eyes.forEach((e, i) => { const side = i ? 1 : -1; e.on(); mouth.getWorldPosition(e.position); e.position.add(new THREE.Vector3(-4.2 * Math.cos(a) - side * 5.4 * Math.sin(a), 4.9, -4.2 * Math.sin(a) + side * 5.4 * Math.cos(a))); e.scale.setScalar(size); e.material.opacity = k * seen(a, side, e.position); }); };

  // the smack. The air it lets go of gets to a thing when it gets to it: the lamps go out one after another
  const CRACK: P = [OVER[0] + Math.cos(YAW) * 34, 0, OVER[2] + Math.sin(YAW) * 34], reach = (t: number) => (t - T.snap) * 190, hit = (t: number, x: number, z: number, wide = 10) => over(reach(t) - Math.hypot(x - CRACK[0], z - CRACK[2]), 0, wide);
  /** Where the tail is, `m` metres back from where it leaves the water, at breach second `s`. */
  const tailAt = (s: number, m: number, out: THREE.Vector3) => { let f = -34, y = hump(-34, highAt(s), 39); for (let q = 0; q < m; q += 6) { const a = hook(s, 204 + q); f -= Math.cos(a) * Math.min(6, m - q); y += Math.sin(a) * Math.min(6, m - q); } return out.set(OVER[0] + Math.cos(YAW) * f, y, OVER[2] + Math.sin(YAW) * f); };
  // so fast that the air behind its edges turns to cloud, as off a wing in a hard turn: two sheets of it, that hang in the arc it came down
  const SEEDS = low ? 420 : 1100, seed = mulberry32(77), wisps = Array.from({ length: SEEDS }, () => ({ m: 28 + 72 * Math.sqrt(seed()), s: S.snap - 0.3 + 0.31 * seed() ** 0.8, side: seed() < 0.5 ? -1 : 1, edge: seed() ** 3, size: 0.7 + 0.8 * seed(), spin: seed() * 6.28 }));
  const quad = new THREE.InstancedBufferGeometry(); quad.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); quad.setIndex([0, 1, 2, 0, 2, 3]);
  const spots = new THREE.InstancedBufferAttribute(new Float32Array(SEEDS * 4), 4), looks = new THREE.InstancedBufferAttribute(new Float32Array(SEEDS * 2), 2); quad.setAttribute("aAt", spots); quad.setAttribute("aLook", looks); quad.instanceCount = SEEDS;
  const LUMP = "float dot_(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); } float lump(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); vec2 e = vec2(1.0, 0.0); return mix(mix(mix(dot_(i), dot_(i + e.xyy), f.x), mix(dot_(i + e.yxy), dot_(i + e.xxy), f.x), f.y), mix(mix(dot_(i + e.yyx), dot_(i + e.xyx), f.x), mix(dot_(i + e.yxx), dot_(i + 1.0), f.x), f.y), f.z); }";
  const vapour = kit.prop(new THREE.Mesh(quad, new THREE.ShaderMaterial({ transparent: true, depthWrite: false,
    vertexShader: "attribute vec4 aAt; attribute vec2 aLook; varying vec2 q; varying vec2 vLook; void main() { q = position.xy; vLook = aLook; vec4 at = viewMatrix * vec4(aAt.xyz, 1.0); at.xy += q * aAt.w; gl_Position = projectionMatrix * at; }",
    fragmentShader: `${LUMP} varying vec2 q; varying vec2 vLook; void main() { float r = length(q); if (r > 1.0 || vLook.x < 0.004) discard; float n = 0.6 * lump(vec3(q * 1.8, vLook.y)) + 0.4 * lump(vec3(q * 4.6, vLook.y + 3.0)); gl_FragColor = vec4(vec3(0.36, 0.43, 0.52) * (0.75 + 0.5 * (q.y * 0.5 + 0.5)), vLook.x * smoothstep(1.0, 0.1, r) * smoothstep(0.25, 0.75, n)); }` }))); vapour.frustumCulled = false; vapour.renderOrder = 5;
  // and the blow itself: a shell of the same cloud, there and gone, torn at the edges
  const skinOf = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uAge: { value: 0 } },
    vertexShader: "varying float vRim; varying vec3 vP; void main() { vP = position; vec4 at = modelViewMatrix * vec4(position, 1.0); vRim = 1.0 - abs(dot(normalize(normalMatrix * normal), normalize(-at.xyz))); gl_Position = projectionMatrix * at; }",
    fragmentShader: `${LUMP} varying float vRim; varying vec3 vP; uniform float uAge; void main() { float n = 0.55 * lump(vP * 5.0 + uAge) + 0.3 * lump(vP * 13.0) + 0.15 * lump(vP * 31.0), foot = 1.0 - smoothstep(0.05, 0.7, vP.y); float a = (0.22 * vRim * vRim + 0.7 * foot * foot * vRim) * (1.0 - smoothstep(0.72, 1.0, vRim)) * smoothstep(0.42 + 0.4 * uAge, 0.75 + 0.25 * uAge, n + 0.22 * foot) * (1.0 - smoothstep(0.1, 0.62, uAge)); gl_FragColor = vec4(vec3(0.44, 0.52, 0.62), a); }` });
  const shell = kit.prop(new THREE.Mesh(new THREE.SphereGeometry(1, 72, 28, 0, Math.PI * 2, 0, Math.PI / 2), skinOf)), W = new THREE.Vector3(), W2 = new THREE.Vector3();
  const crack = (t: number) => {
    const s = t - T.out, after = t - T.snap; if (after < -0.32 || after > 2.6) return;
    wisps.forEach((w, i) => {
      const age = s - w.s; if (age < 0) { spots.setXYZW(i, 0, -99, 0, 0.01); looks.setXY(i, 0, 0); return; }
      tailAt(w.s, w.m, W); tailAt(w.s - 0.02, w.m, W2); const fast = Math.min(1, W.distanceTo(W2) / 9), wide = (4 + 9 * over(w.m, 60, 88)) * (1 - 0.7 * w.edge) * w.side; // out along the edges of it, across the way it swings
      spots.setXYZW(i, W.x - Math.sin(YAW) * wide, Math.max(1.5, W.y - 2.2 * age), W.z + Math.cos(YAW) * wide, (1.5 + 3.6 * Math.sqrt(age)) * w.size); looks.setXY(i, 0.6 * fast * over(age, 0, 0.04) * Math.exp(-age / 0.42), w.spin + age * 0.6);
    });
    spots.needsUpdate = looks.needsUpdate = true; vapour.on();
    if (after > 0 && after < 1.3) { shell.on(CRACK); shell.scale.set(Math.max(1, reach(t)), Math.max(1, reach(t) * 0.8), Math.max(1, reach(t))); skinOf.uniforms.uAge!.value = after / 1.3; sea.ring(1, CRACK[0], CRACK[2], after, 340); }
  };

  /** The fleet at film second `t`, the hump got as far as `z` along x = LANE: each boat lies on the water as it stands, is shoved to its own side as that goes by, and loses its lamp to the crack. */
  const sail = (t: number, z: number) => fleet.forEach(({ boat, lamp, at: [x, , bz], way }, i) => {
    const by = over(z - bz, -22, 16), side = x < LANE ? -1 : 1, k = Math.exp(-(((x - LANE) / 34) ** 2)), px = x + t * 0.35 * Math.cos(i * 2.6) + side * 17 * k * by, blown = hit(t, px, bz, 60);
    const roll = 0.05 * Math.sin(t * 1.3 + i * 2.1) + side * 0.95 * k * Math.sin(by * Math.PI) + 0.22 * k * by * Math.sin(t * 2.6 + i) * (1 - over(t, 26, 31)) + 0.6 * Math.sin(Math.min(1, blown) * Math.PI);
    const y = 0.1 + 0.12 * Math.sin(t * 1.1 + i * 1.7) + sea.up(px, bz); boat.on([px, y, bz], way + side * 0.8 * k * by); boat.rotation.x = roll;
    lamp.on([px + 7.2 * Math.sin(roll) * Math.sin(way), y + 7.2 * Math.cos(roll), bz + 7.2 * Math.sin(roll) * Math.cos(way)]); dot(lamp); lamp.material.opacity = 0.9 * (1 - hit(t, px, bz));
  });
  /** You: watching, until the crack gets to you. Then you turn round and run, up the beach. The lantern stays. */
  const legs = (t: number) => Math.max(0, t - T.run) * 6.6, person = (t: number) => {
    const z = YOU[2] + legs(t), x = YOU[0] + 0.03 * legs(t), y = beach(YOU[0], YOU[2]); you.at([x, beach(x, z), z], lerp(-Math.PI / 2, Math.PI / 2, over(t, T.run - 0.45, T.run + 0.1)), t < T.run ? "idle" : "run", t < T.run ? t : t - T.run);
    lamp.on([YOU[0] + 0.55, y + 0.02, YOU[2] + 0.2]); lamp.shine(2.6, 1 - 0.85 * hit(t, 0, 0, 20) * (1 - over(t, T.run, T.run + 1)));
  };
  /** The beam goes round once in ten seconds. */
  const turning = (t: number) => -2.05 + t * 0.628;

  // --- one take, from the beach: where the camera is by the second
  type Key = readonly [t: number, from: P, at: P, fov: number];
  const WIDE: readonly Key[] = [[0, [7.5, 4.2, 13], [-3, 9, -90], 48], [5.5, [6.4, 3.6, 10], [2, 7.5, -90], 44], [11.4, [2.5, 2.1, 3.4], [11, 5.5, -120], 26], [17, [2.4, 2, 3.1], [13, 4, -120], 22], [20, [5, 11, 9], [14, 0, -110], 40], [22.8, [4.4, 8, 8], [10, -2, -80], 44], [25, [2.4, 1.6, 3.6], [11, 2.5, -58], 32], [27, [2.4, 1.5, 3.4], [9, 2.5, -58], 30], [28.8, [2.4, 1.6, 3.4], [-10, 3.5, -60], 40], [30, [2.4, 1.7, 3.4], [-8, 4, -60], 44], [31.9, [2.6, 1.8, 3.2], [2, 5, -70], 44],
    [32.9, [3.4, 1.5, 6.4], [12, 17, -100], 54], [34.4, [3.4, 1.5, 6.5], [20, 13, -100], 50], [36.2, [3.4, 1.5, 6.6], [44, 12, -100], 46], [38.4, [3.4, 1.5, 6.7], [58, 10, -100], 40], [40.2, [3.4, 1.5, 6.7], [54, 10, -100], 42], [42.6, [3.4, 1.5, 6.9], [22, 33, -100], 60], [44.1, [3.4, 1.5, 7], [18, 34, -100], 60], [44.6, [3.4, 1.5, 7], [8, 18, -100], 60], [46.4, [3.2, 1.8, 9], [6, 9, -90], 56], [T.end, [3.2, 5.2, 37], [2.4, 6, -20], 56]];
  const TALL: readonly Key[] = [[0, [7.5, 4.2, 13], [-20, 11, -90], 60], [5.5, [6.4, 3.6, 10], [-4, 8, -90], 54], [11.4, [2, 2.1, 3.4], [10, 5.5, -120], 34], [17, [1.9, 2, 3.1], [12, 4, -120], 30], [20, [5, 13, 9], [14, 0, -110], 50], [22.8, [4.4, 9, 8], [10, -2, -80], 56], [25, [2, 1.6, 3.6], [13, 2.5, -58], 44], [27, [2, 1.5, 3.4], [12, 2.5, -58], 42], [28.6, [1.9, 1.6, 3.4], [-14, 4, -60], 52], [30, [1.9, 1.7, 3.4], [-10, 4, -60], 54], [31.9, [1.9, 1.8, 3.2], [2, 5, -70], 48],
    [32.9, [3, 1.5, 6.6], [12, 18, -100], 66], [34.4, [3, 1.5, 6.7], [20, 14, -100], 60], [36.2, [3, 1.5, 6.8], [48, 14, -100], 56], [38.4, [3, 1.5, 6.9], [62, 13, -100], 52], [40.2, [3, 1.5, 6.9], [58, 13, -100], 52], [42.6, [3, 1.5, 7], [30, 34, -100], 68], [44.1, [3, 1.5, 7], [28, 34, -100], 68], [44.6, [3, 1.5, 7], [6, 22, -100], 68], [46.4, [2.9, 1.8, 9.6], [2, 12, -90], 66], [T.end, [2.8, 5.2, 38], [2.2, 9, -20], 66]];
  const mix = (a: P, b: P, k: number): P => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
  const shot = (t: number, tall: boolean) => {
    const keys = tall ? TALL : WIDE, n = keys.findIndex((k) => k[0] > t), i = n < 0 ? keys.length - 2 : n - 1, a = keys[i]!, b = keys[i + 1]!, k = i === keys.length - 2 ? Math.min(1, (t - a[0]) / (b[0] - a[0])) : over(t, a[0], b[0]);
    const felt = T.snap + 0.42, jolt = 0.12 * Math.max(0, 1 - Math.abs(t - T.out - 0.7) / 0.9) + 0.34 * (t < felt ? 0 : Math.max(0, 1 - (t - felt) / 0.9)), [x, y, z] = mix(a[1], b[1], k);
    return { from: [x, y + jolt * Math.sin(t * 52) + 0.07 * over(t, T.run, T.run + 0.5) * Math.sin(t * 15), z] as const, at: mix(a[2], b[2], k), fov: lerp(a[3], b[3], k) };
  };
  let tallNow = false;
  const all = (t: number) => {
    eye.set(...shot(t, tallNow).from); gaze.intensity = 0; shore.on(); person(t); burst(t);
    if (t < T.croc) kit.lit([0, 0, -2], 14); else if (t < T.run + 0.5) kit.lit([4, 0, -50], 95); else {
      const z = YOU[2] + legs(t); kit.lit([2, 0, z], 26); gaze.position.set(5, beach(5, z + 9) + 4, z + 9); gaze.target.position.set(2, beach(2, z) + 1, z); gaze.intensity = 9 * over(t, T.run + 0.5, T.run + 1.2);
    }
    const rough = lerp(0.06, 0.12, over(t, T.bump, T.croc)) * (1 - 0.75 * over(t, T.croc, T.croc + 1.5) * (1 - over(t, T.by, T.by + 0.6))) * (1 - 0.6 * over(t, T.gone, T.out - 0.5)) + 0.1 * over(t, T.out, T.out + 0.5); swell(t, rough); shine(turning(t), 1 - 0.7 * hit(t, LAMP[0], LAMP[2]) * (1 - over(t, T.run, T.run + 0.6)), 0.105);
    const z = lerp(FAR + 6, -70, over(t, T.bump - 1, T.croc + 0.2)), hump = 6.5 * over(t, T.bump - 0.6, T.bump + 1.6) * (1 - over(t, T.croc - 0.9, T.croc + 0.6)); if (hump > 0.01) sea.swell(LANE, z, 22, hump);
    if (t > T.sink + 1.3 && t < T.sink + 6) sea.ring(0, LANE, FAR, t - T.sink - 1.3, 30);
    if (t > T.snap + 0.2) sea.wall(lerp(-150, -7, over(t, T.snap + 0.2, T.end + 1.4) ** 0.95), 13, 27 * over(t, T.snap + 0.3, T.snap + 4.6));
    crack(t); sail(t, z);
    if (t < T.sink + 2.2) two(t);
    else if (t >= T.croc && t < T.gone + 0.6) { const s = t - T.croc; beast.play(croc, s); bare(false); if (pool) pool.visible = false; stare(0.4 * (1 - over(s, BY - 0.4, BY + 0.4)), croc.yaw + (croc.face?.(s) ?? 0), 3); }
    else if (t >= T.out && t < T.snap + 2.2) { const s = t - T.out; beast.play(breach, s); bare(true); if (pool) pool.visible = false; stare(0.5 * (1 - over(s, 1.7, 2.4)), YAW, 4.5); for (const r of rest) r(t); }
  };
  let from = 0;
  const film: Pick<Film, "entrance"> = { entrance: [
    5.5, // the lighthouse, and a scatter of dots
    7.2, // one is quicker than the rest; it turns, and it is two
    5.1, // they blink, and they sink
    5.6, // a bump in the water, and the boats get out of its way
    6.8, // a croc's eyes, right in front of you; and it slides by
    1.8, // gone
    8.4, // over it goes, like a dolphin; and there is more of it, further out; and more
    4, // the end of it, up, and curled over like a scorpion's
    1.5, // down
    5.5, // and the sea gets up, and you run
  ].map((long): Take => { const at = from; from += long; return { cam: (_, s, tall) => { tallNow = tall; return shot(at + s, tall); }, act: (_, s) => all(at + s) }; }) };
  return { kit, film };
}

// The Blue Ox: dawn in the north woods. A ring in a puddle, a kettle that won't hang still, every bird gone at once; then
// a long look at some hills, and one of them breathes out. It walks over you, and it never knew you were there.
// It is the world's own titan (src/world/titan-models/blue-ox.ts), walking at its own size, in a place built to be
// looked at: the camp near, the lake in the middle, the hills far off. The sun comes up behind it.
import * as THREE from "three";
import { Reflector } from "three/examples/jsm/objects/Reflector.js";
import { clouds } from "../world/titan-models/extras.ts";
import { type Phase, titanModel } from "../world/titan-models/index.ts";
import { box, type Film, group, Kit, lerp, mix, mulberry32, over, type P, post, solid } from "./kit.ts";

/** The lake: its middle, half its length and breadth, and how high the water stands. */
const LAKE = { z: -152, a: 210, b: 74, y: -0.7 };
/** Where it sleeps, and which way it lies. */
const BED = { x: 6, z: -350, yaw: 0.3 };
const FIRE: P = [3.4, 0, -2.6], TENT: P = [-3.2, 0, -5.4], POOL: P = [0, 0, 1.1];
/** The light, low and from behind it. */
const SUN: P = [7, 8.5, -19];

const bump = (x: number, z: number, cx: number, cz: number, rx: number, rz: number, h: number) => h * Math.exp(-(((x - cx) / rx) ** 2) - ((z - cz) / rz) ** 2);
/** The country: flat where you camp, a bowl for the lake, then hills. */
const land = (x: number, z: number) => {
  const d = Math.hypot(x / LAKE.a, (z - LAKE.z) / LAKE.b), far = over(-z, 215, 330);
  return -5 * (1 - over(d, 0.72, 1.06)) + 12 * far + 0.9 * over(Math.hypot(x, z), 26, 90) * Math.sin(x * 0.045 + 1) * Math.cos(z * 0.05) * (1 - far)
    + bump(x, z, -215, -430, 95, 90, 58) + bump(x, z, 245, -450, 120, 90, 66) + bump(x, z, -30, -620, 260, 70, 48) + 26 * over(Math.abs(x), 170, 420);
};
const on = (x: number, z: number, y = 0): P => [x, land(x, z) + y, z];

/** A blob of an outline, for a puddle and the mud round it. */
function blob(r: number, seed: number) {
  const s = new THREE.Shape(), at = (i: number) => { const a = (i / 40) * Math.PI * 2, k = r * (1 + 0.16 * Math.sin(a * 2 + seed) + 0.09 * Math.sin(a * 5 + seed * 3)); return [Math.cos(a) * k * 1.35, Math.sin(a) * k] as const; };
  s.moveTo(...at(0)); for (let i = 1; i < 40; i++) s.lineTo(...at(i));
  return new THREE.ShapeGeometry(s, 40);
}
/** Still water with the world in it upside down. \`ring(i, x, z, age, size)\` sends a ring over it, metres of the world. */
function water(g: THREE.BufferGeometry, px: number, o: { deep: number; chop: number; scale: number; fog: THREE.Color; far: number }) {
  const rings = Array.from({ length: 4 }, () => new THREE.Vector4(0, 0, -1, 0)), uTime = { value: 0 };
  const w = new Reflector(g, { textureWidth: px, textureHeight: px, clipBias: 0.001, shader: {
    name: "film-water", uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null } },
    vertexShader: `uniform mat4 textureMatrix; varying vec4 vUv; varying vec3 vW;
      #include <common>
      #include <logdepthbuf_pars_vertex>
      void main() { vUv = textureMatrix * vec4(position, 1.0); vW = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: `uniform sampler2D tDiffuse; uniform float uTime, uChop, uScale, uFar; uniform vec3 uDeep, uFog; uniform vec4 uRing[4]; varying vec4 vUv; varying vec3 vW;
      #include <common>
      #include <logdepthbuf_pars_fragment>
      void main() {
        #include <logdepthbuf_fragment>
        vec2 p = vW.xz / uScale, n = vec2(0.0); float a = 0.0;
        for (int i = 0; i < 6; i++) { a += 2.4; float f = 1.0 + float(i) * 0.83; vec2 d = vec2(cos(a), sin(a)); n += d * cos(dot(p, d) * f * 2.0 + uTime * (0.7 + 0.25 * float(i))) / (1.0 + float(i) * 0.5); }
        n *= uChop;
        for (int i = 0; i < 4; i++) { vec4 r = uRing[i]; if (r.z < 0.0) continue; vec2 d = vW.xz - r.xy; float l = max(length(d), 1e-4), front = (l - r.z * r.w * 0.55) / (r.w * 0.1), live = exp(-r.z * 0.95) * exp(-0.5 * max(-front, 0.0) * 0.35) * smoothstep(1.2, -0.4, front);
          n += d / l * sin(front * 3.1) * live * 0.62; }
        vec3 eye = normalize(cameraPosition - vW); float away = length(cameraPosition - vW), fres = 0.12 + 0.88 * pow(1.0 - clamp(eye.y - dot(n, eye.xz) * 0.35, 0.0, 1.0), 2.6);
        vec4 uv = vUv; uv.xy += n * 0.075 * uv.w; vec3 sky = texture2DProj(tDiffuse, uv).rgb;
        vec3 col = mix(uDeep, sky, fres) + sky * 0.35 * clamp(dot(n, vec2(0.3, -0.9)), 0.0, 1.0);
        gl_FragColor = vec4(mix(col, uFog, 0.75 * smoothstep(0.25, 1.0, away / uFar)), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` } });
  if (w.material instanceof THREE.ShaderMaterial) Object.assign(w.material.uniforms, { uTime, uChop: { value: o.chop }, uScale: { value: o.scale }, uFar: { value: o.far }, uDeep: { value: new THREE.Color(o.deep) }, uFog: { value: o.fog }, uRing: { value: rings } });
  w.rotation.x = -Math.PI / 2;
  return Object.assign(w, { still(t: number) { uTime.value = t; for (const r of rings) r.z = -1; }, ring(i: number, x: number, z: number, age: number, size: number) { rings[i]!.set(x, z, age, size); } });
}

/** A lantern, lit: its light and its glow. */
function lantern(kit: Kit) {
  const iron = 0x2a2624, g = group(post(0.075, 0.03, iron), post(0.055, 0.17, 0xffc46a, [0, 0.03, 0], 0.05), post(0.075, 0.03, iron, [0, 0.2, 0]), solid(new THREE.ConeGeometry(0.06, 0.06, 12).translate(0, 0.26, 0), iron, { metalness: 0.6, roughness: 0.5 }), solid(new THREE.TorusGeometry(0.075, 0.006, 6, 20).translate(0, 0.33, 0), iron));
  for (let i = 0; i < 4; i++) { const a = (i / 4) * 6.283; g.add(post(0.005, 0.18, iron, [Math.cos(a) * 0.068, 0.03, Math.sin(a) * 0.068])); }
  const glass = g.children[1]; if (glass instanceof THREE.Mesh && glass.material instanceof THREE.MeshStandardMaterial) { glass.material.emissive.setHex(0xffa040); glass.material.emissiveIntensity = 2.6; }
  const light = new THREE.PointLight(0xffb060, 5, 14, 1.7), halo = kit.glow(0xffb060, 0.9, 0.55); light.position.y = halo.position.y = 0.12; g.add(light, halo);
  return Object.assign(kit.prop(g), { shine(power: number, size: number) { light.intensity = power; halo.scale.setScalar(size); } });
}

interface Walk { x: number; y: number; z: number; yaw: number; v: number; phase: (s: number) => Phase; settle: number; pace?: number; jaw?: (s: number) => number; feet?: (s: number) => { x: number; z: number; up: number }[] }
/** The titan, told where to be by the second of a shot. Its body has a memory (springs, a gait, its breath on the air), so a
 *  shot begins by letting it settle out of sight, and a jump into the middle of one runs up to there. */
function giant(kit: Kit) {
  const model = titanModel("blue-ox"), g = kit.prop(model.group, () => model.dispose());
  g.traverse((o) => { if (o instanceof THREE.Mesh && (o.name === "blue ox" || o.name === "pines")) o.castShadow = o.receiveShadow = true; });
  let on: Walk | null = null, at = 0;
  return { group: g, play(w: Walk, s: number) {
    const go = (dt: number, t: number) => model.update(dt, { speed: w.v, phase: w.phase(t), jaw: w.jaw?.(t) ?? 0, turn: 0, ...(w.feet && { feet: w.feet(t) }) });
    if (on !== w || s < at - 0.05) { for (let i = 0; i < 90; i++) go(0.1, -1); for (let t = 0; t < w.settle; t += 0.1) go(0.1, 0); on = w; at = 0; }
    const pace = w.pace ?? 1;
    while (at < s) { const dt = Math.min(1 / 24, s - at); at += dt; go(dt * pace, at); }
    g.on([w.x + Math.cos(w.yaw) * w.v * s, w.y, w.z + Math.sin(w.yaw) * w.v * s], -w.yaw);
  } };
}

export function set(env: THREE.Texture | null, low: boolean) {
  const HAZE = 0xd9a988, kit = new Kit({ top: 0x38557f, low: HAZE, fog: [40, 900], key: SUN, keyColor: 0xffc58a, keyPower: 3.6, fill: 1.15, fillColor: 0x9fb6dd, disc: { at: [108, 62, -320], size: 17, color: 0xfff0cc, glow: 0.85 } }, env, low);
  const haze = new THREE.Color(HAZE);
  kit.ground("needles", 0x6a5442, land, 1300, 4);
  kit.ridge(395, 62, 0xb79a98, "hills", 5); kit.ridge(388, 40, 0x9a8792, "trees", 11);

  // --- the woods: white pines, birches, tamaracks gone gold. Nothing stands between the camp and the hills.
  const open = (x: number, z: number) => z < 24 && Math.abs(x - 2) < 6.5 + Math.max(0, 24 - z) * 0.3, wet = (x: number, z: number) => land(x, z) < 0.1 && z < -40;
  const stand = (n: number, r: [number, number], h: [number, number], seed: number) => kit.scatter(low ? Math.round(n * 0.5) : n, r, h, seed, (x, z) => !open(x, z) && !wet(x, z) && Math.hypot(x, z - 26) > 6);
  const lean = 0xbfb6a6;
  kit.grow("white-pine", stand(150, [9, 130], [14, 27], 3), land, lean); kit.grow("tamarack", stand(70, [10, 120], [9, 16], 8), land, 0xffd070); kit.grow("paper-birch", stand(60, [9, 90], [9, 15], 15), land, 0xffe0a0);
  // the hills' own wood, and the far shore's
  const r = mulberry32(44), far: [number, number, number][] = [];
  for (let i = 0; i < (low ? 900 : 2200); i++) { const x = r() * 800 - 400, z = -236 - r() * 330, near = Math.hypot((x - BED.x) / 82, (z - BED.z) / 44); if (near > 1 && !wet(x, z)) far.push([x, z, 9 + r() * 12]); }
  kit.grow("tamarack", far.filter((_, i) => i % 4 === 0), land, 0xd8a860); kit.grow("pine", far.filter((_, i) => i % 4), land, 0x8f8f8a);
  kit.grow("sword-fern", kit.scatter(60, [4.5, 22], [0.4, 0.8], 21, (x, z) => !(Math.abs(x) < 4 && z > -3)), land, 0xc89a58); kit.grow("boulder", [...kit.scatter(26, [8, 60], [0.5, 1.6], 25, (x, z) => !open(x, z)), [4.4, -2.1, 0.32], [2.5, -1.8, 0.28], [2.6, -3.4, 0.33], [4.2, -3.5, 0.3]], land, 0x9c958c);
  kit.grow("cattail", kit.scatter(150, [70, 140], [1.4, 2.3], 31, (x, z) => { const h = land(x, z); return z < -40 && h > -1.1 && h < -0.3; }), land, 0xd0b080);
  // fallen leaves, a few of them on the water
  const leaf = new THREE.CircleGeometry(0.03, 5).rotateX(-Math.PI / 2).scale(1.5, 1, 1), many = low ? 500 : 1500, fall = new THREE.InstancedMesh(leaf, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8, side: THREE.DoubleSide }), many), o = new THREE.Object3D(), tint = new THREE.Color();
  for (let i = 0; i < many; i++) { const a = r() * 6.283, d = 0.35 + r() ** 1.6 * 9; o.position.set(POOL[0] + Math.cos(a) * d, 0.02 + r() * 0.02, POOL[2] + Math.sin(a) * d); o.rotation.set((r() - 0.5) * 0.7, r() * 6, (r() - 0.5) * 0.7); o.scale.setScalar(0.7 + r() * 1.1); if (d < 0.95) o.rotation.x = o.rotation.z = 0; o.updateMatrix(); fall.setMatrixAt(i, o.matrix); fall.setColorAt(i, tint.setHSL(0.07 + r() * 0.06, 0.7, 0.22 + r() * 0.26)); }
  fall.receiveShadow = true; kit.add(fall);

  // --- water
  const mud = kit.prop(new THREE.Mesh(blob(1.12, 1), kit.layer("mud", 0x3a2c22, 0.6))); mud.rotation.x = -Math.PI / 2; mud.receiveShadow = true;
  const pool = kit.prop(water(blob(0.86, 1), low ? 384 : 1024, { deep: 0x1a1612, chop: 0.02, scale: 0.5, fog: haze, far: 400 }));
  const lake = kit.prop(water(new THREE.PlaneGeometry(520, 210), low ? 512 : 1024, { deep: 0x14242c, chop: 0.16, scale: 9, fog: haze, far: 700 }));
  const puddle = (t: number) => { mud.on([POOL[0], 0.008, POOL[2]]); pool.on([POOL[0], 0.014, POOL[2]]); pool.still(t); }, shore = (t: number) => { lake.on([0, LAKE.y, LAKE.z]); lake.still(t); };

  // --- the camp: a tent with a lamp in it, a fire, a kettle on three poles
  const canvas = new THREE.MeshStandardMaterial({ color: 0xc8a878, roughness: 0.95, side: THREE.DoubleSide, emissive: 0xff9a40, emissiveIntensity: 0.32 }), sheet = new THREE.BufferGeometry();
  sheet.setAttribute("position", new THREE.Float32BufferAttribute([-1.1, 0, 1.5, 0, 1.75, 1.5, 0, 1.75, -1.5, -1.1, 0, -1.5, 1.1, 0, 1.5, 1.1, 0, -1.5], 3)); sheet.setIndex([0, 1, 2, 0, 2, 3, 1, 4, 5, 1, 5, 2, 3, 2, 5]); sheet.computeVertexNormals();
  const skin = new THREE.Mesh(sheet, canvas); skin.castShadow = skin.receiveShadow = true;
  const tent = kit.add(group(skin, post(0.03, 1.9, 0x4a3828, [0, 0, 1.52]), post(0.03, 1.9, 0x4a3828, [0, 0, -1.52])), TENT); tent.rotation.y = 0.75;
  const logs = kit.add(group(...[0, 1, 2, 3, 4].map((i) => { const l = solid(new THREE.CylinderGeometry(0.05, 0.06, 0.62, 8).rotateZ(1.25).translate(0.16, 0.12, 0), 0x2c1c14); l.rotation.y = i * 1.257; return l; })), FIRE); void logs;
  const fire = kit.lamp(0xff8a30, 7, 9, 0.8); fire.position.set(FIRE[0], 0.28, FIRE[2]);
  const flames = Array.from({ length: 7 }, () => { const f = kit.glow(0xff7a20, 0.3, 0.8); kit.add(f); return f; });
  for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.5, p = post(0.022, 1.95, 0x5a4634); p.position.set(0, -0.98, 0); p.position.y = 0; const pole = group(p); p.geometry.translate(0, -0.95, 0); pole.position.set(FIRE[0], 1.72, FIRE[2]); pole.rotation.set(Math.sin(a) * 0.42, 0, Math.cos(a) * 0.42); kit.add(pole); }
  // the kettle: black enamel, dented, its lid on a knob
  const enamel = { roughness: 0.32, metalness: 0.35 }, lid = group(solid(new THREE.CylinderGeometry(0.075, 0.095, 0.022, 28), 0x23303c, enamel), solid(new THREE.SphereGeometry(0.018, 14, 10).translate(0, 0.024, 0), 0x141414, enamel)); lid.position.y = 0.205;
  const spout = solid(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(0.11, 0.06, 0), new THREE.Vector3(0.18, 0.1, 0), new THREE.Vector3(0.205, 0.19, 0)]), 14, 0.02, 10), 0x23303c, enamel);
  const pot = group(solid(new THREE.LatheGeometry([[0, 0], [0.115, 0], [0.135, 0.03], [0.138, 0.09], [0.12, 0.16], [0.095, 0.2], [0.09, 0.205]].map(([x, y]) => new THREE.Vector2(x, y)), 40), 0x23303c, enamel), lid, spout, solid(new THREE.TorusGeometry(0.125, 0.007, 8, 30, Math.PI).translate(0, 0.17, 0), 0x8a8078, { metalness: 0.7, roughness: 0.4 }));
  pot.position.y = -0.72; const wire = post(0.005, 0.43, 0x6a625a, [0, -0.43, 0]), kettle = kit.add(group(pot, wire), [FIRE[0], 1.68, FIRE[2]]), steam = Array.from({ length: 9 }, () => { const s = kit.glow(0xf4e6d8, 0.2, 0); s.material.blending = THREE.NormalBlending; kit.add(s); return s; });
  /** The fire and the kettle at second \`t\`, the ground having jumped \`jolt\` ago (metres of nothing: it swings, the lid hops). */
  const camp = (t: number, since: number) => {
    const k = since < 0 ? 0 : Math.exp(-since * 0.9), hop = since < 0 ? 0 : Math.max(0, Math.sin(since * 11)) * Math.exp(-since * 2.4);
    kettle.rotation.set(0.05 * Math.sin(t * 1.3) + 0.17 * k * Math.sin(since * 4.1), 0.2, 0.03 * Math.sin(t * 1.7) + 0.13 * k * Math.sin(since * 4.1 + 0.6)); lid.position.y = 0.205 + 0.035 * hop; lid.rotation.z = 0.35 * hop;
    fire.power(0.85 + 0.2 * Math.sin(t * 11) * Math.sin(t * 7.3), 0.5);
    flames.forEach((f, i) => { const u = (t * 1.5 + i / 7) % 1; f.position.set(FIRE[0] + Math.sin(i * 2.4) * 0.09 * (1 - u), 0.14 + u * 0.46, FIRE[2] + Math.cos(i * 2.4) * 0.09 * (1 - u)); f.scale.set(0.24 * (1 - u * 0.7), 0.42 * (1 - u * 0.5), 1); f.material.opacity = 0.75 * Math.sin(u * Math.PI); });
    steam.forEach((s, i) => { const u = (t * 0.33 + i / 9) % 1; s.position.set(FIRE[0] + 0.2 + u * 0.35 + Math.sin(t + i) * 0.05, 1.18 + u * 0.95, FIRE[2] - u * 0.1); s.scale.setScalar(0.08 + u * 0.55); s.material.opacity = 0.22 * Math.sin(u * Math.PI); });
  };

  // --- what lives in the air
  const mist = kit.mist(0xf0cdb4, 0.34, [[-120, 5, -150], [60, 4, -170], [150, 6, -130], [-30, 6, -205], [-210, 9, -260], [190, 12, -270], [30, 13, -275], [-110, 16, -300], [100, 17, -305]], 130), low_ = kit.mist(0xe8c4ac, 0.16, [[-14, 1.2, -26], [12, 1, -34], [-4, 0.8, -46], [24, 1.6, -30]], 26);
  const wing = new THREE.BufferGeometry(); wing.setAttribute("position", new THREE.Float32BufferAttribute([0.16, 0, 0, -0.16, 0, 0, -0.1, 0.12, 0.42, 0.16, 0, 0, -0.1, 0.12, -0.42, -0.16, 0, 0, 0.26, -0.02, 0, -0.34, -0.02, 0.05, -0.34, -0.02, -0.05], 3));
  const N = low ? 120 : 320, birds = kit.prop(new THREE.InstancedMesh(wing, new THREE.MeshBasicMaterial({ color: 0x1a1518, side: THREE.DoubleSide }), N)); birds.frustumCulled = false;
  const nest = Array.from({ length: N }, () => ({ x: -44 + r() * 62, z: -34 - r() * 40, y: 9 + r() * 12, late: r() ** 2 * 1.1, v: 7 + r() * 6, a: 0.5 + r() * 0.8, w: 11 + r() * 5 }));
  /** All of them, \`t\` seconds after the first one went. */
  const flock = (t: number) => { if (t <= 0) return; birds.on(); nest.forEach((b, i) => { const u = Math.max(0, t - b.late), up = u * b.v * (0.75 - Math.min(u, 3) * 0.1); o.position.set(b.x + Math.cos(b.a) * u * b.v * 0.9 + Math.sin(u * 2 + i) * 0.7, b.y + up, b.z + Math.sin(b.a) * u * b.v * 0.8); o.rotation.set(0, -b.a, Math.min(0.5, u)); o.scale.set(1, u > 0 ? 3.4 * Math.sin(u * b.w + i) : 0, 1).multiplyScalar(u > 0 ? 1.15 : 0); o.updateMatrix(); birds.setMatrixAt(i, o.matrix); }); birds.instanceMatrix.needsUpdate = true; };
  const spray = clouds(220, 17), wetAir = kit.prop(spray.mesh), dirt = clouds(120, 23, 0x8a6a50), dust = kit.prop(dirt.mesh);
  let pouring = -1, digging = -1;

  const you = kit.you(), ox = giant(kit), lamp = lantern(kit);
  /** How far the ground has thrown the lens, \`since\` seconds after a hoof. */
  const jolt = (since: number, k: number): number => (since < 0 ? 0 : k * Math.exp(-since * 5) * Math.sin(since * 46));

  // --- its four walks
  const asleep: Walk = { ...BED, y: land(BED.x, BED.z) - 1, v: 0, settle: 14.9, phase: (s) => (s < 4.6 ? "omen" : "rise"), pace: 1.05, jaw: (s) => 0.8 * over(s, 4.6, 5.6) * (1 - over(s, 7, 8)) };
  // out of the lake: three feet stay where they are while the fourth comes at you
  const WADE = 3.4, LIFTS = [0.7, 4] as const, wades: Walk = { x: 6, y: -3.4, z: -166, yaw: Math.PI / 2, v: WADE, settle: 0.5, phase: () => "hunt",
    feet: (s) => [[34, -13], [30, 13], [-30, -13], [-38, 13]].map(([x, z], i) => { const t = Math.max(0, s), gone = WADE * t; if (i !== 1) return { x: x! + 5 - gone, z: z!, up: 0 }; const u = over(t, ...LIFTS), k = Math.min(1, Math.max(0, (t - LIFTS[0]) / (LIFTS[1] - LIFTS[0]))); return { x: x! - 6 - gone + 33 * u, z: z!, up: k <= 0 || k >= 1 ? 0 : k < 0.72 ? Math.sin((k / 0.72) * Math.PI / 2) ** 0.8 : 1 - ((k - 0.72) / 0.28) ** 2 }; }) };
  const strolls: Walk = { x: 0, y: 0, z: -128, yaw: Math.PI / 2, v: 7, settle: 7, phase: () => "hunt" };
  const DOWN = 4.2, over_: Walk = { x: -9, y: 0, z: -58, yaw: Math.PI / 2, v: 5, settle: 0.5, phase: () => "hunt",
    feet: (s) => [[30, -13], [36, 13], [-36, -13], [-28, 13]].map(([x, z], i) => { const t = Math.max(0, s), gone = 5 * t; if (i !== 0) return { x: x! - gone + 4, z: z!, up: 0 }; const u = over(t, 0.6, DOWN), k = Math.min(1, Math.max(0, (t - 0.6) / (DOWN - 0.6))); return { x: x! - 14 - gone + 32 * u, z: z! + 2 * u, up: k <= 0 || k >= 1 ? 0 : k < 0.78 ? Math.sin((k / 0.78) * Math.PI / 2) ** 0.7 : 1 - ((k - 0.78) / 0.22) ** 2 }; }) };

  const film: Pick<Film, "entrance"> = {
    entrance: [
      // a puddle, with you and the morning in it
      { cam: (u, s) => ({ from: [0.18, 0.4 + jolt(s - 1.2, 0.004) + jolt(s - 3, 0.012), lerp(3.15, 2.95, u)], at: [0.02, 0.08, 0.5], fov: 33, lens: { focus: 2.1, aperture: 5 } }), act: (u, s) => {
        kit.lit([0, 0, 0], 9); puddle(s); camp(s, s - 1.2); low_(s); pool.ring(0, POOL[0], POOL[2], s - 1.2, 1.5); pool.ring(1, POOL[0], POOL[2], s - 1.42, 1.4); pool.ring(2, POOL[0], POOL[2], s - 3, 1.9); pool.ring(3, POOL[0], POOL[2], s - 3.2, 1.8);
        you.at([0.08, 0, -0.12], Math.PI / 2, s > 1.6 ? "look" : "idle", s); lamp.on([0.62, 0, -0.05]); lamp.shine(2, 0.8);
      } },
      // the camp: the kettle won't hang still, and then the birds
      { cam: (u, s) => ({ from: [lerp(4.55, 4.45, u), 1.16 + jolt(s - 1.6, 0.02), lerp(-0.72, -0.8, u)], at: [lerp(0.4, 0, u), lerp(1.75, 3.1, over(s, 1.8, 3.6)), -9], fov: 42, lens: { focus: lerp(2.1, 9, over(s, 1.7, 2.5)), aperture: 7 } }), act: (u, s) => {
        kit.lit([0, 0, -4], 14); camp(4.2 + s, s < 1.6 ? 4.2 + s - 3 : s - 1.6); low_(4 + s); flock(s - 1.95); shore(s);
        you.at([0.6, 0, -4.6], lerp(0.1, -1.9, over(s, 1.8, 2.4)), "look", 0.4 + s * 0.7); lamp.on([1.05, 0, -4.4]); lamp.shine(3, 0.9);
      } },
      // some hills. Count them.
      { cam: (u, s) => ({ from: [lerp(-8, -4, u), lerp(8.6, 9.6, u) + jolt(s - 10.6, 0.1), 30], at: [lerp(2, 5, u), lerp(38, 46, over(s, 4, 9)), BED.z], fov: lerp(31, 28, u), lens: { focus: 380, aperture: 9 } }), act: (u, s) => {
        kit.lit([0, 20, -300], 170); shore(s); mist(s); low_(8 + s); camp(8.8 + s, 9); ox.play(asleep, s); flock(4.6 + s); lamp.on([1.2, 0, -4.2]); lamp.shine(3, 1.6); you.at([0.7, 0, -4.4], -Math.PI / 2, "idle", s);
      } },
      // from the water, looking up: a hoof as wide as a barn, and the lake coming off it
      { cam: (u, s) => ({ from: [16 - u * 1.5, 0.55 + jolt(s - 4, 0.5), -84], at: [lerp(-6, -5, u), lerp(13, 19, over(s, 0.4, 3)) - 5 * over(s, 3.2, 4), -122], fov: 52, lens: { focus: 44, aperture: 40 } }), act: (u, s, dt) => {
        kit.lit([0, 20, -130], 110); shore(20 + s); mist(20 + s); ox.play(wades, s);
        const f = wades.feet!(s)[1]!, x = wades.x - f.z, z = wades.z + WADE * s + f.x, y = wades.y + f.up * 6.5, a = spray.rnd;
        if (s < pouring || pouring < 0) for (let i = 0; i < 60; i++) spray.update(0.2, 0, 0); pouring = s;
        wetAir.on(); if (dt > 0) {
          if (f.up > 0.12 && s < 3.6) for (let i = 0; i < 4; i++) { const g = a() * 6.283, k = 3.5 + a() * 2.6; spray.throwUp([x + Math.cos(g) * k, y + 0.5 + a() * 6, z + Math.sin(g) * k], [Math.cos(g) * 0.8, -1 - a() * 2, Math.sin(g) * 0.8 - 1], { life: 1.5, from: 0.7, to: 2.6 + a() * 1.4, fall: 9, drag: 0.1, alpha: 0.75, wet: true }); }
          if (s > 4 && s < 4.35) for (let i = 0; i < 9; i++) { const g = a() * 6.283, v = 9 + a() * 12; spray.throwUp([x + Math.cos(g) * 6, -0.4, z + Math.sin(g) * 6], [Math.cos(g) * v, 9 + a() * 13, Math.sin(g) * v], { life: 2.2, from: 1.6, to: 6 + a() * 4, fall: 14, drag: 0.25, alpha: 0.9, wet: true }); }
          spray.update(dt, 0, 0);
        }
        lake.ring(0, x, z, s - LIFTS[0], 26); lake.ring(1, x, z, s - 1.6, 22); lake.ring(2, x, z, s - 4, 44); lake.ring(3, wades.x + 13, -128, s, 20);
      } },
      // over its back: a wood, a cabin with somebody in, and one lantern, a long way down
      { cam: (u, s) => { const z = strolls.z + 7 * s, k = over(u, 0, 1); return { from: [lerp(-17, -12, k), lerp(94, 101, k), z + lerp(-62, 2, k)], at: [lerp(2, 1, k), lerp(66, 0, over(u, 0.1, 0.95)), lerp(z + 10, -4, over(u, 0.1, 0.95))], fov: lerp(46, 40, u), lens: { focus: lerp(48, 125, over(u, 0.3, 0.8)), aperture: 60 } }; }, act: (u, s) => {
        kit.lit([0, 30, -50], 120); shore(25 + s); mist(25 + s); low_(25 + s); camp(25.6 + s, 9); ox.play(strolls, s); you.at([0, 0, 1.6], -Math.PI / 2, "idle", s); lamp.on([0.6, 0, 1.4]); lamp.shine(14, 5.5);
      } },
      // your own eyes
      { cam: (u, s) => ({ from: [0, 1.72 + jolt(s - DOWN, 0.16) - 0.35 * over(s, DOWN, DOWN + 0.25), 3], at: [lerp(1.5, 2, u), lerp(9, 17, over(s, 0, 2.6)) - 11 * over(s, 3, DOWN + 0.1), lerp(-22, -14, u)], fov: 62, roll: jolt(s - DOWN, 0.05), lens: { focus: 24, aperture: 26 } }), act: (u, s, dt) => {
        kit.lit([0, 10, -24], 95); low_(31 + s); mist(31 + s); shore(31 + s); camp(31.8 + s, s - DOWN); ox.play(over_, s);
        const sway = 0.06 * Math.sin(s * 2.1) + 0.5 * jolt(s - DOWN, 1), f = over_.feet!(s)[0]!, x = over_.x - f.z, z = over_.z + 5 * s + f.x, a = dirt.rnd;
        lamp.on([0.52 + sway * 0.4, 1.16 + jolt(s - DOWN, 0.1) - 0.3 * over(s, DOWN, DOWN + 0.25), 2.05], 0.4); lamp.rotation.z = sway; lamp.shine(1.6, 0.7);
        if (s < digging || digging < 0) for (let i = 0; i < 60; i++) dirt.update(0.2, 0, 0); digging = s;
        dust.on(); if (dt > 0) { if (s > DOWN && s < DOWN + 0.3) for (let i = 0; i < 8; i++) { const g = a() * 6.283, v = 8 + a() * 9; dirt.throwUp([x + Math.cos(g) * 5.5, 0.6, z + Math.sin(g) * 5.5], [Math.cos(g) * v, 3 + a() * 6, Math.sin(g) * v], { life: 2.4, from: 1, to: 6 + a() * 4, fall: 5, drag: 0.8, alpha: 0.8 }); } dirt.update(dt, 0, 0); }
      } },
    ],
  };
  void box; void mix;
  return { kit, film };
}

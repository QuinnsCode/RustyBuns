// The Megalodon: last light off New Jersey. The sea slides out from under a rowing boat. A bell buoy stops ringing. From
// high up, one lantern on the water, and something that takes all evening to go under it. Then it comes up. It was never
// looking at you. The sea comes back, and leaves you a tooth.
// It is the world's own titan (src/world/titan-models/megalodon.ts), at its own size.
import * as THREE from "three";
import { clouds, gulls } from "../world/titan-models/extras.ts";
import { giant, type Walk } from "./giant.ts";
import { lantern, water } from "./props.ts";
import { type Film, group, Kit, lerp, mulberry32, over, type P, post, solid } from "./kit.ts";

/** The moon, low over the sea, and the light it throws: from behind whatever stands in front of it. */
const MOON: P = [34, 66, -372], LIGHT: P = [3, 9, -17];
/** The rowing boat on the sand, and the bell buoy. */
const DORY: P = [-1.6, 0, -5.4], BUOY: P = [-24, 0, -74];
/** The skiff that is out late: where, seen from above. */
const SKIFF: P = [18, 0, -168];
/** The beach goes down into the sea, one in eleven, with the ripples the tide left. */
const beach = (x: number, z: number) => { const d = -z - 2; return d < 0 ? Math.min(2.6, -d * 0.09) : -d * 0.088 + 0.02 * Math.sin(z * 2.6 + Math.sin(x * 0.45) * 1.4) * over(d, 0, 3); };

/** A clinker boat, `l` metres long: planks lapped one over the next, thwarts, a rail. Its bow is +x. */
function dory(l: number, color: number) {
  const N = 22, PLANKS = 5, wide = l * 0.19, deep = l * 0.13, half = (u: number) => wide * Math.sin(Math.PI * (0.3 + 0.7 * u)) ** 0.62, keel = (u: number) => deep * (0.55 * over(u, 0.72, 1) ** 2 + 0.12 * over(1 - u, 0.8, 1)), rail = (u: number) => deep * (1 + 0.42 * (2 * u - 1) ** 2);
  const at = (u: number, k: number, side: number, lap: number): P => { const w = half(u), a = k * Math.PI * 0.44; return [(u - 0.5) * l + 0.06 * l * k * over(u, 0.75, 1), lerp(keel(u), rail(u), 1 - Math.cos(a) ** 1.25), side * (w * Math.sin(a) ** 0.8 + lap)]; };
  const pos: number[] = [], idx: number[] = [];
  for (const side of [-1, 1]) for (let p = 0; p < PLANKS; p++) {
    const from = pos.length / 3;
    for (let i = 0; i <= N; i++) for (const e of [0, 1]) pos.push(...at(i / N, (p + e * 1.04) / PLANKS, side, e ? 0 : 0.012 * l * 0.35));
    for (let i = 0; i < N; i++) { const q = from + i * 2; idx.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  const hull = solid(g, color, { side: THREE.DoubleSide, roughness: 0.6 }), wood = 0x7a5a3c, all = group(hull);
  for (const side of [-1, 1]) all.add(solid(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 12 }, (_, i) => new THREE.Vector3(...at(i / 11, 1, side, 0.01)))), 30, 0.011 * l, 6), wood));
  for (const u of [0.24, 0.5, 0.74]) { const t = solid(new THREE.BoxGeometry(0.055 * l, 0.012 * l, half(u) * 1.9), wood); t.position.set((u - 0.5) * l, rail(u) * 0.74, 0); all.add(t); }
  const stern = new THREE.Shape(); for (let i = 0; i <= 16; i++) { const [, y, z] = at(0, Math.abs(i / 8 - 1), i < 8 ? -1 : 1, 0); if (i) stern.lineTo(z, y); else stern.moveTo(z, y); }
  const back = solid(new THREE.ShapeGeometry(stern).rotateY(Math.PI / 2), color, { side: THREE.DoubleSide, roughness: 0.6 }); back.position.x = -l / 2 + 0.004; all.add(back);
  for (const side of [-1, 1]) { const o = post(0.008 * l, l * 0.55, wood); o.rotation.set(side * 0.06, 0, Math.PI / 2 - 0.05); o.position.set(l * 0.26, rail(0.5) * 0.86, side * wide * 0.36); all.add(o); }
  return all;
}

/** A bell buoy: a fat can, a cage of four legs, the bell in it and a red lamp on top. */
function buoy() {
  const rust = 0x6a2a1c, all = group(solid(new THREE.LatheGeometry([[0, -1.6], [0.5, -1.5], [1.3, -0.7], [1.36, 0], [1.36, 0.52], [1.22, 0.66], [0, 0.72]].map(([x, y]) => new THREE.Vector2(x, y)), 40), rust, { roughness: 0.55, metalness: 0.25 }));
  all.add(solid(new THREE.TorusGeometry(1.37, 0.055, 8, 40).rotateX(Math.PI / 2).translate(0, 0.42, 0), 0x2a2420));
  for (let i = 0; i < 4; i++) { const a = i * 1.571 + 0.78, leg = post(0.045, 2.7, rust, [0, 0, 0], 0.035); leg.geometry.translate(0, 1.35, 0); leg.position.set(Math.cos(a) * 1, 0.66, Math.sin(a) * 1); leg.rotation.set(-Math.sin(a) * 0.24, 0, Math.cos(a) * 0.24); all.add(leg); }
  for (const [y, r] of [[1.5, 0.82], [3.2, 0.4]] as const) all.add(solid(new THREE.TorusGeometry(r, 0.03, 8, 36).rotateX(Math.PI / 2).translate(0, y, 0), rust));
  const bell = group(solid(new THREE.LatheGeometry([[0, 0.5], [0.13, 0.48], [0.2, 0.36], [0.24, 0.16], [0.34, 0.03], [0.36, 0], [0.31, 0.02]].map(([x, y]) => new THREE.Vector2(x, y)), 36), 0x8a6a34, { metalness: 0.75, roughness: 0.34 }), post(0.02, 0.4, 0x2a2420, [0, -0.04, 0]));
  bell.position.y = 2.5; for (const c of bell.children) c.position.y -= 0.52; all.add(bell);
  return { all, bell };
}

/** The sea from straight above: dark, and you can see a little way into it. */
function deep() {
  const uTime = { value: 0 }, material = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uTime, uMid: { value: new THREE.Vector2(SKIFF[0], SKIFF[2]) } },
    vertexShader: `varying vec3 vW;
      #include <common>
      #include <logdepthbuf_pars_vertex>
      void main() { vW = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: `uniform float uTime; uniform vec2 uMid; varying vec3 vW;
      #include <common>
      #include <logdepthbuf_pars_fragment>
      void main() {
        #include <logdepthbuf_fragment>
        vec2 p = vW.xz, n = vec2(0.0); float a = 0.0;
        for (int i = 0; i < 9; i++) { a += 2.4; float f = 0.16 * pow(1.52, float(i)), w = pow(0.74, float(i)); vec2 d = vec2(cos(a), sin(a)); n += d * w * cos(dot(p, d) * f + uTime * sqrt(f) * 2.2 + sin(dot(p, d.yx) * f * 0.37 + float(i)) * 1.3); }
        vec2 m = vec2(0.0); for (int i = 0; i < 6; i++) { a += 2.4; float f = 2.1 + 1.13 * float(i); vec2 d = vec2(cos(a), sin(a)); m += d * cos(dot(p + n * 0.8, d) * f + uTime * (1.6 + 0.4 * float(i))) * 0.42; }
        float glint = pow(clamp(dot(normalize(vec3(m.x * 0.4 + n.x * 0.1, 1.0, m.y * 0.4 + n.y * 0.1)), normalize(vec3(0.42, 1.0, -0.6))), 0.0, 1.0), 260.0), lamp = exp(-length(p - uMid) * 0.2);
        vec3 c = mix(vec3(0.008, 0.03, 0.045), vec3(0.022, 0.07, 0.092), 0.5 + 0.22 * n.x) + vec3(0.62, 0.66, 0.62) * glint * 0.55 + vec3(1.0, 0.55, 0.2) * lamp * (0.32 + 0.3 * n.y) * 0.7;
        gl_FragColor = vec4(c, 0.68 + 0.3 * glint);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
  return Object.assign(new THREE.Mesh(new THREE.PlaneGeometry(420, 420).rotateX(-Math.PI / 2), material), { time: (t: number) => { uTime.value = t; } });
}

export function set(env: THREE.Texture | null, low: boolean) {
  const HAZE = 0x7d7486, kit = new Kit({ top: 0x141d3a, low: HAZE, fog: [60, 700], key: LIGHT, keyColor: 0xffdcb4, keyPower: 3, fill: 0.95, fillColor: 0x8fa2cc, stars: true, disc: { at: MOON, size: 58, color: 0xffe3b8, glow: 0.5 } }, env, low);
  const haze = new THREE.Color(HAZE);
  /** The air, shot by shot: clear to `near`, gone by `far`, and what colour it goes. */
  const air = (near: number, far: number, color = HAZE) => { const f = kit.scene.fog; if (f instanceof THREE.Fog) { f.near = near; f.far = far; f.color.setHex(color); } };

  // --- the shore
  const sand = kit.ground("sand", 0x7c6c58, beach, 180, 5); sand.material.roughness = 0.62;
  const shore = kit.prop(sand);
  const sea = kit.prop(water(new THREE.PlaneGeometry(900, 760), low ? 512 : 1024, { deep: 0x0c1f2a, chop: 0.2, scale: 7, fog: haze, far: 420 }));
  /** The sea at second `t`, its level at `y`. */
  const swell = (t: number, y: number, chop = 0.2) => { sea.on([0, y, -378]); sea.still(t, chop); };
  kit.grow("cattail", kit.scatter(low ? 40 : 90, [16, 40], [0.5, 1], 5, (_, z) => z > 13), beach, 0xb8a878);
  const you = kit.you(), lamp = lantern(kit), boat = kit.prop(dory(4.2, 0x6f8a86)), skiff = kit.prop(dory(5.4, 0xb8a890)), out = lantern(kit);
  // its rope goes to a stake up the sand
  const stake = kit.prop(post(0.05, 1.8, 0x4a3828)), rope = kit.prop(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[1.98, 0.68, 0.74], [2.6, 0.32, 0.85], [3.1, 0.16, 1.0], [3.6, 0.3, 1.15], [3.95, 0.62, 1.25]].map(([x, y, z]) => new THREE.Vector3(x, y, z))), 40, 0.016, 6), new THREE.MeshStandardMaterial({ color: 0xa8946c, roughness: 1 })));
  const float = buoy(), bell = kit.prop(float.all), red = kit.lamp(0xff3a20, 5, 12, 0.9), flock = gulls(low ? 12 : 26, [BUOY[0], 7, BUOY[2]], [16, 6, 16], 9, 0xd8dce4), birds = kit.prop(flock.mesh);
  let flown = -1; // the gulls' own clock runs on: it is wound to each frame
  const glass = kit.prop(deep()), floor = kit.prop(new THREE.Mesh(new THREE.PlaneGeometry(700, 700).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x123f49, fog: false })));
  // the surface from under it, and the light that comes down through
  const roof = kit.prop(new THREE.Mesh(new THREE.CircleGeometry(150, 48).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ map: shine(), color: 0x9fd8d4, fog: false, side: THREE.DoubleSide }))), shafts = Array.from({ length: 9 }, (_, i) => { const b = kit.prop(kit.glow(0x8fd0cc, 1, 0.1)); b.scale.set(3 + (i % 3) * 2, 74, 1); return b; });
  const r = mulberry32(7), specks = kit.prop(new THREE.Points(new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(Array.from({ length: 900 }, (_, i) => (i % 3 === 1 ? -40 * r() : (r() - 0.5) * 60)), 3)), new THREE.PointsMaterial({ color: 0xbfe4e0, size: 0.09, transparent: true, opacity: 0.5, depthWrite: false }))); specks.frustumCulled = false;
  // what comes ashore: a tooth, longer than your boot
  const tooth = kit.prop(fang()), lap = clouds(140, 31), froth = kit.prop(lap.mesh);
  let lapped = -1;

  const shark = giant(kit, "megalodon"), [, foam, spray, about] = shark.group.children;
  // --- its three swims
  const passes: Walk = { x: SKIFF[0] - 62, y: 0, z: SKIFF[2] + 5, yaw: -0.1, v: 13.5, settle: 1, phase: () => "omen" };
  const climbs: Walk = { x: -36, y: -9, z: -6, yaw: 0, v: 10, settle: 1, phase: () => "omen", jaw: (s) => over(s, 1.6, 3.4) };
  const leaps: Walk = { x: -34, y: 0, z: -118, yaw: 0.12, v: 11, settle: 1, phase: (s) => (s < 0.3 ? "omen" : "rise"), jaw: (s) => over(s, 0.8, 2) * (1 - over(s, 4.4, 5.6)) };

  /** How high the sea stands while it goes out, `s` seconds after it starts. */
  const ebb = (s: number) => -2.1 * over(s, 0, 4.4) ** 1.2;
  const film: Pick<Film, "entrance"> = {
    entrance: [
      // the sea goes out from under a boat
      { cam: (u) => ({ from: [lerp(2.6, 2.2, u), lerp(0.62, 0.78, u), lerp(-0.7, -0.4, u)], at: [lerp(-0.8, -1.3, u), 0.42, -8], fov: 40, lens: { focus: lerp(5, 5.4, u), aperture: 6 } }), act: (u, s) => {
        const y = 0.02 + ebb(s - 1.3), bed = beach(DORY[0], DORY[2]), afloat = Math.max(y - 0.14, bed), down = over(s, 2.4, 3.5);
        kit.lit([0, 0, -5], 12); air(50, 520); shore.on(); swell(s, y, 0.16 * (1 - 0.5 * down)); stake.on([DORY[0] + 4, beach(2.4, -4.2) - 0.75, DORY[2] + 1.27]); rope.on([DORY[0], lerp(afloat + 0.1, bed + 0.12, down), DORY[2]]); rope.scale.y = 1 - 0.42 * down;
        boat.on([DORY[0], afloat, DORY[2]], -0.35); boat.rotation.x = 0.03 * Math.sin(s * 1.7) * (1 - down) + 0.4 * down + 0.05 * Math.sin((s - 3.5) * 9) * Math.exp(-Math.max(0, s - 3.5) * 4) * over(s, 3.45, 3.5); boat.rotation.z = 0.03 * Math.sin(s * 1.3) * (1 - down);
        lamp.on([DORY[0] + 0.55, afloat + 0.42, DORY[2] - 0.2]); lamp.shine(3.4, 1.1);
      } },
      // the bell, and then no bell
      { cam: (u, s) => ({ from: [BUOY[0] + lerp(5.6, 5, u), lerp(1.5, 1.9, u), BUOY[2] + 7.6], at: [BUOY[0] + lerp(0.6, 0.2, u), 1.9 + 1.1 * over(s, 1.7, 3), BUOY[2]], fov: 42, lens: { focus: 9.4, aperture: 7 } }), act: (u, s) => {
        const heave = 0.9 * over(s, 1.9, 3.6), rock = (1 - over(s, 1.5, 2)) * 0.13;
        kit.lit(BUOY, 16); air(50, 620); swell(5 + s, 0, 0.2 * (1 - 0.7 * over(s, 1.2, 2.2))); sea.ring(0, BUOY[0], BUOY[2], s - 1.9, 7);
        bell.on([BUOY[0], heave, BUOY[2]]); bell.rotation.set(rock * Math.sin(s * 2.6) + 0.2 * over(s, 2.1, 3.8), 0, rock * 0.8 * Math.sin(s * 2.1 + 1) - 0.12 * over(s, 2.1, 3.8)); float.bell.rotation.x = rock * 3 * Math.sin(s * 5.2);
        red.position.set(BUOY[0] - bell.rotation.z * 3.6, heave + 4, BUOY[2] + bell.rotation.x * 3.6); red.power(Math.sin(s * 3.2) > 0.2 && s < 2.6 ? 1 : 0.04);
        if (s < flown || flown < 0) flown = 0; flock.update(Math.max(0, s - flown)); flown = s; birds.on(); flock.centre.set(BUOY[0] + 14 * over(s, 1.4, 4) ** 2, 5 + 16 * over(s, 1.3, 4) ** 1.4, BUOY[2] - 16 * over(s, 1.4, 4));
      } },
      // one lantern, from high up. Something goes under it, and goes on going under it.
      { cam: (u) => ({ from: [SKIFF[0] + 3, lerp(40, 55, u), SKIFF[2] + 9], at: [SKIFF[0] + lerp(-1, 2, u), 0, SKIFF[2] + 1], fov: 44, roll: lerp(-0.06, 0.05, u) }), act: (u, s) => {
        kit.lit([SKIFF[0], 0, SKIFF[2]], 60); air(400, 900); floor.on([SKIFF[0], -40, SKIFF[2]]); glass.on([SKIFF[0], 0, SKIFF[2]]); glass.time(9 + s);
        shark.play(passes, s); for (const o of [foam, spray, about]) if (o) o.visible = false;
        skiff.on([SKIFF[0] + 0.3 * s, -0.12, SKIFF[2]], 0.5 + 0.1 * Math.sin(s * 0.7)); skiff.rotation.x = 0.05 * Math.sin(s * 1.3); out.on([SKIFF[0] + 0.3 * s, 0.75, SKIFF[2]]); out.shine(14, 7);
      } },
      // from under it, looking up
      { cam: (u, s) => ({ from: [lerp(5, 6.5, u), lerp(-37, -35, u), 7], at: [lerp(1, 4, u), 0, lerp(-6, -5, u)], fov: 62, roll: 0.12 * Math.sin(s * 0.8) }), act: (u, s) => {
        kit.lit([0, -10, 0], 60, [2, 18, -4]); air(8, 76, 0x0a323a); roof.on([0, 0, 0]); specks.on([0.2 * s, 0.1 * s, 0]);
        shafts.forEach((b, i) => { b.on([(i - 4) * 9 + Math.sin(i * 7) * 4, -34, -14 - (i % 4) * 6]); b.material.rotation = 0.1 + 0.06 * Math.sin(i + s * 0.5); b.material.opacity = 0.07 + 0.05 * Math.sin(i * 2.4 + s); });
        skiff.on([0, -0.2, -5], 0.7); out.on([0, -0.9, -5]); out.shine(20, 3.4); shark.play(climbs, s); for (const o of [foam, spray, about]) if (o) o.visible = false;
      } },
      // up
      { cam: (u, s) => ({ from: [lerp(5, 3, u), 1.75 + 0.05 * Math.sin(s * 40) * over(s, 6, 6.2) * Math.exp(-Math.max(0, s - 6.1) * 1.8), 4.4], at: [lerp(-7, 26, over(s, 0.6, 7)), lerp(7, 15, over(s, 0.8, 3.4)) - 9 * over(s, 4.6, 7), -110], fov: 45, lens: { focus: 118, aperture: 18 } }), act: (u, s) => {
        kit.lit([0, 12, -112], 80); air(90, 760); shore.on(); swell(20 + s, -2, 0.26 + 0.2 * over(s, 1.4, 2.2)); shark.play(leaps, s); shark.group.position.y = -2;
        you.at([1.2, beach(0, -1.2), -1.2], -Math.PI / 2, "look", 0.6 + s * 0.4); lamp.on([1.75, beach(0, -1.2) + 0.02, -1]); lamp.shine(2.4, 1); skiff.on([-20 - 1.5 * s, -2.1 + 0.5 * Math.sin(s * 1.6), -84], 2.9); skiff.rotation.z = 0.16 * Math.sin(s * 1.6 + 1) * over(s, 1.4, 2.4); out.on([-20 - 1.5 * s, -1.2 + 0.5 * Math.sin(s * 1.6), -84]); out.shine(12, 3.4);
      } },
      // it comes back round your boots, and leaves you something
      { cam: (u) => ({ from: [lerp(1.1, 0.72, u), lerp(0.8, 0.72, u), lerp(0.75, 0.1, u)], at: [lerp(-0.1, 0.12, u), lerp(0.16, 0.02, u), -1.35], fov: 38, lens: { focus: lerp(2.5, 1.5, over(u, 0.3, 0.8)), aperture: 5 } }), act: (u, s, dt) => {
        const wash = over(s, 0.2, 1.7) * (1 - 0.88 * over(s, 2.1, 4)), y = -0.55 + 0.72 * wash, a = lap.rnd;
        kit.lit([0, 0, -1], 7); air(50, 520); shore.on(); swell(30 + s, y, 0.12); you.at([-0.75, beach(-0.75, -1.9), -1.9], 0.9, "idle", s); lamp.on([-1.15, 0.03, -1.25]); lamp.shine(3.2, 0.9);
        if (s > 1.5) { const k = over(s, 1.5, 2.9); tooth.on([lerp(0.5, 0.24, k), beach(0, -1.2) + 0.045, lerp(-1.7, -1.06, k)]); tooth.rotation.set(0, lerp(3.4, 1.15, k), 0.04); }
        if (s < lapped || lapped < 0) for (let i = 0; i < 60; i++) lap.update(0.2, 0, 0); lapped = s; froth.on();
        if (dt > 0) { if (s < 2) for (let i = 0; i < 2; i++) lap.throwUp([(a() - 0.5) * 7, y + 0.04, -2 - 3 * (1 - wash) - a()], [(a() - 0.5) * 0.5, 0.35 + a() * 0.7, 0.9], { life: 0.7, from: 0.05, to: 0.24, fall: 3, drag: 1, alpha: 0.5, wet: true }); lap.update(dt, 0, 0); }
      } },
    ],
  };
  return { kit, film };
}

/** The surface seen from under it: a bright round window straight up, broken by the ripples, dark past it. */
function shine() {
  const c = document.createElement("canvas"); c.width = c.height = 1024; const x = c.getContext("2d")!, r = mulberry32(12), g = x.createRadialGradient(512, 512, 8, 512, 512, 512);
  g.addColorStop(0, "#a8d4cc"); g.addColorStop(0.06, "#5c9c9a"); g.addColorStop(0.13, "#1f5a62"); g.addColorStop(0.26, "#0e3b43"); g.addColorStop(1, "#0b2f37"); x.fillStyle = g; x.fillRect(0, 0, 1024, 1024);
  x.globalCompositeOperation = "overlay"; for (let i = 0; i < 5200; i++) { const a = r() * 6.283, d = r() ** 0.7 * 210, px = 512 + Math.cos(a) * d * 2, py = 512 + Math.sin(a) * d * 2, l = 3 + r() * 9; x.strokeStyle = r() < 0.55 ? "rgba(255,255,255,0.2)" : "rgba(0,20,30,0.26)"; x.lineWidth = 0.8 + r() * 1.8; x.beginPath(); x.moveTo(px - l, py + (r() - 0.5) * 3); x.quadraticCurveTo(px, py + (r() - 0.5) * 9, px + l, py + (r() - 0.5) * 3); x.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

/** One of its teeth, lying on its side: a triangle with a saw's edge, thick in the middle, on a rough dark root. */
function fang() {
  const L = 0.36, blade = new THREE.Shape(); blade.moveTo(-0.13, 0);
  for (let i = 0; i <= 24; i++) { const k = i / 24, w = 0.13 * (1 - k ** 1.25); blade.lineTo(-w - (i % 2 ? 0.0035 : 0), k * L); }
  for (let i = 24; i >= 0; i--) { const k = i / 24, w = 0.13 * (1 - k ** 1.25); blade.lineTo(w + (i % 2 ? 0.0035 : 0), k * L); }
  const root = new THREE.Shape(); root.moveTo(-0.155, 0.02); root.quadraticCurveTo(-0.17, -0.1, -0.09, -0.13); root.quadraticCurveTo(0, -0.055, 0.09, -0.13); root.quadraticCurveTo(0.17, -0.1, 0.155, 0.02); root.quadraticCurveTo(0, 0.07, -0.155, 0.02);
  const thick = (s: THREE.Shape, depth: number, color: number, rough: number) => solid(new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.022, bevelSegments: 4 }).translate(0, 0, -depth / 2), color, { roughness: rough });
  const all = group(thick(blade, 0.02, 0xd8cdb2, 0.25), thick(root, 0.026, 0x5c4a3a, 0.85)); for (const m of all.children) m.rotation.x = -Math.PI / 2;
  return group(all);
}

// The way in to the Jersey Devil's lair (#8228): the drowned cedar works at Leeds Point. Dusk on black water, and the top
// of an arch standing out of it. You turn a wheel, the swamp drains off a mill the size of a church, its lamps come up
// one pair at a time, and the doors open. Something that never used a door goes down the chimney ahead of you.
// The dungeon behind the doors is the same place (src/world/locks.ts, region 1): water, wheels, and a way up the chimney.
import * as THREE from "three";
import { box, clamp01, group, Kit, lerp, mix, mulberry32, over, type Film, type P, post, solid } from "./kit.ts";
import { lantern, water } from "./props.ts";

/** The water, brim-full and let out; the sill of the doors; the bottom of the basin. */
const FULL = 0, OUT = -9.7, SILL = -9, BED = -10.6;
/** The mill's front wall (it looks at +z), half its width, its eaves and its ridge. */
const FRONT = -34, HALF = 11, EAVE = 1.2, RIDGE = 8.2;
/** The doors: half their width, and where the arch over them springs from. */
const DOOR = 3.3, SPRING = -3.1;
const STACK: P = [6.6, BED, -42], STACK_TOP = 21, RIM = 1.75;
/** The stair from the dyke down to the doors: its first step and its last. */
const STAIR = { z0: 2.4, y0: 0.5, z1: -26, w: 3 };
const YOU: P = [-0.35, 0.5, 4.6], WHEEL: P = [1.15, 0.5, 4.1];
/** How high a step of the stair is at z. */
const stair = (z: number) => lerp(STAIR.y0, SILL, clamp01((STAIR.z0 - z) / (STAIR.z0 - STAIR.z1)));

const land = (x: number, z: number) => {
  if (Math.abs(x) < 6.5 && z < FRONT - 3) return BED; // the hall behind the doors runs on under the bank
  const d = Math.max(Math.abs(x) / 33, Math.abs(z + 25) / 27.5) * 0.6 + Math.hypot(x / 33, (z + 25) / 27.5) * 0.4, bank = over(d, 0.86, 1.04);
  return lerp(BED, 0.45 + 0.3 * Math.sin(x * 0.17 + 1) * Math.cos(z * 0.13), bank) + 0.25 * Math.sin(x * 0.6) * Math.sin(z * 0.5) * (1 - bank) + 5 * over(Math.hypot(x, z + 25), 60, 130) - 0.75 * over(z, 0, 2) * (1 - over(z, 9, 12)) * (1 - over(Math.abs(x), 5, 8));
};

export function set(env: THREE.Texture | null, low: boolean) {
  const DUSK = 0x3d4656, kit = new Kit({ top: 0x101c36, low: 0xb0705a, fog: [24, 210], key: [-15, 17, 13], keyColor: 0xa9c0ff, keyPower: 3.7, fill: 1.9, fillColor: 0x7f93bd, stars: true }, env, low);
  if (kit.scene.fog) kit.scene.fog.color.setHex(DUSK);
  const haze = new THREE.Color(0x4a4a58), r = mulberry32(13), o = new THREE.Object3D();
  kit.ground("mud", 0x3a3029, land, 260, 5);
  kit.ridge(170, 26, 0x3a3444, "trees", 4); kit.ridge(125, 21, 0x20222e, "trees", 9);
  const wet = (x: number, z: number) => land(x, z) < 0.05, clear = (x: number, z: number) => Math.abs(x) < 9 && z > -4;
  kit.grow("white-cedar", kit.scatter(low ? 70 : 150, [16, 95], [13, 24], 5, (x, z) => !wet(x, z) && !clear(x, z)), land, 0x77808c);
  kit.grow("pitch-pine", kit.scatter(low ? 20 : 44, [16, 80], [8, 14], 12, (x, z) => !wet(x, z) && !clear(x, z)), land, 0x7c8490);
  kit.grow("snag", [[-24, -20, 15], [-19, -8, 13], [22, -13, 14], [27, -28, 17], [15, -5.5, 12.5], [-27, -38, 16], [20, -44, 18]], land, 0x8a8078);
  kit.grow("cattail", [...kit.scatter(150, [5, 34], [1.1, 2], 31, (x, z) => { const h = land(x, z); return h > -0.9 && h < 0.5 && Math.abs(x) > 3.4; }), [-4.4, 3.2, 1.8], [-4.9, 2.7, 2], [-5.2, 3.5, 1.6]], land, 0xa89a80);
  kit.grow("blueberry", kit.scatter(30, [6, 26], [0.6, 1.1], 8, (x, z) => !wet(x, z) && Math.abs(x) > 4), land, 0x6a7080);

  // --- the stone: blocks laid in the world's own metres, wet and black to where the water stood, green along the line
  const tide = { value: FULL };
  /** Masonry: `w` by `h` metres a block. `round` lays it round an upright at (x, z), `round[2]` metres out. */
  const masonry = (color: number, w = 0.72, h = 0.31, round?: P) => {
    const m = new THREE.MeshStandardMaterial({ color, roughness: 0.95 });
    m.onBeforeCompile = (s) => {
      s.uniforms.uTide = tide; s.uniforms.uBlock = { value: new THREE.Vector2(w, h) }; s.uniforms.uRound = { value: new THREE.Vector3(...(round ?? [0, 0, 0])) };
      s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vAt, vOut;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvAt = (modelMatrix * vec4(position, 1.0)).xyz; vOut = mat3(modelMatrix) * normal;");
      s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>
        varying vec3 vAt, vOut; uniform float uTide; uniform vec2 uBlock; uniform vec3 uRound; float gStone, gWet;
        float h21(vec2 p) { p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
        float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
        // x: how high the block stands out of its mortar, y: which block it is
        vec2 block(vec2 p) { vec2 q = p / uBlock; float row = floor(q.y); q.x += 0.5 * mod(row, 2.0) + 0.13 * h21(vec2(row, 7.0)); vec2 e = fract(q), d = min(e, 1.0 - e) * uBlock; return vec2(smoothstep(0.0, 0.05, min(d.x, d.y) + 0.012 * vn(p * 9.0) - 0.012), h21(vec2(floor(q.x), row))); }`)
        .replace("#include <color_fragment>", `#include <color_fragment>
        vec3 side = abs(normalize(vOut)); vec2 flat_ = side.y > 0.75 ? vAt.xz : side.x > side.z ? vAt.zy : vAt.xy;
        if (uRound.z > 0.0) flat_ = vec2(atan(vAt.x - uRound.x, vAt.z - uRound.y) * uRound.z, vAt.y);
        vec2 b = block(flat_); float rough = vn(flat_ * 1.7) * 0.6 + vn(flat_ * 7.0) * 0.4, near = 1.0 - smoothstep(25.0, 70.0, length(cameraPosition - vAt));
        gStone = b.x * 0.05 + rough * 0.03 + b.y * 0.02;
        float line = 0.12 + 0.35 * vn(vec2(flat_.x * 0.7, 3.0)); gWet = 1.0 - smoothstep(line - 0.5, line, vAt.y);
        diffuseColor.rgb *= mix(0.45, 1.0, b.x) * (0.62 + 0.5 * b.y) * (0.7 + 0.6 * rough);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.42, 0.44, 0.4), gWet);
        float slime = smoothstep(0.42, 0.75, vn(vec2(flat_.x * 1.6, flat_.y * 0.35)) + 0.35 * exp(-abs(vAt.y - line + 0.7) * 0.9)) * gWet;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.045, 0.075, 0.025), 0.75 * slime);`)
        .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.28 + 0.3 * rough, gWet);")
        .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
        { vec3 at = -vViewPosition, dx = dFdx(at), dy = dFdy(at), a = cross(dy, normal), c = cross(normal, dx); float det = dot(dx, a); vec3 lean = sign(det) * (dFdx(gStone) * a + dFdy(gStone) * c);
          normal = normalize(abs(det) * normal - lean * near); }`);
    };
    m.customProgramCacheKey = () => "cedar-works-stone";
    return m;
  };
  const stone = masonry(0x8a6a58), pale = masonry(0x9c948a, 0.8, 0.7), paving = masonry(0x857d74, 1.2, 0.8);
  const laid = (g: THREE.BufferGeometry, m: THREE.Material, at: P = [0, 0, 0]) => { const x = new THREE.Mesh(g, m); x.castShadow = x.receiveShadow = true; x.position.set(...at); return x; };
  const block = (w: number, h: number, d: number, at: P, m: THREE.Material = pale) => laid(new THREE.BoxGeometry(w, h, d), m, at);
  /** An arched hole: its middle, half its width, its sill and where its arch springs. */
  const arch = (x: number, half: number, sill: number, spring: number) => { const p = new THREE.Path(); p.moveTo(x - half, sill); p.lineTo(x + half, sill); p.lineTo(x + half, spring); p.absarc(x, spring, half, 0, Math.PI, false); p.lineTo(x - half, sill); return p; };
  /** The pale stones round an arch, standing proud of the wall. */
  const ring = (x: number, half: number, spring: number, z: number, n: number, size: number) => { for (let i = 0; i < n; i++) { const a = ((i + 0.5) / n) * Math.PI, key = i === (n - 1) / 2 ? 1.35 : 1, b = block(size * key, (Math.PI * half) / n * 0.96, 0.5, [x + Math.cos(a) * (half + size / 2), spring + Math.sin(a) * (half + size * key / 2), z]); b.rotation.z = a; kit.add(b); } };

  // --- the front: a gable like a church's, a door for giants, a round window
  const WINDOWS = [-8.4, -5.9, 5.9, 8.4] as const, ROSE = { y: 3.6, r: 1.75 };
  const face = new THREE.Shape([[-HALF, BED], [HALF, BED], [HALF, EAVE], [0, RIDGE], [-HALF, EAVE]].map(([x, y]) => new THREE.Vector2(x, y)));
  face.holes.push(arch(0, DOOR, SILL, SPRING), new THREE.Path().absarc(0, ROSE.y, ROSE.r, 0, Math.PI * 2, true), ...WINDOWS.map((x) => arch(x, 0.72, -5.6, -3.4)));
  kit.add(laid(new THREE.ExtrudeGeometry(face, { depth: 1.3, bevelEnabled: false, curveSegments: 24 }), stone, [0, 0, FRONT - 1.3]));
  ring(0, DOOR, SPRING, FRONT + 0.1, 17, 0.8); for (const x of WINDOWS) ring(x, 0.72, -3.4, FRONT + 0.05, 7, 0.32);
  for (let i = 0; i < 20; i++) { const a = (i / 20) * Math.PI * 2, b = block(0.42, 0.56, 0.4, [Math.cos(a) * (ROSE.r + 0.2), ROSE.y + Math.sin(a) * (ROSE.r + 0.2), FRONT + 0.05]); b.rotation.z = a; kit.add(b); }
  for (const s of [-1, 1]) {
    for (const [x, h, w] of [[4.55, -0.9, 0.9], [HALF - 0.2, EAVE + 0.5, 1.5]] as const) kit.add(group(block(w, h - BED, 1.5, [s * x, (h + BED) / 2, FRONT + 0.6], stone), block(w + 0.35, 0.35, 1.9, [s * x, h + 0.1, FRONT + 0.6])));
    for (const x of [5.9, 8.4]) kit.add(block(2, 0.25, 0.7, [s * x, -5.75, FRONT + 0.3]));
    // the gable's coping, up to the ridge
    const l = Math.hypot(HALF, RIDGE - EAVE) + 0.5, c = block(l, 0.4, 1.8, [s * HALF / 2, (EAVE + RIDGE) / 2 + 0.2, FRONT - 0.6]); c.rotation.z = -s * Math.atan2(RIDGE - EAVE, HALF); kit.add(c);
    // the long walls and the roof behind
    kit.add(block(1.2, EAVE - BED, 17, [s * (HALF - 0.6), (EAVE + BED) / 2, FRONT - 9.6], stone));
    const roof = box(l, 0.25, 17.4, 0x2a2a30, [s * HALF / 2, (EAVE + RIDGE) / 2 + 0.05, FRONT - 9.8], { roughness: 0.7 }); roof.rotation.z = -s * Math.atan2(RIDGE - EAVE, HALF); kit.add(roof);
  }
  kit.add(block(HALF * 2, 0.5, 0.5, [0, EAVE + 0.1, FRONT + 0.15]));
  for (let i = 0; i < 4; i++) { const bar = box(0.12, ROSE.r * 2, 0.16, 0x17161a, [0, ROSE.y, FRONT - 0.5]); bar.rotation.z = (i * Math.PI) / 4; kit.add(bar); }
  // the weathervane: a horse with somebody else's wings
  const vane = group(post(0.05, 2, 0x1a1a1e), box(1.5, 0.06, 0.06, 0x1a1a1e, [0, 1.5, 0]));
  const beastly = new THREE.Shape([[-0.75, 1.75], [-0.3, 1.95], [-0.55, 2.75], [0.05, 2.1], [0.4, 2.2], [0.62, 2.7], [0.72, 2.6], [1, 2.45], [0.95, 2.32], [0.72, 2.36], [0.55, 1.9], [0.5, 1.5], [0.4, 1.5], [0.35, 1.8], [-0.3, 1.75], [-0.4, 1.5], [-0.5, 1.5], [-0.45, 1.75]].map(([x, y]) => new THREE.Vector2(x, y)));
  vane.add(solid(new THREE.ExtrudeGeometry(beastly, { depth: 0.06, bevelEnabled: false }), 0x1a1a1e, { metalness: 0.5, roughness: 0.6 })); kit.add(vane, [0, RIDGE, FRONT - 0.6]);

  // --- the chimney it left by
  const tall = STACK_TOP - BED, brick = masonry(0x86584a, 0.6, 0.27, [STACK[0], STACK[2], 2]);
  kit.add(laid(new THREE.CylinderGeometry(RIM, 2.6, tall, 40, 1, true), brick, [STACK[0], BED + tall / 2, STACK[2]]));
  for (const [y, rr] of [[-0.9, 0.22], [-0.45, 0.34], [-2.6, 0.16]] as const) for (const g of [new THREE.CylinderGeometry(RIM + rr, RIM + rr - 0.08, 0.4, 40, 1, true), new THREE.RingGeometry(RIM - 0.1, RIM + rr, 40).rotateX(-Math.PI / 2).translate(0, 0.2, 0), new THREE.RingGeometry(RIM - 0.1, RIM + rr - 0.08, 40).rotateX(Math.PI / 2).translate(0, -0.2, 0)]) kit.add(laid(g, brick, [STACK[0], STACK_TOP + y, STACK[2]]));
  const lip = laid(new THREE.RingGeometry(RIM - 0.5, RIM + 0.36, 48).rotateX(-Math.PI / 2), masonry(0x86584a, 0.5, 0.34, [STACK[0], STACK[2], 1.7]), [STACK[0], STACK_TOP - 0.2, STACK[2]]); kit.add(lip);
  kit.add(new THREE.Mesh(new THREE.CylinderGeometry(RIM - 0.5, RIM - 0.4, 9, 32, 1, true), new THREE.MeshStandardMaterial({ color: 0x1c1410, roughness: 1, side: THREE.BackSide })), [STACK[0], STACK_TOP - 4.7, STACK[2]]);
  const flue = kit.add(new THREE.PointLight(0xff4a20, 0, 9, 1.6), [STACK[0], STACK_TOP - 2.4, STACK[2]]), ember = kit.add(kit.glow(0xff4a20, 3, 0), [STACK[0], STACK_TOP - 1.6, STACK[2]]);

  // --- the wheel on the left, the broken arcade on the right
  const HUB: P = [-17.4, -4.6, FRONT + 0.4], R = 6.7, plank = 0x4a3826;
  kit.add(block(11, 1.4 - BED, 1.2, [-16.6, (1.4 + BED) / 2, FRONT - 1.6], stone)); kit.add(block(11.4, 0.4, 1.6, [-16.6, 1.5, FRONT - 1.6]));
  const wheel = kit.add(new THREE.Group(), HUB);
  for (const z of [-0.95, 0.95]) {
    const rim = solid(new THREE.TorusGeometry(R, 0.17, 8, 64), plank); rim.scale.z = 1.4; rim.position.z = z; wheel.add(rim); const inner = solid(new THREE.TorusGeometry(R * 0.86, 0.1, 6, 64), plank); inner.position.z = z; wheel.add(inner);
    for (let i = 0; i < 8; i++) { const s = box(0.24, R * 2, 0.16, plank, [0, 0, z]); s.rotation.z = (i / 8) * Math.PI; wheel.add(s); }
  }
  for (let i = 0; i < 32; i++) { const a = (i / 32) * Math.PI * 2, p = box(1.05, 0.09, 1.9, 0x55402c, [Math.cos(a) * R * 0.94, Math.sin(a) * R * 0.94, 0]); p.rotation.z = a + 0.45; wheel.add(p); }
  const axle = solid(new THREE.CylinderGeometry(0.42, 0.42, 3.4, 16).rotateX(Math.PI / 2), 0x25242a, { metalness: 0.6, roughness: 0.5 }); wheel.add(axle);
  const aisle = new THREE.Shape([[11, BED], [27, BED], [27, -4.4], [25, -3.2], [23.4, 0.2], [21, 0.8], [11, 0.8]].map(([x, y]) => new THREE.Vector2(x, y))); aisle.holes.push(arch(14.1, 1.75, BED + 0.8, -4.2), arch(19, 1.75, BED + 0.8, -4.2));
  kit.add(laid(new THREE.ExtrudeGeometry(aisle, { depth: 1.2, bevelEnabled: false, curveSegments: 16 }), stone, [0, 0, FRONT - 1.6])); ring(14.1, 1.75, -4.2, FRONT - 0.3, 11, 0.5); ring(19, 1.75, -4.2, FRONT - 0.3, 11, 0.5);
  for (let i = 0; i < 15; i++) { const s = 0.5 + r() * 0.9, b = block(s * 1.4, s, s, [22 + r() * 7, BED + 0.4 + r() * 0.6, FRONT + 1 + r() * 5], i % 2 ? stone : pale); b.rotation.set(r(), r() * 3, r()); kit.add(b); }
  // cedar logs that were waiting for the saw
  for (const [x, y, z, a] of [[9.5, BED + 0.8, -20, 0.5], [10.6, BED + 0.7, -18.6, 0.35], [10, BED + 1.7, -19.4, 0.45], [-9, BED + 0.7, -17, -0.7], [-10.4, BED + 0.7, -23, 1.2]] as const) kit.add(solid(new THREE.CylinderGeometry(0.5, 0.62, 9, 12).rotateX(Math.PI / 2), 0x3a2c20), [x, y, z], a);

  // --- the stair, its walls and its lamps
  const N = 34, run = (STAIR.z0 - STAIR.z1) / N;
  kit.add(group(...Array.from({ length: N }, (_, i) => block(STAIR.w * 2, 1.7, run * 1.08, [0, lerp(STAIR.y0, SILL, (i + 1) / N) - 0.85, STAIR.z0 - (i + 0.5) * run], paving))));
  kit.add(block(9.6, 1.8, FRONT * -1 + STAIR.z1 + 1.5, [0, SILL - 0.9, (FRONT + STAIR.z1 - 1.5) / 2], paving));
  kit.add(block(9.5, 1.6, 6.4, [0, STAIR.y0 - 0.8, STAIR.z0 + 3.2], paving));
  const lean = Math.atan2(STAIR.y0 - SILL, STAIR.z0 - STAIR.z1), long = Math.hypot(STAIR.y0 - SILL, STAIR.z0 - STAIR.z1);
  for (const s of [-1, 1]) { const w = block(0.7, 2.3, long + 0.4, [s * (STAIR.w + 0.3), (STAIR.y0 + SILL) / 2 - 0.55, (STAIR.z0 + STAIR.z1) / 2]); w.rotation.x = -lean; kit.add(w); }
  const iron = { metalness: 0.55, roughness: 0.45 }, PAIRS = [-0.2, -6.4, -12.6, -18.8, -25] as const;
  const lamps = PAIRS.map((z, i) => {
    const heads = [-1, 1].map((s) => {
      const y = stair(z) + 0.3, x = s * (STAIR.w + 0.3), glass = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.14, 0.44, 6), new THREE.MeshBasicMaterial({ color: 0x14161a }));
      kit.add(group(block(0.85, 1.1, 0.85, [0, 0.3, 0]), post(0.07, 1.9, 0x1d1c20, [0, 0.8, 0]), solid(new THREE.ConeGeometry(0.32, 0.28, 6).translate(0, 3.3, 0), 0x1d1c20, iron), solid(new THREE.CylinderGeometry(0.2, 0.1, 0.1, 6).translate(0, 2.7, 0), 0x1d1c20, iron)), [x, y, z]);
      const halo = kit.glow(0xffa84a, 2.6, 0); kit.add(glass, [x, y + 2.96, z]); kit.add(halo, [x, y + 2.96, z]);
      return { glass, halo };
    });
    const light = kit.add(new THREE.PointLight(0xffa04a, 0, 17, 1.5), [0, stair(z) + 3.2, z + 0.4]);
    return { heads, light, i };
  });
  const DARK = new THREE.Color(0x14161a), FLAME = new THREE.Color(0xffc070);
  /** The lamps at second `t` after the first pair caught, a pair every `gap`. */
  const lit = (t: number, gap = 0.55) => lamps.forEach(({ heads, light, i }) => { const u = t - i * gap, k = u <= 0 ? 0 : Math.min(1, u * 6) * (1 + 0.9 * Math.exp(-u * 5)) * (0.94 + 0.06 * Math.sin(t * 13 + i * 2) * Math.sin(t * 7.1 + i)); light.intensity = 26 * k; for (const h of heads) { h.halo.material.opacity = 0.55 * Math.min(1.3, k); h.glass.material.color.copy(DARK).lerp(FLAME, Math.min(1, k)).multiplyScalar(k > 0 ? 1.4 : 1); } });

  // --- the doors: two leaves, a wheel of iron teeth across them, two bars; and what is behind
  const timber = 0x4c3a2a, band = 0x2c2a2e, leaves = [-1, 1].map((s) => {
    const g = kit.add(new THREE.Group(), [s * DOOR, 0, FRONT - 0.75]), leaf = solid(new THREE.ExtrudeGeometry((() => { const q = new THREE.Shape(); q.moveTo(0, SILL); for (let i = 0; i <= 14; i++) { const x = (i / 14) * DOOR; q.lineTo(-s * x, SPRING + Math.sqrt(Math.max(0, DOOR * DOOR - (DOOR - x) ** 2))); } q.lineTo(-s * DOOR, SILL); return q; })(), { depth: 0.3, bevelEnabled: false }), timber); g.add(leaf);
    for (let i = 1; i < 6; i++) g.add(box(0.05, SPRING - SILL + Math.sqrt(DOOR * DOOR - (DOOR - i * 0.55) ** 2) - 0.1, 0.06, 0x1c1510, [-s * i * 0.55, (SILL + SPRING + Math.sqrt(DOOR * DOOR - (DOOR - i * 0.55) ** 2)) / 2, 0.31]));
    for (const y of [SILL + 0.9, SILL + 3, SPRING + 0.2]) { g.add(box(DOOR - 0.1, 0.34, 0.1, band, [-s * DOOR / 2, y, 0.36], iron)); for (let i = 0; i < 6; i++) g.add(solid(new THREE.SphereGeometry(0.09, 8, 6).translate(-s * (0.3 + i * 0.52), y, 0.42), 0x4a464a, iron)); }
    return { g, s };
  });
  const GEAR: P = [0, SILL + 4.3, FRONT - 0.18], gear = kit.add(new THREE.Group(), GEAR);
  { const s = new THREE.Shape(), teeth = 18; for (let i = 0; i < teeth * 4; i++) { const a = (i / (teeth * 4)) * Math.PI * 2, d = i % 4 < 2 ? 1.62 : 1.34; if (i) s.lineTo(Math.cos(a) * d, Math.sin(a) * d); else s.moveTo(d, 0); }
    for (let i = 0; i < 5; i++) s.holes.push(new THREE.Path().absarc(Math.cos(i * 1.2566) * 0.82, Math.sin(i * 1.2566) * 0.82, 0.33, 0, Math.PI * 2, true));
    gear.add(solid(new THREE.ExtrudeGeometry(s, { depth: 0.22, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 1 }), 0x7a5a34, { metalness: 0.75, roughness: 0.42 }));
    // the boss in the middle: a cloven hoof, pressed into the brass
    for (const x of [-1, 1]) { const h = solid(new THREE.SphereGeometry(0.3, 16, 10).scale(0.46, 1.05, 0.35), 0x18120e, { roughness: 0.6 }); h.position.set(x * 0.16, 0, 0.27); h.rotation.z = x * 0.14; gear.add(h); } }
  const bars = [-1, 1].map((s) => kit.add(solid(new THREE.BoxGeometry(2.6, 0.42, 0.26), 0x3a3638, iron), [s * 1.9, GEAR[1], FRONT - 0.28]));
  const DEEP = 46, hall = kit.add(new THREE.Mesh(new THREE.BoxGeometry(DOOR * 2 + 2.4, 12.4, DEEP), masonry(0x4a3830)), [0, SILL + 6.1, FRONT - 1.4 - DEEP / 2]); hall.material.side = THREE.BackSide;
  for (let i = 0; i < 7; i++) ring(0, DOOR - 0.15, SPRING - 0.3, FRONT - 5 - i * 5.4, 13, 0.9), [-1, 1].forEach((s) => kit.add(block(1.1, SPRING - SILL, 0.8, [s * (DOOR + 0.35), (SPRING + SILL) / 2 - 0.2, FRONT - 5 - i * 5.4])));
  const furnace = kit.add(new THREE.PointLight(0xff3a18, 0, 40, 1.2), [0, SILL + 3, FRONT - 15]), heart = kit.add(kit.glow(0xff3414, 13, 0), [0, SILL + 3, FRONT - 38]), spill = kit.add(new THREE.PointLight(0xff4a20, 0, 20, 1.5), [0, SILL + 4.6, FRONT - 1.4]), rose = kit.add(new THREE.Mesh(new THREE.CircleGeometry(ROSE.r, 40), new THREE.MeshBasicMaterial({ color: 0x0a0c12 })), [0, ROSE.y, FRONT - 0.9]);
  /** The doors at second `t`: the teeth turn, the bars draw, the leaves swing in. Below 0, shut. */
  const COLD = new THREE.Color(0x0a0c12), HOT = new THREE.Color(0xd8320e), doors = (t: number) => {
    const turn = over(t, 0.2, 1.5), draw = over(t, 1.2, 1.9), swing = over(t, 1.9, 4.6), pant = 0.8 + 0.2 * Math.sin(t * 2.4), k = over(t, 1.9, 3.6) * pant;
    gear.rotation.z = -turn * 2.2; gear.position.set(-DOOR + Math.cos(swing * 1.4) * DOOR, GEAR[1], GEAR[2] - Math.sin(swing * 1.4) * DOOR); gear.rotation.y = swing * 1.4;
    bars.forEach((b, i) => { b.position.x = (i ? 1 : -1) * (1.9 + draw * 1.75); b.visible = t < 1.95; });
    for (const { g, s } of leaves) g.rotation.y = -s * swing * 1.4;
    furnace.intensity = 150 * k; spill.intensity = 46 * k; heart.material.opacity = 0.95 * k; rose.material.color.copy(COLD).lerp(HOT, k * 0.8);
  };

  // --- what grew on it while it was under: weed off every ledge
  const LEDGES: [x0: number, x1: number, y: number, z: number][] = [[-9.4, -5, -5.9, 0.62], [5, 9.4, -5.9, 0.62], [-4.2, 4.2, 0, 0.35], [-5.3, -3.9, -1, 1.5], [3.9, 5.3, -1, 1.5], [-11.8, -9.8, EAVE - 1.4, 1.35], [9.8, 11.8, EAVE - 1.4, 1.35], [-22, -11.5, 0.2, -0.9], [12, 24, 0, -0.3], [12.5, 15.7, -2.6, -0.2], [17.3, 20.6, -2.6, -0.2]];
  const strands = low ? 260 : 700, weed = new THREE.InstancedMesh(new THREE.ConeGeometry(0.055, 1, 4).rotateX(Math.PI).translate(0, -0.5, 0), new THREE.MeshStandardMaterial({ color: 0x1d2a14, roughness: 0.35 }), strands);
  for (let i = 0; i < strands; i++) { const [a, b, y, z] = LEDGES[i % LEDGES.length]!, x = lerp(a, b, r()), over_ = Math.abs(x) < 4.2 && y === 0 ? SPRING + Math.sqrt(Math.max(0, 17 - x * x)) - 0.7 : y; o.position.set(x, over_, FRONT + z + r() * 0.12); o.rotation.set(0, r() * 3, (r() - 0.5) * 0.12); o.scale.set(1 + r(), 0.25 + r() ** 2 * 1.9, 1); o.updateMatrix(); weed.setMatrixAt(i, o.matrix); }
  weed.receiveShadow = true; kit.add(weed);

  // --- the water, and everything it falls off on its way out
  const swamp = kit.add(water(new THREE.PlaneGeometry(130, 110), low ? 512 : 1280, { deep: 0x120a06, chop: 0.03, scale: 2.6, fog: haze, far: 260 }));
  const LEVEL = { from: 0.5, to: 8 };
  /** How high the water stands `t` seconds after it began to go: slowly, then all at once. */
  const levelAt = (t: number) => lerp(FULL, OUT, Math.min(1, Math.max(0, (t - LEVEL.from) / (LEVEL.to - LEVEL.from))) ** 1.35);
  /** The second it passes `y`. */
  const passes = (y: number) => LEVEL.from + (LEVEL.to - LEVEL.from) * Math.min(1, Math.max(0, (FULL - y) / (FULL - OUT))) ** (1 / 1.35);
  const flood = (t: number, level: number, chop: number) => { tide.value = level; swamp.position.set(0, level, -25); swamp.still(t, chop); };
  const streaks = document.createElement("canvas"); streaks.width = 256; streaks.height = 512;
  { const x = streaks.getContext("2d")!; x.lineCap = "round"; for (let i = 0; i < 420; i++) { const px = r() * 256, py = r() * 512, l = 40 + r() * 190; x.strokeStyle = `rgba(255,255,255,${0.05 + r() * 0.24})`; x.lineWidth = 0.6 + r() * 3.4; for (const d of [-512, 0, 512]) { x.beginPath(); x.moveTo(px, py + d); x.lineTo(px + (r() - 0.5) * 3, py + d + l); x.stroke(); } } }
  // each: its middle, its lip, how far out it falls, how wide it is, and how long it runs
  const FALLS: [x: number, y: number, z: number, w: number, secs: number][] = [...WINDOWS.map((x): [number, number, number, number, number] => [x, -5.62, 0.75, 1.5, 9]), [-4.55, -0.75, 1.65, 1.1, 3.4], [4.55, -0.75, 1.65, 1.1, 3.4], [-10.8, 0, 1.5, 1.5, 3], [10.8, 0, 1.5, 1.5, 3], [14.1, -6, -0.2, 3.3, 7], [19, -6, -0.2, 3.3, 7], [-14.4, 0, -0.85, 3.2, 4.5], [-20.4, 0, -0.85, 3, 4], [-17.4, -1.2, 1.7, 7, 6], [23, -1.5, -0.1, 2, 4], [0, 0.1, 0.55, 5.2, 2.6]];
  const falls = FALLS.map(([x, y, z, w, secs], i) => {
    const map = new THREE.CanvasTexture(streaks); map.wrapS = map.wrapT = THREE.RepeatWrapping;
    const sheets = [0, 1].map((k) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 1, 1).translate(0, -0.5, 0), new THREE.MeshBasicMaterial({ map: k ? map.clone() : map, color: 0xb9c6d6, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide })); m.position.set(x, y, FRONT + z + k * 0.22); return kit.add(m); });
    const spray = Array.from({ length: Math.ceil(w / 1.3) }, () => { const s = kit.glow(0xaab8c8, 1, 0); s.material.blending = THREE.NormalBlending; return kit.add(s); });
    return { x, y, z, w, secs, i, sheets, spray, from: passes(y - 0.1) };
  });
  const runoff = (t: number, level: number) => falls.forEach(({ x, y, z, w, secs, i, sheets, spray, from }) => {
    const u = t - from, k = u <= 0 ? 0 : Math.min(1, u * 2) * (1 - over(u, secs * 0.45, secs)), floor = Math.max(level, i === 14 ? SILL : BED), drop = Math.min(y - floor, u * u * 5), thin = 0.35 + 0.65 * k;
    sheets.forEach((m, n) => { m.visible = k > 0.01 && drop > 0.05; m.scale.set(w * thin * (n ? 0.8 : 1), Math.max(0.05, drop), 1); m.material.opacity = 0.75 * Math.sqrt(k); const map = m.material.map!; map.repeat.set(w / (n ? 2.4 : 3.2), Math.max(0.05, drop) / 9); map.offset.set(i * 0.37 + n * 0.21, t * (n ? 0.95 : 0.75) - map.repeat.y); });
    spray.forEach((s, n) => { const p = (t * 0.8 + n * 0.37 + i * 0.21) % 1; s.visible = k > 0.01 && y - drop <= floor + 0.1; s.position.set(x + ((n + 0.5) / spray.length - 0.5) * w, floor + 0.2 + p * 1.1, FRONT + z + 0.4 + p * 0.9); s.scale.setScalar(1 + p * 2.2); s.material.opacity = 0.34 * k * Math.sin(p * Math.PI); });
  });
  const mist = kit.mist(0x8b8fa6, 0.13, [[-14, 0.9, -14], [12, 1, -9], [-6, 0.7, -22], [20, 1.4, -26], [4, 0.8, -2], [-24, 1.6, -30], [0, 1.2, -29]], 15), deepMist = kit.mist(0x8a8a9c, 0.12, [[-9, SILL + 0.8, -24], [9, SILL + 0.9, -27], [-14, SILL + 1, -30], [15, SILL + 1.2, -22]], 11);
  const air = (near: number, far: number) => { const f = kit.scene.fog; if (f instanceof THREE.Fog) { f.near = near; f.far = far; } };

  // --- the wheel you turn: cast iron on a pillar, a hoof between its spokes
  const crank = new THREE.Group(); { const rust = 0x5a3a28, m = { metalness: 0.6, roughness: 0.55 }; crank.add(solid(new THREE.TorusGeometry(0.52, 0.036, 12, 56), rust, m), solid(new THREE.CylinderGeometry(0.09, 0.09, 0.16, 18).rotateX(Math.PI / 2), 0x3a3230, m)); for (let i = 0; i < 6; i++) { const s = solid(new THREE.CylinderGeometry(0.018, 0.03, 0.46, 8).translate(0, 0.27, 0), rust, m); s.rotation.z = (i / 6) * Math.PI * 2; crank.add(s); } for (let i = 0; i < 6; i++) { const a = ((i + 0.5) / 6) * Math.PI * 2; crank.add(solid(new THREE.SphereGeometry(0.045, 12, 8).translate(Math.cos(a) * 0.52, Math.sin(a) * 0.52, 0), 0x6a4a30, m)); } }
  crank.position.set(0, 1.18, 0.2);
  const stand = kit.add(group(solid(new THREE.CylinderGeometry(0.1, 0.17, 1.15, 12).translate(0, 0.575, 0), 0x2c2826, iron), solid(new THREE.BoxGeometry(0.3, 0.36, 0.26).translate(0, 1.18, 0), 0x2c2826, iron), solid(new THREE.CylinderGeometry(0.03, 0.03, 0.9, 8).translate(0, 1.7, 0), 0x6a625a, iron), crank), WHEEL, 0);
  const plate = box(0.24, 0.12, 0.02, 0xa8803a, [0, 0.82, 0.16], { metalness: 0.8, roughness: 0.35 }); stand.add(plate);
  /** It sticks, gives, sticks again, and then runs. */
  const crankAt = (s: number) => 0.09 * over(s, 0.5, 0.75) + 0.16 * over(s, 1.2, 1.5) + 2.9 * over(s, 1.9, 4) ** 1.2;

  const you = kit.you(), lamp = lantern(kit), devil = kit.beast("jersey-devil", 1.9), dust = kit.puffs(0x9a6a5a, [0.55, 1.05, 1.5, 2.05].map((t, i) => [t, [STACK[0] - 0.9 + i * 0.45, STACK_TOP, STACK[2] + 1.3]]), 0.55, 0.9), soot = kit.puffs(0xa8432c, [[3.7, [STACK[0], STACK_TOP + 0.1, STACK[2]]], [3.9, [STACK[0], STACK_TOP + 0.2, STACK[2]]]], 1.5, 1.4);
  const flueGlow = (k: number) => { flue.intensity = 22 * k; ember.material.opacity = Math.min(0.9, 0.5 * k); };
  const jolt = (since: number, k: number): number => (since < 0 ? 0 : k * Math.exp(-since * 5) * Math.sin(since * 46));

  const film: Pick<Film, "entrance"> = { entrance: [
    // black water, and a few stones of something standing out of it
    { cam: (u) => ({ from: mix([-6.2, 0.42, 1.2], [-4.4, 0.5, -2.2], u), at: mix([1.4, 2.6, -34], [1, 2.4, -34], u), fov: 40, lens: { focus: 30, aperture: 9 } }), act: (u, s) => {
      kit.lit([0, 0, -26], 32); air(24, 210); flood(s, FULL, 0.035); mist(s); lit(-1); doors(-1); runoff(-1, FULL); flueGlow(0); crank.rotation.z = 0;
      swamp.ring(0, 1.5, -21, s - 1.4, 3.2); swamp.ring(1, 1.7, -21.2, s - 1.9, 2.6); swamp.ring(2, 0.9, -20.6, s - 3.3, 3.4); swamp.ring(3, 1.2, -21, s - 3.7, 2.4); wheel.rotation.z = 0;
    } },
    // the wheel sticks, gives, and runs
    { cam: (u, s) => ({ from: [lerp(2.15, 2, u), 1.95 + jolt(s - 0.5, 0.004), lerp(6.5, 6.2, u)], at: [lerp(0.5, 0.35, u), lerp(1.62, 1.5, u), lerp(3.6, 2.6, u)], fov: 40, lens: { focus: lerp(2.7, 18, over(s, 3.2, 4)), aperture: 6 } }), act: (u, s) => {
      kit.lit([0, 0, 2], 12); air(24, 210); const gone = Math.max(0, s - 3); flood(5 + s, levelAt(gone * 0.5), 0.035 + 0.05 * over(s, 2.6, 4)); mist(5 + s); lit(-1); doors(-1); runoff(-1, FULL); flueGlow(0);
      crank.rotation.z = -crankAt(s); you.at([YOU[0] + 0.5, YOU[1], YOU[2] + 0.45], -0.42, "cast", 0.35 + 0.25 * over(s, 1.9, 4)); lamp.on([1.75, 0.5, 4.75]); lamp.shine(3.2, 0.7);
      swamp.ring(0, 0, -7, s - 2.7, 7);
    } },
    // the swamp goes out from round it
    { cam: (u, s) => ({ from: [lerp(-2.6, -1.1, over(u, 0, 1)), lerp(5.6, 3.7, over(u, 0, 1)) + jolt(s - 1.2, 0.05), lerp(13.2, 10.4, u)], at: [lerp(-1, 0, u), lerp(0.2, -2.6, over(u, 0.1, 0.9)), FRONT], fov: lerp(42, 36, u), lens: { focus: 42, aperture: 9 } }), act: (u, s) => {
      const y = levelAt(s); kit.lit([0, -4, -26], 32); air(24, 210); flood(9.5 + s, y, 0.05 + 0.12 * over(s, 0.5, 2) * (1 - over(s, 7, 9))); mist(9.5 + s); if (s > 5) deepMist(s); lit(-1); doors(-1); runoff(s, y); flueGlow(0);
      you.at(YOU, -Math.PI / 2, s > 1.4 ? "look" : "idle", s * 0.8); lamp.on([1.75, 0.5, 4.75]); lamp.shine(4, 1.2); crank.rotation.z = -3.15; wheel.rotation.z = -0.35 * Math.max(0, s - 3.4) ** 1.5 * 0.18;
    } },
    // the lamps remember what they are for
    { cam: (u) => ({ from: mix([-1.9, stair(-8) + 0.75, -7], [-1.2, stair(-10.5) + 0.8, -9.6], u), at: mix([0.9, -6.2, FRONT], [0.5, -5.1, FRONT], u), fov: 50, lens: { focus: 14, aperture: 9 } }), act: (u, s) => {
      kit.lit([0, -6, -24], 22); air(20, 190); flood(19 + s, OUT, 0.05); deepMist(10 + s); lit(s - 0.6, 0.62); doors(-1); runoff(9 + s, OUT); flueGlow(0); wheel.rotation.z = -0.9 - s * 0.5;
    } },
    // the doors
    { cam: (u, s) => ({ from: [lerp(1.5, 1.1, u), lerp(-6.6, -7, u) + jolt(s - 1.9, 0.03), lerp(-20.6, -21.8, u)], at: [lerp(0, -0.1, u), lerp(-5.1, -5.3, u), FRONT], fov: 52, lens: { focus: lerp(5.4, 12, over(s, 1, 1.8)), aperture: 5 } }), act: (u, s) => {
      kit.lit([0, -6, -30], 14); air(20, 190); flood(24 + s, OUT, 0.05); deepMist(15 + s); lit(20 + s); doors(s); runoff(14 + s, OUT); flueGlow(0); wheel.rotation.z = -3.2 - s * 0.5;
      you.at([-0.55, SILL, lerp(-26.7, -27.3, over(s, 0, 0.8))], -Math.PI / 2, s < 0.8 ? "walk" : "idle", s); lamp.on([0.25, SILL, -27]); lamp.shine(3, 0.8);
    } },
    // it never used a door
    { cam: (u, s) => ({ from: [STACK[0] - lerp(5.6, 5, u), STACK_TOP - lerp(7.4, 7, u) + jolt(s - 0.55, 0.02), STACK[2] + lerp(9.6, 8.6, u)], at: [STACK[0] - 0.1, STACK_TOP + lerp(1.7, 0.7, over(s, 2.6, 3.8)), STACK[2]], fov: lerp(34, 31, u), roll: -0.04, lens: { focus: 13, aperture: 10 } }), act: (u, s, dt) => {
      kit.lit([STACK[0], STACK_TOP - 4, STACK[2] + 6], 26); air(30, 210); flood(29 + s, OUT, 0.05); deepMist(20 + s); lit(30 + s); doors(8 + s); runoff(30, OUT); wheel.rotation.z = -5.8 - s * 0.5; flueGlow(0.5 + 0.5 * over(s, 1.5, 3) + 1.6 * over(s, 3.6, 3.8) * (1 - over(s, 3.9, 4.6))); dust(s); soot(s);
      const land_ = over(s, 0.05, 0.55), sink = over(s, 3.05, 3.95), p: P = [STACK[0] - 0.9 + 0.9 * over(s, 0.9, 2.1), STACK_TOP - 0.15 + 5.5 * (1 - land_) ** 2 - 6.5 * sink ** 1.6, STACK[2] + 1.35 - 1.3 * over(s, 2.6, 3.2)];
      devil.at(p, Math.PI / 2 + lerp(0.7, -0.2, over(s, 0.8, 2)), s, dt, { fly: s < 0.5 || s > 2.9, look: [STACK[0] - 4, STACK_TOP - 7, STACK[2] + 9], pitch: -0.12 * over(s, 1.2, 2.2) - 0.6 * sink });
    } },
  ] };
  return { kit, film };
}

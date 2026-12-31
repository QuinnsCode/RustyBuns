// Searchlights. The Liberation carries one, and it is big: a deep drum with a glass at the end that throws a narrow beam a
// long way, slung wherever there was room. The navy carries four small ones, two on her back and two under her: shallow
// bowls that flood everything near them. Where they sit is in `specs.ts`. Metres; a lamp points along its own x.
import * as THREE from "three";
import type { Side } from "../../names.ts";
import { lean } from "./lean.ts";
import { type P, Kit } from "./kit.ts";
import { hose, loom } from "./guns.ts";
import { type LampSeat, tiltOf } from "./specs.ts";
import { gunMetal } from "./surface.ts";

const Y: P = [0, 1, 0], AX: P = [1, 0, 0];
type Parts = { foot: (k: Kit) => void; head: (k: Kit) => void; arms: (k: Kit) => void; /** The glass: how far out it sits, and its share of the lamp's radius. */ glass: readonly [x: number, r: number] };
/** Both are drawn with a lens 10 across the radius, and scaled. */
const PARTS: { readonly [K in LampSeat["kind"]]: Parts } = {
  beam: {
    foot: (k) => { k.lathe("dark", [0, -3, 0], Y, [[0, 9], [3, 9], [3.4, 8.4], [3.4, 0]], 32); for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; k.tube("metal", [Math.cos(a) * 8.2, 0, Math.sin(a) * 8.2], [Math.cos(a) * 8.2, 1.1, Math.sin(a) * 8.2], 0.4, 0.4, 6, true); } },
    // Two plate arms cut from somebody's bulkhead.
    head: (k) => { k.lathe("metal", [0, 0.4, 0], Y, [[0, 7], [2, 7], [2, 0]], 32); k.block("frame", 0, 3.4, 0, 9, 2.4, 25, 0.3); for (const s of [1, -1]) { k.block("frame", 0, 10, s * 12, 6.4, 13, 1.5, 0.3); k.block("primer", 0, 9, s * 13, 4, 8, 0.8, 0.2); k.tube("metal", [0, tiltOf.beam, s * 11], [0, tiltOf.beam, s * 14.4], 2.5, 2.2, 18, true); k.tube("weld", [-3, 4, s * 12.8], [3, 4, s * 12.8], 0.35, 0.35, 5); } },
    arms: (k) => {
      // The drum, in three lapped lengths, no two of one ship.
      k.lathe("armour", [0, 0, 0], AX, [[-13, 0], [-13, 6], [-11.4, 9.4], [-3, 9.8]], 40); k.lathe("armour", [0, 0, 0], AX, [[-3.4, 10.2], [6, 10.4]], 40); k.lathe("armour", [0, 0, 0], AX, [[5.6, 10.9], [19, 11.3], [19.8, 11.3], [19.8, 10.2]], 40); k.lathe("dark", [0, 0, 0], AX, [[12.6, 10.2], [19.8, 10.2]], 40, { inside: true, ao: [0.4, 1] });
      for (const [x, r] of [[-3.2, 10.4], [5.8, 11.2], [12.5, 11.4], [18.6, 11.6]] as const) k.lathe("metal", [x - 0.5, 0, 0], AX, [[0, r - 0.5], [0, r + 0.3], [1, r + 0.3], [1, r - 0.5]], 40);
      // Fins that keep it from cooking, a lid on two hinges, and a cage over the glass.
      for (let i = 0; i < 9; i++) k.lathe("dark", [-11.6 + i * 0.95, 0, 0], AX, [[0, 8.6], [0, 11.6 - Math.abs(i - 4) * 0.12], [0.36, 11.6 - Math.abs(i - 4) * 0.12], [0.36, 8.6]], 32);
      for (const z of [-5.4, 0, 5.4]) k.block("metal", 19.2, 0, z, 0.8, 2 * Math.sqrt(10.6 ** 2 - z * z), 0.7); for (const y of [-5.4, 5.4]) k.block("metal", 19.5, y, 0, 0.6, 0.7, 2 * Math.sqrt(10.6 ** 2 - y * y));
      k.box("primer", [20.4, 12.6, 0], { u: [0.94, 0.34, 0], n: [-0.34, 0.94, 0], v: [0, 0, -1] }, [5.6, 0.9, 9], 0.2); for (const z of [-6, 6]) k.tube("metal", [18.6, 11.4, z], [18.6, 12.9, z], 0.6, 0.6, 8, true);
      loom(k, [-12, 3, 0], [-2, -9.6, 5], 0.55, 3, 5); k.block("dark", -6, -11.2, 0, 9, 2.6, 7, 0.3); for (const s of [1, -1]) k.tube("metal", [-8, 9.6, s * 6], [8, 11, s * 6.6], 0.4, 0.4, 6);
    },
    glass: [12.4, 0.98],
  },
  bowl: {
    foot: (k) => { k.lathe("dark", [0, -3, 0], Y, [[0, 6.4], [3, 6.4], [3.3, 6], [3.3, 0]], 32); k.lathe("armour", [0, 0, 0], Y, [[0.2, 5.2], [1.8, 5], [1.8, 0]], 32); },
    head: (k) => { k.block("armour", -2.4, 4.4, 0, 4.4, 5.4, 6.4, 0.5); for (const s of [1, -1]) { k.block("armour", -2.6, 8.6, s * 3.6, 3.2, 6.4, 1.1, 0.25); k.tube("metal", [-2.6, tiltOf.bowl, s * 2.8], [-2.6, tiltOf.bowl, s * 4.9], 1.3, 1.3, 16, true); } },
    arms: (k) => {
      const bowl = [[-0.6, 1.8], [0, 4], [1.1, 6.6], [2.7, 8.8], [4.4, 10]] as const;
      k.lathe("armour", [0, 0, 0], AX, bowl.map(([x, r]) => [x - 0.5, r + 0.25] as const), 48); k.lathe("band", [0, 0, 0], AX, [[3.8, 10.2], [4, 10.9], [5, 10.9], [5, 9.8]], 48); k.lathe("armour", [0, 0, 0], AX, bowl, 48, { inside: true, ao: [0.6, 0.7, 0.8, 0.9, 1] });
      // Ribs down its back, a pack of works behind it, and the lamp itself held out at the middle on three legs.
      for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); for (let j = 0; j + 1 < bowl.length; j++) { const [x0, r0] = bowl[j]!, [x1, r1] = bowl[j + 1]!; k.tube("metal", [x0 - 0.7, c * (r0 + 0.4), s * (r0 + 0.4)], [x1 - 0.7, c * (r1 + 0.4), s * (r1 + 0.4)], 0.24, 0.24, 6); } }
      k.block("dark", -3, 0, 0, 4.6, 5, 4.4, 0.4); for (let i = 0; i < 5; i++) k.block("metal", -3.8 + i * 0.7, 0, 0, 0.25, 5.8, 5.2); hose(k, [-4.6, 1, 0], [-3, -7, 0], 0.4, 1.4);
      for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2 + 0.52; k.tube("dark", [3.6, Math.cos(a) * 9.4, Math.sin(a) * 9.4], [6.2, 0, 0], 0.28, 0.28, 6); } k.lathe("dark", [6, 0, 0], AX, [[-0.6, 0], [-0.6, 1.7], [0.8, 1.7], [1.5, 0]], 20);
    },
    glass: [1.5, 0.66],
  },
};

/** How a lamp throws: half its spread (radians), how bright its shaft is, how fast that thins out, and its colour. */
export const THROW: { readonly [K in LampSeat["kind"]]: { spread: number; shaft: number; thin: number; tint: number; lights: number; /** How far each turns out from the rest, so that four of them make four pools and not one. */ fan: number } } = {
  beam: { spread: 0.011, shaft: 0.2, thin: 0.7, tint: 0xffc07a, lights: 5, fan: 0 }, bowl: { spread: 0.24, shaft: 0.13, thin: 6, tint: 0xcfe1ff, lights: 0.55, fan: 0.17 },
};
const SHAFT_VERT = `uniform float uLen, uTan, uR; varying float vD, vR; varying vec3 vN, vP, vA;
void main() { vD = position.x; float r = uR + uTan * uLen * vD; vR = r * length(modelViewMatrix[0].xyz); vec3 p = vec3(uLen * vD, position.yz * r); vec4 q = modelViewMatrix * vec4(p, 1.0); vN = normalMatrix * normalize(vec3(-uTan, position.yz)); vP = q.xyz; vA = normalize(normalMatrix * vec3(1.0, 0.0, 0.0)); gl_Position = projectionMatrix * q; }`;
// Thickest where the eye looks through its middle, nothing at its edge, so it has no outline. A narrow one (`uFine`) looked along and not across has more of itself in the way, so it is brighter; and close to the eye it thins away: a lens it crosses is not blinded by the haze next to it.
const SHAFT_FRAG = `uniform vec3 uTint; uniform float uK, uThin, uEnd, uFine; varying float vD, vR; varying vec3 vN, vP, vA;
void main() { vec3 eye = normalize(vP); float along = max(length(cross(eye, normalize(vA))), 0.04), face = abs(dot(normalize(vN), eye)), f = mix(face, min(1.0, face / along), uFine), end = (1.0 - uEnd * smoothstep(0.45, 1.0, vD)) * mix(1.0, smoothstep(0.4, 5.0, length(vP) / vR), uFine); gl_FragColor = vec4(uTint * uK * (pow(f, 2.4) + 1.6 * pow(f, 26.0)) * mix(1.0, min(2.0, 1.0 / along), uFine) * end / (1.0 + uThin * vD * (1.0 + uThin * vD)), 1.0); }`;
const cone = () => { const n = 48, m = 24, at: number[] = [], ix: number[] = []; for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) { const a = (i / n) * Math.PI * 2; at.push((j / m) ** 2, Math.cos(a), Math.sin(a)); if (i < n && j < m) { const o = j * (n + 1) + i; ix.push(o, o + 1, o + n + 1, o + 1, o + n + 2, o + n + 1); } } const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3)); g.setIndex(ix); return g; };

const made = new Map<string, { foot: THREE.BufferGeometry; head: THREE.BufferGeometry; arms: THREE.BufferGeometry }>();
function partsOf({ kind, r }: LampSeat) {
  const key = `${kind}-${r}`, had = made.get(key); if (had) return had;
  const lay = (draw: (k: Kit) => void) => { const k = new Kit(23, lean() ? 1 : 2); k.unit = r / 10; draw(k); return k.geometry().get("solid")!; }, p = PARTS[kind], one = { foot: lay(p.foot), head: lay(p.head), arms: lay(p.arms) };
  made.set(key, one); return one;
}

type One = { seat: LampSeat; base: THREE.Object3D; head: THREE.Object3D; arms: THREE.Object3D; glass: THREE.Color; shaft: { uK: { value: number }; uLen: { value: number }; uEnd: { value: number } }; light: THREE.SpotLight; beam: THREE.Object3D };
/** A ship's searchlights, to be hung in her own frame (metres). `at` turns them and lights them, for one frame. */
export class Searchlights {
  readonly root = new THREE.Group(); private all: readonly One[]; private to = new THREE.Vector3();
  constructor(seats: readonly LampSeat[], side: Side) {
    const metal = gunMetal(side); this.root.name = "searchlights";
    this.all = seats.map((seat) => {
      const { r, kind } = seat, geo = partsOf(seat), t = THROW[kind], tint = new THREE.Color(t.tint), [gx, gr] = PARTS[kind].glass, s = r / 10;
      const base = new THREE.Group(), head = new THREE.Group(), arms = new THREE.Group(), solid = (g: THREE.BufferGeometry) => { const m = new THREE.Mesh(g, metal); m.scale.setScalar(s); m.castShadow = m.receiveShadow = true; return m; };
      base.position.set(seat.x, seat.y, seat.z); base.rotation.x = seat.up > 0 ? 0 : Math.PI; arms.position.set(kind === "bowl" ? -2.6 * s : 0, tiltOf[kind] * s, 0); base.add(solid(geo.foot), head); head.add(solid(geo.head), arms); arms.add(solid(geo.arms));
      const glass = new THREE.MeshBasicMaterial({ color: tint.clone(), toneMapped: false }), disc = new THREE.Mesh(new THREE.CircleGeometry(r * gr, 40).rotateY(Math.PI / 2), glass); disc.position.x = gx * s; arms.add(disc);
      const uniforms = { uK: { value: 0 }, uLen: { value: 1 }, uTan: { value: Math.tan(t.spread) }, uR: { value: r * gr }, uThin: { value: t.thin }, uEnd: { value: kind === "beam" ? 0 : 1 }, uFine: { value: kind === "beam" ? 1 : 0 }, uTint: { value: tint } };
      const shaft = new THREE.Mesh(cone(), new THREE.ShaderMaterial({ uniforms, vertexShader: SHAFT_VERT, fragmentShader: SHAFT_FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })); shaft.frustumCulled = false; shaft.renderOrder = 3; shaft.position.x = gx * s; shaft.name = "shaft"; arms.add(shaft);
      const light = new THREE.SpotLight(t.tint, 0, 0, t.spread * 1.15, kind === "beam" ? 0.35 : 0.9, 0); light.position.x = gx * s; light.target.position.x = gx * s + 10; arms.add(light, light.target);
      this.root.add(base); return { seat, base, head, arms, glass: glass.color, shaft: uniforms, light, beam: shaft };
    });
  }
  get lights(): readonly THREE.SpotLight[] { return this.all.map((o) => o.light); }
  /** Each hung on the piece of the hull it stands on, by how far along her it is; no `on`, and all come back to `root`. */
  bolt(on?: (x: number) => THREE.Object3D) { for (const { seat, base } of this.all) { const to = on?.(seat.x) ?? this.root; if (base.parent !== to) to.add(base); } }
  /** `aim`: what each looks at, in the ship's frame (the last one serves for the rest); none, and it lies where it was. `k`: how brightly they burn, 0 to 1. `reach`: how long a shaft is when what it looks at is nearer than that. */
  at(k: number, aim: readonly (readonly [number, number, number])[] = [], reach = 0) {
    this.all.forEach((o, i) => {
      const a = aim[Math.min(i, aim.length - 1)], { seat } = o, t = THROW[seat.kind];
      if (a) { const d = this.to.set(a[0] - seat.x, (a[1] - seat.y) * seat.up - (tiltOf[seat.kind] * seat.r) / 10, (a[2] - seat.z) * seat.up); o.head.rotation.y = Math.atan2(-d.z, d.x) - t.fan * Math.sign(seat.z) * seat.up; o.arms.rotation.z = Math.atan2(d.y, Math.hypot(d.x, d.z)) + t.fan * 0.8; const far = d.length(); o.shaft.uLen.value = Math.max(reach, far);
        // One that goes on past what it lights dies away in the dark; one that stops at a hull is still bright there.
        o.shaft.uEnd.value = seat.kind === "bowl" || reach > far * 1.05 ? 1 : 0; }
      o.glass.set(t.tint).multiplyScalar(0.03 + k * (seat.kind === "beam" ? 7 : 5)); o.shaft.uK.value = t.shaft * k; o.light.intensity = t.lights * k;
      // Out is out: a light at nothing still costs every surface in sight, and a fleet's worth of them was most of a frame.
      o.light.visible = o.beam.visible = k > 0;
    });
  }
}

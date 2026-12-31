// The small craft's studio: `craft.html`, then `window.craft.still([{ id }], shot, behind)` takes a picture of one idea or several
// under the study's camera, in the film ships' own paint, with an approved big ship behind them at her true size.
// `craft.black(id)` is a craft's outline, small. Nothing in the game loads this.
import * as THREE from "three";
import { filmShip } from "../src/cinema/ships/index.ts";
import { HINGE, gun } from "../src/cinema/ships/guns.ts";
import { Kit } from "../src/cinema/ships/kit.ts";
import type { FilmKind, Works } from "../src/cinema/ships/specs.ts";
import { type Skin, coats, gunSkin } from "../src/cinema/ships/surface.ts";
import type { Side } from "../src/names.ts";
import type { Fire, Idea } from "./craft-parts.ts";
import { NAVY_IDEAS } from "./craft-navy.ts";
import { RIM_IDEAS } from "./craft-rim.ts";
import { RIM_ASKED } from "./craft-asked.ts";
import { Camera } from "./paint.ts";

const canvas = document.getElementById("stage") as HTMLCanvasElement, camera = new Camera(canvas), IDEAS: readonly Idea[] = [...NAVY_IDEAS, ...RIM_IDEAS, ...RIM_ASKED];
const v = (a: readonly number[]) => new THREE.Vector3(a[0], a[1], a[2]);

const skins: { u: Skin; of: THREE.Object3D }[] = [];
/** A hull's skin, unhurt and running. */
function skinFor(of: THREE.Object3D, length: number, side: Side, drive: number): Skin {
  const u: Skin = { uT: { value: 3 }, uToHull: { value: new THREE.Matrix4() }, uKeep: { value: new THREE.Vector2(-1e9, 1e9) }, uBroke: { value: 1e9 }, uPower: { value: 1 }, uDrive: { value: drive }, uWound: { value: Array.from({ length: 28 }, () => new THREE.Vector4()) }, uWoundAt: { value: Array.from({ length: 28 }, () => 1e9) }, uLen: { value: length }, uWindow: { value: new THREE.Color(side === "navy" ? 0xffe2b4 : 0xffb060) } };
  skins.push({ u, of }); return u;
}
const GLASS = new THREE.MeshPhysicalMaterial({ color: 0x0b1210, roughness: 0.06, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.03, side: THREE.DoubleSide, envMapIntensity: 4, transparent: true, opacity: 0.66, depthWrite: false });

/** One of the big ships' guns: on its foot, turned and tilted. */
function mounted(works: Works, size: number, side: Side, yaw = 0, pitch = 0): THREE.Group {
  const g = gun(works, size), m = gunSkin(side).material, lay = (b: THREE.BufferGeometry) => { const o = new THREE.Mesh(b, m); o.castShadow = o.receiveShadow = true; return o; }, root = new THREE.Group(), head = new THREE.Group(), arms = new THREE.Group();
  root.add(lay(g.foot), head); root.scale.setScalar(size); head.rotation.y = yaw; if (g.head) head.add(lay(g.head)); arms.position.y = HINGE[works]; arms.rotation.z = pitch; if (g.arms) arms.add(lay(g.arms)); if (g.slide) arms.add(lay(g.slide)); head.add(arms);
  if (g.leaf) for (const s of [1, -1]) { const h = new THREE.Group(); h.position.set(0, 18, s * 60); h.rotation.y = s > 0 ? 0 : Math.PI; h.add(lay(g.leaf)); root.add(h); }
  return root;
}

/** Fire, `long` radii of it: blue for the navy; orange inside a thin blue skin for a stolen engine fed too much. */
function plume([x, y, z, r]: Fire, side: Side, long: number): THREE.Object3D {
  const g = new THREE.Group(), cone = (r0: number, l: number, hex: number, power: number, soft: number) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r0 * 0.12, r0, l, 48, 24, true).translate(0, l / 2, 0), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, uniforms: { c: { value: new THREE.Color(hex) }, p: { value: power }, s: { value: soft } },
      vertexShader: "varying float t; varying vec3 n, e; void main(){ t = uv.y; vec4 w = modelViewMatrix * vec4(position, 1.); n = normalize(normalMatrix * normal); e = normalize(-w.xyz); gl_Position = projectionMatrix * w; }",
      fragmentShader: "uniform vec3 c; uniform float p, s; varying float t; varying vec3 n, e; void main(){ float u = clamp(1. - t, 0., 1.), f = pow(clamp(abs(dot(normalize(n), normalize(e))), 0., 1.), s), beat = .86 + .14 * cos(t * 30.) * u; gl_FragColor = vec4(c * p * f * beat * pow(u, 1.7) * smoothstep(0., .03, t), 0.); }" }));
    m.rotation.z = Math.PI / 2; m.position.set(x, y, z); g.add(m); };
  if (side === "navy") { cone(r * 0.94, r * long * 1.1, 0x5aa4ff, 1.5, 1.6); cone(r * 0.6, r * long * 0.6, 0xd6ecff, 2.6, 1.4); }
  else { cone(r * 1.02, r * long * 0.62, 0x3f8cff, 1.5, 0.9); cone(r * 0.74, r * long * 1.2, 0xff7a1e, 3, 1.5); cone(r * 0.46, r * long * 0.6, 0xffd9a0, 3.4, 1.4); }
  const l = new THREE.PointLight(side === "navy" ? 0x8cc4ff : 0xff8a3a, side === "navy" ? 900 : 1500, 0, 2); l.position.set(x - r * 1.4, y, z); g.add(l);
  return g;
}

const made = new Map<string, THREE.Group>();
/** An idea in the round, ten units to the metre. */
function craft(id: string, burn = 5): THREE.Group {
  const key = id + burn, had = made.get(key); if (had) return had;
  const i = IDEAS.find((x) => x.id === id); if (!i) throw new Error(`no such craft: ${id}`);
  const k = new Kit(41, 2), g = new THREE.Group(), u = skinFor(g, 200, i.side, burn ? 0.75 : 0.02); k.seamless = i.side === "rim"; i.draw(k);
  const of = coats(u, i.side, Array.from({ length: 32 }, () => new THREE.Vector4()));
  for (const [c, geo] of k.geometry()) { const m = new THREE.Mesh(geo, c === "bay" ? GLASS : of(c)); m.castShadow = c === "solid"; m.receiveShadow = c === "solid" || c === "sign" || c === "mark"; if (c === "lamp") m.frustumCulled = false; g.add(m); }
  for (const s of i.guns ?? []) { const m = mounted(s.works, s.size, i.side, s.yaw, s.pitch); m.position.set(...s.at); if (s.under) m.rotation.x = Math.PI; g.add(m); }
  if (burn) for (const f of i.fires) g.add(plume(f, i.side, burn));
  made.set(key, g); return g;
}

const big = new Map<FilmKind, THREE.Group>();
/** An approved ship in metres, guns and all. */
async function ship(kind: FilmKind): Promise<THREE.Group> {
  const had = big.get(kind); if (had) return had;
  const s = await filmShip(kind); if (!s) throw new Error(`no film ship: ${kind}`);
  const g = new THREE.Group(), side: Side = kind === "dreadnought" || kind === "destroyer" ? "navy" : "rim", copy = (s.model as THREE.LOD).levels[0]!.object.clone(); s.dress(copy, skinFor(g, s.size.length, side, 0.5)); g.add(copy);
  // Her guns, each let down on her deck where it stands.
  const ray = new THREE.Raycaster(); s.deck.updateMatrixWorld();
  for (const { works, x, z, belly, size, alone, fixed } of s.guns.seats) { if (fixed !== undefined) continue; for (const at of alone || !z ? [z] : [z, -z]) {
    const up = belly ? -1 : 1; ray.set(new THREE.Vector3(x, up * 4000, at), new THREE.Vector3(0, -up, 0)); const hit = ray.intersectObject(s.deck)[0]; if (!hit) continue;
    const m = mounted(works, size ?? s.guns.size, side); m.position.copy(hit.point); if (belly) m.rotation.x = Math.PI; g.add(m); } }
  for (const n of s.nozzles) g.add(plume([n.x, n.y, n.z, n.r], n.forced ? "rim" : side, 5));
  big.set(kind, g); return g;
}

let air: THREE.Texture | null = null;
/** What polished things mirror: a dark sky, brighter toward the sun, with a planet's light low on one side. */
function sky(sun: THREE.Vector3, fill: THREE.Vector3): THREE.Texture {
  if (air) return air;
  const { gl } = camera, s = new THREE.Scene(), p = new THREE.PMREMGenerator(gl);
  s.add(new THREE.Mesh(new THREE.SphereGeometry(50, 64, 32), new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: { a: { value: sun.clone().normalize() }, b: { value: fill.clone().normalize() } }, vertexShader: "varying vec3 d; void main(){ d = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
    fragmentShader: "uniform vec3 a, b; varying vec3 d; void main(){ vec3 n = normalize(d); float s = max(0., dot(n, a)), f = dot(n, b); vec3 c = vec3(.018, .023, .034) + vec3(1., .9, .74) * (pow(s, 5.) * .22 + pow(s, 60.) * 3.) + vec3(.20, .34, .56) * smoothstep(.55, .85, f) * .8 + vec3(.05, .07, .1) * smoothstep(-.2, 1., n.y); gl_FragColor = vec4(c, 1.); }" })));
  air = p.fromScene(s, 0.01).texture; return air;
}

export type Ask = { from: number[]; at: number[]; fov?: number; sun?: number[]; fill?: number[]; reach?: number; frames?: number; exposure?: number; bloom?: number; w?: number; h?: number; sky?: "dusk" | "none"; world?: [number, number, number, number]; sunPower?: number; fillPower?: number };
type Put = { id: string; at?: number[]; turn?: number[]; burn?: number };
type Behind = { kind: FilmKind; at: number[]; turn?: number[]; near?: number };

async function still(put: Put[], a: Ask, behind: Behind | null = null, host: FilmKind | null = null) {
  const t0 = performance.now(), { from, at, sun = [0.36, 0.66, 0.66], fill = [0.2, -0.6, 0.75], reach = 150, w = 1920, h = 1200, fov = 30, frames = 72, ...rest } = a, scene = new THREE.Scene(), S = v(sun), F = v(fill), env = sky(S, F);
  const place = (o: THREE.Object3D, p: number[] = [0, 0, 0], turn: number[] = [0, 0, 0], k = 1) => { const g = new THREE.Group(); g.add(o); g.position.copy(v(p)); g.rotation.set(turn[0]!, turn[1]!, turn[2]!, "YXZ"); g.scale.setScalar(k); return g; };
  for (const p of put) scene.add(place(craft(p.id, p.burn).clone(), p.at, p.turn)); if (host) scene.add(place(await ship(host), [0, 0, 0], [0, 0, 0], 10)); scene.environment = env; scene.environmentIntensity = 0.9;
  // The far ship is in metres; the craft is in tenths of one, and so is the camera: she is drawn ten times over.
  let far: THREE.Scene | null = null; if (behind) { far = new THREE.Scene(); far.add(place(await ship(behind.kind), behind.at.map((x) => x * 10), behind.turn, 10)); far.environment = env; far.environmentIntensity = 0.9; }
  for (const s of [scene, far]) s?.updateMatrixWorld(true); for (const { u, of } of skins) if (of.parent) u.uToHull.value.copy(of.matrixWorld).invert();
  await camera.take(scene, { fillPower: 0.75, sunPower: 6.4, ...rest, fov, frames, reach, from: v(from), at: v(at), sun: S, fill: F, focus: v(at) }, w, h, far && behind ? { scene: far, focus: v(behind.at).multiplyScalar(10), reach: behind.kind === "dreadnought" ? 22000 : 8000, near: behind.near ?? 400 } : undefined);
  let tris = 0; scene.traverse((o) => { if (o instanceof THREE.Mesh) tris += (o.geometry.index ?? o.geometry.getAttribute("position")).count / 3; });
  const b = new THREE.Box3(); for (const p of put) { const o = craft(p.id, p.burn); for (const m of o.children) if (m instanceof THREE.Mesh) b.expandByObject(m); } return { ms: Math.round(performance.now() - t0), tris: Math.round(tris), box: [b.min, b.max].map((p) => p.toArray().map(Math.round)) };
}
/** A craft in one flat colour on nothing, from "top", "side" or "front", `span` units across the picture. */
function black(id: string, view: "top" | "side" | "front", w: number, h: number, span = 260, hex = 0xe8edf2) {
  const scene = new THREE.Scene(), gl = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }), g = craft(id, 0), was = g.parent; scene.overrideMaterial = new THREE.MeshBasicMaterial({ color: hex, side: THREE.DoubleSide }); scene.add(g);
  const cam = new THREE.OrthographicCamera(-span / 2, span / 2, (span * h) / w / 2, (-span * h) / w / 2, 1, 2000), d = { side: [0, 0, 1], top: [0, 1, 0], front: [1, 0, 0] }[view]; cam.position.set(d[0]! * 900, d[1]! * 900, d[2]! * 900); if (view === "top") cam.up.set(0, 0, -1); cam.lookAt(0, 0, 0);
  gl.setPixelRatio(1); gl.setSize(w, h, false); gl.render(scene, cam); const url = gl.domElement.toDataURL("image/png"); gl.dispose(); gl.forceContextLoss(); if (was) was.add(g); return url;
}

const pic = async (url: string) => { const i = new Image(); i.src = url; await i.decode(); return i; };
/** Labels on the picture just taken, and, given a craft, how she reads when she is small: from above, the side and the front. */
async function sheet(labels: { text: string; x: number; y: number; size?: number; centre?: boolean }[], small?: string) {
  const main = await pic(canvas.toDataURL("image/png")), c = document.createElement("canvas"), g = c.getContext("2d")!, { width: w, height: h } = main, k = w / 1920; c.width = w; c.height = h; g.drawImage(main, 0, 0);
  if (small) for (const [i, view] of (["top", "side", "front"] as const).entries()) g.drawImage(await pic(black(small, view, 190, 140, 260)), (40 + i * 200) * k, h - 170 * k, 190 * k, 140 * k);
  for (const l of labels) { g.font = `${l.size ?? 26}px ui-monospace, Menlo, monospace`; g.textAlign = l.centre ? "center" : "left"; g.fillStyle = "#eef3f8"; g.fillText(l.text, l.x, l.y); }
  return c.toDataURL("image/png");
}

const studio = { still, black, sheet, png: () => canvas.toDataURL("image/png"), ideas: IDEAS.map(({ id, name }) => ({ id, name })) };
declare global { interface Window { craft: typeof studio } }
window.craft = studio;

// Qollab Studio's gear in three.js, for the gear room and every studio's gear wall. The amps, the cab, the pedals, Q Split,
// Q Bucket and the guitar are the shared gear models (@rustybuns/models/gear, what Sound Guy Simulator rigs): the amp
// head and the cab in Q Amp's clear acrylic, with tubes that glow with what each stage does and cones that push, and
// each pedal a stompbox in its colour. The loop machines, a bench board's clear box, the desk, the wall rack, the
// pedal wall and the sound wall's case and modules (each panel labelled as its drill template is) are drawn here. Each model is built at its STUDIO_GEAR size, its own frame as room.ts has it (bottom
// centre at the origin, front +z), and the jack rings and knob caps go where room.ts aims.
import * as THREE from "three";
import { GEAR_SIZES, gear, gearLook, type GearId, type GearLook, type StompFinish, stompbox, stompKnob, stompLook, stompReflections } from "@rustybuns/models/gear";

const isModel = (id: string | undefined): id is GearId => !!id && Object.hasOwn(GEAR_SIZES, id);
import type { Face, GearDef, Vec3 } from "./room.ts";
import { PEDAL_WALL, RACK } from "./room.ts";
import { CASE } from "./frame.ts";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { metreUV, surface } from "../studio/look.ts";

export interface GearModel {
  group: THREE.Group;
  /** Each knob's mesh by name, turned by `turnKnob`. */
  knobs: Map<string, { mesh: THREE.Object3D; face: Face }>;
  /** Each jack's ring by name, lit when you look at it. */
  jacks: Map<string, THREE.Mesh>;
  /** The amp's tubes, first stage first, and the cab's cones. */
  tubes: THREE.Mesh[];
  cones: THREE.Mesh[];
}

const NORMAL: Record<Face, Vec3> = { front: [0, 0, 1], back: [0, 0, -1], left: [-1, 0, 0], right: [1, 0, 0], top: [0, 1, 0] };
const acrylic = () => new THREE.MeshPhysicalMaterial({ color: 0xdfeaf2, transparent: true, opacity: 0.18, roughness: 0.05, metalness: 0, depthWrite: false, side: THREE.DoubleSide });
const edges = (geo: THREE.BufferGeometry, color = 0xcfe3f0) => new THREE.LineSegments(new THREE.EdgesGeometry(geo), new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.7 }));
const mat = (color: number, metal = 0.2, rough = 0.6) => new THREE.MeshStandardMaterial({ color, metalness: metal, roughness: rough });
const PEDAL_COLOR: Record<string, number> = {
  drive: 0x3a8f5c, fuzz: 0xc4612f, dist: 0xd8b13a, comp: 0x3b6fb3, phase: 0x7c4fb8, vibe: 0x2aa6a0,
  trem: 0xd36aa0, wah: 0x232427, autowah: 0x9cc43a, octave: 0x9c1f2c, germ: 0xcbbd9f, boost: 0xd8cfb4, ring: 0x5462d0, sustain: 0xa9aeb6, grit: 0xb5502a, echo: 0x2f8f8a,
};
const MACHINE_COLOR: Record<string, number> = { tape: 0x8c6a45, spring: 0x45505c, bbd: 0x7d4d9e };
/** How each pedal is painted (powder coat unless named): the fuzzes in metal flake, the compressors and the sustainer in
 * hammertone, the clean boosts in gloss enamel. */
const PEDAL_FINISH: Record<string, StompFinish> = { fuzz: "sparkle", octave: "sparkle", ring: "sparkle", comp: "hammer", sustain: "hammer", grit: "hammer", echo: "sparkle", boost: "gloss", germ: "gloss", vibe: "gloss" };

/** A shared model stretched to `size` (its bounds to the box room.ts handles), bottom centre at the origin, with its
 * `hide` slots' meshes left off (an amp's own knobs, where this amp puts its own). */
function shared(model: THREE.Group, [w, h, d]: Vec3, hide: string[] = []): THREE.Group {
  for (const c of [...model.children]) if (hide.some((slot) => c.name.endsWith(`-${slot}`))) model.remove(c);
  const b = new THREE.Box3().setFromObject(model), s = b.getSize(new THREE.Vector3()), c = b.getCenter(new THREE.Vector3());
  model.scale.set(w / s.x, h / s.y, d / s.z);
  model.position.set(-c.x * model.scale.x, -b.min.y * model.scale.y, -c.z * model.scale.z);
  const g = new THREE.Group();
  g.add(model);
  return g;
}

/** The shared look with Q Amp's clear acrylic for the shell and a see-through grille, so the tubes and cones show. */
function clear(): GearLook {
  const look = gearLook();
  look.tolex = acrylic();
  look.grille = new THREE.MeshStandardMaterial({ color: 0x2c2e31, metalness: 0.5, roughness: 0.6, transparent: true, opacity: 0.35, depthWrite: false });
  return look;
}

function box(w: number, h: number, d: number, m: THREE.Material, y = h / 2) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  mesh.position.y = y;
  return mesh;
}

/** A cylinder whose axis points out of `face`, centred at `at`. */
function onFace(radius: number, length: number, face: Face, at: Vec3, m: THREE.Material, seg = 20) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, length, seg), m);
  const n = NORMAL[face];
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...n));
  mesh.position.set(at[0], at[1], at[2]);
  return mesh;
}

/** Hardware for a pedal's jacks: nickel and chrome giving back the bench's softboxes, the hole near black. */
const JACK = { washer: new THREE.MeshStandardMaterial({ color: 0xc4c7cb, metalness: 1, roughness: 0.3, envMap: stompReflections() }), nut: new THREE.MeshStandardMaterial({ color: 0xeef0f3, metalness: 1, roughness: 0.1, envMap: stompReflections() }), hole: new THREE.MeshStandardMaterial({ color: 0x050505, roughness: 0.9 }) };
/** A quarter-inch jack on a pedal's `face` at `at`, standing 8 mm out: a washer, a hex nut, the threaded sleeve in
 * `sleeve` (returned: the part that glows) and the dark hole down it. */
function quarterInch(group: THREE.Group, face: Face, at: Vec3, sleeve: THREE.MeshStandardMaterial): THREE.Mesh {
  const n = NORMAL[face], out = (k: number): Vec3 => [at[0] + n[0] * k, at[1] + n[1] * k, at[2] + n[2] * k];
  sleeve.color.set(0xc4c7cb); sleeve.metalness = 1; sleeve.roughness = 0.22; sleeve.envMap = stompReflections();
  const ring = onFace(0.0052, 0.0042, face, out(0.0057), sleeve, 16);
  group.add(onFace(0.0076, 0.0022, face, out(-0.0001), JACK.washer, 18), onFace(0.0068, 0.0026, face, out(0.0023), JACK.nut, 6), ring, onFace(0.0033, 0.0044, face, out(0.006), JACK.hole, 12));
  return ring;
}

/** An amp's or a module's knob: a black cap with a white pointer toward +z, its foot at the origin. */
const POINTER = new THREE.MeshBasicMaterial({ color: 0xf4f1ea });
function plainKnob(): THREE.Group {
  const cap = new THREE.Group();
  const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.016, 0.018, 18), mat(0x111214, 0.2, 0.5));
  knob.position.y = 0.009;
  const pointer = new THREE.Mesh(new THREE.BoxGeometry(0.003, 0.004, 0.013), POINTER);
  pointer.position.set(0, 0.019, 0.006);
  cap.add(knob, pointer);
  return cap;
}

/** A pedal's name screen-printed across its lid, `w` wide, in ink that stands off its paint: dark on a pale coat,
 * cream on a dark one (none without a DOM). Lies flat, reading from the front. */
function nameDecal(name: string, paint: THREE.Material, w: number): THREE.Mesh | null {
  if (typeof document === "undefined") return null;
  const c = document.createElement("canvas");
  c.width = 512; c.height = 112;
  const g = c.getContext("2d");
  if (!g) return null;
  const col = paint instanceof THREE.MeshStandardMaterial ? paint.color : new THREE.Color(0x777777);
  const pale = col.r * 0.3 + col.g * 0.59 + col.b * 0.11 > 0.32; // linear light: about mid grey in sRGB
  g.fillStyle = pale ? "#16171a" : "#f2ede0";
  g.font = "italic 800 78px 'Russo One', 'Exo 2', 'Arial Black', sans-serif";
  g.textAlign = "center"; g.textBaseline = "middle";
  g.fillText(name.toUpperCase(), 256, 54, 490);
  g.fillRect(40, 100, 432, 5);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  const decal = new THREE.Mesh(new THREE.PlaneGeometry(w, (w * 112) / 512).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: 0.45, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
  decal.name = "name-print";
  return decal;
}

/** A knob turned to `v` (0 to 1): seven o'clock to five o'clock, as on Q Amp's panel. */
export function turnKnob(k: { mesh: THREE.Object3D; face: Face }, v: number) {
  const a = (-135 + v * 270) * (Math.PI / 180);
  k.mesh.rotation.set(0, 0, 0);
  k.mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...NORMAL[k.face]));
  k.mesh.rotateY(-a);
}

/** Each module's panel, drawn once: brushed aluminium, its name across the top, each jack's and knob's label above it. */
const PANELS = new Map<string, THREE.Texture>();
function panelFace(g: GearDef): THREE.Texture {
  const had = PANELS.get(g.id);
  if (had) return had;
  const px = 4000, [w, h] = g.size, c = document.createElement("canvas");
  c.width = Math.round(w * px); c.height = Math.round(h * px);
  const x = c.getContext("2d");
  if (x) {
    const grad = x.createLinearGradient(0, 0, c.width, 0);
    grad.addColorStop(0, "#c9ccd1"); grad.addColorStop(0.5, "#e4e6e9"); grad.addColorStop(1, "#c3c6cb");
    x.fillStyle = grad; x.fillRect(0, 0, c.width, c.height);
    x.fillStyle = "#1d1f23"; x.textAlign = "center";
    x.font = `600 ${Math.round(px * 0.0045)}px "Exo 2", sans-serif`;
    x.fillText(g.name.toUpperCase(), c.width / 2, px * 0.012);
    x.font = `500 ${Math.round(px * 0.0026)}px "Exo 2", sans-serif`;
    const at = (p: Vec3, up: number) => [(p[0] + w / 2) * px, (h - p[1] - up) * px] as const;
    for (const k of g.knobs) { const [cx, cy] = at(k.at, 0.0085); x.fillText(k.label.toUpperCase(), cx, cy); }
    for (const j of g.jacks) {
      const [cx, cy] = at(j.at, 0.0072);
      x.fillStyle = j.dir === "out" ? "#b8442f" : "#1d1f23";
      x.fillText((j.label ?? j.name).toUpperCase(), cx, cy);
    }
    x.fillStyle = "#1d1f23";
    for (const y of [0.003, h - 0.003]) for (const sx of [0.0075, ...(w > 0.045 ? [w - 0.0075] : [])]) { x.beginPath(); x.arc(sx * px, y * px, px * 0.0016, 0, Math.PI * 2); x.fill(); }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  PANELS.set(g.id, t);
  return t;
}

/**
 * FM DAW's desk as a desk people work at: an oiled wooden top on a black steel frame, the patch bay along its back
 * (where room.ts puts the sends and returns), and on it the shared 12-channel mixer, an open laptop, a pair of
 * headphones and a mug, with the mixer's leads over the back edge to the floor and a power strip under it.
 */
function desk(group: THREE.Group, w: number, h: number, d: number) {
  const top = new THREE.Mesh(metreUV(new THREE.BoxGeometry(w, 0.035, d)), surface("wood", "#6a4a32"));
  top.position.y = h - 0.0175;
  const steel = mat(0x17181b, 0.6, 0.45), legH = h - 0.035;
  group.add(top);
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
    const leg = box(0.04, legH, 0.04, steel);
    leg.position.set(x * (w / 2 - 0.045), legH / 2, z * (d / 2 - 0.045));
    group.add(leg);
  }
  for (const z of [-1, 1]) { const rail = box(w - 0.09, 0.05, 0.02, steel, legH - 0.025); rail.position.z = z * (d / 2 - 0.045); group.add(rail); }
  const stretcher = box(w - 0.09, 0.03, 0.02, steel, 0.12);
  stretcher.position.z = -(d / 2 - 0.045);
  const bay = box(w * 0.96, 0.012, 0.12, mat(0x2b2e33, 0.6, 0.4), h + 0.006);
  bay.position.z = -0.2;
  group.add(stretcher, bay);
  // the mixer on the left, its leads out of its back
  const mixer = gear("mixer-small");
  mixer.position.set(-0.25, h, 0.1);
  group.add(mixer);
  // an open laptop on the right, turned a little toward whoever sits there, its screen dimmed
  const laptop = new THREE.Group(), shell = mat(0xa9adb3, 0.8, 0.35);
  laptop.add(box(0.31, 0.014, 0.215, shell, 0.007));
  const keys = box(0.27, 0.002, 0.1, mat(0x1c1d20, 0.1, 0.7), 0.015);
  keys.position.z = -0.03;
  const lid = new THREE.Group();
  lid.position.set(0, 0.014, -0.1075);
  lid.rotation.x = -0.32;
  lid.add(box(0.31, 0.205, 0.008, shell, 0.1025));
  const screen = box(0.285, 0.175, 0.001, new THREE.MeshStandardMaterial({ color: 0x05070a, emissive: 0x5d7488, emissiveIntensity: 0.35, roughness: 0.15 }), 0.105);
  screen.position.z = 0.0045;
  lid.add(screen);
  laptop.add(keys, lid);
  laptop.position.set(0.37, h, 0.06);
  laptop.rotation.y = -0.22;
  // headphones laid flat between them: a band and two cups
  const cans = new THREE.Group(), pad = mat(0x141416, 0.05, 0.85);
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.008, 6, 20, Math.PI), mat(0x222326, 0.3, 0.5));
  band.rotation.x = -Math.PI / 2;
  band.position.y = 0.01;
  cans.add(band);
  for (const x of [-0.08, 0.08]) { const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.045, 0.032, 16), pad); cup.position.set(x, 0.016, 0); cans.add(cup); }
  cans.position.set(0.06, h, 0.02);
  cans.rotation.y = 0.5;
  // a mug, half drunk
  const mug = new THREE.Group(), china = mat(0xd8d2c4, 0, 0.35);
  mug.add(new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.038, 0.095, 18, 1, true), china));
  mug.children[0]!.position.y = 0.0475;
  const coffee = new THREE.Mesh(new THREE.CircleGeometry(0.038, 18), mat(0x2a1a10, 0, 0.2));
  coffee.rotation.x = -Math.PI / 2;
  coffee.position.y = 0.07;
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.025, 0.006, 6, 12), china);
  handle.position.set(0.045, 0.05, 0);
  mug.add(coffee, handle);
  mug.position.set(-0.53, h, 0.2);
  // the leads: out of the mixer's back, over the desk's back edge, down and along the floor toward the wall
  const leads: THREE.BufferGeometry[] = [];
  for (const [i, x] of [-0.36, -0.29, -0.2, -0.12].entries()) {
    const run = new THREE.CatmullRomCurve3([[x, h + 0.04, -0.08], [x - 0.01, h + 0.012, -0.29], [x - 0.02 + i * 0.01, h - 0.05, -d / 2 - 0.03], [x + 0.02, 0.25, -d / 2 - 0.06 - i * 0.015], [x + 0.05 * i, 0.006, -d / 2 - 0.16], [x + 0.1 + i * 0.06, 0.006, -d / 2 - 0.5]].map((p) => new THREE.Vector3(...p)));
    leads.push(new THREE.TubeGeometry(run, 28, 0.0035, 5));
  }
  // the power strip under the desk, its switch lit, and its lead
  const strip = box(0.34, 0.04, 0.06, mat(0x1a1a1c, 0.1, 0.6), 0.02);
  strip.position.set(0.12, 0, -0.12);
  strip.rotation.y = 0.15;
  const lit = box(0.02, 0.012, 0.02, new THREE.MeshStandardMaterial({ color: 0x400806, emissive: 0xff3a20, emissiveIntensity: 0.8 }), 0.045);
  lit.position.set(-0.03, 0, -0.12);
  const power = new THREE.CatmullRomCurve3([[-0.05, 0.02, -0.13], [-0.2, 0.006, -0.18], [-0.35, 0.006, -0.45], [-0.3, 0.006, -0.8]].map((p) => new THREE.Vector3(...p)));
  leads.push(new THREE.TubeGeometry(power, 16, 0.004, 5));
  const merged = mergeGeometries(leads);
  if (merged) group.add(new THREE.Mesh(merged, mat(0x0d0d0f, 0, 0.75)));
  group.add(laptop, cans, mug, strip, lit);
}

export function gearModel(g: GearDef): GearModel {
  const group = new THREE.Group(), [w, h, d] = g.size;
  const m: GearModel = { group, knobs: new Map(), jacks: new Map(), tubes: [], cones: [] };
  if (g.kind === "module") {
    // A Eurorack module: its panel and, behind it, the green board its jacks and pots are soldered to.
    const face = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.002), new THREE.MeshStandardMaterial({ map: panelFace(g), metalness: 0.55, roughness: 0.38 }));
    face.position.set(0, h / 2, d / 2 - 0.001);
    const pcb = box(w * 0.88, h * 0.84, 0.0016, mat(0x1f6b3a, 0.1, 0.7), h / 2);
    pcb.position.z = d / 2 - 0.012;
    group.add(face, pcb);
  } else if (g.kind === "amp") {
    // the shared amp head (@rustybuns/models/gear) in Q Amp's clear shell, its own knobs left off for this amp's
    group.add(shared(gear("amp-head", { look: clear() }), g.size, ["knob"]));
    for (let i = 0; i < 6; i++) {
      const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.07, 14), new THREE.MeshStandardMaterial({ color: 0x40301f, emissive: 0xff7a2e, emissiveIntensity: 0, transparent: true, opacity: 0.85 }));
      tube.position.set(-w / 2 + 0.08 + i * 0.07, 0.14, -0.04);
      group.add(tube);
      m.tubes.push(tube);
    }
  } else if (g.kind === "cab") {
    // the shared 4x12's cabinet cut to this cab's size, clear, behind a see-through grille: the cones push with the output
    group.add(shared(gear("cab-4x12", { look: clear() }), g.size));
    for (const x of [-w / 4, w / 4]) {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.08, 28, 1, true), mat(0x2a2a2c, 0, 0.9));
      cone.rotation.x = -Math.PI / 2;
      cone.position.set(x, h / 2, d / 2 - 0.08);
      group.add(cone);
      m.cones.push(cone);
      group.add(onFace(0.05, 0.05, "back", [x, h / 2, d / 2 - 0.16], mat(0x8a8f96, 0.8, 0.3)));
    }
  } else if (g.circuit === "bench") {
    // A board off the bench in the clear house box: acrylic over a green board, so you see what you drew.
    const shell = new THREE.BoxGeometry(w, h, d), glass = new THREE.Mesh(shell, acrylic()), lines = edges(shell);
    glass.position.y = lines.position.y = h / 2;
    group.add(glass, lines, box(w * 0.84, 0.0016, d * 0.8, mat(0x1f6b3a, 0.1, 0.7), 0.008));
  } else if (g.kind === "pedal" || g.kind === "split" || g.loop === "bbd") {
    // the shared stompbox at this box's size: a pedal in its colour and finish, Q Split hammertone steel, Q Bucket purple flake
    const look = g.kind === "split" ? stompLook(0x9aa1ab, { finish: "hammer" }) : g.loop === "bbd" ? stompLook(MACHINE_COLOR.bbd!, { finish: "sparkle" })
      : stompLook(PEDAL_COLOR[g.circuit ?? ""] ?? 0x777777, { finish: PEDAL_FINISH[g.circuit ?? ""] ?? "powder" });
    group.add(stompbox(g.size, { look, jacks: false })); // its jacks are drawn below, where room.ts puts the cables
    const label = g.kind === "pedal" ? nameDecal(g.name, look.paint, w * 0.75) : null;
    if (label) { label.position.set(0, h - 0.016 + 0.0004, -0.004); group.add(label); }
  } else if (g.kind === "machine") {
    group.add(box(w, h, d, mat(MACHINE_COLOR[g.loop ?? "tape"], 0.4, 0.45)));
    if (g.loop === "tape") {
      // Two reels on the lid.
      for (const x of [-w / 4, w / 4]) group.add(onFace(0.05, 0.01, "top", [x, h + 0.005, -0.02], mat(0x2a2522, 0.3, 0.6)));
    } else if (g.loop === "spring") {
      // The tank's two springs along the lid.
      for (const z of [-0.025, 0.025]) group.add(onFace(0.006, w * 0.8, "right", [0, h + 0.004, z], mat(0xc9ccd1, 0.9, 0.3)));
    }
  } else if (g.kind === "desk") {
    desk(group, w, h, d);
  } else if (g.kind === "pa") {
    // the setup lessons' PA and amp rack: Sound Guy Simulator's own boxes (a condenser's body stands in for the vocal mic)
    const id = g.pa === "mic-dynamic" ? "mic-condenser" : g.pa;
    group.add(shared(gear(isModel(id) ? id : "top-12-powered"), g.size));
  } else {
    // the shared guitar, stood on its end
    group.add(shared(gear("guitar"), g.size));
  }
  // A module's 3.5 mm jacks and 9 mm pots are small beside a quarter-inch jack and a pedal's knob.
  const small = g.kind === "module";
  const stomp = g.circuit !== "bench" && (g.kind === "pedal" || g.kind === "split" || g.loop === "bbd");
  for (const j of g.jacks) {
    const glow = new THREE.MeshStandardMaterial({ color: 0xb8bcc2, metalness: 0.9, roughness: 0.25, emissive: 0xff6b4a, emissiveIntensity: 0 });
    // a pedal's jack is a real quarter-inch one: washer, hex nut, the threaded sleeve (it glows when you look at it), the dark hole
    const ring = stomp ? quarterInch(group, j.face, j.at, glow) : onFace(small ? 0.0042 : 0.011, small ? 0.006 : 0.014, j.face, j.at, glow);
    if (!stomp) group.add(ring);
    m.jacks.set(j.name, ring);
  }
  for (const k of g.knobs) {
    // a pedal's knobs are a pedal's: fluted caps on skirts; the rest keep the plain cap with its pointer
    const cap = stomp ? stompKnob() : plainKnob();
    cap.position.set(k.at[0], k.at[1], k.at[2]);
    // a pedal's lid is 16 mm under its top (the footswitch stands over it): its knobs sit just over the lid on their pots
    if (stomp && k.face === "top") cap.position.y -= 0.014;
    // A small board's pots sit close: their caps shrink to fit side by side.
    if (g.circuit === "bench") cap.scale.setScalar(Math.min(1, w / (g.knobs.length + 1) / 0.034));
    if (small) cap.scale.setScalar(0.42);
    group.add(cap);
    m.knobs.set(k.name, { mesh: cap, face: k.face });
  }
  return m;
}

/** The header card over the pedal wall: what its pedals are, in the house's type (none without a DOM). */
function playCard(): THREE.Texture | null {
  if (typeof document === "undefined") return null;
  const c = document.createElement("canvas");
  c.width = 512; c.height = 96;
  const g = c.getContext("2d");
  if (!g) return null;
  g.fillStyle = "#1d1f22"; g.fillRect(0, 0, 512, 96);
  g.fillStyle = "#ffb46b"; g.font = "700 46px 'Russo One', 'Exo 2', sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
  g.fillText("PICK ONE UP AND PLAY", 256, 50, 480);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/**
 * The pedal wall: the playable pedals' stand. White ledges at each of PEDAL_WALL's heights on two slim uprights, open
 * behind so the pedal room's shelves show through, a warm light strip along each ledge's lip and a card over
 * the top: the one shelf in the room whose pedals you can pick up.
 */
export function pedalWallModel(): THREE.Group {
  const g = new THREE.Group(), d = PEDAL_WALL.x1 - PEDAL_WALL.x0, len = PEDAL_WALL.z1 - PEDAL_WALL.z0, top = PEDAL_WALL.shelves[PEDAL_WALL.shelves.length - 1];
  const steel = surface("steel", "#3d4247"), white = new THREE.MeshStandardMaterial({ color: 0xf6f4ee, roughness: 0.6 });
  const strip = new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xffc98a, emissiveIntensity: 2.2 });
  // two uprights at the back edge, floor to over the top ledge, and a rail at the floor between them
  for (const z of [-len / 2, len / 2]) { const post = box(0.035, top + 0.5, 0.035, steel); post.position.set(-d / 2 + 0.02, 0, z); g.add(post); }
  { const rail = box(0.035, 0.035, len, steel, 0.12); rail.position.x = -d / 2 + 0.02; g.add(rail); }
  for (const y of PEDAL_WALL.shelves) {
    g.add(box(d, 0.022, len, white, y - 0.011));
    const lip = box(0.012, 0.03, len, white, y + 0.004);
    lip.position.x = d / 2 - 0.006;
    const led = box(0.004, 0.008, len - 0.02, strip, y + 0.006);
    led.position.x = d / 2 + 0.002;
    g.add(lip, led);
  }
  const map = playCard();
  if (map) {
    const card = new THREE.Mesh(new THREE.PlaneGeometry(len * 0.62, len * 0.62 * (96 / 512)), new THREE.MeshStandardMaterial({ map, roughness: 0.7, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.35 }));
    card.rotation.y = Math.PI / 2;
    card.position.set(-d / 2 + 0.045, top + 0.38, 0);
    g.add(card);
  }
  g.position.set((PEDAL_WALL.x0 + PEDAL_WALL.x1) / 2, 0, (PEDAL_WALL.z0 + PEDAL_WALL.z1) / 2);
  return g;
}


/**
 * The sound wall's case on its stand: a wooden case open at the front, a pair of rails (top and bottom) for each
 * row the modules screw into, a back panel, and four legs down to the floor.
 */
export function caseModel(): THREE.Group {
  const g = new THREE.Group(), w = CASE.x1 - CASE.x0, d = CASE.z1 - CASE.z0, bottom = CASE.rows[0] - 0.012, wood = mat(0x6b4a2e, 0, 0.75), steel = mat(0xb9bdc3, 0.85, 0.3);
  const tall = CASE.top - bottom, fz = CASE.front - (CASE.z0 + CASE.z1) / 2;
  for (const x of [-w / 2 + 0.006, w / 2 - 0.006]) { const cheek = box(0.012, tall, d, wood, bottom + tall / 2); cheek.position.x = x; g.add(cheek); }
  g.add(box(w, 0.012, d, wood, bottom - 0.006), box(w, 0.012, d, wood, CASE.top + 0.006));
  const back = box(w - 0.024, tall, 0.006, mat(0x1b1c1f, 0.2, 0.8), bottom + tall / 2);
  back.position.z = -d / 2 + 0.003;
  g.add(back);
  for (const r of CASE.rows) for (const y of [r + 0.003, r + 0.1285 - 0.003]) {
    const rail = box(w - 0.024, 0.009, 0.01, steel, y);
    rail.position.z = fz - 0.008;
    g.add(rail);
  }
  for (const x of [-w / 2 + 0.03, w / 2 - 0.03]) for (const z of [-d / 2 + 0.03, d / 2 - 0.03]) {
    const leg = box(0.025, bottom - 0.012, 0.025, mat(0x30343a, 0.7, 0.4));
    leg.position.set(x, 0, z);
    leg.position.y = (bottom - 0.012) / 2;
    g.add(leg);
  }
  g.position.set((CASE.x0 + CASE.x1) / 2, 0, (CASE.z0 + CASE.z1) / 2);
  return g;
}

/** The wall rack: two uprights and a shelf at each of RACK's heights. */
export function rackModel(): THREE.Group {
  const g = new THREE.Group(), w = RACK.x1 - RACK.x0, d = RACK.z1 - RACK.z0, wood = surface("wood", "#6a4f36"), steel = surface("steel", "#2e3236");
  for (const y of RACK.shelves) g.add(box(w, 0.03, d, wood, y - 0.015));
  // four angle-iron posts, braced across the back
  for (const x of [-w / 2, w / 2]) for (const z of [-d / 2 + 0.02, d / 2 - 0.02]) {
    const post = box(0.04, RACK.shelves[RACK.shelves.length - 1] + 0.5, 0.04, steel);
    post.position.set(x, 0, z);
    g.add(post);
  }
  for (const y of RACK.shelves) for (const z of [-d / 2 + 0.02, d / 2 - 0.02]) { const lip = box(w, 0.04, 0.03, steel, y - 0.05); lip.position.z = z; g.add(lip); }
  g.position.set((RACK.x0 + RACK.x1) / 2, 0, (RACK.z0 + RACK.z1) / 2);
  return g;
}

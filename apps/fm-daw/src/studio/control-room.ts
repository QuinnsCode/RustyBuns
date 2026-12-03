// The control room behind the glass (#6878): what makes the strip of floor behind the window a real booth. Either side
// of the window a soffit, a built-in wedge of dark wood from floor to ceiling whose face turns toward the engineer,
// with a big main monitor set flush in it (two woofers and a horn, no maker's name). The booth's side walls and the
// window wall's solid ends are lined in dark wooden boards; a cloth cloud hangs over the console and a bass trap
// stands in each back corner. Seeded, procedural, merged per material (a handful of draw calls). Where the booth is
// comes from booth-ears.ts `boothOf`, which the sound shares.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { mulberry32 } from "@rustybuns/util";
import type { StudioDef } from "./room.ts";
import type { Booth } from "./booth-ears.ts";

export type Surface = (name: string, color?: string) => THREE.Material;
/** A main monitor: where it is and which way it faces (for the probe and the PR's pictures). */
export interface Monitor { at: [number, number, number]; facing: number }

const WALL = 0.06; // half a drawn wall's thickness (main.ts wallPieces(wall, 0.12))
const DARK_WOOD = "#5e3b22", CLOTH = "#463a31";

/** The control room's dressing for `def`, or null when it has no booth. Its monitors in `userData.monitors`. */
export function controlRoom(def: StudioDef, booth: Booth | null, surface: Surface): THREE.Group | null {
  if (!booth) return null;
  const { h } = def.size, g = new THREE.Group(), r = mulberry32(0xb007);
  g.name = "control-room";
  const into = booth.z1 === booth.glass ? -1 : 1; // from the glass into the booth, along z
  const face = booth.glass + into * WALL; // the window wall's booth-side face
  const desk = def.spots.find((s) => s.kind === "desk");
  const ear = desk ? { x: desk.at[0], z: desk.at[1] } : { x: 0, z: face + into * 1.5 };
  const boards: THREE.BufferGeometry[] = [], cloth: THREE.BufferGeometry[] = [], trim: THREE.BufferGeometry[] = [];
  // ---- the window: where the glass is in that wall, and the solid stretches either side ----
  const panes = def.walls.filter((wl) => wl.glass && wl.from[1] === booth.glass && wl.to[1] === booth.glass);
  const gx0 = Math.min(...panes.map((wl) => Math.min(wl.from[0], wl.to[0]))), gx1 = Math.max(...panes.map((wl) => Math.max(wl.from[0], wl.to[0])));
  // ---- boards: vertical tongue-and-groove, 14 cm wide, run along a wall from a to b (x or z), standing proud of it ----
  const run = (along: "x" | "z", a: number, b: number, at: number, normal: number, y0 = 0, y1 = h) => {
    const n = Math.max(1, Math.round(Math.abs(b - a) / 0.14)), step = (b - a) / n, wide = Math.abs(step) - 0.005;
    for (let i = 0; i < n; i++) {
      const c = a + step * (i + 0.5), proud = 0.009 + r() * 0.002, geo = new THREE.BoxGeometry(along === "x" ? wide : 0.018, y1 - y0, along === "x" ? 0.018 : wide);
      geo.translate(along === "x" ? c : at + normal * proud, (y0 + y1) / 2, along === "x" ? at + normal * proud : c);
      boards.push(geo);
    }
  };
  const back = booth.z0 === booth.glass ? booth.z1 : booth.z0, zLo = Math.min(face, back), zHi = Math.max(face, back);
  run("z", zLo + 0.02, zHi - 0.02, booth.x0 + WALL, 1);
  run("z", zLo + 0.02, zHi - 0.02, booth.x1 - WALL, -1);
  // the window wall's solid ends, on the booth's side (a doorway in one keeps its gap)
  for (const wl of def.walls.filter((x) => !x.glass && x.from[1] === booth.glass && x.to[1] === booth.glass)) {
    const lo = Math.min(wl.from[0], wl.to[0]), hi = Math.max(wl.from[0], wl.to[0]);
    let at = lo;
    for (const [ga, gb] of [...(wl.gaps ?? [])].sort((p, q) => p[0] - q[0])) { if (lo + ga > at + 0.1) run("x", at, lo + ga, face, into); at = lo + gb; }
    if (hi > at + 0.1) run("x", at, hi, face, into);
  }
  // ---- the soffits: a wedge from floor to ceiling beside each end of the window, deeper at its outer end ----
  const monitors: Monitor[] = [];
  const grille = surface("plastic", "#0b0b0c"), cone = surface("rubber", "#151515"), metal = surface("metal", "#3c3f44");
  for (const side of [-1, 1] as const) {
    const inner = side < 0 ? gx0 - 0.02 : gx1 + 0.02, outer = inner + side * 1.0;
    if (outer < booth.x0 + WALL || outer > booth.x1 - WALL) continue;
    const dIn = 0.24, dOut = 0.62;
    // top view, in (x, z): along the wall face, then out to the angled front
    const pts: [number, number][] = [[inner, face], [outer, face], [outer, face + into * dOut], [inner, face + into * dIn]];
    const shape = new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, z)));
    const wedge = new THREE.ExtrudeGeometry(shape, { depth: h - 0.01, bevelEnabled: false });
    wedge.rotateX(Math.PI / 2).translate(0, h - 0.005, 0); // the shape's y is world z; extruded down from the ceiling
    const solid = new THREE.Mesh(wedge, surface("wood", DARK_WOOD));
    g.add(solid);
    // the face: its middle, and the way it looks (perpendicular to the front edge, into the booth)
    const fx = (pts[2]![0] + pts[3]![0]) / 2, fz = (pts[2]![1] + pts[3]![1]) / 2;
    let nx = -(pts[3]![1] - pts[2]![1]), nz = pts[3]![0] - pts[2]![0];
    if (nz * into < 0) { nx = -nx; nz = -nz; }
    const len = Math.hypot(nx, nz), yaw = Math.atan2(nx / len, nz / len);
    // a frame of lighter wood round the face, and the monitor set into it, its tweeter about seated ear height plus
    const y = 1.75, spk = new THREE.Group();
    spk.position.set(fx + (nx / len) * 0.004, y, fz + (nz / len) * 0.004); spk.rotation.y = yaw; spk.rotation.x = 0.06; // toed down toward the desk
    g.add(spk);
    // the baffle flush with the face, framed in lighter wood; the drivers stand just proud of it, grilles off
    const panelW = 0.74, panelH = 1.02;
    spk.updateMatrix();
    spk.add(at(new THREE.Mesh(new THREE.PlaneGeometry(panelW, panelH), grille), 0, 0, 0.003));
    for (const [bw, bh, bx, by] of [[panelW + 0.16, 0.08, 0, (panelH + 0.08) / 2], [panelW + 0.16, 0.08, 0, -(panelH + 0.08) / 2], [0.08, panelH, (panelW + 0.08) / 2, 0], [0.08, panelH, -(panelW + 0.08) / 2, 0]] as const) {
      trim.push(new THREE.BoxGeometry(bw, bh, 0.03).translate(bx, by, 0.015).applyMatrix4(spk.matrix));
    }
    for (const wx of [-0.18, 0.18]) woofer(spk, wx, -0.22, 0.165, cone, metal);
    // the horn: a flared square mouth over the woofers, its throat a dark disc
    hornMat ??= new THREE.MeshStandardMaterial({ color: "#101012", roughness: 0.5, side: THREE.DoubleSide });
    const horn = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.035, 0.07, 4, 1, true).rotateY(Math.PI / 4).rotateX(Math.PI / 2), hornMat);
    horn.scale.set(1.4, 0.65, 1); horn.position.set(0, 0.27, 0.035);
    spk.add(horn);
    spk.add(at(new THREE.Mesh(new THREE.CircleGeometry(0.03, 18), metal), 0, 0.27, 0.004));
    monitors.push({ at: [fx, y, fz], facing: yaw });
    // a warm strip light along the soffit's face, under the ceiling: it washes the wood and the console (a lamp on high, look.ts)
    const strip = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.025, 0.03), surface("plastic", "#ffcf96"));
    strip.position.set(fx + (nx / len) * 0.03, h - 0.12, fz + (nz / len) * 0.03); strip.rotation.y = yaw;
    strip.userData.glow = 0.7; strip.userData.lamp = true;
    g.add(strip);
  }
  // ---- treatment: a cloud over the console, a bass trap in each back corner, absorbers on the left wall ----
  if (desk) {
    const b = desk.thing, cz = desk.at[1] + -Math.cos(desk.yaw) * b.ahead, cx = desk.at[0] + -Math.sin(desk.yaw) * b.ahead;
    const cloud = new THREE.BoxGeometry(Math.min(b.w + 0.6, gx1 - gx0), 0.1, 1.5).translate(cx, h - 0.42, cz + into * 0.2);
    cloth.push(cloud);
    trim.push(new THREE.BoxGeometry(Math.min(b.w + 0.6, gx1 - gx0) + 0.04, 0.03, 1.54).translate(cx, h - 0.36, cz + into * 0.2));
    for (const sx of [-1, 1]) for (const sz of [-0.55, 0.55]) trim.push(new THREE.CylinderGeometry(0.004, 0.004, 0.32, 4).translate(cx + sx * (Math.min(b.w, gx1 - gx0) / 2), h - 0.2, cz + into * 0.2 + sz));
  }
  for (const sx of [-1, 1]) {
    // a triangle across the corner, out along both walls (Extrude winds it the right way whichever way it's drawn)
    const ax = sx < 0 ? 0.6 : -0.6, az = -into * 0.6;
    const trap = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(ax, 0), new THREE.Vector2(0, az)]);
    const geo = new THREE.ExtrudeGeometry(trap, { depth: h - 0.02, bevelEnabled: false }).rotateX(Math.PI / 2).translate(0, h - 0.01, 0);
    geo.translate(sx < 0 ? booth.x0 + WALL + 0.02 : booth.x1 - WALL - 0.02, 0, back - into * (WALL + 0.02));
    cloth.push(geo.toNonIndexed());
  }
  for (let i = 0; i < 3; i++) {
    const z = face + into * (0.9 + i * 0.75);
    if ((z - back) * into > -0.5) continue;
    cloth.push(new THREE.BoxGeometry(0.1, 1.1, 0.6).translate(booth.x0 + WALL + 0.07, 1.55, z));
  }
  const add = (parts: THREE.BufferGeometry[], m: THREE.Material) => {
    if (!parts.length) return;
    const merged = mergeGeometries(parts.map((p) => (p.index ? p.toNonIndexed() : p)).map((p) => { if (!p.getAttribute("uv")) p.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array(p.getAttribute("position").count * 2), 2)); return p; }));
    if (merged) g.add(new THREE.Mesh(merged, m));
  };
  add(boards, surface("wood", DARK_WOOD));
  add(cloth, surface("panel", CLOTH));
  add(trim, surface("wood", "#6b4428"));
  g.userData.monitors = monitors;
  return g;
}

const at = <T extends THREE.Object3D>(o: T, x: number, y: number, z: number): T => { o.position.set(x, y, z); return o; };
let hornMat: THREE.MeshStandardMaterial | null = null;

/** A woofer facing +z in `to`, just proud of its baffle: a dished cone, its surround, a dust cap. */
function woofer(to: THREE.Object3D, x: number, y: number, rad: number, cone: THREE.Material, metal: THREE.Material) {
  // the lathe's y is depth once turned to face +z: the cone's middle sits low, its rim out at the surround
  const prof = [new THREE.Vector2(0.035, 0.012), new THREE.Vector2(rad * 0.55, 0.026), new THREE.Vector2(rad * 0.9, 0.04), new THREE.Vector2(rad, 0.044)];
  const c = new THREE.Mesh(new THREE.LatheGeometry(prof, 28).rotateX(Math.PI / 2), cone);
  c.position.set(x, y, 0); to.add(c);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(rad, 0.012, 6, 32), metal);
  ring.position.set(x, y, 0.044); to.add(ring);
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.045, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2), cone);
  cap.position.set(x, y, 0.012); cap.scale.z = 0.5; to.add(cap);
}

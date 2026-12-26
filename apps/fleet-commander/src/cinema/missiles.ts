// Missiles: thrown cold out of the hull on a puff of gas, tipped over by their own thrusters, then lit. They steer as
// hard as they can and no harder, wind round their own line so guns can't lead them, and some are shot down. What is on
// the nose decides what happens at the other end. Each one's way is worked out once, when the film is laid down.
import * as THREE from "three";
import type { Side } from "../names.ts";
import { V, loft, merge } from "../view/piece.ts";
import { burst, hit, pop, type Dice } from "./bake.ts";
import { add, unit } from "./flock.ts";
import type { Fire, Vec } from "./fx.ts";
import type { Tip } from "./staging.ts";

const STEP = 0.1, COLD = 0.85, FAST = 235, PULL = 92;
export type Missile = { born: number; ends: number; side: Side; tip: Tip; way: readonly Vec[]; /** Shot down on the way. */ lost: boolean };

/** One flown from `from` at whatever `goal` says is there, its side of the hull `out`. */
export function fly(from: Vec, vel: Vec, out: Vec, goal: (t: number) => Vec, born: number, side: Side, tip: Tip, d: Dice, lost: boolean): Missile {
  const way: Vec[] = [from], wind = d.span(3.2, 5.2) * (d.next() < 0.5 ? -1 : 1), wide = d.span(9, 24), phase = d.next() * 6.28, dies = lost ? d.span(0.45, 0.85) : 2;
  let at = from, v = add(vel, add(out, d.way(), 0.25), 25), first = 0, fast = FAST;
  for (let i = 1; i < 260; i++) {
    const t = i * STEP, there = goal(born + t + Math.hypot(...add(goal(born + t), at, -1)) / fast), to = add(there, at, -1), far = Math.hypot(...to);
    if (!first) { first = far; fast = Math.max(FAST, far / 11); }
    if (t > COLD) {
      const aim = unit(to), side1 = unit([aim[2], 0, -aim[0]]), side2: Vec = [aim[1] * side1[2] - aim[2] * side1[1], aim[2] * side1[0] - aim[0] * side1[2], aim[0] * side1[1] - aim[1] * side1[0]], loose = Math.min(1, far / 260) * wide, a = wind * t + phase;
      const want = add(add(add(vel, aim, Math.min(fast, 40 + (t - COLD) * PULL * 1.7 * (fast / FAST))), side1, Math.cos(a) * loose * 2.2), side2, Math.sin(a) * loose * 2.2), push = add(want, v, -1), hard = Math.hypot(...push), most = PULL * 1.9 * STEP * (far < 130 ? 3 : 1) * (fast / FAST);
      v = add(v, push, Math.min(1, most / (hard || 1)));
    }
    const next = add(at, v, STEP), closing = add(goal(born + t), at, -1);
    if ((Math.hypot(...closing) < Math.hypot(...v) * STEP * 1.6 && t > COLD) || (first && far < first * (1 - dies))) { way.push(lost ? next : goal(born + t)); return { born, ends: born + t, side, tip, way, lost }; }
    way.push((at = next));
  }
  return { born, ends: born + (way.length - 1) * STEP, side, tip, way, lost: true };
}
/** Seconds one takes to cross `far`: cold off the rail, then lit and gathering way. Near enough for the ear. */
export const arrives = (far: number): number => { const fast = Math.max(FAST, far / 11); return COLD + (fast - 40) / (PULL * 1.7 * (fast / FAST)) / 2 + far / fast; };
/** Where it is and which way it points, or null when it isn't flying. */
export function missileAt(m: Missile, t: number): { at: Vec; nose: Vec; lit: number } | null {
  const k = (t - m.born) / STEP;
  if (k < 0 || t >= m.ends) return null;
  const i = Math.min(m.way.length - 2, Math.floor(k)), a = m.way[i]!, b = m.way[i + 1]!, z = m.way[Math.max(0, i - 1)]!, c = m.way[Math.min(m.way.length - 1, i + 2)]!, f = k - i;
  const run = (p: Vec, q: Vec) => unit(add(q, p, -1)), v0 = run(z, b), v1 = run(a, c), turned = Math.min(1, Math.max(0, (t - m.born - 0.25) / 0.6)), later = m.way[Math.min(m.way.length - 1, 14)]!, first = run(m.way[0]!, m.way[1]!), over = run(m.way[Math.min(8, m.way.length - 2)]!, later);
  return { at: add(a, add(b, a, -1), f), nose: t - m.born < COLD ? unit(add(first, add(over, first, -1), turned)) : unit(add(v0, add(v1, v0, -1), f)), lit: Math.min(1, Math.max(0, (t - m.born - COLD) * 6)) };
}

export const TIPS: { readonly [K in Tip]: { glow: number; band: number } } = {
  breach: { glow: 0xffc890, band: 0xd8dde4 }, ion: { glow: 0x7fb4ff, band: 0x3f7cff }, cluster: { glow: 0xffd9a0, band: 0xd8a030 }, thermite: { glow: 0xffa060, band: 0xc84a1c }, nova: { glow: 0xffffff, band: 0xc02030 },
};

/** Its launch, its trail, and its end if it is shot down. */
export function trail(f: Fire, d: Dice, m: Missile) {
  const c = TIPS[m.tip].glow, from = m.way[0]!, v0 = unit(add(m.way[1]!, from, -1));
  for (let i = 0; i < 5; i++) f.puff({ at: from, vel: add(add([0, 0, 0], v0, d.span(3, 14)), d.way(), 3), born: m.born, life: d.span(0.8, 1.8), from: 0.8, to: d.span(3, 6), kind: "vent", heat: 0.9, seed: d.next() });
  for (let i = Math.ceil(COLD / STEP); i < m.way.length - 1; i++) {
    const a = m.way[i]!, t = m.born + i * STEP;
    f.puff({ at: a, vel: add([0, 0, 0], d.way(), 1.4), born: t, life: d.span(1, 2.6), from: 0.7, to: d.span(2.4, 4.6), kind: "vent", heat: 1.3, tint: c, seed: d.next() });
  }
  f.puff({ at: m.way[Math.min(m.way.length - 1, Math.ceil(COLD / STEP))]!, born: m.born + COLD, life: 0.22, from: 3, to: 8, kind: "flash", heat: 0.7, tint: c, seed: d.next() });
  if (m.lost) { const e = m.way.at(-1)!, w = m.way.at(-2)!; pop(f, d, e, add([0, 0, 0], add(e, w, -1), 5), m.ends, 3.4); }
}

/** Current crawling over a hull: short jagged lines that jump from place to place. */
export function arcs(f: Fire, d: Dice, on: (t: number) => Vec, vel: Vec, t: number, reach: number, seconds: number) {
  for (let i = 0; i < seconds * 26; i++) {
    const at = t + d.span(0, 1) ** 1.6 * seconds, mid = on(at);
    let p = add(mid, d.way(), reach * d.span(0.2, 1));
    for (let k = 0, n = 2 + Math.floor(d.next() * 4); k < n; k++) { const q = add(p, d.way(), reach * 0.24), run = add(q, p, -1), long = Math.hypot(...run) || 1; f.streak({ at: q, vel: add(vel, run, 0.02 / long), born: at, life: 0.09, len: 0.001, width: 0.1, tint: 0x9cc4ff, glow: 0.01 }); f.streak({ at: p, vel: add([0, 0, 0], run, 28), born: at, life: d.span(0.04, 0.09), len: long, width: 0.22, tint: 0x9cc4ff, glow: 10, drag: 14 }); p = q; }
    if (i % 5 === 0) { f.puff({ at: p, vel, born: at, life: 0.12, from: 2, to: 5, kind: "flash", heat: 0.7, tint: 0xa8ccff, seed: d.next() }); f.lamp({ at: p, vel, born: at, life: 0.16, peak: 1.2, reach: 26, tint: 0x7fb0ff }); }
  }
}

/** What its nose does to bare hull. */
export function lands(f: Fire, d: Dice, m: Missile, at: Vec, on: (t: number) => Vec, vel: Vec, plate: number, out: Vec) {
  const t = m.ends;
  if (m.tip === "ion") { f.puff({ at, vel, born: t, life: 0.5, from: 8, to: 30, kind: "flash", heat: 0.9, tint: 0x9cc4ff, seed: d.next() }); arcs(f, d, on, vel, t, 34, 3.4); return; }
  if (m.tip === "cluster") { for (let i = 0; i < 9; i++) hit(f, d, add(at, d.way(), 17), vel, t + d.span(0, 0.5), d.span(2.4, 4), plate, out); return; }
  if (m.tip === "thermite") {
    hit(f, d, at, vel, t, 4, plate, out);
    // It sticks and burns, and runs.
    for (let i = 0; i < 46; i++) { const s = t + d.span(0, 6.5), p = on(s); f.puff({ at: add(p, d.way(), d.span(0, 5)), vel: add(add(vel, out, d.span(2, 8)), d.way(), 2), born: s, life: d.span(0.3, 0.8), from: 0.8, to: d.span(2.4, 4.5), kind: "fire", heat: 1.25, tint: 0xffd8b0, seed: d.next() }); if (i % 2) f.streak({ at: p, vel: add(vel, add(d.way(), out, 0.8), d.span(8, 30)), born: s, life: d.span(0.4, 1.3), len: 1.4, width: 0.16, tint: 0xffc070, glow: 12, drag: 0.5 }); }
    for (let i = 0; i < 9; i++) f.lamp({ at: add(on(t + i * 0.75), out, 5), vel, born: t + i * 0.75, life: 1, peak: 1.8, reach: 18, tint: 0xffa860 });
    return;
  }
  if (m.tip === "nova") { burst(f, d, at, vel, t, 17, plate, true); return; }
  // A breaching charge: a thin white jet straight in, and what was behind the plate comes out after it.
  hit(f, d, at, vel, t, 7, plate, out);
  for (let i = 0; i < 30; i++) f.streak({ at, vel: add(vel, add(out, d.way(), 0.28), d.span(60, 190)), born: t + 0.05 + d.span(0, 0.3), life: d.span(0.4, 1.2), len: d.span(4, 12), width: 0.2, tint: 0xffd8a0, glow: 10, drag: 1 });
  for (let i = 0; i < 16; i++) f.puff({ at: on(t + i * 0.16), vel: add(add(vel, out, d.span(9, 24)), d.way(), 2), born: t + 0.1 + i * 0.16, life: d.span(1.2, 2.8), from: 1, to: d.span(5, 11), kind: i % 3 ? "vent" : "fire", heat: 0.9, seed: d.next() });
}

const MOST = 96, side = (s: Side) => (s === "navy" ? 1 : 0.8);
/** Their bodies, for when the lens is near: a long round with a coloured nose, a band and four fins. */
export class Missiles {
  readonly mesh: THREE.InstancedMesh;
  private d = new THREE.Object3D();
  constructor() {
    const body = loft([[-2.6, 0.24, 0.24, 0.24], [-2.3, 0.33, 0.33, 0.33], [1.5, 0.33, 0.33, 0.33], [1.9, 0.3, 0.3, 0.3]], 10), nose = loft([[1.9, 0.3, 0.3, 0.3], [2.5, 0.22, 0.22, 0.22], [3, 0.02, 0.02, 0.02]], 10), band = loft([[0.9, 0.345, 0.345, 0.345], [1.25, 0.345, 0.345, 0.345]], 10);
    const fins = [0, 1, 2, 3].map((i) => { const g = new THREE.ExtrudeGeometry(new THREE.Shape([new THREE.Vector2(-2.5, 0.3), new THREE.Vector2(-1.3, 0.3), new THREE.Vector2(-2, 1), new THREE.Vector2(-2.6, 1)]), { depth: 0.05, bevelEnabled: false }).translate(0, 0, -0.025); return g.applyMatrix4(new THREE.Matrix4().makeRotationAxis(V(1, 0, 0), (i / 4) * Math.PI * 2 + 0.78)); });
    const parts = [[body, 0.75], [nose, -1], [band, -1], ...fins.map((g) => [g, 0.35] as const)] as const, geo = merge(parts.map(([g]) => g)), tone = new Float32Array(geo.getAttribute("position").count);
    let at = 0;
    for (const [g, k] of parts) for (let i = 0, n = (g.index ?? g.getAttribute("position")).count; i < n; i++) tone[at++] = k;
    geo.setAttribute("aTone", new THREE.BufferAttribute(tone, 1));
    const m = new THREE.MeshStandardMaterial({ roughness: 0.45, metalness: 0.5, flatShading: false });
    m.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute float aTone; varying float vTone;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvTone = aTone;"); sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying float vTone;").replace("#include <color_fragment>", "diffuseColor.rgb = vTone < 0. ? vColor : vec3(vTone * .75);"); };
    this.mesh = new THREE.InstancedMesh(geo, m, MOST); this.mesh.setColorAt(0, new THREE.Color(1, 1, 1)); this.mesh.frustumCulled = false; this.mesh.castShadow = true;
  }
  at(all: readonly Missile[], t: number, fire: Fire) {
    let n = 0;
    const x = V(1, 0, 0), c = new THREE.Color();
    for (const m of all) {
      const p = n < MOST ? missileAt(m, t) : null;
      if (!p) continue;
      this.d.position.set(...p.at); this.d.quaternion.setFromUnitVectors(x, V(...p.nose)); this.d.scale.setScalar(side(m.side)); this.d.updateMatrix();
      this.mesh.setMatrixAt(n, this.d.matrix); this.mesh.setColorAt(n, c.setHex(TIPS[m.tip].band)); n++;
      const tail = add(p.at, p.nose, -2.6);
      if (p.lit) { fire.jet(tail, add([0, 0, 0], p.nose, -1), 15 * p.lit, 0.42, TIPS[m.tip].glow, 7 * p.lit, 6); fire.trail(tail, add([0, 0, 0], p.nose, -0.5), 0.55, TIPS[m.tip].glow, 7 * p.lit); }
    }
    this.mesh.count = n; this.mesh.instanceMatrix.needsUpdate = true; if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
}

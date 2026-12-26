// One clip, played once through the real sim and the game's own Puppet, driven as main.ts drives it in a fight, with every
// node kept for every frame. The studio (studio.ts) scrubs one; the wall (matrix.ts) loops a whole page of them.
import * as THREE from "three";
import { clamp } from "@rustybuns/util";
import { Puppet, RING, type Beast } from "../src/beasts.ts";
import { body, ROSTER } from "../src/roster.ts";
import { foeOf, newMatch, swingOf, type Fighter } from "../src/sim.ts";
import { place, play, type Clip } from "./studio-clips.ts";

/** One body over a clip: every node's place on every frame, and what its feet did. */
export interface Track { nodes: THREE.Object3D[]; pose: Float32Array; feet: { name: string; down: boolean[]; slid: number[] }[]; hips: THREE.Vector3[] }
export interface Take { clip: Clip; frames: number; pair: [Puppet, Puppet]; me: Track; foe: Track; phase: ("wind" | "live" | "rest" | null)[]; state: string[]; move: string | null }

export const bonesOf = (p: Puppet) => { const out: THREE.Bone[] = []; p.group.traverse((o) => { if (o instanceof THREE.SkinnedMesh && !out.length) out.push(...o.skeleton.bones); }); return out; };

const PER = 10;
function track(p: Puppet, b: Beast, frames: number): Track {
  const nodes: THREE.Object3D[] = []; p.group.traverse((o) => nodes.push(o));
  const mid = b.sheet.feet.reduce((a, f) => a + b.rig.joints[f * 3]!, 0) / (b.sheet.feet.length || 1);
  const feet = b.sheet.feet.map((f) => ({ name: `${b.sheet.feet.length > 2 ? (b.rig.joints[f * 3]! > mid ? "Front " : "Hind ") : ""}${b.rig.joints[f * 3 + 2]! < 0 ? "left" : "right"}`, down: [], slid: [] }));
  return { nodes, pose: new Float32Array(nodes.length * PER * frames), feet, hips: [] };
}
const was = new WeakMap<Track, THREE.Vector3[]>();
function keep(t: Track, p: Puppet, b: Beast, i: number) {
  t.nodes.forEach((o, n) => { const k = (i * t.nodes.length + n) * PER; o.position.toArray(t.pose, k); o.quaternion.toArray(t.pose, k + 3); o.scale.toArray(t.pose, k + 7); });
  p.group.updateMatrixWorld(true);
  const bs = bonesOf(p), now = b.sheet.feet.map((f) => bs[f]!.getWorldPosition(new THREE.Vector3())), last = was.get(t), stood = p.feetDown();
  // a foot is down while it isn't mid-step and its joint is within 4% of the body's height of where it stands at rest
  now.forEach((v, k) => { const rest = Math.max(0, b.rig.joints[b.sheet.feet[k]! * 3 + 1]!) * (p.tall / b.sheet.height); const down = stood[k]! && v.y < rest + 0.04 * p.tall; const foot = t.feet[k]!; foot.down.push(down); foot.slid.push(down && last && foot.down[i - 1] ? Math.hypot(v.x - last[k]!.x, v.z - last[k]!.z) : 0); });
  was.set(t, now); t.hips.push(bs[0]!.getWorldPosition(new THREE.Vector3()));
}
export function pose(t: Track, i: number) { t.nodes.forEach((o, n) => { const k = (i * t.nodes.length + n) * PER; o.position.fromArray(t.pose, k); o.quaternion.fromArray(t.pose, k + 3); o.scale.fromArray(t.pose, k + 7); }); }

const phaseOf = (f: Fighter) => { if (f.state !== "attack" || !f.act) return null; const fr = swingOf(f); return f.t < fr.startup ? "wind" : f.t < fr.startup + fr.active ? "live" : "rest"; };

/** Plays the clip once, start to end, and keeps it. The caller puts `pair`'s groups in a scene, and disposes of them.
 * `old`: feet that don't hold the ground and no swings of their own, as before #8288 (with `KNEES.on` false, its legs too). */
export function record(b: Beast, id: string, c: Clip, old = false, solo = false): Take {
  const g = recording(b, id, c, old, solo);
  for (;;) { const r = g.next(); if (r.done) return r.value; }
}
/** The same, handing back after each body made and each frame played, so a page can record while it draws. */
export function* recording(b: Beast, id: string, c: Clip, old = false, solo = false): Generator<Take["pair"][number][], Take> {
  const who = ROSTER.find((x) => x.id === id)!, m = newMatch(who, who);
  place(m, c);
  const puppet = () => new Puppet(b, body(who), who.archetype, who.fields), first = puppet();
  yield [first];
  const two: [Puppet, Puppet] = [first, puppet()];
  for (const p of two) { p.footing = old ? null : RING; if (old) p.blows = {}; if (c.draft?.legs) p.legs = { ...p.legs, ...c.draft.legs }; if (c.draft?.blows) p.blows = { ...p.blows, ...c.draft.blows }; }
  const out: Take = { clip: c, frames: c.length, pair: two, me: track(two[0], b, c.length), foe: track(two[1], b, c.length), phase: [], state: [], move: null };
  const lead = c.lead ?? 0;
  // main.ts's draw(): each body squares up as the gap opens, and looks at its foe
  // `solo`: only the first is posed, for a measurement that never looks at the other
  const draw = () => two.forEach((p, i) => {
    if (solo && i) return;
    const f = m.f[i]!, foe = m.f[foeOf(m, i)]!;
    p.square = clamp((Math.hypot(foe.pos.x - f.pos.x, foe.pos.z - f.pos.z) - f.b.radius - foe.b.radius - 0.8) / 1.2, 0, 1);
    p.update(f, 1 / 60, m.tick, foe.pos, foe.b.radius);
  });
  for (let t = -lead; t < c.length; t++) {
    play(m, c, t); draw(); yield two;
    if (t < 0) continue;
    keep(out.me, two[0], b, t); if (!solo) keep(out.foe, two[1], b, t);
    out.phase.push(phaseOf(m.f[0])); out.state.push(m.f[0].onGround || m.f[0].state !== "free" ? m.f[0].state : m.f[0].flying ? "flying" : "in the air");
    out.move ??= m.f[0].act?.move.name ?? null;
  }
  return out;
}

/** The numbers beside the picture: what an eye calls "skating", "popping" and "a foot that never stands". */
export function measure(t: Take) {
  const tall = t.pair[0].tall, H = t.me.hips;
  const went = H.slice(1).reduce((a, v, i) => a + Math.hypot(v.x - H[i]!.x, v.z - H[i]!.z), 0);
  const slid = t.me.feet.reduce((a, f) => a + f.slid.reduce((x, y) => x + y, 0), 0) / (t.me.feet.length || 1);
  const jolts = H.slice(2).map((v, i) => v.clone().sub(H[i + 1]!).sub(H[i + 1]!.clone().sub(H[i]!)).length() * 3600 / tall).sort((x, y) => x - y);
  const down = t.me.feet.map((f) => f.down.filter(Boolean).length / t.frames);
  return { went, slid, slide: went > 0.2 * tall ? slid / went : null, jolt: jolts[Math.floor(jolts.length * 0.99)] ?? 0, down };
}


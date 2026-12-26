// Plays animation clips on a rig exactly as a timeline says: which clips, how far through each, at what weight. The
// time is always given, never run on its own, so scrubbing, playing and shooting a still are the same call at a
// different second. It works on anything with named parts: a GLB's skeleton, a rig from this package, or a hangar's
// two doors. It asks for no timeline type, only the numbers (`Play`), which @rustybuns/util/lab/timeline's `evaluate`
// answers.
//
//   const p = new ClipPlayer(gltf.scene, gltf.animations);
//   p.rest();                       // back to how it was built (skip it when something else posed the body this frame)
//   p.apply(evaluate(project, t));  // then the clips over that, by weight
//
// From Druids' Curse (packages/anims: player.ts, mask.ts). It blends over the pose the rig already has, where a
// three.js AnimationMixer blends over the bind pose: a salute goes on top of a walk that code is driving.
import * as THREE from "three";

/** One clip playing on half a body: `clipTime` counts plays through (1.5: half way through the second), `weight` 0 to 1. */
export interface Play { region: { clip: string }; group: "upper" | "lower"; clipTime: number; weight: number }

// Meshy, Mixamo and Quaternius rigs, and the shared human, all name the hips and legs something like these.
const LOWER = /(hips|pelvis|upleg|thigh|(^|[^a-z])leg|knee|calf|shin|foot|ankle|toe)/i;
/** Which half of a body a part is in, by its name. The hips go with the legs. */
export const groupOf = (part: string): Play["group"] => (LOWER.test(part) ? "lower" : "upper");

type Prop = "position" | "quaternion" | "scale";
const PROPS: readonly Prop[] = ["position", "quaternion", "scale"];
interface Channel { node: THREE.Object3D; prop: Prop; group: Play["group"]; at: (seconds: number) => ArrayLike<number> }

export class ClipPlayer {
  private clips = new Map<string, { seconds: number; channels: Channel[] }>();
  private still: { node: THREE.Object3D; prop: Prop; value: number[] }[] = [];

  /** `clips` whose tracks name parts under `root`. A track for a part that isn't there is left out. */
  constructor(root: THREE.Object3D, clips: readonly THREE.AnimationClip[]) {
    const seen = new Set<string>();
    for (const clip of clips) {
      const channels = clip.tracks.flatMap((track): Channel[] => {
        const dot = track.name.lastIndexOf("."), part = track.name.slice(0, dot), prop = PROPS.find((p) => p === track.name.slice(dot + 1));
        const node = prop && THREE.PropertyBinding.findNode(root, part);
        if (!prop || !(node instanceof THREE.Object3D)) return [];
        if (!seen.has(track.name)) { seen.add(track.name); this.still.push({ node, prop, value: node[prop].toArray().slice(0, prop === "quaternion" ? 4 : 3) }); }
        const curve = prop === "quaternion" ? new THREE.QuaternionLinearInterpolant(track.times, track.values, 4) : new THREE.LinearInterpolant(track.times, track.values, 3);
        return [{ node, prop, group: groupOf(node.name), at: (s) => curve.evaluate(s) }];
      });
      if (channels.length) this.clips.set(clip.name, { seconds: clip.duration, channels });
    }
  }

  /** The clips it can play: those with at least one part here to move. */
  get names(): string[] { return [...this.clips.keys()]; }

  /** Puts every part its clips move back where it was when this was made. */
  rest(): void {
    for (const { node, prop, value } of this.still) node[prop].fromArray(value);
  }

  /** Poses the rig: each part goes from where it is toward what the clips say, by their weights (shares of one). */
  apply(plays: readonly Play[]): void {
    const live = plays.flatMap(({ region, group, clipTime, weight }) => {
      const clip = this.clips.get(region.clip);
      if (!clip || weight <= 0) return [];
      // The end of a whole play is its last frame, not the next one's first.
      const through = clipTime > 0 && clipTime % 1 === 0 ? 1 : clipTime % 1;
      return clip.channels.filter((c) => c.group === group).map((c) => ({ c, key: `${c.node.id}.${c.prop}`, seconds: through * clip.seconds, weight }));
    });
    const room = new Map<string, number>();
    for (const { key, weight } of live) room.set(key, (room.get(key) ?? 1) - weight);
    // What the clips leave is the pose already there; each clip then takes its share of the mix so far.
    for (const { c, key, seconds, weight } of live) {
      const had = Math.max(0, room.get(key)!), k = weight / (had + weight), v = c.at(seconds);
      if (c.prop === "quaternion") c.node.quaternion.slerp(Q.fromArray(v), k);
      else c.node[c.prop].lerp(V.fromArray(v), k);
      room.set(key, had + weight);
    }
  }
}
const Q = new THREE.Quaternion(), V = new THREE.Vector3();

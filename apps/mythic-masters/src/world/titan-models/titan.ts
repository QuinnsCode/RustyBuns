// What a titan's model answers to, and the spine the sea titans swim by. index.ts builds one by its id.
import * as THREE from "three";
import { clamp, lerp } from "@rustybuns/util";
import { JOINTS, type TitanSkin } from "./skin.ts";

export type TitanId = "megalodon" | "leviathan" | "blue-ox";
export type Phase = "omen" | "rise" | "hunt" | "leave";
/** A hoof where the rules put it, in the group's own metres (+x forward, +z right); `up` 0 planted, 1 at the top. */
export interface Hoof { x: number; z: number; up: number }
export interface TitanState {
  /** m/s along +x. The group must really move at this speed for coils and hooves to stay put in the world. */
  speed: number;
  /** omen: a fin tip, lit eyes under water, a hill that breathes. rise: up it comes. hunt: at the top. leave: down and away. */
  phase: Phase;
  /** 0 shut to 1 wide open. */
  jaw: number;
  /** A serpent's tail, up out of the water: 0 lying in it, 1 standing over it. */
  tail?: number;
  /** How far a serpent looks round to its side, radians; without it, it looks where it is going. */
  face?: number;
  /** A serpent's own shape for a while: how high its middle is `d` metres behind its nose, and how much of that it does there, 0 to 1. */
  line?: (d: number) => number;
  own?: (d: number) => number;
  /** Yaw rate, rad/s, positive toward +z. */
  turn: number;
  /** The ox's hooves, front-left, front-right, back-left, back-right. Without them it walks by itself. */
  feet?: readonly Hoof[];
}
/** A titan: forward is +x, metres, origin at the waterline (the ground for the ox). It does its own depth and rearing. */
export interface Titan {
  group: THREE.Group;
  /** Nose to tail, or the ox's height. */
  length: number;
  /** Metres from the origin to the jaws along +x, swimming level. The object named "mouth" in the group is where they are now. */
  mouth: number;
  update(dt: number, s: TitanState): void;
  dispose(): void;
}

/** Moves toward `to`, closing all but 1/e of the gap in `secs`. */
export const ease = (from: number, to: number, dt: number, secs: number) => lerp(to, from, Math.exp(-dt / secs));

/** A sea titan's joints from nose to tail, `run` m apart, and where any point of the straight body is now. */
export class Spine {
  readonly at: THREE.Vector4[];
  readonly run: number;
  constructor(skin: TitanSkin, readonly nose: number, length: number) {
    this.run = length / (JOINTS - 1);
    this.at = skin.uniforms.uSpine!.value as THREE.Vector4[];
    (skin.uniforms.uRun!.value as THREE.Vector2).set(nose, this.run);
  }
  /** The centreline at rest-pose x, into `out`. */
  point(x: number, out: THREE.Vector3) {
    const u = clamp((this.nose - x) / this.run, 0, JOINTS - 1.001), i = Math.floor(u), f = u - i, a = this.at[i]!, b = this.at[i + 1]!;
    return out.set(lerp(a.x, b.x, f), lerp(a.y, b.y, f), lerp(a.z, b.z, f));
  }
}

/** What every model does with its parts at the end. */
export function disposeAll(group: THREE.Group) {
  group.removeFromParent();
  group.traverse((o) => { if (o instanceof THREE.Mesh) { (o.geometry as THREE.BufferGeometry).dispose(); (o.material as THREE.Material).dispose(); } });
}

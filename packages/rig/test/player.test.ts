// The clip player over a body something else has already posed: weights are shares, halves stay apart, and any second
// can be asked for in any order.
import { expect, test } from "bun:test";
import * as THREE from "three";
import { ClipPlayer, type Play } from "../src/player.ts";

const body = () => {
  const root = new THREE.Group(), arm = new THREE.Bone(), thigh = new THREE.Bone();
  arm.name = "armR"; thigh.name = "thighR";
  arm.position.set(0, 2, 0);
  root.add(arm, thigh);
  const slide = (name: string, x: number) => new THREE.AnimationClip(name, 2,
    ["armR", "thighR", "tail"].map((part) => new THREE.VectorKeyframeTrack(`${part}.position`, [0, 2], [0, 0, 0, x, 0, 0])));
  const tail = new THREE.AnimationClip("other", 1, [new THREE.VectorKeyframeTrack("tail.position", [0], [0, 0, 0])]);
  return { arm, thigh, player: new ClipPlayer(root, [slide("a", 10), slide("b", 20), tail]) };
};
const play = (clip: string, clipTime: number, weight: number, group: Play["group"] = "upper"): Play => ({ region: { clip }, group, clipTime, weight });

test("clips go over the pose already there by their shares, on their half only, and rest puts it back", () => {
  const { arm, thigh, player } = body();
  expect(player.names).toEqual(["a", "b"]);
  arm.position.set(100, 0, 0);   // posed by something else this frame
  player.apply([play("a", 0.5, 0.5), play("b", 0.5, 0.25)]);
  // half of 5, a quarter of 10, and the quarter left of 100
  expect(arm.position.x).toBeCloseTo(30, 5);
  expect(thigh.position.x).toBe(0);
  player.rest();
  expect(arm.position.toArray()).toEqual([0, 2, 0]);
  player.apply([play("a", 2, 1), play("missing", 0.5, 1)]);
  expect(arm.position.x).toBeCloseTo(10, 5);   // the end of the second time through, not the start of a third
  player.apply([play("a", 1.5, 1)]);
  expect(arm.position.x).toBeCloseTo(5, 5);
});

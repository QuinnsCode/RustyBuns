// The story's clips on what the page builds: each finds its parts, and each does what its name says.
import { expect, test } from "bun:test";
import * as THREE from "three";
import { ClipPlayer } from "@rustybuns/rig/player";
import { clipsOf } from "../src/story/clips.ts";
import { crewIn } from "../src/story/crew.ts";
import { buildClips, manifest, placeholder } from "../src/story/stage.ts";

const stood = (id: string) => {
  const root = placeholder(id)!, player = new ClipPlayer(root, buildClips(root, clipsOf(id)!));
  const at = (part: string) => { root.updateMatrixWorld(true); return root.getObjectByName(part)!.getWorldPosition(new THREE.Vector3()); };
  const play = (clip: string, clipTime: number, weight = 1) => {
    player.rest();
    crewIn(root)?.at(() => ({ x: 0, y: 0, z: 0 }), 0);
    player.apply((["upper", "lower"] as const).map((group) => ({ region: { clip }, group, clipTime, weight })));
  };
  return { player, at, play };
};

test("every clip an asset takes moves a part that asset has", () => {
  for (const id of Object.keys(manifest)) {
    const clips = clipsOf(id);
    if (!clips || !Object.keys(clips).length) continue;
    expect([id, stood(id).player.names]).toEqual([id, Object.keys(clips)]);
  }
  expect(clipsOf("set.war")).toBeUndefined();
});

test("a salute brings the right hand to the brow and leaves the feet; the doors meet when they close and are gone when open", () => {
  const you = stood("cast.recruit");
  you.play("salute", 0.5, 0);
  const low = you.at("handR"), foot = you.at("footR");
  you.play("salute", 0.5);
  const hand = you.at("handR"), head = you.at("head");
  expect(hand.y).toBeGreaterThan(low.y + 0.6);
  expect(hand.distanceTo(head)).toBeLessThan(0.3);
  expect(hand.x).toBeLessThan(head.x);
  expect(you.at("footR").distanceTo(foot)).toBeLessThan(1e-6);

  const hangar = stood("set.hangar");
  hangar.play("doors.close", 1);
  expect(hangar.at("doorR").x - hangar.at("doorL").x).toBeCloseTo(11.8, 1);   // two leaves 11.8 m wide, edge to edge
  hangar.play("doors.open", 1);
  expect(hangar.at("doorR").x).toBeGreaterThan(17.5);   // inside the wall, past the 12 m opening
});

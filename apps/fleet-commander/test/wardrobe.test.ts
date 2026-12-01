// A person's placeholder is their uniform's colour, re-dressing them is one field, and a bad one is said out loud.
import { expect, test } from "bun:test";
import * as THREE from "three";
import { compile, problems } from "@rustybuns/util/lab/shotlist";
import { STORY } from "../src/story/anchors.ts";
import { manifest, placeholder } from "../src/story/stage.ts";
import { faults, wardrobe, wardrobeFile, type Wardrobe } from "../src/story/wardrobe.ts";
import FILE from "../src/story/wardrobe.json";

const scene = {
  id: "flag", seconds: 2,
  cast: { admiral: "bridge.commander" },
  assets: { "cast.admiral": "bridge.commander" },
  takes: [{ shot: "push", seconds: 2, subject: "admiral", far: 3, near: 2, toward: 0, height: 1.6, look: 1.5 }],
};

const wearing = (uniform: string): Wardrobe => ({ ...wardrobe, people: wardrobe.people.map((p) => (p.id === "cast.admiral" ? { ...p, wears: uniform } : p)) });

/** The colour of the scene's one figure's uniform. */
function colour(w: Wardrobe): string {
  const [asset] = Object.keys(compile(scene, STORY.resolve).list.assets ?? {});
  const body = placeholder(asset!, w)?.getObjectByName("uniform");
  if (!(body instanceof THREE.Mesh) || !(body.material instanceof THREE.MeshStandardMaterial)) throw new Error("no uniform on the figure");
  return `#${body.material.color.getHexString()}`;
}

test("a scene's admiral wears the flag uniform's colour until re-dressed", () => {
  expect(problems(scene, STORY)).toEqual([]);
  const body = (id: string) => wardrobe.uniforms.find((u) => u.id === id)!.body;
  expect(colour(wardrobe)).toBe(body("uni.navy.flag"));
  expect(colour(wearing("uni.navy.state"))).toBe(body("uni.navy.state"));
  expect(faults(wearing("uni.navy.state"))).toEqual([]);
  expect(faults(wearing("uni.rim.captain")).join()).toContain("cast.admiral");
  expect(faults(wearing("uni.navy.nothing")).join()).toContain("no uniform");
  for (const p of wardrobe.people) expect([p.id, !!manifest[p.id]]).toEqual([p.id, true]);
});

test("a wardrobe of the wrong shape is refused", () => {
  expect(() => wardrobeFile({ ...FILE, people: [{ ...FILE.people[0], wears: 3 }] })).toThrow();
});

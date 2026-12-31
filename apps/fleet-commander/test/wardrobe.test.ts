// A person's placeholder is their uniform's colour, re-dressing them is one field, and a bad one is said out loud.
import { expect, test } from "bun:test";
import * as THREE from "three";
import { compile, problems } from "@rustybuns/util/lab/shotlist";
import { STORY } from "../src/story/anchors.ts";
import { manifest, placeholder } from "../src/story/stage.ts";
import { crewIn } from "../src/story/crew.ts";
import { faults, wardrobe, wardrobeFile, type Wardrobe } from "../src/story/wardrobe.ts";
import FILE from "../src/story/wardrobe.json";

const scene = {
  id: "flag", seconds: 2,
  cast: { admiral: "bridge.commander" },
  assets: { "cast.admiral": "bridge.commander" },
  takes: [{ shot: "push", seconds: 2, subject: "admiral", far: 3, near: 2, toward: 0, height: 1.6, look: 1.5 }],
};

const wearing = (uniform: string): Wardrobe => ({ ...wardrobe, people: wardrobe.people.map((p) => (p.id === "cast.admiral" ? { ...p, wears: uniform } : p)) });

/** The colour most of the scene's one figure is painted in, which is their uniform's. */
function colour(w: Wardrobe): string {
  const [asset] = Object.keys(compile(scene, STORY.resolve).list.assets ?? {});
  const body = placeholder(asset!, w)?.getObjectByName("uniform");
  if (!(body instanceof THREE.Mesh)) throw new Error("no uniform on the figure");
  // the head has far more points than the coat, so only what's under the neck votes
  const at = body.geometry.getAttribute("position"), paint = body.geometry.getAttribute("color"), votes = new Map<string, number>();
  for (let i = 0; i < at.count; i++) if (at.getY(i) < 1.45 && at.getY(i) > 1.1) {
    const hex = `#${new THREE.Color(paint.getX(i), paint.getY(i), paint.getZ(i)).getHexString()}`;
    votes.set(hex, (votes.get(hex) ?? 0) + 1);
  }
  return [...votes].sort((a, b) => b[1] - a[1])[0]![0];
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

test("everyone stands on the floor at their own height, the same at any second asked for, and walks where their path goes", () => {
  for (const p of wardrobe.people) {
    const g = placeholder(p.id)!, crew = crewIn(g)!, foot = g.getObjectByName("footL")!, hand = g.getObjectByName("handR")!;
    const at = (o: THREE.Object3D) => { g.updateMatrixWorld(true); return o.getWorldPosition(new THREE.Vector3()); };
    const path = (t: number) => ({ x: 0, y: 0, z: Math.min(t, 3) * 1.3 });
    crew.at(() => ({ x: 0, y: 0, z: 0 }), 2);
    const still = at(foot).clone();
    expect([p.id, still.y > 0.05 && still.y < 0.12]).toEqual([p.id, true]);
    expect([p.id, at(g.getObjectByName("head")!).y / p.body.height!]).toEqual([p.id, expect.closeTo(0.89, 1)]);
    crew.at(path, 1.55);
    const mid = at(foot).clone(), swing = at(hand).clone();
    expect(mid.distanceTo(still)).toBeGreaterThan(0.05);
    crew.at(path, 9);
    crew.at(path, 1.55);
    expect(at(foot).distanceTo(mid) + at(hand).distanceTo(swing)).toBeLessThan(1e-6);
  }
});

test("a wardrobe of the wrong shape is refused", () => {
  expect(() => wardrobeFile({ ...FILE, people: [{ ...FILE.people[0], wears: 3 }] })).toThrow();
  expect(() => wardrobeFile({ ...FILE, people: [{ ...FILE.people[0], body: { ...FILE.people[0]!.body, build: "giant" } }] })).toThrow();
});

test("a stance puts the hands where it says on every body, holds at any second, and lets go to walk", () => {
  const still = () => ({ x: 0, y: 0, z: 0 }), walk = (t: number) => ({ x: 0, y: 0, z: t * 1.3 });
  for (const p of wardrobe.people) {
    expect([p.id, !!p.body.stance]).toEqual([p.id, true]);
    const g = placeholder(p.id)!, crew = crewIn(g)!;
    const at = (n: string) => { g.updateMatrixWorld(true); return g.getObjectByName(n)!.getWorldPosition(new THREE.Vector3()); };
    crew.at(still, 3);
    const R = at("handR"), L = at("handL"), chest = at("chest");
    // the hand behind, crossed over or level with the belt is what tells one stance from another
    if (p.body.stance === "behindBack") expect(Math.max(R.z, L.z)).toBeLessThan(chest.z - 0.08);
    if (p.body.stance === "folded") { expect(R.x).toBeGreaterThan(0); expect(L.x).toBeLessThan(0); expect(Math.min(R.z, L.z)).toBeGreaterThan(chest.z + 0.1); }
    if (p.body.stance === "fistsOnHips") expect([p.id, R.x < -0.12 && L.x > 0.12 && Math.abs(R.y - L.y) < 0.04]).toEqual([p.id, true]);
    if (p.body.stance === "attention") for (const n of ["R", "L"]) {
      // seen from the side too: the elbow is all but straight
      const elbow = at(`fore${n}`), up = at(`arm${n}`).sub(elbow), down = at(`hand${n}`).sub(elbow);
      expect(up.angleTo(down)).toBeGreaterThan(2.7);
    }
    crew.at(walk, 2);
    const free = at("handR");
    expect([p.id, Math.abs(free.x) > 0.12 && free.y < at("spine").y + 0.1]).toEqual([p.id, true]);
    crew.at(still, 3);
    expect(at("handR").distanceTo(R) + at("handL").distanceTo(L)).toBeLessThan(1e-6);
  }
});

test("what a look line names on the face is on the figure", () => {
  const named: [RegExp, string][] = [[/beard/, "beard"], [/scar\b|scars/, "scar"], [/glasses/, "glasses"], [/goggles/, "goggles"], [/monocle/, "monocle"], [/circlet/, "circlet"], [/bandana/, "bandana"], [/braid/, "braid"], [/soot/, "soot"], [/grease/, "grease"], [/ear defenders/, "defenders"], [/signal wands/, "wand"]];
  for (const p of wardrobe.people) for (const [word, part] of named) if (word.test(p.look)) expect([p.id, part, !!placeholder(p.id)!.getObjectByName(part)]).toEqual([p.id, part, true]);
});

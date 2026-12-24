import { expect, test } from "bun:test";
import * as THREE from "three";
import { MoveFx } from "../src/fx.ts";
import { creature } from "../src/roster.ts";
import { IDLE, newMatch, step } from "../src/sim.ts";
import { tellOf, type Tell } from "../src/tells.ts";

/** The marks a creature shows, in order, through one press of `key` with the foe out of reach. */
function through(id: string, key: "light" | "heavy"): (Tell | null)[] {
  const m = newMatch(creature(id), creature("yeti")), seen: (Tell | null)[] = [];
  m.f[0].energy = 100;
  for (let t = 0; t < 240; t++) {
    step(m, [t < 2 ? { ...IDLE, [key]: true } : IDLE, IDLE]);
    const tell = tellOf(m.f[0]);
    if (seen.at(-1) !== tell) seen.push(tell);
  }
  return seen;
}

test("a big body's strong swing can be stopped, then can't, then leaves it spent", () => {
  expect(through("hodag", "heavy").filter(Boolean)).toEqual(["breakable", "armour", "spent"]);
});

test("a jab wears no mark", () => {
  expect(through("hodag", "light").filter(Boolean)).toEqual([]);
});

test("a fighter thrown open wears five stars, and a new fight starts without them", () => {
  const scene = new THREE.Scene(), fx = new MoveFx(scene, () => 0.5), m = newMatch(creature("hodag"), creature("yeti"));
  const stars = () => scene.children.filter((o) => o instanceof THREE.Sprite && o.visible && !o.material.depthTest).length;
  fx.draw(m);
  expect(stars()).toBe(0);
  m.f[1].open = 20;
  fx.draw(m);
  expect(tellOf(m.f[1])).toBe("open");
  expect(stars()).toBe(5);
  fx.clear();
  expect(stars()).toBe(0);
});

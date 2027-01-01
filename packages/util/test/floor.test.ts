import { expect, test } from "bun:test";
import { mulberry32 } from "../src/index.ts";
import { alongLine, inOutline, outOfBox, toLine } from "../src/floor.ts";
import { CRATES, YOU, ground, walk } from "../pieces/samples/yard.ts";

test("a long walk round turned crates never ends up inside one, even in one big stride", () => {
  const rand = mulberry32(8636), you = { x: 60, z: 60 };
  let turned = 0;
  for (let i = 0; i < 5000; i++) {
    const to = { x: rand() * 640, z: rand() * 360 }, k = rand();
    walk(you, (to.x - you.x) * k, (to.z - you.z) * k);
    for (const c of CRATES) {
      // Seen from the crate's own side, some way out of it on one axis or round a corner.
      const co = Math.cos(c.turn), s = Math.sin(c.turn), dx = you.x - c.cx, dz = you.z - c.cz;
      const out = Math.hypot(Math.max(0, Math.abs(dx * co - dz * s) - c.hw), Math.max(0, Math.abs(dx * s + dz * co) - c.hd));
      expect(out).toBeGreaterThan(YOU - 1e-6);
      if (out < YOU + 1e-6) turned++;
    }
  }
  expect(turned).toBeGreaterThan(100); // it did lean on them
});

test("walking into a wall at a slant slides along it", () => {
  const p = { x: 0, z: -0.5 }, wall = { cx: 0, cz: 0, hw: 10, hd: 0.1, turn: 0 };
  for (let i = 0; i < 20; i++) { p.x += 0.1; p.z += 0.1; outOfBox(p, wall, 0.3); }
  expect(p.x).toBeCloseTo(2);
  expect(p.z).toBeCloseTo(-0.4);
});

test("a line stops at its ends, and a line of no length is a dot", () => {
  expect(toLine(5, 3, 0, 0, 10, 0)).toBe(3);
  expect(toLine(13, 4, 0, 0, 10, 0)).toBe(5);
  expect([alongLine(-4, 1, 0, 0, 10, 0), alongLine(5, 1, 0, 0, 10, 0), alongLine(99, 1, 0, 0, 10, 0)]).toEqual([0, 0.5, 1]);
  expect(toLine(3, 4, 0, 0, 0, 0)).toBe(5);
});

test("the notch of a bent pond is dry land", () => {
  expect(ground({ x: 560, z: 170 })).toBe("pond");
  expect(ground({ x: 460, z: 170 })).toBe("grass");
  expect(ground({ x: 135, z: 190 })).toBe("path");
  expect(inOutline(5, 5, [])).toBe(false);
});

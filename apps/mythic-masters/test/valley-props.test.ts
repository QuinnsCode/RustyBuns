// The Valley of Mexico's own things (#8264), on the land as the game has it: each by its place's stone, at its real size.
import { expect, test } from "bun:test";
import { CANAL_WATER } from "../src/world/canal.ts";
import { landscape } from "../src/world/landform.ts";
import { build } from "../src/world/prop-models/index.ts";
import { against, canalside, placeByStones, propsOf, VALLEY_N } from "../src/world/props.ts";
import { pointAt, TRAILS, WORLD } from "../src/world/trail.ts";

// The canyons and mesas, on a copy: WORLD is every test file's, and without them everything fits anywhere.
const t = TRAILS.get(VALLEY_N)!, all = placeByStones(t, landscape({ ...WORLD })), of = (id: string, from: typeof all = all) => from.filter((p) => p.kind.id === id);
const flat = [...propsOf(VALLEY_N)]; // what `against` and `canalside` read
const off = (p: { x: number; z: number }) => { let d = Infinity; for (let s = 0; s < t.length; s += 2) { const q = pointAt(t, s); d = Math.min(d, Math.hypot(q.x - p.x, q.z - p.z)); } return d; };

test("each stands by its own place, clear of the path", () => {
  for (const [id, k, n, near] of [["toltec-warrior", 0, 4, 60], ["monarch-fir", 4, 3, 60], ["cuicuilco", 6, 1, 130], ["trajinera", 8, 2, 90]] as const) {
    expect({ id, n: of(id).length }).toEqual({ id, n });
    for (const p of of(id)) expect({ id, near: Math.hypot(p.x - t.stones[k]!.x, p.z - t.stones[k]!.z) < near, clear: off(p) > (p.kind.round ? p.kind.solid![0] : Math.max(...p.kind.foot)) + 5 }).toEqual({ id, near: true, clear: true });
  }
});

test("each is as big as the real one", () => {
  // metres: a warrior of Tula 4.6 tall, Cuicuilco about 110 across and 20 high, a trajinera's canal over 20 long, an axolotl 25 to 45 cm
  for (const [id, axis, lo, hi] of [["toltec-warrior", "y", 4.55, 4.65], ["cuicuilco", "y", 20, 23], ["monarch-fir", "y", 11, 12], ["axolotl", "x", 0.25, 0.45]] as const) {
    const g = build(id, 0, id === "axolotl"); g.computeBoundingBox();
    const b = g.boundingBox!, size = axis === "y" ? b.max.y : b.max.x - b.min.x;
    expect({ id, fits: size >= lo && size <= hi, size }).toEqual({ id, fits: true, size });
    expect(of(id).every((p) => id === "axolotl" || p.s === 1)).toBe(true);
  }
});

test("the axolotls float in their canal, near the bank you stand on, and you can't walk into it", () => {
  const axolotls = of("axolotl", flat);
  expect(axolotls.length).toBe(8);
  for (const a of axolotls) {
    const { p, up } = a.home!;
    expect(up).toBe(CANAL_WATER);
    expect(against(a.x, a.z, { x: a.from.x, z: a.from.z })).toBe(true);
    expect(Math.hypot(a.x - a.from.x, a.z - a.from.z)).toBeLessThan(Math.hypot(p.x - p.from.x, p.z - p.from.z));
  }
});

test("willows line the canals and grow nowhere else in the Valley's dry ground; the pyramid is solid all round", () => {
  const boat = of("trajinera", flat)[0]!, pyramid = of("cuicuilco", flat)[0]!;
  expect(canalside(boat.x, boat.z + 14)).toBe(true);
  expect(canalside(t.stones[0]!.x, t.stones[0]!.z)).toBe(false);
  for (const a of [0, 1, 2, 3, 4, 5]) { const at = (r: number) => ({ x: pyramid.x + Math.cos(a) * r, z: pyramid.z + Math.sin(a) * r }); expect(against(at(55).x, at(55).z, at(62))).toBe(true); expect(against(at(60).x, at(60).z, at(62))).toBe(false); }
});

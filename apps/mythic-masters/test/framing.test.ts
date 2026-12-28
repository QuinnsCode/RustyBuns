// The camera shows the thing the moment is about (#8482, src/framing.ts): in the case file, in "Identified" and on the
// trail, the whole subject is on screen, off the words, on a wide screen, a phone and a phone on its side.
import { expect, test } from "bun:test";
import { identified, intro, type Subject } from "../src/casefile.ts";
import type { StageShot } from "../src/director.ts";
import { besidePage, reachOf, turnTo, type Screen, type View } from "../src/framing.ts";
import { body, creature, ROSTER } from "../src/roster.ts";

const SCREENS: Record<string, Screen> = { desk: { w: 1280, h: 720 }, phone: { w: 390, h: 844 }, side: { w: 844, h: 390 } };
const FOE = { x: 6, y: 0, z: 0 }, YOU = { x: -6, y: 0, z: 0 };
type P = { x: number; y: number; z: number };
/** Where a point lands on the screen, 0 to 1 from the top left, as three's lookAt and perspective put it there. */
function seen(s: StageShot, { w, h }: Screen, p: P, lens = 55) {
  const sub = (a: P, b: P) => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z }), dot = (a: P, b: P) => a.x * b.x + a.y * b.y + a.z * b.z, unit = (a: P) => { const l = Math.hypot(a.x, a.y, a.z); return { x: a.x / l, y: a.y / l, z: a.z / l }; };
  const f = unit(sub(s.at, s.from)), r = unit({ x: -f.z, y: 0, z: f.x }), u = { x: r.y * f.z - r.z * f.y, y: r.z * f.x - r.x * f.z, z: r.x * f.y - r.y * f.x }, d = sub(p, s.from), deep = dot(d, f), k = Math.tan((s.fov ?? lens) * Math.PI / 360);
  return { x: 0.5 + dot(d, r) / (deep * k * w / h) / 2, y: 0.5 - dot(d, u) / (deep * k) / 2, deep };
}
const subject = (id: string, known: Subject["known"]): Subject => ({ id, name: creature(id).name, sub: "", kind: "wild", known, bound: 8, place: "x", region: "y", tier: "common", heightM: 1, massKg: 9, signature: "z", origin: "w" });

test("every creature's case file and its Identified show it whole, under the name and over the caption, at every size", () => {
  const off: string[] = [];
  for (const [size, screen] of Object.entries(SCREENS)) for (const { id } of ROSTER) {
    const b = body(creature(id)), v: View = { yaw: Math.PI, reach: reachOf(b), screen, you: YOU, within: 15 };
    const scenes = { new: intro(subject(id, "new"), FOE, b.height, 0, v), known: intro(subject(id, "known"), FOE, b.height, 0, v), named: identified(id, "x", 4, FOE, b.height, false, v) };
    for (const [name, s] of Object.entries(scenes)) for (const u of [0, 0.4, 0.75]) {
      const shot = s.shot!(s.seconds * u)!, foot = seen(shot, screen, FOE), head = seen(shot, screen, { ...FOE, y: b.height }), bar = 0.11;
      // the caption's box starts 64 px over the bottom bar and is at least 50 px high; on its side a phone has the words in the middle, so it is to their right
      const under = size === "side" ? foot.x > 0.77 && foot.x < 0.97 && foot.y < 1 - bar : foot.x > 0.1 && foot.x < 0.9 && foot.y < 1 - bar - 114 / screen.h;
      if (!(head.deep > 0 && head.y > bar && under)) off.push(`${size} ${id} ${name} ${u}: ${head.y.toFixed(2)} to ${foot.y.toFixed(2)}`);
    }
  }
  expect(off).toEqual([]);
});

test("right beside you when it is bound, it is still seen past you, and from inside the ring", () => {
  for (const at of [{ x: 0, y: 0, z: 0 }, { x: 13, y: 0, z: 3 }, { x: -9, y: 0, z: -11 }]) for (const yaw of [0, 2, 4]) {
    const you = { x: at.x + Math.cos(yaw) * 2, y: 0, z: at.z + Math.sin(yaw) * 2 }, { from } = identified("squonk", "Squonk", 4, at, 1.1, false, { yaw, reach: 1.1, screen: SCREENS.desk!, you, within: 15 }).shot!(3)!;
    const to = { x: from.x - at.x, z: from.z - at.z }, l = Math.hypot(to.x, to.z), past = Math.abs((you.x - at.x) * to.z - (you.z - at.z) * to.x) / l, front = ((you.x - at.x) * to.x + (you.z - at.z) * to.z) > 0;
    expect({ at, yaw, clear: !front || past > 1.5, inside: Math.hypot(from.x, from.z) < 15.5 }).toEqual({ at, yaw, clear: true, inside: true });
  }
});

test("on the trail the camera turns, rests, and hands over with the thing beside the page; with reduced motion nothing moves", () => {
  for (const screen of Object.values(SCREENS)) for (const still of [false, true]) {
    const at = { x: 40, y: 2, z: -9 }, s = turnTo({ at, tall: 2.6, reach: 3.6, yaw: 1 }, { yaw: 0, reach: 3.6, screen, you: { x: 43, y: 2, z: -5 }, still }, 0.14, 55, () => 0);
    const end = s.shot!(s.seconds - 0.01)!, mid = seen(end, screen, { ...at, y: 3.3 }), c = besidePage(screen);
    expect({ held: end.mix, across: mid.x > c.left && mid.x < c.right, down: mid.y > c.top && mid.y < c.bottom }).toEqual({ held: 1, across: true, down: true });
    expect(s.shot!(0)!.mix).toBe(still ? 1 : 0);
  }
  const held = identified("squonk", "Squonk", 4, FOE, 1.1, false, { yaw: 0, reach: 1, screen: SCREENS.desk!, still: true });
  for (let t = 0.5; t < held.seconds; t += 0.5) expect(held.shot!(t)).toEqual(held.shot!(0));
});

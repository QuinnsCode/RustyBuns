// How every creature comes in (#8425, src/entrances.ts): nobody without a way in, every one inside its time and its ring,
// and the order a fight starts in: the entrance, its case file, then the two cards.
import { expect, test } from "bun:test";
import { intro } from "../src/casefile.ts";
import { arrival, Director, faceoff } from "../src/director.ts";
import { entrance, ENTRANCE_SHORT, entranceSeconds, entranceSounds, ENTRANCES, staged, type Ring } from "../src/entrances.ts";
import { body, creature, ROSTER } from "../src/roster.ts";

const HOME = { x: 6, y: 0, z: 0 }, YOU = { x: -6, y: 0, z: 0 };
const ring = (id: string, aspect = 16 / 9): Ring => { const b = body(creature(id)), y = body(creature("hodag")); return { foe: { pos: HOME, tall: b.height, round: b.radius }, you: { pos: YOU, tall: y.height, round: y.radius }, aspect }; };
const finite = (o: object): boolean => Object.values(o).every((v) => typeof v === "number" ? Number.isFinite(v) : v && typeof v === "object" ? finite(v) : true);

test("every creature in the roster has a way in, and no two that share one share a habit, a voice and an air", () => {
  expect(ROSTER.filter((c) => !Object.hasOwn(ENTRANCES, c.id)).map((c) => c.id)).toEqual([]);
  const looks = Object.values(ENTRANCES).map((e) => [e.way, e.habit, e.voice, e.air].join(" "));
  expect(looks.filter((l, i) => looks.indexOf(l) !== i)).toEqual([]);
});

test("each runs 4 to 7 s, is heard before it ends, and stops in front of you, on the ground, facing you", () => {
  for (const { id } of ROSTER) for (const aspect of [16 / 9, 390 / 844]) {
    const r = ring(id, aspect), s = staged(id, r)!, end = s.pose(s.seconds);
    expect({ id, fits: s.seconds >= 4 && s.seconds <= 7, heard: entranceSounds(id).every(([at]) => at < entranceSeconds(id)) }).toEqual({ id, fits: true, heard: true });
    for (let t = 0; t <= s.seconds; t += 0.1) {
      const e = s.pose(t), cam = s.film.at(t);
      expect({ id, t, ok: finite(e.at) && finite({ ...cam }) && Number.isFinite(e.yaw), above: cam.from.y > 0.1 }).toEqual({ id, t, ok: true, above: true });
      // never through you
      expect({ id, t, clear: e.at.y > 1 || Math.hypot(e.at.x - YOU.x, e.at.z - YOU.z) > r.you.round + r.foe.round * 0.5 }).toEqual({ id, t, clear: true });
    }
    expect(end.at.y).toBeLessThan(0.3);
    expect(Math.cos(end.yaw - Math.PI)).toBeGreaterThan(0.99);
  }
});

test("the short one is its last second and a half, and with reduced motion the camera never moves", () => {
  const short = entrance("kelpie", ring("kelpie"), { short: true })!;
  expect(short.seconds).toBeCloseTo(ENTRANCE_SHORT);
  expect(short.enter!(0).t).toBeCloseTo(entranceSeconds("kelpie") - ENTRANCE_SHORT);
  const still = entrance("roc", ring("roc"), { still: true })!, at = (t: number) => { const { from, at: to, fov } = still.shot!(t)!; return { from, to, fov }; };
  for (let t = 0.5; t < still.seconds; t += 0.5) expect(at(t)).toEqual(at(0));
});

test("a fight opens on the entrance, then the case file, then both cards, whatever was on; a key ends only the one on", () => {
  const d = new Director(), seen: string[] = [], card = { name: "x", sub: "", art: null, tier: "common" };
  const step = (n: number, skip = false) => { for (let i = 0; i < n; i++) { d.step(1 / 30, skip && i === 0); const id = d.beat?.id; if (id && seen.at(-1) !== id) seen.push(id); } };
  d.play(arrival(1, HOME, YOU)); // walked into while the region still shows itself off
  d.play(entrance("splintercat", ring("splintercat"))!);
  d.play(intro({ id: "splintercat", name: "Splintercat", sub: "", kind: "wild", known: "new", bound: 0, place: "", region: "", tier: "common", heightM: 1, massKg: 9, signature: "", origin: "" }, HOME, 1, 0));
  expect(d.play(faceoff(card, card, HOME))).toBe(true);
  step(5, true);
  step(20);
  expect(d.stage.enter?.id).toBe("splintercat");
  step(30, true);
  expect(seen).toEqual(["arrival", "entrance", "standoff"]);
  expect(d.stage.enter).toBeNull();
  step(330);
  expect(seen).toEqual(["arrival", "entrance", "standoff", "faceoff"]);
  expect(d.beat).toBeNull();
});

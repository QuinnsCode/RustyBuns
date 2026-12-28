// The cities (#8225): each is one place you can walk the whole of, and everyone in it can be found.
import { describe, expect, test } from "bun:test";
import * as THREE from "three";
import { hasTrail } from "../src/journey.ts";
import { REGIONS } from "../src/regions.ts";
import { beside, blocked, CITIES, cityAt, clearBack, firstStretch, GATE, heard, outside, passers, peopleOf, standY, step, WHO, type City, type P3 } from "../src/world/cities.ts";
import { buildCity } from "../src/world/city-view.ts";
import { pointAt, TRAILS } from "../src/world/trail.ts";

/** Everywhere you can walk to from the gate, on a 0.5 m grid (and the height you are at there). */
function reach(c: City) {
  const G = 0.5, key = (p: P3) => `${Math.round(p.x / G)},${Math.round(p.z / G)},${Math.round(p.y / 0.5)}`;
  const seen = new Map<string, P3>([[key(GATE), GATE]]), todo: P3[] = [GATE];
  while (todo.length) {
    const at = todo.pop()!;
    for (const [dx, dz] of [[G, 0], [-G, 0], [0, G], [0, -G]] as const) {
      // in short steps, as a frame's walk is
      let p = at;
      for (let i = 0; i < 5; i++) p = step(c.plan, p, dx / 5, dz / 5);
      if (Math.abs(p.x - at.x - dx) > 0.01 || Math.abs(p.z - at.z - dz) > 0.01 || seen.has(key(p))) continue;
      seen.set(key(p), p); todo.push(p);
    }
  }
  return [...seen.values()];
}

describe("the cities (#8225)", () => {
  test("one in each playable region, its gate beside the first stretch of the trail and off the path", () => {
    expect([...CITIES.keys()].sort()).toEqual(REGIONS.filter(hasTrail).map((g) => g.n).sort());
    for (const c of CITIES.values()) {
      const t = TRAILS.get(c.n)!;
      let near = Infinity;
      for (let s = 0; s < firstStretch(t); s += 4) { const p = pointAt(t, s); near = Math.min(near, Math.hypot(p.x - c.door.x, p.z - c.door.z)); expect(cityAt(p.x, p.z)).toBeUndefined(); }
      expect(near).toBeLessThan(90);
    }
  });

  for (const c of CITIES.values()) test(`${c.name}: 12 to 20 buildings, some height, and the six are all in reach by day and by night`, () => {
    const p = c.plan, spots = reach(c), ys = spots.map((s) => s.y);
    expect(p.buildings.length).toBeGreaterThanOrEqual(12); expect(p.buildings.length).toBeLessThanOrEqual(20);
    expect(Math.max(...ys) - Math.min(...ys)).toBeGreaterThan(1.2);
    expect(peopleOf(c.n).map((x) => x.id)).toEqual([...WHO]);
    for (const dark of [false, true]) for (const who of peopleOf(c.n)) {
      const at = who.at[dark ? "night" : "day"];
      expect([who.id, dark, standY(p, at.x, at.z, at.y) !== null, blocked(p, at.x, at.y, at.z, 0.2)]).toEqual([who.id, dark, true, false]);
      expect([who.id, dark, spots.some((s) => beside(c.n, s, dark)?.id === who.id)]).toEqual([who.id, dark, true]);
    }
    expect(spots.some(outside)).toBe(true);
  });

  for (const c of CITIES.values()) test(`${c.name}: the passers-by keep to the streets, and fewer are out after dark`, () => {
    let day = 0, night = 0;
    for (let t = 0; t < 600; t += 0.7) for (const dark of [false, true]) {
      const all = passers(c, t, dark);
      if (dark) night = all.length; else day = all.length;
      for (const p of all) if (standY(c.plan, p.x, p.z, p.y) === null || blocked(c.plan, p.x, p.y, p.z, 0.15)) throw new Error(`${c.name}: passer ${p.id} is off the street at ${p.x.toFixed(1)}, ${p.y.toFixed(1)}, ${p.z.toFixed(1)}`);
    }
    expect(day).toBeGreaterThanOrEqual(10); expect(day).toBeLessThanOrEqual(20); expect(night).toBeLessThan(day);
  });

  test("the case lane hears who you talked to, and what it says is said in place of their line", () => {
    expect(heard(1, "barkeep", true)).not.toBe(heard(1, "barkeep", false));
    const asked: string[] = [], ask = (place: string, dark: boolean) => { asked.push(`${place} ${dark}`); return place.endsWith("kid") ? "Junie: It walks at two." : null; };
    expect(heard(1, "kid", true, ask)).toBe("Junie: It walks at two.");
    expect(heard(1, "doctor", false, ask)).toStartWith("Doc Applegate: ");
    expect(asked).toEqual(["city:1:kid true", "city:1:doctor false"]);
  });

  test("the camera comes in close with a wall behind you, and stands off with none", () => {
    const p = CITIES.get(1)!.plan;
    expect(clearBack(p, { x: 0, y: 0, z: -20 }, 0, 1, 6, 2.6)).toBe(6);
    expect(clearBack(p, { x: -5, y: 0, z: -16.5 }, -1, 0, 6, 2.6)).toBeLessThan(2);
  });

  // The camera comes in for walls only, so beside a shop it stood over the awning and the awning filled the screen (#8515).
  for (const n of [1, 2]) test(`${CITIES.get(n)!.name}: along its shop fronts, whichever way you look, no awning is drawn between the camera and you`, () => {
    const c = CITIES.get(n)!, p = c.plan, room = buildCity(c), awnings = room.group.getObjectByName("awnings");
    if (!(awnings instanceof THREE.Mesh)) throw new Error("no awnings");
    const g: THREE.BufferGeometry = awnings.geometry, all = g.drawRange.count, ray = new THREE.Raycaster(), from = new THREE.Vector3(), way = new THREE.Vector3();
    // A ray tries every triangle, so it is only sent when a box round some 24 of them is in its way (#8529).
    const pos = Array.from(g.getAttribute("position").array), sight = new THREE.Box3(), touch = new THREE.Vector3();
    const boxes = Array.from({ length: Math.ceil(pos.length / 216) }, (_, i) => new THREE.Box3().setFromArray(pos.slice(i * 216, (i + 1) * 216)));
    const between = (cam: P3, at: P3) => {
      way.set(at.x, at.y + 1.2, at.z); sight.setFromPoints([from.set(cam.x, cam.y, cam.z), way]); ray.far = way.sub(from).length(); ray.set(from, way.normalize());
      return boxes.some((b) => b.intersectsBox(sight) && ray.ray.intersectBox(b, touch)) && ray.intersectObject(awnings, false).length > 0;
    };
    let hid = 0, turns = 0, walks = 0;
    for (const b of p.buildings.filter((x) => x.sign)) for (const off of [0.8, 2]) for (let i = 0; i < 12; i++) {
      const [ox, oz] = ({ n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] } as const)[b.face], a = (i / 12) * Math.PI * 2, dx = Math.sin(a), dz = Math.cos(a);
      room.clearSight({ x: 0, y: 90, z: 0 }, { x: 0, y: 89, z: 0 }); // from high over the gate: every awning is back
      let drawn = g.drawRange.count; walks++;
      expect(drawn).toBe(all);
      for (let u = -b.w / 2 - 2; u <= b.w / 2 + 2; u += 0.25) {
        const x = b.x + ox * (b.d / 2 + off) + oz * u, z = b.z + oz * (b.d / 2 + off) + ox * u, y = standY(p, x, z, b.y);
        if (y === null || blocked(p, x, y, z)) continue;
        // where view.ts holds the camera
        const at = { x, y, z }, back = clearBack(p, at, dx, dz, 6.2, 2.7), cam = { x: x + dx * back, y: y + 2.1 + 0.6 * (back / 6.2), z: z + dz * back };
        g.setDrawRange(0, Infinity); const inWay = between(cam, at); if (inWay) hid++; g.setDrawRange(0, drawn);
        room.clearSight(cam, at);
        if (g.drawRange.count !== drawn) { turns++; drawn = g.drawRange.count; }
        // what is drawn is some of them all: with none in the way there is nothing to look for
        if (inWay && between(cam, at)) throw new Error(`an awning hides you at ${x.toFixed(1)}, ${z.toFixed(1)}`);
      }
    }
    room.dispose();
    expect(hid).toBeGreaterThan(100); // it was in the way often enough to be worth the test
    expect(turns / walks).toBeLessThan(2); // an awning goes once and comes back once as you pass: it never flickers
  });
});

import { describe, expect, test } from "bun:test";
import * as THREE from "three";
import { buildTown } from "../src/world/town-view.ts";
import { hasTrail, newJourney } from "../src/journey.ts";
import { REGIONS } from "../src/regions.ts";
import { arrive, poiById } from "../src/world/poi.ts";
import { CLUES, DONE, take, type Spot } from "../src/world/hunts.ts";
import { beside, DOORSTEP, free, KITS, line, outside, roomAt, step, toLocal, toWorld, TOWNS, type Town } from "../src/world/towns.ts";

/** Walks town `t` through `via` in 10 cm steps, the way a held key does; where you end up. */
function walk(t: Town, from: Spot, ...via: Spot[]): Spot {
  let at = from;
  for (const to of via) for (let i = 0; i < 400; i++) {
    const dx = to.x - at.x, dz = to.z - at.z, d = Math.hypot(dx, dz);
    if (d < 0.05) break;
    at = step(t, at, (dx / d) * Math.min(0.1, d), (dz / d) * Math.min(0.1, d));
  }
  return at;
}
const townIn = (n: number, ok: (t: Town) => boolean = () => true) => [...TOWNS.values()].find((t) => t.n === n && ok(t))!;

describe("towns as pockets (#3966)", () => {
  // The camera walks out through the walls, and the room next door's own wall used to fill the screen (#8505).
  test("wherever you stand in two towns and whichever way you look, nothing is drawn between the camera and you", () => {
    let blocked = 0;
    for (const t of [townIn(1), townIn(2)]) {
      const room = buildTown({ ...t, people: [] }), ray = new THREE.Raycaster(), from = new THREE.Vector3(), to = new THREE.Vector3();
      room.group.position.set(40, 3, -70); room.group.rotation.y = t.yaw; room.group.updateMatrixWorld(true);
      const solid = room.group.children.filter((o) => o instanceof THREE.Mesh);
      const between = (at: Spot, cam: { x: number; y: number; z: number }) => {
        from.set(cam.x, cam.y, cam.z).applyMatrix4(room.group.matrixWorld); to.set(at.x, 1.2, at.z).applyMatrix4(room.group.matrixWorld).sub(from);
        ray.far = to.length(); ray.set(from, to.normalize());
        return ray.intersectObjects(solid.filter((o) => o.visible), false).length > 0;
      };
      for (const r of t.kit.rooms) for (let x = r.x0 + 0.5; x < r.x1; x += 1.5) for (let z = r.z0 + 0.5; z < r.z1; z += 1.5) {
        if (!free(t, x, z)) continue;
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * Math.PI * 2, cam = { x: x - Math.sin(a) * 4.6, y: 2.4, z: z + Math.cos(a) * 4.6 };
          for (const o of solid) o.visible = true;
          if (between({ x, z }, cam)) blocked++;
          room.clearSight(cam, { x, z });
          expect(between({ x, z }, cam)).toBe(false);
          expect(solid.filter((o) => !o.visible).length).toBeLessThan(solid.length / 3); // the rest of the town stays
        }
      }
      room.dispose();
    }
    expect(blocked).toBeGreaterThan(100); // it was in the way often enough to be worth the test
  });

  test("every sighting board hangs in a town whose front door is the board's place, two per playable region", () => {
    for (const g of REGIONS.filter(hasTrail)) expect([g.n, [...TOWNS.values()].filter((t) => t.n === g.n).length]).toEqual([g.n, 2]);
    for (const t of TOWNS.values()) {
      expect(poiById(t.id)?.kind).toBe("board");
      // the door is the place you walk up to on the open ground, and the town turns round it
      expect(arrive(t.door, new Set()).map((p) => p.id)).toContain(t.id);
      const read = t.kit.board.read, back = toLocal(t, toWorld(t, read));
      expect([+back.x.toFixed(6), +back.z.toFixed(6)]).toEqual([read.x, read.z]);
    }
  });

  test("a visit: in at the door, the board past the counter, a word with everyone through the three rooms, and out", () => {
    const j = newJourney(["hodag", "squonk", "jackalope"])!, t = townIn(1);
    // the counter is in the way of a beeline to the back wall
    expect(walk(t, DOORSTEP, { x: 0, z: -8 }).z).toBeCloseTo(-6, 1);
    // round the end of it to the board
    const atBoard = walk(t, DOORSTEP, { x: 2.6, z: -4.4 }, { x: 4.6, z: -4.4 }, t.kit.board.read);
    expect(beside(t, atBoard)).toEqual({ board: true });
    // the witness is one of the people inside, and says something different once the contract is taken and once it's closed
    const witness = t.people.find((p) => p.who === t.hunt.witness)!;
    const said = [line(t, witness, undefined)];
    take(j, t.id);
    said.push(line(t, witness, j.hunts![t.id]), line(t, witness, CLUES), line(t, witness, DONE));
    expect(new Set(said).size).toBe(4);
    // the gas station on the left, the motel office on the right, each through its doorway (behind the witness, who
    // leans on the counter)
    const gas = walk(t, atBoard, { x: 4.6, z: -4.8 }, { x: -8, z: -4.8 }, { x: -8.3, z: -4.2 });
    expect([roomAt(t, gas)?.id, beside(t, gas)]).toEqual(["gas", { person: t.people.find((p) => p.id === "clerk")! }]);
    const motel = walk(t, gas, { x: -8, z: -4.8 }, { x: 7, z: -4.8 }, { x: 7, z: -3.7 }, { x: 9.7, z: -3.9 });
    expect([roomAt(t, motel)?.id, beside(t, motel)]).toEqual(["motel", { person: t.people.find((p) => p.id === "manager")! }]);
    // and back out of the front door onto the street
    const out = walk(t, motel, { x: 7, z: -3.7 }, { x: 7, z: -4.8 }, { x: 0, z: -4.8 }, { x: 0, z: 1.5 });
    expect(outside(out)).toBe(true);
  });

  test("a hollow's town is its own: the union hall's board, the company store and the boarding house, in their own words (#7565)", () => {
    const t = townIn(2);
    expect(t.kit.rooms.map((r) => r.id)).toEqual(["store", "hall", "boarding"]);
    // in between the benches, along the hall to the board on its back wall
    const atBoard = walk(t, DOORSTEP, { x: 0, z: -4.8 }, { x: 4.6, z: -4.8 }, t.kit.board.read);
    expect([roomAt(t, atBoard)?.id, beside(t, atBoard)]).toEqual(["hall", { board: true }]);
    // the company store through the left doorway, the boarding house through the right
    const store = walk(t, atBoard, { x: 4.6, z: -4.8 }, { x: -10, z: -4.8 });
    const clerk = t.people.find((p) => p.id === "clerk")!, landlady = t.people.find((p) => p.id === "manager")!;
    expect([roomAt(t, store)?.id, beside(t, store)]).toEqual(["store", { person: clerk }]);
    const boarding = walk(t, store, { x: 11, z: -4.8 });
    expect([roomAt(t, boarding)?.id, beside(t, boarding)]).toEqual(["boarding", { person: landlady }]);
    // they talk like the hollow, not the Pine Barrens, and pass a faction's rumour on in their own name
    expect(line(t, clerk, undefined)).toBe(`Store clerk: Scrip or cash, don't matter to me no more. Whatever's up the hollow past ${t.name}, it ain't been in to settle its tab.`);
    expect(line(t, landlady, DONE)).toStartWith("Landlady: The boys are sitting out on the porch");
    expect(line(t, clerk, undefined, ["Clerk: He bought every bag we had."], 1)).toBe("Store clerk: He bought every bag we had.");
    const out = walk(t, boarding, { x: 0, z: -4.8 }, { x: 0, z: 1.5 });
    expect(outside(out)).toBe(true);
  });

  test("every region's kit: the floor is all one piece, and the board, everyone in it and the door out are reachable (#7565)", () => {
    const G = 0.1, key = (i: number, k: number) => i * 1000 + k;
    for (const kit of KITS.values()) {
      const real = [...TOWNS.values()].filter((t) => t.n === kit.n);
      expect([kit.n, real.length]).toEqual([kit.n, 2]);
      // its towns as they are, and one with a witness by the board as well as all three staff
      const witness = { id: "witness" as const, who: "Birdwatcher", at: kit.byBoard, room: kit.rooms[1].id };
      for (const t of [...real, { ...real[0]!, people: [...real[0]!.people.filter((p) => p.id !== "witness"), witness] }]) {
        const x0 = kit.rooms[0].x0 - 1, at = (i: number, k: number) => ({ x: x0 + i * G, z: -10 + k * G });
        const cols = Math.ceil((kit.rooms[2].x1 + 1 - x0) / G), rows = Math.ceil(12 / G);
        const seen = new Set<number>(), todo: [number, number][] = [[Math.round((DOORSTEP.x - x0) / G), Math.round((DOORSTEP.z + 10) / G)]];
        seen.add(key(...todo[0]!));
        const hits = new Set<string>();
        while (todo.length) {
          const [i, k] = todo.pop()!, here = at(i, k), by = beside(t, here);
          if (by) hits.add("board" in by ? "board" : by.person.id);
          if (outside(here)) hits.add("out");
          for (const [di, dk] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
            const ni = i + di, nk = k + dk, n = at(ni, nk);
            if (ni < 0 || nk < 0 || ni > cols || nk > rows || seen.has(key(ni, nk)) || !free(t, n.x, n.z)) continue;
            seen.add(key(ni, nk)); todo.push([ni, nk]);
          }
        }
        // the whole floor is one piece: no free spot you can't walk to from the door
        let stranded = 0;
        for (let i = 0; i <= cols; i++) for (let k = 0; k <= rows; k++) { const s = at(i, k); if (free(t, s.x, s.z) && !seen.has(key(i, k))) stranded++; }
        expect([kit.n, stranded]).toEqual([kit.n, 0]);
        expect([kit.n, [...hits].sort()]).toEqual([kit.n, ["board", "out", ...t.people.map((p) => p.id)].sort()]);
      }
    }
  });

  test("on a second visit the staff pass on a rumour about the factions; the witness never does", () => {
    const t = [...TOWNS.values()].find((x) => x.hunt.witness !== x.kit.staff[1].who)!;
    const cook = t.people.find((p) => p.id === "cook")!, witness = t.people.find((p) => p.who === t.hunt.witness)!;
    const rumours = ["Diner cook: They weighed the coffee.", "Diner cook: They left a form for a tip.", "Clerk: He bought every bag we had."];
    expect(rumours.slice(0, 2).map((r) => r.replace("Diner cook", cook.who))).toContain(line(t, cook, undefined, rumours, 1));
    expect(line(t, witness, undefined, rumours, 1)).toBe(line(t, witness, undefined));
    // a first visit, or nothing heard: everyone says what they always said
    for (const p of t.people) for (const [heard, visit] of [[rumours, 0], [[], 1]] as const) expect(line(t, p, undefined, heard, visit)).toBe(line(t, p, undefined));
  });
});

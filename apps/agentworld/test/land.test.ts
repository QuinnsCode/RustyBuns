// What a world's frame says its land is: kept only when it is well formed. What passes the plot's edge is kept too: the
// galaxy cuts it there (border.test.ts).
import { describe, expect, test } from "bun:test";
import { cameBy, DAY, landFrom, PLOT, pose, walkable, WALLS } from "../src/land.ts";

const triangle = (x: number) => ({ p: [x, 0, 0, x + 1, 0, 0, x, 1, 0], c: "#3f7a3a" });
const copyAt = (x: number, big = 1) => [big, 0, 0, 0, 0, big, 0, 0, 0, 0, big, 0, x, 0, 0, 1];

describe("a plot's land", () => {
  test.each([
    ["a shape on the plot", triangle(10), true],
    ["copies on the plot", { ...triangle(0), m: copyAt(PLOT / 2 - 6) }, true],
    ["a shape past the edge, for the galaxy to cut", triangle(PLOT), true],
    ["a copy stretched through the ceiling", { ...triangle(0), m: copyAt(0, 500) }, false],
    ["a face pointing at a corner that isn't there", { ...triangle(0), i: [0, 1, 9] }, false],
  ] as const)("%s", (_, part, kept) => {
    expect(landFrom({ parts: [part] }) !== null).toBe(kept);
  });

  const night = { ...DAY, top: "#0b0824", weather: "rain", smoke: [{ x: 5, y: 12, z: -5 }], cars: true } as const;
  test.each([
    ["is kept with the land", night, true],
    ["with a colour that isn't one is left behind", { ...night, top: "url(x)" }, false],
    ["with fog pulled over everyone is left behind", { ...night, far: 1 }, false],
    ["with smoke over a neighbour is left behind", { ...night, smoke: [{ x: PLOT, y: 12, z: 0 }] }, false],
  ])("a mood %s", (_, mood, kept) => {
    const land = landFrom({ parts: [triangle(0)], mood });
    expect(land?.parts).toHaveLength(1);
    expect(land?.mood?.top).toBe(kept ? night.top : undefined);
  });

  test.each([[null], [{ parts: "all of it" }], [{ parts: [{ p: [0, 0, 0], c: "url(x)" }] }]])("is nothing when the frame says %j", (said) => {
    expect(landFrom(said)).toBeNull();
  });
});

describe("what moves on a land", () => {
  // About 21 units from its mover's spot at its farthest corner.
  const rider = { ...triangle(20), a: 0 };
  const lap = { at: [0, 0, 0], path: [-60, 10, 0, 60, 10, 0], s: 10 };
  test.each([
    ["a part going round a loop on its plot", lap, true],
    ["a part spinning in place", { at: [20, 5, 20], spin: 1 }, true],
    ["a part whose loop runs past the edge, for the galaxy to cut", { ...lap, path: [-60, 10, 0, PLOT, 10, 0] }, true],
    ["a part whose loop climbs through the ceiling", { ...lap, path: [-60, 10, 0, 60, 400, 0] }, false],
    ["a part spinning at a slant", { at: [20, 5, 20], spin: 1, axis: "z", yaw: 0.6 }, true],
    ["a part facing further round than a turn goes", { at: [20, 5, 20], spin: 1, yaw: 4 }, false],
    ["a part riding a mover that isn't one", { at: [0, 0], spin: 99 }, false],
  ] as const)("%s", (_, mover, kept) => {
    const land = landFrom({ parts: [triangle(0), rider], moves: [mover] });
    expect(land?.parts.some((p) => p.a === 0)).toBe(kept);
    // The still shapes stand either way.
    expect(land?.parts.some((p) => p.a === undefined)).toBe(true);
  });

  test("a path loops: half a lap later it is at the far end, facing the way it goes, and back at the start a lap on", () => {
    const m = { at: [0, 0, 0], path: [-60, 10, 0, 60, 10, 0], s: 10 };
    expect(pose(m, 5)).toMatchObject({ x: 60, y: 10, z: 0 });
    expect(pose(m, 2.5).yaw).toBeCloseTo(Math.PI / 2);
    expect(pose(m, 10)).toMatchObject({ x: -60, z: 0 });
    // A slant is kept standing still, and adds to the way a path turns it.
    expect(pose({ at: [0, 0, 0], spin: 1, axis: "z", yaw: 0.6 }, 2)).toMatchObject({ yaw: 0.6, turn: 2 });
    expect(pose({ ...m, yaw: 0.6 }, 2.5).yaw).toBeCloseTo(Math.PI / 2 + 0.6);
    // A hammer's beat: up slowly, then down fast, resting at the bottom.
    const hammer = { at: [0, 5, 0], swing: 1, slam: true, rate: 2 * Math.PI };
    expect([0, 0.4, 0.8, 0.9, 1].map((t) => +pose(hammer, t).turn.toFixed(2))).toEqual([0, 0.5, 1, 0.5, 0]);
  });

  test("a ride is kept only on a mover that stays on the plot, and bounce and chimes are bounded", () => {
    const on = { at: [0, 0, 0], path: [-60, 10, 0, 60, 10, 0] }, off = { at: [0, 0, 0], path: [-60, 10, 0, 105, 10, 0] };
    const said = (mover: object) => landFrom({ parts: [triangle(0), rider], moves: [mover], ride: { a: 0, x: -60, z: 0, r: 8 }, hop: 3, chimes: [{ x: 0, z: 0, r: 10, f: 660 }] });
    expect(said(on)?.ride).toEqual({ a: 0, x: -60, z: 0, r: 8 });
    expect(said(off)?.ride).toBeUndefined();
    expect([said(on)?.hop, said(on)?.chimes?.length]).toEqual([3, 1]);
    expect(landFrom({ parts: [triangle(0)], hop: 99, chimes: [{ x: PLOT, z: 0, r: 10, f: 660 }] })).toEqual({ parts: [triangle(0)] });
  });
});

describe("a train that comes by its stop", () => {
  // Out from the stop and back in 10 s: within 6 of it for the first and last half second of each lap.
  const train = { at: [0, 0, 0], path: [-60, 10, 0, 60, 10, 0], s: 10 }, stop = { a: 0, x: -60, z: 0, r: 6 };
  test.each([
    ["between two frames 2 s apart, away from the stop at both", 9, 11, true],
    ["just now, on your first frame at the stop", 10, 10, true],
    ["a lap or more ago, after a hidden tab", 3, 9000, true],
    ["not in this frame", 4, 4.1, false],
    ["before you stood there", 11, 11, false],
  ] as const)("%s", (_, from, to, came) => expect(cameBy(train, stop, from, to)).toBe(came));
});

describe("a plot's walls", () => {
  const grid = (walls: [number, number][]) => Array.from({ length: WALLS * WALLS }, (_, n) => (walls.some(([i, j]) => j * WALLS + i === n) ? "1" : "0")).join("");
  test("stop a walker where the world put them, and nowhere else", () => {
    const land = landFrom({ parts: [triangle(0)], solid: grid([[16, 16]]) });
    expect([walkable(land, 16.5 / WALLS, 16.5 / WALLS), walkable(land, 0.1, 0.9), walkable(land, 17.5 / WALLS, 16.5 / WALLS)]).toEqual([false, true, true]);
  });
  test.each([["too short", "1".repeat(10)], ["not walls", "x".repeat(WALLS * WALLS)], ["a list", [1, 0]]])("that are %s are left behind; the shapes stand", (_, solid) => {
    const land = landFrom({ parts: [triangle(0)], solid });
    expect([land?.parts.length, land?.solid, walkable(land, 0.5, 0.5)]).toEqual([1, undefined, true]);
  });
});

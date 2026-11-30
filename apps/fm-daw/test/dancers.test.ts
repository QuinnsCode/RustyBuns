// The crowd on Desert Gathering's floor (src/studio/dancers.ts): a dozen people in front of the stacks, a pace apart,
// none on a seat, on an instrument or in the way in, the same for everyone.
import { expect, test } from "bun:test";
import { floorSpots } from "../src/studio/dancers.ts";
import { inStage, thingBox } from "../src/studio/room.ts";
import { SCORING_HALL } from "../src/studio/rooms/index.ts";
import { DESERT_GATHERING } from "../src/studio/rooms/desert-gathering.ts";

test("the desert's dancers stand in front of the wall, a pace apart, clear of the seats and the way in", () => {
  const def = DESERT_GATHERING, spots = floorSpots(def, 12, 4319);
  expect(spots.length).toBe(12);
  expect(floorSpots(def, 12, 4319)).toEqual(spots);
  const wallZ = Math.max(...def.outdoor!.stacks.map((s) => s.at[1]));
  for (const p of spots) {
    expect(p.z).toBeGreaterThan(wallZ + 4);
    for (const s of def.spots) {
      const b = thingBox(s);
      expect(Math.hypot(p.x - s.at[0], p.z - s.at[1])).toBeGreaterThan(1.2);
      expect(Math.hypot(p.x - b.cx, p.z - b.cz)).toBeGreaterThan(Math.max(b.hw, b.hd));
    }
    expect(Math.hypot(p.x - def.door.at[0], p.z - def.door.at[1])).toBeGreaterThan(1.5);
    for (const q of spots) if (q !== p) expect(Math.hypot(p.x - q.x, p.z - q.z)).toBeGreaterThan(0.85);
  }
});

// Indoors: an event's room built with a stage, or with decks and their club stacks, has its crowd too (#6619).
test("a built room with a stage gets a crowd in front of it, inside the walls and off the deck", () => {
  const stage = { at: [0, -SCORING_HALL.size.d / 2 + 3] as [number, number], yaw: 0, w: 8, d: 4 };
  const def = { ...SCORING_HALL, spots: [], stage }, spots = floorSpots(def, 12, 9);
  expect(spots.length).toBeGreaterThanOrEqual(8);
  for (const p of spots) {
    expect(Math.abs(p.x)).toBeLessThan(def.size.w / 2);
    expect(Math.abs(p.z)).toBeLessThan(def.size.d / 2);
    expect(inStage(stage, p.x, p.z, 0.5)).toBe(false);
    expect(p.z).toBeGreaterThan(stage.at[1] + stage.d / 2); // out in front of the deck
    expect(Math.abs(p.yaw)).toBeLessThan(1); // facing the stage (yaw 0 faces -z)
  }
});

test("a room with only decks gets a crowd out in front of them, none in a room with nothing to face", () => {
  const dj = DESERT_GATHERING.spots.find((s) => s.kind === "dj")!;
  const decks = { ...SCORING_HALL, spots: [{ ...dj, at: [0, -SCORING_HALL.size.d / 2 + 2] as [number, number], yaw: Math.PI }] };
  const spots = floorSpots(decks, 12, 9);
  expect(spots.length).toBeGreaterThanOrEqual(8);
  for (const p of spots) expect(p.z).toBeGreaterThan(decks.spots[0]!.at[1] + 1);
  expect(floorSpots({ ...SCORING_HALL, spots: [] }, 12, 9)).toEqual([]);
});

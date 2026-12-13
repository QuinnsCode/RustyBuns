// Things added to a room in 3D are solid (#7556): a drum kit put in the middle of the floor stops you at its
// footprint, turned the way it faces, while an app screen on the same spot stays walk-through. No DOM: the groove
// takes the `added` edit, the room is rebuilt from it as the page does (roomWith), and a body walks.
import { expect, test } from "bun:test";
import { apply } from "../src/project.ts";
import { demoProject } from "../src/presets.ts";
import { roomWith } from "../src/studio/instrument.ts";
import { newJam, walkTo, RADIUS } from "../src/studio/jam.ts";
import type { StudioDef } from "../src/studio/room.ts";

const BARE: StudioDef = {
  id: "bare", name: "A bare room", size: { w: 10, d: 10, h: 3 },
  colors: { floor: "#806040", walls: "#cccccc", ceiling: "#eeeeee", trim: "#333333" },
  walls: [], spots: [], door: { at: [0, 4], yaw: 0 },
};

test("walking at a drum kit added in 3D stops at its footprint; an app screen on the same spot you walk through", () => {
  // nothing in the way: from the door straight across the room
  const empty = newJam(BARE);
  walkTo(empty, 0, -3);
  expect(empty.me.z).toBeCloseTo(-3, 1);

  // a kit in the middle, turned a quarter so its 1.6 m width runs along the walk
  const groove = apply(demoProject(), { t: "added", added: [{ key: "kit-1", id: "kit", form: "3d", at: [0, 0], yaw: Math.PI / 2 }] });
  const me = newJam(roomWith(BARE, groove));
  walkTo(me, 0, -3);
  expect(me.me.z).toBeCloseTo(0.8 + RADIUS, 1);
  expect(me.me.x).toBeCloseTo(0, 1);

  // a screen is only a way into an app's page: it doesn't block
  const screen = apply(demoProject(), { t: "added", added: [{ key: "qdaw-1", id: "qdaw-screen", form: "app", at: [0, 0], yaw: 0 }] });
  const by = newJam(roomWith(BARE, screen));
  walkTo(by, 0, -3);
  expect(by.me.z).toBeCloseTo(-3, 1);
});

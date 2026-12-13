// The join's Mix pick offers the mixing room (#7539).
import { expect, test } from "bun:test";
import { roomsFor } from "../src/join-picks.ts";

test("a Mix pick offers the mixing room first", () => {
  const [first] = roomsFor(["mix"]);
  expect(first?.studio).toBe("mixing-room");
  expect(first?.pic).toBe("mixing-room");
});

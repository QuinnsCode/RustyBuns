// The jam room's door while it waits (src/studio/door-wait.ts): it draws the panel that is coming, not one shape for all.
import { expect, test } from "bun:test";
import { waitFor } from "../src/studio/door-wait.ts";

test("a room's link waits on the room's entry panel, named from the link, whatever the last visit saw", () => {
  expect(waitFor("?room=way-in&studio=desert-gathering&name=Friday%20jam", "lobby 3")).toEqual({ panel: "room", guest: false, rooms: 0, title: "Friday jam" });
  expect(waitFor("?room=way-in", null).title).toBe("way-in");
  // a link the door won't read is the bare door
  expect(waitFor("?room=Not_A_Room", "out 0").panel).toBe("out");
});

test("the bare door waits on what this browser saw last, and a first visit or a kept value it can't read on sign-in", () => {
  expect(waitFor("", "lobby 4")).toEqual({ panel: "lobby", guest: false, rooms: 4, title: "" });
  expect(waitFor("", "guest 0")).toEqual({ panel: "lobby", guest: true, rooms: 0, title: "" });
  for (const kept of [null, "", "lobby", "lobby 99", "{\"panel\":\"lobby\"}"]) expect(waitFor("", kept).panel).toBe("out");
});

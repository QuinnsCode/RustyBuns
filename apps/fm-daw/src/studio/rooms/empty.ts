// The empty room (#8095): the studio builder's blank page. Four plain walls, a wooden floor, the door and the ceiling's
// downlights; no seat, booth or prop in it, so you put in only what you want. /rooms.html?start=empty opens on it.
import type { StudioDef } from "../room.ts";

export const EMPTY_ROOM: StudioDef = {
  id: "empty", name: "Empty room",
  about: "Nothing in it yet: plain walls, a wooden floor, the door and the lights. Put in only what you want.",
  size: { w: 8, d: 8, h: 3.2 },
  colors: { floor: "#8c7459", walls: "#c9c4bb", ceiling: "#e4e1dc", trim: "#9a7650" },
  walls: [],
  spots: [],
  door: { at: [0, 3.2], yaw: 0 },
};

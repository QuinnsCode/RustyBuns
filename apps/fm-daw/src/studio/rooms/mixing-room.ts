// The mixing room: the live room's control room as a room of its own, for when the job is the mix, not the take.
// The same big desk (console-desk.ts) faces a wide window between two soffits with their main monitors (control-room.ts
// dresses it, as it does the live room's booth), but the room past the glass stands empty and dark: no band, nothing
// to wait for. Nearfields on stands either side of the desk, racks of outboard down both walls, a couch at the back
// for whoever came along to listen. Carpet, wood and absorbers keep it dry, so what you hear is the speakers, not the
// room. Our own room, not after any studio.
import type { StudioDef } from "../room.ts";
import { colors } from "./kit.ts";

const Q = Math.PI / 2;

export const MIXING_ROOM: StudioDef = {
  id: "mixing-room", name: "The mixing room",
  about: "A control room of its own: the big desk before a wide window with the main monitors set in the wood either side, nearfields on stands, racks of outboard down the walls and a couch at the back. The room past the glass stands empty. Carpet, wood and absorbers keep it dry, so you hear the speakers, not the room.",
  size: { w: 7, d: 10, h: 3.2 },
  colors: { ...colors("carpet", "wood", "ceilingTile"), floor: "#3b3430", walls: "#5e3b22", trim: "#9a7650" },
  // the back wall is the dark empty room's, past the glass
  materials: { floor: "carpet", ceiling: "ceilingTile", walls: { front: "wood", back: "drywall", left: "wood", right: "wood" } },
  panels: [{ wall: "front", material: "slats", m2: 6 }, { wall: "left", material: "panel", m2: 4 }, { wall: "right", material: "panel", m2: 4 }],
  walls: [
    // the window wall: solid ends for the soffits and their monitors (control-room.ts), the glass between them
    { from: [-3.5, -2.5], to: [-2.3, -2.5], material: "wood" },
    { from: [-2.3, -2.5], to: [2.3, -2.5], glass: true },
    { from: [2.3, -2.5], to: [3.5, -2.5], material: "wood" },
  ],
  spots: [
    // the console (console-desk.ts), as long as the live room's, looking through the glass
    { id: "desk", kind: "desk", label: "the desk", at: [0, -0.6], yaw: 0, thing: { w: 3.6, d: 1.15, h: 0.85, ahead: 0.9, color: "#2b2d31" } },
    { id: "couch", kind: "couch", label: "the couch", at: [-1.6, 3.8], yaw: 0, thing: { w: 2, d: 0.8, h: 0.45, ahead: -0.15, color: "#6b4a2c" } },
  ],
  door: { at: [-3.1, 1.6], yaw: -0.75 },
  props: [
    // nearfields on stands either side of the desk, toed in at the chair
    { kind: "monitor", at: [-2.25, -1.25], yaw: Math.PI - 0.4, w: 0.45, d: 0.4, h: 1.3, color: "#1e1f22" },
    { kind: "monitor", at: [2.25, -1.25], yaw: Math.PI + 0.4, w: 0.45, d: 0.4, h: 1.3, color: "#1e1f22" },
    // racks of outboard down both walls, beside the chair
    { kind: "rack", at: [-3.15, 0.4], yaw: -Q, w: 1.6, d: 0.6, h: 1.2, color: "#2a2a2c", seed: 71 },
    { kind: "rack", at: [3.15, 0.4], yaw: Q, w: 1.6, d: 0.6, h: 1.2, color: "#2a2a2c", seed: 72 },
    // a rug under the couch, a lamp beside it and one on the desk, a plant in the corner
    { kind: "rug", at: [-1.6, 3.6], yaw: 0, w: 2.3, d: 1.8, h: 0.01, color: "#4a2e24" },
    { kind: "lamp", at: [-3.05, 3.8], yaw: 0, w: 0.4, d: 0.4, h: 1.4, color: "#c88a4a" },
    { kind: "lamp", at: [1.45, -1.1], yaw: 0, w: 0.22, d: 0.22, h: 0.4, y: 0.85, color: "#3a2a1a" },
    { kind: "plant", at: [-3.05, 4.65], yaw: 0, w: 0.5, d: 0.5, h: 1.1, color: "#6a4a2e", seed: 73 },
  ],
  // the gear wall in the front right corner, behind the chair, facing the desk
  gear: { at: [1.9, 2], yaw: Math.PI },
};

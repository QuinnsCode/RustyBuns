// The gear room's spots: you land at one, not on a list. Each is a place in the room with one thing to do there: what it
// is called, one line, one button, and where the view sits while you choose. The start card (menu-card.ts) says it and
// the camera (main.ts) glides from one to the next. The spot you were at last is the one you land at. Pure: no DOM.
import { check, oneOf } from "@rustybuns/util/guard";
import { facing, type Pose } from "./guide-cam.ts";
import type { Vec3 } from "./room.ts";
import { BENCH_AT, COMPUTER_AT } from "./lounge-plan.ts";

export const SPOT_IDS = ["music", "gear", "design", "learn", "show"] as const;
export type SpotId = (typeof SPOT_IDS)[number];
/** What a button does: open a page, walk in where you stand, or start your next lesson. */
export type SpotGo = { say: string; href: string } | { say: string; run: "play" | "lesson" };
export interface Spot { id: SpotId; tab: string; at: string; line: string; go: SpotGo; also?: SpotGo; eye: Vec3; look: Vec3 }

/** The venue to practice in: the one you built, else the desert gathering (studio/main.ts reads `studio=yours`). */
export const PRACTICE = "/jam.html?start=keys&studio=yours";

export const SPOTS: readonly Spot[] = [
  { id: "music", tab: "Make music", at: "The computer", line: "Make a track, from a first beat to a finished song.", go: { say: "Sit down", href: "/desk" },
    eye: [COMPUTER_AT[0] - 1.2, 1.3, COMPUTER_AT[1] + 0.25], look: [COMPUTER_AT[0], 0.98, COMPUTER_AT[1]] },
  { id: "gear", tab: "Gear up", at: "The guitar amp", line: "Plug in a guitar, add pedals, and hear your sound.", go: { say: "Plug in", run: "play" },
    eye: [0.5, 1.3, -1.8], look: [0.68, 1.05, -2.8] },
  { id: "design", tab: "Design", at: "The CAD bench", line: "Change a pedal's circuit and hear what it does.", go: { say: "Open the bench", href: "/builder.html" }, also: { say: "Build a speaker", href: "/speakers.html" },
    eye: [BENCH_AT[0] + 1.25, 1.5, BENCH_AT[1] - 0.25], look: [BENCH_AT[0], 1.05, BENCH_AT[1]] },
  { id: "learn", tab: "Learn", at: "The chalkboard", line: "Learn on the real gear, one step at a time.", go: { say: "Start the lesson", run: "lesson" },
    eye: [0.05, 1.7, -0.6], look: [0.05, 2.1, -3] },
  { id: "show", tab: "Play live", at: "The loading door", line: "Set up a live show, or practice at the venue.", go: { say: "Set up a show", href: "/rooms.html" }, also: { say: "Practice there", href: PRACTICE },
    eye: [0.6, 1.6, 2.3], look: [0.6, 1.25, 6] },
];
export const spotOf = (id: SpotId): Spot => SPOTS.find((s) => s.id === id) ?? SPOTS[0]!;

/** Where the view sits at a spot. A tall screen sees less to each side, so it stands further back; the card covers the
 *  bottom of the screen, so the view looks a little under the thing and it shows above the card. */
export function spotView(s: Spot, aspect: number): Pose {
  const back = aspect < 1 ? 1.35 : 1, [ex, ey, ez] = s.eye, [x, y, z] = s.look;
  const p = facing([x + (ex - x) * back, ey, z + (ez - z) * back], s.look);
  return { ...p, pitch: p.pitch - 0.2 };
}

const KEY = "qollab-studio:spot";
/** The spot you land at: the one the link names (?spot=design), else the last one you were at, else the computer. */
export function landAt(search: string, store: Pick<Storage, "getItem"> = localStorage): SpotId {
  const g = oneOf(SPOT_IDS), asked = check(g, new URLSearchParams(search).get("spot"));
  try { return asked ?? check(g, store.getItem(KEY)) ?? "music"; } catch { return asked ?? "music"; }
}
export function keepSpot(id: SpotId, store: Pick<Storage, "setItem"> = localStorage) {
  try { store.setItem(KEY, id); } catch { /* private window: this visit only */ }
}

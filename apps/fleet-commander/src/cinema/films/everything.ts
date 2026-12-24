// "The Last Breath", chapter four: everything both sides have. The Lantern's last line throws all of it at the
// Sovereign; the Resolute takes what was meant for the flagship and breaks; the Harrow burns the whole way in.
import type { Staging } from "../staging.ts";
import { CORE_GRADE, CORE_SKY, PI } from "./core.ts";

export const everything: Staging = {
  sky: CORE_SKY, grade: CORE_GRADE, hand: 0.8,
  actors: [
    { id: "flagship", kind: "dreadnought", at: [-640, -30, 60], vel: [7, 0, 0], drive: 0.8 },
    { id: "resolute", kind: "destroyer", at: [-300, 30, -170], vel: [9, 0, 0.5], turn: [0.06, 0, -0.05], spin: [0, 0, 0.004], dark: 25.8, breaks: { at: 26.4, cuts: [-0.32, 0.22], apart: 1.1 }, wounds: [{ at: 23.4, where: [0.1, 0.35, 0.3], size: 16 }, { at: 24.2, where: [-0.35, 0.3, 0.2], size: 20 }, { at: 25, where: [0.3, 0.3, -0.1], size: 14 }] },
    { id: "vigil", kind: "destroyer", at: [-400, -46, 260], vel: [9, 0, -0.6], turn: [-0.05, 0, 0.04] },
    { id: "anchor", kind: "frigate", at: [-190, 8, 60], vel: [8, 0, 0] },
    { id: "open-hand", kind: "carrier", at: [470, 6, 10], vel: [-3, 0, 0], turn: [PI - 0.25, 0, 0.04] },
    { id: "harrow", kind: "cruiser", at: [330, 44, -150], vel: [-13, -0.5, 4], turn: [PI + 0.28, 0, 0], wounds: [{ at: 15.2, where: [0.4, 0.2, 0.4], size: 14 }, { at: 16.1, where: [-0.1, 0.3, -0.3], size: 17 }] },
    { id: "chance", kind: "cruiser", at: [270, -36, 160], vel: [-6, 0, 0], turn: [PI - 0.12, 0, -0.06], dark: 16.9, breaks: { at: 17.3, cuts: [0.08], apart: 1.3 }, wounds: [{ at: 16.6, where: [0.3, 0.2, 0.4], size: 14 }] },
    { id: "wall", kind: "bulwark", at: [350, -14, 70], vel: [-5, 0, 0], turn: [PI, 0, 0] },
    { id: "gull", kind: "corvette", at: [180, 30, 20], vel: [-24, 1, 3], turn: [PI + 0.1, 0, 0.3] },
    { id: "tern", kind: "corvette", at: [200, -10, -60], vel: [-26, 2, -2], turn: [PI - 0.1, 0, -0.35] },
    { id: "swift", kind: "corvette", at: [210, 4, 120], vel: [-22, 0, 1], turn: [PI, 0, 0.2] },
  ],
  volleys: [
    ...([["flagship", "open-hand"], ["flagship", "wall"], ["vigil", "chance"], ["resolute", "harrow"], ["vigil", "wall"]] as const).flatMap(([a, b], i) => [
      { from: { on: a, where: [0.35, 0.5, i % 2 ? 0.35 : -0.35] }, to: { on: b }, gun: "bolt", side: "navy", start: 0, end: 40, every: 0.34, spread: [26, 12, 22] },
      { from: { on: a, where: [-0.1, 0.5, i % 2 ? -0.4 : 0.4] }, to: { on: b }, gun: "bolt", side: "navy", start: 0.2, end: 40, every: 0.5, spread: [40, 22, 40], miss: true },
    ] as const),
    ...([["open-hand", "flagship"], ["harrow", "resolute"], ["chance", "vigil"], ["wall", "resolute"], ["harrow", "anchor"]] as const).flatMap(([a, b], i) => [
      { from: { on: a, where: [0.4, 0.6, i % 2 ? 0.3 : -0.3] }, to: { on: b }, gun: "bolt", side: "rim", start: 0.1, end: 40, every: 0.42, spread: [34, 12, 26] },
      { from: { on: a, where: [0, 0.6, 0] }, to: { on: b }, gun: "bolt", side: "rim", start: 0.4, end: 40, every: 0.6, spread: [50, 26, 50], miss: true },
    ] as const),
    // Point defence: streams walked across the strike, and the curtain between the fleets.
    ...([[0.5, 0.3], [0.1, -0.4], [-0.3, 0.4], [-0.6, -0.3]] as const).flatMap(([x, z], i) => [
      { from: { on: "flagship", where: [x, 0.4, z] }, to: [-60, 20, 40 - i * 30], gun: "pdc", side: "navy", start: 4, end: 40, every: 0.045, spread: [34, 14, 34] },
      { from: { on: "resolute", where: [x, 0.35, z] }, to: [-20, 40, -120 + i * 40], gun: "pdc", side: "navy", start: 3, end: 24, every: 0.05, spread: [30, 14, 30] },
      { from: { on: "wall", where: [x, 0.5, z] }, to: [140, 0, 40 + i * 20], gun: "pdc", side: "rim", start: 2, end: 40, every: 0.06, spread: [36, 14, 36] },
    ] as const),
    { from: { on: "flagship", where: [0.6, 0.4, 0.2] }, to: [-70, 16, 30], gun: "flak", side: "navy", start: 3, end: 40, every: 0.05, spread: [70, 44, 170] },
    { from: { on: "resolute", where: [0.4, 0.4, 0.2] }, to: [-60, 30, -110], gun: "flak", side: "navy", start: 3, end: 24, every: 0.07, spread: [60, 40, 90] },
    { from: { on: "flagship", where: [0.95, 0.12, 0] }, to: { on: "chance" }, gun: "lance", side: "navy", start: 16.7, end: 17.3, every: 0.3, spread: 6 },
    { from: { on: "flagship", where: [0.95, 0.12, 0] }, to: { on: "harrow" }, gun: "lance", side: "navy", start: 34, end: 34.7, every: 0.3, spread: 6 },
    { from: { on: "harrow", where: [0.6, 0, 0] }, to: { on: "resolute" }, gun: "torp", side: "rim", start: 19.6, end: 22, every: 0.5, spread: 16 },
  ],
  flights: [
    { id: "hornets", side: "rim", role: "interceptor", count: 34, spread: [46, 22, 46], path: [[0, 400, 20, 20], [6, 120, 34, -10], [11, -90, 44, -60], [15, -260, 20, 20], [20, -420, 60, 120], [28, -200, 40, 40], [38, -300, 20, 0]], lost: { count: 26, from: 5, to: 22 } },
    { id: "lancers", side: "rim", role: "bomber", count: 18, spread: [40, 14, 40], path: [[1, 420, -4, -10], [9, 60, 6, -40], [15, -160, 20, -110], [21, -330, 60, -160], [30, -600, 90, -200]], lost: { count: 12, from: 8, to: 18 } },
    { id: "darts", side: "navy", role: "interceptor", count: 26, spread: [40, 18, 40], path: [[0, -520, 40, 0], [6, -120, 40, 10], [11, 60, 20, -30], [16, 200, 30, 40], [22, 60, 60, 120], [32, -100, 30, -40]], lost: { count: 11, from: 6, to: 24 } },
    { id: "mauls", side: "navy", role: "bomber", count: 14, spread: [26, 10, 34], path: [[6, -420, 10, 200], [12, -80, 14, 190], [16, 160, -10, 175], [19, 330, 10, 120], [25, 520, 70, 60]], lost: { count: 5, from: 11, to: 17 } },
  ],
  // Before the lines meet: the flagship's tubes by the numbers, and hers off the racks through a patrol that never landed.
  launches: [
    { kind: "tubes", id: "salvo", from: "flagship", role: "interceptor", at: 0.7, salvos: 4, every: 0.9, until: 11 },
    { kind: "racks", id: "scramble", from: "open-hand", role: "interceptor", count: 22, side: 1, at: 5.9, over: 2.6, toward: [1, 0.9, 0.1], until: 11 },
    // The Tidewall is close to port: that side stays strapped in.
    { kind: "racks", id: "still-aboard", from: "open-hand", role: "interceptor", count: 22, side: -1, at: 90, over: 1 },
  ],
  patrols: [{ id: "loose", from: "open-hand", role: "interceptor", count: 9, over: true }, { id: "loose-shrikes", from: "open-hand", role: "escort", count: 5, over: true }],
  blasts: [
    { at: 20.6, where: { on: "resolute", where: [0.6, 0.2, -0.2] }, size: 8 },
    { at: 34.9, where: { on: "harrow", where: [0.5, 0, 0] }, size: 24, kind: "kill" },
  ],
  wreck: [{ at: [0, -10, 0], spread: [420, 120, 380], count: 260, size: 9 }, { at: [60, -40, 90], spread: [240, 60, 200], count: 120, size: 5, side: "navy" }],
};

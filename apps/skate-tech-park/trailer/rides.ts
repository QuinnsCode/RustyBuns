// Every line the trailer rides, as the moves an agent sends (skate_line in src/agent.ts): where the board is put down, how fast,
// and what it does. Found by riding thousands of lines through the sim and keeping the ones that land with the park's landmark in
// view; shoot.ts says so if a change to the feel makes one of them fall.
type Mark = [right: number, up: number, back: number];
export interface Ride {
  park: string;
  weather: string;
  at: { x: number; z: number; yaw: number; speed: number };
  /** The way to the landmark, in radians: the camera keeps the board between itself and that. */
  face: number;
  /** Where cameras stand and look, in metres right of, above and back from the board, facing the landmark. */
  marks: Record<string, Mark>;
  /** The cameras stand where the board is at this second of the ride and let it go by, in place of going with it. */
  stay?: number;
  moves: readonly { seconds: number; push?: number; steer?: number; ollie?: boolean; trick?: string; jets?: boolean; manual?: string }[];
}
const MARKS: Ride["marks"] = {
  low: [1.5, 0.4, 4.8],
  low2: [0.4, 0.5, 4.3],
  side: [-3, 0.8, 4.2],
  side2: [-1.8, 0.7, 4.6],
  wide: [3, 1.5, 7.4],
  wide2: [1.4, 1.2, 6],
  look: [0, 2.4, -10],
};
export const RIDES: Record<string, Ride> = {
  hook: { park: "haleakala", weather: "dusk", at: { x: 232.99, z: -692.65, yaw: 1.5708, speed: 25.94 }, face: 2.012, marks: { ...MARKS, low: [1.2, 0.1, 4],side2: [-1.6, 0, 4] }, moves: [
    { seconds: 0.7167, push: 1, jets: true }, { seconds: 0.4, ollie: true }, { seconds: 0.65 }, { seconds: 1.2833, ollie: true, trick: "laser flip" }, { seconds: 0.4667, push: 1 }, { seconds: 1.1, ollie: true, trick: "double kickflip" }, { seconds: 1.2, push: 0.6 },
  ] },
  // behind a tent pitched on the meadow: it is nearer the camera than the board, and the board is still far bigger
  tent: { park: "yosemite-falls", weather: "noon", at: { x: 294.11, z: 214.45, yaw: -3.6699, speed: 15 }, face: -4.97, stay: 1.75, marks: { ...MARKS, side: [1.3, 0.5, 8.4], side2: [1.1, 0.45, 7.6], look: [1.2, 1.9, -10] }, moves: [
    { seconds: 1.1, push: 0.3 }, { seconds: 1.1, ollie: true, trick: "tre flip" }, { seconds: 1.5, push: 0.3 },
  ] },
  arch: { park: "arches", weather: "golden", at: { x: 5.73, z: -832.23, yaw: 2.3562, speed: 14.8 }, face: 1.51, marks: MARKS, moves: [
    { seconds: 1.6167, push: 1 }, { seconds: 0.3833, ollie: true }, { seconds: 0.7333 }, { seconds: 1.1333, ollie: true, trick: "nightmare flip" }, { seconds: 0.7667, manual: "tail" }, { seconds: 0.4167, push: 1 }, { seconds: 0.9, ollie: true, trick: "tre flip" }, { seconds: 1.2, push: 0.6 },
  ] },
  falls: { park: "yosemite-falls", weather: "noon", at: { x: -319.35, z: -822.19, yaw: -0.7854, speed: 17.87 }, face: -0.825, marks: { ...MARKS, low: [1.6, 1.7, 5.2],low2: [0.8, 1.8, 5],look: [1.4, 2.4, -10] }, moves: [
    { seconds: 1.2333, push: 1 }, { seconds: 0.35, ollie: true }, { seconds: 0.8333 }, { seconds: 1.15, ollie: true, trick: "kickflip" }, { seconds: 0.7333, manual: "tail" }, { seconds: 0.45, push: 1 }, { seconds: 1.1167, ollie: true, trick: "laser flip" }, { seconds: 1.2, push: 0.6 },
  ] },
  mesa: { park: "zion", weather: "golden", at: { x: 27.52, z: -923.57, yaw: -1.5708, speed: 20.25 }, face: 2.603, marks: MARKS, moves: [
    { seconds: 1.1, push: 1, jets: true }, { seconds: 0.3167, ollie: true }, { seconds: 0.75 }, { seconds: 1.0833, ollie: true, trick: "tre flip" }, { seconds: 0.5667, push: 1 }, { seconds: 0.9667, ollie: true, trick: "360 hardflip" }, { seconds: 1.2, push: 0.6 },
  ] },
  volcano: { park: "haleakala", weather: "dusk", at: { x: 555.32, z: -445.8, yaw: 0, speed: 26.88 }, face: 2.39, marks: MARKS, moves: [
    { seconds: 1.05, push: 1, jets: true }, { seconds: 0.3167, ollie: true }, { seconds: 0.4333 }, { seconds: 1.1167, ollie: true, trick: "kickflip" }, { seconds: 0.6833, manual: "tail" }, { seconds: 0.5333, push: 1 }, { seconds: 1.0167, ollie: true, trick: "360 shove-it" }, { seconds: 1.2, push: 0.6 },
  ] },
  geyser: { park: "old-faithful", weather: "noon", at: { x: -61.21, z: 101.43, yaw: -2.3562, speed: 22.74 }, face: 0.082, marks: { ...MARKS, look: [3, 2.4, -10] }, moves: [
    { seconds: 0.7333, push: 1, jets: true }, { seconds: 0.3, ollie: true }, { seconds: 0.6 }, { seconds: 0.9, ollie: true, trick: "360 hardflip" }, { seconds: 0.7667, manual: "tail" }, { seconds: 0.45, push: 1 }, { seconds: 1.1667, ollie: true, trick: "nightmare flip" }, { seconds: 1.2, push: 0.6 },
  ] },
  lava: { park: "hawaii-volcanoes", weather: "golden", at: { x: 546.89, z: -419.74, yaw: 2.3562, speed: 21.34 }, face: 3.018, marks: MARKS, moves: [
    { seconds: 0.65, push: 1, jets: true }, { seconds: 0.35, ollie: true }, { seconds: 0.75 }, { seconds: 1.2333, ollie: true, trick: "nightmare flip" }, { seconds: 0.7167, manual: "tail" }, { seconds: 0.5333, push: 1 }, { seconds: 1.05, ollie: true, trick: "tre flip" }, { seconds: 1.2, push: 0.6 },
  ] },
  river: { park: "yosemite-falls", weather: "golden", at: { x: -32, z: -923.57, yaw: 1.5708, speed: 25.35 }, face: -1.053, marks: MARKS, moves: [
    { seconds: 0.55, push: 1, jets: true }, { seconds: 0.4333, ollie: true }, { seconds: 0.7167 }, { seconds: 0.95, ollie: true, trick: "tre flip" }, { seconds: 0.75, manual: "tail" }, { seconds: 0.3667, push: 1 }, { seconds: 1.1, ollie: true, trick: "varial" }, { seconds: 1.2, push: 0.6 },
  ] },
  ledge: { park: "arches", weather: "noon", at: { x: 428.81, z: 435.02, yaw: -1.5708, speed: 23.96 }, face: 2.476, marks: MARKS, moves: [
    { seconds: 0.5667, push: 1, jets: true }, { seconds: 0.4833, ollie: true }, { seconds: 0.6667 }, { seconds: 1.1667, ollie: true, trick: "laser flip" }, { seconds: 0.8, manual: "tail" }, { seconds: 0.5, push: 1 }, { seconds: 0.9, ollie: true, trick: "360 hardflip" }, { seconds: 1.2, push: 0.6 },
  ] },
  cliff: { park: "zion", weather: "golden", at: { x: -193.51, z: -664.71, yaw: 0.7854, speed: 25.56 }, face: 2.554, marks: MARKS, moves: [
    { seconds: 1.05, push: 1, jets: true }, { seconds: 0.1167, ollie: true }, { seconds: 0.5667, trick: "tre flip" }, { seconds: 0.8167 }, { seconds: 0.8333, manual: "tail" }, { seconds: 0.4833, push: 1 }, { seconds: 0.9667, ollie: true, trick: "360 hardflip" }, { seconds: 1.2, push: 0.6 },
  ] },
  slide: { park: "arches", weather: "golden", at: { x: 289.5, z: -41.63, yaw: -0.7854, speed: 26.72 }, face: 2.156, marks: MARKS, moves: [
    { seconds: 0.4333, push: 1, jets: true }, { seconds: 0.35, ollie: true }, { seconds: 0.3833 }, { seconds: 0.8, ollie: true, trick: "nightmare flip" }, { seconds: 0.6167, manual: "tail" }, { seconds: 0.4833, push: 1 }, { seconds: 1.0833, ollie: true, trick: "nightmare flip" }, { seconds: 1.2, push: 0.6 },
  ] },
  rocket: { park: "zion", weather: "golden", at: { x: 92.83, z: -864.16, yaw: -2.3562, speed: 24.55 }, face: 2.706, marks: { ...MARKS, side: [-1.4, 0.6, 6], low: [0.6, 0.3, 5], look: [-0.6, 2, -10] }, moves: [
    { seconds: 1.4, push: 1, jets: true }, { seconds: 0.4333, ollie: true }, { seconds: 1.4 },
  ] },
  // the last shot, under the name: flat out the other way
  home: { park: "haleakala", weather: "dusk", at: { x: 382.1, z: -555.1, yaw: 3.2446, speed: 26 }, face: 2.195, marks: { ...MARKS, low: [0.6, 0.4, 5], wide: [1, 0.9, 7], look: [0.6, 2.6, -10] }, moves: [
    { seconds: 3.4, push: 1, jets: true },
  ] },
  // flat out past the volcano, on the jets the whole way
  launch: { park: "haleakala", weather: "dusk", at: { x: 516.4, z: -408, yaw: 1.3372, speed: 26 }, face: 2.387, marks: { ...MARKS, side: [-1.8, 0.7, 6], low: [-1.4, 0.3, 4.6], look: [-2.4, 1.8, -10] }, moves: [
    { seconds: 3, push: 1, jets: true },
  ] },
};

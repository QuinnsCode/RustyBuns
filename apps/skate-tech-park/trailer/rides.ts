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
  // from up here the kit round the line shows
  high: [2, 3.6, 10.5],
  high2: [0.6, 2.8, 8],
};
/** Off the top of Yosemite Falls: 161 m down and 148 m out in 4.4 s, with two flips and a grab on the way. */
const LEAP: Pick<Ride, "park" | "weather" | "at" | "moves"> = { park: "yosemite-falls", weather: "noon", at: { x: -627.8686, z: -663.9551, yaw: 1.6523, speed: 30.4604 }, moves: [
  { seconds: 0.9554, push: 1, jets: true }, { seconds: 1.3238, ollie: true, trick: "360 hardflip" }, { seconds: 0.8709, trick: "tre flip" }, { seconds: 0.6543, manual: "tail" }, { seconds: 2.5 },
] };
/** Up a 100 m rail on stilts, 14 m off the ground at its end. */
const RAIL: typeof LEAP = { park: "hawaii-volcanoes", weather: "golden", at: { x: 105.8717, z: 266.1391, yaw: 2.3563, speed: 25.9403 }, moves: [
  { seconds: 6.2037, push: 1, jets: true }, { seconds: 1.1654, ollie: true, trick: "tre flip" }, { seconds: 1.5 },
] };
/** Over the gap between two of Chiricahua's rock stacks, 27 m up. */
const STACKS: typeof LEAP = { park: "chiricahua", weather: "golden", at: { x: -138.3996, z: 50.6269, yaw: 1.5757, speed: 27.3303 }, moves: [
  { seconds: 1.7069, push: 1, jets: true }, { seconds: 0.9158, ollie: true, trick: "360 hardflip" }, { seconds: 0.6751, manual: "tail" }, { seconds: 1.5, push: 0.5 },
] };
/** The car off a cliff in Zion: 75 m down in 3 s, three times round on the way. */
const CLIFF: typeof LEAP = { park: "zion", weather: "noon", at: { x: -659.9721, z: 190.8783, yaw: 0.9453, speed: 26.7152 }, moves: [
  { seconds: 1.1151, push: 1, jets: true }, { seconds: 1.2314, ollie: true, trick: "double kickflip" }, { seconds: 0.9928, trick: "kickflip" }, { seconds: 2.5, push: 1, jets: true },
] };
export const RIDES: Record<string, Ride> = {
  hook: { park: "haleakala", weather: "dusk", at: { x: 232.99, z: -692.65, yaw: 1.5708, speed: 25.94 }, face: 2.012, marks: { ...MARKS, low: [1.2, 0.1, 4],side2: [-1.6, 0, 4] }, moves: [
    { seconds: 0.7167, push: 1, jets: true }, { seconds: 0.4, ollie: true }, { seconds: 0.65 }, { seconds: 1.2833, ollie: true, trick: "laser flip" }, { seconds: 0.4667, push: 1 }, { seconds: 1.1, ollie: true, trick: "double kickflip" }, { seconds: 1.2, push: 0.6 },
  ] },
  // rolls by behind a tent pitched on the meadow, its wheels on the grass: it is further off than the tent, and still far bigger
  tent: { park: "yosemite-falls", weather: "noon", at: { x: 294.11, z: 214.45, yaw: -3.6699, speed: 15 }, face: -4.97, stay: 1.75, marks: { ...MARKS, side: [1.3, 0.5, 8.4], side2: [1.1, 0.45, 7.6], look: [1.2, 1.9, -10] }, moves: [
    { seconds: 3.7, push: 0.3 },
  ] },
  // both on the arch's open side, where the ramps and blocks stand thickest
  arch: { park: "arches", weather: "noon", at: { x: 701.34, z: -738.95, yaw: 0.4408, speed: 16.03 }, face: 1.588, marks: MARKS, moves: [
    { seconds: 0.9832, push: 1 }, { seconds: 0.9676, ollie: true, trick: "360 hardflip" }, { seconds: 0.6702, manual: "tail" }, { seconds: 0.5471, push: 1 }, { seconds: 0.9789, ollie: true, trick: "double kickflip" }, { seconds: 1.4, push: 0.6 },
  ] },
  arch2: { park: "arches", weather: "noon", at: { x: 709.6, z: -720.79, yaw: 2.4816, speed: 17.66 }, face: 1.616, marks: MARKS, moves: [
    { seconds: 0.6841, push: 1 }, { seconds: 1.1704, ollie: true, trick: "tre flip" }, { seconds: 0.526, manual: "tail" }, { seconds: 0.6629, push: 1 }, { seconds: 1.0898, ollie: true, trick: "laser flip" }, { seconds: 1.4, push: 0.6 },
  ] },
  falls: { park: "yosemite-falls", weather: "noon", at: { x: -319.35, z: -822.19, yaw: -0.7854, speed: 17.87 }, face: -0.825, marks: { ...MARKS, low: [1.6, 1.7, 5.2],low2: [0.8, 1.8, 5],look: [1.4, 2.4, -10] }, moves: [
    { seconds: 1.2333, push: 1 }, { seconds: 0.35, ollie: true }, { seconds: 0.8333 }, { seconds: 1.15, ollie: true, trick: "kickflip" }, { seconds: 0.7333, manual: "tail" }, { seconds: 0.45, push: 1 }, { seconds: 1.1167, ollie: true, trick: "laser flip" }, { seconds: 1.2, push: 0.6 },
  ] },
  mesa: { park: "zion", weather: "golden", at: { x: 887.13, z: -17.03, yaw: -1.8656, speed: 19.43 }, face: -2.875, marks: MARKS, moves: [
    { seconds: 1.0981, push: 1 }, { seconds: 1.0974, ollie: true, trick: "double kickflip" }, { seconds: 0.7904, manual: "tail" }, { seconds: 0.321, push: 1 }, { seconds: 1.1866, ollie: true, trick: "nightmare flip" }, { seconds: 1.4, push: 0.6 },
  ] },
  // side on to the camera as it turns into the car, 9 m up
  volcano: { park: "haleakala", weather: "dusk", at: { x: 192.33, z: -48.25, yaw: 3.7596, speed: 21.74 }, face: 2.394, marks: { ...MARKS, low: [0.4, 0.3, 6.4] }, moves: [
    { seconds: 0.9208, push: 1 }, { seconds: 1.1081, ollie: true, trick: "360 hardflip" }, { seconds: 0.7285, manual: "tail" }, { seconds: 0.6137, push: 1 }, { seconds: 1.2096, ollie: true, trick: "double kickflip" }, { seconds: 1.4, push: 0.6 },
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
  rail: { ...RAIL, face: 2.6, marks: { ...MARKS, side: [1, -0.2, 9], side2: [0, 0.2, 7] } },
  railEnd: { ...RAIL, face: 4.756, marks: { ...MARKS, low: [0, -1, 9], low2: [0, -0.6, 7] } },
  // low behind it, over the edge with it, and the valley opens underneath
  lip: { ...LEAP, face: 1.6523, marks: { ...MARKS, wide: [0.9, 0.9, 5], wide2: [1.6, 2.6, 6.4], look: [0, -3.4, -10] } },
  leap: { ...LEAP, face: -1.2, marks: { ...MARKS, low: [0, -2, 8], low2: [0.6, -1.4, 6], look: [0, 1.6, -10] } },
  // from the valley floor, where it comes down
  land: { ...LEAP, face: -1.2, stay: 5.42, marks: { ...MARKS, wide: [2.4, 0.4, 8], wide2: [1.8, 0.2, 6.5] } },
  launch: { ...CLIFF, face: 2.69, marks: { ...MARKS, side: [-2.6, 2.7, 7.2], low: [-1, 0.9, 6.4], look: [0, -0.9, -10] } },
  // under it as it goes round, then where it comes down
  rocket: { ...CLIFF, face: 2.69, marks: { ...MARKS, side: [-1, -1.6, 7], low: [0.4, -1.2, 6], wide: [-1.6, 1.4, 7], wide2: [-0.6, 1.1, 6.2] } },
  stacks: { ...STACKS, face: 1.1, marks: { ...MARKS, low: [0.6, 0.6, 7], low2: [-0.4, 0.2, 6], look: [0, 1.4, -10] } },
  // the last shot, under the name: flat out the other way
  home: { park: "haleakala", weather: "dusk", at: { x: 382.1, z: -555.1, yaw: 3.2446, speed: 26 }, face: 2.195, marks: { ...MARKS, low: [0.6, 0.4, 5], wide: [1, 0.9, 7], look: [0.6, 2.6, -10] }, moves: [
    { seconds: 3.4, push: 1, jets: true },
  ] },
};

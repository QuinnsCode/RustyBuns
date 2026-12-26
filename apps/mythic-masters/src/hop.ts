// The dodge hop: a dash in, back or aside, each the way that kind of body does it. In, it bounds: chest up off the hinds, then
// down onto its front feet. Back, the front feet shove off, it sits over its haunches and lands on them, face still on its foe.
// Aside, it leans into the way it goes, its far legs push, and it lands on the near ones and rights itself.

/** `high`: how high it springs (of its height). `lean`: how far its body tips in and back, `roll` aside, `turn` how far the
 * shoulders lead a sidestep (radians). `sit`: how low it lands (of its height). `reach`: how long a crawler's body shoots out. */
export interface HopWay { high: number; lean: number; roll: number; turn: number; sit: number; reach: number }
export type HopKind = "canine" | "feline" | "hoofed" | "heavy" | "sprawl" | "biped" | "hare" | "winged" | "legless" | "plain";
export const HOPS: Record<HopKind, HopWay> = {
  // a dog springs flat and quick
  canine: { high: 0.15, lean: 0.24, roll: 0.16, turn: 0.18, sit: 0.05, reach: 0 },
  // a cat goes high off nothing and lands deep and soft
  feline: { high: 0.22, lean: 0.3, roll: 0.2, turn: 0.24, sit: 0.09, reach: 0 },
  // a horse skips stiff-legged, its back level
  hoofed: { high: 0.13, lean: 0.17, roll: 0.09, turn: 0.1, sit: 0.03, reach: 0 },
  // a bear heaves its whole weight over, barely off the ground, and thumps down
  heavy: { high: 0.06, lean: 0.15, roll: 0.13, turn: 0.12, sit: 0.1, reach: 0 },
  // a lizard skitters on its belly, the spine whipping round
  sprawl: { high: 0.03, lean: 0.05, roll: 0.05, turn: 0.42, sit: 0.03, reach: 0.05 },
  biped: { high: 0.1, lean: 0.2, roll: 0.2, turn: 0.22, sit: 0.07, reach: 0 },
  hare: { high: 0.34, lean: 0.3, roll: 0.18, turn: 0.2, sit: 0.08, reach: 0 },
  winged: { high: 0.2, lean: 0.24, roll: 0.24, turn: 0.15, sit: 0.05, reach: 0 },
  // nothing to jump with: it shoots out long and bunches up again
  legless: { high: 0, lean: 0.04, roll: 0.05, turn: 0.34, sit: 0.03, reach: 0.2 },
  plain: { high: 0.1, lean: 0.18, roll: 0.14, turn: 0.15, sit: 0.05, reach: 0 },
};
/** Frames a dash carries it (sim: a dash is over at 12), how many more it takes to settle once down, and how far ahead of
 * its body its feet dig in, in seconds of how fast it is going, at most `ahead` of its height. Slower than `stops` heights a
 * second it steps again. */
export const HOP = { long: 12, settle: 14, skid: 0.03, ahead: 0.2, stops: 3 } as const;

export interface Hop { lift: number; pitch: number; roll: number; yaw: number; dip: number; stretch: number }
/** The body `t` frames into a hop that goes `ahead` (-1 back to 1 in) and `side` (-1 to 1, 1 to its right). */
export function hopAt(w: HopWay, t: number, ahead: number, side: number): Hop {
  const p = Math.max(0, Math.min(1, t / HOP.long)), q = Math.max(0, Math.min(1, (t - HOP.long) / HOP.settle));
  const up = Math.sin(Math.PI * p ** 0.85), tip = Math.cos(Math.PI * p) * Math.min(1, p * 5), down = q > 0 ? Math.sin(Math.PI * q) * (1 - q) * 1.6 : 0;
  const into = Math.max(0, ahead), away = Math.max(0, -ahead), across = Math.abs(side);
  return {
    lift: w.high * up * (1 - 0.25 * away),
    pitch: w.lean * (into * (tip * 0.9 - up * 0.25) + away * (up * 0.95 - down * 0.5)) - down * w.lean * 0.3 * into,
    roll: side * w.roll * (tip - down * 0.35),
    yaw: -side * w.turn * up,
    dip: w.sit * down * (0.7 + 0.3 * across),
    stretch: w.reach * (up - down * 0.7),
  };
}

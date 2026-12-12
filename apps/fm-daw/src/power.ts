// Battery life for Qollab Studio's moving pictures. The order is stability, then speed, then battery: the music never
// waits for the picture (graphics.ts steps the picture down for it), and this file only asks the picture to draw less
// when that costs nothing you'd notice. Idle (no touch, key, mouse or pad for IDLE_MS, nothing playing) draws at
// IDLE_FPS. On battery, or with You > Look > Battery on Saver, it also never draws past BATTERY_FPS (a 120 Hz laptop
// screen otherwise draws twice as often) nor past BATTERY_SCALE pixels a point. Full power turns all of it off.
// A cap skips a draw, never a frame: walking, the clock and the sound still run every frame. Pure: no DOM; the
// You record (you.ts) reads POWERS in the Worker too, and power-watch.ts feeds it on the page.

export const POWERS = ["auto", "saver", "full"] as const;
export type Power = (typeof POWERS)[number];
export const POWER_WORDS: Record<Power, string> = { auto: "Auto", saver: "Saver", full: "Full power" };

/** No input for this long, and nothing playing, is idle. */
export const IDLE_MS = 8000;
export const IDLE_FPS = 30, IDLE_BATTERY_FPS = 20;
export const BATTERY_FPS = 60;
export const BATTERY_SCALE = 1.25;

export interface Need {
  power: Power;
  /** Running on battery: true, on the mains: false, the browser won't say: null. */
  battery: boolean | null;
  /** Since the last touch, key, mouse or pad (ms). */
  idleMs: number;
  /** Something is moving that you'd watch: the band playing, notes held, the camera flying. */
  busy: boolean;
}
/** Frames a second at most (0: the screen's own) and pixels a point at most (0: no ceiling). */
export interface PowerCap { cap: number; scale: number }

export function powerCap(n: Need): PowerCap {
  if (n.power === "full") return { cap: 0, scale: 0 };
  const saving = n.power === "saver" || n.battery === true, idle = !n.busy && n.idleMs >= IDLE_MS;
  return { cap: idle ? (saving ? IDLE_BATTERY_FPS : IDLE_FPS) : saving ? BATTERY_FPS : 0, scale: saving ? BATTERY_SCALE : 0 };
}

/** Two caps as one: the lower, where 0 means none. */
export const lowerCap = (a: number, b: number): number => (!a ? b : !b ? a : Math.min(a, b));

/** Whether to draw at `now` after the last draw at `last`, under `cap` (2 ms slack, so 60 on a 60 Hz screen keeps every frame). */
export const due = (now: number, last: number, cap: number): boolean => !cap || now - last >= 1000 / cap - 2;

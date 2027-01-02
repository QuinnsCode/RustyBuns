// A ball that jumps: the smallest game there is, for the samples and their tests. Metres and seconds.

export const HOP = { step: 1 / 60, jump: 7, fall: 20 } as const;
export interface Ball { y: number; vy: number }

/** One step: jump if asked and on the floor, then fall. */
export function hop(b: Ball, jump: boolean): void {
  if (jump && b.y === 0) b.vy = HOP.jump;
  b.vy -= HOP.fall * HOP.step;
  b.y = Math.max(0, b.y + b.vy * HOP.step);
  if (b.y === 0) b.vy = 0;
}

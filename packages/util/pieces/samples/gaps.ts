// The run for the jump sample and its test: floor with gaps in it, and a runner who never stops. Metres and seconds.
import { aloft, canJump, jump, JUMP_FEEL, keepPress, land, letGo, tickPress, weight, type Jumper, type JumpFeel } from "../../src/jump.ts";

export const RUN = { step: 1 / 60, speed: 5, jump: 6.5, fall: 20, every: 6, gap: 2 } as const;
/** The same jump, but a press counts only with both feet on the floor. */
export const PLAIN: JumpFeel = { ...JUMP_FEEL, late: 0, early: 0 };
export interface Runner extends Jumper { x: number; y: number; falls: number; held: boolean }
export const runner = (): Runner => ({ x: 0, y: 0, vy: 0, grounded: true, air: 0, jumpBuf: 0, falls: 0, held: false });

/** Is there floor at x? Each stretch of `every` metres ends in a gap. */
export const floorAt = (x: number): boolean => x % RUN.every < RUN.every - RUN.gap;

/** One step. `press` is true only on the step the button went down, `held` for as long as it stays down. */
export function run(r: Runner, press: boolean, held: boolean, feel?: JumpFeel): void {
  tickPress(r, RUN.step);
  if (press) { if (canJump(r, feel)) { jump(r, RUN.jump, feel); r.held = true; } else keepPress(r, feel); }
  if (r.held && !held) { if (r.vy > 0) letGo(r, RUN.jump, feel); r.held = false; }
  r.vy -= RUN.fall * weight(r, feel) * RUN.step;
  const was = r.y;
  r.x += RUN.speed * RUN.step;
  r.y += r.vy * RUN.step;
  if (!floorAt(r.x) || r.y > 0) return aloft(r, RUN.step);
  if (was < 0) { r.falls++; r.jumpBuf = 0; }   // met the far side from below: a fall, and back on top
  r.y = 0;
  if (land(r)) { jump(r, RUN.jump, feel); r.held = held; if (!held) letGo(r, RUN.jump, feel); }
}

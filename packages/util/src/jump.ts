// Jump feel: a jump pressed a moment late or a moment early still works, a tap is a short hop, and the fall is heavier
// than the rise. Plain numbers in the game's own player, so a save or a replay carries them. Card: pieces/jump.md.
// Side: shared

/** The numbers that make a jump feel fair. Seconds, and shares. */
export interface JumpFeel {
  /** How long after the feet leave an edge a press still jumps ("coyote time"). */
  late: number;
  /** How long a press made in the air is kept, to go off on landing. */
  early: number;
  /** Gravity on the way down, against the way up. */
  fall: number;
  /** Let go while rising and the climb is cut to this share of the jump's speed. 1: a tap jumps as high as a hold. */
  cut: number;
}
/** A person on foot, from our own games. Set all four to 0, 0, 1, 1 to feel what they do. */
export const JUMP_FEEL: JumpFeel = { late: 0.12, early: 0.12, fall: 1.35, cut: 0.55 };

/** What a jumper carries: put these in your player. `air` is seconds since its feet left the ground, `jumpBuf` seconds a kept press has left. */
export interface Jumper { vy: number; grounded: boolean; air: number; jumpBuf: number }

/** Would a press jump now? On the ground, or only just off an edge and not already on the way up. */
export const canJump = (j: Jumper, f = JUMP_FEEL): boolean => j.grounded || (j.air < f.late && j.vy <= 0.5);

/** Off the ground at `speed`. The late press and the kept one are both spent, so one press is one jump. */
export function jump(j: Jumper, speed: number, f = JUMP_FEEL): void { j.vy = speed; j.grounded = false; j.air = f.late; j.jumpBuf = 0; }

/** Pressed in the air, too late to jump: keep the press for the landing. */
export function keepPress(j: Jumper, f = JUMP_FEEL): void { j.jumpBuf = f.early; }

/** Every step, before you move: a kept press runs out. */
export function tickPress(j: Jumper, dt: number): void { j.jumpBuf = Math.max(0, j.jumpBuf - dt); }

/** What to multiply gravity by this step. */
export const weight = (j: Jumper, f = JUMP_FEEL): number => (j.vy < 0 ? f.fall : 1);

/** The button was let go on the way up from a jump (not from a blow or a spring): a short hop. */
export function letGo(j: Jumper, speed: number, f = JUMP_FEEL): void { j.vy = Math.min(j.vy, speed * f.cut); }

/** Feet on the floor this step. True: a kept press is waiting, so `jump` now. */
export function land(j: Jumper): boolean { j.vy = Math.max(0, j.vy); j.grounded = true; j.air = 0; return j.jumpBuf > 0; }

/** No floor under the feet this step. */
export function aloft(j: Jumper, dt: number): void { j.grounded = false; j.air += dt; }

// How an upright fighter hits: with its arms. A light is one fist hooked across, the other arm next time; a strong is both
// brought up over the head and down; a launcher swings up from the hip; anything it lets fly is shoved out with both hands.

export type Way = readonly [ahead: number, up: number, out: number];
/** Where an arm points drawn back and where it points as the blow lands (ahead, up, out to its own side), and whether one arm does it. */
export interface ArmBlow { back: Way; through: Way; one: boolean }
const HOOK: ArmBlow = { back: [-0.75, 0.05, 0.75], through: [1, 0.12, -0.3], one: true };
const SLAM: ArmBlow = { back: [-0.3, 1, 0.4], through: [0.9, -0.5, 0.05], one: false };
const RISE: ArmBlow = { back: [-0.6, -0.75, 0.35], through: [0.55, 1, 0.1], one: true };
const SHOVE: ArmBlow = { back: [-0.7, 0, 0.55], through: [1, 0.1, 0.05], one: false };
/** An arm is at least this long (of the height), and one this much longer than the other has something in its hand. */
const SHORTEST = 0.1, HOLDS = 1.3;
export const armBlow = (slot: string): ArmBlow => (slot === "light" ? HOOK : slot === "heavy" ? SLAM : slot === "launcher" ? RISE : SHOVE);

/** The arms' own clock over a blow: how far they are into it (`on`) and how far from drawn back to through (`k`), each eased so no arm jumps. */
export class ArmSwing {
  blow: ArmBlow = HOOK;
  /** Which arm (its side, -1 or 1) does the one-armed blows: the other one each time. */
  side = 1;
  on = 0;
  k = 0;
  private slot = "";
  /** The arm on each side: the longest limb there that is one. */
  private readonly arm = new Map<number, number>();
  /** The side whose arm holds something, so it is always the one that swings; 0 when they match. */
  private readonly armed: number = 0;
  constructor(private readonly limbs: readonly { side: number; long: number }[]) {
    limbs.forEach(({ side, long }, i) => { const had = this.arm.get(side); if (side && long > SHORTEST && (had === undefined || long > limbs[had]!.long)) this.arm.set(side, i); });
    const [l, r] = [-1, 1].map((side) => limbs[this.arm.get(side) ?? -1]?.long ?? 0);
    if (l! > r! * HOLDS) this.armed = -1; else if (r! > l! * HOLDS) this.armed = 1;
  }
  step(dt: number, slot: string | null, wind: number, hit: number) {
    if (slot && !this.slot) { this.blow = armBlow(slot); this.side = this.armed || -this.side; if (this.on < 0.05) this.k = 0; }
    this.slot = slot ?? "";
    const on = slot ? Math.max(wind, hit) : 0;
    // drawn back at the pace of the wind-up, thrown fast, let down slowly
    this.on += (on - this.on) * (1 - Math.exp(-(on > this.on ? 30 : 9) * dt));
    if (on > 0.02) this.k += (hit / Math.max(1e-3, wind + hit) - this.k) * (1 - Math.exp(-32 * dt));
  }
  /** How much of the blow limb `i` does: none when it isn't an arm. */
  of(i: number) { const side = this.limbs[i]!.side; return this.arm.get(side) !== i ? 0 : this.blow.one && side !== this.side ? this.on * 0.25 : this.on; }
}

// The chips that switch (#7683): the NE555 (and the LM556, two of them), the CD40106 / 74HC14 Schmitt oscillator, the
// CD4013 and CD4024 dividers and the CD4017 decade counter. Each runs from the parts on its board (the 555's R1, R2 and
// C, the Schmitt's R and C) a sample at a time, not in the solver: what a switching chip does is set by when it
// switches, and that comes straight from its timing parts. The sound wall's sequencer runs its 555 and 4017 here, and
// so can a pedal (an octave down, a 555 tremolo, a 40106 drone).

/** The NE555 astable's rate and duty from R1 (VCC to discharge), R2 (discharge to threshold) and C: 1.44/((R1+2R2)C). */
export function astable555(r1: number, r2: number, c: number) {
  return { hz: 1.44 / ((r1 + 2 * r2) * c), duty: (r1 + r2) / (r1 + 2 * r2) };
}
/** The NE555 monostable's pulse, seconds: 1.1 R C (the trigger fires it; it can't fire again until the pulse ends). */
export const monostable555 = (r: number, c: number) => 1.1 * r * c;

/** A clock that runs at `hz` with output high for the first `duty` of each cycle: the 555 astable or a Schmitt oscillator. */
export class Clock {
  /** Where it is in its cycle, 0 to 1. */
  phase = 0;
  constructor(public hz = 1, public duty = 0.5) {}
  /** Steps it on by `dt` seconds; true when a new cycle starts (the output's rising edge). */
  tick(dt: number) {
    this.phase += this.hz * dt;
    if (this.phase < 1) return false;
    this.phase -= Math.floor(this.phase);
    return true;
  }
  get high() { return this.phase < this.duty; }
}

/** An NE555 astable from its parts. */
export class Timer555 extends Clock {
  constructor(r1: number, r2: number, c: number) { super(); this.set(r1, r2, c); }
  /** New parts (a pot turned): the rate and duty change, the cycle carries on where it is. */
  set(r1: number, r2: number, c: number) { ({ hz: this.hz, duty: this.duty } = astable555(r1, r2, c)); }
}

/** The LM556: two NE555s in one package, each with its own R1, R2 and C. */
export class Timer556 {
  readonly a: Timer555;
  readonly b: Timer555;
  constructor(a: [number, number, number], b: [number, number, number]) {
    this.a = new Timer555(...a);
    this.b = new Timer555(...b);
  }
  tick(dt: number) { return [this.a.tick(dt), this.b.tick(dt)] as const; }
}

/** An NE555 monostable: a trigger starts a pulse of 1.1 R C; a trigger during the pulse does nothing. */
export class OneShot555 {
  private left = 0;
  constructor(public seconds: number) {}
  static of(r: number, c: number) { return new OneShot555(monostable555(r, c)); }
  trigger() { if (this.left <= 0) this.left = this.seconds; }
  tick(dt: number) { this.left -= dt; return this.high; }
  get high() { return this.left > 0; }
}

/**
 * A Schmitt inverter's thresholds as shares of its supply (typical, from the datasheets): the CD40106B at 5 V switches
 * up at 2.9 V and down at 1.9 V (TI); the 74HC14 at 4.5 V at 2.38 V and 1.40 V (Nexperia).
 */
export const SCHMITT_CHIPS = {
  CD40106: { up: 2.9 / 5, down: 1.9 / 5 },
  "74HC14": { up: 2.38 / 4.5, down: 1.4 / 4.5 },
} satisfies Record<string, { up: number; down: number }>;
export type SchmittChip = keyof typeof SCHMITT_CHIPS;

/**
 * A Schmitt inverter with R from its output back to its input and C from its input to ground: C charges through R from
 * the lower threshold to the upper (the output high), then discharges back down (the output low).
 */
export function schmittOsc(r: number, c: number, chip: SchmittChip = "CD40106") {
  const { up, down } = SCHMITT_CHIPS[chip];
  const rise = r * c * Math.log((1 - down) / (1 - up)), fall = r * c * Math.log(up / down);
  return { hz: 1 / (rise + fall), duty: rise / (rise + fall) };
}

/** A CD40106 / 74HC14 oscillator from its R and C. */
export class SchmittOsc extends Clock {
  constructor(r: number, c: number, readonly chip: SchmittChip = "CD40106") { super(); this.set(r, c); }
  set(r: number, c: number) { ({ hz: this.hz, duty: this.duty } = schmittOsc(r, c, this.chip)); }
}

/** An input squared with some hysteresis (a Schmitt or a transistor's threshold): true on each rising edge past `at`. */
export class Edge {
  high = false;
  constructor(public at = 0, public hysteresis = 0.1) {}
  rise(v: number) {
    const high = this.high ? v > this.at - this.hysteresis : v > this.at;
    const rose = high && !this.high;
    this.high = high;
    return rose;
  }
}

/**
 * A ripple divider on a squared input: each stage a flip-flop that toggles when the one before falls, so stage n is
 * the input divided by 2^(n+1). The CD4013 is two stages (its two D flip-flops, each with D on its own Q-bar): an
 * octave down and two down. The CD4024 is seven, down to a 128th.
 */
export class Ripple {
  private count = 0;
  readonly edge: Edge;
  constructor(readonly stages: number, at = 0, hysteresis = 0.1) { this.edge = new Edge(at, hysteresis); }
  static cd4013(at?: number, hysteresis?: number) { return new Ripple(2, at, hysteresis); }
  static cd4024(at?: number, hysteresis?: number) { return new Ripple(7, at, hysteresis); }
  /** Feeds it the input's volts; its stages after this sample. */
  step(v: number) {
    if (this.edge.rise(v)) this.count = (this.count + 1) % 2 ** this.stages;
    return this.count;
  }
  /** Stage `n`'s output (0 is Q1, an octave down). */
  q(n: number) { return ((this.count >> n) & 1) === 1; }
}

/** The CD4017 decade counter: a step on each clock, ten outputs, or fewer with a later output wired to Reset. */
export class Decade {
  at = 0;
  constructor(readonly steps = 10) {}
  clock() { this.at = (this.at + 1) % this.steps; return this.at; }
  /** Puts it on a step (a shared beat). */
  set(at: number) { this.at = ((Math.floor(at) % this.steps) + this.steps) % this.steps; }
}

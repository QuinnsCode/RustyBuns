// The numbers of Boards B's lessons (#7360): soldering heat, Q Dist's first-power voltages, a pin's LED resistor,
// sampling and quantising, and Q Keys' firmware sums (firmware/keys/keys.c). Pure: the figures draw with these, and
// test/learn-boards-b-maths.test.ts checks the values the lessons print.
import { DIODES, diodeVoltage } from "./figure-maths.ts";

// ---- soldering ----

/** Melting points in °C: tin-lead 63/37 (one sharp point: it is eutectic) and lead-free tin-silver-copper (SAC305
 *  melts over a short range, about 217 to 220 °C; the figure uses the top of it). */
export const MELT = { snpb: 183, sac: 220 } as const;
/** Copper's density in g/mm³ and its specific heat in J/(g·K). */
export const CU_DENSITY = 8.96e-3, CU_HEAT = 0.385;

/** The heat in joules to warm a flat copper area `areaMm2`, `thickMm` thick (35 µm: 1 oz copper), by `riseK`.
 *  A simplification: it leaves out the plated barrel, the board and the heat that flows away while you wait. */
export const copperHeatJ = (areaMm2: number, riseK: number, thickMm = 0.035) => areaMm2 * thickMm * CU_DENSITY * CU_HEAT * riseK;

/** The copper area of a round pad of diameter `d` round a hole `hole`, in mm². */
export const ringArea = (d: number, hole: number) => (Math.PI / 4) * (d * d - hole * hole);

/** One time step of first-order heating: a part at `t` °C touched by a source at `src` °C, with time constant `tau` s.
 *  Integrated over `dt` exactly, so a long frame never overshoots. */
export const heatStep = (t: number, src: number, tau: number, dt: number) => src + (t - src) * Math.exp(-dt / tau);

// ---- Q Dist on first power (circuits/q-dist.tsx inside q-box.tsx) ----

/** The datasheet's typical supply current of one TL071, in mA (Texas Instruments' table; it gives 2.5 mA at most). */
export const TL071_MA = 1.4;

/** Q Dist's DC numbers with `adapter` volts in, the effect on (LED lit) or bypassed. The LED's drop is the app's own
 *  red LED model (DIODES.led) at its current. The 1N5817's drop comes from the
 *  sim's Schottky model (made for its smaller sister, the B5819W): a simplification, close at these few milliamps. The
 *  current and the drop depend on each other, so this goes round a few times until they agree. */
export function qDistPower(adapter = 9, on = true) {
  let ma = 3, drop = 0, v9 = adapter, ledMa = on ? 1.5 : 0, ledV = 0;
  for (let i = 0; i < 30; i++) {
    drop = diodeVoltage(ma / 1000, DIODES.schottky);
    v9 = adapter - drop;
    ledV = on ? diodeVoltage(Math.max(ledMa, 1e-6) / 1000, DIODES.led) : 0;
    ledMa = on ? (v9 - ledV) / 4.7 : 0;
    ma = TL071_MA + v9 / 20 + ledMa;
  }
  const biasMa = v9 / 20;
  return { drop, v9, vref: v9 * 10 / (10 + 10), biasMa, ledV, ledMa, ma: TL071_MA + biasMa + ledMa };
}

/** What a meter of input resistance `meterOhms` (10 MΩ is typical for a digital meter) reads on a net that is really at `v`
 *  volts but is fed through `sourceOhms`: the meter and the source make a divider. */
export const meterReads = (v: number, sourceOhms: number, meterOhms = 10e6) => (v * meterOhms) / (meterOhms + sourceOhms);

// ---- a pin and its LED ----

/** The series resistor for an LED with drop `vf` at `ma` milliamps from a pin at `vPin`: R = (V_pin − V_f) / I, in ohms. */
export const ledOhms = (vPin: number, vf: number, ma: number) => ((vPin - vf) / ma) * 1000;

// ---- sampling and quantising ----

/** The tone a sampled `f` comes back as, at sample rate `fs` (both Hz): it folds about multiples of fs. */
export const aliasOf = (f: number, fs: number) => Math.abs(f - fs * Math.round(f / fs));
/** One step of an N-bit converter over `vref` volts. */
export const stepV = (vref: number, bits: number) => vref / 2 ** bits;
/** The best signal-to-noise ratio of an ideal N-bit converter with a full-scale sine, in dB. */
export const snrDb = (bits: number) => 6.02 * bits + 1.76;
/** A value from `lo` to `hi` rounded down to one of 2^bits levels: what an ideal ADC's code means. */
export function quantise(x: number, bits: number, lo = -1, hi = 1) {
  const levels = 2 ** bits, k = Math.min(levels - 1, Math.max(0, Math.floor(((x - lo) / (hi - lo)) * levels)));
  return lo + ((k + 0.5) / levels) * (hi - lo);
}

// ---- Q Keys' firmware (firmware/keys/keys.c), the same integer sums ----

/** DAC A's code for a MIDI note: 1 mV a step, halved for U5's gain of two, C2 (note 36) at 0. */
export const keysPitchCode = (note: number) => Math.min(4095, note < 36 ? 0 : Math.floor(((note - 36) * 1000 + 12) / 24));
/** DAC B's code for a velocity 0 to 127. */
export const keysVelCode = (vel: number) => Math.floor((vel * 4095 + 63) / 127);
/** The Div knob's ADC code (0 to 1023) as MIDI clock ticks: 24, 12 or 6. */
export const keysDiv = (adc: number) => [24, 12, 6][Math.min(2, Math.floor((adc * 3) / 1024))];

/** One MIDI byte on the wire, in µs: a start bit, 8 data bits and a stop bit at 31 250 baud. */
export const MIDI_BYTE_US = (10 / 31250) * 1e6;

/** A key's latency, from the contact closing to the note-on's last bit leaving, for a keyboard that scans every
 *  `scanMs` and accepts it on the first look at least `debounceMs` after the first look that found it down (every look
 *  between finding it down too). So the wait rounds up to whole scans. A simplification: bounce is left out, so a key
 *  that bounces past a look restarts the wait and can take longer than `worst`. */
export function keyLatencyMs(scanMs: number, debounceMs: number, bytes = 3) {
  const wire = (bytes * MIDI_BYTE_US) / 1000, settle = Math.ceil(debounceMs / scanMs - 1e-9) * scanMs;
  return { best: settle + wire, worst: scanMs + settle + wire, wire };
}

// The maths under the Circuit basics figures of the second half (#7358): a capacitor charging through a resistor,
// a coil's reactance, a pickup and its cable as a resonance, and a ground loop's hum. Closed-form equations only, apart
// from the drawing so a test can check them. Q Amp's circuits are its solver's (packages/gear/src/circuit/mna.ts).
import { cableFarads, PICKUP_HENRIES } from "../../amp/pickup.ts";

export { cableFarads };

/** A capacitor charging from 0 V through R towards `volts`: v(t) = V·(1 − exp(−t/RC)). */
export const chargeVolts = (volts: number, t: number, tau: number): number => volts * -Math.expm1(-t / tau);
/** The same capacitor discharging from `volts` through R: v(t) = V·exp(−t/RC). */
export const dischargeVolts = (volts: number, t: number, tau: number): number => volts * Math.exp(-t / tau);

/** A coil's reactance, ohms: X_L = 2πfL. */
export const reactanceL = (hz: number, henries: number): number => 2 * Math.PI * hz * henries;
/** A capacitor's reactance, ohms: X_C = 1 / (2πfC). */
export const reactanceC = (hz: number, farads: number): number => 1 / (2 * Math.PI * hz * farads);
/** The resonant frequency of a coil and a capacitor, Hz: f₀ = 1 / (2π√(LC)). */
export const resonance = (henries: number, farads: number): number => 1 / (2 * Math.PI * Math.sqrt(henries * farads));

/** A passive pickup as the lessons take it: Q Amp's 2.5 H coil (amp/pickup.ts, which also has the cable's capacitance)
 *  with 7 kΩ of wire in series (the same 7 kΩ as the series and parallel lesson). */
export const PICKUP = { henries: PICKUP_HENRIES, ohms: 7e3 } as const;

/**
 * How much of a pickup's voltage reaches the amp's input at `hz`: the coil (R + jωL) is the top of a divider, the
 * cable's C in parallel with the amp's input resistance is the bottom. Returns the ratio |V_in / V_pickup|.
 */
export function pickupGain(hz: number, farads: number, loadOhms: number, p: { henries: number; ohms: number } = PICKUP): number {
  const w = 2 * Math.PI * hz;
  // the load: R_load ∥ 1/(jωC) = R / (1 + jωRC)
  const d = 1 + (w * loadOhms * farads) ** 2;
  const zr = loadOhms / d, zi = (-w * loadOhms * loadOhms * farads) / d;
  // the whole loop: (R + jωL) + Z_load
  const tr = p.ohms + zr, ti = w * p.henries + zi;
  return Math.hypot(zr, zi) / Math.hypot(tr, ti);
}

/** The frequency, from `lo` to `hi` Hz, where `pickupGain` is highest, found on a log grid then refined. */
export function pickupPeak(farads: number, loadOhms: number, lo = 100, hi = 20000): { hz: number; gain: number } {
  let best = { hz: lo, gain: pickupGain(lo, farads, loadOhms) };
  const scan = (a: number, b: number, n: number) => {
    for (let i = 0; i <= n; i++) {
      const hz = a * (b / a) ** (i / n), gain = pickupGain(hz, farads, loadOhms);
      if (gain > best.gain) best = { hz, gain };
    }
  };
  scan(lo, hi, 400);
  scan(best.hz / 1.03, best.hz * 1.03, 200);
  return best;
}

/** A ground loop's hum at the input: the loop current through the shield's resistance, V = I·R. */
export const humVolts = (loopAmps: number, shieldOhms: number): number => loopAmps * shieldOhms;

// The circuit maths the Circuit basics figures (#7358) draw live: Ohm's law with a wire's resistivity, a pot as a
// loaded voltage divider, and decibels. Pure, so test/ee-maths.test.ts checks it against the numbers the lessons print.

/** Two resistances in parallel, in ohms. An open end (Infinity) leaves the other one. */
export const parallel = (a: number, b: number) => (a === Infinity ? b : b === Infinity ? a : (a * b) / (a + b));

/** Pure copper: resistivity at 20 °C in Ω·m, and its rise for each kelvin. Every Learn copper number comes from this one. */
export const COPPER = { rho: 1.68e-8, alpha: 0.00393 } as const;
/** Nichrome heater wire: resistivity at 20 °C in Ω·m, and how much it rises for each kelvin above that. */
export const NICHROME = { rho: 1.1e-6, alpha: 0.0004 } as const;
/** A round wire's resistance: R = ρ(1 + α(T − 20 °C))·L / A, with A = π(d/2)². Length in m, diameter in mm, °C. */
export function wireOhms(lengthM: number, diameterMm: number, celsius: number, m: { rho: number; alpha: number } = NICHROME): number {
  const area = Math.PI * (diameterMm / 2 / 1000) ** 2;
  return (m.rho * (1 + m.alpha * (celsius - 20)) * lengthM) / area;
}

/** Ohm's law and power for a voltage across a resistance: current in A, power in W. */
export function ohm(volts: number, ohms: number): { amps: number; watts: number } {
  const amps = volts / ohms;
  return { amps, watts: volts * amps };
}

/**
 * A pot as a voltage divider: `turn` 0 to 1 (linear, wiper at the bottom to the top), `potOhms` end to end, loaded by
 * `loadOhms` from the wiper to ground. Returns Vout / Vin and the two halves (top R1, bottom R2).
 */
export function potDivider(turn: number, potOhms: number, loadOhms: number): { ratio: number; r1: number; r2: number } {
  const r2 = Math.min(1, Math.max(0, turn)) * potOhms, r1 = potOhms - r2;
  const bottom = parallel(r2, loadOhms);
  return { ratio: bottom === 0 ? 0 : bottom / (r1 + bottom), r1, r2 };
}

/** A source with an output resistance (a pickup's 7 kΩ) into an input resistance: Vin / Vsource. */
export const loadRatio = (sourceOhms: number, inputOhms: number) => inputOhms / (sourceOhms + inputOhms);

/** Decibels from a power ratio and from a voltage ratio (both across the same resistance). */
export const dbPower = (ratio: number) => 10 * Math.log10(ratio);
export const dbVolts = (ratio: number) => 20 * Math.log10(ratio);
/** 0 dBu, in volts RMS: the voltage that puts 1 mW into 600 Ω, √(0.001 × 600). */
export const DBU_VOLTS = Math.sqrt(0.6);
export const dbuToVolts = (dbu: number) => DBU_VOLTS * 10 ** (dbu / 20);
/** 0 dB SPL, in pascals. */
export const SPL_REF_PA = 20e-6;
export const splToPascals = (db: number) => SPL_REF_PA * 10 ** (db / 20);

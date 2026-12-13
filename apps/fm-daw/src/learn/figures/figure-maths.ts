// The maths under Learn's figures (#7381), apart from the drawing so a test can check it: a diode's I-V curve
// (Shockley), the bands of a PN junction under bias, and an RC filter's response. Closed-form equations only; the
// circuits themselves are Q Amp's solver's (packages/gear/src/circuit/mna.ts), not here.
import { LED_JUNCTION, SCHOTTKY_JUNCTION } from "../../circuit/tscircuit.ts";

/** Boltzmann's constant over the electron's charge, volts per kelvin. */
export const K_OVER_Q = 8.617333e-5;
/** The thermal voltage kT/q at 300 K: 25.85 mV. Q Amp's solver uses the same number (mna.ts, `VT`). */
export const VT = K_OVER_Q * 300;

export interface DiodePart {
  /** What the part picker shows. */
  name: string;
  /** A real part it stands for. */
  part: string;
  /** Saturation current, amps. */
  is: number;
  /** Ideality factor (emission coefficient). */
  n: number;
  /** Where the numbers come from. */
  from: string;
}

/** The four diodes Q Amp's circuits already model, with the same Is and n. */
export const DIODES = {
  si: { name: "Silicon", part: "1N4148", is: 2.52e-9, n: 1.752, from: "packages/gear/src/circuit/mna.ts, the solver's default diode (and apps/fm-daw/src/circuit/tscircuit.ts, 1N4148)" },
  ge: { name: "Germanium", part: "1N34A", is: 1.4e-7, n: 1.3, from: "apps/fm-daw/src/circuit/tscircuit.ts, 1N34A" },
  led: { name: "Red LED", part: "3 mm red LED", ...LED_JUNCTION, from: "apps/fm-daw/src/circuit/tscircuit.ts, LED_JUNCTION (LED-RED-3MM, and mna.ts LED_IS and LED_N)" },
  schottky: { name: "Schottky", part: "B5819W", ...SCHOTTKY_JUNCTION, from: "apps/fm-daw/src/circuit/tscircuit.ts, SCHOTTKY_JUNCTION" },
} as const satisfies Record<string, DiodePart>;
export type DiodeId = keyof typeof DIODES;
export const DIODE_IDS = ["si", "ge", "led", "schottky"] as const satisfies readonly DiodeId[];

/** Shockley's diode equation: I = Is·(exp(V / (n·Vt)) − 1), amps at `v` volts. */
export const diodeCurrent = (v: number, d: DiodePart, vt = VT): number => d.is * Math.expm1(v / (d.n * vt));

/** The voltage that gives `i` amps (the equation turned round): V = n·Vt·ln(I/Is + 1). */
export const diodeVoltage = (i: number, d: DiodePart, vt = VT): number => d.n * vt * Math.log1p(i / d.is);

/** The slope (small-signal) resistance dV/dI at `v`: n·Vt / (I + Is), which is n·Vt / I once I is well above Is. */
export const slopeResistance = (v: number, d: DiodePart, vt = VT): number => (d.n * vt) / (diodeCurrent(v, d, vt) + d.is);

// ---------------------------------------------------------------------------------------------------------------
// Energy bands

/** Band gaps at 300 K, eV. Diamond's is about 5.5 eV. */
export const GAPS = { si: 1.12, ge: 0.66, diamond: 5.5 } as const;

/** The barrier an electron on the N side must climb, in eV: q(Vbi − V). Forward bias (V > 0) lowers it. */
export const barrier = (vbi: number, v: number): number => vbi - v;

export interface Junction {
  /** Band gap, eV. */
  gap: number;
  /** How far the Fermi level sits below the conduction band on the N side, and above the valence band on the P side, eV. */
  dn: number;
  dp: number;
  /** Depletion width at zero bias, µm (the 3D model's default, `pnJunction`'s `width0`). */
  w0: number;
}
/** A silicon junction: Fermi level 0.21 eV from each band edge, so the built-in voltage is 1.12 − 0.42 = 0.70 V. */
export const SI_JUNCTION: Junction = { gap: GAPS.si, dn: 0.21, dp: 0.21, w0: 1.6 };

/** The built-in voltage: with one flat Fermi level, qVbi = Eg − (Ec − EF on the N side) − (EF − Ev on the P side). */
export const builtIn = (j: Junction): number => j.gap - j.dn - j.dp;

/** Depletion width at bias `v`, µm: W = W0·√((Vbi − V) / Vbi) for an abrupt junction. */
export const depletionWidth = (j: Junction, v: number): number => j.w0 * Math.sqrt(Math.max(barrier(builtIn(j), v), 0) / builtIn(j));

export interface Bands {
  /** Conduction and valence band edges, eV (the N side's conduction band edge is 0). */
  ec: number;
  ev: number;
  /** The electrons' and the holes' quasi-Fermi levels, eV. They are one level with no bias, qV apart under bias. */
  efn: number;
  efp: number;
}

/**
 * The bands at `x` µm (N side below 0, P side above) at bias `v`. Equal doping on both sides, so the depletion region
 * runs from −W/2 to W/2 and the bands bend in two parabolas that meet half way. Electron energy is up. The N side
 * stays put and the P side's bands sit q(Vbi − V) higher. The quasi-Fermi levels are flat across the depletion region
 * and meet again over `diffusion` µm beyond it, as the crossed carriers recombine.
 */
export function bandsAt(j: Junction, v: number, x: number, diffusion = 2): Bands {
  const vbi = builtIn(j), drop = barrier(vbi, v), half = depletionWidth(j, v) / 2;
  let f: number;
  if (x <= -half) f = 0;
  else if (x >= half) f = 1;
  else if (x <= 0) f = 0.5 * ((x + half) / half) ** 2;
  else f = 1 - 0.5 * ((half - x) / half) ** 2;
  const ec = drop * f, ev = ec - j.gap;
  const fn = -j.dn, fp = -j.dn - v; // EFn − EFp = qV
  // beyond the region, the minority carriers' level falls back to the majority's over the diffusion length
  const merge = (past: number) => Math.exp(-Math.max(past, 0) / diffusion);
  const efn = x <= half ? fn : fp + (fn - fp) * merge(x - half);
  const efp = x >= -half ? fp : fn + (fp - fn) * merge(-half - x);
  return { ec, ev, efn, efp };
}

/**
 * How likely a carrier at the band edge is to get over the barrier, as Boltzmann's factor exp(−q(Vbi − V)/kT),
 * measured from a barrier of `floor` eV so a figure can show it: the ratio between two biases is the real one
 * (each 60 mV of forward bias is about ten times more), the rate itself is scaled up.
 */
export const crossChance = (j: Junction, v: number, floor = 0.05, vt = VT): number =>
  Math.min(1, Math.exp(-(barrier(builtIn(j), v) - floor) / vt));

// ---------------------------------------------------------------------------------------------------------------
// RC filter

/** The corner (−3 dB) frequency of an RC filter, Hz: f = 1 / (2πRC). */
export const corner = (ohms: number, farads: number): number => 1 / (2 * Math.PI * ohms * farads);

export type FilterKind = "low" | "high";

/** The filter's gain at `f` Hz, in dB: a low-pass is 1/√(1 + (f/fc)²), a high-pass (f/fc)/√(1 + (f/fc)²). */
export function responseDb(f: number, ohms: number, farads: number, kind: FilterKind): number {
  const r = f / corner(ohms, farads), mag = (kind === "low" ? 1 : r) / Math.sqrt(1 + r * r);
  return 20 * Math.log10(mag);
}

/** The E12 series: the resistor values sold in every decade. */
export const E12 = [1, 1.2, 1.5, 1.8, 2.2, 2.7, 3.3, 3.9, 4.7, 5.6, 6.8, 8.2] as const;
/** The E6 series: the capacitor values sold in every decade. */
export const E6 = [1, 1.5, 2.2, 3.3, 4.7, 6.8] as const;

/** Every value of `series` from `lo` to `hi` (each decade of the series in turn), rounded clean. */
export function partValues(series: readonly number[], lo: number, hi: number): number[] {
  const out: number[] = [];
  for (let d = Math.floor(Math.log10(lo)); d <= Math.ceil(Math.log10(hi)); d++)
    for (const s of series) {
      const v = Number((s * 10 ** d).toPrecision(3));
      if (v >= lo * 0.999 && v <= hi * 1.001) out.push(v);
    }
  return out;
}

/**
 * A first-order filter's IIR coefficients for WebAudio's IIRFilterNode: the RC filter through the bilinear
 * transform, its corner pre-warped so it lands on `fc` exactly.
 */
export function rcIir(fc: number, sampleRate: number, kind: FilterKind): { feedforward: number[]; feedback: number[] } {
  const k = Math.tan((Math.PI * Math.min(fc, sampleRate * 0.49)) / sampleRate), a1 = (k - 1) / (k + 1);
  const g = kind === "low" ? k / (1 + k) : 1 / (1 + k);
  return { feedforward: kind === "low" ? [g, g] : [g, -g], feedback: [1, a1] };
}

// ---------------------------------------------------------------------------------------------------------------
// Numbers as people read them

const PREFIX: [number, string][] = [[1e6, "M"], [1e3, "k"], [1, ""], [1e-3, "m"], [1e-6, "µ"], [1e-9, "n"], [1e-12, "p"], [1e-15, "f"], [1e-18, "a"]];

/** `v` with an SI prefix and `unit`, to `digits` significant figures: 0.00159 A is "1.59 mA". */
export function si(v: number, unit: string, digits = 3): string {
  if (v === 0 || !Number.isFinite(v)) return `0 ${unit}`;
  const a = Math.abs(v), [scale, p] = PREFIX.find(([s]) => a >= s * 0.9995) ?? PREFIX[PREFIX.length - 1]!;
  return `${Number((v / scale).toPrecision(digits))} ${p}${unit}`;
}

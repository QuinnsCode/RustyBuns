// The maths under Circuits advanced B's figures (#7358): power into a load, the ideal output-stage classes, heat
// through a chain of thermal resistances, an output transformer's turns ratio, and a speaker's impedance. Closed-form
// equations only; the amp itself is Q Amp's solver's (packages/gear/src/circuit/power.ts), not here.

/** RMS volts, RMS amps, peak volts and peak amps of a sine wave putting `watts` into `ohms`. */
export function sinePower(watts: number, ohms: number) {
  const v = Math.sqrt(watts * ohms), i = v / ohms;
  return { vRms: v, iRms: i, vPeak: v * Math.SQRT2, iPeak: i * Math.SQRT2 };
}

export type AmpClass = "A" | "B" | "AB" | "D";

export interface StagePower {
  /** Power to the speaker, W. */
  out: number;
  /** Power taken from the supply, W. */
  supply: number;
  /** What the output devices turn to heat: supply minus out, W. */
  heat: number;
}

/** A class D stage's losses in this simplification: a fixed part (switching, the driver) and a part that grows with
 *  the output (the switches' on-resistance, the filter's coil), as a fraction of the full power. Illustrative. */
export const D_FIXED = 0.015, D_SHARE = 0.05;

/**
 * An ideal output stage driving `ohms` with a sine of peak `level` × `vFull` (the peak at full power), on rails of
 * ±`vFull` (class B, AB and D) or one rail of 2·`vFull` across a resistor feed (class A, its idle current set for full
 * swing). `idleAmps` is class AB's idle current through both devices. These are the textbook limits: real stages need
 * headroom and lose more.
 */
export function stagePower(kind: AmpClass, level: number, vFull: number, ohms: number, idleAmps = 0.05): StagePower {
  const k = Math.min(1, Math.max(0, level)), full = (vFull * vFull) / (2 * ohms), out = full * k * k;
  let supply: number;
  if (kind === "A") supply = 4 * full; // a resistor-fed stage draws the same at any level; at best 25 % at full
  else if (kind === "D") supply = out + full * (D_FIXED + D_SHARE * k * k);
  else {
    const b = (2 * vFull * (k * vFull / ohms)) / Math.PI; // each rail gives a half sine: average Ipeak/π, two rails
    supply = b + (kind === "AB" ? 2 * vFull * idleAmps : 0);
  }
  return { out, supply, heat: supply - out };
}

/** Efficiency, out over supply, 0 to 1 (0 at no output). */
export const efficiency = (p: StagePower) => (p.supply > 0 ? p.out / p.supply : 0);

/** An ideal class B stage's worst heat, both devices together, W: 2·Vcc² / (π²·R), at a peak of 2Vcc/π. */
export const classBWorstHeat = (vcc: number, ohms: number) => (2 * vcc * vcc) / (Math.PI * Math.PI * ohms);

/**
 * The output of a stage as the signal sees it, for an input of `x` volts: class B has a dead band of `vbe` volts each
 * side of zero where neither device is on (the crossover notch); class AB's idle current closes it. A and D follow.
 */
export function stageOut(kind: AmpClass, x: number, vbe = 0.65): number {
  if (kind !== "B") return x;
  return Math.abs(x) <= vbe ? 0 : x - Math.sign(x) * vbe;
}

/** The share of a class B or AB output (in volts) each device carries: [top (push), bottom (pull)], each 0 or more. */
export function halves(kind: "B" | "AB", x: number, idle: number): [number, number] {
  const y = stageOut(kind, x);
  if (kind === "AB") return [Math.max(0, y) + idle, Math.max(0, -y) + idle];
  return [Math.max(0, y), Math.max(0, -y)];
}

// ---------------------------------------------------------------------------------------------------------------
// Heat

export interface ThermalChain {
  /** Junction to case, case to sink, sink to air, °C/W. */
  jc: number;
  cs: number;
  sa: number;
}

/** The temperatures along the chain, °C, for `watts` flowing out of one device into air at `air` °C: Ohm's law for
 *  heat, ΔT = P·θ, one step at a time. */
export function temperatures(watts: number, air: number, t: ThermalChain) {
  const sink = air + watts * t.sa, kase = sink + watts * t.cs, junction = kase + watts * t.jc;
  return { air, sink, kase, junction };
}

/** The largest sink-to-air resistance that keeps the junction at or under `tMax` °C: θsa = (tMax − air)/P − θjc − θcs. */
export const sinkFor = (watts: number, air: number, tMax: number, jc: number, cs: number) => (tMax - air) / watts - jc - cs;

/** A supply with a resistance sags: the rail at `amps` above idle, V = V0 − I·R. */
export const sagged = (v0: number, ohms: number, amps: number) => v0 - ohms * amps;

// ---------------------------------------------------------------------------------------------------------------
// The output transformer

/** Turns ratio for a primary load of `zp` ohms from a speaker of `zs`: n = √(Zp/Zs). */
export const turnsRatio = (zp: number, zs: number) => Math.sqrt(zp / zs);

// ---------------------------------------------------------------------------------------------------------------
// A speaker's impedance

export interface SpeakerModel {
  /** Voice coil's DC resistance, Ω. */
  re: number;
  /** Free-air resonance, Hz. */
  fs: number;
  /** Electrical and mechanical Q at resonance. */
  qes: number;
  qms: number;
  /** The voice coil's inductance, H (a lossless coil: a simplification). */
  le: number;
}

/** Qes from the total Q and an assumed Qms: 1/Qts = 1/Qes + 1/Qms. */
export const qesOf = (qts: number, qms: number) => 1 / (1 / qts - 1 / qms);

/**
 * |Z| at `f` Hz: the coil's resistance and inductance in series with the cone's motion, drawn as a parallel R, L and
 * C (Res = Re·Qms/Qes, peaking at fs). The usual small-signal model; the cabinet's air is left out.
 */
export function impedance(s: SpeakerModel, f: number): number {
  const w = 2 * Math.PI * f, w0 = 2 * Math.PI * s.fs, res = (s.re * s.qms) / s.qes;
  // the parallel RLC's admittance: 1/Res + j(ωC − 1/(ωL)), with L = Res/(Qms·ω0) and C = Qms/(Res·ω0)
  const g = 1 / res, b = s.qms / (res * w0) * w - (s.qms * w0) / (res * w);
  const d = g * g + b * b, zr = g / d, zi = -b / d;
  return Math.hypot(s.re + zr, w * s.le + zi);
}

/** Speakers in series add; in parallel their reciprocals add. */
export const inSeries = (...z: number[]) => z.reduce((a, b) => a + b, 0);
export const inParallel = (...z: number[]) => 1 / z.reduce((a, b) => a + 1 / b, 0);

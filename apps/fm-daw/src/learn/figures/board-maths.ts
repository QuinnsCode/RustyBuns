// The board lessons' numbers (#7360): trace width for current (IPC-2221's chart fit), a copper sheet's resistance, and
// how a return current spreads in a ground plane. Pure: the figures draw with these and the unit test checks them.

import { COPPER } from "./ee-maths.ts";

/** Millimetres in one mil (a thousandth of an inch). */
export const MM_PER_MIL = 0.0254;
/** IPC-2221's constant for a trace on an outer layer (k = 0.024 for an inner one). */
export const K_OUTER = 0.048;

/**
 * IPC-2221's fit for an outer-layer trace: I = k ΔT^0.44 A^0.725, with I in amperes, ΔT in °C and A the trace's
 * cross-section in square mils. Solved for the width in millimetres, for copper `thickMm` thick. A rule of thumb from
 * old charts, not a guarantee: planes, nearby traces and airflow all change it.
 */
export function traceWidthMm(amps: number, riseC: number, thickMm = 0.035): number {
  const areaMil2 = (amps / (K_OUTER * riseC ** 0.44)) ** (1 / 0.725);
  return (areaMil2 / (thickMm / MM_PER_MIL)) * MM_PER_MIL;
}

/** The same fit the other way: the current a trace `widthMm` wide carries at a rise of `riseC`. */
export function traceAmps(widthMm: number, riseC: number, thickMm = 0.035): number {
  const areaMil2 = (widthMm / MM_PER_MIL) * (thickMm / MM_PER_MIL);
  return K_OUTER * riseC ** 0.44 * areaMil2 ** 0.725;
}

/** A trace width for the page: two decimals, three under 0.01 mm (0.05 A needs about 0.005 mm, not "0.00 mm"). */
export const mmText = (mm: number) => `${mm.toFixed(mm < 0.01 ? 3 : 2)} mm`;

/** A copper sheet's resistance per square, in milliohms: ρ / t. Any square of it, of any size, has this resistance. */
export const sheetMilliohms = (thickMm = 0.035) => (COPPER.rho / (thickMm / 1000)) * 1000;

/** A trace's resistance in milliohms: its number of squares (length ÷ width) times the sheet's. */
export const traceMilliohms = (lengthMm: number, widthMm: number, thickMm = 0.035) => (lengthMm / widthMm) * sheetMilliohms(thickMm);

/**
 * The share of a high-frequency return current that flows in the plane within `x` of the line under a thin trace at a
 * height `h` above it. The current's density across the plane goes as 1 / (1 + (x/h)²), so the share is (2/π) atan(x/h).
 */
export const returnShare = (x: number, h: number) => (2 / Math.PI) * Math.atan(x / h);

/**
 * How far the return current follows its trace (0: it takes the widest, least-resistance path; 1: it hugs the trace),
 * at frequency `hz`, for a path with the knee frequency `kneeHz` = R / (2πL). Above the knee the loop's inductance
 * matters more than its resistance. A one-pole blend: a simplification of the real field, made to show the trend.
 */
export const hugsTrace = (hz: number, kneeHz: number) => (hz * hz) / (hz * hz + kneeHz * kneeHz);

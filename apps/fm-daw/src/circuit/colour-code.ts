// The resistor colour code (IEC 60062): each band's colour by name, so every drawing of a resistor (the Learn chart,
// the electron zoom's 3D resistor) paints the same bands and can say each one in words, for anyone who can't tell
// red from brown. A 4-band resistor reads digit, digit, multiplier, tolerance; a 5-band one has a third digit.
const TIMES = ["1", "10", "100", "1k", "10k", "100k", "1M", "10M", "100M", "1G"];

export type BandColour = "black" | "brown" | "red" | "orange" | "yellow" | "green" | "blue" | "violet" | "grey" | "white" | "gold" | "silver";

export interface Band {
  name: BandColour;
  /** The paint, as on a real part. */
  hex: number;
  /** Text drawn on the paint: dark or light, whichever reads. */
  ink: "#111315" | "#ffffff";
  /** As a digit band, or null (gold and silver are never digits). */
  digit: number | null;
  /** As the multiplier band: ten to this power. */
  power: number;
  /** As the tolerance band, in percent, or null (no such tolerance). */
  tolerance: number | null;
}

/** Every band colour, black to white then gold and silver: the chart's rows in order. */
export const BANDS: readonly Band[] = [
  { name: "black", hex: 0x15171b, ink: "#ffffff", digit: 0, power: 0, tolerance: null },
  { name: "brown", hex: 0x6b3d1f, ink: "#ffffff", digit: 1, power: 1, tolerance: 1 },
  { name: "red", hex: 0xc4262e, ink: "#ffffff", digit: 2, power: 2, tolerance: 2 },
  { name: "orange", hex: 0xe57a1f, ink: "#111315", digit: 3, power: 3, tolerance: null },
  { name: "yellow", hex: 0xf2d22e, ink: "#111315", digit: 4, power: 4, tolerance: null },
  { name: "green", hex: 0x2e8b3e, ink: "#ffffff", digit: 5, power: 5, tolerance: 0.5 },
  { name: "blue", hex: 0x2457b8, ink: "#ffffff", digit: 6, power: 6, tolerance: 0.25 },
  { name: "violet", hex: 0x7a3fa8, ink: "#ffffff", digit: 7, power: 7, tolerance: 0.1 },
  { name: "grey", hex: 0x8a8d91, ink: "#111315", digit: 8, power: 8, tolerance: 0.05 },
  { name: "white", hex: 0xf4f4f0, ink: "#111315", digit: 9, power: 9, tolerance: null },
  { name: "gold", hex: 0xc9a646, ink: "#111315", digit: null, power: -1, tolerance: 5 },
  { name: "silver", hex: 0xb8bcc2, ink: "#111315", digit: null, power: -2, tolerance: 10 },
];

const BY_NAME = new Map(BANDS.map((b) => [b.name, b]));
/** A band by its colour. */
export const band = (name: BandColour): Band => BY_NAME.get(name)!;
/** A band's paint as CSS. */
export const css = (b: Band) => `#${b.hex.toString(16).padStart(6, "0")}`;

/** What a band means where it sits: "4", "×1k", "±5 %". */
export function meaning(b: Band, role: "digit" | "power" | "tolerance"): string {
  if (role === "digit") return String(b.digit);
  if (role === "tolerance") return `±${b.tolerance} %`;
  return `×${b.power >= 0 ? TIMES[b.power] : b.power === -1 ? "0.1" : "0.01"}`;
}

/** The role of band `i` of `count`: digits, then the multiplier, then the tolerance. */
export const role = (i: number, count: number): "digit" | "power" | "tolerance" => (i === count - 1 ? "tolerance" : i === count - 2 ? "power" : "digit");

/**
 * The bands that mark `r` ohms: two digits (4 bands) or three (5 bands), the multiplier, the tolerance. `r` is first
 * rounded to the digits the bands hold (4.75 kΩ on 4 bands reads 4.8 kΩ). Null if no multiplier band reaches it:
 * below 0.1 Ω (4 bands) or past 99 GΩ.
 */
export function bandsFor(r: number, tolerance: BandColour = "gold", count: 4 | 5 = 4): BandColour[] | null {
  const digits = count - 2;
  if (!(r > 0) || band(tolerance).tolerance === null) return null;
  let power = Math.floor(Math.log10(r)) - (digits - 1);
  let n = Math.round(r / 10 ** power);
  // 99.6 on two digits rounds to 100: one more power, two digits again
  if (n >= 10 ** digits) { power += 1; n = Math.round(n / 10); }
  // log10 can land a hair under a whole number (1000 → 2.9999…): a value with too few digits moves down a power
  if (n < 10 ** (digits - 1)) { power -= 1; n = Math.round(r / 10 ** power); }
  const mult = BANDS.find((b) => b.power === power);
  if (!mult) return null;
  const ds = String(n).split("").map((d) => BANDS.find((b) => b.digit === Number(d))!.name);
  return [...ds, mult.name, tolerance];
}

/** The ohms and tolerance that bands say, or null if a band can't sit where it is (gold as a digit, say). */
export function readBands(names: readonly BandColour[]): { ohms: number; tolerance: number } | null {
  if (names.length !== 4 && names.length !== 5) return null;
  const bs = names.map(band), mult = bs.at(-2)!, tol = bs.at(-1)!;
  const ds = bs.slice(0, -2);
  if (tol.tolerance === null || ds.some((b) => b.digit === null)) return null;
  const n = ds.reduce((s, b) => s * 10 + b.digit!, 0);
  return { ohms: Number((n * 10 ** mult.power).toPrecision(3)), tolerance: tol.tolerance };
}

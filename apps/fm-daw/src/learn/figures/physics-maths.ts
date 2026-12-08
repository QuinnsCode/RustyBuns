// The numbers behind the physics lessons' figures (atoms, bands, silicon, doping; #7359): pure, so a test can read
// them and a figure prints what the lesson's worked steps compute. Each simplification is named where it is made.
import { GAPS, K_OVER_Q } from "./figure-maths.ts";

/** Planck's constant times the speed of light, eV·nm: a photon of E eV has a wavelength of HC / E nm. */
export const HC = 1239.84;
/** The size of an electron's charge, C. */
export const Q = 1.602e-19;

/** Hydrogen's level n, eV (the Bohr levels, which the full quantum answer gives too, less fine structure). */
export const hydrogenLevel = (n: number) => -13.6 / (n * n);
/** The photon an electron gives out when it drops from level `hi` to level `lo` in hydrogen, eV. */
export const photonEv = (hi: number, lo: number) => hydrogenLevel(hi) - hydrogenLevel(lo);
/** A photon's wavelength, nm. */
export const wavelengthNm = (ev: number) => HC / ev;
/** The colour a person sees at a wavelength, or the band of light outside what eyes see. */
export function lightName(nm: number): string {
  if (nm < 380) return "ultraviolet";
  if (nm > 750) return "infrared";
  return nm < 450 ? "violet" : nm < 495 ? "blue" : nm < 570 ? "green" : nm < 590 ? "yellow" : nm < 620 ? "orange" : "red";
}

/** Where the eye's colours sit, nm → hue: the spectrum is far from even (red alone runs from about 645 to 750 nm). */
const SPECTRUM: readonly (readonly [number, number])[] = [[380, 280], [420, 270], [440, 255], [490, 185], [510, 120], [580, 60], [645, 0], [750, 0]];
/** The colour of light at `nm` as a hue (0-360) and how bright it looks (0-1, dimmer toward both ends of what eyes
 *  see), or null outside 380 to 750 nm (ultraviolet, infrared): no colour to see. */
export function lightColour(nm: number): { hue: number; bright: number } | null {
  if (!(nm >= 380 && nm <= 750)) return null;
  let i = 1;
  while (i < SPECTRUM.length - 1 && nm > SPECTRUM[i]![0]) i++;
  const [n0, h0] = SPECTRUM[i - 1]!, [n1, h1] = SPECTRUM[i]!;
  const hue = h0 + ((nm - n0) / (n1 - n0)) * (h1 - h0);
  const bright = nm < 420 ? 0.35 + 0.65 * ((nm - 380) / 40) : nm > 700 ? 1 - 0.65 * ((nm - 700) / 50) : 1;
  return { hue, bright };
}

/** Thermal energy kT, eV. */
export const kT = (kelvin: number) => K_OVER_Q * kelvin;

export type Semi = "si" | "ge";
/** Intrinsic carriers per cm³ at 300 K: silicon about 1 × 10¹⁰, germanium about 2.4 × 10¹³. */
export const NI_300: Record<Semi, number> = { si: 1e10, ge: 2.4e13 };
/** Silicon atoms per cm³: 8 atoms in each cube of side 0.5431 nm. */
export const SI_ATOMS = 8 / (0.5431e-7) ** 3;
/**
 * Intrinsic carrier density at `kelvin`, per cm³: n_i ∝ T^1.5 · exp(−Eg / 2kT), scaled to the 300 K value.
 * Simplification: the gap is held at its 300 K size (it shrinks a little as the crystal warms).
 */
export const intrinsic = (s: Semi, kelvin: number) =>
  NI_300[s] * (kelvin / 300) ** 1.5 * Math.exp((-GAPS[s] / (2 * K_OVER_Q)) * (1 / kelvin - 1 / 300));

/** One dopant in silicon: how far below the band edge its spare electron (or hole) is held, and the band's
 *  effective density of states at 300 K, per cm³. g is the level's degeneracy (2 for a donor, 4 for an acceptor). */
export const DOPANTS = {
  P: { name: "phosphorus", binding: 0.045, edge300: 2.8e19, g: 2 },
  B: { name: "boron", binding: 0.045, edge300: 1.04e19, g: 4 },
} as const;
export type DopantKind = keyof typeof DOPANTS;
/**
 * The share of dopant atoms that have let their carrier go (ionised), from the non-degenerate balance
 * x = 1 / (1 + g·x·(N / N_c)·exp(E_bind / kT)), solved for x. Simplification: the few intrinsic carriers are left out,
 * which holds below about 500 K at 10¹⁶ per cm³.
 */
export function ionised(kind: DopantKind, perCm3: number, kelvin: number): number {
  const d = DOPANTS[kind], edge = d.edge300 * (kelvin / 300) ** 1.5;
  const a = d.g * (perCm3 / edge) * Math.exp(d.binding / kT(kelvin));
  return 2 / (1 + Math.sqrt(1 + 4 * a));
}

/** Mobilities in pure silicon at 300 K, cm²/V·s. Simplification: a heavily doped crystal has lower ones. */
export const MOBILITY = { n: 1350, p: 480 } as const;
/** Conductivity σ = q(n·μn + p·μp), S/cm, from carriers per cm³. */
export const conductivity = (n: number, p: number) => Q * (n * MOBILITY.n + p * MOBILITY.p);

/**
 * N atoms in a row, `t` eV the strength with which next-door atoms share an electron: one level E0 becomes N levels,
 * E0 − 2t·cos(kπ / (N + 1)), k = 1 … N (the tight-binding chain). They fill a band 4t wide as N grows.
 */
export const splitLevels = (e0: number, t: number, count: number) =>
  Array.from({ length: count }, (_, i) => e0 - 2 * t * Math.cos(((i + 1) * Math.PI) / (count + 1)));
/** How strongly two atoms `nm` apart share an electron, eV: it falls off fast with distance (a model). */
export const sharing = (t0: number, nm: number) => t0 * Math.exp(-(nm - 0.235) / 0.08);

const SUPER: Record<string, string> = { "-": "⁻", "0": "⁰", "1": "¹", "2": "²", "3": "³", "4": "⁴", "5": "⁵", "6": "⁶", "7": "⁷", "8": "⁸", "9": "⁹" };
/** A number as a teacher writes it: 1.0 × 10¹⁰. */
export function sciText(x: number, digits = 1): string {
  const [m, e] = x.toExponential(digits).split("e");
  const exp = Number(e);
  return exp === 0 ? `${m}` : `${m} × 10${String(exp).replace(/./g, (c) => SUPER[c] ?? c)}`;
}

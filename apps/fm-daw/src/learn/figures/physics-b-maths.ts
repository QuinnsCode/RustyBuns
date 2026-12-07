// The maths under the physics B lessons (#7359): the PN junction's built-in voltage and depletion width, a diode's
// change with temperature, avalanche multiplication, a Zener's series resistor, and the small particle picture of a
// junction forming. Pure, so a test can check it apart from the drawing. Closed-form equations, and one toy
// simulation that is named as one: the circuits themselves are Q Amp's solver's (packages/gear), not here.

/** The size of the electron's charge, C. */
export const Q = 1.602e-19;
/** Silicon's permittivity, F/cm: 11.7 times the vacuum's 8.854 × 10⁻¹⁴ F/cm. */
export const EPS_SI = 11.7 * 8.854e-14;
/** Pure silicon's carriers at 300 K, per cm³ (the round number the lessons use). */
export const NI_SI = 1e10;
/** kT/q at 300 K as the lessons print it, V. figure-maths.ts `VT` is the unrounded 25.85 mV. */
export const VT_LESSON = 0.0259;

/** Built-in voltage of an abrupt junction, V: Vbi = (kT/q)·ln(N_A·N_D / n_i²). Doping per cm³. */
export const builtInVoltage = (na: number, nd: number, ni = NI_SI, vt = VT_LESSON): number => vt * Math.log((na * nd) / (ni * ni));

/**
 * Depletion width of an abrupt junction at bias `v` volts, µm: W = √(2ε(Vbi − V)/q · (1/N_A + 1/N_D)).
 * Forward bias (v > 0) narrows it; at or past Vbi the formula no longer holds, so it gives 0.
 */
export function depletionWidthUm(na: number, nd: number, v: number, vbi = builtInVoltage(na, nd)): number {
  const left = Math.max(vbi - v, 0);
  return Math.sqrt(((2 * EPS_SI * left) / Q) * (1 / na + 1 / nd)) * 1e4;
}

/** The peak field in the junction, V/cm: the field falls in straight lines to zero at both edges, so E_max = 2(Vbi − V)/W. */
export const peakField = (na: number, nd: number, v: number): number => {
  const vbi = builtInVoltage(na, nd), w = depletionWidthUm(na, nd, v, vbi) * 1e-4;
  return w > 0 ? (2 * (vbi - v)) / w : 0;
};

/** The photon a junction of `ev` electron-volts gives, nm: λ = hc/E, with hc = 1239.84 eV·nm. */
export const photonNm = (ev: number): number => 1239.84 / ev;

// ---------------------------------------------------------------------------------------------------------------
// Temperature

/**
 * How many times a current grows for `kelvin` of warming at 300 K, when it goes as T^a·exp(−b·Eg/kT): the ideal
 * saturation current Is goes as n_i² (a = 3, b = 1), the leakage made in the depletion region as n_i (a = 1.5, b = ½).
 */
export function leakGrowth(kelvin: number, kind: "ideal" | "generation", gap = 1.12, t = 300): number {
  const [a, b] = kind === "ideal" ? [3, 1] : [1.5, 0.5];
  const slope = a / t + (b * gap) / (8.617333e-5 * t * t); // d ln I / dT
  return Math.exp(slope * kelvin);
}

/** How fast a silicon diode's forward drop falls with heat at a fixed current, V per K: −(Eg/q − V + 3kT/q)/T. */
export const dropPerKelvin = (v: number, gap = 1.12, t = 300, vt = VT_LESSON): number => -(gap - v + 3 * vt) / t;

/** A Zener fed from `supply` through a resistor: the resistor for `iz` amps, and the power in it and in the Zener. */
export function zenerFeed(supply: number, vz: number, iz: number): { ohms: number; resistorW: number; zenerW: number } {
  const ohms = (supply - vz) / iz;
  return { ohms, resistorW: (supply - vz) * iz, zenerW: vz * iz };
}

// ---------------------------------------------------------------------------------------------------------------
// Avalanche

/**
 * Avalanche multiplication near breakdown, Miller's empirical fit: M = 1 / (1 − (V/V_BR)^m), m about 3 to 6 for
 * silicon (4 here). Each carrier that comes into the junction leaves as M. Past V_BR the fit has no meaning: the
 * current is set by the circuit around the diode, so this caps M.
 */
export function multiplication(v: number, vbr: number, m = 4, cap = 1000): number {
  const x = Math.abs(v) / vbr;
  if (x >= 1) return cap;
  return Math.min(cap, 1 / (1 - x ** m));
}

/**
 * The chance that one carrier crossing the junction knocks loose a new pair, so that the whole chain averages M
 * carriers out for one in. Each impact makes a pair, two new carriers, and each carrier hits at most once, so one
 * carrier leads to 1/(1 − 2p) on average: p = (1 − 1/M)/2, which stays under ½ however large M is.
 */
export const ionizeChance = (mult: number): number => Math.max(0, 1 - 1 / Math.max(mult, 1)) / 2;

// ---------------------------------------------------------------------------------------------------------------
// A junction forming: a toy picture, not a device simulation

/** A seeded random stream, so a still frame and a test see the same run. */
export function seeded(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13; s ^= s >>> 17; s ^= s << 5;
    return (s >>> 0) / 4294967296;
  };
}

export interface Carrier { x: number; y: number; alive: boolean }
export interface JunctionSim {
  /** Fixed ions: donors (+) on the N side, x below 0.5; acceptors (−) on the P side. Units: the box is 1 × 1. */
  donors: { x: number; y: number }[];
  acceptors: { x: number; y: number }[];
  electrons: Carrier[];
  holes: Carrier[];
  /** The field along x at each bin's middle (N to P is +), and the bins' count. */
  field: Float64Array;
  /** Pairs that met and cancelled, in all. */
  cancelled: number;
  /** Seconds simulated since the blocks touched. */
  t: number;
  /** Where pairs cancelled in the last step, for a flash. */
  flashes: { x: number; y: number }[];
  /** How strong the field each bare ion makes is, in the toy's units: higher doping packs more charge in each slice. */
  fieldK: number;
  rnd: () => number;
}

const BINS = 48, DIFF = 0.012, MOBILITY = 1, FIELD_K = 1.2, REF = 80, MEET = 0.022;

/** `perSide` ions on each side, on a jittered grid, each with its own carrier next to it. */
export function junctionSim(perSide: number, seed = 7, fieldK = FIELD_K): JunctionSim {
  const rnd = seeded(seed), rows = Math.max(4, Math.round(Math.sqrt(perSide / 2))), cols = Math.ceil(perSide / rows);
  const grid = (x0: number): { x: number; y: number }[] => {
    const out: { x: number; y: number }[] = [];
    for (let i = 0; i < perSide; i++) {
      const c = i % cols, r = Math.floor(i / cols);
      out.push({ x: x0 + ((c + 0.5 + (rnd() - 0.5) * 0.5) / cols) * 0.5, y: (r + 0.5 + (rnd() - 0.5) * 0.5) / rows });
    }
    return out;
  };
  const donors = grid(0), acceptors = grid(0.5);
  const near = (p: { x: number; y: number }): Carrier => ({ x: Math.min(Math.max(p.x + (rnd() - 0.5) * 0.02, 0), 1), y: p.y, alive: true });
  return { donors, acceptors, electrons: donors.map(near), holes: acceptors.map(near), field: new Float64Array(BINS), cancelled: 0, t: 0, flashes: [], fieldK, rnd };
}

const binOf = (x: number) => Math.min(BINS - 1, Math.max(0, Math.floor(x * BINS)));

/** The field from the net charge, by Gauss's law in one dimension: E rises through + charge and falls through −. */
function solveField(s: JunctionSim) {
  const rho = new Float64Array(BINS);
  for (const d of s.donors) rho[binOf(d.x)]! += 1;
  for (const a of s.acceptors) rho[binOf(a.x)]! -= 1;
  for (const e of s.electrons) if (e.alive) rho[binOf(e.x)]! -= 1;
  for (const h of s.holes) if (h.alive) rho[binOf(h.x)]! += 1;
  let e = 0;
  for (let i = 0; i < BINS; i++) {
    const half = (s.fieldK * rho[i]!) / REF / 2;
    s.field[i] = e + half;
    e += 2 * half;
  }
}

/** Moves every carrier `dt` seconds: a random step (diffusion) plus a step along the field (drift), then cancels pairs that meet. */
export function stepJunction(s: JunctionSim, dt: number) {
  solveField(s);
  const spread = Math.sqrt(2 * DIFF * dt), gauss = () => {
    const u = s.rnd() || 1e-9, v = s.rnd();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  };
  const move = (c: Carrier, sign: number) => {
    c.x += sign * MOBILITY * s.field[binOf(c.x)]! * dt + spread * gauss();
    c.y += spread * gauss();
    if (c.x < 0) c.x = -c.x; else if (c.x > 1) c.x = 2 - c.x;
    if (c.y < 0) c.y = -c.y; else if (c.y > 1) c.y = 2 - c.y;
  };
  for (const e of s.electrons) if (e.alive) move(e, -1);
  for (const h of s.holes) if (h.alive) move(h, 1);
  s.flashes = [];
  for (const e of s.electrons) {
    if (!e.alive) continue;
    for (const h of s.holes) {
      if (!h.alive || Math.abs(h.x - e.x) > MEET || Math.abs(h.y - e.y) > MEET) continue;
      e.alive = false;
      h.alive = false;
      s.cancelled++;
      s.flashes.push({ x: (e.x + h.x) / 2, y: (e.y + h.y) / 2 });
      break;
    }
  }
  s.t += dt;
}


/**
 * The bare band in the middle, box units. Each pair that cancelled left one donor bare on the N side and one acceptor
 * on the P side; the ions sit evenly, `perSide` across each half (0.5 wide), so the band is `cancelled / perSide` wide.
 */
export function bareBand(s: JunctionSim): { from: number; to: number } {
  const w = Math.min(1, s.cancelled / s.donors.length);
  return { from: 0.5 - w / 2, to: 0.5 + w / 2 };
}

/** The toy's field strength for a doping (per cm³ on each side): it goes up with the doping, 1.2 at 10¹⁶. */
export const toyField = (doping: number): number => (FIELD_K * doping) / 1e16;

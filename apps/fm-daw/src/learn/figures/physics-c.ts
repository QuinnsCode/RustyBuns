// The numbers behind the physics C figures, on our circuit solver (packages/gear), no DOM: a BJT's bias point under a
// base current, a 12AX7's plate current under a grid voltage and a cathode's heat, a MOSFET's square law, and one sine
// through a tube stage and a transistor stage with its harmonics.
import { Circuit, triodeNet, type Netlist } from "@rustybuns/gear/circuit";

const SR = 96000;

/** An NPN (our 2N3904-ish model) on 9 V through a 4.7 kΩ collector resistor, emitter grounded, `ib` amps into its base. */
export function bjtPoint(ib: number) {
  const c = new Circuit({ input: "x", output: "c", parts: [
    { kind: "R", a: "x", b: "gnd", ohms: 1e3 },
    { kind: "I", a: "gnd", b: "b", amps: ib },
    { kind: "BJT", c: "c", b: "b", e: "gnd" },
    { kind: "R", a: "vcc", b: "c", ohms: 4.7e3 },
    { kind: "V", a: "vcc", b: "gnd", volts: 9 },
  ] }, SR);
  const vce = c.settle(0), ic = (9 - vce) / 4.7e3;
  const region = ib <= 1e-9 ? "cutoff" : vce < 0.3 ? "saturation" : "active";
  return { ic, vce, vbe: c.volts("b"), region } as const;
}

/** An N-channel enhancement MOSFET (V_t = 2 V, k = 2 mA/V², the lesson's part): the drain current, amps. */
export function mosfetId(vgs: number, vds: number, vt = 2, k = 2e-3): number {
  const ov = vgs - vt;
  if (ov <= 0) return 0;
  return vds < ov ? k * (ov * vds - (vds * vds) / 2) : 0.5 * k * ov * ov;
}

/**
 * A 12AX7 half (our solver's Koren model) with 250 V on its plate and `vg` on its grid: the space-charge-limited plate
 * current, amps. `emission` caps it at what a cathode at `kelvin` can give (Richardson–Dushman, W = 1 eV, scaled so a
 * hot cathode at 1050 K could give 20 mA: far more than flows, which is why the current is space-charge limited).
 */
export function triodeCurrent(vg: number): number {
  const c = new Circuit({ input: "g", output: "p", parts: [
    { kind: "Triode", p: "p", g: "g", k: "gnd" },
    { kind: "R", a: "bp", b: "p", ohms: 10 },
    { kind: "V", a: "bp", b: "gnd", volts: 250 },
  ] }, SR);
  return Math.max(0, (250 - c.settle(vg)) / 10);
}
export const emission = (kelvin: number) => 20e-3 * (kelvin / 1050) ** 2 * Math.exp(-(1 / 8.617e-5) * (1 / kelvin - 1 / 1050));

/** The two stages of the clip figure: one 12AX7 stage (Q Amp's, cathode bypassed) and the BJT lesson's common-emitter stage. */
export const STAGES = {
  tube: triodeNet({ rk: 1.5e3, ck: 22e-6, cc: 1e-6 }),
  bjt: { input: "in", output: "c", parts: [
    { kind: "C", a: "in", b: "b", farads: 10e-6 },
    { kind: "R", a: "vcc", b: "b", ohms: 100e3 }, { kind: "R", a: "b", b: "gnd", ohms: 22e3 },
    { kind: "BJT", c: "c", b: "b", e: "e" },
    { kind: "R", a: "vcc", b: "c", ohms: 4.7e3 }, { kind: "R", a: "e", b: "gnd", ohms: 1e3 },
    { kind: "V", a: "vcc", b: "gnd", volts: 9 },
  ] } satisfies Netlist,
} as const;
/** The input peak at which each stage reaches 1% total harmonic distortion at 1 kHz (found with `runStage`). */
export const ONSET = { tube: 0.215, bjt: 0.724 } as const;

/** Harmonics 1 to `count` of one period of a wave, as amplitudes. */
export function harmonics(wave: ArrayLike<number>, count = 9): number[] {
  const N = wave.length, out: number[] = [];
  for (let k = 1; k <= count; k++) {
    let re = 0, im = 0;
    for (let i = 0; i < N; i++) { re += wave[i]! * Math.cos((2 * Math.PI * k * i) / N); im += wave[i]! * Math.sin((2 * Math.PI * k * i) / N); }
    out.push((2 * Math.hypot(re, im)) / N);
  }
  return out;
}

/** A 1 kHz sine of `peak` volts through `net`, settled: its last period (the DC taken off) and its harmonics in dB below the first. */
export function runStage(net: Netlist, peak: number) {
  const N = SR / 1000, c = new Circuit(net, SR);
  c.settle(0);
  const wave = new Float32Array(N);
  for (let i = 0; i < N * 30; i++) { const y = c.step(peak * Math.sin((2 * Math.PI * i) / N)); if (i >= N * 29) wave[i - N * 29] = y; }
  const mean = wave.reduce((s, y) => s + y, 0) / N;
  for (let i = 0; i < N; i++) wave[i] = wave[i]! - mean;
  const h = harmonics(wave), db = h.map((x) => 20 * Math.log10(Math.max(x, 1e-12) / h[0]!));
  const thd = Math.sqrt(h.slice(1).reduce((s, x) => s + x * x, 0)) / h[0]!;
  return { wave, db, thd, gain: h[0]! / peak };
}

/** A number with its unit, to `digits` significant figures. */
export const unit = (x: number, u: string, digits = 3) => `${Number(x.toPrecision(digits))} ${u}`;

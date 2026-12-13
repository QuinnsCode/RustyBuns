// The power chips a pedal board's rails come from (#7685): the 78L05 and 78L09 regulators, the adjustable LM317, and
// the ICL7660, TC1044 and LT1054 charge pumps that double a 9 V adapter to 18 V or turn it into −9 V. They set the
// rails a board runs on (a reader's `supplies` and op-amp `rail`), not parts the solver steps: a regulator is its
// output and the ripple it lets through, a pump its output sagging through the datasheet's output resistance.
//
// Values are typical ones from each maker's datasheet at light load (a few mA, what a pedal draws).

/** A linear regulator: fixed `volts` (or the LM317's 1.25 V reference), the drop it needs, and how far it cuts ripple. */
export interface Regulator { kind: "regulator"; volts: number; dropout: number; rejectDb: number }
/** A charge pump: its output resistance in ohms, and the most it takes in. */
export interface ChargePump { kind: "pump"; rout: number; maxIn: number }

export const POWER_CHIPS = {
  // 78Lxx: 1.7 V dropout; ripple rejection about 60 dB (5 V) and 55 dB (9 V).
  "78L05": { kind: "regulator", volts: 5, dropout: 1.7, rejectDb: 60 },
  "78L09": { kind: "regulator", volts: 9, dropout: 1.7, rejectDb: 55 },
  // `volts` is the reference: Vout = 1.25 × (1 + R2/R1). About 1.7 V dropout at a few mA, 65 dB without a cap on ADJ.
  LM317: { kind: "regulator", volts: 1.25, dropout: 1.7, rejectDb: 65 },
  // Output resistance (typical): ICL7660 55 Ω, TC1044S 60 Ω, LT1054 10 Ω. The LT1054 takes up to 15 V.
  ICL7660: { kind: "pump", rout: 55, maxIn: 10 },
  TC1044: { kind: "pump", rout: 60, maxIn: 10 },
  LT1054: { kind: "pump", rout: 10, maxIn: 15 },
} satisfies Record<string, Regulator | ChargePump>;
export type PowerChip = keyof typeof POWER_CHIPS;
export const isPowerChip = (mpn: string | undefined): mpn is PowerChip => mpn !== undefined && Object.hasOwn(POWER_CHIPS, mpn);

/** A 9 V adapter's ripple, volts peak to peak: a little, from a regulated wall wart. */
export const ADAPTER_RIPPLE = 0.05;
/**
 * How close a TL072 (and most op-amps pedals use) swings to each rail into a pedal's light load, volts. Not rail to
 * rail: on 9 V it swings about 7 V peak to peak, on 18 V about 16.
 */
export const OPAMP_HEADROOM = 1;

/** Where a board's power comes from: a plain adapter, or an adapter into one of the power chips. */
export type PowerSupply =
  | { adapter: number; ripple?: number }
  | { adapter: number; ripple?: number; chip: "78L05" | "78L09" }
  /** An LM317 set by its two resistors: R1 from OUT to ADJ, R2 from ADJ to ground. */
  | { adapter: number; ripple?: number; chip: "LM317"; r1: number; r2: number }
  /** A charge pump doubling the adapter (one rail of twice it) or inverting it (a negative rail beside it), with `amps` drawn from it. */
  | { adapter: number; ripple?: number; chip: "ICL7660" | "TC1044" | "LT1054"; mode: "double" | "invert"; amps?: number };

/** What a supply gives: its rail (negative for an inverter), the ripple on it, and the span an op-amp across it sees. */
export interface Rail { volts: number; ripple: number; span: number }

/** The rail a supply makes. A regulator short of its dropout follows the adapter down and lets its ripple through. */
export function supplyRail(s: PowerSupply): Rail {
  const ripple = s.ripple ?? ADAPTER_RIPPLE;
  if (!("chip" in s)) return { volts: s.adapter, ripple, span: s.adapter };
  if (s.chip === "ICL7660" || s.chip === "TC1044" || s.chip === "LT1054") {
    const c = POWER_CHIPS[s.chip];
    if (s.adapter > c.maxIn) throw new Error(`${s.chip} takes ${c.maxIn} V at most, not ${s.adapter}`);
    const out = s.adapter - (s.amps ?? 0) * c.rout;
    // A pump passes the adapter's ripple on: twice it when its caps stack on the adapter.
    return s.mode === "double"
      ? { volts: s.adapter + out, ripple: ripple * 2, span: s.adapter + out }
      : { volts: -out, ripple, span: s.adapter + out };
  }
  const c = POWER_CHIPS[s.chip];
  const set = s.chip === "LM317" ? c.volts * (1 + s.r2 / s.r1) : c.volts;
  const ceiling = s.adapter - c.dropout;
  if (set >= ceiling) return { volts: ceiling, ripple, span: ceiling };
  return { volts: set, ripple: ripple * 10 ** (-c.rejectDb / 20), span: set };
}

/**
 * A supply as a board reader's options: its net's DC source (`supplies`, the inverter's negative rail on `negNet`
 * beside the adapter on `net`) and the op-amps' swing around the bias (`rail`, ± volts), `OPAMP_HEADROOM` in from
 * each side of the span.
 */
export function boardSupply(s: PowerSupply, net = "V_PLUS", negNet = "V_MINUS"): { supplies: Record<string, number>; rail: number } {
  const r = supplyRail(s);
  const supplies = r.volts < 0 ? { [net]: s.adapter, [negNet]: r.volts } : { [net]: r.volts };
  return { supplies, rail: Math.max(0, r.span / 2 - OPAMP_HEADROOM) };
}

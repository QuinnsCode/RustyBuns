// A circuit of your own as a pedal: the netlist of a board off Q Amp's bench (src/circuit/bench.ts), small enough to
// travel in the project with the pedalboard it's on, so everyone in a sesh and every bounce plays the same circuit. The
// project and the world read it, so it imports only the solver's types (test/qpedals-own.test.ts keeps the chip names
// here the same as the solver's). The cap is on one circuit's size, never on how many pedals there are.
import type { Netlist, Part } from "@rustybuns/gear/circuit";
import { arr, Bad, bool, num, obj, oneOf, opt, str, type Guard, type Of } from "@rustybuns/util/guard";

/** The most one circuit holds: parts, the nodes they join, knobs, and characters as JSON. */
export const MAX_PARTS = 250, MAX_NODES = 120, MAX_POTS = 16, MAX_CIRCUIT_CHARS = 24_000;

export const OPAMP_NAMES = ["TL072", "TL074", "JRC4558", "RC4558", "NE5532", "LM741", "LM308", "LM358", "LM324", "OPA2134", "TL071", "LF353", "MC1458", "NE5534", "NJM2068", "OPA2604", "OP07", "CA3130", "LM386"] as const;
export const MOSFET_NAMES = ["BS170", "2N7000", "BS250"] as const;
export const TUBE_NAMES = ["12AX7", "12AT7"] as const;

const N = str(40), some = opt(bool()), is = <const K extends string>(k: K) => oneOf([k]);
/** A value the solver divides by or takes a log of: never zero, never past what a part could be. */
const OHMS = num(1e-3, 1e12), SMALL = num(1e-18, 1), GAIN = num(1e-6, 1e6), VOLTS = num(-1000, 1000), SECONDS = num(1e-6, 100);
type PartOf<K extends Part["kind"]> = Extract<Part, { kind: K }>;
/** One guard per kind of part the solver has: a new kind there won't compile until it's read here. */
const PARTS: { [K in Part["kind"]]: Guard<PartOf<K>> } = {
  R: obj({ kind: is("R"), a: N, b: N, ohms: OHMS, noisy: some }),
  C: obj({ kind: is("C"), a: N, b: N, farads: SMALL }),
  V: obj({ kind: is("V"), a: N, b: N, volts: VOLTS }),
  I: obj({ kind: is("I"), a: N, b: N, amps: num(-10, 10) }),
  D: obj({ kind: is("D"), a: N, k: N, is: opt(SMALL), n: opt(num(0.1, 100)), bv: opt(num(0.1, 1000)), pair: some }),
  Opamp: obj({ kind: is("Opamp"), plus: N, minus: N, out: N, rail: opt(num(0, 1000)), chip: opt(oneOf(OPAMP_NAMES)) }),
  VarR: obj({ kind: is("VarR"), a: N, b: N, ctl: N, hi: OHMS, lo: OHMS, switch: some }),
  Triode: obj({ kind: is("Triode"), p: N, g: N, k: N, tube: opt(oneOf(TUBE_NAMES)) }),
  L: obj({ kind: is("L"), a: N, b: N, henries: num(1e-12, 1e4), ohms: opt(OHMS) }),
  BJT: obj({ kind: is("BJT"), c: N, b: N, e: N, pnp: some, ge: some, is: opt(SMALL), bf: opt(GAIN), br: opt(GAIN), leak: opt(num(0, 1)) }),
  JFET: obj({ kind: is("JFET"), d: N, g: N, s: N, p: some, idss: opt(SMALL), vp: opt(num(1e-3, 100)), lambda: opt(num(0, 10)) }),
  MOSFET: obj({ kind: is("MOSFET"), d: N, g: N, s: N, p: some, chip: opt(oneOf(MOSFET_NAMES)), beta: opt(num(1e-9, 1e3)), vth: opt(num(-100, 100)), lambda: opt(num(0, 10)) }),
  Pot: obj({ kind: is("Pot"), a: N, w: N, b: N, ohms: OHMS, at: opt(num(0, 1)), taper: opt(oneOf(["lin", "log", "rlog"])) }),
  LDR: obj({ kind: is("LDR"), a: N, b: N, la: N, lk: N, dark: opt(OHMS), lit: opt(OHMS), rise: opt(SECONDS), fall: opt(SECONDS), lamp: opt(OHMS) }),
  OTA: obj({ kind: is("OTA"), plus: N, minus: N, out: N, abc: N }),
};
const Kind = obj({ kind: str(10) });
const isKind = (k: string): k is Part["kind"] => Object.hasOwn(PARTS, k);
const OnePart: Guard<Part> = (v) => {
  const { kind } = Kind(v);
  if (!isKind(kind)) throw new Bad("a part the solver has");
  return PARTS[kind](v);
};

/** The nodes a part joins, by field. A `VarR`'s `ctl` is a control's name, not a node. */
const PINS: { [K in Part["kind"]]: readonly string[] } = {
  R: ["a", "b"], C: ["a", "b"], V: ["a", "b"], I: ["a", "b"], L: ["a", "b"], VarR: ["a", "b"], D: ["a", "k"], Opamp: ["plus", "minus", "out"], Triode: ["p", "g", "k"],
  BJT: ["c", "b", "e"], JFET: ["d", "g", "s"], MOSFET: ["d", "g", "s"], Pot: ["a", "w", "b"], LDR: ["a", "b", "la", "lk"], OTA: ["plus", "minus", "out", "abc"],
};
const nodesOf = (p: Part): string[] => Object.entries(p).flatMap(([k, v]) => (typeof v === "string" && PINS[p.kind].includes(k) ? [v] : []));

const Raw = obj({ name: str(40), parts: arr(OnePart, MAX_PARTS, { min: 1 }), input: N, output: N, pots: arr(str(24), MAX_POTS) });
/** A circuit as a pedal keeps it. `pots` names its knobs, one for each `Pot` among the parts, in their order. */
export type Circuit = Of<typeof Raw>;
export const Circuit: Guard<Circuit> = (v) => {
  const c = Raw(v), nodes = new Set(c.parts.flatMap(nodesOf));
  if (nodes.size > MAX_NODES) throw new Bad(`a circuit of up to ${MAX_NODES} nodes`);
  if (!nodes.has(c.input) || !nodes.has(c.output)) throw new Bad("a circuit with its input and output on a part");
  if (c.parts.filter((p) => p.kind === "Pot").length !== c.pots.length) throw new Bad("a name for each pot");
  if (JSON.stringify(c).length > MAX_CIRCUIT_CHARS) throw new Bad(`a circuit of up to ${MAX_CIRCUIT_CHARS} characters`);
  return c;
};

const GROUND = new Set(["gnd", "GND", "0"]);
/** A board's netlist (src/circuit/bench.ts) packed to travel: its long net names made short. A string says why it can't. */
export function packCircuit(name: string, net: Netlist, pots: readonly string[]): Circuit | string {
  const names = new Map<string, string>();
  const short = (n: string) => { if (GROUND.has(n)) return "gnd"; const was = names.get(n) ?? `n${names.size}`; names.set(n, was); return was; };
  const parts = net.parts.map((p) => Object.fromEntries(Object.entries(p).map(([k, v]) => [k, typeof v === "string" && PINS[p.kind].includes(k) ? short(v) : v])));
  try {
    return Circuit({ name: name.trim().slice(0, 40) || "My circuit", parts, input: short(net.input), output: short(net.output), pots: pots.map((p) => p.slice(0, 24)) });
  } catch (e) {
    if (!(e instanceof Bad)) throw e;
    return net.parts.length > MAX_PARTS ? `It has ${net.parts.length} parts. A pedal here holds up to ${MAX_PARTS}.` : `It won't fit on a pedalboard: it needs ${e.why}.`;
  }
}

/** The circuit with its knobs at these turns, 0 to 10. */
export function circuitNet(c: Circuit, knobs: readonly number[]): Netlist {
  let i = 0;
  return { input: c.input, output: c.output, parts: c.parts.map((p) => (p.kind === "Pot" ? { ...p, at: (knobs[i++] ?? 5) / 10 } : p)) };
}

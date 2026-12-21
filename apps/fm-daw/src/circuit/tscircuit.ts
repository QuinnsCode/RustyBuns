// tscircuit board → netlist. Every circuit Q Amp plays is a board in `circuits/*.tsx`
// (`<resistor>`, `<capacitor>`, `<diode>`, `<chip>`, ...), rendered to circuit JSON by
// `scripts/boards.ts`; its `source_*` elements are the schematic, and every port
// already names its net (`subcircuit_connectivity_map_key`), so this is a lookup,
// not a trace walk. No tscircuit import: the app reads the JSON.
//
// `<inductor>`, `<potentiometer>` and `<transistor>` map straight to parts. Chips are
// told apart by their pin labels: OUT, INP and INN make an op-amp (its supply pins
// are ignored; the rails come from `rail`), and with IABC an OTA. A dual or quad package
// (a TL074, an LM13700) letters each amp's pins (OUTA, INPA, INNA, IABCA, ...) and each
// becomes a part of its own, U1A, U1B and so on. PLATE, GRID and
// CATHODE make a 12AX7 (another tube by `tubes`); DRAIN, GATE and SOURCE a JFET; LEDA, LEDK, LDR1 and LDR2 a
// vactrol (an LED lighting an LDR); LDR1 and LDR2 alone a bare photocell under a lamp.
// An unbuffered CD4069UB or CD4049UB (its part number) with INA/OUTA … INF/OUTF is played as an amp: each gate
// that is wired up becomes a P and an N MOSFET (U1AP, U1AN) between its VDD and VSS pins, so VDD wants a
// `supplies` entry, not `acGround`. A buffered CD4049 or CD4069 is logic, and throws.
// A transistor array (CA3046, CA3086, THAT340, or a matched pair: LM394, SSM2210, SSM2212), by its part number,
// labels each transistor's pins C1/B1/E1, C2/B2/E2 … and becomes that many BJTs, U1Q1, U1Q2 and so on. A
// CA3046/3086's Q1 and Q2 share one emitter pin (the diff pair): label it E1. Its substrate pin is ignored.
// A CD4066 (by its part number) labels each switch INA/OUTA/CTLA … D, and a CD4053 its three two-way switches
// X/X0/X1 (picked by A), Y/Y0/Y1 (B), Z/Z0/Z1 (C), with INH tied low (to VDD, all are off). Each switch is a
// `VarR` switch on the control net its CTL or select pin sits on (a rig `Mod`'s `ctl`, 0 to 1 of VDD): on at
// half the supply or more, the datasheet's Ron at VDD − VSS (VEE on a 4053), so VDD wants a `supplies` entry;
// off, 1 GΩ. A control pin tied to VDD or VSS makes the switch a plain resistor or nothing.
// An LM386 (pins IN+, IN-, OUT, GAIN1, GAIN8, BYPASS, VS) is the datasheet's equivalent: an op-amp, U1, with
// 2 × 15k feedback onto GAIN1, 1.35k from GAIN1 to GAIN8 and 150 Ω from GAIN8 to IN-, so ×20 (26 dB) with GAIN1
// and GAIN8 open and ×200 (46 dB) with a cap across them; 50k from each input to ground; and a DC source, U1V,
// that lifts its output to VS/2. It clips 1 V short of each rail, so VS wants a `supplies` entry. A driven IN-
// gets a follower, U1N. BYPASS only steadies the bias; the sim's supply is already steady.
// Its op-amps are gear's `LM386`: 300 kHz at ×20, 30 kHz at ×200.
// A PT2399 (by its part number) is an echo block, not solver parts: the reader keeps the resistors and pots on
// its pin 6 (VCO) down to ground in `echoes`, and `echoOhms` sums them at the knobs' turns for gear's `Pt2399`.
// A net named in `supplies` gets a DC source to ground.
// Knobs and part swaps reach the board by part name (`knobs`, `values`, `diodes`).
//
// A resistance an LFO or envelope moves (`Part` "VarR") is drawn as the real part
// that moves: a JFET's channel, an LDR (bare or in a vactrol), a pot under a foot.
// `moved` names it with the control that moves it and its range, and the reader
// puts a `VarR` across its channel (DRAIN to SOURCE, LDR1 to LDR2, a pot's two ends).
// The control's own circuit (the LFO, the lamp driver, the envelope follower) is
// off the board, on a net named after the control. A bare photocell must be `moved`.
//
// A pot's `knobs` turn (0 to 1, 0.5 if not given) moves its wiper from pin1 toward
// pin3. A two-pin pot (tscircuit's default) is a variable resistor, `max × t`.
//
// A real 9 V pedal board (circuits/q-drive.tsx) also carries parts the sim
// doesn't hear: name them in `leaveOut` (jacks, footswitch, LED, the supply
// diode). Its 9 V rail and 4.5 V bias are steady, so to the signal they are
// ground: name them in `acGround`. A part left with both ends on one node
// (the bias divider, the supply caps) carries no signal and is dropped.
import { arr, bool, check, int, num, obj, oneOf, opt, raw, str } from "@rustybuns/util/guard";
import { CMOS_INVERTERS, isCmosInverterChip, isOpampChip, potShare, type Netlist, type OpampChip, type Part, type TubeName } from "@rustybuns/gear/circuit";

export const Kind = obj({ type: str(80) });
export const Component = obj({
  source_component_id: str(200), ftype: str(80), name: str(80),
  resistance: opt(num(1e-3, 1e12)), capacitance: opt(num(1e-15, 10)), inductance: opt(num(1e-12, 1e3)),
  max_resistance: opt(num(1e-3, 1e12)), transistor_type: opt(oneOf(["npn", "pnp"])),
  manufacturer_part_number: opt(str(120)),
});
export const Port = obj({
  source_port_id: str(200), source_component_id: str(200), name: str(80),
  pin_number: opt(int(0, 10_000)), port_hints: opt(arr(str(80), 32)), subcircuit_connectivity_map_key: opt(str(400)),
});
export const Net = obj({ name: str(200), is_ground: opt(bool()), subcircuit_connectivity_map_key: opt(str(400)) });
const PcbBoard = obj({ width: num(0, 10_000), height: num(0, 10_000) });

type Named<P> = P extends unknown ? P & { name: string } : never;
/** One part on a board, by its silkscreen name, with the nets its pins sit on (before `BoardOptions`). */
export type BoardPart = Named<Part>;

/**
 * A board read out of its circuit JSON: its parts, its named nets, and the PCB's size in millimetres if the JSON has its `pcb_board`.
 * `node(key)` is the node a connectivity key (a schematic trace's `data-subcircuit-connectivity-map-key`) is in the netlist.
 */
export interface Board {
  parts: BoardPart[]; nets: string[]; mm: { w: number; h: number } | null; node: (key: string) => string; switches: Record<string, AnalogSwitch>;
  /** An LM386's op-amps and output lift (U1, U1N, U1V) by part name: the VS net its swing and bias follow. */
  powerAmps: Record<string, string>;
  /** A PT2399's pin-6 resistance by part name: the resistors and pots in series from VCO to ground, each with the pin it is entered by. */
  echoes: Record<string, EchoLeg[]>;
}

/** One part on a PT2399's pin-6 path: its name, and for a pot the leg it is (a to the wiper, or the wiper to b). */
export interface EchoLeg { name: string; leg?: "a" | "b" }

/** An LM386's internal network: 15k feedback (doubled by its input pair's mirror), 1.35k GAIN1–GAIN8, 150 Ω to IN-. Its op-amp's
 *  rail sits 1.3 V in from each supply rail: the soft clamp runs about 0.3 V past it when driven hard, so it clips 1 V short. */
const LM386 = { rf: 2 * 15e3, r18: 1.35e3, r8: 150, rin: 50e3, headroom: 1.3 };

/** An analog switch's channel (a CD4066's, a CD4053's) by part name: its supply nets, and whether a high control closes it. */
export interface AnalogSwitch { vdd: string; low: string; high: boolean }

/** A CD4000B analog switch's typical Ron (CD4066B and CD4053B alike) at VDD − VSS of 5, 10 and 15 V. */
const SWITCH_RON: [number, number][] = [[5, 470], [10, 180], [15, 125]];
/** An open CMOS switch: its leakage as a resistance. */
export const SWITCH_OFF = 1e9;
/** A CD4066 or CD4053's on resistance at a supply span of `volts`, between the datasheet's points (held at 5 and 15 V). */
export function switchRon(volts: number): number {
  const v = Math.min(15, Math.max(5, volts)), [[v0, r0], [v1, r1]] = v <= 10 ? SWITCH_RON : SWITCH_RON.slice(1);
  return r0 + ((r1 - r0) * (v - v0)) / (v1 - v0);
}

/** A pot on the board: its name (the knob's) and its full resistance. */
export interface BoardPot { name: string; ohms: number }

/** A diode's junction: saturation current and ideality, and a Zener's breakdown and back-to-back pairing (`Part` "D"). */
export interface Junction { is: number; n: number; bv?: number; pair?: boolean }

/** What reading a board needs to know: the box's parts to leave out, and the nets that are ground to the signal. */
export interface ReadOptions {
  /** Nets that are ground to the signal: a steady supply rail or bias. */
  acGround?: string[];
  /** Components the sim leaves out, by name. */
  leaveOut?: string[];
}

export interface BoardOptions extends ReadOptions {
  /** The net the guitar drives (default "IN") and the net read out (default "OUT"). */
  input?: string;
  output?: string;
  /** DC supplies by net name, in volts: `{ B_PLUS: 300 }`. A pedal's power chip gives these and `rail` (gear's `boardSupply`). */
  supplies?: Record<string, number>;
  /** Op-amp output swing, ± volts (default 4). */
  rail?: number;
  /** Transistors (by name, "Q1") that are germanium; the rest are silicon. */
  germanium?: string[];
  /** Triode chips (by name) that aren't a 12AX7: `{ V1: "12AT7" }`. */
  tubes?: Record<string, TubeName>;
  /** JFET chips (by name) that are P-channel; the rest are N. */
  pChannel?: string[];
  /** Each pot's turn by name, 0 to 1 (default 0.5). */
  knobs?: Record<string, number>;
  /** New values by part name, replacing the board's: ohms (a resistor or pot), farads or henries. 0 takes the part off the board. */
  values?: Record<string, number>;
  /** Diodes by part name: another junction, or null for an empty socket. */
  diodes?: Record<string, Junction | null>;
  /** Resistors that hiss (`Part` "R" `noisy`). */
  noisy?: string[];
  /** Parts a control moves, by name: each becomes a `VarR` across its channel, `hi` ohms at control 0 to `lo` at 1. */
  moved?: Record<string, Moved>;
  /** Op-amps (by name, U1 or U1A) in another chip than the board names: `{ U1: "LM308" }` (gear's `OPAMPS`). */
  chips?: Record<string, OpampChip>;
  /** Op-amps (by name) that never clip: no rails, so they cost no Newton (`Part` "Opamp" `rail: 0`). */
  linear?: string[];
  /** Transistors' own constants by name (saturation current, gains, leakage), over the silicon or germanium defaults. */
  bjt?: Record<string, { is?: number; bf?: number; br?: number; leak?: number }>;
}

/** What moves a part: the control's name (a rig `Mod`'s `ctl`) and its range in ohms. */
export interface Moved { ctl: string; hi: number; lo: number }

/**
 * Diodes a board names by part number (tscircuit's `manufacturerPartNumber`), with their junctions tuned to the forward
 * drop at about 1 mA. A diode with no part number, or one not here, is a silicon 1N4148. A remade board (Circuit Lab)
 * carries its clipper swaps this way, so it plays the same read on its own.
 */
/** A B5819W Schottky's junction (about 0.25 V at 10 mA): a clipper swap, and the sound wall's gate diode (wall/sims.ts). */
export const SCHOTTKY_JUNCTION: Junction = { is: 1e-6, n: 1.05 };
/** A 3 mm red LED's junction (about 1.8 V at 1 mA): the solver's own LED (packages/gear mna.ts, LED_IS and LED_N), the
 *  clipper's LED swap, and the LED in Learn's figures. */
export const LED_JUNCTION: Junction = { is: 1e-18, n: 2 };

export const DIODE_PARTS: Partial<Record<string, Junction>> = {
  "1N4148": { is: 2.52e-9, n: 1.752 },
  "1N34A": { is: 1.4e-7, n: 1.3 },
  "LED-RED-3MM": LED_JUNCTION,
  BS170: { is: 2e-10, n: 3 },
  B5819W: SCHOTTKY_JUNCTION,
  // A dual 2.7 V Zener, back to back (SOT-23, anodes joined on the third pin, left free): about 3.2 V either way. A 4.7 V
  // pair would cut past the op-amp's ±4 V swing and sound like an empty socket.
  "BZB84-C2V7": { is: 2.52e-9, n: 1.752, bv: 2.7, pair: true },
};

/** The units a multi-amp package's pin labels end in. */
const UNITS = ["A", "B", "C", "D"];
/** Transistor arrays by part-number prefix: each transistor in pin order, true for a PNP. */
const TRANSISTOR_ARRAYS: [string, boolean[]][] = [
  ["CA3046", [false, false, false, false, false]], ["CA3086", [false, false, false, false, false]],
  ["THAT340", [false, false, true, true]], ["LM394", [false, false]], ["SSM2210", [false, false]], ["SSM2212", [false, false]],
];

/** The gates of a hex inverter. */
const GATES = ["A", "B", "C", "D", "E", "F"];

/** Reads a board out of tscircuit's circuit JSON. Throws, naming the part, on what the simulator can't model. */
export function readBoard(json: unknown, o: ReadOptions = {}): Board {
  const els = arr(raw, 100_000)(json);
  const comps: ReturnType<typeof Component>[] = [], ports: ReturnType<typeof Port>[] = [], nets: ReturnType<typeof Net>[] = [];
  let mm: Board["mm"] = null;
  for (const e of els) {
    const t = check(Kind, e)?.type;
    if (t === "source_component") comps.push(Component(e));
    else if (t === "source_port") ports.push(Port(e));
    else if (t === "source_net") nets.push(Net(e));
    else if (t === "pcb_board" && !mm) { const p = PcbBoard(e); mm = { w: p.width, h: p.height }; }
  }
  const netName = new Map<string, string>();
  const ground = new Set(o.acGround);
  for (const n of nets) if (n.subcircuit_connectivity_map_key) netName.set(n.subcircuit_connectivity_map_key, n.is_ground || ground.has(n.name) ? "gnd" : n.name);
  const skip = new Set(o.leaveOut);
  const switches: Record<string, AnalogSwitch> = {}, powerAmps: Record<string, string> = {}, vcos: [string, string][] = [];
  const nodeOf = (p: ReturnType<typeof Port>) => {
    const key = p.subcircuit_connectivity_map_key;
    return key ? netName.get(key) ?? key : `open:${p.source_port_id}`;
  };
  const parts = comps.filter((c) => !skip.has(c.name)).flatMap((c): BoardPart | BoardPart[] => {
    const name = c.name;
    const pins = ports.filter((p) => p.source_component_id === c.source_component_id).sort((a, b) => (a.pin_number ?? 0) - (b.pin_number ?? 0));
    const label = (pin: string) => {
      const p = pins.find((q) => q.name.toUpperCase() === pin);
      if (!p) throw new Error(`${name}: no ${pin} pin`);
      return nodeOf(p);
    };
    /** The pin whose name or hint is one of `names`. */
    const pin = (...names: string[]) => {
      const p = pins.find((q) => names.includes(q.name.toLowerCase()) || q.port_hints?.some((h) => names.includes(h.toLowerCase())));
      if (!p) throw new Error(`${name}: no ${names[0]} pin`);
      return nodeOf(p);
    };
    const two = () => {
      if (pins.length !== 2) throw new Error(`${name}: ${pins.length} pins, expected 2`);
      return [nodeOf(pins[0]), nodeOf(pins[1])];
    };
    if (c.ftype === "simple_resistor") {
      const [a, b] = two();
      if (c.resistance === undefined) throw new Error(`${name}: no resistance`);
      return { name, kind: "R", a, b, ohms: c.resistance };
    }
    if (c.ftype === "simple_capacitor") {
      const [a, b] = two();
      if (c.capacitance === undefined) throw new Error(`${name}: no capacitance`);
      return { name, kind: "C", a, b, farads: c.capacitance };
    }
    if (c.ftype === "simple_inductor") {
      const [a, b] = two();
      if (c.inductance === undefined) throw new Error(`${name}: no inductance`);
      return { name, kind: "L", a, b, henries: c.inductance };
    }
    if (c.ftype === "simple_potentiometer") {
      if (c.max_resistance === undefined) throw new Error(`${name}: no maxResistance`);
      if (pins.length === 2) { const [a, w] = two(); return { name, kind: "Pot", a, w, b: w, ohms: c.max_resistance }; }
      if (pins.length !== 3) throw new Error(`${name}: ${pins.length} pins, expected 2 or 3`);
      const w = pins.find((p) => p.name.toLowerCase() === "wiper" || p.port_hints?.includes("wiper")) ?? pins[1];
      const [a, b] = pins.filter((p) => p !== w).map(nodeOf);
      return { name, kind: "Pot", a, w: nodeOf(w), b, ohms: c.max_resistance };
    }
    if (c.ftype === "simple_transistor") {
      return { name, kind: "BJT", c: pin("collector", "c"), b: pin("base", "b"), e: pin("emitter", "e"), pnp: c.transistor_type === "pnp", ge: false };
    }
    if (c.ftype === "simple_diode") {
      two();
      const anode = pins.find((p) => p.port_hints?.includes("anode")) ?? pins[0];
      const cathode = pins.find((p) => p !== anode);
      if (!cathode) throw new Error(`${name}: no cathode`);
      const j = c.manufacturer_part_number === undefined ? undefined : DIODE_PARTS[c.manufacturer_part_number];
      return { name, kind: "D", a: nodeOf(anode), k: nodeOf(cathode), ...j };
    }
    if (c.ftype === "simple_chip") {
      const names = new Set(pins.map((p) => p.name.toUpperCase()));
      // A dual or quad package (TL072, TL074, LM13700): OUTA, INPA, INNA (and IABCA) make unit U1A, and so on.
      const units = UNITS.filter((u) => names.has(`OUT${u}`) && names.has(`INP${u}`) && names.has(`INN${u}`));
      // An op-amp sounds like its part number (gear's `OPAMPS`: a JRC4558, an LM308); one with none is a TL072.
      const mpn = c.manufacturer_part_number, chip = isOpampChip(mpn) ? { chip: mpn } : {};
      if (mpn && /^PT2399/i.test(mpn)) {
        // The echo chip: its pin 6 (VCO, or pin number 6) sets the delay; the rest of it is gear's `Pt2399`, not solver parts.
        const vco = pins.find((p) => p.name.toUpperCase() === "VCO") ?? pins.find((p) => p.pin_number === 6);
        if (!vco) throw new Error(`${name}: no VCO pin (pin 6)`);
        vcos.push([name, nodeOf(vco)]);
        return [];
      }
      const array = mpn && names.has("C1") && names.has("B1") ? TRANSISTOR_ARRAYS.find(([k]) => mpn.toUpperCase().startsWith(k))?.[1] : undefined;
      if (array) {
        // A transistor left with every pin open carries nothing; the rest are BJTs. Q2 with no E2 pin shares E1.
        return array.flatMap((pnp, i): BoardPart[] => {
          const k = i + 1, e = label(k === 2 && !names.has("E2") ? "E1" : `E${k}`), c = label(`C${k}`), b = label(`B${k}`);
          return [c, b, e].every((n) => n.startsWith("open:")) ? [] : [{ name: `${name}Q${k}`, kind: "BJT", c, b, e, pnp, ge: false }];
        });
      }
      const sw = mpn && /^(CD)?4066/i.test(mpn) ? 4066 : mpn && /^(CD)?4053/i.test(mpn) ? 4053 : 0;
      /** One switch's channel, a to b, closed by `ctl` high (or low, `high` false); none if both ends are open. */
      const switchChannel = (part: string, a: string, b: string, ctl: string, high: boolean, vdd: string, low: string): BoardPart[] => {
        if (a.startsWith("open:") && b.startsWith("open:")) return [];
        if (ctl.startsWith("open:")) throw new Error(`${part}: its control pin is open; put it on a net a mod moves, or tie it to VDD or VSS`);
        switches[part] = { vdd, low, high };
        const ron = switchRon(9);
        return [{ name: part, kind: "VarR", a, b, ctl, switch: true, ...(high ? { hi: SWITCH_OFF, lo: ron } : { hi: ron, lo: SWITCH_OFF }) }];
      };
      if (sw === 4066) {
        const vdd = label("VDD"), vss = label("VSS");
        return UNITS.filter((u) => names.has(`IN${u}`) && names.has(`OUT${u}`) && names.has(`CTL${u}`))
          .flatMap((u) => switchChannel(name + u, label(`IN${u}`), label(`OUT${u}`), label(`CTL${u}`), true, vdd, vss));
      }
      if (sw === 4053) {
        const vdd = label("VDD"), vss = label("VSS"), low = names.has("VEE") ? label("VEE") : vss, inh = label("INH");
        if (inh === vdd) return [];
        if (inh !== vss && inh !== low && inh !== "gnd") throw new Error(`${name}: INH is on ${inh}; tie it to VSS (to VDD, every switch is off)`);
        return [["X", "A"], ["Y", "B"], ["Z", "C"]].flatMap(([x, sel]) => [false, true].flatMap((high) =>
          switchChannel(`${name}${x}${high ? 1 : 0}`, label(x), label(`${x}${high ? 1 : 0}`), label(sel), high, vdd, low)));
      }
      if (names.has("GAIN1") && names.has("GAIN8") && names.has("VS")) {
        // The LM386: a ×20 stage (1 + 30k/1.5k) whose 1.35k a cap across GAIN1–GAIN8 shorts for ×200 (1 + 30k/150).
        // tscircuit drops a label's + and -: a drawn chip's inputs are its pins 3 and 2, as on the datasheet.
        const input = (sign: "+" | "-") => (names.has(`IN${sign}`) ? label(`IN${sign}`) : pin(sign === "+" ? "pin3" : "pin2"));
        const vs = label("VS"), inp = input("+"), inn = input("-"), g1 = label("GAIN1"), g8 = label("GAIN8"), o = `${name}~o`;
        const grounded = (n: string) => n === "gnd" || n.startsWith("open:");
        const plus = grounded(inp) ? "gnd" : inp, bottom = grounded(inn) ? "gnd" : `${name}~n`;
        powerAmps[name] = vs, powerAmps[`${name}V`] = vs;
        if (!grounded(inn)) powerAmps[`${name}N`] = vs;
        return [
          ...(plus === "gnd" ? [] : [{ name: `${name}RP`, kind: "R" as const, a: plus, b: "gnd", ohms: LM386.rin }]),
          ...(bottom === "gnd" ? [] : [{ name: `${name}RN`, kind: "R" as const, a: inn, b: "gnd", ohms: LM386.rin }, { name: `${name}N`, kind: "Opamp" as const, plus: inn, minus: bottom, out: bottom, chip: "LM386" as const }]),
          { name, kind: "Opamp", plus, minus: g1, out: o, chip: "LM386" },
          { name: `${name}RF`, kind: "R", a: o, b: g1, ohms: LM386.rf },
          { name: `${name}R18`, kind: "R", a: g1, b: g8, ohms: LM386.r18 },
          { name: `${name}R8`, kind: "R", a: g8, b: bottom, ohms: LM386.r8 },
          { name: `${name}V`, kind: "V", a: label("OUT"), b: o, volts: 0 },
        ];
      }
      if (units.length) {
        return units.map((u): BoardPart => names.has(`IABC${u}`)
          ? { name: name + u, kind: "OTA", plus: label(`INP${u}`), minus: label(`INN${u}`), out: label(`OUT${u}`), abc: label(`IABC${u}`) }
          : { name: name + u, kind: "Opamp", plus: label(`INP${u}`), minus: label(`INN${u}`), out: label(`OUT${u}`), ...chip });
      }
      const gates = GATES.filter((u) => names.has(`IN${u}`) && names.has(`OUT${u}`));
      if (gates.length && isCmosInverterChip(mpn)) {
        const { n, p } = CMOS_INVERTERS[mpn], vdd = label("VDD"), vss = label("VSS");
        return gates.filter((u) => !(label(`IN${u}`).startsWith("open:") && label(`OUT${u}`).startsWith("open:"))).flatMap((u): BoardPart[] => {
          const g = label(`IN${u}`), d = label(`OUT${u}`);
          return [{ name: `${name}${u}P`, kind: "MOSFET", d, g, s: vdd, p: true, ...p }, { name: `${name}${u}N`, kind: "MOSFET", d, g, s: vss, p: false, ...n }];
        });
      }
      if (gates.length && mpn && /^(CD)?40(49|69)/i.test(mpn)) throw new Error(`${name}: a buffered ${mpn} is logic (three stages, a gain in the thousands); only an unbuffered CD4049UB or CD4069UB plays as an amp`);
      if (names.has("OUT") && names.has("INP") && names.has("INN") && names.has("IABC")) return { name, kind: "OTA", plus: label("INP"), minus: label("INN"), out: label("OUT"), abc: label("IABC") };
      if (names.has("OUT") && names.has("INP") && names.has("INN")) return { name, kind: "Opamp", plus: label("INP"), minus: label("INN"), out: label("OUT"), ...chip };
      if (names.has("PLATE") && names.has("GRID") && names.has("CATHODE")) return { name, kind: "Triode", p: label("PLATE"), g: label("GRID"), k: label("CATHODE") };
      if (names.has("DRAIN") && names.has("GATE") && names.has("SOURCE")) return { name, kind: "JFET", d: label("DRAIN"), g: label("GATE"), s: label("SOURCE"), p: false };
      if (names.has("LEDA") && names.has("LEDK") && names.has("LDR1") && names.has("LDR2")) return { name, kind: "LDR", a: label("LDR1"), b: label("LDR2"), la: label("LEDA"), lk: label("LEDK") };
      // A bare photocell: its lamp is off the board, so `moved` must say what lights it (an empty control until then).
      if (names.size === 2 && names.has("LDR1") && names.has("LDR2")) return { name, kind: "VarR", a: label("LDR1"), b: label("LDR2"), ctl: "", hi: 1e6, lo: 1e3 };
      throw new Error(`${name}: a chip the simulator doesn't know (pins ${[...names].join(", ")}); label an op-amp OUT/INP/INN (+IABC for an OTA), a triode PLATE/GRID/CATHODE, a JFET DRAIN/GATE/SOURCE, a vactrol LEDA/LEDK/LDR1/LDR2 or a photocell LDR1/LDR2`);
    }
    throw new Error(`${name}: no model for ${c.ftype} yet`);
  });
  const echoes = Object.fromEntries(vcos.map(([name, vco]) => [name, echoPath(name, vco, parts)]));
  return { parts, nets: nets.map((n) => n.name), mm, node: (key) => netName.get(key) ?? key, switches, powerAmps, echoes };
}

/** The resistors and pots in series from a PT2399's VCO net to ground: one at each net, no branches. */
function echoPath(chip: string, vco: string, parts: BoardPart[]): EchoLeg[] {
  const path: EchoLeg[] = [], used = new Set<string>();
  let at = vco;
  while (at !== "gnd") {
    // From this net: a resistor to its other end, or a pot from either outer leg to the wiper (or the wiper to a).
    const next = parts.flatMap((p): [EchoLeg, string][] => {
      if (used.has(p.name)) return [];
      if (p.kind === "R") return p.a === at ? [[{ name: p.name }, p.b]] : p.b === at ? [[{ name: p.name }, p.a]] : [];
      if (p.kind !== "Pot") return [];
      if (p.a === at) return [[{ name: p.name, leg: "a" }, p.w]];
      if (p.w === at) return [[{ name: p.name, leg: "a" }, p.a]];
      return p.b === at ? [[{ name: p.name, leg: "b" }, p.w]] : [];
    });
    if (next.length !== 1) {
      throw new Error(`${chip}: its pin 6 (VCO) wants one resistor, or a pot and resistors in series, to ground (${next.length ? "a branch" : "nothing"} at ${at})`);
    }
    const [[leg, to]] = next;
    used.add(leg.name), path.push(leg), at = to;
  }
  return path;
}

/** A PT2399's pin-6 resistance, ohms, at the knobs' turns and the parts' `values`: what gear's `Pt2399.resistor` takes. */
export function echoOhms(board: Board, chip: string, o: BoardOptions = {}): number {
  const path = board.echoes[chip];
  if (!path) throw new Error(`no PT2399 ${chip} on this board`);
  return path.reduce((sum, { name, leg }) => {
    const p = board.parts.find((q) => q.name === name);
    if (p?.kind === "R") return sum + (o.values?.[name] ?? p.ohms);
    if (p?.kind !== "Pot") return sum;
    const turn = o.knobs?.[name], share = potShare({ ...p, ...(turn === undefined ? {} : { at: Math.min(1, Math.max(0, turn)) }) });
    return sum + (o.values?.[name] ?? p.ohms) * (leg === "b" ? 1 - share : share);
  }, 0);
}

/** The board's pots, in the order they were drawn. */
export const boardPots = (b: Board): BoardPot[] => b.parts.flatMap((p) => (p.kind === "Pot" ? [{ name: p.name, ohms: p.ohms }] : []));

/** The two ends of the resistance a control moves: a JFET's channel, an LDR, a resistor or a pot's ends. */
function channel(name: string, p: Part): { a: string; b: string } {
  if (p.kind === "JFET") return { a: p.d, b: p.s };
  if (p.kind === "LDR" || p.kind === "VarR" || p.kind === "R" || p.kind === "Pot") return { a: p.a, b: p.kind === "Pot" ? p.w : p.b };
  throw new Error(`${name}: a ${p.kind} has no channel a control can move; draw a JFET, an LDR or a pot`);
}

/** An analog switch's channel at the board's supply: a `VarR` switch, or, with its control tied to a rail, a resistor or nothing. */
function switchParts(name: string, p: Part & { kind: "VarR" }, sw: AnalogSwitch, supplies: Record<string, number> = {}): Part[] {
  const vdd = supplies[sw.vdd];
  if (vdd === undefined) throw new Error(`${name}: give its VDD net (${sw.vdd}) a \`supplies\` entry; its on resistance follows the supply`);
  const ron = switchRon(vdd - (supplies[sw.low] ?? 0));
  if (p.ctl === sw.vdd || p.ctl === sw.low || p.ctl === "gnd") return (p.ctl === sw.vdd) === sw.high ? [{ kind: "R", a: p.a, b: p.b, ohms: ron }] : [];
  return [{ ...p, ...(sw.high ? { hi: SWITCH_OFF, lo: ron } : { hi: ron, lo: SWITCH_OFF }) }];
}

/** A board's JSON as a netlist the solver runs. Throws, naming the part, on what it can't model. */
export const boardToNetlist = (json: unknown, o: BoardOptions = {}): Netlist => netlistOf(readBoard(json, o), o);

/** A board already read (`readBoard`) as a netlist: the bench turns its knobs without reading the JSON again. */
export function netlistOf(board: Board, o: BoardOptions = {}): Netlist {
  const named = new Set(board.parts.map((p) => p.name));
  const lists = [o.values, o.diodes, o.moved, o.bjt, o.tubes, o.chips].flatMap((r) => Object.keys(r ?? {}));
  for (const n of [...lists, ...(o.noisy ?? []), ...(o.linear ?? [])]) {
    if (!named.has(n)) throw new Error(`no part ${n} on this board (${[...named].join(", ")})`);
  }
  const parts: Part[] = [];
  for (const { name, ...p } of board.parts) {
    const value = o.values?.[name];
    if (value !== undefined && value <= 0) continue;
    const moved = o.moved?.[name], sw = board.switches[name];
    const amp = board.powerAmps[name];
    if (amp !== undefined) {
      const vs = o.supplies?.[amp];
      if (vs === undefined) throw new Error(`${name}: give its VS net (${amp}) a \`supplies\` entry; its output sits at VS/2`);
      if (p.kind === "V") { parts.push({ ...p, volts: vs / 2 }); continue; }
      if (p.kind === "Opamp") { parts.push({ ...p, rail: Math.max(0.6, vs / 2 - LM386.headroom) }); continue; }
    }
    if (!moved && sw && p.kind === "VarR") parts.push(...switchParts(name, p, sw, o.supplies));
    else if (moved) parts.push({ kind: "VarR", ...channel(name, p), ...moved });
    else if (p.kind === "VarR" && !p.ctl) throw new Error(`${name}: a photocell with nothing lighting it; name it in \`moved\``);
    else if (p.kind === "R") parts.push({ ...p, ohms: value ?? p.ohms, ...(o.noisy?.includes(name) ? { noisy: true } : {}) });
    else if (p.kind === "C") parts.push({ ...p, farads: value ?? p.farads });
    else if (p.kind === "L") parts.push({ ...p, henries: value ?? p.henries });
    else if (p.kind === "Pot") {
      const turn = o.knobs?.[name];
      parts.push({ ...p, ohms: value ?? p.ohms, ...(turn === undefined ? {} : { at: Math.min(1, Math.max(0, turn)) }) });
    } else if (p.kind === "D") {
      const j = o.diodes?.[name];
      if (j === null) continue;
      parts.push(j ? { kind: "D", a: p.a, k: p.k, ...j } : p);
    } else if (p.kind === "Opamp") {
      const chip = o.chips?.[name];
      parts.push({ ...p, rail: o.linear?.includes(name) ? 0 : o.rail, ...(chip ? { chip } : {}) });
    }
    else if (p.kind === "BJT") parts.push({ ...p, ge: o.germanium?.includes(name) ?? false, ...o.bjt?.[name] });
    else if (p.kind === "JFET") parts.push({ ...p, p: o.pChannel?.includes(name) ?? false });
    else if (p.kind === "Triode" && o.tubes?.[name]) parts.push({ ...p, tube: o.tubes[name] });
    else parts.push(p);
  }
  for (const [net, volts] of Object.entries(o.supplies ?? {})) parts.push({ kind: "V", a: net, b: "gnd", volts });
  const shorted = (p: Part) => (p.kind === "R" || p.kind === "C") && p.a === p.b;
  return { parts: parts.filter((p) => !shorted(p)), input: o.input ?? "IN", output: o.output ?? "OUT" };
}

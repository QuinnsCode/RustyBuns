// Pedals and tube-amp pieces, each a tscircuit board in `circuits/*.tsx` from a
// textbook topology. Values are starting points to tune by ear, not copies of any
// one product. The netlist comes from the board (tscircuit.ts); this file only
// says which part each knob turns, and which parts a player can swap.
// Pedals run on a split supply (op-amp rails ±4 V around ground) instead of a
// 9 V battery and a 4.5 V bias divider: the same circuit, minus the bias parts.
import type { EchoSpec, MachineCircuits, Netlist, OpampChip, StageSpec, ToneSpec } from "@rustybuns/gear/circuit";
import { DIODE_PARTS, boardToNetlist, echoOhms, readBoard, type BoardOptions, type Junction } from "./tscircuit.ts";
import dist from "../../circuits/dist.circuit.json";
import drive from "../../circuits/drive.circuit.json";
import fuzzBoard from "../../circuits/fuzz.circuit.json";
import triode from "../../circuits/triode.circuit.json";
import tone from "../../circuits/tone.circuit.json";
import phase from "../../circuits/phase.circuit.json";
import vibe from "../../circuits/vibe.circuit.json";
import trem from "../../circuits/trem.circuit.json";
import wah from "../../circuits/wah.circuit.json";
import autowah from "../../circuits/autowah.circuit.json";
import comp from "../../circuits/comp.circuit.json";
import octave from "../../circuits/octave.circuit.json";
import germ from "../../circuits/germ.circuit.json";
import spring from "../../circuits/spring.circuit.json";
import tape from "../../circuits/tape.circuit.json";
import boost from "../../circuits/boost.circuit.json";
import ring from "../../circuits/ring.circuit.json";
import sustain from "../../circuits/sustain.circuit.json";
import echo from "../../circuits/echo.circuit.json";
import gritBoard from "../../circuits/grit.circuit.json";

/** Each board's circuit JSON, read through `readBoard` before anything trusts it. */
export const BOARDS = { dist, drive, fuzz: fuzzBoard, triode, tone, phase, vibe, trem, wah, autowah, comp, octave, germ, spring, tape, boost, ring, sustain, echo, grit: gritBoard };
/** The effects' boards (effects.ts), named by their pedals' ids. */
export type EffectBoard = "phase" | "vibe" | "trem" | "wah" | "autowah" | "comp" | "octave" | "germ" | "ring";
export type BoardId = keyof typeof BOARDS;

// ---- part swaps ----

/** What can sit in a clipper socket: the part (a `DIODE_PARTS` number, '' for none) and its junction. */
const diode = (part: string): { part: string; junction: Junction } => {
  const junction = DIODE_PARTS[part];
  if (!junction) throw new Error(`no diode part ${part}`);
  return { part, junction };
};
export const CLIPPERS = {
  silicon: { label: "Silicon", note: "about 0.6 V, a sharp knee", ...diode("1N4148") },
  germanium: { label: "Germanium", note: "about 0.3 V, soft and early", ...diode("1N34A") },
  schottky: { label: "Schottky", note: "about 0.2 V, the lowest cut", ...diode("B5819W") },
  led: { label: "LED", note: "about 1.8 V, louder and more open", ...diode("LED-RED-3MM") },
  mosfet: { label: "MOSFET", note: "about 1.2 V, the softest knee", ...diode("BS170") },
  zener: { label: "Zener", note: "about 3.2 V, breakdown: a hard cut just under the op-amp's own", ...diode("BZB84-C2V7") },
  none: { label: "None", note: "an empty socket: the op-amp clips on its own", part: "", junction: null },
} satisfies Record<string, { label: string; note: string; part: string; junction: Junction | null }>;
export type Clipper = keyof typeof CLIPPERS;

/**
 * What can sit in an op-amp socket, by part number (gear's `OPAMPS` gives each its gain and bandwidth). `units` is the
 * package: 1 a single (TL071 pinout: INN 2, INP 3, OUT 6), 2 a dual (OUT 1, INN 2, INP 3, then unit B on 5 to 7).
 */
export const CHIPS = {
  TL071: { units: 1, note: "single JFET op-amp: quick and clean, the bright stock sound" },
  TL072: { units: 2, note: "the TL071 doubled: the same sound" },
  JRC4558: { units: 2, note: "slower, softer highs, a warm mid push" },
  LM308: { units: 1, note: "1 MHz with its 30 pF: high Drive goes dark and thick" },
  NE5532: { units: 2, note: "low noise and quick: open and hi-fi" },
  OPA2134: { units: 2, note: "very open and quiet: the most top end" },
} satisfies Partial<Record<OpampChip, { units: 1 | 2; note: string }>>;
export type Chip = keyof typeof CHIPS;
const isChip = (v: string | undefined): v is Chip => v !== undefined && Object.hasOwn(CHIPS, v);

/** A capacitor socket or a resistor takes the stock value times one of these, as the nearest part you can buy (`stepValue`). */
export const STEPS = ["0.22", "0.47", "1", "2.2", "4.7"] as const;

const E6 = [1, 1.5, 2.2, 3.3, 4.7, 6.8];
/** A stock value (farads or ohms) times `step`, snapped to the nearest E6 value (10n, 15n, 22n, 33n, 47n, 68n, 100n...). */
export function stepValue(stock: number, step: number): number {
  if (step === 1) return stock;
  const want = stock * step, decade = 10 ** Math.floor(Math.log10(want) + 1e-9);
  const off = (m: number) => Math.abs(Math.log((m * decade) / want));
  const best = [...E6, 10].reduce((x, m) => (off(m) < off(x) ? m : x));
  return Number((best * decade).toPrecision(3));
}

/** Farads as a part's printed value: 4.7µF, 22nF, 470pF. */
export function farads(f: number): string {
  const [unit, scale] = f >= 1e-6 ? ["µF", 1e6] : f >= 1e-9 ? ["nF", 1e9] : ["pF", 1e12];
  return `${Number((f * scale).toPrecision(3))}${unit}`;
}

/** Ohms as a part's printed value: 2.2k, 470, 1M (`bom.csv`'s way; the page adds Ω). */
export function ohms(r: number): string {
  const [unit, scale] = r >= 1e6 ? ["M", 1e-6] : r >= 1e3 ? ["k", 1e-3] : ["", 1];
  return `${Number((r * scale).toPrecision(3))}${unit}`;
}

/**
 * A place on a board a player can change: a clipper (the diodes sharing two nets) and a capacitor sit in sockets;
 * a fixed resistor (not a pot, whose knob sets it) is soldered, a value you pick for your own build.
 */
export type Socket =
  | { id: string; kind: "clipper"; parts: string[] }
  /** An op-amp in a DIP-8 socket: its stock chip, its package's `units`, and the op-amps the solver sees (U1, or U1A U1B). */
  | { id: string; kind: "opamp"; parts: [string]; chip: OpampChip; units: 1 | 2; amps: string[] }
  | { id: string; kind: "cap"; parts: [string]; farads: number }
  | { id: string; kind: "res"; parts: [string]; ohms: number };

/** A player's version of a board: socket id → a `Clipper`, a `Chip` or a `STEPS` entry. Anything else is stock. */
export type Swaps = Record<string, string>;

/** The swappable sockets on a board, in board order. */
export function sockets(board: BoardId): Socket[] {
  const out: Socket[] = [], pairs = new Map<string, string[]>(), chips = new Map<string, string[]>();
  const b = readBoard(BOARDS[board]);
  // A power-amp chip (an LM386) is soldered in, and the parts the reader makes inside it (its op-amps, network and lift) are no sockets.
  const inside = new Set(Object.keys(b.powerAmps).flatMap((u) => [u, `${u}RP`, `${u}RN`, `${u}RF`, `${u}R18`, `${u}R8`]));
  for (const p of b.parts) {
    if (inside.has(p.name)) continue;
    if (p.kind === "Opamp") {
      // A dual's units read as U1A and U1B; a single's as U1.
      const id = /^(.*\d)[A-D]$/.exec(p.name)?.[1] ?? p.name, amps = chips.get(id);
      if (amps) { amps.push(p.name); continue; }
      const mine = [p.name];
      chips.set(id, mine);
      const units = id === p.name ? 1 : 2;
      out.push({ id, kind: "opamp", parts: [id], chip: p.chip ?? (units === 1 ? "TL071" : "TL072"), units, amps: mine });
    }
    if (p.kind === "C") out.push({ id: p.name, kind: "cap", parts: [p.name], farads: p.farads });
    // A pot (RV) is a knob, and an output pad (RO, grit.tsx) is the box's Level knob on a real board: neither is a socket.
    else if (p.kind === "R" && !/^R[VO]/.test(p.name)) out.push({ id: p.name, kind: "res", parts: [p.name], ohms: p.ohms });
    else if (p.kind === "D") {
      const key = [p.a, p.k].sort().join("|");
      const group = pairs.get(key);
      if (group) group.push(p.name);
      else { const parts = [p.name]; pairs.set(key, parts); out.push({ id: p.name, kind: "clipper", parts }); }
    }
  }
  // The op-amp is a socket on a board with one chip (the drive pedals). The effects' several op-amps are one quad
  // TL074 in their kits, which has nothing to swap in.
  const chipped = out.filter((s) => s.kind === "opamp").length;
  return out.filter((s) => s.kind !== "opamp" || (chipped === 1 && s.amps.length <= 2));
}

/**
 * The chips an op-amp socket takes: its own package's, and when the board uses one unit, the other package's on an
 * adapter (a dual on a dual-to-single board, or a single on a single-to-dual one). A dual with both units used takes duals only.
 */
export function chipChoices(s: Extract<Socket, { kind: "opamp" }>): { chip: OpampChip; adapter: boolean; note: string }[] {
  const own = isChip(s.chip) ? [] : [{ chip: s.chip, adapter: false, note: "the board's own chip" }];
  return [...own, ...Object.entries(CHIPS).flatMap(([chip, c]) => {
    if (!isChip(chip)) return [];
    const adapter = c.units !== s.units;
    return adapter && s.amps.length > 1 ? [] : [{ chip, adapter, note: adapter ? `${c.note} (on a ${c.units === 2 ? "dual-to-single" : "single-to-dual"} adapter)` : c.note }];
  })];
}

/** The chip a player put in an op-amp socket, or null for the stock one (or one the socket doesn't take). */
export function chipPick(s: Extract<Socket, { kind: "opamp" }>, v: string | undefined): { chip: OpampChip; adapter: boolean } | null {
  if (v === undefined || v === s.chip) return null;
  return chipChoices(s).find((c) => c.chip === v) ?? null;
}

/** Whether `choice` is the chip an op-amp socket came with (picking it again puts the board back to stock). */
export const isStockChip = (board: BoardId | undefined, socket: string, choice: string): boolean =>
  !!board && sockets(board).some((s) => s.id === socket && s.kind === "opamp" && s.chip === choice);

/** A clipper choice by its id. */
export const isClipper = (v: string | undefined): v is Clipper => v !== undefined && Object.hasOwn(CLIPPERS, v);
const isStep = (v: string | undefined): v is (typeof STEPS)[number] => STEPS.some((s) => s === v);

/**
 * The board options a set of swaps comes to. Unknown sockets and choices are ignored, and so is a swapped part that
 * isn't on `json` (a changed circuit in Circuit Lab that took it off).
 */
export function swapOptions(board: BoardId, swaps: Swaps = {}, json?: unknown): Required<Pick<BoardOptions, "values" | "diodes" | "chips">> {
  const values: Record<string, number> = {}, diodes: Record<string, Junction | null> = {}, chips: Record<string, OpampChip> = {};
  for (const s of sockets(board)) {
    const v = swaps[s.id];
    if (s.kind === "clipper" && isClipper(v)) for (const d of s.parts) diodes[d] = CLIPPERS[v].junction;
    if (s.kind === "cap" && isStep(v)) values[s.id] = stepValue(s.farads, Number(v));
    if (s.kind === "res" && isStep(v)) values[s.id] = stepValue(s.ohms, Number(v));
    const pick = s.kind === "opamp" ? chipPick(s, v) : null;
    if (s.kind === "opamp" && pick) for (const a of s.amps) chips[a] = pick.chip;
  }
  if (json === undefined || json === BOARDS[board]) return { values, diodes, chips };
  const on = new Set(readBoard(json).parts.map((p) => p.name));
  const kept = <T>(r: Record<string, T>) => Object.fromEntries(Object.entries(r).filter(([k]) => on.has(k)));
  return { values: kept(values), diodes: kept(diodes), chips: kept(chips) };
}

/** `json` reads another copy of the board in place of `BOARDS[board]`: a remake of it (Circuit Lab's retest). */
const pedal = (board: BoardId, pot: number, swaps?: Swaps, o: BoardOptions = {}, json: unknown = BOARDS[board]): Netlist => {
  const s = swapOptions(board, swaps, json);
  return boardToNetlist(json, { ...o, diodes: s.diodes, chips: s.chips, values: { ...s.values, RV1: pot } });
};

// ---- the circuits ----

/**
 * Hard-clip distortion: an op-amp gain stage (up to ×101 above ~34 Hz), then
 * two silicon diodes to ground that flatten the tops, then a one-pole tone.
 * `gain` is the feedback resistor, RV1.
 */
export function hardClip(gain = 100_000, swaps?: Swaps, json?: unknown): Netlist {
  return pedal("dist", gain, swaps, {}, json);
}

/**
 * Mid-hump overdrive: the diodes sit in the op-amp's feedback, so they round
 * the wave off instead of cutting it, and the 4.7k/47nF leg only gives gain
 * above ~720 Hz, so the lows stay clean and the mids push. `drive` 0 to 1.
 */
export function overdrive(drive = 0.5, swaps?: Swaps, json?: unknown): Netlist {
  return pedal("drive", 51e3 + drive * 500e3, swaps, {}, json);
}

/**
 * Fuzz: an op-amp at up to ×2000, its feedback diodes rounding the wave off,
 * then two diodes to ground squaring what's left. Its 1M input resistor hisses,
 * and that hiss gets the same ×2000 and the same clipping as the guitar: the
 * fizz around the notes and the wash when you stop. `drive` 0 to 1.
 */
export function fuzz(drive = 0.7, swaps?: Swaps, json?: unknown): Netlist {
  return pedal("fuzz", 20e3 + drive ** 2 * 2e6, swaps, { noisy: ["R1"] }, json);
}

/**
 * Clean boost: an op-amp at ×2 to ×20, then a tilt that halves it when centred, so `gain` 0 to 1 is 0 to +20 dB
 * (2 dB a step of the knob) with nothing clipping until the hottest pickups at the top. `tilt` 0 (lows up, highs down)
 * to 1 (the other way), 0.5 flat: the Tilt pot, RV2.
 */
export function cleanBoost(gain = 0.5, swaps?: Swaps, json?: unknown, tilt = 0.5): Netlist {
  return pedal("boost", 10e3 * (2 * 10 ** gain - 1), swaps, { knobs: { RV2: tilt } }, json);
}

/**
 * Four-transistor sustainer: a lift, two clipping stages with diodes from collector to base, a passive tone from
 * mid-scoop to flat, and a recovery stage, on 9 V. `sustain` 0 to 1 is how much reaches the clippers (RV1, an
 * audio-taper turn), `tone` 0 (scooped) to 1 (flat) is RV2, and the Volume (RV3) sits where the output peaks near a
 * volt, a hot pickup's level, so it can go in front of an amp.
 */
export function sustainer(sustain = 0.6, swaps?: Swaps, json?: unknown, tone = 0.5): Netlist {
  const s = swapOptions("sustain", swaps, json);
  const share = Math.min(Math.max(sustain, 0.05), 1) ** 2;
  return boardToNetlist(json ?? BOARDS.sustain, {
    diodes: s.diodes, values: s.values, supplies: { V9: 9 }, knobs: { RV1: 1 - share, RV2: tone, RV3: SUSTAIN_VOLUME },
  });
}
/** The sustainer's Volume pot turn (travel from the top, so the share left is 1 minus this). */
const SUSTAIN_VOLUME = 0.6;

/**
 * A small power-amp chip as an overdrive: an LM386 at ×23 to ×200 on 9 V, its own soft clip, a tone and a divider down
 * to a pickup's level. `gain` 0 to 1 is the Gain knob, a reverse-log 10k rheostat across the chip's gain pins (10k
 * at 0, 50 Ω at 1), so each step of the knob is about as much more gain; `tone` 0 (dark) to 1 (open) is RV2.
 */
export function grit(gain = 0.5, swaps?: Swaps, json?: unknown, tone = 0.6): Netlist {
  const s = swapOptions("grit", swaps, json);
  return boardToNetlist(json ?? BOARDS.grit, {
    values: s.values, diodes: s.diodes, supplies: { V9: 9 }, knobs: { RV1: 1 - 0.005 ** Math.min(Math.max(gain, 0), 1), RV2: tone },
  });
}

/**
 * The echo pedal's circuit: the buffer, the mixer and the resistors round the PT2399, the dry path the solver plays.
 * The chip itself is `echoChip`, which the rig runs on this circuit's swing (`Link.echo`).
 */
export function echoBuffer(swaps?: Swaps, json?: unknown): Netlist {
  const s = swapOptions("echo", swaps, json);
  return boardToNetlist(json ?? BOARDS.echo, { values: s.values, diodes: s.diodes, chips: s.chips, knobs: { RV1: 0.5, RV2: 0.5, RV3: 0.5 } });
}

/** The PT2399 on the echo board, its part name. */
export const ECHO_CHIP = "U2";
/**
 * The chip at the echo's knobs, 0 to 1: `time` turns RV1, the Time pot on pin 6 (with R7, 1.5k to 51.5k: about 37 ms
 * to 0.62 s); `repeats` is how much comes round again, just past one at the top, where the repeats grow until the
 * chip's squash holds them; `mix` the echo's level against the dry, equal at 1. A swapped R7 moves the delay too.
 */
export function echoChip(time = 0.4, repeats = 0.4, mix = 0.6, swaps?: Swaps, json?: unknown): EchoSpec {
  const s = swapOptions("echo", swaps, json), clamp = (v: number) => Math.min(Math.max(v, 0), 1);
  const ohms = echoOhms(readBoard(json ?? BOARDS.echo), ECHO_CHIP, { values: s.values, knobs: { RV1: clamp(time) } });
  return { ohms, repeats: 1.1 * clamp(repeats), mix: clamp(mix) };
}

/** One 12AX7 gain stage, from the triode board (`StageSpec` and the heads are `@rustybuns/gear/circuit`'s). */
export function triodeStage(s: StageSpec): Netlist {
  return boardToNetlist(BOARDS.triode, {
    values: { C1: s.cc ?? 22e-9, RK: s.rk, CK: s.ck, RP: s.rp ?? 100e3 },
    supplies: { B_PLUS: s.bplus ?? 300 },
    noisy: s.noisy ? ["R2", "RP"] : [],
  });
}

// ---- the loop machines' circuits ----

const DRIVER = ["V1", "C1", "R1", "R2", "RK1", "CK1", "RP1"];
const RECOVERY = ["V2", "C2", "R3", "R4", "RK2", "CK2", "RP2"];

/**
 * The tubes and op-amp inside the effects loop's machines, read from their boards (`spring`, `tape`) and handed to
 * gear's machines (`RigSpec.machines`). The spring board holds both stages, so each is read with the other left out.
 */
export const MACHINES: MachineCircuits = {
  springDriver: boardToNetlist(BOARDS.spring, { leaveOut: RECOVERY, output: "DRIVE", supplies: { B_DRIVE: 250 }, tubes: { V1: "12AT7" } }),
  springRecovery: boardToNetlist(BOARDS.spring, { leaveOut: DRIVER, input: "TANK", supplies: { B_PLUS: 300 } }),
  recordAmp: boardToNetlist(BOARDS.tape),
};

/** The passive bass/mid/treble network most guitar amps share, from the tone board. Knobs 0 to 10. */
export function toneStack(t: ToneSpec): Netlist {
  const pot = (k: number) => Math.min(Math.max(k / 10, 0.001), 0.999);
  const tr = pot(t.treble), bass = pot(t.bass) ** 2, mid = pot(t.mid) ** 2; // bass and mid are log-taper pots
  const TREBLE = 220e3, BASS = 1e6, MID = 25e3;
  return boardToNetlist(BOARDS.tone, {
    values: {
      C1: t.cTreble ?? 470e-12, RT1: (1 - tr) * TREBLE, RT2: tr * TREBLE,
      R1: t.slope ?? 33e3, C2: t.cBass ?? 22e-9, C3: t.cMid ?? 22e-9, RB: bass * BASS, RM: mid * MID,
    },
  });
}

// QPedals' boards: which pedals there are, a board as the project keeps it (pedals where you put them, cables from jack
// to jack), and what the cables make of it. The project and the world read it, so it imports nothing from the circuits
// (test/qpedals.test.ts keeps the names and knobs here the same as theirs); src/amp/stack-rig.ts plays it.
// A pedal's input is on its right and its output on its left, as on a real one, so the sound runs right to left.
import { arr, bool, field, num, obj, oneOf, str, type Guard, type Of } from "@rustybuns/util/guard";
import type { LoopSpec } from "@rustybuns/gear/circuit";
import { PEDAL_IDS, type PedalId } from "./board-rig.ts";
import type { ChainSlot } from "./messages.ts";
import { Circuit, circuitNet, MAX_POTS } from "./own-circuit.ts";

/** The loop's machines and the studio's outboard, as pedals of their own. */
const MACHINE_BOXES = ["bbd", "tape", "spring", "exciter", "opto", "reel", "hall"] as const;
export const BOX_IDS = [...PEDAL_IDS, ...MACHINE_BOXES] as const;
export type BoxId = (typeof BOX_IDS)[number];

/** A pedal's knob: the first is the circuit's own (`drive`), the others go by `key` (src/circuit/amps.ts `Turns`). */
export interface BoxKnob { key: string; name: string; dflt: number }
export interface Box { name: string; color: string; /** What it does, in a few words. */ is: string; knobs: BoxKnob[] }
const k = (name: string, dflt = 5): BoxKnob => ({ key: name.toLowerCase(), name, dflt });
export const BOXES: Record<BoxId, Box> = {
  comp: { name: "Squeeze", color: "#6d8094", is: "Compressor: evens out your picking", knobs: [k("Sustain")] },
  wah: { name: "Wah", color: "#42474d", is: "Wah: sweeps one loud band", knobs: [k("Treadle")] },
  autowah: { name: "Envelope", color: "#c43f8a", is: "A wah your picking moves", knobs: [k("Sens")] },
  germ: { name: "Germ", color: "#a8432f", is: "Germanium fuzz", knobs: [k("Warm", 4)] },
  fuzz: { name: "Fuzz", color: "#7d42c4", is: "Fuzz: buzzy and thick", knobs: [k("Drive", 7)] },
  octave: { name: "Octave", color: "#8f7612", is: "Fuzz an octave up", knobs: [k("Fuzz")] },
  sustain: { name: "Sustain", color: "#676d75", is: "Fuzz that sings on", knobs: [k("Sustain"), k("Tone")] },
  boost: { name: "Boost", color: "#7f775c", is: "Louder, still clean", knobs: [k("Gain"), k("Tilt")] },
  drive: { name: "Drive", color: "#24804e", is: "Overdrive: soft clipping", knobs: [k("Drive", 3)] },
  dist: { name: "Dist", color: "#b55a1d", is: "Distortion: hard clipping", knobs: [k("Drive")] },
  grit: { name: "Grit", color: "#a04c26", is: "A tiny amp turned up too far", knobs: [k("Gain"), k("Tone", 6)] },
  phase: { name: "Phase", color: "#2672b6", is: "Phaser: a slow swirl", knobs: [k("Rate")] },
  vibe: { name: "Vibe", color: "#8a6819", is: "A throbbing swirl", knobs: [k("Speed")] },
  ring: { name: "Ring", color: "#4957bd", is: "Bells and robots", knobs: [k("Rate"), k("Mix", 9.5)] },
  trem: { name: "Trem", color: "#27827a", is: "Tremolo: the volume pulses", knobs: [k("Rate")] },
  echo: { name: "Echo", color: "#2b7f79", is: "Digital echo", knobs: [k("Time"), k("Repeats", 4), k("Mix", 6)] },
  bbd: { name: "Chorus", color: "#2f7594", is: "Chorus: two of you, nearly in tune", knobs: [k("Rate", 3), k("Depth")] },
  tape: { name: "Tape", color: "#846740", is: "Tape echo", knobs: [k("Time", 4), k("Repeats", 4), k("Mix", 4)] },
  spring: { name: "Spring", color: "#5d6774", is: "Spring reverb", knobs: [k("Dwell"), k("Mix", 4)] },
  exciter: { name: "Exciter", color: "#a8791a", is: "Adds new sparkle above Tune", knobs: [k("Tune"), k("Drive"), k("Mix")] },
  reel: { name: "Reel Echo", color: "#8c5a34", is: "Studio tape echo: repeats cross from side to side, each one softer and darker", knobs: [k("Time", 4), k("Repeats", 4), k("Age", 4), k("Mix", 4)] },
  hall: { name: "Hall", color: "#3f6f8f", is: "Digital reverb: from a small room to a huge hall", knobs: [k("Decay"), k("Pre", 2), k("Tone", 6), k("Mix", 3)] },
  opto: { name: "Leveler", color: "#6b5b8c", is: "Studio compressor: smooths a voice, a bass or a whole take", knobs: [k("Squeeze"), k("Level")] },
};

/** No limit on pedals or cables: a heavy board is the machine's problem, shown on its meter. */
const ANY = Number.MAX_SAFE_INTEGER;
const ID = str(40, { min: 1 });
/** One pedal on a board. `x`, `y`: its top left corner (`BOARD_W` across); `knobs`: 0 to 10, in `BOXES`' order. A place or a knob out of range is clamped: it never costs the pedal. */
const Placed = obj({ id: ID, box: oneOf([...BOX_IDS, "own"]), x: num(0, 100_000, 0), y: num(0, 100_000, 0), on: bool(true), knobs: arr(num(0, 10, 5), MAX_POTS) });
/** What a pedal is: one of ours, or a circuit of your own (src/amp/own-circuit.ts), which it carries with it. */
type What = { box: BoxId } | { box: "own"; circuit: Circuit };
export type Pedal = Omit<Of<typeof Placed>, "box"> & What;
const Pedal: Guard<Pedal> = (v) => {
  const { box, ...p } = Placed(v);
  return box === "own" ? { ...p, box, circuit: Circuit(field(v, "circuit")) } : { ...p, box };
};
/** What a circuit of your own is painted. */
export const OWN_COLOR = "#3f6b4a";
/** A pedal's name, colour and knobs. */
export const boxOf = (p: What): Box => (p.box === "own"
  ? { name: p.circuit.name, color: OWN_COLOR, is: "A circuit of your own", knobs: p.circuit.pots.map((name, i) => ({ key: `pot${i}`, name, dflt: 5 })) }
  : BOXES[p.box]);
/** The board's own jacks. */
export const IN = "in", OUT = "out";
/** From an output (a pedal's, or the board's In) to an input (a pedal's, or the board's Out). */
const Cable = obj({ from: ID, to: ID });
export type Cable = Of<typeof Cable>;
const RawBoard = obj({ name: str(40, { dflt: "Pedalboard" }), pedals: arr(Pedal, ANY, { drop: true }), cables: arr(Cable, ANY, { drop: true }) });
export type Board = Of<typeof RawBoard>;
/** A board from outside: each pedal once, and one cable in each jack, both ends on something that's there. */
export const Board: Guard<Board> = (v) => {
  const b = RawBoard(v), ids = new Set<string>([IN, OUT]);
  const pedals = b.pedals.filter((p) => !ids.has(p.id) && ids.add(p.id));
  const froms = new Set<string>(), tos = new Set<string>();
  const cables = b.cables.filter((c) => {
    if (!ids.has(c.from) || !ids.has(c.to) || c.from === OUT || c.to === IN || c.from === c.to || froms.has(c.from) || tos.has(c.to)) return false;
    froms.add(c.from); tos.add(c.to);
    return true;
  });
  return { ...b, pedals, cables };
};

/** The board's drawing: how wide it is, a pedal's size, and where new ones go (rows of five, from the In side). */
export const BOARD_W = 1200, PEDAL_W = 132, PEDAL_H = 176;
const COLS = [900, 710, 520, 330, 140], ROW_H = 215, TOP = 60;
const placeAt = (i: number) => ({ x: COLS[i % COLS.length] ?? 0, y: TOP + Math.floor(i / COLS.length) * ROW_H });
/** How tall the drawing has to be for its pedals. */
export const boardH = (b: Board): number => b.pedals.reduce((h, p) => Math.max(h, p.y + PEDAL_H + 40), 300);
/** A pedal kept on the board. */
export const inside = (x: number, y: number) => ({ x: Math.max(120, Math.min(BOARD_W - PEDAL_W - 128, Math.round(x))), y: Math.max(40, Math.round(y)) });

/** The pedals the cables run through, In to Out, and whether they get there. */
export function route(b: Board): { ids: string[]; through: boolean } {
  const next = new Map(b.cables.map((c) => [c.from, c.to])), ids: string[] = [];
  for (let at = next.get(IN); at !== undefined; at = next.get(at)) {
    if (at === OUT) return { ids, through: true };
    if (ids.includes(at)) break;
    ids.push(at);
  }
  return { ids, through: false };
}

const cabled = (ids: readonly string[]): Cable[] => [IN, ...ids].map((from, i) => ({ from, to: ids[i] ?? OUT }));
const newPedal = (id: string, what: What, at: { x: number; y: number }): Pedal => ({ id, ...(what.box === "own" ? { box: what.box, circuit: what.circuit } : { box: what.box }), ...at, on: true, knobs: boxOf(what).knobs.map((q) => q.dflt) });
/** A board with these pedals in a row, cabled In to Out. */
export function newBoard(name: string, boxes: readonly BoxId[], id: () => string): Board {
  const pedals = boxes.map((box, i) => newPedal(id(), { box }, placeAt(i)));
  return { name, pedals, cables: cabled(pedals.map((p) => p.id)) };
}

/** `b` with a new pedal in the first free place, cabled in after pedal `after`, or last before Out. */
export function addPedal(b: Board, id: string, what: What, after?: string, knobs?: readonly number[]): Board {
  let i = 0;
  while (b.pedals.some((p) => Math.abs(p.x - placeAt(i).x) < PEDAL_W && Math.abs(p.y - placeAt(i).y) < PEDAL_H)) i++;
  const p = newPedal(id, what, placeAt(i)), from = after ?? route(b).ids.at(-1) ?? IN;
  const to = b.cables.find((c) => c.from === from)?.to ?? (b.cables.some((c) => c.to === OUT) ? undefined : OUT);
  return {
    ...b, pedals: [...b.pedals, { ...p, knobs: knobs ? [...knobs] : p.knobs }],
    cables: [...b.cables.filter((c) => c.from !== from), { from, to: id }, ...(to ? [{ from: id, to }] : [])],
  };
}

/** `b` without a pedal: the cables either side of it join up. */
export function takePedal(b: Board, id: string): Board {
  const from = b.cables.find((c) => c.to === id)?.from, to = b.cables.find((c) => c.from === id)?.to;
  const cables = b.cables.filter((c) => c.from !== id && c.to !== id);
  return { ...b, pedals: b.pedals.filter((p) => p.id !== id), cables: from && to && from !== to ? [...cables, { from, to }] : cables };
}

/** A cable from `from`'s output to `to`'s input; whatever was in either jack comes out. A string says why it can't go there. */
export function plugIn(b: Board, from: string, to: string): Board | string {
  if (from === to) return "A pedal can't feed itself.";
  const next = new Map(b.cables.map((c) => [c.from, c.to])), seen = new Set<string>();
  for (let at: string | undefined = to; at !== undefined && !seen.has(at); at = next.get(at)) {
    if (at === from) return "That cable would send the sound round in a circle.";
    seen.add(at);
  }
  return { ...b, cables: [...b.cables.filter((c) => c.from !== from && c.to !== to), { from, to }] };
}

/** `b` with a pedal one place earlier (-1) or later (1) in the sound's order; the pedals stay where they sit, the cables move. */
export function shift(b: Board, id: string, by: -1 | 1): Board {
  const { ids, through } = route(b), i = ids.indexOf(id), j = i + by, other = ids[j];
  if (i < 0 || other === undefined) return b;
  const order = [...ids];
  order[i] = other; order[j] = id;
  const on = new Set([IN, ...ids]), row = cabled(order);
  return { ...b, cables: [...b.cables.filter((c) => !on.has(c.from)), ...(through ? row : row.slice(0, -1))] };
}

function machineOf(box: BoxId, [a = 5, b = 5, c = 5, d = 5]: readonly number[], wide: boolean): LoopSpec | null {
  switch (box) {
    case "bbd": return { kind: "bbd", mode: "chorus", rate: a, depth: b };
    case "tape": return { kind: "tape", time: a, repeats: b, mix: c, heads: [1, 3] };
    case "spring": return { kind: "spring", dwell: a, mix: b };
    case "exciter": return { kind: "exciter", tune: a, drive: b, mix: c };
    case "opto": return { kind: "opto", squeeze: a, level: b };
    case "reel": return { kind: "tape", time: a, repeats: b, mix: d, heads: [2], age: c, wide };
    case "hall": return { kind: "hall", decay: a, pre: b, tone: c, mix: d };
    default: return null;
  }
}
const isPedal = (box: BoxId): box is PedalId => (PEDAL_IDS as readonly string[]).includes(box);

/** The pedals that make two sides out of one sound. */
const WIDE: readonly BoxId[] = ["reel", "hall"];
/** What the board plays, in order: the pedals that are on and cabled. None when no cable path runs from In to Out. `wide`: there is no amp beside it, which would hear only one side. */
export function boardSlots(b: Board, wide = false): ChainSlot[] {
  const { ids, through } = route(b), by = new Map(b.pedals.map((p) => [p.id, p]));
  if (!through) return [];
  return ids.flatMap((id): ChainSlot[] => {
    const p = by.get(id);
    if (!p?.on) return [];
    const knobs = boxOf(p).knobs.map((q, i) => p.knobs[i] ?? q.dflt);
    if (p.box === "own") return [{ pedal: "bench", drive: 0, bench: circuitNet(p.circuit, knobs) }];
    const two = wide && WIDE.includes(p.box), machine = machineOf(p.box, knobs, two);
    if (machine) return [{ machine, ...(two ? { stereo: true } : {}) }];
    if (!isPedal(p.box)) return [];
    const [drive = 5, ...more] = knobs;
    return [{ pedal: p.box, drive, ...(more.length ? { turns: Object.fromEntries(BOXES[p.box].knobs.slice(1).map((q, i) => [q.key, more[i] ?? q.dflt])) } : {}) }];
  });
}

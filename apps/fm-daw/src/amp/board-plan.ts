// The pedalboard as a real board: how big it is, what powers it, how many patch leads come with it, and how much
// cable the guitar drives before a buffer. Each limit says, in one line, why when it is hit. Auto route lays the
// pedals on the board out in a sensible order and says why for each. Plain TS, no DOM: Q Amp's Board panel and the
// tests read the same answers. The sizes and draws are our own pedals' (a 9 V op-amp pedal is about 8 mA).
import { GEAR, seriesCables, type Cable } from "../circuit/patch.ts";
import { num, obj, oneOf } from "@rustybuns/util/guard";
import { pickupCorner } from "./pickup.ts";

/** What a pedal is for, which sets where Auto route puts it. */
type Role = "dynamics" | "filter" | "fuzz" | "gain" | "modulation" | "machine-mod" | "echo" | "reverb";
export interface PedalSpec {
  /** Width on the board, cm. */
  width: number;
  /** Current it draws, mA. */
  mA: number;
  volts: 9 | 12 | 18;
  /** A buffer in it, on or off: it drives the cable after it, so the guitar doesn't have to. */
  buffered: boolean;
  role: Role;
  /** Auto route's order within the board, and the one line it says for this pedal. */
  rank: number;
  why: string;
}

export const SPECS: Record<string, PedalSpec> = {
  comp: { width: 7, mA: 15, volts: 9, buffered: true, role: "dynamics", rank: 10, why: "first: a compressor evens out the pick before anything adds gain, and its buffer drives the cable" },
  wah: { width: 10, mA: 5, volts: 9, buffered: false, role: "filter", rank: 20, why: "early: a wah sweeps the plain guitar, so the drives after it clip the sweep" },
  autowah: { width: 7, mA: 20, volts: 9, buffered: false, role: "filter", rank: 21, why: "early: it follows how hard you pick, which only reads true before any gain" },
  germ: { width: 7, mA: 1, volts: 9, buffered: false, role: "fuzz", rank: 25, why: "near the guitar: a germanium fuzz wants the pickup straight in, or it turns thin and fizzy" },
  fuzz: { width: 7, mA: 2, volts: 9, buffered: false, role: "fuzz", rank: 30, why: "before the drives: a fuzz cleans up with the guitar's volume only when it sees the pickup" },
  octave: { width: 7, mA: 4, volts: 9, buffered: false, role: "fuzz", rank: 31, why: "with the fuzzes: it folds the wave, and that tracks best on a clean note" },
  sustain: { width: 9, mA: 3, volts: 9, buffered: false, role: "fuzz", rank: 32, why: "with the fuzzes: its four stages want the pickup's own level, and the drives after it only add mush" },
  grit: { width: 7, mA: 5, volts: 9, buffered: false, role: "gain", rank: 42, why: "with the drives, after the overdrive: a little power-amp chip clips loosest when the pedal before it is tidier" },
  boost: { width: 6, mA: 4, volts: 9, buffered: true, role: "gain", rank: 39, why: "ahead of the drives: a clean boost pushes them into more grit without changing their voice" },
  drive: { width: 7, mA: 8, volts: 9, buffered: true, role: "gain", rank: 40, why: "in the middle: an overdrive pushes the amp, after the filters and before the modulation" },
  dist: { width: 7, mA: 6, volts: 9, buffered: false, role: "gain", rank: 41, why: "after the overdrive: stacked, the lower gain pedal feeds the higher one" },
  bench: { width: 7, mA: 20, volts: 9, buffered: false, role: "gain", rank: 45, why: "with the drives: a board you drew is played as a gain pedal until you move it" },
  phase: { width: 7, mA: 15, volts: 9, buffered: false, role: "modulation", rank: 50, why: "after the drives: they clip a steady signal, and the sweep stays clear on top" },
  vibe: { width: 12, mA: 150, volts: 18, buffered: true, role: "modulation", rank: 51, why: "after the drives: the lamp's throb stays smooth when nothing clips it afterwards" },
  ring: { width: 7, mA: 12, volts: 9, buffered: false, role: "modulation", rank: 52, why: "after the drives: clipped, a ring modulator's bells turn to noise; after them they ring clear" },
  trem: { width: 7, mA: 25, volts: 9, buffered: false, role: "modulation", rank: 55, why: "last in front of the amp: a tremolo after the drives keeps every dip the same depth" },
  bbd: { width: 12, mA: 60, volts: 9, buffered: true, role: "machine-mod", rank: 60, why: "in the amp's effects loop: chorus after the preamp's grit stays shimmery, not mushy" },
  echo: { width: 7, mA: 20, volts: 9, buffered: true, role: "echo", rank: 65, why: "in the effects loop, ahead of the tape: an echo after the preamp repeats the finished tone, and its buffer drives what follows" },
  tape: { width: 14, mA: 250, volts: 12, buffered: true, role: "echo", rank: 70, why: "in the effects loop, after the chorus: each echo repeats the finished tone, not a dry one" },
  spring: { width: 14, mA: 300, volts: 12, buffered: true, role: "reverb", rank: 80, why: "last in the loop: reverb is the room the rest plays in, so it goes at the end" },
};

export interface BoardSize { id: string; name: string; rows: number; width: number; leads: number }
/** Board sizes: rows of usable width (cm), and the patch leads in the kit. */
export const BOARDS: BoardSize[] = [
  { id: "mini", name: "Mini", rows: 1, width: 45, leads: 4 },
  { id: "medium", name: "Medium", rows: 2, width: 60, leads: 8 },
  { id: "large", name: "Large", rows: 2, width: 80, leads: 14 },
];
/** Space between pedals, cm: room for the jacks and a patch lead's plug. */
const GAP = 2;

export interface Outlet { volts: (9 | 12 | 18)[]; mA: number }
export interface Supply { id: string; name: string; isolated: boolean; outlets: Outlet[] }
const nine = (n: number): Outlet[] => Array.from({ length: n }, () => ({ volts: [9], mA: 100 }));
const high = (n: number): Outlet[] => Array.from({ length: n }, () => ({ volts: [9, 12, 18], mA: 500 }));
export const SUPPLIES: Supply[] = [
  { id: "brick", name: "9 V brick, 5 outs", isolated: false, outlets: nine(5) },
  { id: "iso8", name: "Isolated, 8 outs", isolated: true, outlets: [...nine(6), ...high(2)] },
  { id: "iso12", name: "Isolated, 12 outs", isolated: true, outlets: [...nine(8), ...high(4)] },
];

/** The board kept with the page: its size and supply. */
export const BoardKit = obj({ size: oneOf(BOARDS.map((b) => b.id), "medium"), supply: oneOf(SUPPLIES.map((s) => s.id), "iso8"), feedback: num(0, 10, 3) });
export type Kit = ReturnType<typeof BoardKit>;
export const freshKit = (): Kit => ({ size: "medium", supply: "iso8", feedback: 3 });

const nameOf = (id: string) => GEAR[id]?.name ?? id;
const sizeOf = (kit: Kit) => BOARDS.find((b) => b.id === kit.size) ?? BOARDS[1];
const supplyOf = (kit: Kit) => SUPPLIES.find((s) => s.id === kit.supply) ?? SUPPLIES[1];
const specOf = (id: string): PedalSpec | undefined => SPECS[id];

/** Pedals packed into the board's rows, widest first; what doesn't fit is left over. */
function pack(size: BoardSize, ids: readonly string[]): { used: number; left: string[] } {
  const rows = Array.from({ length: size.rows }, () => 0), left: string[] = [];
  let used = 0;
  for (const id of [...ids].sort((a, b) => (specOf(b)?.width ?? 0) - (specOf(a)?.width ?? 0))) {
    const w = (specOf(id)?.width ?? 7) + GAP, r = rows.findIndex((x) => x + w <= size.width);
    if (r < 0) { left.push(id); continue; }
    rows[r] += w;
    used += w;
  }
  return { used, left };
}

/** Why pedal `id` won't go on a board holding `on`, or null when it fits. */
export function wontFit(kit: Kit, on: readonly string[], id: string): string | null {
  const size = sizeOf(kit);
  if (!pack(size, [...on, id]).left.length) return null;
  return `${nameOf(id)} won't fit: the ${size.name} board is ${size.rows > 1 ? `${size.rows} rows of ` : ""}${size.width} cm and it is full. Take a pedal off, or pick a bigger board`;
}

/** The pedals' outlets: each pedal on its own, the big or odd-voltage ones on the high-current outlets. */
function power(kit: Kit, on: readonly string[]): { used: number; total: number; why: string[] } {
  const supply = supplyOf(kit), free = supply.outlets.map((o) => ({ ...o })), why: string[] = [];
  const total = supply.outlets.reduce((a, o) => a + o.mA, 0);
  let used = 0;
  const hungry = (id: string) => { const s = specOf(id); return s ? s.volts !== 9 || s.mA > 100 : false; };
  for (const id of [...on].sort((a, b) => Number(hungry(b)) - Number(hungry(a)))) {
    const s = specOf(id) ?? { mA: 20, volts: 9 as const };
    used += s.mA;
    const at = free.findIndex((o) => o.volts.includes(s.volts) && o.mA >= s.mA);
    if (at >= 0) { free.splice(at, 1); continue; }
    if (!supply.outlets.some((o) => o.volts.includes(s.volts))) why.push(`${nameOf(id)} needs ${s.volts} V and this supply only gives 9 V`);
    else if (!supply.outlets.some((o) => o.mA >= s.mA)) why.push(`${nameOf(id)} draws ${s.mA} mA, more than any outlet here gives (${Math.max(...supply.outlets.map((o) => o.mA))} mA)`);
    else if (!free.length) why.push(`No outlet left for ${nameOf(id)}: ${on.length} pedals, ${supply.outlets.length} outlets. Chaining them off one outlet hums`);
    else why.push(`No ${s.volts} V outlet with ${s.mA} mA left for ${nameOf(id)}: the high-current ones are taken`);
  }
  // A germanium fuzz is positive ground: on a shared, non-isolated supply it shorts the others' ground.
  if (!supply.isolated && on.includes("germ") && on.length > 1) why.push("Q Germ is positive ground: on a shared 9 V brick it shorts the other pedals. It needs an isolated supply");
  return { used, total, why };
}

/**
 * Patch leads: the short cables between two things `on` the board (not the guitar's, not the long runs to the amp,
 * and not the default patch still cabling pedals left in the case).
 */
export const leadsUsed = (cables: readonly Cable[], on: readonly string[]): number =>
  cables.filter((c) => (c.kind ?? "instrument") === "instrument" && [c.from[0], c.to[0]].every((id) => on.includes(id))).length;

/** A pickup (about 2.5 H) and cable (100 pF a metre, the pickup and jack another 150 pF) peak and roll off here (pickup.ts). */
export { pickupCorner };
/** Highs below this, and the long cable is heard: the Tone limit is hit and the page rolls the input off there. */
export const TONE_FLOOR = 3500;
const GUITAR_CABLE = 3, AMP_CABLE = 3, PER_PEDAL = 0.3;

/**
 * The cable the guitar drives before the first buffer, along `chain` (item ids from the guitar on): its own cable,
 * 30 cm through each bypassed true-bypass pedal and box, and the run to the amp if nothing buffers it. A pedal
 * switched on drives what comes after it, and so does one with a buffer in it.
 */
export function toneLoss(chain: readonly string[], lit: (id: string) => boolean): { metres: number; hz: number } {
  let metres = GUITAR_CABLE, board = false;
  for (const id of chain) {
    if (id === "guitar") continue;
    if (id === "head") { if (board) metres += AMP_CABLE; break; }
    const s = specOf(id);
    if (s && (lit(id) || s.buffered)) { board = false; break; }
    board = true;
    metres += PER_PEDAL;
  }
  return { metres: Math.round(metres * 10) / 10, hz: Math.round(pickupCorner(metres)) };
}

export type LimitKind = "space" | "power" | "leads" | "tone";
export interface Limit { kind: LimitKind; label: string; reading: string; ok: boolean; why: string[] }

/** The board's four limits as they stand: pedals `on` it, the cables, and the audible chain from the guitar. */
export function limits(kit: Kit, on: readonly string[], cables: readonly Cable[], chain: readonly string[], lit: (id: string) => boolean): Limit[] {
  const size = sizeOf(kit), room = size.rows * size.width, packed = pack(size, on);
  const p = power(kit, on), leads = leadsUsed(cables, on), tone = toneLoss(chain, lit);
  return [
    { kind: "space", label: "Space", reading: `${packed.used} of ${room} cm`, ok: !packed.left.length, why: packed.left.map((id) => `${nameOf(id)} doesn't fit on the ${size.name} board`) },
    {
      kind: "power", label: "Power", reading: `${p.used} of ${p.total} mA`, ok: !p.why.length && p.used <= p.total,
      why: [...p.why, ...(p.used > p.total ? [`The pedals draw ${p.used} mA and the supply gives ${p.total} mA: it would shut down`] : [])],
    },
    { kind: "leads", label: "Leads", reading: `${leads} of ${size.leads}`, ok: leads <= size.leads, why: leads > size.leads ? [`The patch takes ${leads} patch leads and the ${size.name} kit has ${size.leads}: fewer hops, or a bigger kit`] : [] },
    {
      kind: "tone", label: "Tone", reading: `${tone.metres} m, highs to ${(tone.hz / 1000).toFixed(1)} kHz`, ok: tone.hz >= TONE_FLOOR,
      why: tone.hz >= TONE_FLOOR ? [] : [`${tone.metres} m of cable before a buffer: the highs fall away above ${(tone.hz / 1000).toFixed(1)} kHz. Put a buffered pedal (Q Squeeze, Q Drive) first`],
    },
  ];
}

/**
 * The board's pedals in a sensible order: dynamics and filters, fuzzes, drives, then modulation in front of the
 * amp; the machines (chorus, echo, reverb) in its effects loop. The cables to lay that out, and one line each on why.
 */
export function autoRoute(on: readonly string[], cables: readonly Cable[]): { front: string[]; loop: string[]; cables: Cable[]; why: string[] } {
  const known = on.filter((id) => specOf(id)).sort((a, b) => (specOf(a)?.rank ?? 0) - (specOf(b)?.rank ?? 0));
  const inLoop = (id: string) => ["machine-mod", "echo", "reverb"].includes(specOf(id)?.role ?? "");
  const front = known.filter((id) => !inLoop(id)), loop = known.filter(inLoop);
  // Everything the board ran through is cabled again; the speaker cable stays as it was.
  const kept = cables.filter((c) => [c.from, c.to].every(([item, jack]) => item === "cab" || (item === "head" && jack === "speaker")));
  const laid = seriesCables(front, loop).filter((c) => c.from[1] !== "speaker");
  const speaker = kept.length ? kept : seriesCables([], []).filter((c) => c.from[1] === "speaker");
  const why = known.map((id) => `${nameOf(id)} ${specOf(id)?.why ?? ""}`);
  if (!known.length) why.push("Nothing on the board yet: the guitar goes straight into the amp");
  return { front, loop, cables: [...laid, ...speaker], why };
}

// Op-amps sound like their part numbers: a board that names an LM308 gets its narrower bandwidth, so a ×1000 gain
// stage loses its top end where a TL072's still has it.
import { expect, test } from "bun:test";
import { Circuit, type Netlist, type OpampChip } from "@rustybuns/gear/circuit";
import { boardToNetlist } from "../src/circuit/tscircuit.ts";
import qOctave from "../circuits/q-octave.circuit.json";

const SR = 192000;

/** A non-inverting stage, ×1001 (1M over 1k), on `chip`. */
const gainStage = (chip?: OpampChip): Netlist => ({ input: "in", output: "out", parts: [
  { kind: "Opamp", plus: "in", minus: "fb", out: "out", ...(chip ? { chip } : {}) },
  { kind: "R", a: "out", b: "fb", ohms: 1e6 }, { kind: "R", a: "fb", b: "gnd", ohms: 1e3 },
] });

/** The stage's gain in dB at `hz`, on a 1 mV sine well under the rails. */
function gainDb(net: Netlist, hz: number): number {
  const c = new Circuit(net, SR), n = SR / 20;
  c.settle(0);
  let peak = 0;
  for (let i = 0; i < n; i++) {
    const out = c.step(1e-3 * Math.sin((2 * Math.PI * hz * i) / SR));
    if (i > n / 2) peak = Math.max(peak, Math.abs(out));
  }
  return 20 * Math.log10(peak / 1e-3);
}

test("an LM308 rolls a ×1000 stage off at 3 kHz where a TL072 (and a chip-less op-amp) barely dips", () => {
  const at = (chip?: OpampChip) => Math.round(gainDb(gainStage(chip), 3000) * 10) / 10;
  // 60 dB flat; a 3 MHz chip is 3 dB down at 3 kHz, a 1 MHz one about 10 dB.
  expect([at(), at("TL072"), at("LM308")].map((db) => (db > 56 && db < 58 ? "TL072" : db > 49 && db < 52 ? "LM308" : db)))
    .toEqual(["TL072", "TL072", "LM308"]);
});

test("a board's op-amp part number picks its model; one the solver doesn't know stays a TL072", () => {
  const relabel = (mpn: string): unknown[] => qOctave.map((e) =>
    e.type === "source_component" && e.name === "U1" ? { ...e, manufacturer_part_number: mpn } : e);
  const chips = (json: unknown) => boardToNetlist(json, { leaveOut: ["J1", "J2", "J3", "J4", "LED1"] }).parts.flatMap((p) => (p.kind === "Opamp" ? [p.chip] : []));
  expect(chips(qOctave)).toEqual(["TL072", "TL072"]);
  expect(chips(relabel("LM308"))).toEqual(["LM308", "LM308"]);
  expect(chips(relabel("XYZ123"))).toEqual([undefined, undefined]);
});

/** A 10 kHz, 8 V sine through a follower on `chip` (±9 V rails): the input and output's last 5 cycles, sample by sample. */
function follow(chip: OpampChip): { ins: number[]; outs: number[] } {
  const c = new Circuit({ input: "in", output: "out", parts: [
    { kind: "Opamp", plus: "in", minus: "out", out: "out", rail: 9, chip },
    { kind: "R", a: "out", b: "gnd", ohms: 10e3 },
  ] }, SR);
  c.settle(0);
  const ins: number[] = [], outs: number[] = [], n = SR / 100;
  for (let i = 0; i < n; i++) {
    const vin = 8 * Math.sin((2 * Math.PI * 10e3 * i) / SR), out = c.step(vin);
    if (i >= n / 2) { ins.push(vin); outs.push(out); }
  }
  return { ins, outs };
}

test("a loud 10 kHz sine comes out of an LM308 as a triangle at its 0.3 V/µs, and out of a TL072 still a sine", () => {
  // The sine wants 0.5 V/µs at its steepest; the LM308 gives 0.3 and spends most of each cycle ramping at it.
  const lm = follow("LM308").outs, slopes = lm.slice(1).map((v, i) => Math.abs(v - lm[i]) * SR / 1e6);
  const steepest = Math.max(...slopes);
  expect(steepest).toBeGreaterThan(0.27);
  expect(steepest).toBeLessThan(0.33);
  expect(slopes.filter((s) => s > 0.9 * steepest).length / slopes.length).toBeGreaterThan(0.7);
  // The TL072 (13 V/µs) follows within 1%.
  const tl = follow("TL072");
  expect(Math.max(...tl.outs.map((v, i) => Math.abs(v - tl.ins[i])))).toBeLessThan(0.08);
});

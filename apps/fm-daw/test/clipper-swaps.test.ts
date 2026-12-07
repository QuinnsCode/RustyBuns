// Q Dist's clipper with each swap part in D1/D2: 4 V through R4 (1 kΩ) into the pair, as the diode-drop lesson
// works it (src/learn/lessons/diode-drop.ts), solved by the same circuit code Q Amp plays.
import { expect, test } from "bun:test";
import { Circuit, type Netlist } from "@rustybuns/gear/circuit";
import { hardClip, type Clipper } from "../src/circuit/circuits.ts";
import { DIODES } from "../src/learn/figures/figure-maths.ts";

/** Where the swapped pair holds 4 V (and −4 V) fed through 1 kΩ: Q Dist's own diode parts, R4 in front. */
function cut(c: Clipper): [number, number] {
  const diodes = hardClip(10e3, { D1: c }).parts.filter((p) => p.kind === "D");
  const clip = diodes.flatMap((d) => (d.kind === "D" ? [d.a, d.k] : [])).find((x) => x !== "gnd") ?? "gnd";
  const net: Netlist = { input: "in", output: clip, parts: [{ kind: "R", a: "in", b: clip, ohms: 1000 }, ...diodes] };
  const solve = (vin: number) => new Circuit(net, 48000).settle(vin);
  return [solve(4), solve(-4)];
}

test("each clipper swap cuts 4 V at its own forward drop, the Schottky lowest", () => {
  // The lesson's germanium, Schottky and silicon numbers, and the LED swap's LED-RED-3MM part (Is 5e-18), which cuts at
  // 1.74 V: the lesson says so beside its own 1.83 V.
  for (const [c, want] of [["schottky", 0.22], ["germanium", 0.34], ["silicon", 0.639], ["led", 1.74]] as const) {
    const [top, bottom] = cut(c);
    expect([c, Math.abs(top - want) < 0.015, Math.abs(bottom + want) < 0.015]).toEqual([c, true, true]);
  }
});

test("the lesson's red LED (its figures' Is 1e-18) cuts the same 4 V at 1.83 V", () => {
  // The same pair as the LED swap, with the figures' LED junction in place of LED-RED-3MM's.
  const { is, n } = DIODES.led;
  const parts = hardClip(10e3, { D1: "led" }).parts.flatMap((p) => (p.kind === "D" ? [{ kind: "D" as const, a: p.a, k: p.k, is, n }] : []));
  const clip = parts.flatMap((d) => [d.a, d.k]).find((x) => x !== "gnd") ?? "gnd";
  const net: Netlist = { input: "in", output: clip, parts: [{ kind: "R", a: "in", b: clip, ohms: 1000 }, ...parts] };
  const top = new Circuit(net, 48000).settle(4), bottom = new Circuit(net, 48000).settle(-4);
  expect([Math.abs(top - 1.83) < 0.015, Math.abs(bottom + 1.83) < 0.015]).toEqual([true, true]);
});

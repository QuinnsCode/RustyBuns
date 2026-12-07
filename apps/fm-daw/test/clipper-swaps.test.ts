// Q Dist's clipper with each swap part in D1/D2: 4 V through R4 (1 kΩ) into the pair, as the diode-drop lesson
// works it (src/learn/lessons/diode-drop.ts), solved by the same circuit code Q Amp plays.
import { expect, test } from "bun:test";
import { Circuit, type Netlist } from "@rustybuns/gear/circuit";
import { hardClip, type Clipper } from "../src/circuit/circuits.ts";

/** Where the swapped pair holds 4 V (and −4 V) fed through 1 kΩ: Q Dist's own diode parts, R4 in front. */
function cut(c: Clipper): [number, number] {
  const diodes = hardClip(10e3, { D1: c }).parts.filter((p) => p.kind === "D");
  const clip = diodes.flatMap((d) => (d.kind === "D" ? [d.a, d.k] : [])).find((x) => x !== "gnd") ?? "gnd";
  const net: Netlist = { input: "in", output: clip, parts: [{ kind: "R", a: "in", b: clip, ohms: 1000 }, ...diodes] };
  const solve = (vin: number) => new Circuit(net, 48000).settle(vin);
  return [solve(4), solve(-4)];
}

test("each clipper swap cuts 4 V at the lesson's forward drop, the Schottky lowest", () => {
  // The diode-drop lesson's numbers: germanium, Schottky, silicon, and red LEDs at 1.83 V. The LED swap's part
  // (LED-RED-3MM) is the same red LED as the lesson's figures, so its cut is the lesson's.
  for (const [c, want] of [["schottky", 0.22], ["germanium", 0.34], ["silicon", 0.639], ["led", 1.83]] as const) {
    const [top, bottom] = cut(c);
    expect([c, Math.abs(top - want) < 0.015, Math.abs(bottom + want) < 0.015]).toEqual([c, true, true]);
  }
});

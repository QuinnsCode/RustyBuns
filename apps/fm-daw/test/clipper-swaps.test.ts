// Q Dist's clipper with each swap part in D1/D2: 4 V through R4 (1 kΩ) into the pair, as the diode-drop lesson
// works it (src/learn/lessons/diode-drop.ts), solved by the same circuit code Q Amp plays.
import { expect, test } from "bun:test";
import { Circuit, type Netlist } from "@rustybuns/gear/circuit";
import { hardClip, overdrive, type Clipper } from "../src/circuit/circuits.ts";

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

test("the Zener swap cuts 4 V at its breakdown plus a forward drop, about 3.18 V, under the op-amp's 4 V", () => {
  const [top, bottom] = cut("zener");
  expect([Math.abs(top - 3.18) < 0.015, Math.abs(bottom + 3.18) < 0.015]).toEqual([true, true]);
});

test("stock Q Dist and Q Drive play as they did before the Zener came into the solver", () => {
  // Every 600th sample of a 0.5 V, 220 Hz sine, from the solver before the Zener: a board without one pays nothing.
  const before = {
    dist: [-0.64240831955815, 0.528182134514693, 0.642381156197246, -0.62763223491451, -0.642399566729599, 0.579092712454646, 0.64238758088988, -0.621680331087843],
    drive: [-0.847937873718213, -0.247460400417628, 0.846586688636203, 0.246141948780516, -0.847873234880094, -0.247397328890514, 0.846648233874859, 0.246202003107114],
  };
  for (const [name, net] of [["dist", hardClip()], ["drive", overdrive()]] as const) {
    const c = new Circuit(net, 48000);
    c.settle(0);
    const got: number[] = [];
    for (let i = 0; i < 4800; i++) {
      const y = c.step(0.5 * Math.sin((2 * Math.PI * 220 * i) / 48000));
      if (i % 600 === 599) got.push(y);
    }
    got.forEach((y, i) => expect([name, i, Math.abs(y - before[name][i]) < 1e-9]).toEqual([name, i, true]));
  }
});

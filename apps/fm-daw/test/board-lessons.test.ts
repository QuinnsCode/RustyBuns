// The board lessons' figure maths and board reading (#7360): the numbers the lessons print, and Q Dist's copper read
// back into the nets its netlist says.
import { describe, expect, test } from "bun:test";
import { mmText, returnShare, sheetMilliohms, traceAmps, traceMilliohms, traceWidthMm } from "../src/learn/figures/board-maths.ts";
import { netsOf, readBoardSvg, traceNets } from "../src/learn/figures/board-data.ts";

const kit = (p: string) => Bun.file(new URL(`../circuits/${p}`, import.meta.url)).text();

describe("board maths", () => {
  test("IPC-2221: 1 A at a 10 °C rise in 35 µm copper is about 0.30 mm, and back again", () => {
    expect(traceWidthMm(1, 10)).toBeCloseTo(0.3, 2);
    expect(traceAmps(traceWidthMm(1, 10), 10)).toBeCloseTo(1, 6);
    expect(traceAmps(0.15, 10)).toBeCloseTo(0.6, 2);
  });
  test("the figure prints the thinnest width it asks for (0.05 A) as a number, not 0.00 mm", () => {
    expect(mmText(traceWidthMm(0.05, 10))).toBe("0.005 mm");
    expect(mmText(traceWidthMm(1, 10))).toBe("0.30 mm");
  });
  test("35 µm copper is about 0.48 mΩ a square; a 30 mm × 0.15 mm trace is 200 squares", () => {
    expect(sheetMilliohms()).toBeCloseTo(0.48, 6);
    expect(traceMilliohms(30, 0.15)).toBeCloseTo(96, 6);
  });
  test("half the fast return current is within h of the trace, about 80 % within 3h", () => {
    expect(returnShare(1.5, 1.5)).toBeCloseTo(0.5, 6);
    expect(returnShare(4.5, 1.5)).toBeCloseTo(0.795, 3);
  });
});

describe("Q Dist's board", () => {
  test("its copper joins exactly the nets of its netlist: no trace on no net, no island on two", async () => {
    const board = readBoardSvg(await kit("q-dist/pcb.svg"), await kit("q-dist/gerbers/Edge_Cuts.gbr"));
    const nets = netsOf(JSON.parse(await kit("q-dist.circuit.json")));
    expect(board.box).toEqual([-29, -34, 29, 34]);
    expect([board.pads.length, board.vias.length, nets.length]).toEqual([69, 16, 19]);
    expect(traceNets(board, nets).filter((n) => n < 0)).toEqual([]);
    expect(nets.find((n) => n.name === "VREF")?.pins).toHaveLength(6);
  });
  test("a low-cost fab would make it: vias of 0.3 mm with a 0.13 mm ring or more, the 100 nF within 5 mm of U1's V+ (#7394)", async () => {
    const board = readBoardSvg(await kit("q-dist/pcb.svg"), await kit("q-dist/gerbers/Edge_Cuts.gbr"));
    expect(Math.min(...board.vias.map((v) => v.drill))).toBeGreaterThanOrEqual(0.3 - 1e-6);
    expect(Math.min(...board.vias.map((v) => (v.d - v.drill) / 2))).toBeGreaterThanOrEqual(0.13);
    const pad = (name: string) => board.pads.find((p) => p.name === name) ?? { x: NaN, y: NaN };
    const vpos = pad("U1.VPOS");
    expect(Math.min(...["C7.pin1", "C7.pin2"].map((n) => Math.hypot(pad(n).x - vpos.x, pad(n).y - vpos.y)))).toBeLessThan(5);
  });
  test("a netlist of the wrong shape is turned away", () => {
    expect(() => netsOf([{ type: "source_port", name: 3 }])).toThrow();
    expect(() => netsOf({ not: "a list" })).toThrow();
  });
});

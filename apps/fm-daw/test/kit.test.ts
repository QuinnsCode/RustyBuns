// A pedal's build sheet as a player gets it: walk to the pedal wall, look at Q Drive, open its sheet with a germanium
// diode swapped in Q Amp, read the parts list, and download the kit. The sheet reads the kit folder's files
// (circuits/q-drive/) as the page does, here from disk instead of through Vite.
import { expect, setDefaultTimeout, test } from "bun:test";
import { Glob } from "bun";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { PEDALS } from "../src/circuit/amps.ts";
import { remakeJson } from "../src/circuit/builder.ts";
import { readBoard } from "../src/circuit/tscircuit.ts";
import { swapWontPlay } from "../src/circuit/bench.ts";
import { chipChoices, farads, ohms, sockets, type Swaps } from "../src/circuit/circuits.ts";
import { PANELS } from "../circuits/wall-panels.ts";
import { KIT_REFS, csvRows, kitId, kitZip, moduleSheetOf, readBom, sheetOf, type KitFiles } from "../src/kit/kit.ts";
import { ohmsCode } from "../src/kit/parts.ts";
import { toleranceBand, widest } from "../src/kit/tolerance.ts";
import { unzip, zip } from "../src/kit/zip.ts";
import { lookAt, moduleAt, newRoom, pedalAt, pickUp, walkTo } from "../src/room/room.ts";

setDefaultTimeout(30_000);
const CIRCUITS = join(import.meta.dir, "../circuits");
async function kitOnDisk(kit: string): Promise<KitFiles> {
  const out: KitFiles = {};
  // Keys use `/` as the page's import.meta.glob does; Bun's scan gives `gerbers\top.gtl` on Windows.
  for await (const p of new Glob("**/*").scan({ cwd: join(CIRCUITS, kit), onlyFiles: true })) out[p.replaceAll("\\", "/")] = await Bun.file(join(CIRCUITS, kit, p)).text();
  return out;
}
const text = (b: Uint8Array | undefined) => new TextDecoder().decode(b);

test("look at Q Drive on the pedal wall, open its build sheet with your swap, and download the kit", async () => {
  const r = newRoom();
  walkTo(r, -2.4, 0.9); walkTo(r, -2.7, -1.7);
  lookAt(r, "drive");
  const drive = pedalAt(r);
  expect(drive?.name).toBe("Q Drive");
  // A knob on it, or the pedal in your hand, is the same pedal.
  lookAt(r, "drive", "drive");
  expect(pedalAt(r)?.id).toBe("drive");
  expect(pickUp(r, "drive")).toEqual({ ok: true });
  r.you.yaw += Math.PI; // turn away: what you hold still counts
  expect(pedalAt(r)?.id).toBe("drive");

  const kit = await kitOnDisk("q-drive");
  const sheet = sheetOf(drive!, kit, { D1: "germanium", C4: "2.2" });
  expect(sheet).toMatchObject({ kit: "q-drive", made: true });
  // Every part on the board is on the list once, counted.
  expect(sheet.lines.reduce((n, l) => n + l.count, 0)).toBe(readBom(kit["bom.csv"]!).length);
  expect(sheet.lines).toContainEqual(expect.objectContaining({ part: "Resistor", value: "10k", count: 2 }));
  expect(sheet.lines).toContainEqual(expect.objectContaining({ part: "Op-amp", value: "TL071", socketed: true, swapped: false }));
  // The swapped diode pair and the bigger tone cap are the player's parts, in sockets.
  expect(sheet.lines).toContainEqual(expect.objectContaining({ part: "Diode", value: "1N34A", refs: ["D1", "D2"], socketed: true, swapped: true }));
  expect(sheet.parts.find((p) => p.ref === "C4")).toMatchObject({ value: "470n", swapped: true });

  const files = unzip(kitZip(kit, sheet.text, "<svg/>", sheet.parts));
  const layers = Object.keys(kit).filter((p) => p.startsWith("gerbers/"));
  expect(layers.length).toBeGreaterThan(5);
  for (const l of layers) expect(text(files[l])).toBe(kit[l]!);
  for (const f of ["pnp.csv", "drill.svg", "pcb.svg", "schematic.svg", "build-sheet.txt"]) expect(files[f]).toBeDefined();
  expect(text(files["bom.csv"])).toMatch(/"D2","Diode","1N34A","[^"]+","yes, your swap"/);

  // Stock parts: no swaps, nothing marked as yours.
  expect(sheetOf(drive!, kit).parts.some((p) => p.swapped)).toBe(false);
});

test("change Q Drive's gain resistor in Q Amp: it still plays, you hear more gain, and the kit's bom.csv and order.csv carry your value", async () => {
  const drive = PEDALS.find((p) => p.id === "drive")!;
  // R2 is the gain leg: above its corner the gain is 1 + Drive / R2, so 4.7k down a step to 2.2k is about 6.5 dB more
  // (its corner with C2 moves up, from 720 Hz to 1.5 kHz, so the low mids get less of it).
  expect(sockets("drive").find((s) => s.id === "R2")).toMatchObject({ kind: "res", ohms: 4700 });
  const mine: Swaps = { R2: "0.47" };
  expect(swapWontPlay(drive, mine)).toEqual([]);
  const highMids = async (s?: Swaps) => { const b = await toleranceBand(drive.net(5, s), { runs: 0 }); return b.sim[b.hz.indexOf(3620)]!; };
  const more = (await highMids(mine)) - (await highMids());
  expect(more).toBeGreaterThan(4);
  expect(more).toBeLessThan(8);

  const kit = await kitOnDisk("q-drive"), sheet = sheetOf(drive, kit, mine);
  expect(sheet.parts.find((p) => p.ref === "R2")).toMatchObject({ value: "2.2k", swapped: true, socketed: false });
  const files = unzip(kitZip(kit, sheet.text, "<svg/>", sheet.parts));
  expect(csvRows(text(files["bom.csv"])).find((r) => r[0] === "R2")).toEqual(["R2", "Resistor", "2.2k", "axial_p10.16mm", "no, your value", "", ""]);
  const r2 = csvRows(text(files["order.csv"])).find((r) => r[4]!.split(" ").includes("R2"));
  expect([r2?.[0], r2?.[3]]).toEqual(["1", "Resistor 2.2k axial_p10.16mm"]);
  // A value in the same holes: the board files are the stock board's, and the sheet says so.
  for (const l of Object.keys(kit).filter((p) => p.startsWith("gerbers/"))) expect(text(files[l])).toBe(kit[l]!);
  expect(sheet.text).toContain("the board files are the stock board's");
  // The sim's output resistor, R3, is R4 in the box (KIT_REFS): the kit's own R3 stays stock.
  expect(sheetOf(drive, kit, { R3: "4.7" }).parts.filter((p) => p.swapped).map((p) => [p.ref, p.value])).toEqual([["R4", "4.7k"]]);
});

test("put an LM308 in Q Dist's op-amp socket: full Drive goes darker, and the kit's bom.csv and order.csv name the LM308", async () => {
  const dist = PEDALS.find((p) => p.id === "dist")!;
  const u1 = sockets("dist").find((s) => s.id === "U1");
  expect(u1).toMatchObject({ kind: "opamp", chip: "TL071", units: 1 });
  if (u1?.kind !== "opamp") throw new Error("no op-amp socket");
  // A single socket takes the LM308 as it is and the duals on an adapter.
  expect(chipChoices(u1).map((c) => [c.chip, c.adapter])).toEqual([["TL071", false], ["TL072", true], ["JRC4558", true], ["LM308", false], ["NE5532", true], ["OPA2134", true]]);
  const mine: Swaps = { U1: "LM308" };
  expect(swapWontPlay(dist, mine)).toEqual([]);
  // At ×211 the LM308's 1 MHz runs out near 5 kHz, where a TL071's 3 MHz still has room.
  const top = async (s?: Swaps) => { const b = await toleranceBand(dist.net(10, s), { runs: 0 }); return b.sim[b.hz.indexOf(3620)]!; };
  const darker = (await top()) - (await top(mine));
  expect(darker).toBeGreaterThan(1);
  expect(darker).toBeLessThan(4);
  // Q Builder's remake carries the chip, and plays as the board you swapped on.
  expect(readBoard(remakeJson("dist", mine)).parts.find((p) => p.name === "U1")).toMatchObject({ kind: "Opamp", chip: "LM308" });

  const kit = await kitOnDisk("q-dist"), sheet = sheetOf(dist, kit, mine);
  expect(sheet.parts.find((p) => p.ref === "U1")).toMatchObject({ value: "LM308", swapped: true, socketed: true, mpn: "LM308N/NOPB" });
  const files = unzip(kitZip(kit, sheet.text, "<svg/>", sheet.parts));
  expect(csvRows(text(files["bom.csv"])).find((r) => r[0] === "U1")).toEqual(["U1", "Op-amp", "LM308", "dip8", "yes, your swap", "Texas Instruments", "LM308N/NOPB"]);
  expect(csvRows(text(files["order.csv"])).find((r) => r[4] === "U1")?.slice(0, 3)).toEqual(["1", "Texas Instruments", "LM308N/NOPB"]);
  // A dual rides an adapter, and the kit says so.
  expect(sheetOf(dist, kit, { U1: "JRC4558" }).parts.find((p) => p.ref === "U1")).toMatchObject({ value: "JRC4558 on a dual-to-single DIP-8 adapter", mpn: "NJM4558D" });
  // A dual socket with both units used never offers a single.
  expect(chipChoices({ ...u1, chip: "TL072", units: 2, amps: ["U1A", "U1B"] }).map((c) => c.chip)).toEqual(["TL072", "JRC4558", "NE5532", "OPA2134"]);
});

test("every pedal kit holds its sim board's changeable parts at their stock values, so a change lands on the right part", async () => {
  const unit = (v: string) => v.replace("µF", "u").replace("nF", "n").replace("pF", "p");
  for (const def of PEDALS.filter((p) => p.board)) {
    if (!existsSync(join(CIRCUITS, kitId(def.name), "bom.csv"))) continue;
    const bom = readBom(await Bun.file(join(CIRCUITS, kitId(def.name), "bom.csv")).text()), refs = KIT_REFS[def.board!] ?? {};
    for (const s of sockets(def.board!)) {
      if (s.kind === "clipper") continue;
      const ref = refs[s.id] ?? s.id;
      // An op-amp socket's stock chip is the one the kit orders.
      if (s.kind === "opamp") { expect([def.id, ref, bom.find((r) => r.Designator === ref)?.Comment]).toEqual([def.id, ref, s.chip]); continue; }
      expect([def.id, ref, bom.find((r) => r.Designator === ref)?.Value]).toEqual([def.id, ref, s.kind === "cap" ? unit(farads(s.farads)) : ohms(s.ohms)]);
    }
  }
});

test("B on Q Saw in the sound wall's case opens its build sheet: its parts to order, its board and its front panel in the zip", async () => {
  const r = newRoom();
  walkTo(r, 2.5, 0.5); walkTo(r, 2.5, -2.0); walkTo(r, 1.84, -2.15);
  lookAt(r, "wall-vco", "tune");
  expect(pedalAt(r)).toBeNull();
  const saw = moduleAt(r);
  expect(saw?.name).toBe("Q Saw");

  const kit = await kitOnDisk("wall-vco"), sheet = moduleSheetOf(saw!, kit);
  expect(sheet).toMatchObject({ kit: "wall-vco", made: true });
  expect(sheet.lines.reduce((n, l) => n + l.count, 0)).toBe(readBom(kit["bom.csv"]!).length);
  // The panel parts and the SMD parts each have a part number a shop can find.
  expect(sheet.lines).toContainEqual(expect.objectContaining({ part: "PJ398SM", count: 4, maker: "Thonk", mpn: "PJ398SM" }));
  expect(sheet.lines).toContainEqual(expect.objectContaining({ part: "Pot", mpn: "RD901F-40-15R1-B100K-00DL1" }));
  expect(sheet.lines).toContainEqual(expect.objectContaining({ part: "Power header", mpn: "61201021621" }));
  expect(sheet.lines).toContainEqual(expect.objectContaining({ part: "Op-amp", value: "TL074", mpn: "TL074CDR", socketed: false }));
  expect(sheet.parts.filter((p) => !p.mpn).map((p) => p.ref)).toEqual([]);
  // The board's layers and the front panel's, a board of its own with its holes in the drill file.
  expect(sheet.layers).toContain("F_Cu.gbr");
  expect(sheet.layers).toContain("panel/Edge_Cuts.gbr");

  const files = unzip(kitZip(kit, sheet.text, kit["schematic.svg"]!, sheet.parts));
  for (const l of Object.keys(kit).filter((p) => p.includes("gerbers/"))) expect(text(files[l])).toBe(kit[l]!);
  for (const f of ["bom.csv", "order.csv", "pnp.csv", "pcb.svg", "schematic.svg", "panel/pcb.svg", "build-sheet.txt"]) expect(files[f]).toBeDefined();
  const drill = text(files["panel/gerbers/drill_npth.drl"]);
  expect(drill.match(/^X/gm)?.length).toBe(saw!.jacks.length + saw!.knobs.length + 4);
  // The cart: one row per part number, quantities that add up to the board.
  const [head, ...order] = csvRows(text(files["order.csv"]));
  expect(head).toEqual(["Qty", "Manufacturer", "MPN", "Description", "Designators"]);
  expect(order.reduce((n, row) => n + Number(row[0]), 0)).toBe(sheet.parts.length);
  expect(order.find((row) => row[2] === "RC0805FR-07100KL")?.[0]).toBe(String(sheet.parts.filter((p) => p.mpn === "RC0805FR-07100KL").length));
  expect(text(files["build-sheet.txt"])).toContain("panel/gerbers/");
});

test("a resistor's value as its part number writes it", () => {
  expect(["100k", "4.7k", "220", "1.8M", "97.6k", "10M", "x"].map(ohmsCode)).toEqual(["100K", "4K7", "220R", "1M8", "97K6", "10M", null]);
});

test("every sound wall module's parts all have a part number", async () => {
  for (const p of PANELS) {
    const s = moduleSheetOf(p, await kitOnDisk(`wall-${p.id}`));
    expect([p.id, s.made, s.parts.filter((x) => !x.mpn).map((x) => `${x.ref} ${x.value}`)]).toEqual([p.id, true, []]);
  }
});

test("before ordering, the sheet's tolerance band says how far a build may sound from the sim, and a swap goes further", async () => {
  const drive = PEDALS.find((p) => p.id === "drive")!;
  const runs: number[] = [];
  const band = await toleranceBand(drive.net(5), { runs: 8, onRun: (done) => runs.push(done) });
  expect(runs).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  // The sim's mid hump, with every build around it: some below, some above, none far.
  const mid = band.hz.indexOf(905), low = band.hz.indexOf(80);
  expect(band.sim[mid] - band.sim[low]).toBeGreaterThan(6);
  band.sim.forEach((s, i) => { expect(band.lo[i]).toBeLessThanOrEqual(s); expect(band.hi[i]).toBeGreaterThanOrEqual(s); });
  expect(widest(band)).toBeGreaterThan(0.1);
  expect(widest(band)).toBeLessThan(3);
  expect(band.level.lo).toBeLessThan(0);
  expect(band.level.hi).toBeGreaterThan(0);
  // Seeded: the same pedal shows the same band each time the sheet opens.
  expect(await toleranceBand(drive.net(5), { runs: 8 })).toEqual(band);
  // Germanium in the clipper socket drops the level further than any build's parts do.
  const germ = await toleranceBand(drive.net(5, { D1: "germanium" }), { runs: 0 });
  expect(band.level.sim - germ.level.sim).toBeGreaterThan(3 * Math.max(-band.level.lo, band.level.hi));
});

test("a pedal with no kit folder has a sheet that says its fab files are not made yet", () => {
  const phase = PEDALS.find((p) => p.id === "phase")!;
  expect(sheetOf(phase, {})).toMatchObject({ kit: "q-phase", made: false, lines: [], layers: [] });
});

test("the zip writer round-trips text and bytes, and names folders by path", () => {
  const bytes = new Uint8Array([0, 1, 2, 255]);
  const z = zip({ "gerbers/F_Cu.gbr": "G04 top copper*\n", "a b/ü.txt": "ünïcode", "raw.bin": bytes, "empty.txt": "" });
  expect(Array.from(z.subarray(0, 4))).toEqual([0x50, 0x4b, 0x03, 0x04]);
  const back = unzip(z);
  expect(Object.keys(back)).toEqual(["gerbers/F_Cu.gbr", "a b/ü.txt", "raw.bin", "empty.txt"]);
  expect(text(back["a b/ü.txt"])).toBe("ünïcode");
  expect(Array.from(back["raw.bin"]!)).toEqual([0, 1, 2, 255]);
  // The same files make the same bytes (a fixed date in every entry).
  expect(zip({ a: "x" })).toEqual(zip({ a: "x" }));
});

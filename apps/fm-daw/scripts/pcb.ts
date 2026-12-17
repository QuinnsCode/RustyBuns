// A Q pedal or a sound wall module from its board file to what a fab needs (ANALOG.md
// section 8, WALL.md): renders circuits/q-<pedal>.tsx or wall-<module>.tsx in tscircuit
// (packed, autorouted, its DRC run), then writes into circuits/<board>/:
//   gerbers/        the copper, mask, silkscreen, outline and drill files
//   bom.csv         the parts list
//   pnp.csv         pick-and-place, for an assembled order
//   pcb.svg         the board, top view
//   drill.svg       a pedal's drill template for a 125B box, holes from the board's own knobs;
//                   a module's front panel (circuits/wall-panels.ts, where its jacks and pots sit)
// and for a module, also:
//   schematic.svg   its circuit, for the build sheet
//   panel/          its front panel as a board of its own (circuits/wall-panel.tsx): gerbers/ and pcb.svg
// and circuits/<board>.circuit.json (the schematic the sim plays). The box every pedal
// shares (supply, bias, Level, LED, jacks, footswitch) is circuits/q-box.tsx; what every
// module shares (Eurorack power, jacks, pots) is circuits/wall-kit.tsx.
//   bun scripts/pcb.ts              every pedal and module
//   bun scripts/pcb.ts fuzz dist    just these (`q-fuzz` works too)
//   bun scripts/pcb.ts wall         every module; `vco` or `wall-vco` one
// It renders in this process with the workspace's @tscircuit/core (the repo's one zod 4 tscircuit,
// see the root package.json overrides) and the exporters in apps/fm-daw's devDependencies.
// Exits 1 on any placement, routing or DRC error on any board, on a via a low-cost fab turns away (a hole under
// 0.3 mm or a ring under 0.13 mm), or on a pedal chip whose 100 nF is more than 5 mm from its VPOS pin.
// Each board's result goes in circuits/<board>/checks.json (src/kit/fab-check.ts), errors and all, with a hash of
// its source files: test/fab-checks.test.ts reads those, so CI knows a board still routes without routing it.
import { mkdirSync, readdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import type { ReactElement } from "react";
import { Circuit } from "@tscircuit/core";
import { runAllChecks } from "@tscircuit/checks";
import { convertCircuitJsonToPcbSvg, convertCircuitJsonToSchematicSvg } from "circuit-to-svg";
import { convertBomRowsToCsv, convertCircuitJsonToBomRows } from "circuit-json-to-bom-csv";
import { convertCircuitJsonToGerberFiles } from "circuit-json-to-gerber";
import { convertCircuitJsonToPickAndPlaceCsv } from "circuit-json-to-pnp-csv";
import { help } from "../../../scripts/help.ts";
import { drillHoles, drillSvg, panelSvg } from "../src/circuit/enclosure.ts";
import { panel } from "../circuits/wall-panels.ts";
import { arr, check, num, obj, opt, str } from "@rustybuns/util/guard";
import { boardInputs, coreVersion, shippedBoards, type FabCheck } from "../src/kit/fab-check.ts";

help(import.meta.path);
const app = join(import.meta.dir, "..");
const circuits = join(app, "circuits");

/** A board (its JSX element) packed, autorouted and checked: its circuit JSON. */
async function render(board: ReactElement) {
  const c = new Circuit();
  c.add(board);
  await c.renderUntilSettled();
  return c.getCircuitJson();
}

// Every q-*.tsx but the shared box is a pedal, every wall-*.tsx but the kit a module.
const all = shippedBoards(readdirSync(circuits));
const asked = process.argv.slice(2).flatMap((a) => a === "wall" ? all.filter((id) => id.startsWith("wall-")) : [a.startsWith("q-") || a.startsWith("wall-") ? a : all.includes(`q-${a}`) ? `q-${a}` : `wall-${a}`]);
for (const a of asked) if (!all.includes(a)) { console.error(`${a}: no circuits/${a}.tsx (boards: ${all.join(", ")})`); process.exit(1); }
let failed = 0;
for (const id of asked.length ? asked : all) failed += await pcb(id);
if (failed) process.exit(1);

/** One pedal: render, export, drill template. The number of errors. */
async function pcb(id: string): Promise<number> {
  const out = join(circuits, id);
  const module = id.startsWith("wall-") ? panel(id.slice(5)) : null;
  const title = module ? module.name : id.split("-").map((w) => w[0].toUpperCase() + w.slice(1)).join(" ");
  console.log(`${title}:`);
  rmSync(out, { recursive: true, force: true });
  mkdirSync(join(out, "gerbers"), { recursive: true });
  const { default: board } = await import(join(circuits, `${id}.tsx`));
  const j = await render(board);
  // The full DRC again on the routed board, on top of what render already checked.
  for (const e of await runAllChecks(j)) if (e.type.endsWith("_error") && !j.some((x) => x.type === e.type && "message" in x && x.message === e.message)) j.push(e);
  await Bun.write(join(out, "pcb.svg"), convertCircuitJsonToPcbSvg(j));
  // This tscircuit tags a capacitor's footprint "_polarized"/"_nonpolarized"; the parts list (src/kit/parts.ts) keys on the plain name.
  const bom = (await convertCircuitJsonToBomRows({ circuitJson: j })).map((r) => ({ ...r, footprint: r.footprint.replace(/_(non)?polarized$/, "") }));
  await Bun.write(join(out, "bom.csv"), convertBomRowsToCsv(bom));
  // The converter prints float noise in the rotation (-90.00000000000001): a fab should read -90. Rounds the last column.
  await Bun.write(join(out, "pnp.csv"), convertCircuitJsonToPickAndPlaceCsv(j).replace(/,(-?\d+\.\d+)(\r?)$/gm, (_, deg: string, cr: string) => `,${Number(Number(deg).toFixed(6))}${cr}`));
  if (module) await Bun.write(join(out, "schematic.svg"), convertCircuitJsonToSchematicSvg(j));
  await gerbers(j, join(out, "gerbers"));

  const els: unknown[] = j;
  const Kind = obj({ type: str(80), message: str(2000) });
  const errors = els.flatMap((e) => { const k = check(Kind, e); return k && k.type.endsWith("_error") ? [`${k.type}: ${k.message}`] : []; });
  const count = (t: string) => els.filter((e) => check(obj({ type: str(80) }), e)?.type === t).length;
  console.log(`parts ${count("source_component")}, traces ${count("pcb_trace")}, vias ${count("pcb_via")}, holes ${count("pcb_plated_hole")}, errors ${errors.length}`);
  for (const e of errors) console.log("  " + e);
  const fab = [...viaRule(els), ...(module ? [] : decoupling(els))];
  for (const e of fab) console.log("  " + e);
  /** Writes checks.json with every error found; their number. */
  const record = async (more: string[]) => {
    const r: FabCheck = { inputs: boardInputs(id), core: coreVersion(), errors: [...errors, ...fab, ...more], parts: count("source_component"), traces: count("pcb_trace"), vias: count("pcb_via") };
    await Bun.write(join(out, "checks.json"), JSON.stringify(r, null, 1) + "\n");
    return r.errors.length;
  };

  // The schematic half is what the sim reads; the layout is in the Gerbers.
  const keep = new Set(["source_component", "source_port", "source_net", "source_trace"]);
  await Bun.write(join(circuits, `${id}.circuit.json`), JSON.stringify(els.filter((e) => keep.has(check(obj({ type: str(80) }), e)?.type ?? "")), null, 1) + "\n");

  if (module) {
    const wrong = powerColumns(els);
    if (wrong) { console.log("  " + wrong); return record([wrong]); }
    // A module's panel parts sit where its panel says (wall-panels.ts), so the template is drawn from that.
    await Bun.write(join(out, "drill.svg"), panelSvg(module));
    console.log(`drill.svg: ${module.hp} HP panel, ${module.jacks.length} jacks, ${module.knobs.length} knobs`);
    return record(await panelPcb(module.id, join(out, "panel")));
  }
  // Alpha 16 mm board-mount pots: the shaft sits about 7.5 mm from the leg row
  // (check your pot's datasheet before drilling). 3PDT bushing 12 mm, jacks 10 mm, DC jack 12 mm.
  // A three-knob pedal (q-box.tsx's `mid`) has its Level on RV3.
  const pot = { drill: 7.5, shaft: 7.5 }, Named = obj({ type: str(80), name: str(80) });
  const third = els.some((e) => { const c = check(Named, e); return c?.type === "source_component" && c.name === "RV3"; });
  const holes = drillHoles(els, {
    parts: { RV1: pot, RV2: pot, ...(third ? { RV3: pot } : {}), LED1: { drill: 5 } },
    extra: [
      { name: "FOOTSWITCH", x: 0, y: -40, drill: 12, face: "top" },
      { name: "IN", x: 30, y: 25, drill: 10, face: "right" },
      { name: "OUT", x: 30, y: 25, drill: 10, face: "left" },
      { name: "9V", x: 0, y: 20, drill: 12, face: "end" },
    ],
  });
  await Bun.write(join(out, "drill.svg"), drillSvg(holes, `${title}, 125B box`));
  console.log(`drill.svg: ${holes.map((h) => `${h.name} ${h.face} (${h.x.toFixed(1)}, ${h.y.toFixed(1)})`).join(", ")}`);
  return record([]);
}

/** The Gerber and drill files for a rendered board's circuit JSON, into `dir`. */
async function gerbers(j: Parameters<typeof convertCircuitJsonToGerberFiles>[0], dir: string): Promise<void> {
  const files = convertCircuitJsonToGerberFiles(j);
  for (const [name, text] of Object.entries(files)) await Bun.write(join(dir, name), text);
  console.log("gerbers", Object.keys(files).join(" "));
}

/** A module's front panel as a board (circuits/wall-panel.tsx) into `dir`: its Gerbers and pcb.svg. Its errors. */
async function panelPcb(id: string, dir: string): Promise<string[]> {
  mkdirSync(join(dir, "gerbers"), { recursive: true });
  const { panelBoard } = await import(join(circuits, "wall-panel.tsx"));
  const j = await render(panelBoard(panel(id)));
  await Bun.write(join(dir, "pcb.svg"), convertCircuitJsonToPcbSvg(j));
  await gerbers(j, join(dir, "gerbers"));
  const els: unknown[] = j, type = (e: unknown) => check(obj({ type: str(80) }), e)?.type ?? "";
  const errors = els.flatMap((e) => { const k = check(obj({ type: str(80), message: str(2000) }), e); return k && k.type.endsWith("_error") ? [`${k.type}: ${k.message}`] : []; });
  console.log(`panel: holes ${els.filter((e) => type(e) === "pcb_hole").length}, labels ${els.filter((e) => type(e) === "pcb_silkscreen_text").length}, errors ${errors.length}`);
  for (const e of errors) console.log("  " + e);
  return errors.map((e) => `panel ${e}`);
}

/**
 * Why a module's power header would burn it, or null: on a Eurorack ribbon -12 V is the two pins of one end
 * column and +12 V the two of the other, so JP1's N1/N2 pads must share an x at one end and P1/P2 at the other.
 */
function powerColumns(els: unknown[]): string | null {
  const Comp = obj({ type: str(80), name: str(80), source_component_id: str(200) });
  const Port = obj({ type: str(80), name: str(80), source_port_id: str(200), source_component_id: str(200) });
  const PcbPort = obj({ type: str(80), source_port_id: str(200), x: num(-1e4, 1e4) });
  const jp = els.flatMap((e) => { const c = check(Comp, e); return c?.type === "source_component" && c.name === "JP1" ? [c.source_component_id] : []; })[0];
  const ports = els.flatMap((e) => { const q = check(Port, e); return q?.type === "source_port" && q.source_component_id === jp ? [q] : []; });
  const x = (name: string) => { const q = ports.find((r) => r.name === name); const at = q && els.map((e) => check(PcbPort, e)).find((r) => r?.type === "pcb_port" && r.source_port_id === q.source_port_id); return at?.x ?? NaN; };
  const xs = ports.map((q) => x(q.name)), lo = Math.min(...xs), hi = Math.max(...xs), near = (a: number, b: number) => Math.abs(a - b) < 0.01;
  const ok = near(x("N1"), x("N2")) && near(x("P1"), x("P2")) && ((near(x("N1"), lo) && near(x("P1"), hi)) || (near(x("N1"), hi) && near(x("P1"), lo)));
  return ok ? null : `power_header_error: JP1's -12 V (N1 ${x("N1")}, N2 ${x("N2")}) and +12 V (P1 ${x("P1")}, P2 ${x("P2")}) aren't its two end columns`;
}

/** The vias' smallest hole and ring, printed; an error for each size a typical low-cost two-layer fab won't drill (#7394). */
function viaRule(els: unknown[]): string[] {
  const Via = obj({ type: str(80), hole_diameter: num(0, 100), outer_diameter: num(0, 100) });
  const vias = els.flatMap((e) => { const v = check(Via, e); return v?.type === "pcb_via" ? [v] : []; });
  if (!vias.length) return [];
  const hole = Math.min(...vias.map((v) => v.hole_diameter)), ring = Math.min(...vias.map((v) => (v.outer_diameter - v.hole_diameter) / 2));
  console.log(`vias: smallest hole ${hole.toFixed(2)} mm, ring ${ring.toFixed(3)} mm`);
  return [
    ...(hole < 0.3 - 1e-9 ? [`via_hole_error: a ${hole} mm via hole, under 0.3 mm`] : []),
    ...(ring < 0.13 - 1e-9 ? [`via_ring_error: a ${ring.toFixed(3)} mm via ring, under 0.13 mm`] : []),
  ];
}

/**
 * Each chip with a VPOS pin: how far the nearest 100 nF on its net sits from that pin, printed; an error over 5 mm.
 * The nets come from the source traces (a trace joins its ports and nets into one), the places from the pcb ports.
 */
function decoupling(els: unknown[]): string[] {
  const Comp = obj({ type: str(80), name: str(80), source_component_id: str(200), capacitance: opt(num(0, 1)) });
  const Port = obj({ type: str(80), name: str(80), source_port_id: str(200), source_component_id: str(200) });
  const Trace = obj({ type: str(80), connected_source_port_ids: arr(str(200), 100), connected_source_net_ids: arr(str(200), 100) });
  const At = obj({ type: str(80), source_port_id: str(200), x: num(-1e4, 1e4), y: num(-1e4, 1e4) });
  const comps = els.flatMap((e) => { const c = check(Comp, e); return c?.type === "source_component" ? [c] : []; });
  const ports = els.flatMap((e) => { const p = check(Port, e); return p?.type === "source_port" ? [p] : []; });
  const at = new Map(els.flatMap((e) => { const a = check(At, e); return a?.type === "pcb_port" ? [[a.source_port_id, a] as const] : []; }));
  const up = new Map<string, string>();
  const root = (id: string): string => { const u = up.get(id); return u && u !== id ? root(u) : id; };
  for (const e of els) {
    const t = check(Trace, e);
    if (t?.type !== "source_trace") continue;
    const [first, ...rest] = [...t.connected_source_port_ids, ...t.connected_source_net_ids].map(root);
    for (const r of rest) if (first) up.set(r, first);
  }
  const caps = new Set(comps.flatMap((c) => (c.capacitance !== undefined && Math.abs(c.capacitance - 100e-9) < 1e-12 ? [c.source_component_id] : [])));
  const capPins = ports.filter((p) => caps.has(p.source_component_id));
  const out: string[] = [];
  for (const v of ports.filter((p) => p.name === "VPOS")) {
    const chip = comps.find((c) => c.source_component_id === v.source_component_id)?.name, here = at.get(v.source_port_id);
    const near = capPins.filter((p) => root(p.source_port_id) === root(v.source_port_id)).flatMap((p) => {
      const a = at.get(p.source_port_id);
      return a && here ? [{ name: comps.find((c) => c.source_component_id === p.source_component_id)?.name, d: Math.hypot(a.x - here.x, a.y - here.y) }] : [];
    }).sort((a, b) => a.d - b.d)[0];
    console.log(`decoupling: ${chip} ${near ? `${near.name} ${near.d.toFixed(1)} mm from VPOS` : "no 100 nF on VPOS"}`);
    if (!near || near.d > 5) out.push(`decoupling_error: ${chip}'s 100 nF is ${near ? `${near.d.toFixed(1)} mm` : "missing"} from its VPOS pin, over 5 mm`);
  }
  return out;
}

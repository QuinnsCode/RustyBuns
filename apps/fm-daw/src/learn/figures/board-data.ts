// One real board of ours for the board lessons' figures (#7360): Q Dist, the 9 V distortion pedal, as `scripts/pcb.ts`
// wrote it. Its copper, pads and vias come from its kit's pcb.svg (which names each pad and its net), turned into
// millimetres with the board's outline from its own Edge_Cuts Gerber, and its netlist from circuits/q-dist.circuit.json,
// read through the same guards the simulator uses. Pure: no DOM; the files come in as text.
import { arr, check, raw } from "@rustybuns/util/guard";
import { Component, Kind, Net as NetRow, Port } from "../../circuit/tscircuit.ts";
import { outline, readGerber } from "../../kit/gerber.ts";

export interface Pad {
  /** `<part>.<pin>`, as the board names it: "U1.INP", "C1.pin1". */
  name: string;
  /** The net's name, when the netlist gives it one ("IN", "GND"); null for a net named only by what is on it. */
  net: string | null;
  x: number; y: number;
  /** Width and height of the copper; equal for a round pad. */
  w: number; h: number;
  /** Square pads mark pin 1 (and a pot's first leg). */
  square: boolean;
  /** The drilled hole's diameter. */
  drill: number;
}
export interface Trace { layer: "top" | "bottom"; pts: [number, number][]; w: number }
export interface Via { x: number; y: number; d: number; drill: number }
export interface Board {
  /** The outline: [left, bottom, right, top], in millimetres, Y up. */
  box: [number, number, number, number];
  pads: Pad[]; traces: Trace[]; vias: Via[];
}
/** One net: its name (given, or made from the pins on it), and every pin on it. */
export interface Net { name: string; named: boolean; pins: string[] }

const attr = (tag: string, name: string) => new RegExp(`\\s${name}="([^"]*)"`).exec(tag)?.[1] ?? null;
const num = (tag: string, name: string) => { const v = Number(attr(tag, name)); return Number.isFinite(v) ? v : 0; };
const r3 = (v: number) => Math.round(v * 1000) / 1000;

/** A kit's pcb.svg and Edge_Cuts Gerber, read into millimetres. */
export function readBoardSvg(svg: string, edgeCuts: string): Board {
  const box = outline(readGerber(edgeCuts)) ?? [0, 0, 1, 1];
  // The drawing's own board outline, in pixels, maps onto the Gerber's.
  const edge = /<path class="pcb-board"[^>]*\sd="([^"]*)"/.exec(svg)?.[1] ?? "";
  const ps = [...edge.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])]);
  const xs = ps.map((p) => p[0]), ys = ps.map((p) => p[1]);
  const px0 = Math.min(...xs), py0 = Math.min(...ys), k = (Math.max(...xs) - px0) / (box[2] - box[0] || 1);
  const at = (x: number, y: number): [number, number] => [r3(box[0] + (x - px0) / k), r3(box[3] - (y - py0) / k)];
  const mm = (v: number) => r3(v / k);

  const traces: Trace[] = [];
  for (const [tag] of svg.matchAll(/<path class="pcb-trace"[^>]*>/g)) {
    const d = attr(tag, "d") ?? "", layer = attr(tag, "data-pcb-layer");
    const pts = [...d.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map((m) => at(Number(m[1]), Number(m[2])));
    if (pts.length > 1 && (layer === "top" || layer === "bottom")) traces.push({ layer, pts, w: mm(num(tag, "stroke-width")) });
  }
  const pads: Pad[] = [];
  for (const [, head, body] of svg.matchAll(/(<g data-type="pcb_plated_hole"[^>]*>)(.*?)<\/g>/g)) {
    const name = attr(head, "data-pad-name");
    const outer = /<(circle|rect)[^>]*data-type="pcb_plated_hole"[^>]*>/.exec(body), inner = /<circle[^>]*pcb_plated_hole_drill[^>]*>/.exec(body)?.[0] ?? "";
    if (!name || !outer) continue;
    const square = outer[1] === "rect", t = outer[0];
    // The hole is the pad's centre (a turned square pad carries its place in a transform instead).
    const [x, y] = inner ? at(num(inner, "cx"), num(inner, "cy")) : at(num(t, "cx"), num(t, "cy"));
    const w = square ? mm(num(t, "width")) : mm(num(t, "r") * 2), h = square ? mm(num(t, "height")) : w;
    pads.push({ name, net: attr(head, "data-pad-net-name"), x, y, w, h, square, drill: mm(num(inner, "r") * 2) });
  }
  const vias: Via[] = [];
  for (const [, body] of svg.matchAll(/<g data-type="pcb_via"[^>]*>(.*?)<\/g>/g)) {
    const [o, i] = [...body.matchAll(/<circle[^>]*>/g)].map((m) => m[0]);
    if (!o || !i) continue;
    const [x, y] = at(num(o, "cx"), num(o, "cy"));
    vias.push({ x, y, d: mm(num(o, "r") * 2), drill: mm(num(i, "r") * 2) });
  }
  return { box, pads, traces, vias };
}

/** A board's netlist from its circuit JSON: every set of pins joined together. A net with no name is named by its pins. */
export function netsOf(json: unknown): Net[] {
  const els = arr(raw, 100_000)(json);
  const parts = new Map<string, string>(), byKey = new Map<string, string[]>(), names = new Map<string, string>();
  const ports: { comp: string; name: string; key: string | undefined }[] = [];
  for (const e of els) {
    const t = check(Kind, e)?.type;
    if (t === "source_component") { const c = Component(e); parts.set(c.source_component_id, c.name); }
    else if (t === "source_port") { const p = Port(e); ports.push({ comp: p.source_component_id, name: p.name, key: p.subcircuit_connectivity_map_key }); }
    else if (t === "source_net") { const n = NetRow(e); if (n.subcircuit_connectivity_map_key) names.set(n.subcircuit_connectivity_map_key, n.name); }
  }
  for (const p of ports) {
    if (!p.key) continue;
    const pins = byKey.get(p.key) ?? [];
    pins.push(`${parts.get(p.comp) ?? "?"}.${p.name}`);
    byKey.set(p.key, pins);
  }
  return [...byKey].flatMap(([key, pins]) => {
    if (pins.length < 2 && !names.has(key)) return [];
    const name = names.get(key);
    return [{ name: name ?? pins.join(" · "), named: name !== undefined, pins }];
  });
}

/**
 * Which net each trace carries, read from the copper alone: a trace's ends join where they meet another trace's, sit on a
 * pad or on a via (which joins the two layers). Each copper island takes the net of the pads on it. -1: no pad on it;
 * -2: pads of two nets on one island (a short).
 */
export function traceNets(b: Board, nets: readonly Net[]): number[] {
  const up: number[] = [];
  const find = (i: number): number => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
  const join = (a: number, c: number) => { up[find(a)] = find(c); };
  const pts: { x: number; y: number; r: number }[] = [];
  const node = (x: number, y: number, r: number) => { up.push(up.length); pts.push({ x, y, r }); return pts.length - 1; };
  const padAt = b.pads.map((p) => node(p.x, p.y, Math.max(p.w, p.h) / 2));
  for (const v of b.vias) node(v.x, v.y, v.d / 2);
  const traceAt = b.traces.map((t) => {
    const ends = t.pts.map(([x, y]) => node(x, y, 0.02));
    for (let i = 1; i < ends.length; i++) join(ends[i - 1], ends[i]);
    return ends[0];
  });
  // Every point touching another (within the bigger one's reach): quadratic, but the board has a few hundred.
  for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) {
    const a = pts[i], c = pts[j];
    if (Math.hypot(a.x - c.x, a.y - c.y) <= Math.max(a.r, c.r, 0.02)) join(i, j);
  }
  const netOfPad = new Map<string, number>();
  nets.forEach((n, i) => { for (const p of n.pins) netOfPad.set(p, i); });
  const island = new Map<number, number>();
  b.pads.forEach((p, i) => {
    const n = netOfPad.get(p.name), k = find(padAt[i]), had = island.get(k);
    if (n !== undefined) island.set(k, had === undefined || had === n ? n : -2);
  });
  return traceAt.map((t) => island.get(find(t)) ?? -1);
}

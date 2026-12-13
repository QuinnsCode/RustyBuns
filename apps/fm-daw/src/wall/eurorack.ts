// Eurorack as it is built (WALL.md, Planning a rack): the format's real measurements, the cases and supplies a rack is planned in,
// what each sound wall module needs from the case (width, power on each rail, depth behind the panel), and a planned
// rack checked the way you check one before you buy it: every module on a row, nothing overlapping, every rail under
// its supply with a fifth spare, a header for every module, nothing deeper than the case. A rack's modules and cables
// are the sound wall's own (src/wall/wall.ts), so the same plan plays (`toSpec`). Pure, no DOM: the builder page
// (src/eurorack/main.ts), the studio's Eurorack wall (src/eurorack/face.ts) and the tests read it.
import { arr, int, num, obj, rec, str, type Of } from "@rustybuns/util/guard";
import { HP, PANEL_H, PANELS, panelWidth } from "../../circuits/wall-panels.ts";
import type { WallCable, WallSpec } from "./wall.ts";

export { HP, PANEL_H, panelWidth };

/**
 * The format, from Doepfer's A-100 construction details (doepfer.de/a100_man/a100m_e.htm): 1 U is 44.45 mm and a
 * row is 3 U, so rows stand 133.35 mm apart; a panel is 128.5 mm tall, its rail screws 3 mm in from its top and bottom
 * edge (122.5 mm apart) and 7.5 mm in from its left; 1 HP is 5.08 mm. The rail's own height (its flange and thread
 * strip) is what the 4.85 mm between a panel and its row's pitch leaves.
 */
export const U = 44.45, ROW_PITCH = 3 * U, SCREW_IN = 3, SCREW_LEFT = 7.5, SCREW_SPAN = PANEL_H - 2 * SCREW_IN;

/**
 * The power headers, pin by pin as a ribbon numbers them (pin 1 on the red stripe): the 10-pin is ±12 V and ground;
 * the 16-pin adds +5 V and the bus's CV and gate lines. Every sound wall module takes the 10-pin, and makes any 5 V or
 * 9 V it needs on its own board (Q Keys, Q Brigade), so it needs nothing from a case's +5 V.
 */
export const HEADER_10 = ["-12 V", "-12 V", "GND", "GND", "GND", "GND", "GND", "GND", "+12 V", "+12 V"] as const;
export const HEADER_16 = [...HEADER_10, "+5 V", "+5 V", "CV", "CV", "Gate", "Gate"] as const;

/** The three rails a case's supply gives, mA. */
export interface Rails { p12: number; n12: number; p5: number }
export const RAILS = ["p12", "n12", "p5"] as const;
export type Rail = (typeof RAILS)[number];
export const RAIL_NAME: Record<Rail, string> = { p12: "+12 V", n12: "−12 V", p5: "+5 V" };

/**
 * What a chip draws, mA, from its datasheet's supply current at our rails: typical and the most it may (a rack is
 * planned on the most). `on` is where it draws from: both rails (an op-amp or an OTA draws the same from each), or
 * +12 V only (a 555, the 4000 logic, a regulator and what it feeds). `src` says where the number is from; an
 * estimate says what it was worked from.
 */
export interface ChipDraw { typ: number; max: number; on: "both" | "p12"; src: string }
export const CHIP_DRAW: Record<string, ChipDraw> = {
  TL072: { typ: 2.8, max: 5, on: "both", src: "TI TL07x datasheet: 1.4 mA typical, 2.5 mA most, per amplifier; two in the package" },
  TL074: { typ: 5.6, max: 10, on: "both", src: "TI TL07x datasheet: 1.4 mA typical, 2.5 mA most, per amplifier; four in the package" },
  LM13700: { typ: 2.6, max: 4, on: "both", src: "TI LM13700 datasheet: supply current, both amplifiers" },
  NE555: { typ: 8, max: 13, on: "p12", src: "TI NE555 datasheet's 5 V and 15 V rows (3 and 10 mA typical, 6 and 15 most), read at 12 V: an estimate" },
  CD4017: { typ: 0.5, max: 2, on: "p12", src: "estimate: CMOS logic draws microamps standing, this much switching at the module's clock" },
  CD4013: { typ: 0.5, max: 2, on: "p12", src: "estimate: CMOS logic, switching at the bucket brigade's clock" },
  CD4046: { typ: 1, max: 3, on: "p12", src: "estimate: its VCO running at 20 to 200 kHz on its own 9 V" },
  CD4049UB: { typ: 1, max: 3, on: "p12", src: "estimate: six inverters driving the bucket brigade's clock lines" },
  SA571: { typ: 3.2, max: 4.8, on: "p12", src: "onsemi SA571 datasheet: supply current" },
  V3208D: { typ: 2, max: 5, on: "p12", src: "estimate: a 2048-stage bucket brigade on 9 V, its clock lines' charge included" },
  LM78L05: { typ: 3, max: 5, on: "p12", src: "78L05 datasheets: quiescent current (what it feeds is counted on its own lines)" },
  LM78L09: { typ: 3, max: 5, on: "p12", src: "78L09 datasheets: quiescent current (what it feeds is counted on its own lines)" },
  "ATtiny1614": { typ: 3, max: 6, on: "p12", src: "estimate from Microchip's active-current curves at 10 MHz and 5 V" },
  MCP4822: { typ: 0.4, max: 0.75, on: "p12", src: "Microchip MCP4822 datasheet: supply current" },
  "HCPL-0601": { typ: 7, max: 10, on: "p12", src: "Broadcom HCPL-0601 datasheet: output-side supply current, output high" },
};
/** Dividers, references, bias strings and tails on every board: an estimate, 1 mA a rail. */
export const BIAS_MA = 1;

/** Each sound wall module's chips, from its board (WALL.md, The boards). */
export const MODULE_CHIPS: Record<string, readonly string[]> = {
  seq: ["NE555", "CD4017", "TL072"],
  vco: ["TL074", "TL072"],
  vcf: ["TL074", "LM13700", "TL072"],
  vca: ["TL074", "LM13700"],
  env: ["TL072"],
  lfo: ["TL072"],
  mix: ["TL074", "TL074", "TL072"],
  out: ["TL072"],
  noise: ["TL074"],
  keys: ["LM78L05", "HCPL-0601", "ATtiny1614", "MCP4822", "TL074"],
  bbd: ["TL074", "TL074", "SA571", "V3208D", "LM78L09", "CD4046", "CD4013", "CD4049UB"],
  ladder: ["TL074", "TL072"],
};

/**
 * How deep a sound wall module is behind its panel, mm: the jacks hold the board about 10 mm off the panel, then the
 * 1.6 mm board, the shrouded power header (8.9 mm) and the ribbon's plug and bend over it (about 6 mm). The header is
 * the tallest part on every board. An estimate from the parts' drawings, not measured on a built module.
 */
export const MODULE_DEPTH = Math.ceil(10 + 1.6 + 8.9 + 6);

/** What a module asks of the case: its width, what it draws on each rail (typical and most), its depth. */
export interface ModuleDef {
  kind: string;
  name: string;
  what: string;
  hp: number;
  typ: Rails;
  max: Rails;
  depth: number;
  chips: readonly string[];
  /** It makes sound in the builder (a sound wall module), or it is only a panel (a blank). */
  plays: boolean;
}

function draw(chips: readonly string[]): { typ: Rails; max: Rails } {
  const typ: Rails = { p12: BIAS_MA, n12: BIAS_MA, p5: 0 }, max: Rails = { p12: BIAS_MA, n12: BIAS_MA, p5: 0 };
  for (const c of chips) {
    const d = CHIP_DRAW[c];
    if (!d) throw new Error(`no supply current for ${c}`);
    typ.p12 += d.typ; max.p12 += d.max;
    if (d.on === "both") { typ.n12 += d.typ; max.n12 += d.max; }
  }
  const r = (x: Rails): Rails => ({ p12: Math.round(x.p12 * 10) / 10, n12: Math.round(x.n12 * 10) / 10, p5: x.p5 });
  return { typ: r(typ), max: r(max) };
}

/** A blank panel: no power, 2 mm of aluminium. Shops sell them to close a row's gaps (dust out, fingers off the bus). */
const blank = (hp: number): ModuleDef => ({ kind: `blank-${hp}`, name: `Blank ${hp} HP`, what: "blank panel", hp, typ: { p12: 0, n12: 0, p5: 0 }, max: { p12: 0, n12: 0, p5: 0 }, depth: 2, chips: [], plays: false });

/** Every module you can put in a rack: the sound wall's twelve, then the blanks. */
export const MODULES: readonly ModuleDef[] = [
  ...PANELS.map((p): ModuleDef => ({ kind: p.id, name: p.name, what: p.what, hp: p.hp, ...draw(MODULE_CHIPS[p.id] ?? []), depth: MODULE_DEPTH, chips: MODULE_CHIPS[p.id] ?? [], plays: true })),
  blank(2), blank(4), blank(8),
];
export const moduleDef = (kind: string): ModuleDef | null => MODULES.find((m) => m.kind === kind) ?? null;

/**
 * A case: rows of 3 U, each `hp` wide, `depth` mm behind the panels, and a bus with `headers` connectors. Our own
 * sizes, as cases are sold (one row of 84 HP for a skiff, three rows of 104 for a desk), not any maker's.
 */
export interface CaseDef { id: string; name: string; rows: number; hp: number; depth: number; headers: number; psu: string }
export const CASES: readonly CaseDef[] = [
  { id: "skiff-84", name: "Skiff: 1 row of 84 HP", rows: 1, hp: 84, depth: 40, headers: 14, psu: "small" },
  { id: "case-2x84", name: "2 rows of 84 HP (the gear room's)", rows: 2, hp: 84, depth: 60, headers: 28, psu: "mid" },
  { id: "desk-3x104", name: "Desk: 3 rows of 104 HP", rows: 3, hp: 104, depth: 80, headers: 48, psu: "big" },
  { id: "wall-2x126", name: "Wall: 2 rows of 126 HP", rows: 2, hp: 126, depth: 70, headers: 40, psu: "big" },
];
export const caseDef = (id: string): CaseDef => CASES.find((c) => c.id === id) ?? CASES[0];

/** A supply, mA a rail: our own round sizes, from a DIY kit's to a big case's. */
export interface PsuDef { id: string; name: string; rails: Rails }
export const PSUS: readonly PsuDef[] = [
  { id: "tiny", name: "DIY kit: 150 / 150 mA", rails: { p12: 150, n12: 150, p5: 0 } },
  { id: "small", name: "Small: 500 / 300 mA", rails: { p12: 500, n12: 300, p5: 0 } },
  { id: "mid", name: "Mid: 1200 / 800 / 500 mA", rails: { p12: 1200, n12: 800, p5: 500 } },
  { id: "big", name: "Big: 3000 / 1500 / 1000 mA", rails: { p12: 3000, n12: 1500, p5: 1000 } },
];
export const psuDef = (id: string): PsuDef => PSUS.find((p) => p.id === id) ?? PSUS[1];
/** Plan a rail to this share of its supply at most: a fifth spare, for the switch-on surge and the next module. */
export const HEADROOM = 0.8;

const KNOB = num(0, 1);
/** A module in the rack: its id in the patch, its kind, its row (0 at the top) and its left edge in HP, its knobs. */
export const Placed = obj({
  id: str(32, { re: /^[a-z0-9-]+$/ }),
  kind: str(16, { re: /^[a-z0-9-]+$/ }),
  row: int(0, 7),
  at: int(0, 200),
  knobs: rec(KNOB, 24),
});
export type Placed = Of<typeof Placed>;
const End = arr(str(32), 2, { min: 2 });
/** A planned rack: its case, its supply, its modules and its cables (an output jack to an input jack). */
export const Rack = obj({
  case: str(24),
  psu: str(24),
  modules: arr(Placed, 96, { drop: true }),
  cables: arr(obj({ from: End, to: End }), 96, { drop: true }),
});
export type Rack = Of<typeof Rack>;

export const emptyRack = (caseId = CASES[1].id): Rack => ({ case: caseId, psu: caseDef(caseId).psu, modules: [], cables: [] });

/** A row's modules as HP spans, left to right. */
const spans = (r: Rack, row: number, skip?: string) => r.modules.filter((m) => m.row === row && m.id !== skip).map((m) => [m.at, m.at + (moduleDef(m.kind)?.hp ?? 0)] as const).sort((a, b) => a[0] - b[0]);

/** Whether `hp` fits at `at` on `row` (leaving out the module `skip`, the one being moved). */
export function fits(r: Rack, row: number, at: number, hp: number, skip?: string): boolean {
  const c = caseDef(r.case);
  return row >= 0 && row < c.rows && at >= 0 && at + hp <= c.hp && spans(r, row, skip).every(([a, b]) => at + hp <= a || at >= b);
}

/** The free spot nearest `want` (HP) on `row`, or on any row from the top when `row` is left out; null when it is full. */
export function freeSpot(r: Rack, hp: number, row?: number, want = 0, skip?: string): { row: number; at: number } | null {
  const c = caseDef(r.case), rows = row === undefined ? [...Array(c.rows).keys()] : [row];
  for (const y of rows) for (let d = 0; d <= c.hp; d++) for (const x of [want - d, want + d]) if (fits(r, y, x, hp, skip)) return { row: y, at: x };
  return null;
}

/** A new module's id: its kind and the next number free. */
export function newId(r: Rack, kind: string): string {
  for (let i = 1; ; i++) { const id = i === 1 ? kind : `${kind}-${i}`; if (!r.modules.some((m) => m.id === id)) return id; }
}

/** The knobs a kind starts with (its panel's defaults). */
export const knobsOf = (kind: string): Record<string, number> => Object.fromEntries((PANELS.find((p) => p.id === kind)?.knobs ?? []).map((k) => [k.name, k.dflt]));

/** Puts a module of `kind` in the nearest free spot: the rack with it in, or why not. */
export function addModule(r: Rack, kind: string, row?: number, at?: number): { rack: Rack; id: string } | string {
  const m = moduleDef(kind);
  if (!m) return `No module called ${kind}`;
  const spot = freeSpot(r, m.hp, row, at ?? 0);
  if (!spot) return `No ${m.hp} HP gap left${row === undefined ? " in the case" : ` on row ${row + 1}`} for ${m.name}`;
  const id = newId(r, kind);
  return { rack: { ...r, modules: [...r.modules, { id, kind, row: spot.row, at: spot.at, knobs: knobsOf(kind) }] }, id };
}

/** Takes a module out, and every cable on it. */
export const removeModule = (r: Rack, id: string): Rack => ({ ...r, modules: r.modules.filter((m) => m.id !== id), cables: r.cables.filter((c) => c.from[0] !== id && c.to[0] !== id) });

/** A jack on a module in the rack: its direction, or null when there's no such jack. */
export function jackDir(r: Rack, id: string, jack: string): "in" | "out" | null {
  const m = r.modules.find((x) => x.id === id), p = m && PANELS.find((x) => x.id === m.kind);
  return p?.jacks.find((j) => j.name === jack)?.dir ?? null;
}

/** Cables an output to an input (either order): the rack with the cable in, or why not. An input takes one cable. */
export function addCable(r: Rack, a: readonly [string, string], b: readonly [string, string]): Rack | string {
  const da = jackDir(r, a[0], a[1]), db = jackDir(r, b[0], b[1]);
  if (!da || !db) return "That jack isn't on a module in the case";
  if (da === db) return da === "out" ? "Both ends are outputs: cable an output into an input" : "Both ends are inputs: cable an output into an input";
  const [from, to] = da === "out" ? [a, b] : [b, a];
  const cables = r.cables.filter((c) => !(c.to[0] === to[0] && c.to[1] === to[1]));
  return { ...r, cables: [...cables, { from: [from[0], from[1]], to: [to[0], to[1]] }] };
}

/** Pulls the cable out of an input (or every cable off an output). */
export const unplug = (r: Rack, id: string, jack: string): Rack => ({ ...r, cables: r.cables.filter((c) => !((c.to[0] === id && c.to[1] === jack) || (c.from[0] === id && c.from[1] === jack))) });

/** What the rack draws on one rail, typical and most, against its supply. */
export interface RailUse { rail: Rail; typ: number; max: number; cap: number; share: number }
/** A rack checked: each row's HP, each rail's draw, the bus's headers, the deepest module, and what's wrong in words. */
export interface Checked {
  rows: { used: number; free: number }[];
  power: RailUse[];
  headers: { used: number; cap: number };
  depth: { deepest: number; cap: number };
  /** What would stop it working as planned. */
  problems: string[];
  /** What is fine but worth doing (a row's gaps to close). */
  tips: string[];
  /** A Q Out in the case has a cable in: it is heard. */
  playing: boolean;
}

export function check(r: Rack): Checked {
  const c = caseDef(r.case), psu = psuDef(r.psu), problems: string[] = [], tips: string[] = [];
  const rows = [...Array(c.rows).keys()].map((y) => { const used = spans(r, y).reduce((s, [a, b]) => s + b - a, 0); return { used, free: c.hp - used }; });
  for (const m of r.modules) {
    const d = moduleDef(m.kind);
    if (!d) { problems.push(`${m.id} isn't a module we know`); continue; }
    if (m.row >= c.rows) problems.push(`${d.name} is on row ${m.row + 1}, and this case has ${c.rows}`);
    else if (m.at + d.hp > c.hp) problems.push(`${d.name} runs off the end of row ${m.row + 1} (${c.hp} HP)`);
    else if (!fits(r, m.row, m.at, d.hp, m.id)) problems.push(`${d.name} overlaps another module on row ${m.row + 1}`);
    if (d.depth > c.depth) problems.push(`${d.name} is ${d.depth} mm deep, and this case is ${c.depth} mm`);
  }
  const defs = r.modules.map((m) => moduleDef(m.kind)).filter((d): d is ModuleDef => !!d);
  const power = RAILS.map((rail): RailUse => {
    const typ = defs.reduce((s, d) => s + d.typ[rail], 0), max = defs.reduce((s, d) => s + d.max[rail], 0), cap = psu.rails[rail];
    return { rail, typ: Math.round(typ * 10) / 10, max: Math.round(max * 10) / 10, cap, share: cap ? max / cap : max ? Infinity : 0 };
  });
  for (const p of power) {
    if (p.max > p.cap) problems.push(`${RAIL_NAME[p.rail]} draws up to ${p.max} mA, and the supply gives ${p.cap} mA: take a module out or pick a bigger supply`);
    else if (p.share > HEADROOM) problems.push(`${RAIL_NAME[p.rail]} draws up to ${p.max} mA, over ${Math.round(HEADROOM * 100)}% of the supply's ${p.cap} mA: leave a fifth spare for the switch-on surge`);
  }
  const powered = defs.filter((d) => d.chips.length).length;
  if (powered > c.headers) problems.push(`${powered} modules need power, and the bus has ${c.headers} headers`);
  const deepest = defs.reduce((s, d) => Math.max(s, d.depth), 0);
  for (const cb of r.cables) for (const [id, jack] of [cb.from, cb.to]) if (!jackDir(r, id, jack)) problems.push(`A cable goes to ${id} ${jack}, which isn't in the case`);
  rows.forEach((row, y) => { if (r.modules.some((m) => m.row === y) && row.free > 0) tips.push(`Row ${y + 1} has ${row.free} HP open: close it with blanks to keep dust and fingers off the bus`); });
  const outs = new Set(r.modules.filter((m) => m.kind === "out").map((m) => m.id));
  const playing = r.cables.some((cb) => outs.has(cb.to[0]));
  return { rows, power, headers: { used: powered, cap: c.headers }, depth: { deepest, cap: c.depth }, problems, tips, playing };
}

/** What the sound wall's engine plays for this rack: every playing module in it (all powered: they are in the case). */
export function toSpec(r: Rack): WallSpec {
  const mods = r.modules.filter((m) => moduleDef(m.kind)?.plays);
  const ids = new Set(mods.map((m) => m.id));
  const cables: WallCable[] = r.cables.filter((c) => ids.has(c.from[0]) && ids.has(c.to[0])).map((c) => ({ from: [c.from[0], c.from[1]], to: [c.to[0], c.to[1]] }));
  return { modules: mods.map((m) => ({ id: m.id, kind: m.kind, knobs: { ...knobsOf(m.kind), ...m.knobs } })), cables, returns: [] };
}

/** A rack as a row of a shop's list: one line a module, its HP and its most on each rail, and the totals. */
export function planCsv(r: Rack): string {
  const lines = ["module,kind,row,hp_at,hp,+12V_mA_max,-12V_mA_max,+5V_mA_max,depth_mm"];
  for (const m of r.modules) { const d = moduleDef(m.kind); if (d) lines.push([d.name, m.kind, m.row + 1, m.at, d.hp, d.max.p12, d.max.n12, d.max.p5, d.depth].join(",")); }
  const k = check(r);
  lines.push(["total", "", "", "", k.rows.reduce((s, x) => s + x.used, 0), ...k.power.map((p) => p.max), k.depth.deepest].join(","));
  return lines.join("\n") + "\n";
}

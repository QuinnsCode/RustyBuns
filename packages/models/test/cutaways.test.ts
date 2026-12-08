// Learn's cut-away models: a seed always grows the same model, every part a lesson lights is there for each kind, the
// tube's grids match its kind, and the board's layers pull apart in the order they are laminated.
import { expect, test } from "bun:test";
import * as THREE from "three";
import { type CutawayView, type DiodeKind, type TubeKind, boardStack, cost, diode, transistor, tube } from "../src/cutaways.ts";

/** Every mesh's name, place and vertices, in order: two equal fingerprints are the same model. */
function fingerprint(o: THREE.Object3D): string {
  o.updateMatrixWorld(true);
  const out: string[] = [];
  o.traverse((c) => {
    if (!(c instanceof THREE.Mesh)) return;
    const p = (c.geometry as THREE.BufferGeometry).attributes.position!;
    const e = c.matrixWorld.elements.map((x) => x.toFixed(4)).join(",");
    out.push(`${c.name}|${e}|${p.count}|${Array.from(p.array.slice(0, 30), (x) => x.toFixed(4)).join(",")}`);
  });
  return out.join("\n");
}
const VIEWS: CutawayView[] = ["whole", "cutaway", "exploded"];

test("the same seed grows the same model, in every view; the seed changes what a real part varies in", () => {
  for (const view of VIEWS) {
    expect(fingerprint(diode({ kind: "led", view, seed: 3 }).group)).toBe(fingerprint(diode({ kind: "led", view, seed: 3 }).group));
    expect(fingerprint(transistor({ die: "mosfet", view, seed: 3 }).group)).toBe(fingerprint(transistor({ die: "mosfet", view, seed: 3 }).group));
    expect(fingerprint(tube({ kind: "pentode", view, seed: 3 }).group)).toBe(fingerprint(tube({ kind: "pentode", view, seed: 3 }).group));
  }
  expect(fingerprint(boardStack({ seed: 3, explode: 0.5 }).group)).toBe(fingerprint(boardStack({ seed: 3, explode: 0.5 }).group));
  expect(fingerprint(boardStack({ seed: 3 }).group)).not.toBe(fingerprint(boardStack({ seed: 4 }).group));
  expect(fingerprint(diode({ seed: 3 }).group)).not.toBe(fingerprint(diode({ seed: 4 }).group));
});

test("each diode has the parts its lesson names, and only its own kind's", () => {
  const common = ["body", "lead-anode", "lead-cathode", "die", "n-region", "bond-anode", "bond-cathode"];
  const own: Record<DiodeKind, { has: string[]; not: string[] }> = {
    silicon: { has: ["band", "p-region"], not: ["whisker", "metal-contact", "lens"] },
    germanium: { has: ["band", "p-region", "whisker"], not: ["metal-contact", "lens"] },
    schottky: { has: ["band", "metal-contact"], not: ["p-region", "whisker", "lens"] },
    led: { has: ["lens", "cup", "bond-wire", "p-region", "cathode-flat"], not: ["band", "whisker", "metal-contact"] },
  };
  for (const kind of Object.keys(own) as DiodeKind[]) {
    for (const view of VIEWS) {
      const d = diode({ kind, view, seed: 1 });
      for (const n of [...common, ...own[kind].has]) expect(d.parts[n], `${kind} ${view} ${n}`).toBeInstanceOf(THREE.Object3D);
      for (const n of own[kind].not) expect(d.parts[n], `${kind} ${n}`).toBeUndefined();
    }
  }
  // The drops a lesson compares: germanium and Schottky clip lowest, silicon next, an LED highest.
  const drop = (kind: DiodeKind) => diode({ kind, seed: 1 }).forwardDrop;
  expect(drop("germanium")).toBeLessThan(drop("silicon"));
  expect(drop("schottky")).toBeLessThan(drop("silicon"));
  expect(drop("silicon")).toBeLessThan(drop("led"));
});

test("a BJT's layers stack collector, base, emitter with a thin base; a MOSFET's channel sits between source and drain", () => {
  const b = transistor({ seed: 1, view: "cutaway" });
  expect(b.leads).toEqual(["emitter", "collector", "base"]);
  for (const n of ["lead-emitter", "lead-base", "lead-collector", "layer-collector", "layer-base", "layer-emitter", "bond-base", "bond-emitter", "die"])
    expect(b.parts[n], n).toBeInstanceOf(THREE.Object3D);
  const size = (o: THREE.Object3D) => new THREE.Box3().setFromObject(o);
  const [c, base, e] = ["layer-collector", "layer-base", "layer-emitter"].map((n) => size(b.parts[n]!));
  expect(c!.max.y).toBeLessThanOrEqual(base!.min.y + 1e-6);
  expect(base!.max.y).toBeLessThanOrEqual(e!.min.y + 1e-6);
  expect(base!.max.y - base!.min.y).toBeLessThan((c!.max.y - c!.min.y) / 2);

  const m = transistor({ seed: 1, die: "mosfet" });
  expect(m.leads).toEqual(["source", "drain", "gate"]);
  for (const n of ["source", "drain", "gate", "oxide", "body", "channel", "lead-gate", "lead-source", "lead-drain", "package"]) expect(m.parts[n], n).toBeInstanceOf(THREE.Object3D);
  expect(m.parts["layer-base"]).toBeUndefined();
  const [s, ch, d] = ["source", "channel", "drain"].map((n) => size(m.parts[n]!));
  expect(s!.max.x).toBeLessThanOrEqual(ch!.min.x + 1e-6);
  expect(ch!.max.x).toBeLessThanOrEqual(d!.min.x + 1e-6);
  expect(size(m.parts["gate"]!).min.y).toBeGreaterThanOrEqual(size(m.parts["oxide"]!).max.y - 1e-6);
});

test("a tube's grids match its kind, and its electrodes nest cathode, grids, plate, outward", () => {
  const grids: Record<TubeKind, { units: number; pins: number; has: string[]; not: string[] }> = {
    triode: { units: 2, pins: 9, has: [], not: ["screen-grid", "suppressor-grid", "beam-plates"] },
    pentode: { units: 1, pins: 8, has: ["screen-grid", "suppressor-grid"], not: ["beam-plates"] },
    "beam-tetrode": { units: 1, pins: 8, has: ["screen-grid", "beam-plates"], not: ["suppressor-grid"] },
  };
  for (const kind of Object.keys(grids) as TubeKind[]) {
    const t = tube({ kind, seed: 2, view: "cutaway" }), g = grids[kind];
    expect(t.units.length).toBe(g.units);
    expect(t.pins).toBe(g.pins);
    expect((t.parts["pins"] as THREE.InstancedMesh).count).toBe(g.pins);
    for (const u of t.units) {
      for (const n of ["heater", "cathode", "control-grid", "plate", ...g.has]) expect(u.group.getObjectByName(n), `${kind} ${n}`).toBeInstanceOf(THREE.Object3D);
      for (const n of g.not) expect(u.group.getObjectByName(n), `${kind} ${n}`).toBeUndefined();
      const r = u.radii, order = [r.heater, r.cathode, r.grid, r.screen, r.suppressor, r.plate].filter((x): x is number => x !== undefined);
      for (let i = 1; i < order.length; i++) expect(order[i]!).toBeGreaterThan(order[i - 1]!);
    }
    for (const n of ["envelope", "getter", "getter-flash"]) expect(t.parts[n], n).toBeInstanceOf(THREE.Object3D);
  }
});

test("the board's layers pull apart in stack order, and a 4-layer board has two more copper layers", () => {
  const b = boardStack({ seed: 1 });
  const ys = () => b.layers.map((l) => l.object.position.y);
  const flat = ys();
  for (let i = 1; i < flat.length; i++) expect(flat[i]!).toBeLessThan(flat[i - 1]!);
  b.setExplode(1);
  const apart = ys();
  for (let i = 1; i < apart.length; i++) {
    expect(apart[i]!).toBeLessThan(apart[i - 1]!);
    expect(apart[i - 1]! - apart[i]!).toBeGreaterThan(flat[i - 1]! - flat[i]!);
  }
  expect(apart[0]!).toBeGreaterThan(flat[0]!);
  expect(apart.at(-1)!).toBeLessThan(flat.at(-1)!);
  // The via's plating stretches to reach both coppers.
  const via = new THREE.Box3().setFromObject(b.parts["via"]!);
  expect(via.max.y - via.min.y).toBeGreaterThan(apart[2]! - apart.at(-2)!);
  // Same as building it exploded.
  expect(fingerprint(b.group)).toBe(fingerprint(boardStack({ seed: 1, explode: 1 }).group));

  const coppers = (n: 2 | 4) => boardStack({ seed: 1, layers: n }).layers.filter((l) => l.kind === "copper").length;
  expect(coppers(2)).toBe(2);
  expect(coppers(4)).toBe(coppers(2) + 2);
  // Real thicknesses add up to the board's 1.6 mm whichever the layer count.
  for (const n of [2, 4] as const) {
    const s = boardStack({ seed: 1, layers: n }), inner = s.layers.filter((l) => l.kind === "copper" || l.kind === "core" || l.kind === "prepreg");
    expect(inner.reduce((t, l) => t + l.real, 0)).toBeCloseTo(s.thickness, 6);
  }
});

test("every model stays cheap enough to sit in a lesson's live figure", () => {
  for (const g of [diode({ kind: "led", seed: 1 }).group, transistor({ seed: 1 }).group, tube({ kind: "triode", seed: 1 }).group, tube({ kind: "pentode", seed: 1 }).group, boardStack({ seed: 1, layers: 4 }).group]) {
    const c = cost(g);
    expect(c.draws).toBeLessThan(60);
    expect(c.triangles).toBeLessThan(120_000);
  }
});

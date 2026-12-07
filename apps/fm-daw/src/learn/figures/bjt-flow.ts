// Figure `bjt-flow` (the bjt lesson's wonder): packages/models' TO-92 transistor cut open, its NPN die's layers named,
// and electrons pouring from the emitter through the thin base into the collector as the base current rises. The
// numbers are our solver's (physics-c.ts `bjtPoint`): an NPN on 9 V through 4.7 kΩ, so Ic = β·Ib until it saturates.
import * as THREE from "three";
import { transistor } from "@rustybuns/models/cutaways";
import type { MountFigure } from "./index.ts";
import { ELECTRON, figureFrame, HOLE, legendItem, note, setReadout, slider, SPARK } from "./figure-ui.ts";
import { bjtPoint, unit } from "./physics-c.ts";
import { boundsOf, electrons, stage } from "./scene3d.ts";

export const mount: MountFigure = (el, { still }) => {
  const f = figureFrame(el, "A transistor cut open: electrons flow from the emitter across the base to the collector");
  legendItem(f, SPARK, "dot", "electrons");
  legendItem(f, ELECTRON, "dot", "N-type silicon (emitter, collector)");
  legendItem(f, HOLE, "dot", "P-type silicon (the base)");
  const s = stage(f, still, "This browser can't draw 3D here. In the transistor, electrons cross from the emitter, through the thin base, to the collector; the base current sets how many.");
  const m = transistor({ die: "bjt", view: "cutaway", seed: 2 });
  let ib = 4e-6;
  const show = () => {
    const p = bjtPoint(ib);
    setReadout(f, [["Base current", unit(ib * 1e6, "µA")], ["Collector current", unit(p.ic * 1e3, "mA")], ["V_CE", unit(Math.max(0, p.vce), "V")], ["Region", p.region]]);
    flow?.setRate(p.ic / 1.9e-3);
  };
  let flow: ReturnType<typeof electrons> | null = null;
  if (s) {
    s.scene.add(m.group);
    const em = boundsOf(m.parts["layer-emitter"]!), base = boundsOf(m.parts["layer-base"]!), col = boundsOf(m.parts["layer-collector"]!);
    const die = boundsOf(m.parts["die"]!);
    flow = electrons(s.scene, 160, 0.09, SPARK, (u, lane, out) => {
      const x = em.min.x + (em.max.x - em.min.x) * lane, z = em.min.z + (em.max.z - em.min.z) * ((lane * 13) % 1);
      out.set(x, em.max.y + (col.min.y + 0.04 - em.max.y) * u, z + 0.03);
    }, 0.5);
    s.tag("Emitter (N)", ELECTRON, new THREE.Vector3(em.min.x - 0.1, em.max.y + 0.08, em.max.z));
    s.tag("Base (P), thin", HOLE, new THREE.Vector3(base.max.x - 0.25, base.max.y, base.max.z));
    s.tag("Collector (N)", ELECTRON, new THREE.Vector3(col.max.x - 0.3, col.min.y + 0.12, col.max.z));
    s.frame(die.expandByScalar(0.35), new THREE.Vector3(0.3, 0.45, 1));
    s.loop((dt) => flow?.step(dt));
  }
  slider(f, { label: "Base current", min: 0, max: 20, step: 0.5, value: ib * 1e6, show: (v) => `${v} µA`, onInput: (v) => { ib = v * 1e-6; show(); } });
  note(f, "Our solver's NPN: β = 200, on 9 V through 4.7 kΩ. Past about 9.4 µA the transistor saturates and the collector current stops rising. Simplification: about 1 in 200 electrons recombines in the base (that is the base current); those are not drawn. The die is drawn about 4 times its real size.");
  show();
  return f.dispose;
};

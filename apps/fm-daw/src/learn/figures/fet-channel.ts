// Figure `fet-channel` (the fet lesson's wonder): packages/models' transistor with its N-channel MOSFET die, cut open.
// As the gate voltage passes the 2 V threshold the channel under the oxide lights up and electrons run from source to
// drain; the drain current follows the lesson's square law (physics-c.ts `mosfetId`, V_DS = 5 V).
import * as THREE from "three";
import { transistor } from "@rustybuns/models/cutaways";
import type { MountFigure } from "./index.ts";
import { ELECTRON, figureFrame, HOLE, legendItem, note, setReadout, slider, SPARK } from "./figure-ui.ts";
import { mosfetId, unit } from "./physics-c.ts";
import { boundsOf, electrons, stage } from "./scene3d.ts";

const VDS = 5, VT = 2;

export const mount: MountFigure = (el, { still }) => {
  const f = figureFrame(el, "A MOSFET cut open: a gate voltage makes a channel of electrons from source to drain");
  legendItem(f, SPARK, "dot", "electrons");
  legendItem(f, ELECTRON, "dot", "N-type silicon (source, drain, channel)");
  legendItem(f, HOLE, "dot", "P-type silicon (the body)");
  const s = stage(f, still, "This browser can't draw 3D here. Above the 2 V threshold, the gate's field pulls electrons into a thin channel under the oxide, from source to drain.");
  const m = transistor({ die: "mosfet", view: "cutaway", seed: 2 });
  const ch = m.parts["channel"];
  const chMat = ch instanceof THREE.Mesh && ch.material instanceof THREE.MeshStandardMaterial ? ch.material : null;
  let vgs = 3, flow: ReturnType<typeof electrons> | null = null;
  const show = () => {
    const id = mosfetId(vgs, VDS), on = Math.min(1, Math.max(0, (vgs - VT) / 2.5));
    setReadout(f, [["V_GS", unit(vgs, "V")], ["V_DS", unit(VDS, "V")], ["Drain current", unit(id * 1e3, "mA")], ["Gate current", "≈ 0"], ["Channel", vgs > VT ? "on" : "off (below threshold)"]]);
    if (chMat) { chMat.opacity = 0.08 + 0.85 * on; chMat.emissive.set(ELECTRON); chMat.emissiveIntensity = 0.6 * on; }
    flow?.setRate(id / 9e-3);
  };
  if (s) {
    s.scene.add(m.group);
    const src = boundsOf(m.parts["source"]!), dr = boundsOf(m.parts["drain"]!), c = boundsOf(ch!), die = boundsOf(m.parts["die"]!);
    flow = electrons(s.scene, 140, 0.08, SPARK, (u, lane, out) => {
      const z = c.min.z + (c.max.z - c.min.z) * lane;
      out.set(src.min.x + 0.1 + (dr.max.x - 0.1 - src.min.x - 0.1) * u, c.max.y + 0.015, z);
    }, 0.45);
    s.tag("Source (N+)", ELECTRON, new THREE.Vector3((src.min.x + src.max.x) / 2, src.min.y, src.max.z));
    s.tag("Drain (N+)", ELECTRON, new THREE.Vector3((dr.min.x + dr.max.x) / 2, dr.min.y, dr.max.z));
    s.tag("Gate, on oxide", "#d8dde2", new THREE.Vector3(0, boundsOf(m.parts["gate"]!).max.y + 0.08, c.max.z));
    s.tag("Body (P)", HOLE, new THREE.Vector3(0, die.min.y + 0.08, die.max.z));
    s.frame(die.expandByScalar(0.3), new THREE.Vector3(0.25, 0.4, 1));
    s.loop((dt) => flow?.step(dt));
  }
  slider(f, { label: "Gate voltage", min: 0, max: 5, step: 0.05, value: vgs, show: (v) => `${v.toFixed(2)} V`, onInput: (v) => { vgs = v; show(); } });
  note(f, "The lesson's part: threshold 2 V, k = 2 mA/V², drain at 5 V (saturation up to V_GS = 7 V). Simplification: below threshold a tiny leakage still flows; it is taken as zero. The die is drawn about 4 times its real size.");
  show();
  return f.dispose;
};

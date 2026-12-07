// Figure `tube-emission` (the tube lesson's wonder): packages/models' dual triode cut open. The heater warms the
// cathode; electrons boil off into a cloud (space charge) and the grid voltage sets how many fly on to the plate. The
// plate current is our solver's 12AX7 at 250 V (physics-c.ts `triodeCurrent`), capped by what a cathode at that heat
// can give (`emission`). Cut the heater and the cathode cools, and the flow stops.
import * as THREE from "three";
import { tube } from "@rustybuns/models/cutaways";
import type { MountFigure } from "./index.ts";
import { figureFrame, HOLE, legendItem, note, setReadout, slider, SPARK } from "./figure-ui.ts";
import { emission, triodeCurrent, unit } from "./physics-c.ts";
import { boundsOf, electrons, stage } from "./scene3d.ts";

/** The cathode's temperature with `vh` volts on its 6.3 V heater, K. Simplification: a smooth guess, not a measured curve. */
const kelvinAt = (vh: number) => 300 + 750 * Math.sqrt(Math.max(0, vh) / 6.3);

export const mount: MountFigure = (el, { still }) => {
  const f = figureFrame(el, "A vacuum tube cut open: electrons boil off the hot cathode, past the grid, to the plate");
  legendItem(f, SPARK, "dot", "electrons");
  legendItem(f, HOLE, "dot", "the heater's glow");
  const s = stage(f, still, "This browser can't draw 3D here. In the tube, the heated cathode gives off electrons; the grid's voltage sets how many fly on to the plate.");
  const m = tube({ kind: "triode", view: "cutaway", seed: 4 });
  const unitOne = m.units[0]!;
  let vg = -2, vh = 6.3, kelvin = still ? kelvinAt(vh) : 300;
  const plate = new Map<number, number>();
  const ipOf = (g: number) => { let i = plate.get(g); if (i === undefined) { i = triodeCurrent(g); plate.set(g, i); } return i; };
  let flow: ReturnType<typeof electrons> | null = null, cloud: ReturnType<typeof electrons> | null = null;
  const glow: THREE.MeshStandardMaterial[] = [];
  m.parts["heater"]?.traverse((o) => { if (o instanceof THREE.Mesh && o.material instanceof THREE.MeshStandardMaterial) glow.push(o.material); });
  m.parts["cathode"]?.traverse((o) => { if (o instanceof THREE.Mesh && o.material instanceof THREE.MeshStandardMaterial) glow.push(o.material); });
  const show = () => {
    const space = ipOf(vg), cap = emission(kelvin), ip = Math.min(space, cap);
    setReadout(f, [["Heater", unit(vh, "V")], ["Cathode", `${Math.round(kelvin)} K`], ["Grid", unit(vg, "V")], ["Plate current", unit(ip * 1e3, "mA")],
      ["Set by", cap < space ? "the cathode's heat" : "space charge and the grid"]]);
    flow?.setRate(ip / 3.4e-3);
    cloud?.setRate(Math.min(1, cap / 3e-3));
    const hot = Math.max(0, (kelvin - 600) / 450);
    for (const g of glow) { g.emissive.set(HOLE); g.emissiveIntensity = 1.4 * hot; }
  };
  if (s) {
    s.scene.add(m.group);
    const u = boundsOf(unitOne.group), cat = boundsOf(m.parts["cathode"]!), { axis, radii } = unitOne;
    const at = (r: number, lane: number, out: THREE.Vector3) => {
      const a = lane * Math.PI * 2, y = cat.min.y + (cat.max.y - cat.min.y) * ((lane * 37) % 1);
      out.set(axis.x + Math.cos(a) * r, y, axis.z + Math.sin(a) * r);
    };
    flow = electrons(s.scene, 220, 0.45, SPARK, (t, lane, out) => at(radii.cathode + (radii.plate - radii.cathode) * t, lane, out), 0.9);
    cloud = electrons(s.scene, 160, 0.4, SPARK, (t, lane, out) => at(radii.cathode + (radii.grid - radii.cathode) * 0.7 * Math.sin(Math.PI * t), lane, out), 0.7);
    s.tag("Plate", "#d8dde2", new THREE.Vector3(axis.x + radii.plate, u.max.y - 2, axis.z + radii.plate));
    // the grid named halfway down its coil: at the cathode's top a narrow screen drew it on the plate's name
    s.tag("Grid", "#d8dde2", new THREE.Vector3(axis.x, cat.min.y + (cat.max.y - cat.min.y) * 0.55, axis.z + radii.grid + 1));
    s.tag("Cathode", HOLE, new THREE.Vector3(axis.x - radii.plate * 0.4, cat.min.y + 2, axis.z + radii.cathode + 1));
    s.frame(u.expandByScalar(1), new THREE.Vector3(0.35, 0.3, 1));
    s.loop((dt) => {
      const target = kelvinAt(vh), was = Math.round(kelvin);
      kelvin += (target - kelvin) * Math.min(1, dt / 3);
      if (Math.round(kelvin) !== was) show();
      flow?.step(dt); cloud?.step(dt);
    });
  }
  slider(f, { label: "Grid voltage", min: -4, max: 0, step: 0.1, value: vg, show: (v) => `${v.toFixed(1)} V`, onInput: (v) => { vg = Math.round(v * 10) / 10; show(); } });
  slider(f, { label: "Heater", min: 0, max: 6.3, step: 0.1, value: vh, show: (v) => `${v.toFixed(1)} V`, onInput: (v) => { vh = v; if (still) kelvin = kelvinAt(v); show(); } });
  note(f, "Our solver's 12AX7 half with 250 V on the plate. Simplifications: the cathode warms in about 3 s here (a real one takes 10 s or more), its temperature for each heater voltage is a smooth guess, and the electrons are far fewer and slower than the real ones.");
  show();
  return f.dispose;
};

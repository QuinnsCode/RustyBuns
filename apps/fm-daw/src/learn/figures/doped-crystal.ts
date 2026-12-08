// The doping lesson's wonder: silicon with one phosphorus atom (its spare electron wanders off: N type) or one boron
// atom (a bond one electron short: a hole that hops from bond to bond as neighbours' electrons fill it: P type). The
// temperature slider sets how often the carrier is free, from the real share of dopants that let go at 10¹⁶ per cm³
// (`ionised`). The crystal is packages/models' `siliconCrystal`. Simplification: a real donor holds its electron in an
// orbit a few nanometres wide, larger than this whole block, so "held" is drawn as staying close to its dopant.
import * as THREE from "three";
import { siliconCrystal, type CrystalModel, type Dopant } from "@rustybuns/models/atoms";
import { choice, ELECTRON, figureFrame, frameLoop, HOLE, legendItem, setReadout, slider } from "./figure-ui.ts";
import type { MountFigure } from "./index.ts";
import { DOPANTS, intrinsic, ionised, sciText } from "./physics-maths.ts";
import { freeAll, noWebgl, stage3d } from "./stage3d.ts";

const DOPING = 1e16;
/** The dopant atom, apart from both carriers: a pale gold. */
const DOPANT = "#e3c27a";
let seed = 9;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

export const mount: MountFigure = (el, { still }) => {
  const f = figureFrame(el, "Doped silicon: a phosphorus atom's spare electron, or a boron atom's hole");
  const stage = stage3d(f, "A block of silicon with one dopant atom; its free carrier moves through the crystal", 28, (w) => Math.min(Math.max(w * 0.62, 240), 440));
  legendItem(f, "#50565e", "dot", "silicon atom (4 valence electrons)");
  legendItem(f, "#e3c27a", "dot", "dopant atom: phosphorus (5) or boron (3)");
  legendItem(f, ELECTRON, "dot", "electron (−): phosphorus's spare one");
  legendItem(f, HOLE, "dot", "hole (+): boron's missing bond electron");
  if (!stage) {
    noWebgl(f, "Phosphorus has 5 valence electrons: 4 bond, 1 is spare and wanders (N type). Boron has 3: one bond is short an electron, and that hole moves as neighbours' electrons hop in (P type).");
    return f.dispose;
  }
  let kind: Dopant = "P", kelvin = 300, crystal: CrystalModel | null = null, home = new THREE.Vector3(), free = true, clock = 0, hop = 0, bond = 0;
  const mids: THREE.Vector3[] = [], next: number[][] = [];
  const carrier = new THREE.Mesh(new THREE.SphereGeometry(0.5, 16, 12), new THREE.MeshStandardMaterial({ color: ELECTRON, emissive: ELECTRON, emissiveIntensity: 0.6 }));
  const vel = new THREE.Vector3(1, 0.4, -0.6).normalize().multiplyScalar(2.4);
  stage.scene.add(carrier);
  const build = () => {
    if (crystal) { stage.scene.remove(crystal.group); freeAll(crystal.group); }
    crystal = siliconCrystal({ cells: 2, seed: 4, dopants: [{ kind }] });
    stage.scene.add(crystal.group);
    for (const name of ["free-electrons", "holes"]) { const o = crystal.group.getObjectByName(name); if (o) o.visible = false; }
    const ion = crystal.group.getObjectByName(kind === "P" ? "atoms-p" : "atoms-b");
    if (ion instanceof THREE.Mesh && ion.material instanceof THREE.MeshStandardMaterial) ion.material.color.set(DOPANT);
    const sites = crystal.sites, c = crystal;
    mids.length = 0; next.length = 0;
    c.bonds.forEach(([a, b]) => mids.push(sites[a]!.position.clone().add(sites[b]!.position).multiplyScalar(0.5)));
    c.bonds.forEach(([a, b], i) => next.push(c.bonds.flatMap(([p, q], j) => (j !== i && (p === a || p === b || q === a || q === b) ? [j] : []))));
    home = (kind === "P" ? c.electrons[0] : c.holes[0])?.clone() ?? new THREE.Vector3();
    bond = Math.max(0, mids.findIndex((m) => m.distanceTo(home) < 0.01));
    const col = kind === "P" ? ELECTRON : HOLE;
    carrier.material.color.set(col);
    carrier.material.emissive.set(col);
    carrier.position.copy(home);
    read();
  };
  const read = () => {
    const x = ionised(kind, DOPING, kelvin), major = x * DOPING, ni = intrinsic("si", kelvin);
    setReadout(f, [
      ["Dopant", `${DOPANTS[kind].name}, ${sciText(DOPING, 0)} per cm³ (${kind === "P" ? "N" : "P"} type)`],
      ["Let go", `${(x * 100).toFixed(x > 0.995 ? 1 : 0)}% of the dopant atoms`],
      [kind === "P" ? "Free electrons, n" : "Holes, p", `${sciText(major)} per cm³`],
      [kind === "P" ? "Holes, p = n_i² / n" : "Electrons, n = n_i² / p", `${sciText((ni * ni) / major)} per cm³`],
    ]);
    stage.render();
  };
  choice(f, "Dopant", [{ id: "P", words: "Phosphorus (N)" }, { id: "B", words: "Boron (P)" }] as const, kind, (id) => { kind = id; build(); });
  slider(f, { label: "Temperature", min: 20, max: 450, step: 5, value: kelvin, show: (v) => `${v} K (${Math.round(v - 273)} °C)`, onInput: (v) => { kelvin = v; read(); } });
  build();
  if (still) carrier.position.copy(kind === "P" ? home.clone().add(new THREE.Vector3(2.5, 1.5, -1)) : mids[next[bond]?.[0] ?? bond]!);
  frameLoop(f, still, (dt) => {
    stage.turn.yaw += dt * 0.15;
    clock -= dt;
    if (clock < 0) { free = rnd() < ionised(kind, DOPING, kelvin); clock = 1.2; }
    if (kind === "P") {
      if (free) {
        carrier.position.addScaledVector(vel, dt);
        vel.add(new THREE.Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).multiplyScalar(dt * 8)).clampLength(1.6, 3);
        const half = 5.4;
        for (const k of ["x", "y", "z"] as const) if (Math.abs(carrier.position[k]) > half) vel[k] = -Math.sign(carrier.position[k]) * Math.abs(vel[k]);
      } else carrier.position.lerp(home, Math.min(1, dt * 3));
    } else {
      hop -= dt;
      if (hop < 0) {
        const ways = next[bond] ?? [];
        if (free && ways.length) bond = ways[Math.floor(rnd() * ways.length)]!;
        else if (!free) bond = Math.max(0, mids.findIndex((m) => m.distanceTo(home) < 0.01));
        hop = 0.45 + rnd() * 0.4;
      }
      carrier.position.lerp(mids[bond] ?? home, Math.min(1, dt * 10));
    }
    stage.render();
  });
  stage.render();
  el.dataset.figure = "on";
  return f.dispose;
};

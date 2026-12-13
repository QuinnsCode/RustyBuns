// The silicon lesson's wonder: the diamond lattice, each atom bonded to four, turning in the hand. Warm it and bonds
// break: each break frees an electron (teal) that wanders and leaves a hole (gold) that hops from bond to bond. The
// crystal is packages/models' `siliconCrystal`; how many pairs show grows with the real n_i, but far more than the
// real share (one atom in about 5 × 10¹² at 300 K), so the picture says so.
import * as THREE from "three";
import { siliconCrystal, type CrystalModel } from "@rustybuns/models/atoms";
import { choice, ELECTRON, figureFrame, frameLoop, HOLE, legendItem, setReadout, slider } from "./figure-ui.ts";
import type { MountFigure } from "./index.ts";
import { intrinsic, kT, sciText, SI_ATOMS, type Semi } from "./physics-maths.ts";
import { freeAll, noWebgl, stage3d } from "./stage3d.ts";

const LATTICE: Record<Semi, number> = { si: 5.431, ge: 5.658 };
const NAME: Record<Semi, string> = { si: "silicon", ge: "germanium" };

/** How many pairs to draw for a carrier density: about 2 per tenfold rise over silicon at 250 K, at most 10. */
const pairsDrawn = (ni: number) => Math.max(0, Math.min(10, Math.round(2 * Math.log10(ni / 1e8))));

let seed = 5;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

export const mount: MountFigure = (el, { still }) => {
  const f = figureFrame(el, "The silicon crystal, and electron-hole pairs made by heat");
  const stage = stage3d(f, "Silicon's diamond lattice: each atom bonded to four neighbours; warm it and a few bonds break into an electron and a hole", 28, (w) => Math.min(Math.max(w * 0.62, 240), 440));
  legendItem(f, "#50565e", "dot", "silicon atom (4 valence electrons)");
  legendItem(f, ELECTRON, "dot", "free electron (−)");
  legendItem(f, HOLE, "dot", "hole (+): a bond missing one electron");
  if (!stage) {
    noWebgl(f, "Silicon's atoms sit in a diamond lattice, each bonded to four others 0.235 nm away. Heat breaks a few bonds, each into a free electron and a hole.");
    return f.dispose;
  }
  let semi: Semi = "si", kelvin = 300, crystal: CrystalModel | null = null;
  const mids: THREE.Vector3[] = [], next: number[][] = [];
  const eGeo = new THREE.SphereGeometry(0.42, 16, 12), hGeo = new THREE.SphereGeometry(0.5, 16, 12);
  const eMat = new THREE.MeshStandardMaterial({ color: ELECTRON, emissive: ELECTRON, emissiveIntensity: 0.6 });
  const hMat = new THREE.MeshStandardMaterial({ color: HOLE, emissive: HOLE, emissiveIntensity: 0.4, transparent: true, opacity: 0.85 });
  const carriers = new THREE.Group();
  stage.scene.add(carriers);
  type Pair = { e: THREE.Mesh; h: THREE.Mesh; bond: number; vel: THREE.Vector3; hop: number };
  let pairs: Pair[] = [], half = 5;
  const build = () => {
    if (crystal) { stage.scene.remove(crystal.group); freeAll(crystal.group); }
    crystal = siliconCrystal({ cells: 2, seed: 3, a: LATTICE[semi], bondElectrons: true });
    stage.scene.add(crystal.group);
    half = LATTICE[semi];
    mids.length = 0; next.length = 0;
    const sites = crystal.sites;
    crystal.bonds.forEach(([a, b]) => mids.push(sites[a]!.position.clone().add(sites[b]!.position).multiplyScalar(0.5)));
    crystal.bonds.forEach(([a, b], i) => next.push(crystal!.bonds.flatMap(([c, d], j) => (j !== i && (c === a || c === b || d === a || d === b) ? [j] : []))));
    setPairs(true);
  };
  const setPairs = (fresh = false) => {
    const want = pairsDrawn(intrinsic(semi, kelvin));
    if (fresh) { for (const p of pairs) carriers.remove(p.e, p.h); pairs = []; }
    while (pairs.length > want) { const p = pairs.pop()!; carriers.remove(p.e, p.h); }
    while (pairs.length < want && mids.length) {
      const bond = Math.floor(rnd() * mids.length), e = new THREE.Mesh(eGeo, eMat), h = new THREE.Mesh(hGeo, hMat);
      e.position.copy(mids[bond]!); h.position.copy(mids[bond]!);
      carriers.add(e, h);
      pairs.push({ e, h, bond, vel: new THREE.Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize().multiplyScalar(2.2), hop: rnd() });
    }
    const ni = intrinsic(semi, kelvin);
    setReadout(f, [
      ["Crystal", `${NAME[semi]}, a = ${(LATTICE[semi] / 10).toFixed(3)} nm`],
      ["kT", `${(kT(kelvin) * 1000).toFixed(1)} meV`],
      ["Free electrons, n_i", `${sciText(ni)} per cm³`],
      ["One atom in", `${sciText(SI_ATOMS / ni)} has lost one (pairs drawn far more often)`],
    ]);
    stage.render();
  };
  choice(f, "Crystal", [{ id: "si", words: "Silicon" }, { id: "ge", words: "Germanium" }] as const, semi, (id) => { semi = id; build(); });
  slider(f, { label: "Temperature", min: 250, max: 450, step: 5, value: kelvin, show: (v) => `${v} K (${Math.round(v - 273)} °C)`, onInput: (v) => { kelvin = v; setPairs(); } });
  build();
  if (still) for (const p of pairs) p.e.position.addScaledVector(p.vel, 1.2);
  frameLoop(f, still, (dt) => {
    stage.turn.yaw += dt * 0.15;
    for (const p of pairs) {
      p.e.position.addScaledVector(p.vel, dt);
      p.vel.add(new THREE.Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).multiplyScalar(dt * 8)).clampLength(1.5, 3);
      for (const k of ["x", "y", "z"] as const) if (Math.abs(p.e.position[k]) > half) p.vel[k] = -Math.sign(p.e.position[k]) * Math.abs(p.vel[k]);
      p.hop -= dt;
      if (p.hop < 0) {
        const ways = next[p.bond] ?? [];
        if (ways.length) p.bond = ways[Math.floor(rnd() * ways.length)]!;
        p.h.position.copy(mids[p.bond]!);
        p.hop = 0.5 + rnd() * 0.6;
      }
    }
    stage.render();
  });
  stage.render();
  el.dataset.figure = "on";
  return f.dispose;
};

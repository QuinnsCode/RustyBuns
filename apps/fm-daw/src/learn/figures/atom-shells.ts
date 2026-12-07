// The atoms lesson's wonder: pick an element and grow its electron cloud shell by shell, from the nucleus out. The
// cloud is packages/models' `atom` (probability clouds from hydrogen-like orbitals); the outer, valence shell is teal.
import { atom, type AtomModel, type ElementSymbol } from "@rustybuns/models/atoms";
import { choice, dataPick, ELECTRON, figureFrame, frameLoop, HOLE, legendItem, setReadout, slider } from "./figure-ui.ts";
import type { MountFigure } from "./index.ts";
import { freeAll, noWebgl, stage3d } from "./stage3d.ts";

const PICK = ["H", "B", "C", "Si", "P", "Ge"] as const satisfies readonly ElementSymbol[];
const SHELL_SAND = "#d8c3a5";

export const mount: MountFigure = (el, { still }) => {
  const f = figureFrame(el, "An atom's electron cloud, grown shell by shell");
  let symbol: ElementSymbol = dataPick(el, "element", PICK) ?? "Si";
  const stage = stage3d(f, "An atom's nucleus and the probability cloud of its electrons, one shell at a time", 6, (w) => Math.min(Math.max(w * 0.62, 240), 440));
  legendItem(f, HOLE, "dot", "nucleus: protons (+) and neutrons (drawn 10 000 times too big)");
  legendItem(f, SHELL_SAND, "dot", "inner shells' electrons (−)");
  legendItem(f, ELECTRON, "dot", "valence (outer shell) electrons (−)");
  if (!stage) {
    noWebgl(f, "Silicon: 14 electrons in three shells, 2 then 8 then 4. The 4 in the outer shell are its valence electrons.");
    return f.dispose;
  }
  let model: AtomModel | null = null, shown = 99;
  const shellCount = () => model?.shells.length ?? 0;
  const show = () => {
    if (!model) return;
    model.shells.forEach((s) => { s.points.visible = s.n <= shown; });
    const out = model.shells.filter((s) => s.n <= shown), last = model.shells[model.shells.length - 1]!;
    setReadout(f, [
      ["Element", `${model.element.name} (${model.element.symbol}), Z = ${model.protons}`],
      ["Electrons by shell", model.shells.map((s) => s.electrons).join(", ")],
      ["Valence electrons", String(last.electrons)],
      ["Outer shell drawn", out.length ? `n = ${out[out.length - 1]!.n}, mean radius ${(out[out.length - 1]!.radius / 10).toFixed(3)} nm` : "none yet"],
    ]);
    stage.render();
  };
  let shellInput: HTMLInputElement | null = null;
  const build = () => {
    if (model) { stage.scene.remove(model.group); freeAll(model.group); }
    model = atom({ element: symbol, seed: 7, pointsPerElectron: 500, pointSize: 0.05 });
    stage.scene.add(model.group);
    const r = Math.max(...model.shells.map((s) => s.radius));
    stage.turn.distance = Math.max(1.6, r * 4.2);
    stage.camera.far = stage.turn.distance * 20;
    stage.camera.updateProjectionMatrix();
    const count = model.shells.length;
    if (shellInput) { shellInput.max = String(count); shellInput.value = String(count); shellInput.dispatchEvent(new Event("input")); }
    shown = count;
    show();
  };
  choice(f, "Element", PICK.map((id) => ({ id, words: id })), symbol, (id) => { symbol = id; build(); });
  build();
  shellInput = slider(f, {
    label: "Shells shown", min: 1, max: shown, step: 1, value: shown,
    show: (v) => `${v} of ${shellCount()}`,
    onInput: (v) => { shown = v; show(); },
  });
  frameLoop(f, still, (dt) => { stage.turn.yaw += dt * 0.25; stage.render(); });
  el.dataset.figure = "on";
  return f.dispose;
};

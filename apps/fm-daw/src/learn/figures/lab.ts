// The frame the physics C figures (bjt-flow, fet-channel, tube-emission, clip-compare) share: a picture, a legend, a
// readout and real range inputs under it, and one dispose that undoes it all. No three.js here, so the 2D figure
// stays light. Fold onto figure-ui.ts once #7395 is on main (#7381).
const CSS = `
.lfl { display: grid; gap: 10px; padding: 12px; border-radius: 14px; background: var(--qs-panel, #191c1f); box-shadow: inset 0 0 0 1px var(--qs-line, #2a2f33); min-width: 0; font-size: 14px; }
.lfl-pic { position: relative; height: clamp(240px, 56vw, 440px); border-radius: 10px; overflow: hidden; background: #0b0e14; }
.lfl-pic canvas { position: absolute; inset: 0; display: block; width: 100%; height: 100%; }
.lfl-tag { position: absolute; transform: translate(-50%, -50%); pointer-events: none; font-weight: 700; font-size: 12px; white-space: nowrap; text-shadow: 0 1px 4px #000; }
.lfl-legend { display: flex; flex-wrap: wrap; gap: 4px 14px; margin: 0; padding: 0; list-style: none; font-size: 13px; color: var(--qs-soft, #99a2a7); }
.lfl-legend li { display: flex; align-items: center; gap: 6px; }
.lfl-legend i { width: 10px; height: 10px; border-radius: 50%; display: inline-block; }
.lfl-read { display: flex; flex-wrap: wrap; gap: 2px 16px; font-weight: 600; font-size: 13px; font-variant-numeric: tabular-nums; }
.lfl-read b { font-weight: 400; color: var(--qs-soft, #99a2a7); margin-right: 4px; }
.lfl-row { display: grid; grid-template-columns: minmax(96px, max-content) minmax(0, 1fr) minmax(76px, max-content); gap: 10px; align-items: center; }
.lfl-row label { font-weight: 600; font-size: 13px; }
.lfl-row output { text-align: right; font-size: 13px; font-variant-numeric: tabular-nums; }
.lfl-row input { width: 100%; min-width: 0; height: 32px; accent-color: var(--qs-main, #b5774a); }
.lfl-note { margin: 0; font-size: 12px; color: var(--qs-soft, #99a2a7); }
@media (max-width: 420px) { .lfl { padding: 10px; } .lfl-row { grid-template-columns: minmax(0, 1fr) max-content; } .lfl-row input { grid-column: 1 / -1; grid-row: 2; } }
`;

/** Electrons and negative charge are teal, holes and positive charge clay: the models' colours (LEARN_COLORS). */
export const TEAL = "#2fb79c", CLAY = "#b5774a";
/** Electrons as dots: a lighter teal, so they read over the teal N-type silicon they cross. */
export const SPARK = "#a6f7e3";

export interface Lab {
  root: HTMLElement;
  pic: HTMLElement;
  legend: (items: readonly [color: string, words: string][]) => void;
  read: (pairs: readonly [name: string, value: string][]) => void;
  slider: (o: { label: string; min: number; max: number; step: number; value: number; show: (v: number) => string; onInput: (v: number) => void }) => HTMLInputElement;
  note: (text: string) => void;
  onDispose: (fn: () => void) => void;
  dispose: () => void;
}

let ids = 0;

/** The frame, inside `el`, named `name` for a screen reader. */
export function lab(el: HTMLElement, name: string): Lab {
  const root = document.createElement("figure"), style = document.createElement("style");
  root.className = "lf lfl";
  root.style.margin = "0";
  root.setAttribute("aria-label", name);
  style.textContent = CSS;
  const pic = document.createElement("div"), legend = document.createElement("ul"), readout = document.createElement("div"), controls = document.createElement("div");
  pic.className = "lfl-pic";
  legend.className = "lfl-legend";
  readout.className = "lfl-read";
  readout.setAttribute("aria-live", "polite");
  controls.style.cssText = "display:grid;gap:8px";
  root.append(style, pic, legend, readout, controls);
  el.append(root);
  const undo: (() => void)[] = [];
  return {
    root, pic,
    legend: (items) => legend.replaceChildren(...items.map(([color, words]) => {
      const li = document.createElement("li"), dot = document.createElement("i");
      dot.style.background = color;
      li.append(dot, words);
      return li;
    })),
    read: (pairs) => readout.replaceChildren(...pairs.map(([k, v]) => {
      const s = document.createElement("span"), b = document.createElement("b");
      b.textContent = k;
      s.append(b, v);
      return s;
    })),
    slider: (o) => {
      const row = document.createElement("div"), label = document.createElement("label"), input = document.createElement("input"), out = document.createElement("output");
      row.className = "lfl-row";
      input.type = "range";
      input.id = `lfl-${++ids}`;
      label.htmlFor = input.id;
      label.textContent = o.label;
      Object.assign(input, { min: String(o.min), max: String(o.max), step: String(o.step), value: String(o.value) });
      const show = () => { const t = o.show(Number(input.value)); out.textContent = t; input.setAttribute("aria-valuetext", t); };
      const on = () => { show(); o.onInput(Number(input.value)); };
      input.addEventListener("input", on);
      undo.push(() => input.removeEventListener("input", on));
      show();
      row.append(label, input, out);
      controls.append(row);
      return input;
    },
    note: (text) => { const p = document.createElement("p"); p.className = "lfl-note"; p.textContent = text; root.append(p); },
    onDispose: (fn) => { undo.push(fn); },
    dispose: () => { for (const fn of undo.splice(0).reverse()) fn(); root.remove(); },
  };
}

/** A number with its unit, to `digits` significant figures. */
export const unit = (x: number, u: string, digits = 3) => `${Number(x.toPrecision(digits))} ${u}`;

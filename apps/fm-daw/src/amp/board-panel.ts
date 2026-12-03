// Q Amp's Board panel: the board's size and supply, the pedals on it and in the case, its four limits (space,
// power, patch leads, cable tone) with a short reason when one is hit, Auto route and why, and the Feedback loop
// box's knob with what its limiter does. What it all means is board-plan.ts; the page hands this a view to show.
import { BOARDS, SUPPLIES, type Kit, type Limit } from "./board-plan.ts";
import { icon } from "./icons.ts";
import { h } from "./dom.ts";
import { knob } from "./knob.ts";

export interface BoardPanelView {
  kit: Kit;
  on: { id: string; name: string; lit: boolean }[];
  inCase: { id: string; name: string }[];
  limits: Limit[];
  /** Auto route's lines, from the last time it ran (cleared by the next change by hand). */
  routed: string[];
  /** What the Feedback loop box is doing: off, feeding back with the limiter on, or why it can't. */
  loop: string;
  /** Why the last pedal put on was turned away, or "". */
  refused: string;
}

export interface BoardPanelActions {
  size(id: string): void;
  supply(id: string): void;
  put(id: string): void;
  take(id: string): void;
  auto(): void;
  feedback(v: number): void;
}

const button = (cls: string, label: string, title: string, click: () => void, ...kids: (Node | string)[]) => {
  const b = h("button", cls, ...kids, label);
  b.type = "button";
  b.title = title;
  b.addEventListener("click", click);
  return b;
};

export function boardPanel(act: BoardPanelActions, feedback: number) {
  const el = h("section", "board-plan");
  el.setAttribute("aria-label", "Board: size, power, leads and routing");
  const sizes = h("div", "plan-pills", ...BOARDS.map((b) => {
    const p = button("pill", b.name, `${b.name} board: ${b.rows > 1 ? `${b.rows} rows of ` : ""}${b.width} cm, ${b.leads} patch leads`, () => act.size(b.id));
    p.dataset.id = b.id;
    return p;
  }));
  const supplies = h("div", "plan-pills", ...SUPPLIES.map((s) => {
    const p = button("pill", s.name, `${s.name}: ${s.outlets.length} outlets${s.isolated ? ", each isolated" : ", sharing one ground"}`, () => act.supply(s.id));
    p.dataset.id = s.id;
    return p;
  }));
  const auto = button("pill auto", "Auto route", "Cable the board in a sensible order: filters, fuzz, drive, modulation in front of the amp; chorus, echo and reverb in its loop", () => act.auto(), icon("workflow", 16));
  const head = h("div", "plan-head", h("h2", "", "Board"), sizes, supplies, auto);
  const onList = h("ul", "plan-on");
  onList.setAttribute("aria-label", "Pedals on the board");
  const caseList = h("ul", "plan-case");
  caseList.setAttribute("aria-label", "Pedals in the case");
  const limitList = h("ul", "plan-limits");
  const refused = h("p", "plan-refused");
  const routed = h("ol", "plan-routed");
  routed.setAttribute("aria-label", "Why Auto route put each pedal there");
  const fb = knob("Feedback", feedback, 3, (v) => act.feedback(v), "small");
  const loopNote = h("p", "plan-loop-note");
  const loop = h("div", "plan-loop", icon("repeat", 18), fb.el, loopNote);
  loop.title = "The Feedback loop box in the patch: cable its Send through pedals and back into its Return, and this much of the Return goes round again";
  el.append(head, refused, h("div", "plan-pedals", h("span", "plan-label", "On the board"), onList), h("div", "plan-pedals", h("span", "plan-label", "In the case"), caseList), limitList, loop, routed);

  return {
    el,
    show(v: BoardPanelView) {
      for (const p of sizes.querySelectorAll<HTMLElement>(".pill")) p.setAttribute("aria-pressed", String(p.dataset.id === v.kit.size));
      for (const p of supplies.querySelectorAll<HTMLElement>(".pill")) p.setAttribute("aria-pressed", String(p.dataset.id === v.kit.supply));
      onList.replaceChildren(...v.on.map((p) => h("li", p.lit ? "lit" : "", h("span", "", p.name),
        button("icon-btn mini", "", `Take ${p.name} off the board`, () => act.take(p.id), icon("x", 14)))));
      if (!v.on.length) onList.append(h("li", "empty", "Nothing yet: add a pedal from the case"));
      caseList.replaceChildren(...v.inCase.map((p) => h("li", "", button("chip", p.name, `Put ${p.name} on the board`, () => act.put(p.id), icon("plus", 14)))));
      limitList.replaceChildren(...v.limits.map((l) => {
        const li = h("li", `limit ${l.ok ? "ok" : "bad"}`, icon(l.ok ? "circle-check" : "circle-alert", 16), h("b", "", l.label), h("span", "reading", l.reading));
        li.dataset.kind = l.kind;
        if (l.why.length) li.append(h("span", "why", l.why.join(". ")));
        return li;
      }));
      refused.textContent = v.refused;
      routed.replaceChildren(...v.routed.map((line) => h("li", "", line)));
      loopNote.textContent = v.loop;
      fb.set(v.kit.feedback);
    },
  };
}

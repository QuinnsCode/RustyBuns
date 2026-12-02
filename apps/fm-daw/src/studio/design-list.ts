// The Design desk's two shelves (#6623), under its three tools (seat-bar.ts): this studio's designs, shared and changed
// live, and yours. One element that redraws itself, so the desk's panel can be rebuilt around it.
import { h, iconButton } from "../amp/dom.ts";
import { copyOf, MAX_STUDIO_DESIGNS, type Design, type DesignClient } from "./designs.ts";
import type { Mine, myDesigns } from "./my-designs.ts";

export type DesignListDeps = {
  /** This studio's designs, or null when this room has no World (the desktop's, a solo walk). */
  studio(): Design[] | null;
  send(m: DesignClient): void;
  /** May this player change the studio's designs (the World lets anyone who may play)? */
  may(): boolean;
  /** Where Change layout goes for one of the studio's designs (the Event Planner), or null when the room has no name. */
  planner(id: string): string | null;
  mine: ReturnType<typeof myDesigns>;
};

export function designList(deps: DesignListDeps) {
  const el = h("div", "seat-designs"), here = h("div", "seat-shelf"), yours = h("div", "seat-shelf"), said = h("p", "seat-how");
  said.setAttribute("role", "status");
  el.append(here, yours, said);
  let mine: Mine[] | null = [];

  const row = (name: Node, ...buttons: HTMLElement[]) => { const r = h("div", "seat-design"); r.append(name, ...buttons); return r; };
  const head = (words: string, rows: HTMLElement[]) => [h("h4", "", words), ...(rows.length ? rows : [h("p", "seat-how", "none yet")])];

  /** A studio design's name, typed over: everyone's copy of the list takes it. */
  function rename(d: Design) {
    const input = h("input");
    input.value = d.name; input.maxLength = 60; input.setAttribute("aria-label", `Name of ${d.name}`);
    // the room walks on these keys
    for (const k of ["keydown", "keyup"] as const) input.addEventListener(k, (e) => { e.stopPropagation(); if (e.key === "Enter") input.blur(); });
    input.addEventListener("change", () => { const name = input.value.trim(); if (name) deps.send({ t: "design-put", design: { ...d, name, at: Date.now() } }); });
    input.addEventListener("blur", () => draw());
    return input;
  }

  function draw() {
    const studio = deps.studio();
    here.hidden = !studio;
    // a name being typed stays under the fingers: the list catches up when it is let go
    if (studio && !(here.contains(document.activeElement) && document.activeElement?.tagName === "INPUT")) {
      here.replaceChildren(...head("This studio", studio.map((d) => row(
        rename(d),
        ...(deps.may() && deps.planner(d.id) ? [iconButton("layout-template", `Change layout of ${d.name}`, () => { window.open(deps.planner(d.id)!, "_blank"); })] : []),
        iconButton("download", `Take a copy of ${d.name}`, () => void deps.mine.keep(copyOf(d)).then((r) => { said.textContent = r.ok ? `${d.name} is in your designs` : r.why; return refresh(); })),
        iconButton("trash-2", `Bin ${d.name} from this studio`, () => deps.send({ t: "design-bin", id: d.id })),
      ))));
    }
    yours.replaceChildren(...(mine ? head("Yours", mine.map(({ design: d, bin }) => row(
      h("span", "", d.name),
      ...(studio ? [iconButton("upload", `Pin ${d.name} to this studio`, () => {
        if (studio.length >= MAX_STUDIO_DESIGNS) { said.textContent = "This studio's designs are full: bin one first"; return; }
        deps.send({ t: "design-put", design: copyOf(d) });
      })] : []),
      ...(bin ? [iconButton("trash-2", `Bin ${d.name} from your designs`, () => void deps.mine.bin(d.id).then(refresh))] : []),
    ))) : [h("p", "seat-how", "Your account didn't answer")]));
  }
  async function refresh() { mine = await deps.mine.list(); draw(); }

  return { el, draw, /** The desk was opened: read yours again. */ open() { said.textContent = ""; draw(); void refresh(); } };
}

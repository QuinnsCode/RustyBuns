// The logo menu's Add (#7529): the catalog (addables.ts) as cards, each with 3D and App when it has both (one press
// adds it otherwise), your gear list first (#7531), and under them what's in the room now, each with a remove. main.ts does the adding.
import { ADDABLE_IDS, ADDABLES, formsOf, type Added, type AddableId, type Form } from "./addables.ts";
import { icon } from "../amp/icons.ts";

export interface AddDeps {
  /** What the room has added to it now. */
  added(): readonly Added[];
  /** Put a thing in front of you, as this form: null when it went in, else why not. */
  add(id: AddableId, form: Form): string | null;
  /** Your gear list (the join's checklist and the lessons you finished, #7531): those cards come first, marked. */
  mine?(): readonly AddableId[];
  /** Take one away by its key: null when it went, else why not. */
  remove(key: string): string | null;
  /** The panel opened or shut (the room lets go of the mouse while it's up). */
  onToggle?(open: boolean): void;
}

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
};

export function mountAddPanel(d: AddDeps) {
  const panel = el("div", "qs-add"); panel.id = "qs-add"; panel.hidden = true;
  panel.setAttribute("role", "dialog"); panel.setAttribute("aria-label", "Add to this room");
  const head = el("div", "qs-add-head");
  const title = el("h2", undefined, "Add to this room");
  const close = el("button", "qs-add-close"); close.type = "button"; close.setAttribute("aria-label", "Close"); close.append(icon("x"));
  head.append(title, close);
  const grid = el("div", "qs-add-grid");
  const said = el("p", "qs-add-said"); said.setAttribute("aria-live", "polite");
  const inRoom = el("div", "qs-add-in");
  panel.append(head, grid, said, inRoom);
  document.body.append(panel);

  const cards = new Map<AddableId, HTMLElement>();
  const tell = (why: string | null, done: string) => { said.textContent = why ?? done; said.classList.toggle("bad", !!why); };
  for (const id of ADDABLE_IDS) {
    const a = ADDABLES[id], forms = formsOf(a), card = el("div", "qs-add-card");
    card.dataset.add = id;
    const name = el("span", "qs-add-name", a.name);
    const press = (form: Form) => { tell(d.add(id, form), `${a.name} is in the room`); draw(); };
    if (forms.length > 1) {
      card.append(icon(a.icon), name);
      const row = el("span", "qs-add-forms");
      for (const f of forms) {
        const b = el("button", "qs-add-form", f === "3d" ? "3D" : "App"); b.type = "button"; b.dataset.form = f;
        b.setAttribute("aria-label", `Add ${a.name} ${f === "3d" ? "in 3D" : "as a screen"}`);
        b.addEventListener("click", () => press(f));
        row.append(b);
      }
      card.append(row);
    } else {
      const b = el("button", "qs-add-one"); b.type = "button"; b.dataset.form = forms[0]!;
      b.setAttribute("aria-label", `Add ${a.name}`);
      b.append(icon(a.icon), name);
      b.addEventListener("click", () => press(forms[0]!));
      card.append(b);
    }
    cards.set(id, card);
    grid.append(card);
  }

  function draw() {
    const mine = new Set(d.mine?.() ?? []);
    for (const [id, c] of cards) c.toggleAttribute("data-mine", mine.has(id));
    grid.replaceChildren(...ADDABLE_IDS.filter((id) => mine.has(id)).map((id) => cards.get(id)!), ...ADDABLE_IDS.filter((id) => !mine.has(id)).map((id) => cards.get(id)!));
    const now = d.added();
    inRoom.replaceChildren();
    if (!now.length) return;
    inRoom.append(el("h3", undefined, "In this room"));
    const list = el("ul");
    for (const x of now) {
      const li = el("li"); li.dataset.key = x.key;
      li.append(icon(ADDABLES[x.id].icon), el("span", undefined, x.form === "app" ? `${ADDABLES[x.id].app?.name ?? ADDABLES[x.id].name} screen` : ADDABLES[x.id].name));
      const rm = el("button", "qs-add-rm"); rm.type = "button"; rm.setAttribute("aria-label", `Remove ${ADDABLES[x.id].name}`); rm.append(icon("trash-2"));
      rm.addEventListener("click", () => { tell(d.remove(x.key), `${ADDABLES[x.id].name} is gone`); draw(); });
      li.append(rm); list.append(li);
    }
    inRoom.append(list);
  }

  function toggle(want?: boolean) {
    const open = want ?? panel.hidden === true;
    if (open === (panel.hidden !== true)) return;
    panel.hidden = !open;
    if (open) { said.textContent = ""; draw(); }
    d.onToggle?.(open);
  }
  close.addEventListener("click", () => toggle(false));
  panel.addEventListener("keydown", (e) => { if (e.key === "Escape") { e.stopPropagation(); toggle(false); } });

  return {
    toggle,
    isOpen: () => !panel.hidden,
    /** What's in the room changed (someone else added or removed): the list follows while it's up. */
    refresh: () => { if (!panel.hidden) draw(); },
  };
}
export type AddPanel = ReturnType<typeof mountAddPanel>;

/** The one-time card after joining (#7531): you can add anything, any time, and where. Open Add opens the panel; it stays
 *  until you shut it. main.ts shows it once (the You record keeps that it did). */
export function mountAddCard(o: { open(): void }) {
  const card = el("aside", "qs-add-tip"); card.id = "qs-add-tip"; card.hidden = true;
  card.setAttribute("role", "status");
  const text = el("div", "qs-add-tip-text");
  text.append(el("b", undefined, "Add anything, any time."), el("span", undefined, "Logo menu > Add, or Cmd+K add. 3D or as an app."));
  const go = el("button", "qs-add-tip-go", "Open Add"); go.type = "button";
  const shut = el("button", "qs-add-close"); shut.type = "button"; shut.setAttribute("aria-label", "Got it"); shut.append(icon("x"));
  card.append(icon("plus"), text, go, shut);
  document.body.append(card);
  go.addEventListener("click", () => { card.hidden = true; o.open(); });
  shut.addEventListener("click", () => { card.hidden = true; });
  return { show: () => { card.hidden = false; }, isOpen: () => !card.hidden };
}

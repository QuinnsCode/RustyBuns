// The logo menu's Add (#7529), laid out as a shop: the aisles, shelves of things drawn from their own models, the one
// you picked turning on a stand with what it does and how big it is, and the room's slots along the bottom. The slots
// are what you spend (MAX_ADDED a room); nothing costs money. The catalog is addables.ts; main.ts does the adding.
import "./add-panel.css";
import { ADDABLE_IDS, ADDABLES, AISLES, doesWhat, firstForm, formsOf, MAX_ADDED, SETUP_THING, type Added, type AddableId, type Aisle, type Form, type PlacedSetup } from "./addables.ts";
import { mountAddShow, shownKey, type Shown } from "./add-show.ts";
import { button, el, metres } from "./shop-kit.ts";
import { icon } from "../amp/icons.ts";

export interface AddDeps {
  /** What the room has added to it now. */
  added(): readonly Added[];
  /** Put a thing in front of you, as this form: null when it went in, else why not. */
  add(id: AddableId, form: Form, setup?: PlacedSetup): string | null;
  /** The pedalboards and amps you saved in QDAW: a shelf of their own. */
  setups?(): readonly PlacedSetup[];
  /** Your gear list (the join's checklist and the lessons you finished, #7531): the shop's first shelf. */
  mine?(): readonly AddableId[];
  /** Take one away by its key: null when it went, else why not. */
  remove(key: string): string | null;
  /** The panel opened or shut (the room lets go of the mouse while it's up). */
  onToggle?(open: boolean): void;
}

type Shelf = Aisle | "mine" | "setups";
const SHELVES: Record<Shelf, { name: string; icon: string }> = {
  mine: { name: "Your list", icon: "list" },
  setups: { name: "Your setups", icon: "guitar" },
  play: { name: AISLES.play, icon: "keyboard-music" },
  sound: { name: AISLES.sound, icon: "speaker" },
  screens: { name: AISLES.screens, icon: "monitor-play" },
};
const SHELF_IDS = ["mine", "setups", "play", "sound", "screens"] as const;
/** What a thing is called once it's this form: a screen goes by its app, a saved setup by its own name. */
const called = ({ id, form: f, setup }: Shown) => { const a = ADDABLES[id]; return setup ? setup.name : f === "app" && a.model ? `${a.app?.name ?? a.name} screen` : a.name; };

export function mountAddPanel(d: AddDeps) {
  const panel = el("div", "qs-add qs-shop"); panel.id = "qs-add"; panel.hidden = true;
  panel.setAttribute("role", "dialog"); panel.setAttribute("aria-label", "Add to this room");
  const head = el("div", "qs-add-head"), close = button("qs-add-close", "Close");
  close.append(icon("x"));
  head.append(el("h2", undefined, "Add to this room"), close);
  const aisles = el("div", "qs-shop-aisles"), shelves = el("div", "qs-shop-shelves"), pick = el("section", "qs-shop-pick"), slots = el("div", "qs-shop-slots");
  aisles.setAttribute("role", "group"); aisles.setAttribute("aria-label", "Aisles");
  pick.setAttribute("aria-label", "Picked");
  panel.append(head, aisles, shelves, pick, slots);
  document.body.append(panel);

  // ---- the picked thing: on its stand, what it does, and the one button that adds it ----
  const stage = el("div", "qs-shop-stage"), name = el("h3"), line = el("p", "qs-shop-line"), forms = el("div", "qs-shop-forms"), facts = el("ul", "qs-shop-facts");
  const buy = button("qs-shop-buy"), out = button("qs-shop-out"), said = el("p", "qs-add-said");
  forms.setAttribute("role", "group"); forms.setAttribute("aria-label", "Add it as");
  out.append(icon("trash-2"), "Take it out");
  said.setAttribute("aria-live", "polite");
  const about = el("div", "qs-shop-about"), acts = el("div", "qs-shop-acts");
  acts.append(buy, out);
  about.append(name, line, forms, facts, acts, said);
  pick.append(stage, about);

  let show: ReturnType<typeof mountAddShow> | null = null;
  let aisle: Shelf | "all" = "all";
  /** The thing on the stand; `key` when it's one already in the room (picked from its slot). */
  let on: Shown & { key?: string } = { id: "decks", form: "3d" };
  const tell = (why: string | null, done: string) => { said.textContent = why ?? done; said.classList.toggle("bad", !!why); };

  function add({ id, form, setup }: Shown) {
    const why = d.add(id, form, setup);
    on = { id, form, setup };
    draw();
    tell(why, `Added: ${called(on)}`);
  }

  // ---- the shelves: a card a thing, its picture, how many are in the room, and a + that adds it at once ----
  interface Card { it: Shown; root: HTMLElement; face: HTMLButtonElement; count: HTMLElement }
  function card(it: Shown): Card {
    const name = it.setup?.name ?? ADDABLES[it.id].name, root = el("div", "qs-shop-card"), face = button("qs-shop-face"), pic = el("span", "qs-shop-pic"), count = el("span", "qs-shop-count"), plus = button("qs-shop-plus", `Add ${name}`);
    root.dataset.add = it.setup ? "setup" : it.id;
    pic.append(small(it, 28));
    face.append(pic, el("span", "qs-shop-name", name));
    plus.append(icon("plus"));
    root.append(face, count, plus);
    face.addEventListener("click", () => { on = { ...it }; said.textContent = ""; draw(); });
    plus.addEventListener("click", () => add(it));
    return { it, root, face, count };
  }
  // stills, one a frame while the shop is open, each kept for good: a slot in the room draws the same one
  const stills = new Map<string, HTMLCanvasElement>();
  const stillOf = (it: Shown) => stills.get(shownKey(it));
  const cards = new Map<AddableId, Card>();
  for (const id of ADDABLE_IDS) cards.set(id, card({ id, form: firstForm(ADDABLES[id]) }));
  /** Your saved setups' cards, by picture: made again when the list changes. */
  let mySetups = new Map<string, Card>(), setupsWere: readonly PlacedSetup[] = [];
  function setupCards(): Card[] {
    const now = d.setups?.() ?? [];
    if (now.length !== setupsWere.length || now.some((x, i) => x !== setupsWere[i])) {
      setupsWere = now;
      mySetups = new Map(now.map((setup) => { const it: Shown = { id: SETUP_THING, form: "3d", setup: { name: setup.name, device: setup.device } }; return [`${setup.name} ${shownKey(it)}`, card(it)]; }));
    }
    return [...mySetups.values()];
  }
  function shoot() {
    if (panel.hidden || !show) return;
    const all = [...setupCards(), ...cards.values()], want = [...all.map((c) => c.it), ...d.added()].find((x) => !stillOf(x));
    if (!want) return;
    const c = el("canvas"); c.width = 320; c.height = 240;
    if (!show.still({ id: want.id, form: want.form, setup: want.setup }, c)) return;
    stills.set(shownKey(want), c);
    all.find((x) => shownKey(x.it) === shownKey(want))?.root.querySelector(".qs-shop-pic")?.replaceChildren(c);
    drawSlots();
    requestAnimationFrame(shoot);
  }
  /** A thing's still at slot size (a card's, with its icon's `size`), or its icon until it's taken. */
  function small(it: Shown, size?: number): Element {
    const from = stills.get(shownKey(it));
    if (!from) return icon(it.setup?.device.kind === "pedals" ? "sliders-horizontal" : ADDABLES[it.id].icon, size);
    const c = el("canvas"); c.width = size ? 320 : 96; c.height = size ? 240 : 72;
    c.getContext("2d")?.drawImage(from, 0, 0, c.width, c.height);
    return c;
  }

  function drawShelves() {
    const mine = new Set(d.mine?.() ?? []), now = d.added(), kept = setupCards();
    const there = SHELF_IDS.filter((s) => (s === "mine" ? mine.size : s === "setups" ? kept.length : true));
    if (aisle !== "all" && !there.includes(aisle)) aisle = "all";
    aisles.replaceChildren(...(["all", ...there] as const).map((s) => {
      const b = button("qs-shop-aisle"), of = s === "all" ? { name: "All", icon: "layout-template" } : SHELVES[s];
      b.dataset.aisle = s; b.setAttribute("aria-pressed", String(aisle === s));
      b.append(icon(of.icon), el("span", undefined, of.name));
      b.addEventListener("click", () => {
        aisle = s; drawShelves(); shelves.scrollTop = 0;
        aisles.querySelector<HTMLElement>(`[data-aisle="${s}"]`)?.focus();
      });
      return b;
    }));
    const at = shelves.scrollTop;
    shelves.replaceChildren(...there.flatMap((s) => {
      if (aisle !== "all" && aisle !== s) return [];
      // a thing on your list stands on that shelf only, while every shelf is out
      const ids = ADDABLE_IDS.filter((id) => (s === "mine" ? mine.has(id) : s !== "setups" && ADDABLES[id].aisle === s && (aisle !== "all" || !mine.has(id))));
      const shelf = el("section"), grid = el("div", "qs-shop-grid"), of = s === "setups" ? kept : ids.flatMap((id) => cards.get(id) ?? []);
      grid.append(...of.map((c) => c.root));
      if (of.length) shelf.append(el("h4", undefined, SHELVES[s].name), grid);
      return [shelf];
    }));
    shelves.scrollTop = at;
    for (const c of [...kept, ...cards.values()]) {
      const same = (x: Shown) => x.id === c.it.id && x.setup?.name === c.it.setup?.name && (!c.it.setup || shownKey(x) === shownKey(c.it)), n = now.filter(same).length;
      c.count.textContent = n ? `×${n}` : "";
      c.count.title = n ? `${n} in this room` : "";
      c.face.setAttribute("aria-pressed", String(same(on)));
    }
  }

  function drawPick() {
    const a = ADDABLES[on.id], both = on.setup ? [] : formsOf(a), now = d.added(), full = now.length >= MAX_ADDED;
    name.textContent = called(on);
    line.textContent = on.setup ? (on.setup.device.kind === "pedals" ? "A pedalboard, as you saved it." : "An amp, as you saved it.") : a.say;
    forms.hidden = both.length < 2 || !!on.key;
    forms.replaceChildren(...both.map((f) => {
      const b = button("qs-shop-form"); b.dataset.form = f; b.setAttribute("aria-pressed", String(on.form === f));
      b.append(icon(f === "3d" ? a.icon : "monitor"), f === "3d" ? "3D model" : `Screen for ${a.app?.name ?? a.name}`);
      b.addEventListener("click", () => { on = { id: on.id, form: f }; said.textContent = ""; drawPick(); forms.querySelector<HTMLElement>(`[data-form="${f}"]`)?.focus(); });
      return b;
    }));
    const size = show?.pick({ id: on.id, form: on.form, setup: on.setup });
    const fact = (i: string, text: string) => { const li = el("li"); li.append(icon(i, 16), el("span", undefined, text)); return li; };
    facts.replaceChildren(fact(on.setup ? "guitar" : a.video ? "play" : on.form === "app" || a.opens ? "hand" : "eye", doesWhat(a, on.form, on.setup)));
    if (size) facts.append(fact("box", `${metres(size.w)} m wide, ${metres(size.d)} m deep, ${metres(size.h)} m tall`));
    buy.replaceChildren(icon("plus"), full ? "Room is full" : on.key ? "Add another" : "Add to room");
    buy.disabled = full;
    out.hidden = !on.key;
  }

  function drawSlots() {
    const now = d.added(), row = el("div", "qs-shop-row"), at = slots.querySelector(".qs-shop-row")?.scrollLeft ?? 0;
    const label = el("p", "qs-shop-left"); label.append(el("b", undefined, `${now.length} / ${MAX_ADDED}`), " in this room");
    row.append(...now.map((x) => {
      const b = button("qs-shop-slot", `${called(x)}, in the room`);
      b.dataset.key = x.key; b.title = called(x); b.setAttribute("aria-pressed", String(on.key === x.key));
      b.append(small(x));
      b.addEventListener("click", () => { on = { id: x.id, form: x.form, key: x.key, setup: x.setup }; said.textContent = ""; draw(); slots.querySelector<HTMLElement>(`[data-key="${x.key}"]`)?.focus(); });
      return b;
    }), ...Array.from({ length: Math.max(0, MAX_ADDED - now.length) }, () => el("span", "qs-shop-slot")));
    slots.replaceChildren(label, row);
    row.scrollLeft = at;
  }

  function draw() {
    // someone took the picked one out: it's a thing on the shelf again
    if (on.key && !d.added().some((x) => x.key === on.key)) on = { id: on.id, form: on.form, setup: on.setup };
    drawShelves(); drawPick(); drawSlots();
  }

  function toggle(want?: boolean) {
    const open = want ?? panel.hidden === true;
    if (open === (panel.hidden !== true)) return;
    panel.hidden = !open;
    if (open) {
      if (!show) { show = mountAddShow(); stage.append(show.canvas); }
      said.textContent = "";
      const first = d.mine?.()[0];
      if (first) on = { id: first, form: firstForm(ADDABLES[first]) };
      draw();
      requestAnimationFrame(shoot);
    }
    show?.run(open);
    d.onToggle?.(open);
  }
  buy.addEventListener("click", () => add(on));
  out.addEventListener("click", () => {
    if (!on.key) return;
    const gone = called(on), why = d.remove(on.key);
    draw();
    tell(why, `Taken out: ${gone}`);
  });
  close.addEventListener("click", () => toggle(false));
  panel.addEventListener("keydown", (e) => { if (e.key === "Escape") { e.stopPropagation(); toggle(false); } });

  return {
    toggle,
    /** Open on one shelf. */
    shelf: (s: Shelf | "all") => { aisle = s; toggle(true); draw(); },
    isOpen: () => !panel.hidden,
    /** What's in the room changed (someone else added or removed): the counts and slots follow while it's up. */
    refresh: () => { if (!panel.hidden) { draw(); requestAnimationFrame(shoot); } },
  };
}
export type AddPanel = ReturnType<typeof mountAddPanel>;

/** The one-time card after joining (#7531): you can add anything, any time, and where. Open Add opens the panel; it stays
 *  until you shut it. main.ts shows it once (the You record keeps that it did). */
export function mountAddCard(o: { open(): void }) {
  const card = el("aside", "qs-add-tip"); card.id = "qs-add-tip"; card.hidden = true;
  card.setAttribute("role", "status");
  const text = el("div", "qs-add-tip-text");
  text.append(el("b", undefined, "Add anything, any time."), el("span", undefined, "Logo menu > Add, or Cmd+K add."));
  const go = el("button", "qs-add-tip-go", "Open Add"); go.type = "button";
  const shut = el("button", "qs-add-close"); shut.type = "button"; shut.setAttribute("aria-label", "Got it"); shut.append(icon("x"));
  card.append(icon("plus"), text, go, shut);
  document.body.append(card);
  go.addEventListener("click", () => { card.hidden = true; o.open(); });
  shut.addEventListener("click", () => { card.hidden = true; });
  return { show: () => { card.hidden = false; }, isOpen: () => !card.hidden };
}

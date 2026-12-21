// The Stage Builder's Add piece, as the same shop a room's Add is (add-panel.ts): aisles, shelves of pieces drawn from
// their own models, and the picked one turning on the stand with what it does, how big it is and how it goes down. Pressing
// Place it (or a card's +) shuts the shop with the piece in hand; page.ts puts it down where you click.
import "./add-panel.css";
import "./piece-shop.css";
import { icon } from "../amp/icons.ts";
import { countOf, PIECES, SHELF_IDS, SHELVES, type PieceFor, type Shelf } from "./pieces.ts";
import { roomRig } from "./pa-room.ts";
import type { StudioDef } from "./room.ts";
import { button, el, metres, mountStand } from "./shop-kit.ts";

export interface PieceShopDeps {
  room(): StudioDef;
  /** Put this piece in hand. The shop has shut. */
  hold(p: PieceFor): void;
  /** Dress the whole room in one go. */
  furnish(): void;
  /** Lucide glyphs the page has already: the shelves', and Furnish's. */
  glyphs: Record<Shelf | "furnish", string>;
}

export function mountPieceShop(menu: HTMLDialogElement, d: PieceShopDeps) {
  menu.classList.add("qs-add", "qs-shop");
  const head = el("div", "qs-add-head"), title = el("h2", undefined, "Add piece"), close = button("qs-add-close", "Close"), furnish = button("qs-shop-furnish");
  title.id = "build-title"; close.id = "build-shut"; close.append(icon("x"));
  furnish.innerHTML = `${d.glyphs.furnish}<span>Furnish it for me</span>`; furnish.title = "Dress the room as a working studio: a rug under the kit, lamps, plants, a shelf, a rack, absorbers";
  head.append(title, furnish, close);
  const aisles = el("div", "qs-shop-aisles"), shelves = el("div", "qs-shop-shelves"), pick = el("section", "qs-shop-pick");
  aisles.setAttribute("role", "group"); aisles.setAttribute("aria-label", "Aisles"); pick.setAttribute("aria-label", "Picked");
  const stage = el("div", "qs-shop-stage"), name = el("h3"), line = el("p", "qs-shop-line"), facts = el("ul", "qs-shop-facts"), take = button("qs-shop-buy");
  const about = el("div", "qs-shop-about"), acts = el("div", "qs-shop-acts");
  acts.append(take); about.append(name, line, facts, acts); pick.append(stage, about);
  menu.replaceChildren(head, aisles, shelves, pick);

  let stand: ReturnType<typeof mountStand<PieceFor>> | null = null;
  let aisle: Shelf | "all" = "all", on = PIECES[0]!;
  // the PA stack is the room's own rig, so its picture goes by the rig too
  const keyOf = (p: PieceFor) => (p.id === "pa" ? `pa:${roomRig(d.room()).id}` : p.id);
  const sold = (p: PieceFor) => !p.outdoor || !!d.room().outdoor;
  function hold(p: PieceFor) { menu.close(); d.hold(p); }

  const cards = new Map<string, { root: HTMLElement; face: HTMLButtonElement; pic: HTMLElement; count: HTMLElement; shot?: string }>();
  for (const p of PIECES) {
    const root = el("div", "qs-shop-card"), face = button("qs-shop-face"), pic = el("span", "qs-shop-pic"), count = el("span", "qs-shop-count"), plus = button("qs-shop-plus", `Place ${p.name}`);
    root.dataset.piece = p.id;
    pic.innerHTML = d.glyphs[p.shelf];
    face.append(pic, el("span", "qs-shop-name", p.name)); plus.append(icon("plus"));
    root.append(face, count, plus);
    face.addEventListener("click", () => { on = p; draw(); });
    face.addEventListener("dblclick", () => hold(p));
    plus.addEventListener("click", () => hold(p));
    cards.set(p.id, { root, face, pic, count });
  }
  /** The cards' stills, one a frame while the shop is open, each kept. */
  function shoot() {
    if (!menu.open || !stand) return;
    const p = PIECES.find((x) => sold(x) && cards.get(x.id)!.shot !== keyOf(x));
    if (!p) return;
    const c = el("canvas"), card = cards.get(p.id)!; c.width = 320; c.height = 240;
    if (!stand.still(p, c)) return;
    card.shot = keyOf(p); card.pic.replaceChildren(c);
    requestAnimationFrame(shoot);
  }

  function draw() {
    if (!sold(on)) on = PIECES[0]!;
    aisles.replaceChildren(...(["all", ...SHELF_IDS] as const).map((s) => {
      const b = button("qs-shop-aisle"); b.dataset.aisle = s; b.setAttribute("aria-pressed", String(aisle === s));
      if (s === "all") b.append(icon("layout-template")); else b.innerHTML = d.glyphs[s];
      b.append(el("span", undefined, s === "all" ? "All" : SHELVES[s]));
      b.addEventListener("click", () => { aisle = s; draw(); shelves.scrollTop = 0; aisles.querySelector<HTMLElement>(`[data-aisle="${s}"]`)?.focus(); });
      return b;
    }));
    const at = shelves.scrollTop, room = d.room();
    shelves.replaceChildren(...SHELF_IDS.flatMap((s) => {
      if (aisle !== "all" && aisle !== s) return [];
      const shelf = el("section"), grid = el("div", "qs-shop-grid");
      for (const p of PIECES) if (p.shelf === s && sold(p)) grid.append(cards.get(p.id)!.root);
      shelf.append(el("h4", undefined, SHELVES[s]), grid);
      return [shelf];
    }));
    shelves.scrollTop = at;
    for (const p of PIECES) {
      const c = cards.get(p.id)!, n = countOf(p, room);
      c.count.textContent = n ? `×${n}` : ""; c.count.title = n ? `${n} in this room` : "";
      c.face.setAttribute("aria-pressed", String(p === on));
    }
    name.textContent = on.name; line.textContent = on.say;
    const size = stand?.pick(on), fact = (i: string, text: string) => { const li = el("li"); li.append(icon(i, 16), el("span", undefined, text)); return li; };
    facts.replaceChildren(fact("hand", on.how));
    if (size && on.shelf !== "paint") facts.append(fact("box", `${metres(size.w)} m wide, ${metres(size.d)} m deep, ${metres(size.h)} m tall`));
    take.replaceChildren(icon("plus"), on.shelf === "paint" ? "Use it" : "Place it");
  }

  take.addEventListener("click", () => hold(on));
  furnish.addEventListener("click", () => { menu.close(); d.furnish(); });
  close.addEventListener("click", () => menu.close());
  // a click on the backdrop (the dialog itself, outside its box) closes it
  menu.addEventListener("click", (e) => {
    const r = menu.getBoundingClientRect();
    if (e.target === menu && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)) menu.close();
  });
  menu.addEventListener("close", () => stand?.run(false));
  return {
    open() {
      if (menu.open) return;
      if (!stand) { stand = mountStand<PieceFor>({ make: (p) => p.model(d.room()), key: keyOf }); stage.append(stand.canvas); }
      menu.showModal(); draw(); stand.run(true);
      cards.get(on.id)!.face.focus({ preventScroll: true });
      requestAnimationFrame(shoot);
    },
  };
}

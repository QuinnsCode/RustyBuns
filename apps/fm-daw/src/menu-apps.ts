// The Apps tab of the logo menu (shell.ts), the same on every page: the Green Room's sidebar (app-column.ts), as you
// arranged it there, then the two remotes, each carrying the room you came from (way.ts). Where you are now is marked.
import { appLinkRow, foldButton, keptLayout, rowLink } from "./app-column.ts";
import { appsIn, SECTION_SAY } from "./green-room-layout.ts";
import { pathOf, type PathId } from "./paths.ts";
import { appBlock, plate, yourBlocks, type Block } from "./plate.ts";
import { doors, placeAt, PLACES, type Here } from "./way.ts";

/** The pages that carry this room along (?room, ?studio), so their Back comes here. */
const CARRY: Partial<Record<PathId, Here>> = { learn: "gear", playground: "jam", amps: "amp", builder: "builder", speakers: "speakers", daw: "desk" };
/** The places that are no app of their own, under the apps. */
const REMOTES: readonly Here[] = ["remote", "surface"];

/** An app's page, carrying this room along when it's one of the pages that do (its Back comes here). */
export function appLink(id: PathId, href: string): string {
  const to = CARRY[id];
  return (to && doors("paths", location.search).find((d) => d.to === to)?.href) || href;
}

// lucide (ISC): smartphone, sliders-horizontal
const MARK: Partial<Record<Here, string>> = { remote: '<rect width="14" height="20" x="5" y="2" rx="2"/><path d="M12 18h.01"/>', surface: '<path d="M10 5H3M12 19H3M14 3v4M16 17v4M21 12h-9M21 19h-5M21 5h-7M8 10v4M8 12H3"/>' };

function section(say: string, shut: boolean, rows: HTMLElement[]): HTMLElement {
  const s = document.createElement("section"), head = document.createElement("div"), ul = document.createElement("ul");
  s.className = `col-sec${shut ? " shut" : ""}`; s.setAttribute("aria-label", say);
  head.className = "col-head";
  // folding here lasts while the page is open; the Green Room is where it's kept
  const fold = foldButton(say, shut, () => { const now = s.classList.toggle("shut"); fold.setAttribute("aria-expanded", String(!now)); fold.title = `${now ? "Open" : "Fold"} ${say}`; });
  head.append(fold);
  ul.append(...rows.map((r) => { const li = document.createElement("li"); li.append(r); return li; }));
  s.append(head, ul);
  return s;
}

/** You are on `id`'s page. An app that is a panel of another's page (Live Show, #party in Stage Builder) isn't where you are. */
function isHere(id: PathId): boolean {
  const here = placeAt(location.pathname), at = new URL(pathOf(id).href, location.href);
  return here ? CARRY[id] === here : !at.hash && at.pathname === location.pathname;
}

/** Over a 3D room: the same apps as Home's plates, in the order you arranged them, then what's yours and the remotes. */
export function appPlates(): HTMLElement {
  const layout = keptLayout(), here = placeAt(location.pathname), box = document.createElement("div");
  box.className = "gr-map";
  for (const s of layout.order) {
    const ids = s === "recent" ? [] : appsIn(layout, s);
    if (ids.length) box.append(plate(SECTION_SAY[s], s, ids.map((id) => ({ ...appBlock(id, appLink(id, pathOf(id).href)), here: isHere(id) }))));
  }
  const remotes = doors("paths", location.search).flatMap((d): Block[] => (REMOTES.includes(d.to) ? [{ mark: MARK[d.to], word: PLACES[d.to].label, href: d.href, tip: d.title, opens: null, here: d.to === here }] : []));
  box.append(plate("Yours", "yours", yourBlocks(layout.places)), plate("Remotes", "remotes", remotes));
  return box;
}

/** The sidebar as you arranged it in the Green Room (its order, what's folded, your favorites), then the remotes. */
export function appsList(): HTMLElement {
  const here = placeAt(location.pathname), layout = keptLayout(), box = document.createElement("div");
  box.className = "col-secs";
  for (const s of layout.order) {
    const ids = s === "recent" ? [] : appsIn(layout, s);
    if (!ids.length) continue; // Recent is the Green Room's: every app is listed here already
    box.append(section(SECTION_SAY[s], layout.folded.includes(s), ids.map((id) => {
      const a = appLinkRow(id, appLink(id, pathOf(id).href));
      if (isHere(id)) a.setAttribute("aria-current", "page");
      return a;
    })));
  }
  box.append(section("Remotes", false, doors("paths", location.search).flatMap((d) => {
    if (!REMOTES.includes(d.to)) return [];
    const a = rowLink(`<span class="rune"><svg viewBox="0 0 24 24" aria-hidden="true">${MARK[d.to] ?? ""}</svg></span>`, PLACES[d.to].label, d.href);
    a.dataset.to = d.to; a.title = d.title;
    if (d.to === here) a.setAttribute("aria-current", "page");
    return [a];
  })));
  return box;
}

// The apps in a column: a section of apps under a head that folds, each app its rune and its name. The Green Room's
// sidebar (green-room.ts) and the logo menu on every page (menu-apps.ts) are both made of these, so they always match.
import "./app-column.css";
import { parseJson } from "@rustybuns/util/http";
import { layoutOf, type Layout } from "./green-room-layout.ts";
import { pathOf, type PathId } from "./paths.ts";
import { runeButton } from "./runes.ts";

/** Where this browser keeps the column as you arranged it. */
export const KEEP = "qollab-studio:green-room";
/** The column as this browser has it; a fresh one when it keeps none. */
export function keptLayout(): Layout { try { return layoutOf(parseJson(localStorage.getItem(KEEP))); } catch { return layoutOf(null); } }

const DOWN = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>`;

/** A row: a mark (its svg in .rune) and a name. */
export function rowLink(mark: string, name: string, href: string): HTMLAnchorElement {
  const a = document.createElement("a"), nm = document.createElement("span");
  a.className = "app"; a.href = href; a.innerHTML = mark;
  nm.className = "nm"; nm.textContent = name;
  a.append(nm);
  return a;
}
/** An app's row, to its page or `href` (one that carries a room along). */
export function appLinkRow(id: PathId, href?: string): HTMLAnchorElement {
  const p = pathOf(id), a = rowLink(runeButton(id), p.name, href ?? p.href);
  a.dataset.app = id; a.title = `${p.name}: ${p.does}`;
  return a;
}
/** A section's head, which folds it. */
export function foldButton(word: string, shut: boolean, press: () => void): HTMLButtonElement {
  const b = document.createElement("button"), w = document.createElement("b");
  b.type = "button"; b.className = "fold"; b.setAttribute("aria-expanded", String(!shut)); b.title = `${shut ? "Open" : "Fold"} ${word}`;
  w.textContent = word; b.append(w); b.insertAdjacentHTML("beforeend", DOWN);
  b.addEventListener("click", press);
  return b;
}

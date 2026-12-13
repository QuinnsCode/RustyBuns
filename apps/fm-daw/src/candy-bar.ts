// The candy bar (#7512): one small app-store card for an app link, wherever Qollab Studio lists its apps (the studio's
// logo menu now; the Green Room's column and Cmd+K's results later). The app's name top left, under it its rune and
// three dots in its colour, what it does bottom right, and a mini picture of the app in the top-right corner. The
// background runs on one diagonal, graphite top left to the app's colour bottom right; hover or focus slides the
// wipe on to the corner. One radius and a ring all the way round (no fingernails). House colours only.
import "./candy-bar.css";
import { PATHS, type PathId } from "./paths.ts";
import { RUNES } from "./runes.ts";

/** Each app's colour from the Golden starberry sunrise (brand.css), in turn, so two side by side never match: deep gold,
 *  ember, berry red. Deeper than the logo's gold, as the card's white words sit on them. */
export const CANDY_TONE: Record<PathId, string> = {
  amps: "#a87400", builder: "#c8461f", daw: "#d92d5a", instruments: "#a87400", speakers: "#c8461f",
  planner: "#d92d5a", playground: "#a87400", event: "#c8461f", learn: "#d92d5a",
};

/** The short names the studio's menu prints (PATHS' names are the front door's, some longer). */
const SHORT: Partial<Record<PathId, string>> = { learn: "Gear setup" };
/** What each app does, in two or three words, for the card's bottom-right corner. */
const DOES: Record<PathId, string> = {
  amps: "Amps as circuits", builder: "Pedal boards", daw: "Record and mix", instruments: "Decks and mixer",
  speakers: "Boxes from plans", planner: "Stage and coverage", playground: "Jam with friends", event: "Go live", learn: "Set up real gear",
};

const S = 'fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"';
/** The mini pictures, 48x32: what the app is at a glance. */
const PICTURE: Record<PathId, string> = {
  // an amp head on a cab
  amps: `<rect x="12" y="2" width="24" height="9" rx="1.5" ${S}/><circle cx="17" cy="6.5" r="1" fill="currentColor"/><circle cx="22" cy="6.5" r="1" fill="currentColor"/><circle cx="27" cy="6.5" r="1" fill="currentColor"/><rect x="10" y="12" width="28" height="18" rx="1.5" ${S}/><circle cx="24" cy="21" r="6" ${S}/>`,
  // a circuit board
  builder: `<rect x="6" y="3" width="36" height="26" rx="2" ${S}/><path d="M12 10h8l4 4h8M12 22h10l4-4M32 22h4" ${S}/><circle cx="12" cy="10" r="1.6" fill="currentColor"/><circle cx="32" cy="14" r="1.6" fill="currentColor"/><circle cx="12" cy="22" r="1.6" fill="currentColor"/><circle cx="36" cy="22" r="1.6" fill="currentColor"/>`,
  // stacked clips
  daw: `<rect x="4" y="4" width="18" height="6" rx="1.5" ${S}/><rect x="24" y="4" width="12" height="6" rx="1.5" ${S}/><rect x="10" y="13" width="26" height="6" rx="1.5" ${S}/><rect x="4" y="22" width="12" height="6" rx="1.5" ${S}/><rect x="18" y="22" width="24" height="6" rx="1.5" ${S}/>`,
  // two decks
  instruments: `<rect x="2" y="5" width="44" height="22" rx="2" ${S}/><circle cx="13" cy="16" r="7" ${S}/><circle cx="13" cy="16" r="1.4" fill="currentColor"/><circle cx="35" cy="16" r="7" ${S}/><circle cx="35" cy="16" r="1.4" fill="currentColor"/><path d="M24 10v12" ${S}/>`,
  // a line array
  speakers: `<path d="M24 1v3" ${S}/><path d="M16 4h16l-1 5H17zM17 10h14l-1.5 5h-11zM18.5 16h11l-2 5h-7zM20.5 22h7l-2.5 5h-2z" ${S}/>`,
  // a stage with coverage wedges
  planner: `<rect x="16" y="24" width="16" height="6" rx="1" ${S}/><path d="M18 24 6 4M18 24l12-20M30 24 18 4M30 24l12-20" ${S} opacity=".7"/>`,
  // people in a room
  playground: `<path d="M3 30V8l21-6 21 6v22" ${S}/><circle cx="16" cy="16" r="3" ${S}/><path d="M10 28a6 6 0 0 1 12 0" ${S}/><circle cx="32" cy="16" r="3" ${S}/><path d="M26 28a6 6 0 0 1 12 0" ${S}/>`,
  // stage lights
  event: `<path d="M4 3h40" ${S}/><path d="M10 3v4M24 3v4M38 3v4" ${S}/><path d="M7 7h6l6 22H1zM21 7h6l6 22H15zM35 7h6l6 22H29z" ${S} opacity=".7"/>`,
  // an open book
  learn: `<path d="M24 8c-4-3-10-4-18-3v21c8-1 14 0 18 3 4-3 10-4 18-3V5c-8-1-14 0-18 3zM24 8v21" ${S}/>`,
};

export interface Candy { id: PathId; name: string; does: string; href: string }

/** An app as its candy bar, from PATHS (its page and name), or with `href` for a page that carries more (?room). */
export function candyOf(id: PathId, href?: string): Candy {
  const p = PATHS.find((x) => x.id === id)!;
  return { id, name: SHORT[id] ?? p.name, does: DOES[id], href: href ?? p.href };
}

/** One candy bar: a link to the app. */
export function candyBar(c: Candy): HTMLAnchorElement {
  const a = document.createElement("a");
  a.className = "candy"; a.href = c.href; a.dataset.app = c.id;
  a.style.setProperty("--tone", CANDY_TONE[c.id]);
  a.setAttribute("aria-label", `${c.name}: ${c.does}`);
  a.innerHTML = `<b class="candy-name"></b><span class="candy-mark"><svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path d="${RUNES[c.id].d}" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg><i></i><i></i><i></i></span><small class="candy-does"></small><svg class="candy-pic" viewBox="0 0 48 32" width="48" height="32" aria-hidden="true">${PICTURE[c.id]}</svg>`;
  a.querySelector(".candy-name")!.textContent = c.name;
  a.querySelector(".candy-does")!.textContent = c.does;
  return a;
}

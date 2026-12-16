// The star that makes a studio your home (#8094), the same button wherever studios are listed: the first-visit join's
// "Pick your studio" (join-flow.ts), the Green Room's picker, the door's recent rooms and the room menu's Studio list.
// One at a time: pressing another moves it, pressing it again clears it. Kept in your You record (you.ts `home`), on
// your account like `last`; every list puts the home studio first (you.ts homeFirst) and keeps its order without one.
import { toggleHome } from "./you.ts";
import { keepYouNow, loadYou, setYou } from "./you-keep.ts";

// lucide (ISC): star
const STAR = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11.5 2.3a.5.5 0 0 1 1 0l2.3 4.7a2 2 0 0 0 1.5 1.1l5.2.8a.5.5 0 0 1 .3.9l-3.8 3.7a2 2 0 0 0-.6 1.8l.9 5.2a.5.5 0 0 1-.8.6l-4.6-2.5a2 2 0 0 0-1.9 0l-4.6 2.5a.5.5 0 0 1-.8-.6l.9-5.2a2 2 0 0 0-.6-1.8L1.2 9.8a.5.5 0 0 1 .3-.9l5.2-.8a2 2 0 0 0 1.5-1.1z"/></svg>';
const CSS = `.home-star{flex:none;display:inline-grid;place-items:center;min-width:36px;min-height:36px;padding:0;border-radius:10px;border:1px solid rgba(255,255,255,.18);background:rgba(12,12,14,.8);color:rgba(255,255,255,.7);cursor:pointer;line-height:0}
.home-star:hover,.home-star:focus-visible{color:#fff;border-color:rgba(255,255,255,.45);outline:none}
.home-star[aria-pressed="true"]{color:#f2c14e;border-color:#f2c14e}.home-star[aria-pressed="true"] svg{fill:currentColor}
.home-cell{position:relative;display:flex;align-items:stretch;gap:8px;min-width:0}.home-cell>:first-child{flex:1;min-width:0}
.home-cell.over>.home-star{position:absolute;top:8px;right:8px;z-index:2}`;

/** Your home studio's id, or "". */
export const homeStudio = (): string => loadYou().home;

/** The star for `studio` (its name says what pressing does); `after` redraws the list it sits in. */
export function homeStar(studio: string, name: string, after: () => void): HTMLButtonElement {
  if (!document.getElementById("home-star-css")) {
    const st = document.createElement("style"); st.id = "home-star-css"; st.textContent = CSS; document.head.append(st);
  }
  const on = homeStudio() === studio, b = document.createElement("button");
  b.type = "button"; b.className = "home-star"; b.dataset.home = studio; b.innerHTML = STAR;
  b.setAttribute("aria-pressed", String(on));
  b.setAttribute("aria-label", on ? `${name} is your home studio: press to clear` : `Make ${name} your home studio`);
  b.title = on ? "Your home studio" : "Make this your home studio";
  b.addEventListener("click", (e) => {
    e.preventDefault(); e.stopPropagation();
    setYou({ home: toggleHome(homeStudio(), studio) });
    keepYouNow();
    after();
  });
  return b;
}

/** `item` (a button or link that can't hold another button) and its star side by side; `over` lays the star on its top corner. */
export function withStar(item: HTMLElement, star: HTMLButtonElement, over = false): HTMLElement {
  const cell = document.createElement("div");
  cell.className = `home-cell${over ? " over" : ""}`;
  cell.append(item, star);
  return cell;
}

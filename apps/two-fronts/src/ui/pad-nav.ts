// The menus and the war map on a gamepad, over the shared focus mover (@rustybuns/game-controls' createPadMenu): which
// part of the page has the pad now, where focus lands on it, and what the other buttons do. A presses, B steps back,
// Y is the one big button, LB and RB step through the phases, LT and RT through the card decks, Start pauses.
import { createPadMenu, firstPad } from "@rustybuns/game-controls";
import { onPad } from "../pad.ts";

export interface PadNav {
  /** Whether the war map is live: nothing over it, no battle. */
  table: () => boolean;
  pause: () => void;
  back: () => void;
  next: () => void;
  phase: (by: -1 | 1) => void;
  deck: (by: -1 | 1) => void;
}

const $ = (s: string) => document.querySelector<HTMLElement>(s);
const shown = (s: string) => { const el = $(s); return el && !el.hidden ? el : null; };

/** What lies on top of the page now, topmost first; null in a battle, and at the war map itself. */
export const overlay = (): HTMLElement | null =>
  shown("#pause") && !shown(".gc-dialog") ? $("#pause") : shown(".gc-dialog") ?? $(".about:popover-open") ?? shown("#vote") ?? (shown("#modal") ? $("#modal-body") : null);

/** A name for a control that a redraw keeps: its id, or the data it was drawn with. The count's buttons carry the number they set, so they go by their label. */
export function keyOf(el: Element): string | null {
  if (el.id) return `#${el.id}`;
  if (!(el instanceof HTMLElement || el instanceof SVGElement)) return null;
  if (el.dataset.callN) return `n:${el.getAttribute("aria-label") ?? "all"}`;
  const data = Object.entries(el.dataset).map(([k, v]) => `${k}=${v}`).join("&");
  return data || null;
}

const can = ":not(:disabled)";
/** Where the pad starts, in order: the play to confirm, a place to pick, something to buy or fight, then the big button. */
const START = [`.confirm${can}`, `.tiles .tile${can}`, `.buy-unit .more${can}`, `[data-place$=":1"]${can}`, `[data-fight]${can}`, `[data-auto]${can}`];
/** The same on a dialog. */
const OVER = ["[data-first]", ".preset", `.hand .order${can}`, `.primary${can}`, `.vote-card:not(.off)`, `button${can}`];
export const startOf = (root: Element): HTMLElement | null => {
  const table = root.matches(".panel, .map");
  for (const s of table ? START : OVER) { const el = (table ? $("#detail") : root)?.querySelector<HTMLElement>(s); if (el) return el; }
  return table ? $(`#end-turn${can}`) : null;
};

const land = (el: HTMLElement | SVGElement | null | undefined) => { el?.focus({ preventScroll: true }); el?.scrollIntoView({ block: "nearest", inline: "nearest" }); };
export const worldOf = (id: string | null) => (id ? document.querySelector<SVGElement>(`.system[data-system="${id}"]`) : null);

/** After a redraw: focus goes back to the control named `key`, or to where this screen starts. Only while the pad is in use. */
export function settle(key: string | null) {
  if (!onPad()) return;
  const top = overlay(), root = top ?? $(".panel")!;
  const same = key ? [...(top ?? $(".war-room")!).querySelectorAll<HTMLElement>("button:not(:disabled), summary, input, select, [tabindex]")].find((e) => keyOf(e) === key) : null;
  land(same ?? startOf(root));
}

export function mountPadNav(o: PadNav) {
  const menu = createPadMenu({
    scope: () => overlay() ?? (o.table() ? [$(".panel")!, $(".map")!] : null),
    first: startOf, key: keyOf,
    onA(el) {
      // A world picked: on to what can be done there. B comes back to it.
      if (!el.matches(".system")) return false;
      el.dispatchEvent(new MouseEvent("click", { bubbles: true }));
      land(startOf($(".panel")!));
      return true;
    },
    onB: o.back,
    onStart: o.pause,
    onShoulder: (d) => { if (!overlay()) o.phase(d); },
    onTrigger: (d) => { if (!overlay()) o.deck(d); },
  });
  let y = false;
  const frame = (now: number) => {
    requestAnimationFrame(frame);
    const free = menu.step(now), down = !!firstPad()?.buttons[3]?.pressed;
    if (down && !y && free && !overlay()) o.next();
    // The right stick scrolls what is on top: a list of facts has nothing in it to focus.
    const push = firstPad()?.axes[3] ?? 0;
    if (free && Math.abs(push) > 0.25) (overlay()?.closest(".gc-dialog")?.querySelector(".gc-card") ?? $("#pause:not([hidden]) .pause-menu") ?? overlay() ?? $(".panel"))?.scrollBy(0, push * 14);
    y = down;
  };
  requestAnimationFrame(frame);
  return { menu, land };
}

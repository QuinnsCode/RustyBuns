// The Apps tab of the logo menu (shell.ts), the same on every page: Qollab Studio's apps as candy bars, then the
// other places by name, each carrying the room you came from (way.ts). Where you are now is marked.
import { candyBar, candyOf } from "./candy-bar.ts";
import type { PathId } from "./paths.ts";
import { doors, placeAt, PLACES, type Here } from "./way.ts";

/** The apps in the logo menu, in its two columns' order. */
export const MENU_APPS: readonly PathId[] = ["amps", "builder", "daw", "instruments", "speakers", "planner"];
/** The pages that carry this room along (?room, ?studio), so their Back comes here. */
const CARRY: Partial<Record<PathId, Here>> = { amps: "amp", builder: "builder", speakers: "speakers", daw: "desk" };
/** The places with no candy bar, under the apps. */
const MORE: readonly Here[] = ["jam", "gear", "remote", "surface"];

/** An app's page, carrying this room along when it's one of the pages that do (its Back comes here). */
export function appLink(id: PathId, href: string): string {
  const to = CARRY[id];
  return (to && doors("jam", location.search).find((d) => d.to === to)?.href) || href;
}

export function appsList(): HTMLElement[] {
  const here = placeAt(location.pathname);
  const apps = document.createElement("div"); apps.className = "qs-candies";
  for (const id of MENU_APPS) {
    const c = candyOf(id), a = candyBar({ ...c, href: appLink(id, c.href) });
    if (here ? CARRY[id] === here : new URL(c.href, location.href).pathname === location.pathname) a.setAttribute("aria-current", "page");
    apps.append(a);
  }
  const more = document.createElement("nav"); more.className = "qs-pm-more"; more.setAttribute("aria-label", "More places");
  for (const d of doors("paths", location.search)) {
    if (!MORE.includes(d.to)) continue;
    const a = Object.assign(document.createElement("a"), { href: d.href, textContent: PLACES[d.to].label, title: d.title });
    a.dataset.to = d.to;
    if (d.to === here) a.setAttribute("aria-current", "page");
    more.append(a);
  }
  return [apps, more];
}

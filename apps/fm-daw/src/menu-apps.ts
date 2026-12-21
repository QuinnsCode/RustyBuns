// The Apps tab of the logo menu (shell.ts), the same on every page: Qollab Studio's apps as candy bars under the
// Green Room's own divisions (Learn, 3D Sandbox, Make Music, Circuit Sandbox: src/green-room-layout.ts), then the two
// remotes, each carrying the room you came from (way.ts). Where you are now is marked.
import { candyBar, candyOf } from "./candy-bar.ts";
import { appsIn, FRESH, SECTION_SAY, SECTIONS } from "./green-room-layout.ts";
import type { PathId } from "./paths.ts";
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

function section(say: string, list: HTMLElement): HTMLElement {
  const s = document.createElement("section"); s.className = "qs-pm-sec"; s.setAttribute("aria-label", say);
  s.append(Object.assign(document.createElement("h3"), { textContent: say }), list);
  return s;
}

export function appsList(): HTMLElement[] {
  const here = placeAt(location.pathname);
  const groups = SECTIONS.filter((s) => s !== "favorites" && s !== "recent").map((s) => {
    const apps = document.createElement("div"); apps.className = "qs-candies";
    for (const id of appsIn(FRESH, s)) {
      const c = candyOf(id), a = candyBar({ ...c, href: appLink(id, c.href) }), at = new URL(c.href, location.href);
      // an app that is a panel of another's page (Live Show, #party in Stage Builder) isn't where you are
      if (here ? CARRY[id] === here : !at.hash && at.pathname === location.pathname) a.setAttribute("aria-current", "page");
      apps.append(a);
    }
    return section(SECTION_SAY[s], apps);
  });
  const remotes = document.createElement("div"); remotes.className = "qs-pm-more";
  for (const d of doors("paths", location.search)) {
    if (!REMOTES.includes(d.to)) continue;
    const a = Object.assign(document.createElement("a"), { href: d.href, textContent: PLACES[d.to].label, title: d.title });
    a.dataset.to = d.to;
    if (d.to === here) a.setAttribute("aria-current", "page");
    remotes.append(a);
  }
  return [...groups, section("Remotes", remotes)];
}

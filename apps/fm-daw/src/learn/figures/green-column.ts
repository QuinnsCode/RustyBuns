// Figure `green-column` (the Tour's "One account, every room.", #7509): the Green Room's column on two screens of one
// account, a phone and a laptop. The column is the Green Room's own: its sections in their order (SECTIONS: Favorites,
// Recent, then Learn, Studio and Event), each app with its rune (runes.ts) and the apps each section lists (`appsIn`).
// Tap an app on either screen and it is `opened` there (first in Recent); in Star mode a tap `starred` it instead. The
// change is kept on the account as the Green Room keeps it (the layout as JSON, read back through `layoutOf`, the same
// guard the Worker's /layout uses) and lands on the other screen a moment later. Here the trip is in the page, no
// network: the real one goes through /layout and the Worker's token check. No sound.
// Presets: data-mode="open|star" (default open), data-start="<path ids, comma separated>" (opened at the start, oldest
// first). The host's data-recent and data-favorites list each, comma separated, once both screens agree.
import { APP_SECTORS, appsIn, FRESH, LAYOUT_MAX, layoutOf, opened, starred, type Layout, type SectionId } from "../../green-room-layout.ts";
import { pathOf, TONES, type PathId } from "../../paths.ts";
import { RUNES } from "../../runes.ts";
import type { MountFigure } from "./index.ts";
import { choice, dataPick, figureFrame, note, setReadout } from "./figure-ui.ts";

const SAY: Record<SectionId, string> = { favorites: "Favorites", recent: "Recent", learn: "Learn", studio: "Studio", event: "Event" };
/** How long the trip to the account and back takes on the page, so the eye can follow it (ms). */
const TRIP = 650;
const APPS = APP_SECTORS.map(([id]) => id);
const isApp = (s: string): s is PathId => (APPS as readonly string[]).includes(s);

const CSS = `
.gc-screens { display: grid; grid-template-columns: minmax(0, 0.8fr) auto minmax(0, 1.2fr); gap: 10px; align-items: center; }
.gc-screen { border: 1px solid var(--qs-line, #2a2f33); border-radius: 16px; padding: 10px; background: var(--qs-bg, #111315); display: grid; gap: 8px; min-width: 0; }
.gc-screen h4 { margin: 0; font: 700 12px var(--q-thin, system-ui, sans-serif); letter-spacing: .08em; text-transform: uppercase; color: var(--qs-soft, #99a2a7); display: flex; gap: 6px; align-items: center; }
.gc-sec { display: grid; gap: 4px; }
.gc-sec > span { font: 600 11px var(--q-thin, system-ui, sans-serif); color: var(--qs-soft, #99a2a7); }
.gc-row { display: flex; flex-wrap: wrap; gap: 4px; min-height: 30px; align-items: center; }
.gc-row em { font-size: 12px; color: var(--qs-soft, #99a2a7); }
.gc .gc-app { position: relative; width: 30px; height: 30px; padding: 0; justify-content: center; border-radius: 9px; background: #0b0d0f; }
.gc .gc-app svg { width: 16px; height: 16px; fill: none; stroke: var(--tone); stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
.gc .gc-app.gc-new::after { content: ""; position: absolute; inset: -4px; border-radius: 13px; border: 2px solid var(--qs-main, #ffb000); animation: gc-halo .6s ease-out forwards; pointer-events: none; }
@keyframes gc-halo { from { opacity: 1; } to { opacity: 0; } }
.gc-hop { display: grid; justify-items: center; gap: 4px; font-size: 11px; color: var(--qs-soft, #99a2a7); text-align: center; max-width: 78px; }
.gc-hop i { width: 12px; height: 12px; border-radius: 50%; background: var(--qs-line, #2a2f33); transition: background .2s; }
.gc-hop[data-busy="1"] i { background: var(--qs-main, #ffb000); }
@media (max-width: 520px) { .gc-screens { grid-template-columns: 1fr; } .gc-hop { max-width: none; grid-auto-flow: column; justify-content: center; align-items: center; } }
@media (pointer: coarse) { .gc .gc-app { width: 44px; height: 44px; } }
@media (prefers-reduced-motion: reduce) { .gc .gc-app.gc-new::after { animation: none; opacity: 0; } }
`;
// lucide (ISC): smartphone, laptop
const PHONE = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect width="14" height="20" x="5" y="2" rx="2" ry="2"/><path d="M12 18h.01"/></svg>';
const LAPTOP = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 5a2 2 0 0 1 2 2v8.526a2 2 0 0 0 .212.897l1.068 2.127a1 1 0 0 1-.9 1.45H3.62a1 1 0 0 1-.9-1.45l1.068-2.127A2 2 0 0 0 4 15.526V7a2 2 0 0 1 2-2z"/><path d="M20.054 15.987H3.946"/></svg>';

export const mount: MountFigure = (el) => {
  let mode = dataPick(el, "mode", ["open", "star"] as const) ?? "open";
  let start: Layout = FRESH;
  for (const id of (el.dataset.start ?? "").split(",").map((s) => s.trim()).filter(isApp)) start = opened(start, id);
  // each screen's own copy, as each browser keeps one until the account answers
  const screens = [{ name: "Phone", icon: PHONE, l: start }, { name: "Laptop", icon: LAPTOP, l: start }];
  let kept = JSON.stringify(start), busy = 0, fresh: PathId | null = null;

  const f = figureFrame(el, "The Green Room's column on a phone and a laptop, signed in to one account: open or star an app on one and the other follows");
  f.root.classList.add("gc");
  const style = document.createElement("style");
  style.textContent = CSS;
  f.root.prepend(style);
  const row = document.createElement("div");
  row.className = "gc-screens";
  const boxes = screens.map(() => document.createElement("div"));
  const hop = document.createElement("div");
  hop.className = "gc-hop";
  hop.innerHTML = "<i></i><span>kept on your account</span>";
  row.append(boxes[0]!, hop, boxes[1]!);
  f.pic.append(row);

  const timers = new Set<ReturnType<typeof setTimeout>>();
  const tap = (who: number, id: PathId) => {
    const s = screens[who]!;
    s.l = mode === "star" ? starred(s.l, id) : opened(s.l, id);
    fresh = id;
    kept = JSON.stringify(s.l);
    busy++;
    draw();
    const t = setTimeout(() => {
      timers.delete(t);
      // the other screen reads the kept layout back through the guard, as a fresh page load would
      screens[1 - who]!.l = layoutOf(JSON.parse(kept));
      busy--;
      draw();
    }, TRIP);
    timers.add(t);
  };

  const draw = () => {
    screens.forEach((s, i) => {
      const box = boxes[i]!;
      box.className = "gc-screen";
      box.innerHTML = `<h4>${s.icon}${s.name}</h4>`;
      for (const sec of s.l.order) {
        const wrap = document.createElement("div"), label = document.createElement("span"), apps = document.createElement("div");
        wrap.className = "gc-sec";
        label.textContent = SAY[sec];
        apps.className = "gc-row";
        const list = appsIn(s.l, sec);
        if (!list.length) apps.innerHTML = `<em>${sec === "favorites" ? "Star an app" : "Open an app"}</em>`;
        for (const id of list) {
          const p = pathOf(id), b = document.createElement("button");
          b.type = "button";
          b.className = "gc-app";
          b.style.setProperty("--tone", TONES[p.sector]);
          b.title = p.name;
          b.setAttribute("aria-label", `${mode === "star" ? "Star" : "Open"} ${p.name} on the ${s.name.toLowerCase()}`);
          b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${RUNES[id].d}"/></svg>`;
          if (id === fresh && (sec === "recent" || sec === "favorites")) b.classList.add("gc-new");
          b.addEventListener("click", () => tap(i, id));
          apps.append(b);
        }
        wrap.append(label, apps);
        box.append(wrap);
      }
    });
    hop.dataset.busy = busy ? "1" : "0";
    const l = screens[0]!.l;
    setReadout(f, [["Recent", String(l.recent.length)], ["Favorites", String(l.favorites.length)], ["Kept", `${kept.length} of ${LAYOUT_MAX} characters`]]);
    if (!busy) { el.dataset.recent = l.recent.join(); el.dataset.favorites = l.favorites.join(); }
  };

  choice(f, "A tap", [{ id: "open", words: "Opens it" }, { id: "star", words: "Stars it" }], mode, (id) => { mode = id; draw(); });
  note(f, "In the real Green Room the layout goes to your account through /layout, so the same column is there on any screen you sign in on. Here the trip stays in this page.");
  draw();
  f.onDispose(() => { for (const t of timers) clearTimeout(t); });
  return f.dispose;
};

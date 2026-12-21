// The jam room's "What you can do here" card and the key strip by the hint (#5395), both drawn from actions.ts.
// The card opens on a text box and two rows, Move around and Place sound equipment; each opens on a little more
// (help-tree.ts), and Show everything lists it all at once.
// The card opens with ?, from the menu, and by itself the first time you walk in; the strip changes with where you are,
// and shows on your first visit only (#7512): after that the keys sit behind ?.
import "./help.css";
import { icon } from "../amp/icons.ts";
import { NOT_YET, card, strip, type Action } from "./actions.ts";
import { ADD, findHelp, helpTop, type Row, type Topic } from "./help-tree.ts";
import { LESSONS, type LessonId } from "./lessons.ts";
import type { SpotKind } from "./room.ts";

const SEEN = "qs-help-seen";
/** The key strip has had its visit in this browser. */
export const STRIP_SEEN = "qs-keystrip-seen";
const ISSUES = "https://github.com/QuinnsCode/RustyBuns/issues/";

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
};
const kbd = (k: string) => el("kbd", undefined, k);

export type Help = ReturnType<typeof mountHelp>;

/**
 * Mounts the card (closed) and the strip; `seat` says where you sit now (null: walking), `onToggle` hears it open or
 * close, `learn` starts a setup lesson (lessons.ts) and `add` opens the Add panel.
 */
export function mountHelp(o: { parent: HTMLElement; hint: HTMLElement; seat: () => SpotKind | null; onToggle?: (open: boolean) => void; learn: (id: LessonId) => void; add?: () => void }) {
  const box = el("section"), panel = el("div", "help-card"), bar = el("div");
  box.id = "help"; box.hidden = true;
  box.setAttribute("role", "dialog"); box.setAttribute("aria-label", "What you can do here");
  bar.id = "keystrip";
  box.append(panel);
  document.body.append(box); // over the see-through keys and the lane, which hang on the body too
  o.parent.append(bar);
  box.addEventListener("click", (e) => { if (e.target === box) close(); });

  let drawnFor: string | null = null, stripFor: string | null = null;
  // the strip's one visit: this page load, if it never had one before
  let stripOn = false;
  try { stripOn = !localStorage.getItem(STRIP_SEEN); } catch {}
  let stripKept = false;

  // ---- the card: a head and the box that stay, and under them the level you're on, what the words find, or everything ----
  const title = el("h2"), back = el("button", "help-x"), x = el("button", "help-x"), head = el("header");
  back.type = "button"; back.title = "Back"; back.setAttribute("aria-label", "Back"); back.append(icon("chevron-left"));
  x.type = "button"; x.title = "Close (Esc or ?)"; x.setAttribute("aria-label", "Close"); x.append(icon("x"));
  x.addEventListener("click", () => close());
  head.append(back, title, x);
  const find = el("input", "help-find"), body = el("div", "help-body");
  find.type = "search"; find.placeholder = "Type a word: walk, guitar, speaker"; find.autocomplete = "off"; find.setAttribute("aria-label", "What do you want to do?");
  const foot = el("footer"), every = el("button", "help-every", "Show everything"), ok = el("button", "help-ok", "Got it");
  every.type = ok.type = "button";
  ok.addEventListener("click", () => close());
  foot.append(every, ok);
  panel.append(head, find, body, foot);

  /** The topics opened, outermost first; none on the first level. */
  let path: string[] = [], everything = false;
  const go = (to: string[], all = false) => { path = to; everything = all; find.value = ""; draw(o.seat()); panel.scrollTop = 0; };
  back.addEventListener("click", () => { go(path.slice(0, -1)); (body.querySelector("button") ?? find).focus(); });
  every.addEventListener("click", () => go([], true));
  find.addEventListener("input", () => draw(o.seat()));
  find.addEventListener("keydown", (e) => { if (e.key === "Enter" && find.value.trim()) body.querySelector("button")?.click(); });
  // typing here plays, walks and mutes nothing: the room's own keys listen on the document. Esc still gets there
  box.addEventListener("keydown", (e) => {
    if (e.key === "?" && !(e.target === find && find.value)) { e.preventDefault(); close(); }
    if (e.key !== "Escape") e.stopPropagation();
  });

  /** The topics `path` names, as far as they're there now (standing up takes Your keys now away). */
  function opened(top: Row[]): Topic[] {
    const out: Topic[] = [];
    let rows = top;
    for (const id of path) {
      const hit = rows.find((r) => r.t === "topic" && r.topic.id === id);
      if (hit?.t !== "topic") break;
      out.push(hit.topic); rows = hit.topic.rows;
    }
    return out;
  }
  const rowsNow = (seat: SpotKind | null) => { const top = helpTop(seat); return find.value.trim() ? findHelp(find.value, seat) : opened(top).at(-1)?.rows ?? top; };

  function draw(seat: SpotKind | null) {
    const at = opened(helpTop(seat)), typed = find.value.trim();
    path = at.map((t) => t.id);
    title.textContent = typed || everything ? "What you can do here" : at.at(-1)?.title ?? "What do you want to do?";
    back.hidden = !typed && !everything && !at.length;
    every.hidden = everything && !typed;
    if (everything && !typed) body.replaceChildren(...allOfIt(seat));
    else {
      const rows = rowsNow(seat), ul = el("ul", "help-rows");
      ul.append(...rows.map(rowEl));
      body.replaceChildren(rows.length ? ul : el("p", "help-none", "Nothing by that name. Try walk, guitar or speaker."));
    }
    drawnFor = String(seat);
  }
  function rowEl(r: Row): HTMLElement {
    if (r.t === "key") return line(r.action);
    const li = el("li"), b = el("button", "help-row");
    b.type = "button";
    const put = (i: string, name: string, more: string, run: () => void) => {
      const words = el("span");
      words.append(el("b", undefined, name), el("small", undefined, more));
      b.append(icon(i), words);
      b.addEventListener("click", run);
    };
    if (r.t === "topic") {
      const t = r.topic;
      b.dataset.topic = t.id;
      put(t.icon, t.title, t.line, () => { go(pathTo(t.id)); (body.querySelector("button") ?? find).focus(); });
      b.append(icon("chevron-right"));
    } else if (r.t === "add") {
      b.dataset.topic = "add";
      // no close(): that hands the mouse back to the room, and the Add panel needs it
      put(ADD.icon, ADD.title, ADD.line, () => { box.hidden = true; o.add?.(); });
    } else {
      const l = r.lesson;
      b.dataset.lesson = l.id;
      put("graduation-cap", l.title, l.blurb, () => { close(); o.learn(l.id); });
    }
    li.append(b);
    return li;
  }
  /** The topics down to this one, so Back from a found topic goes up a level, not out. */
  function pathTo(id: string, rows = helpTop(o.seat())): string[] {
    for (const r of rows) {
      if (r.t !== "topic") continue;
      if (r.topic.id === id) return [id];
      const under = pathTo(id, r.topic.rows);
      if (under.length) return [r.topic.id, ...under];
    }
    return [];
  }

  /** Show everything: every lesson, then every key by where it works. */
  function allOfIt(seat: SpotKind | null): HTMLElement[] {
    const groups = el("div", "help-groups");
    for (const g of card(seat)) {
      const sec = el("section", g.here ? "here" : undefined), t = el("h3", undefined, g.title);
      if (g.here) t.append(el("small", undefined, "you are here"));
      const ul = el("ul");
      for (const a of g.actions) ul.append(line(a));
      sec.append(t, ul);
      groups.append(sec);
    }
    const later = el("section", "help-later"), ul = el("ul");
    for (const n of NOT_YET) {
      const li = el("li"), a = el("a", undefined, `#${n.issue}`);
      a.href = ISSUES + n.issue; a.target = "_blank"; a.rel = "noopener";
      const words = el("span");
      words.append(el("b", undefined, n.what), document.createTextNode(`: ${n.today}. `), a);
      li.append(icon("clock"), words);
      ul.append(li);
    }
    later.append(el("h3", undefined, "Not in this room yet"), ul);
    return [learnRow(o.learn), groups, ...(NOT_YET.length ? [later] : [])];
  }
  /** The setup lessons as buttons: one starts it at the gear wall and closes the card. */
  function learnRow(learn: (id: LessonId) => void) {
    const sec = el("section", "help-learn"), t = el("h3", undefined, "Learn to set it up"), row = el("div", "help-lessons");
    for (const l of LESSONS) {
      const b = el("button", "help-lesson");
      b.type = "button"; b.dataset.lesson = l.id;
      b.append(icon("graduation-cap"), el("b", undefined, l.title), el("span", undefined, l.blurb));
      b.addEventListener("click", () => { close(); learn(l.id); });
      row.append(b);
    }
    sec.append(t, row);
    return sec;
  }
  function line(a: Action) {
    const li = el("li");
    li.append(icon(a.icon), kbd(a.key), el("span", undefined, a.does));
    return li;
  }

  /** Opens on the first level, or on a topic (help-tree.ts). */
  function open(topic?: string) {
    go(topic ? pathTo(topic) : []);
    box.hidden = false;
    // a touch screen would throw its keyboard over the rows
    if (matchMedia("(pointer: fine)").matches) find.focus();
    try { localStorage.setItem(SEEN, "1"); } catch {}
    o.onToggle?.(true);
  }
  function close() {
    if (box.hidden) return;
    box.hidden = true;
    o.onToggle?.(false);
  }
  document.addEventListener("keydown", (e) => { if (!box.hidden && e.code === "Escape") close(); });

  // the strip sits just above the hint, however many lines the hint takes, and the see-through keys above the strip
  const place = () => {
    const at = 40 + o.hint.offsetHeight + 8;
    bar.style.bottom = `${at}px`;
    document.documentElement.style.setProperty("--qs-above-strip", `${Math.max(86, at + (bar.hidden ? 0 : bar.offsetHeight) + 8)}px`);
  };
  const watch = new ResizeObserver(place);
  watch.observe(o.hint); watch.observe(bar);
  place();

  return {
    open, close,
    toggle: () => (box.hidden ? open() : close()),
    isOpen: () => !box.hidden,
    /** Never opened in this browser: the first walk in shows it. */
    firstTime: () => { try { return !localStorage.getItem(SEEN); } catch { return false; } },
    /** Each frame: the strip for where you are (hidden off the play phase), and the open card redrawn if you moved seat. */
    frame(playing: boolean) {
      bar.hidden = !playing || !stripOn;
      if (playing && stripOn && !stripKept) { stripKept = true; try { localStorage.setItem(STRIP_SEEN, "1"); } catch {} }
      const seat = o.seat(), key = String(seat);
      if (playing && key !== stripFor) {
        bar.replaceChildren(...strip(seat).map((a) => { const s = el("span"); s.append(kbd(a.key), document.createTextNode(` ${a.short}`)); s.title = a.does; return s; }));
        stripFor = key;
      }
      if (!box.hidden && key !== drawnFor) draw(seat);
    },
    /** What a probe reads: open or not, the topics opened, and the card's groups and strip as text. */
    state: () => ({ open: !box.hidden, path, strip: strip(o.seat()).map((a) => `${a.key} ${a.short}`), card: card(o.seat()).map((g) => ({ title: g.title, here: g.here, actions: g.actions.map((a) => `${a.key}: ${a.does}`) })) }),
  };
}

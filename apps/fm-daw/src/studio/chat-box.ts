// The room's chat, by itself (it was the foot of the people panel, social.ts): one button by the people button, and one
// box. On a desktop the box sits bottom right and the room plays on beside it. On a phone it is a sheet: half the screen
// to read, dragged up for all of it, and all of it while you type, above the phone's keyboard. Closed, a new line shows
// for a moment under the button. The lines are the sesh's own (src/chat.ts). The studio and QDAW (ui/RoomChat.tsx) both
// mount this one; what only QDAW gives it is `name` (your name, at the top) and `layout` (the size your profile keeps).
// The sesh's maker gets a delete on each line; a deleted line keeps its place, so the log doesn't jump.
import "./chat-box.css";
import { heard, LINE_MAX, nameOf, NAME_MAX, noChat, type ChatServer, type ChatView } from "../chat.ts";
import { CHAT_MAX_H, CHAT_MIN_H, type ChatLayout } from "../profile.ts";
import { el, svg, symbol } from "./symbol.ts";

export interface ChatDeps {
  send(text: string): void;
  /** Delete a line for everyone. Only the sesh's maker is offered it, and the World checks. */
  unsay(id: number): void;
  online(): boolean;
  /** Whether you hold the Speak grant: without it the World passes on no line of yours. */
  maySpeak(): boolean;
  /** The box is opening: the room lets go of the mouse and any held notes. */
  opened(): void;
  /** Your name in the sesh, picked in the box's top. Left out, the page has its own place for it. */
  name?: { get(): string; set(name: string): void };
  /** Open, wide and height as they are kept for you: the box follows `get` on every redraw. Left out, it starts closed. */
  layout?: { get(): ChatLayout; set(l: ChatLayout): void };
}

/** A new line stays this long under the button while the chat is closed. */
const PEEK_MS = 4_000;
/** How far (px) a drag on the sheet's top goes before it means the next size up or down. */
const DRAG_PX = 40;
/** A sheet, not a box: a phone, upright or on its side (chat-box.css has the same line). */
const SHEET = "(max-width: 520px), (pointer: coarse) and (max-height: 520px)";

/** The size a drag of `dy` px (down is positive) leaves the sheet at, or null for closed. */
function sizeAfter(full: boolean, dy: number): "half" | "full" | null {
  if (dy <= -DRAG_PX) return "full";
  if (dy >= DRAG_PX) return full ? "half" : null;
  return full ? "full" : "half";
}

export function mountChat(d: ChatDeps) {
  let chat = noChat(), unread = 0, open = false, busy = false, shown = false, peekTimer = 0;
  const sheet = matchMedia(SHEET), off = new AbortController(), { signal } = off;
  const badge = el("span", { className: "social-badge", hidden: true });
  const button = el("button", { type: "button", id: "chat-open", title: "Chat", hidden: true, innerHTML: svg("chat") });
  button.append(badge);
  button.setAttribute("aria-expanded", "false");
  const peek = el("button", { type: "button", id: "chat-peek", hidden: true });

  const log = el("ol", { className: "chat-lines" });
  log.setAttribute("aria-live", "polite");
  const input = el("input", { maxLength: LINE_MAX, autocomplete: "off", enterKeyHint: "send" });
  input.setAttribute("aria-label", "Message");
  const send = el("button", { className: "social-symbol", title: "Send", innerHTML: svg("send") });
  send.setAttribute("aria-label", "Send");
  // pressing Send keeps the field focused, or a phone's keyboard drops after every line
  send.addEventListener("pointerdown", (e) => e.preventDefault());
  const form = el("form", {}, input, send);
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    if (!input.value.trim() || input.disabled) return;
    d.send(input.value);
    input.value = "";
  });
  const host = el("span", { className: "chat-host", title: "You started this sesh: you can delete lines", hidden: true }, "host");
  const who = d.name ? el("input", { className: "chat-name", maxLength: NAME_MAX, placeholder: "Your name", autocomplete: "off" }) : null;
  const wider = d.layout ? symbol("wide", "Wider", () => { if (d.layout) { const l = d.layout.get(); d.layout.set({ ...l, wide: !l.wide }); } }) : null;
  wider?.classList.add("chat-wide");
  const head = el("header", {}, ...(who ? [who] : [el("h2", {}, "Chat")]), host, el("span", { className: "spacer" }), ...(wider ? [wider] : []), symbol("x", "Close chat", () => toggle(false)));
  const box = el("section", { id: "chat", hidden: true }, head, log, form);
  box.setAttribute("aria-label", "Chat");
  // what you type here is words, not the room's keys (WASD, Space); a browser or menu shortcut still gets through
  for (const type of ["keydown", "keyup"] as const) box.addEventListener(type, (e) => {
    if (e.key === "Escape") toggle(false);
    if (!e.metaKey && !e.ctrlKey) e.stopPropagation();
  });

  if (who) {
    who.setAttribute("aria-label", "Your name");
    who.addEventListener("keydown", (e) => { if (e.key === "Enter") who.blur(); });
    who.addEventListener("blur", () => { const n = who.value.trim(); if (n && n !== d.name?.get()) d.name?.set(n); else draw(); });
  }
  // the box's height is its top edge, dragged (a desktop's: a sheet has its own sizes)
  if (d.layout) {
    const layout = d.layout, grip = el("div", { className: "chat-grip", title: "Drag to resize" });
    let y0 = 0, h0 = 0, held = false;
    const fitted = (y: number) => Math.round(Math.min(CHAT_MAX_H, innerHeight - 80, Math.max(CHAT_MIN_H, h0 + y0 - y)));
    grip.addEventListener("pointerdown", (e) => { e.preventDefault(); grip.setPointerCapture(e.pointerId); held = true; y0 = e.clientY; h0 = box.offsetHeight; });
    grip.addEventListener("pointermove", (e) => { if (held) box.style.setProperty("--chat-tall", `${fitted(e.clientY)}px`); });
    grip.addEventListener("pointerup", (e) => { if (!held) return; held = false; layout.set({ ...layout.get(), h: fitted(e.clientY) }); });
    grip.addEventListener("pointercancel", () => { held = false; follow(); });
    box.prepend(grip);
  }

  // ---- the sheet: half, full, and full above the keyboard while you type ----
  const size = (to: "half" | "full") => { box.dataset.size = to; };
  const bottom = () => { log.scrollTop = log.scrollHeight; };
  size("half");
  // a phone's keyboard covers the page rather than shrinking it: the visual viewport is what's left in sight
  const seen = window.visualViewport;
  function fit() {
    if (!open || !seen) return;
    box.style.setProperty("--chat-top", `${seen.offsetTop}px`);
    box.style.setProperty("--chat-h", `${seen.height}px`);
    bottom();
  }
  seen?.addEventListener("resize", fit, { signal });
  seen?.addEventListener("scroll", fit, { signal });
  for (const field of who ? [input, who] : [input]) {
    field.addEventListener("focus", () => { busy = true; box.classList.add("typing"); bottom(); });
    field.addEventListener("blur", () => { box.classList.remove("typing"); bottom(); });
  }

  let from: number | null = null;
  head.addEventListener("pointerdown", (e) => {
    if (!sheet.matches || (e.target instanceof Element && e.target.closest("button, input"))) return;
    from = e.clientY;
    head.setPointerCapture(e.pointerId);
  });
  head.addEventListener("pointermove", (e) => { if (from !== null) box.style.translate = `0 ${Math.max(0, e.clientY - from)}px`; });
  const drop = (dy: number) => {
    if (from === null) return;
    from = null; box.style.translate = "";
    const to = sizeAfter(box.dataset.size === "full" || box.classList.contains("typing"), dy);
    if (!to) return void toggle(false);
    if (to === "half") input.blur();
    size(to); bottom();
  };
  head.addEventListener("pointerup", (e) => drop(e.clientY - (from ?? e.clientY)));
  head.addEventListener("pointercancel", () => drop(0));

  // a press on the room: a sheet closes (once the finger is up, so that press sits you nowhere); a desktop's box stays, and the room has the keys again
  let outside = false;
  const isOut = (t: EventTarget | null) => !(t instanceof Node && (box.contains(t) || button.contains(t) || peek.contains(t)));
  document.addEventListener("pointerdown", (e) => {
    outside = open && isOut(e.target);
    if (!open) return;
    if (!outside) busy = true;
    else if (!sheet.matches) { busy = false; input.blur(); }
  }, { capture: true, signal });
  document.addEventListener("pointerup", (e) => { if (outside && sheet.matches && isOut(e.target)) toggle(false); outside = false; }, { capture: true, signal });

  // ---- the lines ----
  function draw() {
    const online = d.online() && !!chat.you, may = online && d.maySpeak();
    input.disabled = send.disabled = !may;
    input.placeholder = may ? "Say something" : online ? "Listen only: no Speak grant" : "Chat comes with the room";
    // stay on the newest line, unless you scrolled up to read
    const low = log.scrollHeight - log.scrollTop - log.clientHeight < 24;
    host.hidden = !chat.host;
    if (who && document.activeElement !== who) who.value = d.name?.get() ?? "";
    // the delete you had tabbed to keeps the keys when a new line redraws them
    const at = document.activeElement instanceof HTMLElement && log.contains(document.activeElement) ? document.activeElement.dataset.line : undefined;
    const rows = chat.lines.map((l) => {
      const row = el("li", { className: l.deleted ? "deleted" : l.from === chat.you ? "mine" : "", title: new Date(l.at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) },
        el("b", {}, l.from === chat.you ? "You" : nameOf(chat, l.from)), " ", l.deleted ? "message deleted" : l.text);
      if (!chat.host || l.deleted) return row;
      const del = symbol("trash", "Delete for everyone", () => d.unsay(l.id));
      del.classList.add("chat-del"); del.dataset.line = String(l.id);
      row.prepend(del);
      return row;
    });
    log.replaceChildren(...(rows.length ? rows : [el("li", { className: "none" }, "Nobody has said anything yet.")]));
    if (at) log.querySelector<HTMLElement>(`[data-line="${at}"]`)?.focus();
    if (low) bottom();
  }
  function count() {
    badge.hidden = !unread; badge.textContent = unread > 9 ? "9+" : String(unread);
    button.setAttribute("aria-label", unread ? `Chat, ${unread} new` : "Chat");
  }
  function hush() { clearTimeout(peekTimer); peek.hidden = true; }
  function pop(who: string, text: string) {
    hush();
    peek.replaceChildren(el("b", {}, who), " ", text);
    peek.hidden = false;
    peekTimer = window.setTimeout(hush, PEEK_MS);
  }
  /** Open or closed, wide and height, as they are kept for you. */
  function follow() {
    if (!d.layout) return;
    const l = d.layout.get();
    box.classList.toggle("wide", l.wide);
    box.style.setProperty("--chat-tall", `${l.h}px`);
    if (wider) { const words = l.wide ? "Narrower" : "Wider"; wider.innerHTML = svg(l.wide ? "narrow" : "wide"); wider.title = words; wider.setAttribute("aria-label", words); }
    if (shown) set(l.open, false);
  }
  function toggle(to = !open) {
    if (to === open) return open;
    if (d.layout) d.layout.set({ ...d.layout.get(), open: to });
    return set(to, true);
  }
  /** `byHand`: you opened it, so on a desktop the field takes the keys. */
  function set(to: boolean, byHand: boolean) {
    if (to === open) return open;
    open = to; busy = to && byHand;
    box.hidden = !open;
    button.setAttribute("aria-expanded", String(open));
    if (!open) { input.blur(); who?.blur(); return open; }
    if (byHand) d.opened();
    size("half"); hush();
    unread = 0; count(); draw(); fit(); bottom();
    // a phone's keyboard waits for a tap on the field: opening is for reading
    if (byHand && !sheet.matches) input.focus();
    return open;
  }
  button.addEventListener("click", () => { if (!toggle()) button.blur(); });
  peek.addEventListener("click", () => toggle(true));
  count();
  document.body.append(button, peek, box);

  /** The chat as the page has it now. Lines newer than the last one here are news, but not the ones a room opens with. */
  function see(next: ChatView) {
    const last = chat.lines.at(-1)?.id ?? 0, news = chat.you && !open ? next.lines.filter((l) => l.id > last && !l.deleted && l.from !== next.you) : [];
    chat = next;
    const newest = news.at(-1);
    if (newest) { unread += news.length; count(); if (shown) pop(nameOf(chat, newest.from), newest.text); }
    if (open) draw();
  }

  return {
    button,
    see,
    /** One chat message from the room. */
    heard: (m: ChatServer) => see(heard(chat, m)),
    /** The button is up only while you're in the room. */
    show(to: boolean) { shown = to; button.hidden = !to; if (to) follow(); else { hush(); set(false, false); } },
    /** The room's grants changed (whether you may speak), or what is kept for you did. */
    redraw() { follow(); if (open) draw(); },
    /** Off the page for good. */
    remove() { hush(); off.abort(); button.remove(); peek.remove(); box.remove(); },
    open: toggle,
    isOpen: () => open,
    /** The chat has the keys and the mouse: always on a sheet, and on a desktop until you press the room. */
    busy: () => open && (busy || sheet.matches),
    state: () => ({ open, unread, lines: chat.lines.filter((l) => !l.deleted).map((l) => ({ who: nameOf(chat, l.from), mine: l.from === chat.you, text: l.text })) }),
  };
}

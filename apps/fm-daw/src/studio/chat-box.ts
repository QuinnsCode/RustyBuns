// The room's chat, by itself (it was the foot of the people panel, social.ts): one button by the people button, and one
// box. On a desktop the box sits bottom right and the room plays on beside it. On a phone it is a sheet: half the screen
// to read, dragged up for all of it, and all of it while you type, above the phone's keyboard. Closed, a new line shows
// for a moment under the button. The lines are the sesh's own (src/chat.ts), the same ones QDAW shows.
import "./chat-box.css";
import { heard, LINE_MAX, nameOf, noChat, type ChatServer } from "../chat.ts";
import { el, svg, symbol } from "./social.ts";

export interface ChatDeps {
  send(text: string): void;
  online(): boolean;
  /** Whether you hold the Speak grant: without it the World passes on no line of yours. */
  maySpeak(): boolean;
  /** The box is opening: the room lets go of the mouse and any held notes. */
  opened(): void;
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
  const sheet = matchMedia(SHEET);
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
  const head = el("header", {}, el("h2", {}, "Chat"), symbol("x", "Close chat", () => toggle(false)));
  const box = el("section", { id: "chat", hidden: true }, head, log, form);
  box.setAttribute("aria-label", "Chat");
  // what you type here is words, not the room's keys (WASD, Space); a browser or menu shortcut still gets through
  for (const type of ["keydown", "keyup"] as const) box.addEventListener(type, (e) => {
    if (e.key === "Escape") toggle(false);
    if (!e.metaKey && !e.ctrlKey) e.stopPropagation();
  });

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
  seen?.addEventListener("resize", fit);
  seen?.addEventListener("scroll", fit);
  input.addEventListener("focus", () => { busy = true; box.classList.add("typing"); bottom(); });
  input.addEventListener("blur", () => { box.classList.remove("typing"); bottom(); });

  let from: number | null = null;
  head.addEventListener("pointerdown", (e) => {
    if (!sheet.matches || (e.target instanceof Element && e.target.closest("button"))) return;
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
  }, true);
  document.addEventListener("pointerup", (e) => { if (outside && sheet.matches && isOut(e.target)) toggle(false); outside = false; }, true);

  // ---- the lines ----
  function draw() {
    const online = d.online() && !!chat.you, may = online && d.maySpeak();
    input.disabled = send.disabled = !may;
    input.placeholder = may ? "Say something" : online ? "Listen only: no Speak grant" : "Chat comes with the room";
    // stay on the newest line, unless you scrolled up to read
    const low = log.scrollHeight - log.scrollTop - log.clientHeight < 24;
    const rows = chat.lines.filter((l) => !l.deleted).slice(-60).map((l) =>
      el("li", { className: l.from === chat.you ? "mine" : "" }, el("b", {}, l.from === chat.you ? "You" : nameOf(chat, l.from)), " ", l.text));
    log.replaceChildren(...(rows.length ? rows : [el("li", { className: "none" }, "Nobody has said anything yet.")]));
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
  function toggle(to = !open) {
    if (to === open) return open;
    open = busy = to;
    box.hidden = !open;
    button.setAttribute("aria-expanded", String(open));
    if (!open) { input.blur(); return open; }
    d.opened();
    size("half"); hush();
    unread = 0; count(); draw(); fit(); bottom();
    // a phone's keyboard waits for a tap on the field: opening is for reading
    if (!sheet.matches) input.focus();
    return open;
  }
  button.addEventListener("click", () => { if (!toggle()) button.blur(); });
  peek.addEventListener("click", () => toggle(true));
  count();
  document.body.append(button, peek, box);

  return {
    button,
    /** One chat message from the room. */
    heard(m: ChatServer) {
      chat = heard(chat, m);
      if (m.t === "line" && !open && m.line.from !== chat.you) { unread++; count(); if (shown) pop(nameOf(chat, m.line.from), m.line.text); }
      if (open) draw();
    },
    /** The button is up only while you're in the room. */
    show(to: boolean) { shown = to; button.hidden = !to; if (!to) { hush(); toggle(false); } },
    /** The room's grants changed: whether you may speak. */
    redraw() { if (open) draw(); },
    open: toggle,
    isOpen: () => open,
    /** The chat has the keys and the mouse: always on a sheet, and on a desktop until you press the room. */
    busy: () => open && (busy || sheet.matches),
    state: () => ({ open, unread, lines: chat.lines.filter((l) => !l.deleted).map((l) => ({ who: nameOf(chat, l.from), mine: l.from === chat.you, text: l.text })) }),
  };
}

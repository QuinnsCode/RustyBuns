// Who a menu's settings belong to, said the same way at the top of every one: yours (the You menu), the event's (the
// show desk and what each person may do) or the admin's (the room card's Setup, the owner's alone). A setting stands
// under one of these and never two, so nobody dims a room for everyone from a menu that is meant to be only theirs.
import { icon } from "./amp/icons.ts";

export type Level = "you" | "event" | "admin";
const LEVELS: Record<Level, { name: string; line: string; icon: string }> = {
  you: { name: "Your settings", line: "Yours alone. The room stays as it is.", icon: "user-round" },
  event: { name: "Event settings", line: "Everyone in the room gets this.", icon: "users" },
  admin: { name: "Admin settings", line: "Only the owner. Changes the room for everyone.", icon: "lock" },
};

/** The line a menu opens with: whose settings these are, and who a change reaches (`line`: said another way). */
export function scopeLine(level: Level, line = LEVELS[level].line): HTMLElement {
  const box = document.createElement("div"), words = document.createElement("div");
  const name = document.createElement("b"), small = document.createElement("small");
  box.className = "scope-line"; box.dataset.level = level;
  // the colours are the menu's own: each menu has its palette, and this stands in all of them
  box.style.cssText = "display:flex;align-items:center;gap:10px;margin:0 0 12px;padding:8px 12px;border-radius:10px;border:1px solid color-mix(in srgb,currentColor 22%,transparent);font:400 13px/1.35 system-ui,sans-serif";
  name.style.cssText = "display:block;font:600 14px/1.3 system-ui,sans-serif";
  small.style.cssText = "display:block;font-size:13px;opacity:.8";
  name.textContent = LEVELS[level].name; small.textContent = line;
  words.append(name, small);
  box.append(icon(LEVELS[level].icon, 18), words);
  return box;
}

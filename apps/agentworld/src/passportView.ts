// Your passport in the galaxy (passport.ts is the server's side): a button by your robot's, and a small card with
// "N of M worlds visited". Stepping onto a neighbour's plot stamps it; signed out, nothing is sent (no token, no call).
import { getJson } from "@rustybuns/util/http";
import { bearer } from "./account.ts";
import { PassportReply } from "./passport.ts";

/** Lucide's `stamp`. */
const STAMP_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 13V8.5C14 7 15 7 15 5a3 3 0 0 0-6 0c0 2 1 2 1 3.5V13"/><path d="M20 15.5a2.5 2.5 0 0 0-2.5-2.5h-11A2.5 2.5 0 0 0 4 15.5V17a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1z"/><path d="M5 22h14"/></svg>';

/** Your passport as the server last said, kept while the page is open. */
let kept: PassportReply | null = null;

const door = async (method: "GET" | "POST" | "DELETE", body?: unknown) => {
  const auth = await bearer();
  if (!auth.authorization) return null;
  const got = await getJson("/api/galaxy/passport", PassportReply, body === undefined
    ? { method, headers: auth }
    : { method, headers: { ...auth, "content-type": "application/json" }, body: JSON.stringify(body) });
  if (got) kept = got;
  return got;
};

export interface PassportView { load(): Promise<void>; stamp(id: string): Promise<void>; open(): void; close(): void; clear(): Promise<void>; shown(): boolean }

/** What a test or the probe reads: how many stamps, how many worlds there are, which plot ids, and whether it is up. */
export const passportState = (view: PassportView | null) =>
  ({ stamps: kept?.stamps.length ?? 0, worlds: kept?.worlds ?? 0, visited: kept?.stamps.map((s) => s.id) ?? [], open: view?.shown() ?? false });

export function passportView(layer: HTMLElement): PassportView {
  const button = layer.appendChild(document.createElement("button"));
  button.type = "button";
  button.className = "galaxy-passport";
  button.title = "My passport";
  button.setAttribute("aria-label", "My passport");
  button.innerHTML = STAMP_ICON;
  const card = layer.appendChild(document.createElement("div"));
  card.className = "passport-card";
  card.setAttribute("role", "dialog");
  card.setAttribute("aria-label", "My passport");
  card.hidden = true;
  const count = card.appendChild(document.createElement("p"));
  count.className = "passport-count";
  const bar = card.appendChild(document.createElement("div"));
  bar.className = "passport-bar";
  const fill = bar.appendChild(document.createElement("i"));
  const clear = card.appendChild(document.createElement("button"));
  clear.type = "button";
  clear.className = "passport-clear";
  clear.textContent = "Clear stamps";
  const draw = () => {
    const n = kept?.stamps.length ?? 0, m = kept?.worlds ?? 0;
    count.innerHTML = `<b>${n}</b> of ${m} worlds visited`;
    fill.style.width = `${m ? Math.min(100, (n / m) * 100) : 0}%`;
  };
  const view: PassportView = {
    load: async () => { await door("GET"); draw(); },
    stamp: async (id) => {
      if (kept?.stamps.some((s) => s.id === id)) return;
      await door("POST", { id });
      draw();
    },
    open: () => { draw(); card.hidden = false; void view.load(); },
    close: () => { card.hidden = true; },
    clear: async () => { await door("DELETE"); draw(); },
    shown: () => !card.hidden,
  };
  button.addEventListener("click", () => (card.hidden ? view.open() : view.close()));
  clear.addEventListener("click", () => void view.clear());
  draw();
  return view;
}

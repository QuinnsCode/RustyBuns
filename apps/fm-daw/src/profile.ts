// A person's own settings: the name they chat under, how they like the chat sized, and how QDAW's device panel shows.
// Online it's a Durable Object per person (keyed by the id from their browser's key), so it
// waits for them in any sesh; the page also keeps a copy in localStorage, which is all the
// desktop has. A sign-in can later point more than one key at the same profile.
import { bool, check, int, obj, oneOf, opt, str } from "@rustybuns/util/guard";
import { json } from "@rustybuns/util/http";
import { NAME_MAX } from "./chat.ts";
import { designStore } from "./design-store.ts";
import { keptStore } from "./kept-store.ts";
import { isKind } from "./kept.ts";
import { partyStore } from "./party-store.ts";
import { stageStore } from "./stage-store.ts";
import { isKeptPath, smallStore } from "./layout-store.ts";

export const CHAT_MIN_H = 140;
export const CHAT_MAX_H = 900;
export type ChatLayout = { open: boolean; wide: boolean; h: number };
/** How QDAW's device panel shows (src/ui/Panel.tsx): docked under the grid, as a carousel of devices, or as a window over it. */
export const PANEL_SHOWS = ["dock", "carousel", "modal"] as const;
export type PanelShow = (typeof PANEL_SHOWS)[number];
export type PanelLayout = { show: PanelShow; open: boolean };
export type Me = { name: string; chat: ChatLayout; panel: PanelLayout };
const LAYOUT = obj({ open: bool(true), wide: bool(false), h: int(CHAT_MIN_H, CHAT_MAX_H, 260) });
const PANEL = obj({ show: oneOf(PANEL_SHOWS, "dock"), open: bool(false) });
export const defaultMe = (): Me => ({ name: "", chat: { open: true, wide: false, h: 260 }, panel: { show: "dock", open: false } });

/** Whatever was stored or sent, as a profile: a missing or wrong field takes its default. */
export function sanitizeMe(v: unknown): Me {
  const o = check(obj({ name: opt(str(NAME_MAX, { min: 0, dflt: "" })), chat: opt(LAYOUT), panel: opt(PANEL) }), v);
  return { name: o?.name ?? "", chat: o?.chat ?? defaultMe().chat, panel: o?.panel ?? defaultMe().panel };
}

/** Bytes a saved profile may take on the way in. */
const BODY_MAX = 2048;

interface Ctx { storage: { get(k: string): Promise<unknown>; put(k: string, v: unknown): Promise<void> } }

export default class Profile {
  constructor(private ctx: Ctx) {}

  async fetch(req: Request): Promise<Response> {
    // a signed-in person's Qevent parties, Stage Builder builds and designs: the same kind of object, named for their owner key
    // (src/party-store.ts, src/stage-store.ts, src/design-store.ts)
    const owner = req.headers.get("X-Party-Owner");
    if (owner !== null) {
      const path = new URL(req.url).pathname;
      if (path === "/designs") return designStore(this.ctx.storage, req);
      if (isKeptPath(path)) return smallStore(this.ctx.storage, req, path);
      const kept = path.slice(1);
      if (isKind(kept)) return keptStore(this.ctx.storage, req, kept);
      return path === "/stage-builds" ? stageStore(this.ctx.storage, req, owner) : partyStore(this.ctx.storage, req, owner);
    }
    if (req.method === "GET") return json(sanitizeMe(await this.ctx.storage.get("me")));
    if (req.method !== "PUT") return json({ error: "GET or PUT" }, 405);
    const text = await req.text();
    if (text.length > BODY_MAX) return json({ error: "too big" }, 413);
    let body: unknown;
    try { body = JSON.parse(text); } catch { return json({ error: "not JSON" }, 400); }
    const me = sanitizeMe(body);
    await this.ctx.storage.put("me", me);
    return json(me);
  }
}

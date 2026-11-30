// Your own designs, as the Design desk reads them (#6623): signed in, your account keeps them (src/design-store.ts);
// signed out, this browser does, and they go to the account at the next signed-in look. The room you built on
// /rooms.html is one of them, and your Stage Builder builds (already on your account) are listed with them.
import { check } from "@rustybuns/util/guard";
import { getJson } from "@rustybuns/util/http";
import { Studio, YOURS } from "./builder.ts";
import { Design, MAX_MY_DESIGNS, putDesign, sanitizeDesigns } from "./designs.ts";
import { BUILDS, latest, readStore, StageReply } from "./stage-build.ts";

export const MY_DESIGNS = "qollab-studio:designs";
/** The built room as last taken into your designs: binned since, it stays binned until you change the room. */
const BUILT_KEPT = "qollab-studio:designs:built";
/** `bin` false: a Stage Builder build, thrown away there and not here. */
export type Mine = { design: Design; bin: boolean };
export type Done = { ok: true } | { ok: false; why: string };

export function myDesigns(origin: string, token: () => string | null, storage: Pick<Storage, "getItem" | "setItem">) {
  const read = (k: string) => { try { return storage.getItem(k); } catch { return null; } };
  const write = (k: string, v: string) => { try { storage.setItem(k, v); return true; } catch { return false; } };
  const parsed = (k: string): unknown => { try { return JSON.parse(read(k) ?? "null"); } catch { return null; } };
  const local = () => sanitizeDesigns(parsed(MY_DESIGNS));
  const at = (path: string, t: string) => `${origin}${path}${path.includes("?") ? "&" : "?"}token=${encodeURIComponent(t)}`;
  const FULL = "Your designs are full: bin one first";

  async function keep(design: Design): Promise<Done> {
    const t = token();
    if (!t) {
      const next = putDesign(local(), design, MAX_MY_DESIGNS);
      return next && write(MY_DESIGNS, JSON.stringify(next)) ? { ok: true } : { ok: false, why: next ? "This browser won't keep it" : FULL };
    }
    const r = await fetch(at("/designs", t), { method: "PUT", body: JSON.stringify(design) }).catch(() => null);
    return r?.ok ? { ok: true } : { ok: false, why: r?.status === 409 ? FULL : "Your account didn't take it: try again" };
  }

  return {
    keep,
    async bin(id: string): Promise<void> {
      const t = token();
      if (t) await fetch(at(`/designs?id=${encodeURIComponent(id)}`, t), { method: "DELETE" }).catch(() => null);
      else write(MY_DESIGNS, JSON.stringify(local().filter((d) => d.id !== id)));
    },
    /** All of yours, or null when the account didn't answer. */
    async list(): Promise<Mine[] | null> {
      const built = check(Studio, parsed(YOURS)), as = JSON.stringify(built);
      if (built && read(BUILT_KEPT) !== as && (await keep({ id: "built-room", name: built.name, at: Date.now(), def: built })).ok) write(BUILT_KEPT, as);
      const t = token();
      if (t) {
        // made signed out: onto the account, and off this browser once it is there
        for (const d of local()) if ((await keep(d)).ok) write(MY_DESIGNS, JSON.stringify(local().filter((x) => x.id !== d.id)));
      }
      const own = t ? await getJson(at("/designs", t), sanitizeDesigns).catch(() => null) : local();
      if (!own) return null;
      const stage = (t ? (await getJson(at("/stage-builds", t), StageReply).catch(() => null))?.store : null) ?? readStore(read(BUILDS));
      return [
        ...own.map((design) => ({ design, bin: true })),
        ...stage.builds.filter((b) => b.saves.length).map((b) => ({ design: { id: b.id, name: b.name, at: b.saves[b.saves.length - 1]!.at, def: latest(b) }, bin: false })),
      ];
    },
  };
}

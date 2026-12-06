// The person's colour scheme on a page: this browser's copy at once, their account's (/scheme) once it answers, worn
// as the --qs-* tokens on <html> and as QDAW's track colours (ui/colors.ts). A change is kept here at once and on the
// account a moment later. The Green Room and QDAW both use it; the picker is src/scheme-picker.ts.
import { getJson, parseJson } from "@rustybuns/util/http";
import { Scheme, schemeOf, schemeVars, trackShades } from "./scheme.ts";
import { setTrackColors } from "./ui/colors.ts";

const KEEP = "qollab-studio:scheme";

export type SchemeKeeper = { now(): Scheme; set(next: Scheme): void; on(f: (s: Scheme) => void): () => void };

/** Puts `s` on the page: the colour tokens on <html> and the track colours. */
export function wearScheme(s: Scheme) {
  const root = document.documentElement.style;
  for (const [k, v] of Object.entries(schemeVars(s))) root.setProperty(k, v);
  setTrackColors(trackShades(s, Math.max(12, ...s.tracks.map((t) => t.i + 1))));
}

/** The scheme kept for this person. `token` is their eqosys token now (null signed out); `ready` settles once it can say. */
export function keepScheme(o: { token: () => string | null; ready?: Promise<unknown> }): SchemeKeeper {
  let scheme = (() => { try { return schemeOf(parseJson(localStorage.getItem(KEEP))); } catch { return schemeOf(null); } })();
  const told = new Set<(s: Scheme) => void>();
  const at = (t: string) => `${location.origin}/scheme?token=${encodeURIComponent(t)}`;
  let pushing = 0;
  const take = (next: Scheme) => {
    scheme = schemeOf(next);
    try { localStorage.setItem(KEEP, JSON.stringify(scheme)); } catch { /* private mode: this visit only */ }
    wearScheme(scheme);
    for (const f of told) f(scheme);
  };
  wearScheme(scheme);
  void (async () => {
    await o.ready;
    const t = o.token();
    const kept = t ? await getJson(at(t), Scheme) : null;
    if (kept) take(kept);
  })();
  return {
    now: () => scheme,
    set(next) {
      take(next);
      clearTimeout(pushing);
      pushing = window.setTimeout(() => { const t = o.token(); if (t) void fetch(at(t), { method: "PUT", body: JSON.stringify(scheme), keepalive: true }).catch(() => null); }, 400);
    },
    on(f) { told.add(f); return () => { told.delete(f); }; },
  };
}


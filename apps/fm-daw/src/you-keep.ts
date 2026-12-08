// Your own settings (you.ts) on a page: this browser's copy at once, your account's (`/you`) once it answers, and a
// change kept here at once and on the account a moment later. The newer of the two wins (each change is stamped), so
// the first sign-in on a new computer takes what you set on the old one. The keys each setting used to have alone are
// folded in on load and then deleted, so a choice made before this record is never lost.
import { check, num, obj } from "@rustybuns/util/guard";
import { getJson, parseJson } from "@rustybuns/util/http";
import { Graphics, PRESET, PRESETS } from "./studio/graphics.ts";
import { FONTS, PEER_STEPS, THEMES, You, youOf, type You as YouT } from "./you.ts";

const KEEP = "qollab-studio:you";
/** The keys these settings were kept under alone (before #7385), each read into the record once, then deleted. */
const Levels = obj({ music: num(0, 1, 1), crowd: num(0, 1, 1) });
const OLD: { key: string; read(v: string): Partial<YouT> }[] = [
  { key: "fm-daw.theme", read: (v) => { const t = THEMES.find((x) => x === v); return t ? { theme: t } : {}; } },
  { key: "qollab-studio:font", read: (v) => { const f = FONTS.find((x) => x === v); return f ? { font: f } : {}; } },
  { key: "qollab-studio:peer-ceiling", read: (v) => { const s = PEER_STEPS.find((x) => x === Number(v)); return s === undefined ? {} : { ceiling: s }; } },
  { key: "qollab-studio:levels", read: (v) => check(Levels, parseJson(v)) ?? {} },
  { key: "qollab-studio:quality", read: (v) => { const p = PRESETS.find((x) => x === v); const g = p ? PRESET[p] : check(Graphics, parseJson(v)); return g ? { graphics: g } : {}; } },
];

let mine: YouT | null = null;
const told = new Set<(y: YouT) => void>();
let token: (() => string | null) | null = null;
let pushing: ReturnType<typeof setTimeout> | undefined;

function store(y: YouT) { try { localStorage.setItem(KEEP, JSON.stringify(y)); } catch { /* private window: this visit only */ } }
function read(): YouT {
  let y: YouT;
  try { y = youOf(parseJson(localStorage.getItem(KEEP))); } catch { return youOf(null); }
  let moved = false;
  for (const o of OLD) {
    let v: string | null = null;
    try { v = localStorage.getItem(o.key); } catch { /* no storage */ }
    if (v === null) continue;
    y = { ...y, ...o.read(v) };
    moved = true;
    try { localStorage.removeItem(o.key); } catch { /* no storage */ }
  }
  if (moved) store(y);
  return y;
}
const tell = () => { const y = loadYou(); for (const f of told) f(y); };
// a change made in another tab: read again, and tell this page
if (typeof window !== "undefined") window.addEventListener("storage", (e) => { if (e.key === KEEP || e.key === null) { mine = null; tell(); } });

/** Your settings as they stand. */
export function loadYou(): YouT { return (mine ??= read()); }

/** Change some of your settings: kept here now, told to this page, and sent to your account a moment later. */
export function setYou(patch: Partial<Omit<YouT, "at">>): YouT {
  mine = youOf({ ...loadYou(), ...patch, at: Date.now() });
  store(mine);
  tell();
  push();
  return mine;
}

/** `f` on each change, here or in another tab (or from your account); the answer stops it. */
export function onYou(f: (y: YouT) => void): () => void { told.add(f); return () => { told.delete(f); }; }

const at = (t: string) => `${location.origin}/you?token=${encodeURIComponent(t)}`;
function send() {
  const t = token?.();
  if (t && mine) void fetch(at(t), { method: "PUT", body: JSON.stringify(mine), keepalive: true }).catch(() => null);
}
function push() {
  clearTimeout(pushing);
  pushing = setTimeout(send, 600);
}
/** Send a change to your account now, not a moment later: the page is about to leave. */
export function keepYouNow() { clearTimeout(pushing); send(); }

let settled: Promise<boolean> | null = null;

/** Keep your settings on your eqosys account from now on. `tok` is your token now (null signed out); `ready` settles once it can say. Once a page:
 *  answers true once the account has answered (your settings are then the newest there are), false signed out or when it couldn't say. */
export function youOnAccount(tok: () => string | null, ready?: Promise<unknown>): Promise<boolean> {
  if (token && settled) return settled;
  token = tok;
  return (settled = pullYou(tok, ready).catch(() => false));
}
async function pullYou(tok: () => string | null, ready?: Promise<unknown>) {
  await ready;
  const t = tok();
  const kept = t ? await getJson(at(t), You) : null;
  if (!kept) return false;
  const here = loadYou();
  if (kept.at > here.at) { mine = kept; store(kept); tell(); }
  else if (here.at > kept.at) push();
  return true;
}

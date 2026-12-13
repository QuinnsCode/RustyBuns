// A person's colour scheme for Qollab Studio: one of the presets below (one, two or three hand-picked colours that sit
// on graphite), plus their own main colour and any single track's colour if they changed those. The main colour is the
// 15% (logo tile, active tab, progress, main button); starberry red is the 5% accent (the one thing to press now).
// Tracks take the scheme's colours in turn, then lighter and darker shades of them: never a rainbow.
// Kept on their account (/scheme, src/layout-store.ts) and in this browser. One guard for the page and the Worker. Pure.
import { arr, check, int, obj, oneOf, or, str, type Of } from "@rustybuns/util/guard";

export type Preset = { id: string; name: string; colors: readonly string[] };
/** The presets in the order the picker shows them: one colour, then two, then three. Golden starberry is the default
 *  (owner, 2026-12-09: gold leads, the sunrise from orange to berry red behind it); clay stays for anyone who liked it. */
export const PRESETS = [
  { id: "clay", name: "Clay", colors: ["#b5774a"] },
  { id: "pine", name: "Pine", colors: ["#0b7d68"] },
  { id: "slate", name: "Slate", colors: ["#4e6e8e"] },
  { id: "pine-straw", name: "Pine and straw", colors: ["#0b7d68", "#c9a75a"] },
  { id: "indigo-persimmon", name: "Indigo and persimmon", colors: ["#3f5a85", "#d0765a"] },
  { id: "moss-rose", name: "Moss and rose", colors: ["#74874a", "#c48a8f"] },
  { id: "starberry", name: "Golden starberry", colors: ["#ffb000", "#ff5a2a", "#d92d5a"] },
  { id: "pine-straw-brick", name: "Pine, straw, brick", colors: ["#0b7d68", "#c9a75a", "#a9523f"] },
  { id: "slate-sage-apricot", name: "Slate, sage, apricot", colors: ["#4e6e8e", "#8fa27c", "#dc9a6a"] },
  { id: "plum-mustard-sea", name: "Plum, mustard, sea grey", colors: ["#7a5072", "#c6a23e", "#5e8f8c"] },
] as const satisfies readonly Preset[];
export type PresetId = (typeof PRESETS)[number]["id"];
const IDS = PRESETS.map((p) => p.id);
export const DEFAULT_PRESET: PresetId = "starberry";
/** The 5% accent (--qs-accent): starberry red, or gold when the main colour is that red itself. */
export const ACCENT = "#d92d5a";
const ACCENT_ALT = "#ffb000";
/** The graphite every colour sits on. */
export const GRAPHITE = "#111315";
/** How many tracks a person can give their own colour. */
export const TRACKS_MAX = 64;

const hex = str(7, { min: 7, re: /^#[0-9a-f]{6}$/ });
export const Scheme = obj({
  preset: or(oneOf(IDS), DEFAULT_PRESET),
  /** Their own main colour, or "" for the preset's first. */
  main: or(str(7, { min: 0, re: /^(#[0-9a-f]{6})?$/ }), ""),
  /** Tracks they gave their own colour. */
  tracks: or(arr(obj({ i: int(0, TRACKS_MAX - 1), c: hex }), TRACKS_MAX, { drop: true }), []),
});
export type Scheme = Of<typeof Scheme>;
/** The most characters a kept scheme may take on the way in. */
export const SCHEME_MAX = 2048;
export const FRESH_SCHEME: Scheme = { preset: DEFAULT_PRESET, main: "", tracks: [] };

/** A scheme read from anywhere (the account, this browser), made whole: one colour per track, the last one kept. */
export function schemeOf(v: unknown): Scheme {
  const s = check(Scheme, v) ?? FRESH_SCHEME;
  const tracks = [...new Map(s.tracks.map((t) => [t.i, t])).values()].sort((a, b) => a.i - b.i);
  return { ...s, tracks };
}

export const presetOf = (id: string): Preset => PRESETS.find((p) => p.id === id) ?? PRESETS[0];
/** The main colour: their own, or the preset's first. */
export const mainOf = (s: Scheme): string => s.main || presetOf(s.preset).colors[0]!;

const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
/** `h` moved toward white (t > 0) or graphite (t < 0) by |t|. */
export function shade(h: string, t: number): string {
  const to = t > 0 ? [255, 255, 255] : rgb(GRAPHITE), k = Math.abs(t);
  return "#" + rgb(h).map((v, i) => Math.round(v + (to[i]! - v) * k).toString(16).padStart(2, "0")).join("");
}
/** Each pass round the colours goes one step along this: the base, lighter, darker, lighter still... */
const LADDER = [0, 0.3, -0.28, 0.55, -0.45, 0.72, 0.15, -0.15, 0.42, -0.36, 0.62, 0.08];

/** The track colours: `n` of them (a track past `n` takes the colour `n` places back), with the person's own ones on top. */
export function trackShades(s: Scheme, n = 12): string[] {
  const colors = presetOf(s.preset).colors, k = colors.length;
  const out = Array.from({ length: n }, (_, i) => shade(colors[i % k]!, k === 1 ? LADDER[i % LADDER.length]! * 0.9 : LADDER[Math.floor(i / k) % LADDER.length]!));
  for (const t of s.tracks) if (t.i < n) out[t.i] = t.c;
  return out;
}

/** Dark text on a light colour, white on a dark one (white on clay is too faint). */
export function onColor(h: string): string {
  const [r, g, b] = rgb(h).map((v) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
  const l = 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
  return (1.05) / (l + 0.05) >= (l + 0.05) / 0.0565 ? "#fff" : GRAPHITE;
}

/** The --qs-* colour tokens this scheme sets (brand.css has the defaults). */
export function schemeVars(s: Scheme): Record<string, string> {
  const main = mainOf(s), acc = main === ACCENT ? ACCENT_ALT : ACCENT;
  return {
    "--qs-main": main, "--qs-on-main": onColor(main), "--qs-main-text": `color-mix(in srgb, ${main} 75%, #fff)`,
    "--qs-accent": acc, "--qs-on-accent": onColor(acc),
  };
}

/** `s` with track `i` in colour `c`, or back to the scheme's own when `c` is null. */
export function withTrack(s: Scheme, i: number, c: string | null): Scheme {
  if (i < 0 || i >= TRACKS_MAX) return s;
  const rest = s.tracks.filter((t) => t.i !== i);
  return { ...s, tracks: c ? [...rest, { i, c }] : rest };
}

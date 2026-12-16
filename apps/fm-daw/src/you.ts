// Your own settings in Qollab Studio (#7385), as one record: the name on your You chip, light or dark, the headings'
// font, how loud the music and the crowd are for you, the loudest anyone else can be, and the 3D rooms' graphics.
// Signed in, it is kept on your eqosys account (layout-store.ts, `/you`), so it follows you to another computer;
// signed out, in this browser (you-keep.ts). Your sound card and MIDI ports are this computer's hardware and stay in
// this browser. Pure: the Worker reads it too.
import { arr, check, num, obj, oneOf, str, type Guard, type Of } from "@rustybuns/util/guard";
import { Graphics } from "./studio/graphics.ts";
import { INTERESTS, WHO } from "./join-picks.ts";
import { ADDABLE_IDS } from "./studio/addables.ts";
import { POWERS } from "./power.ts";

export const THEMES = ["system", "light", "dark"] as const;
export type Theme = (typeof THEMES)[number];
/** Qollab's own thick face (brand.css, the default) first, then the 20 on the owner's font board. Small text stays Exo 2 whichever is picked. */
export const FONTS = ["Russo One", "Saira Condensed", "Barlow Condensed", "Inter", "Space Grotesk", "Oswald", "Bebas Neue", "Anton", "Teko", "Rajdhani",
  "Archivo Narrow", "Chakra Petch", "Orbitron", "Righteous", "Bungee", "Press Start 2P", "Space Mono", "DM Sans", "Outfit", "Fraunces", "Permanent Marker"] as const;
export const DEFAULT_FONT = FONTS[0];
/** The listener's steps for anyone else (dBFS): the band peaks at -1, so the default holds a full-scale shout to half of that. */
export const PEER_STEPS = [-3, -6, -12, -18] as const;
export const PEER_DEFAULT = -6;
/** The show name on the You chip: short, so a long name never pushes the corner apart. */
export const SHOW_MIN = 3, SHOW_MAX = 8;

const unit = (dflt: number) => num(0, 1, dflt);
// a knob set this record can't read (an older build's) reads as none, rather than losing the rest
const graphics: Guard<Graphics | null> = (v) => check(Graphics, v);
/** The last jam room you were in: the Green Room's "Back to" card (#7532). `at` is when you were there (ms). */
export const LastRoom = obj({ room: str(64), studio: str(64), name: str(60, { min: 0, dflt: "" }), at: num(0, Number.MAX_SAFE_INTEGER, 0) });
export type LastRoom = Of<typeof LastRoom>;
const last: Guard<LastRoom | null> = (v) => check(LastRoom, v);
export const You = obj({
  /** The name on the chip, SHOW_MIN to SHOW_MAX characters, or "" until you pick one (then your name's first SHOW_MAX). */
  show: str(SHOW_MAX, { min: 0, dflt: "" }),
  theme: oneOf(THEMES, "system"),
  font: oneOf(FONTS, DEFAULT_FONT),
  music: unit(1),
  crowd: unit(1),
  ceiling: oneOf(PEER_STEPS, PEER_DEFAULT),
  /** The 3D rooms' graphics knobs, or null for the page's own pick (high, or low on a phone). */
  graphics,
  /** Battery (power.ts): Auto draws less while idle or on battery, Saver always saves, Full power never does. */
  power: oneOf(POWERS, "auto"),
  /** What you said you are into on the first-visit join (join-picks.ts), any number; editable in You > Interests. */
  interests: arr(oneOf(INTERESTS), INTERESTS.length, { drop: true }),
  /** Who you play with, or "" until you say. */
  who: oneOf(["", ...WHO], ""),
  /** When you answered (or skipped) the join (ms): 0 means it hasn't asked yet, so it asks once. */
  joined: num(0, Number.MAX_SAFE_INTEGER, 0),
  /** Your gear list (studio/addables.ts ids): what you ticked on the join's checklist (#7531), and the gear of each lesson you finish. */
  gear: arr(oneOf(ADDABLE_IDS), ADDABLE_IDS.length, { drop: true }),
  /** When the room first showed you "Add anything, any time" (ms): 0 means it hasn't, so it shows once. */
  addSeen: num(0, Number.MAX_SAFE_INTEGER, 0),
  /** The last room you were in (the jam room sets it), or null before your first. */
  last,
  /** The studio you starred as your home (#8094), or "": listed first wherever studios are, and the Green Room's "Back to" opens it. */
  home: str(64, { min: 0, dflt: "" }),
  /** When this was last changed (ms): the newer of this browser's and the account's wins. 0: never. */
  at: num(0, Number.MAX_SAFE_INTEGER, 0),
});
export type You = Of<typeof You>;

/** Characters a saved record may take on the way in. */
export const YOU_MAX = 2048;
export const defaultYou = (): You => ({ show: "", theme: "system", font: DEFAULT_FONT, music: 1, crowd: 1, ceiling: PEER_DEFAULT, graphics: null, power: "auto", interests: [], who: "", joined: 0, gear: [], addSeen: 0, last: null, home: "", at: 0 });
/** Whatever was stored or sent, whole: a missing or wrong field takes its default. */
export const youOf = (v: unknown): You => check(You, v) ?? defaultYou();

/** The name the chip shows: your pick, else the first SHOW_MAX characters of `name`'s first word, else "You". */
export function showName(you: Pick<You, "show">, name: string): string {
  if (you.show.trim().length >= SHOW_MIN) return you.show.trim();
  const first = name.trim().split(/\s+/)[0] ?? "";
  return first ? [...first].slice(0, SHOW_MAX).join("") : "You";
}
/** A show name as typed: trimmed and cut to SHOW_MAX, or null while it's shorter than SHOW_MIN ("" clears it). */
export function typedShow(text: string): string | null {
  const t = [...text.trim()].slice(0, SHOW_MAX).join("");
  return t === "" || t.length >= SHOW_MIN ? t : null;
}

/** `list` with the rooms or studios in your home studio first, the rest in the order they had; no home, the order it had. */
export function homeFirst<T>(list: readonly T[], home: string, studioOf: (x: T) => string | undefined): T[] {
  if (!home) return [...list];
  return [...list.filter((x) => studioOf(x) === home), ...list.filter((x) => studioOf(x) !== home)];
}
/** Pressing the star on `studio`: it becomes your home, or, already home, home clears. One at a time. */
export const toggleHome = (home: string, studio: string): string => (home === studio ? "" : studio);

// The Book says the bind rules itself (#5973 round 6): what ink is, how far to wear a foe down, and how a try went, in
// its own hand on the scrap of paper under the bind box, not as plain words in the HUD. The first fight with ink on a
// journey it says what ink is. No DOM here; main.ts draws it.
//
// Round 7: the Book says the odds in its own words ("three times in ten"), read from `bindChance`, the function the
// fight rolls against, so the box's bare "bind 0%" has a reason next to it. It warns that a knockout can't be bound
// while you wear the foe down, not only once it is under the line.
//
// Three takes on the wording (`?ink=a|b|c`), the same rules and numbers in each: a, the accountant; b, the gleeful
// one; c, the terse one.
import { bindBelow, bindChance } from "./journey.ts";

export const INK_TAKES = ["a", "b", "c"] as const;
export type InkTake = (typeof INK_TAKES)[number];
export const DEFAULT_INK: InkTake = "a";

/** What the Book has to say about binding right now: a try just went one way, or what to do next. "elusive": a region's
 *  boss met away from its lair, which no ink holds yet (journey.ts `elusive`). */
export type InkSay = "wear" | "now" | "early" | "tore" | "spent" | "full" | "elusive";
export interface InkCtx {
  /** The press that binds ("B"). */
  key: string;
  /** Health under which a try can hold, in percent (45, or 30 for a boss). */
  pct: number;
  /** Drops left this fight, and the drops a fight starts with. */
  left: number;
  drops: number;
  /** How many the Book holds in all. */
  max: number;
  /** The chance a try holds at the foe's health now (`bindChance`), and whether the foe is a region's boss. */
  odds: number;
  boss: boolean;
}

const drops = (n: number) => `${n} drop${n === 1 ? "" : "s"}`;
const TENS = ["never", "once", "twice", "three times", "four times", "five times", "six times", "seven times", "eight times", "nine times"];
/** A chance in the Book's words, in tenths: 0.3 is "three times in ten". Never "ten in ten" short of sure, never
 *  "never" above nothing. */
export function inTen(p: number): string {
  if (p <= 0) return "never";
  if (p >= 1) return "every time";
  const n = Math.min(9, Math.max(1, Math.round(p * 10)));
  return n === 5 ? "half the time" : `${TENS[n]} in ten`;
}
/** The odds at the line and at the last, for this foe, from the fight's own `bindChance`. */
const span = (boss: boolean) => ({ line: inTen(bindChance(bindBelow(boss), boss)), best: inTen(bindChance(0, boss)) });

/** What ink is, said once a journey: the Book's first word on binding. */
export function inkFirst(take: InkTake, c: InkCtx): string {
  if (take === "b") return `My ink! ${drops(c.drops)} a fight to bind with, and I count every one. Press ${c.key} too early and I won't waste a drop.`;
  if (take === "c") return `Ink binds. ${drops(c.drops)} a fight. ${c.key} on a weak one spends one.`;
  return `This is my ink: ${drops(c.drops)} a fight to bind what you fight, and none on one still too strong.`;
}

/** The Book's line on binding for `say`. */
export function inkLine(take: InkTake, say: InkSay, c: InkCtx): string {
  const { key, pct, left, max, boss } = c, now = inTen(c.odds), { line, best } = span(boss);
  const half = boss ? "a boss holds half what a wild one does" : "a boss, half that";
  if (take === "b") {
    return say === "elusive" ? `Ooh, that one! But not here. My ink only takes it once you have beaten it in its own lair.`
      : say === "wear" ? `Not yet. Bleed it under ${pct}%: there my ink takes ${line}, ${best} as it fades; ${half}. Knock it out and I get nothing!`
      : say === "now" ? `Now! At this health I take it ${now}, more the weaker it gets. ${key}, before it drops: I don't bind corpses.`
      : say === "early" ? `Too much fight in it: over ${pct}% my ink takes nothing. Under that, ${line}. Ha!`
      : say === "tore" ? `It tore free! That was ${now}. ${drops(left)} left. Weaker, and I'll hold.`
      : say === "spent" ? `Dry. You spent my ink. Win it or lose it.`
      : `I'm full: ${max}. Let one go on the line-up page first.`;
  }
  if (take === "c") {
    return say === "elusive" ? `Not here. Beat it in its own lair first.`
      : say === "wear" ? `Under ${pct}%, then ${key}: ${line}, up to ${best}. Not out cold.`
      : say === "now" ? `${now[0]!.toUpperCase()}${now.slice(1)}, now. ${key}. Not out cold.`
      : say === "early" ? `Never over ${pct}%. Under: ${line}.`
      : say === "tore" ? `Tore free (${now}). ${drops(left)} left.`
      : say === "spent" ? `Ink spent.`
      : `Full at ${max}. Release one.`;
  }
  return say === "elusive" ? `It is only passing through. My ink won't hold it until you have beaten it in its own lair. Drive it off.`
    : say === "wear" ? `Under ${pct}%, press ${key}: my ink holds ${line} there, ${best} as it fades. Don't knock it out: that I can't bind.`
    : say === "now" ? `At this health my ink holds ${now}, better the weaker it gets. ${key} now, before it drops: I can't bind one knocked out.`
    : say === "early" ? `It has too much fight in it: over ${pct}% my ink never holds. Under that, ${line}, better as it weakens; ${half}. Don't knock it out.`
    : say === "tore" ? `It tore free: at this health it holds ${now}. ${drops(left)} left. Wear it lower, not out, and the odds climb.`
    : say === "spent" ? `The ink is spent. Beat it now, or lose it.`
    : `I hold ${max}. Release one from the line-up page first.`;
}
